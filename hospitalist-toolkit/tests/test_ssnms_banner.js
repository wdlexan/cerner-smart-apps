/* SS / NMS banner wiring in js/decline-watch.js (browser part run with a stub document). Run: node tests/test_ssnms_banner.js */
const assert = require("assert");
globalThis.document = { getElementById: () => null, createElement: () => ({ style: {}, appendChild() {} }), head: { appendChild() {} }, body: { appendChild() {} }, addEventListener() {}, removeEventListener() {} };
require("../js/decline-rules.js"); require("../js/decline-watch.js");
const DW = globalThis.DW; DW.attach({ patient: () => null });
const base = (raw, meds, extra) => Object.assign({ id: "p1", status: "active", admission: { raw, meds: (meds || []).map(name => ({ name })), medsRaw: "" }, notes: [], noteDraft: { text: "" }, labs: [] }, extra || {});
let n = 0; const t = (name, fn) => { fn(); n++; console.log("ok -", name); };

t("serotonin syndrome patient -> red SS card with culprits and the differentiator table", () => {
  const p = base("Temp 38.4 C, HR 112, agitation. Ankle clonus.", ["Sertraline 100 mg daily", "Tramadol 50 mg q6h PRN"]);
  const r = DW.results(p).filter(x => x.ssnms); assert.strictEqual(r.length, 1); assert.strictEqual(r[0].ssnms.id, "ss");
  const h = DW.html(p); assert(/Possible Serotonin Syndrome/.test(h) && /Culprit medications detected/.test(h) && /Sertraline/.test(h) && /Tramadol/.test(h));
  assert(/SS vs\. NMS Bedside Differentiator/.test(h) && /Hours \(&lt; 24 h\)/.test(h) && /cyproheptadine/.test(h)); assert(!/Suggested test:/.test(h));
});
t("NMS patient -> NMS card that lists Serum CK as a suggested test", () => {
  const p = base("Temp 38.9 C. Lead-pipe rigidity. Delirium.", ["Haloperidol 5 mg IM", "Quetiapine 25 mg qhs"]);
  const r = DW.results(p).filter(x => x.ssnms); assert.strictEqual(r.length, 1); assert.strictEqual(r[0].ssnms.id, "nms");
  const h = DW.html(p); assert(/Possible Neuroleptic Malignant Syndrome/.test(h) && /Haloperidol/.test(h) && /Quetiapine/.test(h) && /Suggested test:<\/b> Serum CK/.test(h));
  assert.deepStrictEqual(DW.ssnms(p).map(x => x.id), ["nms"]); assert.deepStrictEqual(DW.ssnms(p)[0].suggestTests, ["Serum CK (creatine kinase)"]);
});
t("a CK from the pasted labs (even normal) removes the CK suggestion; a chart CK > 1000 can trigger NMS", () => {
  const lab = v => ({ name: "Creatine kinase", value: v, unit: "U/L", date: new Date().toISOString().slice(0, 10) });
  const a = base("Temp 38.9 C. Lead-pipe rigidity. Delirium.", ["Haloperidol"], { labs: [lab("220")] }); assert.deepStrictEqual(DW.ssnms(a)[0].suggestTests, []);
  const b = base("HR 118, lethargic", ["Olanzapine"], { labs: [lab("3400")] }); assert.deepStrictEqual(DW.ssnms(b).map(x => x.id), ["nms"]);
});
t("latest daily note and today's draft count; quiet patient shows nothing; discharged patient is skipped", () => {
  const p = base("Admitted with UTI.", ["Haloperidol"], { notes: [{ date: "2026-12-06", text: "T 39.1, rigidity, somnolent" }] }); assert.deepStrictEqual(DW.ssnms(p).map(x => x.id), ["nms"]);
  assert.strictEqual(DW.ssnms(base("Admitted with UTI.", ["Sertraline"])).length, 0);
  assert.strictEqual(DW.ssnms(Object.assign(p, { status: "discharged" })).length, 0);
});
t("CK is a rule variable for custom thresholds", () => assert.deepStrictEqual(DW.parseThreshold("CK > 1000"), { v: "CK", op: ">", n: 1000, raw: "CK > 1000" }));
t("Suggested tests: NMS adds Serum CK (group Neuro & medication toxicity) only when no CK is known", () => {
  const TS = require("../js/test-suggest.js"), ctx = (labs) => ({ labs, vitals: { hr: 104 }, text: "Temp 38.9 C. Lead-pipe rigidity. Delirium.", meds: ["Haloperidol 5 mg", "Quetiapine 25 mg"], abx: [] });
  const ck = TS.suggest(ctx([])).filter(x => x.key === "ck"); assert.strictEqual(ck.length, 1); assert.strictEqual(ck[0].name, "Serum CK (creatine kinase)"); assert.strictEqual(ck[0].group, "Neuro & medication toxicity");
  assert.strictEqual(TS.suggest(ctx([{ name: "Creatine kinase", value: "300", date: "2026-12-06" }])).filter(x => x.key === "ck").length, 0);
  assert.strictEqual(TS.suggest({ labs: [], vitals: {}, text: "Temp 38.4 C, HR 112, agitation, ankle clonus", meds: ["Sertraline", "Tramadol"], abx: [] }).filter(x => x.key === "ck").length, 0);   // SS does not add CK
});
console.log(n + " passed");
