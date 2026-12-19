// Home -> Inpatient medication promotion. Run: node tests/test_med_promote.js (from hospitalist-toolkit/)
const fs = require("fs"), path = require("path"), assert = require("assert");
const MP = require("../js/med-promote.js");
const html = fs.readFileSync(path.join(__dirname, "../tools/round/index.html"), "utf8");
const cut = (a, b) => { const i = html.indexOf(a); assert(i >= 0, a); return html.slice(i, html.indexOf(b, i)); };
const src = cut("const MEDCLASS=[", "const NOTMED=") + "\n" + cut("const MALIAS=", "const MSWAP=");
const deps = new Function(src + "\nreturn {medKeys,isHome:isHomeG,medClass};")();
const med = (o) => Object.assign({ name: "", dose: "", route: "oral", freq: "", prn: false, group: "Home", cls: [], dc: "Continue" }, o);
const mk = () => ({ admission: { meds: [
  med({ name: "Sandoz Candesartan", dose: "8 mg", freq: "daily", cls: ["BP / heart"] }),
  med({ name: "apixaban", dose: "5 mg", freq: "BID", cls: ["Anticoagulant"] }),
  med({ name: "lorazepam", dose: "0.5 mg", freq: "q6h", prn: true, cls: ["Sedative"] }),
  med({ name: "furosemide", dose: "40 mg", freq: "daily", cls: ["Diuretic"] }),
  med({ name: "candesartan", dose: "4 mg", freq: "daily", group: "Inpatient", cls: ["BP / heart"] }),
  med({ name: "insulin glargine", dose: "10 units", route: "SC", freq: "qHS", group: "Inpatient", cls: ["Insulin / glucose-lowering"] }) ] }, discharge: { medChanges: [] } });
