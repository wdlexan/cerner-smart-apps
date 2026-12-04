// Diagnosis check: possible adrenal insufficiency / crisis can't-miss bundle. Run: node tests/test_dx_adrenal.js
const assert = require("assert"), DX = require("../tools/dx/dx.js");
const now = Date.now(), h = 36e5, iso = (t) => new Date(t).toISOString();
const ob = (loinc, name, v, unit, ago) => ({ resourceType: "Observation", status: "final", code: { coding: [{ system: "http://loinc.org", code: loinc, display: name }], text: name }, valueQuantity: { value: v, unit }, effectiveDateTime: iso(now - ago * h) });
const med = (name) => ({ resourceType: "MedicationRequest", status: "active", intent: "order", authoredOn: iso(now - 30 * h), medicationCodeableConcept: { text: name }, dosageInstruction: [{ text: "daily" }] });
const sbp = (v, ago) => ob("8480-6", "Systolic blood pressure", v, "mmHg", ago);
const hit = (r) => { const ctx = DX.buildContext(Object.assign({ encounters: [{ resourceType: "Encounter", status: "in-progress", period: { start: iso(now - 72 * h) } }], observations: [], medRequests: [], reports: [], orders: [], conditions: [], notes: [], failed: [], pending: [] }, r), { now });
  return JSON.stringify(DX.evaluate(ctx)).includes("Possible adrenal insufficiency"); };
assert(hit({ observations: [sbp(88, 6), sbp(90, 2), ob("2951-2", "Sodium", 128, "mmol/L", 3)] }), "low SBP + Na < 132");
assert(hit({ observations: [sbp(88, 6), sbp(90, 2), ob("2823-3", "Potassium", 5.8, "mmol/L", 3)] }), "low SBP + K > 5.2");
assert(hit({ observations: [sbp(88, 6), sbp(90, 2), ob("2345-7", "Glucose", 3.2, "mmol/L", 3)] }), "low SBP + glucose < 3.9");
assert(hit({ observations: [sbp(88, 6), sbp(90, 2)], medRequests: [med("prednisone 10 mg")] }), "low SBP + steroid");
assert(hit({ observations: [sbp(88, 6), sbp(90, 2)], medRequests: [med("pembrolizumab 200 mg")] }), "low SBP + checkpoint inhibitor");
assert(!hit({ observations: [sbp(88, 6), sbp(90, 2), ob("2951-2", "Sodium", 138, "mmol/L", 3)] }), "no clue: not triggered");
assert(!hit({ observations: [sbp(88, 2), ob("2951-2", "Sodium", 128, "mmol/L", 3)] }), "one low SBP is not persistent");
assert(!hit({ observations: [sbp(100, 6), sbp(102, 2), ob("2951-2", "Sodium", 128, "mmol/L", 3)] }), "SBP >= 95: not triggered");
console.log("ok  dx adrenal");
