// node tests/test_incidental.js
const assert = require("assert");
const IF = require("../js/incidental-findings.js");
const scan = (t) => IF.parseIncidentalFindings(t).map((f) => f.title);

assert.deepStrictEqual(scan("IMPRESSION:\n1. 14 mm branch-duct IPMN without worrisome features.\n2. Bosniak IIF renal cyst in the left kidney."),
  ["Incidental Branch-Duct IPMN", "Incidental Left Renal Cyst – Bosniak IIF"]);
assert.strictEqual(IF.parseIncidentalFindings("14 mm branch-duct IPMN without worrisome features")[0].size, "14 mm");
assert.deepStrictEqual(scan("Bosniak IIF renal cyst"), ["Incidental Renal Cyst – Bosniak IIF"]);

// negated or normal mentions are not flagged
["No pulmonary nodule.", "No suspicious lung nodules or masses.", "No evidence of intracranial aneurysm.", "No mass, nodule, or aneurysm.", "The adrenal nodule is not seen.",
  "No renal lesion, adrenal nodule or AAA.", "Negative for abdominal aortic aneurysm.", "Without pancreatic cyst.", "Bronchiectasis and ductal ectasia.", "Vertebral hemangioma at T8.", "The thyroid is unremarkable.", "Thyroid: no nodules.", "Thyroid without nodules."]
  .forEach((t) => assert.deepStrictEqual(scan(t), [], t));
// but a stable finding, or a positive one after a negative clause, is
assert.deepStrictEqual(scan("No change in the 6 mm pulmonary nodule."), ["Incidental Pulmonary Nodule"]);
assert.deepStrictEqual(scan("No pleural effusion, but there is a 9 mm lung nodule."), ["Incidental Pulmonary Nodule"]);
assert.deepStrictEqual(scan("No hydronephrosis. 2 cm adrenal adenoma on the right."), ["Incidental Right Adrenal Adenoma"]);

assert.deepStrictEqual(scan("Thyroid: 1.2 cm nodule in the right lobe."), ["Incidental Thyroid Nodule"]);
assert.deepStrictEqual(scan("Cyst in the pancreatic head measuring 2 cm."), ["Incidental Pancreatic Cyst"]);

// an aortic aneurysm is not an intracranial one
assert.deepStrictEqual(scan("4.2 cm infrarenal abdominal aortic aneurysm."), ["Incidental Abdominal Aortic Aneurysm"]);
assert.deepStrictEqual(scan("4 mm aneurysm of the anterior communicating artery."), ["Incidental Intracranial Aneurysm"]);
assert.deepStrictEqual(scan("Ground-glass nodule 8 mm in the right upper lobe."), ["Incidental Ground-Glass Pulmonary Nodule"]);
["Gallbladder polyp 6 mm.", "Splenic cyst.", "Coronary artery calcification.", "Calcified aortic valve.", "O-RADS 3 lesion.", "TI-RADS 4 nodule.", "Small meningioma.", "Pituitary microadenoma.", "Pineal cyst.", "Flash-filling lesion in segment 6."]
  .forEach((t) => assert.strictEqual(scan(t).length, 1, t));

// every card ends with the four closed-loop items, ids are unique, rationale never reaches the notebook
IF.ORDER.forEach((t) => {
  const c = IF.card(t), ids = IF.itemsOf(t).map((i) => i.id);
  assert.deepStrictEqual(c.groups[c.groups.length - 1].items.map((i) => i.id), ["u-close", "u-defer", "u-notified", "u-pcp"], t);
  assert.strictEqual(new Set(ids).size, ids.length, t);
});

// apply: one problem, plan without "Why", tests to review, PCP tracker, no duplicates on re-apply
const p = { admission: { problems: [] }, pending: [], discharge: { followup: [] } };
const f = IF.parseIncidentalFindings("14 mm branch-duct IPMN without worrisome features")[0];
assert.strictEqual(IF.apply(p, { finding: f, sel: [] }, "2026-12-31"), null);
IF.apply(p, { finding: f, sel: ["p-s1", "u-notified", "u-pcp"] }, "2026-12-31");
let x = p.admission.problems[0];
assert.strictEqual(x.text, "Incidental Branch-Duct IPMN");
assert.ok(/per 2024 Kyoto Guidelines/.test(x.plan) && /MRI\/MRCP in 6 months/.test(x.plan) && !/Why|\|\|/.test(x.plan));
assert.strictEqual(p.pending.length, 1);
assert.strictEqual(p.pending[0].expected, "2027-06-30");
assert.strictEqual(p.discharge.followup.length, 1);
x.plan += "\nDiscussed with daughter.";
IF.apply(p, { finding: f, sel: ["p-s2", "u-pcp"] }, "2026-12-31");
x = p.admission.problems[0];
assert.strictEqual(p.admission.problems.length, 1);
assert.strictEqual(p.pending.length, 1);
assert.strictEqual(p.discharge.followup.length, 1);
assert.ok(/Discussed with daughter/.test(x.plan) && !/18 months/.test(x.plan));
let d = IF.dischargeLines(p).join("\n");
assert.ok(/Branch-Duct IPMN/.test(d) && /notification of this finding is not documented/.test(d) && !/Why:/.test(d));
// a resulted test row survives a re-apply and is not added twice
p.pending[0].result = "stable";
IF.apply(p, { finding: f, sel: ["p-s2"] }, "2027-01-02");
assert.strictEqual(p.pending.length, 1);
assert.strictEqual(p.discharge.followup.length, 0);

// close-out resolves; close-out plus follow-up warns and stays open
const r = IF.parseIncidentalFindings("Bosniak II renal cyst")[0];
IF.apply(p, { finding: r, sel: ["r-12", "u-close"] }, "2026-12-31");
assert.strictEqual(p.admission.problems[1].status, "Resolved");
assert.ok(IF.conflicts("renal", ["r-12", "r-34"]));
IF.apply(p, { finding: r, sel: ["r-34"] }, "2026-12-31");
assert.strictEqual(p.admission.problems[1].status, "Watching");

// dismiss hides it from the imaging banner
const q = { admission: { problems: [] }, imaging: [{ impression: "Bosniak IIF renal cyst." }] };
assert.strictEqual(IF.fromNotebook(q).length, 1);
IF.dismiss(q, IF.fromNotebook(q)[0]);
assert.strictEqual(IF.fromNotebook(q).length, 0);
console.log("incidental findings: all tests passed");