const C = (p) => MP.counts(p.admission.meds, deps);
// counts before
let p = mk(); assert.deepStrictEqual(C(p), { home: { n: 4, sch: 3, prn: 1 }, inpt: { n: 2, sch: 2, prn: 0 } });
assert.strictEqual(MP.targetGroup(p.admission.meds, deps), "Inpatient");
// plan: candesartan (brand/manufacturer name vs generic) is a dose-mismatch duplicate; others are clean
let ents = MP.plan(p.admission.meds, [p.admission.meds[0], p.admission.meds[1]], deps);
assert.strictEqual(ents[0].dup.kind, "dose"); assert.strictEqual(ents[0].decision, "skip"); assert.strictEqual(ents[1].dup, null); assert.strictEqual(ents[1].decision, "add");
// single-row promotion: apixaban (scheduled) keeps class badge, lands under Inpatient, Home item stays and is flagged
let r = MP.apply(p, [ents[1]], deps, { today: "2026-12-19" });
assert.deepStrictEqual([r.added, r.replaced, r.skipped], [1, 0, 0]);
const ap = p.admission.meds.filter((m) => /apixaban/.test(m.name)); assert.strictEqual(ap.length, 2);
const ai = ap.find((m) => m.group === "Inpatient"), ah = ap.find((m) => m.group === "Home");
assert.deepStrictEqual(ai.cls, ["Anticoagulant"]); assert.strictEqual(ai.prn, false); assert.strictEqual(ai.dose, "5 mg"); assert.strictEqual(ah.inptStarted, true); assert.strictEqual(ah.dose, "5 mg");
assert.deepStrictEqual(C(p), { home: { n: 4, sch: 3, prn: 1 }, inpt: { n: 3, sch: 3, prn: 0 } });
assert.strictEqual(p.discharge.medChanges.length, 1); assert.strictEqual(p.discharge.medChanges[0].type, "Continued in hospital"); assert(/apixaban 5 mg/.test(p.discharge.medChanges[0].med)); assert.strictEqual(p.discharge.medChanges[0].src, "promote");
// duplicate / dose mismatch: default Skip does nothing; Replace edits the existing order (no second candesartan); Add anyway duplicates on purpose
r = MP.apply(p, [ents[0]], deps, { today: "2026-12-19" }); assert.deepStrictEqual([r.added, r.replaced, r.skipped], [0, 0, 1]); assert.strictEqual(p.admission.meds.filter((m) => /candesartan/i.test(m.name)).length, 2);
ents[0].decision = "replace"; r = MP.apply(p, [ents[0]], deps, { today: "2026-12-19" });
assert.deepStrictEqual([r.added, r.replaced], [0, 1]); assert.strictEqual(p.admission.meds.filter((m) => /candesartan/i.test(m.name)).length, 2);
assert.strictEqual(p.admission.meds.find((m) => m.group === "Inpatient" && /candesartan/i.test(m.name)).dose, "8 mg");
{ const c = p.discharge.medChanges.find((x) => /candesartan/i.test(x.med)); assert.strictEqual(c.type, "Continued in hospital"); assert(/replaced the existing inpatient order/.test(c.reason)); }
// editing the dose in the popover before adding: home 8 mg -> inpatient 4 mg is logged as a dose change
const q = mk(); q.admission.meds.splice(4, 1);                                        // no inpatient candesartan
const e2 = MP.plan(q.admission.meds, [q.admission.meds[0]], deps); assert.strictEqual(e2[0].dup, null); e2[0].draft.dose = "4 mg"; MP.apply(q, e2, deps, { today: "2026-12-19" });
assert(/Home 8 mg → inpatient 4 mg|home 8 mg → inpatient 4 mg/.test(q.discharge.medChanges[0].reason)); assert.strictEqual(q.discharge.medChanges[0].type, "Dose changed"); assert.strictEqual(q.admission.meds.find((m) => m.group === "Inpatient" && /candesartan/i.test(m.name)).dose, "4 mg");
// bulk: PRN stays PRN, scheduled stays scheduled, counts and sub-counts update, log has one line each, re-applying adds nothing
const b = mk(); b.admission.meds.splice(4, 1);
const bulk = MP.plan(b.admission.meds, [b.admission.meds[2], b.admission.meds[3], b.admission.meds[1]], deps);
r = MP.apply(b, bulk, deps, { today: "2026-12-19" }); assert.deepStrictEqual([r.added, r.skipped], [3, 0]);
assert.deepStrictEqual(C(b), { home: { n: 4, sch: 3, prn: 1 }, inpt: { n: 4, sch: 3, prn: 1 } });   // insulin + furosemide + apixaban scheduled, lorazepam PRN
const lz = b.admission.meds.find((m) => m.group === "Inpatient" && /lorazepam/.test(m.name)); assert.strictEqual(lz.prn, true); assert.deepStrictEqual(lz.cls, ["Sedative"]);
assert.deepStrictEqual(b.admission.meds.find((m) => m.group === "Inpatient" && /furosemide/.test(m.name)).cls, ["Diuretic"]);
assert.strictEqual(b.discharge.medChanges.length, 3);
const again = MP.plan(b.admission.meds, b.admission.meds.filter((m) => m.group === "Home"), deps); assert(again.filter((e) => /lorazepam|furosemide|apixaban/.test(e.home.name)).every((e) => e.dup && e.dup.kind === "same" && e.decision === "skip"));
r = MP.apply(b, again, deps, { today: "2026-12-19" }); assert.strictEqual(r.added, 1);   // only candesartan (no inpatient order here) is new
assert.strictEqual(b.admission.meds.filter((m) => /apixaban/.test(m.name)).length, 2);
// persistence: plain JSON
const rt = JSON.parse(JSON.stringify(b)); assert.strictEqual(rt.admission.meds.find((m) => m.group === "Home" && /apixaban/.test(m.name)).inptStarted, true); assert.strictEqual(rt.discharge.medChanges[0].src, "promote");
// wiring: row button, bulk button, Continued-in-hospital type in the Medication changes dropdown
assert(/\$\{isHomeG\(m\.group\)&&!isIVF\(m\)\?promoCtl\(m,i\):''\}\$\{X\('admission\.meds',i\)\}/.test(html) && /isHomeG\(g\)\?promoBulkBtn\(\)/.test(html) && /'Continued in hospital'/.test(html) && /med-promote\.js\?v=/.test(html));
console.log("ok  Home -> Inpatient promotion");
