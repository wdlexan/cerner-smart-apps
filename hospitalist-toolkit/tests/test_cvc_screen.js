const assert = require("assert");
const CVC = require("../js/cvc-screen.js");
const run = o => CVC.evaluate(Object.assign({ age: 70, dx: [], labs: [] }, o));
const ids = r => r.matches.map(m => m.id);
const lab = (name, value, date) => ({ name, value, date: date || "2026-12-01" });

let r = run({ dx: ["CHF exacerbation", "COPD", "HTN"] });
assert.deepStrictEqual(ids(r), ["chronic", "vpsc"]);
assert.strictEqual(CVC.pill(r), "CVC: CA1");
assert.deepStrictEqual(ids(run({ age: 18, dx: ["HTN"] })), []);
assert.deepStrictEqual(ids(run({ dx: ["No history of CHF or COPD", "pulmonary hypertension", "Influenza vaccine given", "COVID-19 negative", "?cancer"] })), []);
// CKD: KCC / home dialysis excludes it from Chronic Disease, the manual choice wins
r = run({ dx: ["CKD stage 4"], context: "Followed by the Kidney Care Clinic." });
assert.deepStrictEqual(ids(r), ["vpsc"]);
assert.strictEqual(r.excluded.length, 1);
assert.ok(ids(run({ dx: ["CKD stage 4"], context: "Kidney Care Clinic", checks: { kcc: "off" } })).includes("chronic"));
assert.ok(!ids(run({ dx: ["CKD stage 3"], checks: { kcc: "on" } })).includes("chronic"));
// prediabetes by lab
r = run({ labs: [lab("Hemoglobin A1c", "6.2")] });
assert.deepStrictEqual(ids(r), ["chronic", "dmed", "prediab"]);
assert.ok(ids(run({ labs: [lab("Glucose Fasting", "6.5")] })).includes("prediab"));
assert.ok(!ids(run({ labs: [lab("Glucose Random", "6.5")] })).includes("prediab"));
assert.ok(!ids(run({ labs: [lab("HbA1c", "6.2", "2026-01-01"), lab("HbA1c", "5.6")] })).includes("prediab"));
assert.ok(!ids(run({ dx: ["T2DM"], labs: [lab("A1C", "6.2")] })).includes("prediab"));
assert.ok(!ids(run({ labs: [lab("A1C", "6.2")], context: "Started on insulin this admission" })).includes("prediab"));
assert.deepStrictEqual(ids(run({ dx: ["Type 1 diabetes"] })), []);
assert.deepStrictEqual(ids(run({ dx: ["Pre-diabetes"] })), ["chronic", "dmed"]);
// acute, caregiver, pills
r = run({ age: 40, dx: ["COVID-19 infection", "Kidney transplant"] });
assert.deepStrictEqual(ids(r), ["acute"]);
assert.strictEqual(CVC.pill(r), "CVC: CA3");
assert.ok(r.matches[0].flags.some(f => /Immunocompromised/.test(f)));
assert.deepStrictEqual(ids(run({ dx: [{ text: "Influenza A", resolved: true }] })), []);
assert.deepStrictEqual(ids(run({ checks: { caregiver: true } })), ["caregiver"]);
assert.strictEqual(CVC.pill(run({})), "");
// copied note
r = run({ dx: ["Metastatic lung cancer"] });
const t = CVC.referralText(r, { chs: true, pps: true });
assert.ok(/Palliative.*CA1/.test(t) && /Confirmed: CHS eligible; PPS ≥ 60%/.test(t) && /Not yet confirmed: Able to use a phone/.test(t));
// community virtual care tick
const V = "Will refer to community virtual care: have entered into Powercharts";
assert.strictEqual(CVC.VCARE, V);
assert.ok(CVC.referralText(run({}), { vcare: true }).endsWith("\n" + V));
assert.ok(!CVC.referralText(run({}), { vcare: false }).includes(V));
["", "# CHF: diuresing", "# CHF\n- diurese\n\n# AKI: better", "a\n"].forEach((t) => {
  const on = CVC.withVcare(t, true);
  assert.strictEqual(CVC.withVcare(on, true), on);
  assert.strictEqual(on.split(V).length, 2);
  assert.strictEqual(CVC.withVcare(on, false), t.replace(/\n+$/, ""));
});
assert.strictEqual(CVC.withVcare("a\n\n" + V + "\n\nb", false), "a\n\nb");
assert.ok(CVC.isBlank("\n" + V) && !CVC.isBlank("x\n" + V));
const SOAP = require("../js/soap-scaffold.js");
assert.ok(SOAP.prune(CVC.withVcare("# CHF: diuresing", true)).includes("\n\n" + V));
globalThis.CVC = CVC;
const FU = require("../js/followup-needed.js");
assert.strictEqual(FU.scan({ notes: [{ date: "2026-12-22", text: V }], noteDraft: { text: "- " + V } }).items.length, 0);
console.log("test_cvc_screen: all passed");
