// Node test: tools/bedflow (Discharge Blocker & Bed-Flow Agent) logic. Run from hospitalist-toolkit/: node tests/test_bedflow.js
const assert = require("assert");
const B = require("../tools/bedflow/rules.js"), S = require("../tools/bedflow/samples.js");
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const now = new Date(2026, 11, 24, 10, 0).getTime();

// classification
const cat = (t) => B.classify(t).category;
ok(cat("awaiting echo") === "dx" && cat("MRI ordered") === "dx" && cat("LP today") === "dx", "diagnostics");
ok(cat("IV ceftriaxone") === "tx" && cat("weaning O2") === "tx" && cat("IV diuretics") === "tx", "therapy");
ok(cat("GI consult pending") === "consult" && cat("PT/OT") === "consult" && cat("awaiting SW") === "consult", "consult");
ok(cat("needs home O2") === "logistics" && cat("LTC placement") === "logistics" && cat("family meeting") === "logistics", "logistics");
ok(cat("medically ready for discharge") === "ready" && !B.classify("medically ready for discharge").uncertain, "ready");
ok(cat("medically ready, awaiting walker") === "logistics" && cat("ALC awaiting LTC") === "logistics", "ready but waiting on logistics");
ok(cat("CT done, awaiting GI") === "consult" && cat("echo completed; IV abx") === "tx" && cat("PT seen, awaiting walker") === "logistics", "done items are not blockers");
ok(cat("no consult needed; echo not done") === "dx", "negation vs not yet done");
ok(B.classify("feeling better").uncertain, "nothing matched is flagged, not silently ready");
ok(cat("PO antibiotics, ready for discharge") === "ready", "oral antibiotics are not an inpatient blocker");

// census parsing
const ward = B.parseCensus(S.census(now), now);
ok(ward.length === 8, "8 sample patients: " + ward.length);
const by = (bed) => ward.find((p) => p.bed === bed);
ok(ward.map((p) => p.category).join() === "tx,dx,tx,consult,logistics,consult,ready,dx", "sample categories: " + ward.map((p) => p.category));
ok(B.daysStuck(by("401B"), now) === 3 && B.severity(by("401B"), now).level === "red", "3 days = red");
ok(B.severity(by("403A"), now).level === "amber" && B.severity(by("405A"), now).level === "green", "amber / green");
ok(B.severity(by("401A"), now).level === "green" && B.bedDaysLost(by("401A"), now) === 0, "planned course still running is on track");
const line = B.parseCensus("412 AB 78M CHF; IV furosemide; awaiting echo since Dec 22; HR 80 BP 120/70", now)[0];
ok(line.bed === "412" && line.label === "AB" && line.age === "78" && line.sex === "M" && line.category === "dx" && B.daysStuck(line, now) === 2, "plain text line: " + JSON.stringify([line.bed, line.label, line.age, line.category]));
ok(line.vitals.hr === 80 && line.vitals.sbp === 120 && line.vitals.spo2 === undefined, "vitals from the line");
ok(B.daysStuck(B.parseCensus("Bed 7 CD 60F awaiting CT x 4 days", now)[0], now) === 4, "x 4 days");
ok(B.parseCensus("", now).length === 0, "empty");

// HaH
const hah = (bed, edit) => B.hahScreen(Object.assign({}, by(bed), edit), null, now).status;
ok(hah("401A") === "candidate", "stable IV antibiotics, home confirmed");
ok(hah("402A") === "candidate", "stable diuresis, home unknown still a candidate to confirm");
ok(hah("401A", { home: "excluded" }) === "no", "home excluded");
ok(hah("401A", { vitals: {} }) === "check", "no vitals -> needs check, not a candidate");
ok(hah("407A") === "no" && hah("401B") === "no", "unstable / diagnostics are not candidates");
ok(B.triggersIn("no ICU needs, off BiPAP").length === 0 && B.triggersIn("ICU consulted").length === 1, "trigger negation");
ok(B.hahScreen(by("401A"), { stable: false, triggers: false, blocker: false, home: false }, now).status === "no", "no criteria enabled");

