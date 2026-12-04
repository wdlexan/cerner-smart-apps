// Daily Note <-> Physical Exam bridge (js/exam-bridge.js) and the lesion sentence builder. Run from hospitalist-toolkit/: node tests/test_exam_bridge.js
const assert = require("assert"), EB = require("../js/exam-bridge.js");
let n = 0; const t = (name, f) => { f(); n++; };
t("scan keywords", () => {
  assert.deepStrictEqual(EB.scan("# CHF exacerbation\n# Cellulitis L leg").sort(), ["cvs", "skin"]);
  assert.ok(EB.scan("stroke with weakness").includes("neuro"));
  const d = EB.scan("Delirium, COPD"); assert.ok(d.includes("psych") && d.includes("neuro") && d.includes("resp"));
  assert.deepStrictEqual(EB.scan("no edema, no rash, denies weakness"), []);
});
const exam = "PHYSICAL EXAMINATION (2026-12-04 09:00)\nVitals: HR 80\nCardiovascular: Regular rate and rhythm.";
t("merge under O:", () => {
  const r = EB.merge("Hospital day 3\nS: ok\nO:\nA: x\n# CHF:", exam).split("\n");
  assert.strictEqual(r[2], "O:"); assert.ok(/^PHYSICAL EXAMINATION/.test(r[3])); assert.strictEqual(r[6], "A: x");
});
t("merge replaces, never duplicates", () => {
  const first = EB.merge("S: ok\nO:\nA: x", exam);
  const again = EB.merge(first, exam.replace("HR 80", "HR 92").replace("09:00", "10:00"));
  assert.strictEqual((again.match(/PHYSICAL EXAMINATION/g) || []).length, 1); assert.ok(again.includes("HR 92") && !again.includes("HR 80")); assert.ok(again.includes("A: x"));
});
t("merge with ROS block + no header", () => {
  const ros = "REVIEW OF SYSTEMS (d)\nConstitutional: Denies fever.\n\nPHYSICAL EXAMINATION (d)\nGeneral: Well.";
  const a = EB.merge("x\n# P1:\n  S:", ros); assert.ok(a.indexOf("REVIEW") < a.indexOf("# P1"));
  const b = EB.merge(a, "General: Unwell."); assert.ok(!b.includes("Denies fever") || b.includes("PHYSICAL")); assert.strictEqual((b.match(/PHYSICAL EXAMINATION/g) || []).length, 1);
  assert.ok(b.includes("# P1:") && b.includes("  S:"));
});
t("merge before first problem / append", () => {
  assert.ok(EB.merge("Hospital day 2\n# CHF: plan", exam).indexOf("PHYSICAL") < EB.merge("Hospital day 2\n# CHF: plan", exam).indexOf("# CHF"));
  assert.ok(EB.merge("", exam).startsWith("PHYSICAL EXAMINATION"));
  assert.ok(EB.merge("free text only", exam).startsWith("free text only\n\nPHYSICAL"));
});
t("lesion sentence", () => {
  const s = EB.lesionSentence({ primary: "Plaque (≥1 cm raised)", features: ["Warm", "Tender", "Erythematous (blanching)"], config: ["Ill-defined / spreading", "Borders marked with pen"], loc: ["left shin"], size: "8 × 5 cm" });
  assert.strictEqual(s, "8 × 5 cm warm, tender, blanching erythematous plaque with ill-defined, spreading borders over the left shin (borders marked)");
  assert.strictEqual(EB.lesionSentence({ pressure: "Stage 2", loc: ["back / sacrum"], size: "3 cm" }), "3 cm pressure injury, stage 2 over the back / sacrum");
  assert.ok(/^Anterior/.test("Anterior") && EB.lesionSentence({ primary: "Papule (<1 cm raised)", size: "anterior" }).toLowerCase().includes("papule, anterior"));
});
console.log("test_exam_bridge: " + n + " groups passed");
