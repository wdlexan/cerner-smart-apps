// Labs tab: "Add to Problems" checkbox + "Labs reviewed" tab label. Run: node tests/test_round_labs_review.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const html = fs.readFileSync(path.join(__dirname, "../tools/round/index.html"), "utf8");
const g0 = html.indexOf("function gfrAlias("), g1 = html.indexOf("function egfrOf(");
const i0 = html.indexOf("function labProbText("), i1 = html.indexOf("function labProbToggle(");
const api = new Function("return (function(){" + html.slice(html.indexOf("const FREE_LABS=["), html.indexOf("]];", html.indexOf("const FREE_LABS=[")) + 3) + html.slice(html.indexOf("function labStrip("), html.indexOf("function slNum(")) + html.slice(g0, g1) + html.slice(i0, i1) + "\nreturn {labProbText,labProbIdx,labProbSet,labsUnreview,labsTabLabel};})()")();
const fm = (d) => (d === "2026-12-18" ? "Dec 18" : "");
const hb = { name: "Hemoglobin", unit: "g/L", latest: { value: "113", flag: "Low", date: "2026-12-18" } };
const P = () => ({ labs: [{}], admission: { problems: [{ text: "CHF", status: "Active" }] } });
const active = (p) => p.admission.problems.filter((x) => x.text && x.status !== "Resolved").length;
// (a) check / uncheck syncs with the Problems (N) count
const p = P();
assert.strictEqual(api.labProbText(hb, fm), "Hemoglobin 113 g/L (L) — Dec 18");
assert.strictEqual(api.labProbSet(p, hb, true, fm), true); assert.strictEqual(active(p), 2);
assert.strictEqual(api.labProbIdx(p, "Hemoglobin").length, 1);                       // checkbox shows checked
assert.strictEqual(api.labProbSet(p, hb, true, fm), false); assert.strictEqual(active(p), 2);   // no duplicate
assert.strictEqual(api.labProbSet(p, hb, false, fm), true); assert.strictEqual(active(p), 1);   // uncheck removes
assert.strictEqual(api.labProbSet(p, hb, false, fm), false);
const q = P(); q.admission.problems.push({ text: "Hemoglobin 98 g/L (L) — Dec 10", status: "Active" });  // hand-typed older entry counts as already on the list
assert.strictEqual(api.labProbIdx(q, "Hemoglobin").length, 1); assert.strictEqual(api.labProbSet(q, hb, true, fm), false);
assert.strictEqual(api.labProbIdx(q, "Hemo").length, 0);                              // whole test name only
assert.strictEqual(api.labProbIdx(q, "CHF").length, 0);
// (b) tab label
const r = P();
assert.strictEqual(api.labsTabLabel(r, 7), "Labs (7 abnormal)");
r.labsReviewed = true; assert(/^Labs \(7 abnormal .*✓ Reviewed.*\)$/.test(api.labsTabLabel(r, 7)));
assert.strictEqual(api.labsTabLabel({ labs: [] }, 0), "Labs");
// (c) edit / add / clear resets reviewed (labsUnreview is called from labCommit, mergeLabs, labReset, labsResetAll, clearLabs)
api.labsUnreview(r); assert.strictEqual(r.labsReviewed, false); assert.strictEqual(api.labsTabLabel(r, 7), "Labs (7 abnormal)");
for (const fn of ["labCommit", "mergeLabs", "labReset", "labsResetAll", "clearLabs"]) {
  const s = html.indexOf("function " + fn + "("), e = html.indexOf("\nfunction ", s + 10);
  assert(/labsUnreview\(p\)|labsReviewed=false/.test(html.slice(s, e)), fn + " must reset reviewed");
}
console.log("ok  labs reviewed / add to problems");
