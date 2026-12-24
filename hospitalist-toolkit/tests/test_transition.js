/* node tests/test_transition.js - Transition & Safety rules (js/transition-safety.js) */
const assert = require("assert");
const TS = require("../js/transition-safety.js"), ddi = require("../tools/ddi/rules.js");
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const now = Date.parse("2026-12-20T12:00:00");
const M = (name, dose, freq, extra) => Object.assign({ name, dose: dose || "", freq: freq || "" }, extra);
const run = (inpatient, home, labs) => TS.medRec({ inpatient, home, labs: labs || [], ddi, now });
const titles = (r, level) => r.flags.filter((f) => !level || f.level === level).map((f) => f.title);
const has = (r, re, level) => titles(r, level).some((t) => re.test(t));

// duplicates and class overlap
let r = run([M("apixaban", "5 mg", "BID"), M("enoxaparin", "40 mg", "daily")], []);
ok(has(r, /Overlapping anticoagulant/, "red"), "two anticoagulants");
r = run([M("apixaban", "5 mg", "BID"), M("heparin flush 100 units/mL")], []);
ok(!has(r, /anticoagulant/i), "line flush ignored");
r = run([M("acetaminophen", "650 mg", "QID"), M("acetaminophen", "650 mg", "q4h", { prn: true })], []);
ok(has(r, /Duplicate orders: acetaminophen/, "amber"), "scheduled + PRN is amber");
r = run([M("metoprolol tartrate", "25 mg", "BID"), M("timolol eye drops", "", "BID")], []);
ok(!has(r, /beta-blocker/), "eye drops are not systemic");

// QT and electrolytes
const low = [{ name: "Potassium", value: 3.1, date: "2026-12-20T06:00:00" }, { name: "Magnesium", value: 0.6, date: "2026-12-20T06:00:00" }];
r = run([M("haloperidol", "1 mg", "daily"), M("azithromycin", "500 mg", "daily"), M("furosemide", "40 mg", "daily")], [], low);
ok(has(r, /Combined QT/, "red") && has(r, /diuretic with low K and Mg/, "red"), "QT pair + low lytes");
r = run([M("furosemide", "40 mg", "daily")], [], [{ name: "Potassium urine", value: 2, date: "2026-12-20" }]);
ok(!has(r, /with low/) && has(r, /K or Mg missing/), "urine K ignored; missing level flagged");
ok(TS.latestLab([{ name: "Magnesium", value: 1.5, unit: "mg/dL", date: "2026-12-20" }], "mg").v < 0.7, "mg/dL converted");

// home vs inpatient
r = run([M("ramipril", "5 mg", "daily"), M("metoprolol", "25 mg", "BID"), M("pantoprazole", "40 mg", "daily")],
  [M("ramipril", "10 mg", "daily"), M("metoprolol 50 mg daily"), M("apixaban", "5 mg", "BID"), M("omeprazole", "20 mg", "daily")]);
ok(has(r, /Daily dose changed: ramipril/), "dose change");
ok(has(r, /Schedule changed: metoprolol/), "same total, new schedule");
ok(has(r, /not restarted: apixaban/), "unrestarted");
ok(/substitute ordered: pantoprazole/.test(r.flags.find((f) => /omeprazole/.test(f.title)).why), "class substitution named");
ok(!run([M("ramipril", "5 mg", "daily")], [M("Ramipril 5 mg PO daily")]).flags.length, "identical: no flag");
ok(run([], [M("ramipril")]).compared === false, "no inpatient list: not compared");
ok(TS.medsFromLines("Ramipril 5 mg daily\nStopped warfarin last year\nAllergy: ibuprofen\n- metformin 500 mg BID").length === 2, "negated / allergy lines dropped");

// negation
["No pulmonary embolus.", "No growth after 5 days.", "No evidence of acute fracture, dislocation or mass.", "Pneumothorax is not seen.", "Blood culture: negative for growth.",
  "Indication: rule out pulmonary embolism.", "No significant abnormality."].forEach((t) => ok(TS.screen(t).length === 0, "negated: " + t));
["There is a 6 mm pulmonary nodule.", "No PE, however a 6 mm nodule is present.", "Heavy growth of E. coli.", "Malignancy cannot be excluded.", "No change in the right upper lobe mass.",
  "Gram negative bacilli isolated.", "Recommend follow-up CT in 3 months."].forEach((t) => ok(TS.screen(t).length === 1, "positive: " + t));

// open results
const res = TS.openResults({
  reports: [{ id: "a", status: "preliminary", name: "Blood culture", date: "2026-12-19", text: "No growth to date." },
    { id: "b", status: "final", name: "CT chest", date: "2026-12-18", text: "8 mm nodule, follow-up advised.", basedOn: ["o1"] },
    { id: "c", status: "final", name: "CT head", date: "2026-12-18", text: "No acute hemorrhage." }],
  orders: [{ id: "o1", status: "active", name: "CT chest", date: "2026-12-17" }, { id: "o2", status: "active", name: "Surgical pathology biopsy", date: "2026-12-19" },
    { id: "o3", status: "active", name: "Diet order" }, { id: "o4", status: "completed", name: "CBC panel" }],
  tracked: [{ test: "SPEP", status: "" }, { test: "TSH", status: "Reviewed" }] });
