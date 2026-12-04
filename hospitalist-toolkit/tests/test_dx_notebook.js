// Diagnosis check <- notebook bridge (js/dx-notebook.js + tools/dx/dx.js). Run from hospitalist-toolkit/: node tests/test_dx_notebook.js
const assert = require("assert"); global.DX = require("../tools/dx/dx.js"); const N = require("../js/dx-notebook.js"), RWmod = null;
const day = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const vit = (t) => { const o = {}; let m = t.match(/Tmax\s*(\d\d(?:\.\d)?)/i); if (m) o.tmax = +m[1]; m = t.match(/HR\s*(\d+)/); if (m) o.hr = +m[1]; m = t.match(/(\d+)\s*L NP/); if (m) o.o2 = { on: true, flow: +m[1] }; return o; };
const p = { id: "a1", name: "T", age: 71, sex: "M", admitDate: day(3), reason: "Community acquired pneumonia", admission: { raw: "HPI: pneumonia. Tmax 38.9 HR 112, 4 L NP", problems: [{ text: "Pneumonia", status: "Active" }, { text: "Heart failure", status: "Resolved" }], meds: [{ name: "Metformin", group: "Home med" }, { name: "Enoxaparin", group: "Inpatient", dose: "40 mg" }] },
  labs: [{ name: "Creat", value: "180", unit: "umol/L", date: day(2), time: "06:00" }, { name: "Creat", value: "120", unit: "umol/L", date: day(3), time: "06:00" }, { name: "Lactate", value: "3.1", unit: "mmol/L", date: day(0), time: "06:00" }, { name: "WBC", value: "17", unit: "10*9/L", date: day(0), time: "06:00" }],
  abx: [{ drug: "ceftriaxone", route: "IV", start: day(3), days: 7 }], notes: [{ date: day(1), text: "Still febrile, Tmax 38.6, HR 108, 4 L NP. Continue ceftriaxone." }], imaging: [], noteDraft: { date: day(0), text: "" } };
// resources: admission date, problems, labs, meds, abx
const r = N.resources(p, Date.now(), { vitals: vit });
assert.strictEqual(r.encounters.length, 1); assert.deepStrictEqual(r.conditions.map(c => c.code.text), ["Pneumonia", "Community acquired pneumonia"], "active only, reason added");
assert.ok(r.observations.filter(o => o.category[0].coding[0].code === "laboratory").length === 4); assert.ok(r.observations.some(o => o.code.text === "Creatinine"));
assert.ok(r.medRequests.some(m => /ceftriaxone/.test(m.medicationCodeableConcept.text)) && r.medRequests.some(m => /enoxaparin/i.test(m.medicationCodeableConcept.text)) && !r.medRequests.some(m => /metformin/i.test(m.medicationCodeableConcept.text)), "home meds left out");
// the real engine reads it: hospital day from the notebook admit date, not-improving fires
const res = DX.evaluate(DX.buildContext(r, { now: Date.now() })); assert.strictEqual(res.ctx.hospitalDay, 4);
const s = N.evaluate(p, Date.now(), { vitals: vit }); assert.ok(s.n >= 1, "prompts " + s.n); assert.strictEqual(s.day, 4); assert.ok(s.prompts.some(x => /Day 4 not improving/.test(x.short)), JSON.stringify(s.prompts.map(x => x.short)));
// quiet patient -> 0 prompts
const q = N.evaluate({ id: "q", admitDate: day(0), reason: "CHF", admission: { raw: "", problems: [{ text: "Heart failure" }] }, labs: [] }, Date.now(), { vitals: vit }); assert.strictEqual(q.n, 0); assert.strictEqual(q.cantMiss, false);
// can't-miss: S. aureus in a blood culture (from FHIR-shaped data merged with the notebook)
const fhir = { patient: { resourceType: "Patient", id: "cerner1", birthDate: "1955-01-01" }, encounters: [], observations: [{ resourceType: "Observation", id: "bc", status: "final", code: { text: "Blood culture" }, effectiveDateTime: new Date(Date.now() - 3600e3).toISOString(), valueString: "Staphylococcus aureus in 2 of 2 bottles" }], conditions: [], medRequests: [], reports: [], notes: null };
const merged = N.merge(fhir, r); assert.strictEqual(merged.encounters.length, 1, "notebook admit date fills the missing encounter"); assert.ok(merged.conditions.length >= 2);
const ms = N.summary(DX.evaluate(DX.buildContext(merged, { now: Date.now() }))); assert.ok(ms.cantMiss && ms.prompts.some(x => /Staphylococcus aureus/i.test(x.title)), JSON.stringify(ms.prompts.map(x => x.title)));
// FHIR wins on the same lab name + day
const f2 = { encounters: [{ resourceType: "Encounter", status: "in-progress", period: { start: new Date(Date.now() - 9 * 864e5).toISOString() } }], observations: [{ resourceType: "Observation", id: "x", status: "final", code: { text: "Creatinine" }, effectiveDateTime: new Date(Date.now() - 2 * 864e5).toISOString(), valueQuantity: { value: 99, unit: "umol/L" } }] };
const m2 = N.merge(f2, r); assert.strictEqual(m2.encounters.length, 1); assert.ok(new Date(m2.encounters[0].period.start) < new Date(day(5) + "T00:00:00"), "FHIR encounter kept"); const kd = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10), same = m2.observations.filter(o => o.code.text === "Creatinine" && String(o.effectiveDateTime).slice(0, 10) === kd); assert.strictEqual(same.length, 1); assert.strictEqual(same[0].valueQuantity.value, 99, "FHIR value wins");
// summary line + note merge
const ln = N.line(s); assert.ok(/^Diagnosis check \(Day 4\): \d+ prompts? reviewed/.test(ln[0])); assert.deepStrictEqual(N.line({ n: 0, prompts: [], day: 2 }), ["Diagnosis check (Day 2): no prompts to review."]);
let note = N.mergeNote("S: x\nA/P:\n# Pneumonia: abx", ln); assert.strictEqual(note.split("\n")[2], ln[0]);
note = N.mergeNote(note, ["Diagnosis check (Day 4): no prompts to review."]); assert.strictEqual((note.match(/Diagnosis check/g) || []).length, 1); assert.ok(note.includes("# Pneumonia: abx"));
assert.ok(N.mergeNote("Hospital day 3\n# AKI", ln).indexOf("A/P:") < N.mergeNote("Hospital day 3\n# AKI", ln).indexOf("# AKI")); assert.ok(N.mergeNote("", ln).startsWith("A/P:\nDiagnosis check"));
// matching a FHIR patient to a notebook patient
assert.strictEqual(N.matchPatient([{ id: "a1", mrn: "M-123" }], { id: "x", identifier: [{ value: "m123" }] }).id, "a1"); assert.strictEqual(N.matchPatient([{ id: "a1" }], { id: "pdfpt-nb-a1" }).id, "a1"); assert.strictEqual(N.matchPatient([{ id: "a1", mrn: "1" }], { id: "z", identifier: [{ value: "2" }] }), null);
// shared cache needs sessionStorage: simulate
global.sessionStorage = (() => { const m = {}; return { getItem: k => m[k] || null, setItem: (k, v) => { m[k] = v; } }; })();
N.share("pdfpt-nb-a1", { n: 3, cantMiss: false, prompts: [], day: 4 }, p); assert.strictEqual(N.shared("pdfpt-nb-a1", p).n, 3); p.labs.push({ name: "K", value: "5", date: day(0) }); assert.strictEqual(N.shared("pdfpt-nb-a1", p), null, "stale after notebook change");
console.log("test_dx_notebook: all passed");