// FHIR
const f = B.fromFhir(S.bundle(now), now)[0];
ok(f.bed === "408B" && f.label === "TZ" && f.sex === "F" && f.category === "tx" && /ceftriaxone/.test(f.detail), "fhir patient: " + JSON.stringify([f.bed, f.label, f.category, f.detail]));
ok(B.daysStuck(f, now) === 2 && B.hahScreen(f, null, now).status === "candidate", "fhir days + HaH");
const b2 = S.bundle(now);
b2.entry.push({ resource: { resourceType: "DiagnosticReport", status: "preliminary", subject: { reference: "Patient/demo-1" }, code: { text: "CT abdomen" }, effectiveDateTime: new Date(now - B.DAY).toISOString() } });
const f2 = B.fromFhir(b2, now)[0];
ok(f2.category === "dx" && f2.secondary.includes("tx") && f2.pending.length === 1, "pending report becomes the primary blocker");
ok(B.draft(f2, "note", now).text.includes("CT abdomen"), "pending result listed in the FP stub");
ok(B.fromFhir({ resourceType: "Bundle", entry: [] }, now).length === 0, "empty bundle");

// drafts: never "null" / "undefined"
ward.concat(f, B.parseCensus("9 awaiting echo", now)).forEach((p) => B.DRAFT_TYPES.forEach(([t]) => {
  const d = B.draft(p, t, now);
  ok(!/undefined|\bnull\b|NaN/.test(d.text + d.why.join()) && d.why.length === 3, "clean draft " + p.bed + " " + t);
}));

// merge, resolve, escalate, analytics
const st = { patients: [], actions: [], log: [] };
B.merge(st, ward, now);
const pid = st.patients.find((p) => p.bed === "401B").id;
st.actions.push({ id: "a1", pid, title: "Message", text: "x", actionedAt: now });
const msg = B.escalation(st.patients.find((p) => p.id === pid), st.actions, "Charge Nurse", now + 5 * B.HOUR);
ok(msg.includes("To: Charge Nurse") && msg.includes("3 days / 79 hours") && msg.includes("5 h ago"), "escalation exact delay: " + msg);
B.merge(st, B.parseCensus(S.census(now + B.DAY).replace(/\d{4}-\d\d-\d\d/g, ""), now + B.DAY), now + B.DAY);
ok(st.patients.length === 8 && B.daysStuck(st.patients.find((p) => p.id === pid), now + B.DAY) === 4 && st.log.length === 0, "same blocker keeps its start date");
B.merge(st, B.parseCensus("bed,patient,blocker\n401B,C.D.,GI consult", now + B.DAY), now + B.DAY);
ok(st.log.length === 1 && st.log[0].category === "dx" && st.log[0].lost === 4 && st.actions[0].resolvedAt, "changed blocker logs the old delay and closes its actions");
ok(st.patients.filter((p) => p.offCensus).length === 7, "missing from the new census is flagged, not deleted");
const jk = st.patients.find((p) => p.bed === "404A");
B.resolve(st, jk.id, "Discharged", "2", now + B.DAY);
B.resolve(st, jk.id, "Discharged", "2", now + B.DAY);
ok(st.log.length === 2 && st.log[1].lost === 5 && st.log[1].freed === 2, "resolve logs once");
const a = B.analytics(st, now + B.DAY);
ok(a.lost === 9 && a.freed === 2 && a.rows.find((r) => r.category === "logistics").lost === 5, "totals by category");
ok(B.logCsv([Object.assign({}, st.log[0], { detail: '=cmd,"x"' })]).includes('"\'=cmd,""x"""'), "CSV is escaped");

console.log("test_bedflow.js: " + n + " checks passed");
