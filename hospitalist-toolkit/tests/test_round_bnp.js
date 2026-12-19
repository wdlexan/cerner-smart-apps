// NT-proBNP / BNP with no H/L in the source: reference-range fallback, checkbox, abnormal count. Run: node tests/test_round_bnp.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const html = fs.readFileSync(path.join(__dirname, "../tools/round/index.html"), "utf8");
const LabRef = require("../js/lab-reference.js");
const f0 = html.indexOf("const FREE_LABS=["), f1 = html.indexOf("]];", f0) + 3;
const cut = (a, b) => html.slice(html.indexOf(a), html.indexOf(b));
const src = html.slice(f0, f1) + "\n" + html.slice(html.indexOf("function slCanon("), html.indexOf("\n", html.indexOf("function slCanon(")))
  + "\n" + cut("function labGroups(", "function labLine(") + cut("function labReflag(", "function labRestore(")
  + cut("/* ---- eGFR: every spelling", "function egfrOf(") + html.slice(html.indexOf("function labAutoFlag("), html.indexOf("function mergeLabs("));
const A = new Function("window", "LabRef", "fmt", src + "\nreturn {slCanon,labGroups,isAbn,labAutoFlag,labApplyFlag};")({ LabRef }, LabRef, (d) => d);
const lab = (o) => Object.assign({ name: "NT proBNP", unit: "ng/L", value: "8149", flag: "", date: "2026-12-17", time: "04:41" }, o);
// aliases -> one canonical test each (NT-proBNP and BNP are never merged)
["NT proBNP", "nt probnp", "NT-proBNP", "ntprobnp", "NT-PROBNP"].forEach((n) => assert.strictEqual(LabRef.keyOf(n), "nt_probnp", n));
["BNP", "bnp", "Brain Natriuretic Peptide"].forEach((n) => assert.strictEqual(LabRef.keyOf(n), "bnp", n));
assert.strictEqual(A.slCanon("NT proBNP"), "NT-proBNP"); assert.strictEqual(A.slCanon("bnp"), "BNP");
// the failing row: no flag in the source -> High
const l = lab(); assert.strictEqual(A.labApplyFlag(l), true); assert.strictEqual(l.flag, "High"); assert.strictEqual(l.autoFlag, true);
// explicit flags stay highest priority; Normal is respected
const lo = lab({ flag: "Low" }); assert.strictEqual(A.labApplyFlag(lo), false); assert.strictEqual(lo.flag, "Low");
const nm = lab({ flag: "Normal", value: "9000" }); assert.strictEqual(A.labApplyFlag(nm), false); assert.strictEqual(nm.flag, "Normal");
// thresholds: > 125 ng/L (NT-proBNP), > 100 (BNP); pg/mL same number; ng/mL x 1000; unknown unit -> no flag
assert.strictEqual(A.labAutoFlag(lab({ value: "125" })), ""); assert.strictEqual(A.labAutoFlag(lab({ value: "126" })), "High"); assert.strictEqual(A.labAutoFlag(lab({ value: "300" })), "High");
assert.strictEqual(A.labAutoFlag(lab({ value: "80" })), ""); assert.strictEqual(A.labAutoFlag(lab({ unit: "pg/mL", value: "8149" })), "High"); assert.strictEqual(A.labAutoFlag(lab({ unit: "ng/mL", value: "0.1" })), "");
assert.strictEqual(A.labAutoFlag(lab({ name: "BNP", value: "100", unit: "pg/mL" })), ""); assert.strictEqual(A.labAutoFlag(lab({ name: "BNP", value: "101", unit: "pg/mL" })), "High");
assert.strictEqual(A.labAutoFlag(lab({ value: "<50" })), "");
// thresholds are configurable, and new tests can be added to the same module
assert.strictEqual(LabRef.configure("nt_probnp", { hi: 450 }), true); assert.strictEqual(A.labAutoFlag(lab({ value: "300" })), ""); assert.strictEqual(A.labAutoFlag(lab({ value: "8149" })), "High"); LabRef.configure("nt_probnp", { hi: 125 });
assert.strictEqual(LabRef.addRule({ key: "tsh2", re: /^tsh2\b/i, lo: 0.3, hi: 4.5, units: [[/mu\/l/, 1]] }), true); assert.strictEqual(LabRef.flag({ name: "TSH2", value: "9", unit: "mU/L" }), "High");
// Labs tab: pill, checkbox and "Labs (N abnormal)" count
const p = { labs: [lab(), { name: "Sodium", unit: "mmol/L", value: "140", flag: "", date: "2026-12-17", time: "04:41" }] };
p.labs.forEach((x) => A.labApplyFlag(x));
const gs = A.labGroups(p), nt = gs.find((x) => x.name === "NT-proBNP");
assert(nt && A.isAbn(nt.latest)); assert.strictEqual(gs.filter((x) => A.isAbn(x.latest)).length, 1);      // abnormal count = 1 (sodium normal)
assert(/isAbn\(x\.latest\)\?`<input type="checkbox" class="labprob"/.test(html));                         // abnormal rows get the add-to-Problems checkbox
assert(/class="\$\{isAbn\(l\)\?\(\/Critical\/\.test\(l\.flag\)\?'flag red':'flag amb'\):''\}"/.test(html)); // amber pill on abnormal values
assert(/labApplyFlag\(l,p\.sex\)\?1:0\),0\)\)save\(\);\}catch\(e\)\{\}[^\n]*\n\s*const c=counts\(p\)/.test(html));   // flags back-filled before the tab label is counted
console.log("ok  NT-proBNP / BNP reference-range flagging");
