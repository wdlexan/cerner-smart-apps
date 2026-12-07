/* Serotonin syndrome / NMS screens (js/decline-rules.js). Run: node tests/test_ssnms.js */
const assert = require("assert"), D = require("../js/decline-rules.js");
const ss = (text, meds, labs) => D.evaluateSerotoninSyndrome({ text, meds }, labs), nms = (text, meds, labs, vitals) => D.evaluateNMS({ text, meds, vitals }, labs);
let n = 0; const t = (name, fn) => { fn(); n++; console.log("ok -", name); };

t("SS: sertraline + tramadol, T 38.4, HR 112, agitation, ankle clonus triggers", () => {
  const r = ss("Temp 38.4 C, HR 112, agitation. Ankle clonus on exam.", "Sertraline 100 mg PO daily\nTramadol 50 mg PO q6h PRN");
  assert(r.triggered); assert.deepStrictEqual(r.culprits.map(x => x.drug), ["sertraline", "tramadol"]); assert(/clonus/.test(r.why));
});
t("SS: one serotonergic med + clonus alone triggers; no neuro sign and no fever does not", () => {
  assert(ss("ankle clonus", "Fentanyl patch").triggered);
  assert(!ss("calm, afebrile, HR 78", "Sertraline 50 mg\nTramadol 50 mg").triggered);
});
t("SS: >=2 meds + fever triggers; 1 med + tremor + tachycardia triggers; 1 med + fever only does not", () => {
  assert(ss("T 38.6", "Citalopram\nOndansetron PRN").triggered);
  assert(ss("tremor, HR 108", "Linezolid").triggered);
  assert(!ss("T 38.6", "Linezolid").triggered);
});
t("SS: negated findings and allergy lines are ignored", () => {
  assert(!ss("No clonus, no hyperreflexia. Denies myoclonus.", "Sertraline").triggered);
  assert(!ss("Allergies: tramadol, codeine\nankle clonus", "").triggered);
  assert(ss("no fever, ankle clonus present", "Sertraline").triggered);   // the comma ends the negation
});
t("SS: chart vitals win over note text; BP > 140/90 counts as autonomic", () => {
  assert(ss("tremor", "Venlafaxine", null).triggered === false);
  assert(D.evaluateSerotoninSyndrome({ text: "tremor", meds: "Venlafaxine", vitals: { Temp: 38.5 } }).triggered);
  assert(ss("tremor. BP 150/95", "Venlafaxine").triggered);
});
t("NMS: haloperidol + quetiapine, T 38.9, lead-pipe rigidity, delirium triggers and suggests CK", () => {
  const r = nms("Temp 38.9 C. Lead-pipe rigidity. Delirium.", "Haloperidol 5 mg IM\nQuetiapine 25 mg qhs");
  assert(r.triggered); assert.deepStrictEqual(r.suggestTests, ["Serum CK (creatine kinase)"]); assert.deepStrictEqual(r.culprits.map(x => x.drug), ["haloperidol", "quetiapine"]);
});
t("NMS: no CK suggestion when a CK is already known (text, object or lab list)", () => {
  assert.deepStrictEqual(nms("T 39. rigidity. delirium. CK 5,400", "Haloperidol").suggestTests, []);
  assert.deepStrictEqual(nms("T 39. rigidity. delirium.", "Haloperidol", { CK: 180 }).suggestTests, []);
  assert.deepStrictEqual(nms("T 39. rigidity. delirium.", "Haloperidol", [{ name: "Creatine kinase", value: "250", date: "2026-12-06" }]).suggestTests, []);
});
t("NMS: CK > 1000 alone satisfies the second group; HR > 100 satisfies the third", () => {
  assert(nms("HR 112. CK 2400", "Olanzapine").triggered);
  assert(!nms("HR 112. CK 400", "Olanzapine").triggered);
});
t("NMS: held / missed levodopa is the exposure; levodopa given normally is not", () => {
  const r = nms("Parkinson disease. Levodopa held x 3 days for NPO. rigidity, T 38.5, lethargic", "");
  assert(r.triggered); assert(r.culprits[0].drug === "levodopa" && r.culprits[0].held);
  assert(nms("missed Sinemet doses, T 38.2, cogwheel, somnolent", "").triggered);
  assert(!nms("T 38.5, rigidity, lethargic", "Carbidopa-levodopa 100/25 TID").triggered);
});
t("NMS: needs the third group and the second group", () => {
  assert(!nms("T 38.9. rigidity. alert and oriented, HR 80", "Haloperidol").triggered);
  assert(!nms("delirium, HR 110", "Haloperidol").triggered);
  assert(!nms("T 38.9, delirium", "").triggered);   // no dopaminergic / antagonist exposure
});
t("metoclopramide counts for both screens", () => {
  assert(ss("clonus", "Metoclopramide 10 mg").triggered); assert(nms("T 38.6 rigidity somnolent", "Metoclopramide 10 mg").triggered);
});
t("compare table has the four rows", () => assert.deepStrictEqual(D.SSNMS_COMPARE.map(r => r.k), ["Onset", "Neuromuscular exam", "Labs", "Immediate action"]));
console.log(n + " passed");
