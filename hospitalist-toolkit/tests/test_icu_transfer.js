// ICU-to-ward transfer reconciliation: detection, negation and audit categories. Run: node tests/test_icu_transfer.js
const assert = require("assert"), U = require("../js/icu-transfer.js");
const on = (t) => U.detect([t]).on;
["Transferred from ICU yesterday", "Patient transferred from the CCU to ward", "step-down unit stay", "On HAU for 2 days", "extubated on Dec 3", "weaned off pressors", "off norepinephrine", "ICU transfer note", "Downgraded from MICU", "s/p ICU stay for sepsis", "came off vasopressors"].forEach((t) => assert(on(t), t));
["no ICU stay", "Declined ICU admission", "ICU not required", "did not require step-down", "Transferred to ICU for sepsis", "not for ICU, ward level care", "no extubation planned", "ICU team consulted", "Was not extubated"].forEach((t) => assert(!on(t), t));
const ctx = (o) => Object.assign({ text: "", inpt: [], home: [], lines: [], inptKnown: true, homeKnown: true }, o);
const ids = (r, c) => r.categories.find((x) => x.id === c).items;
let r = U.evaluate(ctx({ inpt: ["pantoprazole 40 mg IV daily", "quetiapine 25 mg HS", "hydrocortisone 50 mg IV q6h", "meropenem 1 g IV q8h", "vancomycin 1 g q12h", "heparin 5000 units SC TID", "sliding scale insulin"], text: "Foley in place. Right IJ central line. Arterial line removed. No NG tube." }));
assert.strictEqual(ids(r, "sup").length, 1); assert(/stress-ulcer/.test(ids(r, "sup")[0].detail));
assert.strictEqual(ids(r, "psy").length, 1); assert.strictEqual(ids(r, "ster").length, 1); assert.strictEqual(ids(r, "abx").length, 2); assert.strictEqual(ids(r, "vte").length, 1);
const lines = ids(r, "line").map((i) => i.label).join("|"); assert(/Foley/.test(lines) && /central|IJ/i.test(lines) && !/Arterial line|NG tube/.test(lines) && ids(r, "line").length === 2, lines);
assert(ids(r, "fluid").some((i) => /sliding/i.test(i.label)));
// chronic indication / home list downgrade
r = U.evaluate(ctx({ inpt: ["pantoprazole 40 mg daily"], home: ["pantoprazole 40 mg daily"], text: "admitted with GI bleed" })); assert.strictEqual(ids(r, "sup")[0].tone, "info");
r = U.evaluate(ctx({ inpt: ["omeprazole 20 mg"], text: "no GI bleed, no esophagitis" })); assert.strictEqual(ids(r, "sup")[0].tone, "act");
// held home meds: missing from inpatient orders flagged, present ones not
r = U.evaluate(ctx({ home: ["ramipril 5 mg daily", "metoprolol 50 mg BID", "atorvastatin 40 mg", "levothyroxine 100 mcg", "empagliflozin 10 mg", "amlodipine 5 mg", "apixaban 5 mg BID"], inpt: ["metoprolol 25 mg BID"] }));
const held = ids(r, "held").map((i) => i.label).join("|"); assert(/ACE/.test(held) && /Statin/.test(held) && /Levothyroxine/.test(held) && /SGLT2/.test(held) && /antihypertensive/.test(held) && !/Beta/.test(held), held);
assert(ids(r, "vte").some((i) => /apixaban/.test(i.label)));
// no inpatient list loaded -> says so; nothing else invented
r = U.evaluate(ctx({ inptKnown: false, home: ["ramipril 5 mg"] })); assert(/No inpatient order list/.test(ids(r, "held")[0].detail));
r = U.evaluate(ctx({ code: "", })); assert(/\[__\]/.test(ids(r, "code")[0].label));
r = U.evaluate(ctx({ code: "DNR", codeConfirmed: "with patient Dec 9" })); assert.strictEqual(ids(r, "code")[0].tone, "info");
// note lines are plain bullets
const nl = U.noteLines(U.evaluate(ctx({ inpt: ["pantoprazole 40 mg (Pantoloc) daily"] }))); assert(nl.every((l) => l.startsWith("- ") && !/[()]/.test(l)), nl.join("\n"));
console.log("icu-transfer tests passed");
