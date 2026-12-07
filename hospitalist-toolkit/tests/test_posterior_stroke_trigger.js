/* node tests/test_posterior_stroke_trigger.js - compound posterior-circulation symptoms ("vertigo and diplopia") trigger the Stroke tab / nudge before "stroke" is written */
const assert = require("assert");
const R = require("../suggest-rules.js"), S = require("../tools/stroke/stroke.js");
let n = 0; const t = (name, fn) => { fn(); n++; console.log("ok -", name); };
const launcher = txt => { const h = R.topicHits(txt); return h.stroke ? [...h.stroke] : []; };
const strokeTab = txt => S.posterior({ notes: [{ text: txt }], arrival: null }, { cts: [] }, {});
const sugKeys = txt => (R.suggest({ text: txt, labs: {}, conditions: [], meds: [] }) || []).map(x => x.key || x.tool);

t("minimal phrase 'vertigo and diplopia' triggers launcher and Stroke tab (no 'stroke' written)", () => {
  assert.deepStrictEqual(launcher("vertigo and diplopia"), ["vertigo + diplopia"]);
  const r = strokeTab("vertigo and diplopia"); assert(r.suspect && r.compound);
  assert(sugKeys("vertigo and diplopia").includes("stroke")); });
t("'vertigo, no diplopia' triggers nothing posterior (negated co-symptom)", () => {
  assert.deepStrictEqual(launcher("vertigo, no diplopia"), []); assert.strictEqual(strokeTab("vertigo, no diplopia").suspect, false);
  assert.deepStrictEqual(launcher("Vertigo, denies diplopia"), []); assert.strictEqual(strokeTab("Vertigo, denies diplopia").suspect, false);
  assert(!sugKeys("vertigo, no diplopia").includes("stroke")); });
t("vertigo or dizziness + each listed co-symptom triggers both", () => {
  ["diplopia", "dysarthria", "dysphagia", "dysphonia", "hoarse voice", "ataxia", "dysmetria", "nystagmus", "skew deviation", "Horner syndrome", "ptosis", "miosis", "crossed sensory loss"].forEach(c => {
    ["vertigo", "dizziness"].forEach(v => { const x = v + " and " + c; assert(launcher(x).length, "launcher: " + x); assert(strokeTab(x).suspect, "stroke tab: " + x); }); }); });
t("vertigo alone, or a co-symptom with vertigo negated, does not trigger the compound rule", () => {
  assert.deepStrictEqual(launcher("vertigo only, resolved with Epley"), []); assert.deepStrictEqual(launcher("no vertigo, dysphagia"), []); assert.deepStrictEqual(launcher("dizzy on standing"), []); });
t("direct triggers still fire", () => {
  ["posterior stroke", "posterior circulation concern", "cerebellar stroke", "brainstem infarct", "Wallenberg syndrome", "PICA infarct", "SCA infarct", "AICA territory", "basilar artery occlusion", "vertebral artery dissection"].forEach(x => {
    assert(launcher(x).length, "launcher: " + x); assert(strokeTab(x).suspect, "stroke tab: " + x); });
  assert.deepStrictEqual(launcher("no brainstem involvement"), []); });
t("SCA only counts as an artery (not cardiac arrest / sickle cell)", () => {
  assert.deepStrictEqual(launcher("post sudden cardiac arrest (SCA), dizzy"), []); assert.deepStrictEqual(launcher("sickle cell anemia SCA, dizzy"), []); });
t("BPPV / peripheral vertigo: no trigger from vertigo or positional nystagmus alone", () => {
  assert.deepStrictEqual(launcher("BPPV, vertigo with positional nystagmus on Dix-Hallpike"), []); assert.strictEqual(strokeTab("BPPV, vertigo with positional nystagmus on Dix-Hallpike").suspect, false);
  assert.deepStrictEqual(launcher("peripheral vertigo with nystagmus"), []); assert.strictEqual(strokeTab("peripheral vertigo with nystagmus").suspect, false); });
t("BPPV wording does not hide a real central co-symptom", () => {
  assert.deepStrictEqual(launcher("BPPV? vertigo and diplopia"), ["vertigo + diplopia"]); assert(strokeTab("BPPV? vertigo and diplopia").suspect);
  assert(launcher("peripheral vertigo vs central, now dysarthria and vertigo").length); });
t("'not peripheral' does not count as a BPPV statement", () => { assert(launcher("vertigo with nystagmus, not BPPV").length); assert(strokeTab("vertigo with nystagmus, not BPPV").suspect); });
console.log(n + " groups passed");