ok(res.items.map((i) => i.name).sort().join("|") === "Blood culture|CT chest|SPEP|Surgical pathology biopsy", "items: " + res.items.map((i) => i.name));
ok(res.items[0].group === "flagged" && res.items.find((i) => i.name === "Blood culture").findings.length === 0, "negative culture pending but not abnormal");
ok(res.finalNoWording === 1 && res.otherOrders === 1, "counts");

// packet
const rec = run([M("apixaban", "5 mg", "BID"), M("enoxaparin", "40 mg", "daily")], []);
let txt = TS.packet({ rec, results: res, errors: ["open orders"], at: "now" }, { ack: {}, skip: { [res.items[0].id]: 1 } });
ok(/INCOMPLETE: could not read open orders/.test(txt) && /HIGH RISK/.test(txt) && !/CT chest/.test(txt) && /\[ \] Blood culture/.test(txt), "packet");
txt = TS.packet({ rec, results: null, errors: [], at: "now" }, { ack: { [rec.flags[0].id]: 1 } });
ok(/Acknowledged by clinician/.test(txt) && !/PENDING RESULTS/.test(txt), "safety-only packet with acknowledgement");
// module 3: CC and letter
const TP = require("../js/transition-packet.js"), CCD = require("../js/cc-physicians.js");
const pt = { name: "Test, Pat", admitDate: "2026-12-15", reason: "CAP", admission: { oneLiner: "80F with pneumonia", problems: [{ text: "CAP", status: "Resolved", course: "Improved on ceftriaxone" }] },
  discharge: { edd: "2026-12-24", followup: [{ type: "Family physician", what: "Repeat CXR", when: "6 weeks" }], medChanges: [] }, ccDoctors: [{ name: "Lee", role: "Cardiology", selected: true }, { name: "Gone", selected: false }] };
const cc = TP.resolveCC({ patient: pt, ccd: CCD, fhir: [{ name: "Ann Smith", role: "Family Physician", source: "FHIR primary care" }, { name: "Gone", source: "FHIR care team" }],
  directory: [{ name: "Cardiology consult", aliases: ["cardiology"], category: "consult", phone: "250-000-0000", ext: "1" }] });
ok(cc.map((c) => c.name).join("|") === "Ann Smith|Lee" && cc[1].phone === "250-000-0000 ext 1", "CC order, unticked stays out: " + JSON.stringify(cc));
const med = run([M("apixaban", "5 mg", "BID"), M("ramipril", "5 mg", "daily")], [M("ramipril", "10 mg", "daily"), M("metformin", "500 mg", "BID"), M("atorvastatin", "20 mg", "daily", { held: "Stop" })]);
ok(med.changes.started.join() === "apixaban 5 mg BID" && /metformin/.test(med.changes.notRestarted.join()) && /atorvastatin/.test(med.changes.stopped.join()) && med.changes.changed.length === 1, "change groups " + JSON.stringify(med.changes));
const letterText = TP.letter({ p: pt, rec: med, results: res, skip: {}, cc, errors: [], at: "now" });
ok(/CAP \(resolved\): Improved/.test(letterText) && /Started in hospital:\n- apixaban/.test(letterText) && /CC: Dr\. Ann Smith/.test(letterText) && /Repeat CXR/.test(letterText), "letter");
ok(!/[\u2013\u2014\u201c]/.test(letterText) && !/return precaution/i.test(letterText), "plain text");
ok(/CC: \[__\]/.test(TP.letter({ p: null, rec: med, results: null, cc: [], errors: ["care team"], at: "now" })), "no notebook, no CC: blanks not errors");

// module 4: HaH screen
const V = (name, code, value) => ({ name, codes: [code], value, date: "2026-12-20T08:00:00" });
const good = [V("Systolic blood pressure", "8480-6", 120), V("Heart rate", "8867-4", 80), V("Respiratory rate", "9279-1", 18), V("SpO2", "59408-5", 95), V("Body temperature", "8310-5", 37), V("Oxygen flow rate", "3151-8", 1)];
const stab = [["Systolic BP", "< 100", (v) => v < 100], ["Heart rate", "> 110", (v) => v > 110], ["Respiratory rate", "> 24", (v) => v > 24], ["SpO2", "< 92", (v) => v < 92], ["Temperature", ">= 39", (v) => v >= 39]].map(([name, cond, test]) => ({ name, cond, test }));
const base = { vitals: good, stability: stab, meds: [{ name: "ceftriaxone", dose: "1 g", route: "IV", freq: "daily" }], medsKnown: true, text: "Improving. No acute stroke.", stops: [{ item: "Acute stroke", yes: /acute stroke/i }], now, edd: "2026-12-24" };
let h = TP.hahTriage(base);
ok(h.candidate && /HaH Candidate/.test(h.label), "candidate: " + JSON.stringify(h.items));
ok(!TP.hahTriage(Object.assign({}, base, { meds: [{ name: "norepinephrine", route: "IV" }] })).candidate, "vasopressor blocks");
ok(!TP.hahTriage(Object.assign({}, base, { vitals: good.slice(0, 5).concat(V("Oxygen flow rate", "3151-8", 6)) })).candidate, "6 L blocks");
ok(!TP.hahTriage(Object.assign({}, base, { text: "Admitted with acute stroke." })).candidate, "hard stop");
ok(/data missing/.test(TP.hahTriage(Object.assign({}, base, { vitals: [] })).label), "no vitals is never a candidate");
console.log("test_transition: " + n + " checks passed");
