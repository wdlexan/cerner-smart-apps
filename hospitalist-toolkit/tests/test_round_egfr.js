// eGFR: alias normalisation, Problem List sync, "My patients" chip, persistence. Run: node tests/test_round_egfr.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const html = fs.readFileSync(path.join(__dirname, "../tools/round/index.html"), "utf8");
const cut = (a, b) => { const i = html.indexOf(a); assert(i >= 0, a); return html.slice(i, html.indexOf(b, i)); };
const f0 = html.indexOf("const FREE_LABS=["), f1 = html.indexOf("]];", f0) + 3;
const src = html.slice(f0, f1) + "\n" + html.slice(html.indexOf("function slCanon("), html.indexOf("\n", html.indexOf("function slCanon(")))
  + "\n" + cut("function labGroups(", "function labLine(") + cut("function labReflag(", "function labRestore(") + cut("/* ---- eGFR: every spelling", "function labProbToggle(");
const fmt = (d) => ({ "2026-12-18": "Dec 18" }[d] || "");
const A = new Function("fmt", "esc", src + "\nreturn {slCanon,gfrAlias,egfrOf,egfrSync,egfrChip,labGroups,isAbn,labProbText,labProbIdx,labProbSet,labReflag};")(fmt, (x) => String(x));
const row = () => ({ name: "eGlomerular Filtration Rate", unit: "mL/min/1.73m2", value: "19", flag: "Low", date: "2026-12-18", time: "12:43" });
const P = () => ({ labs: [row()], admission: { problems: [{ text: "CHF", status: "Active" }] } });
const active = (p) => p.admission.problems.filter((x) => x.text && x.status !== "Resolved").length;
// 1. aliases (unit text ignored)
["eGlomerular Filtration Rate", "eglomerular filtration rate", "eGFR", "egfr", "GFR", "Estimated GFR", "Glomerular Filtration Rate", "eGlomerular Filtration Rate mL/min/1.73m2", "eGlomerular Filtration Rate mL/min/1.73m²", "eGFR (CKD-EPI)"]
  .forEach((n) => { assert.strictEqual(A.gfrAlias(n), true, n); assert.strictEqual(A.slCanon(n), "eGFR", n); });
["Creatinine", "Hemoglobin A1c", "Urine GFR something else"].forEach((n) => assert.strictEqual(A.gfrAlias(n), false, n));
assert.strictEqual(A.labReflag({ name: "eGlomerular Filtration Rate", value: "19", unit: "mL/min/1.73m2" }).flag, "Low");
const p = P();
const g = A.labGroups(p); assert.strictEqual(g.length, 1); assert.strictEqual(g[0].name, "eGFR"); assert.strictEqual(A.isAbn(g[0].latest), true);
// two spellings merge into one test
p.labs.push({ name: "eGFR", unit: "mL/min/1.73m2", value: "25", flag: "Low", date: "2026-12-17", time: "06:00" });
assert.strictEqual(A.labGroups(p).length, 1); assert.strictEqual(A.labGroups(p)[0].vals.length, 2); p.labs.pop();
// 2. Problem List sync, no duplicates, badge count
assert.strictEqual(A.labProbText(g[0], fmt), "eGFR 19 mL/min/1.73m² (L) — Dec 18");
assert.strictEqual(A.labProbSet(p, g[0], true, fmt), true); assert.strictEqual(active(p), 2);
assert.strictEqual(A.labProbIdx(p, "eGlomerular Filtration Rate").length, 1);        // stays checked under either name
assert.strictEqual(A.labProbSet(p, g[0], true, fmt), false); assert.strictEqual(active(p), 2);
p.labs[0].value = "17"; assert.strictEqual(A.labProbSet(p, A.labGroups(p)[0], true, fmt), true);   // checked again after a change: entry is updated, not duplicated
assert.strictEqual(active(p), 2); assert(/eGFR 17 /.test(p.admission.problems[1].text));
assert.strictEqual(A.labProbSet(p, A.labGroups(p)[0], false, fmt), true); assert.strictEqual(active(p), 1);
// hand-typed older entry counts as present
const q = P(); q.admission.problems.push({ text: "eGlomerular Filtration Rate 22 (L)", status: "Active" });
assert.strictEqual(A.labProbIdx(q, "eGFR").length, 1);
// 3. My patients chip + persistence
const r = P(); A.egfrSync(r);
assert.strictEqual(r.labs[0].name, "eGFR");                                           // canonical name stored
assert.strictEqual(r.egfr.key, "egfr"); assert.strictEqual(r.egfr.label, "eGFR"); assert.strictEqual(r.egfr.num, 19); assert.strictEqual(r.egfr.date, "2026-12-18"); assert.strictEqual(r.egfr.time, "12:43");
const chip = A.egfrChip(r); assert(/class="badge red egfr-chip"/.test(chip)); assert(/>eGFR 19L</.test(chip)); assert(/Dec 18 12:43/.test(chip));
const back = JSON.parse(JSON.stringify(r)); assert.strictEqual(back.egfr.value, "19");                // survives localStorage / JSON export / Drive file
assert(/>eGFR 19L</.test(A.egfrChip(back)));
const mid = P(); mid.labs[0].value = "45"; mid.labs[0].flag = "Low"; assert(/badge amb/.test(A.egfrChip(mid)));
const norm = P(); norm.labs[0].value = "85"; norm.labs[0].flag = ""; assert(!/red|amb/.test(A.egfrChip(norm).replace("badge  egfr", "")) || /badge  egfr-chip|badge egfr-chip/.test(A.egfrChip(norm)));
const fromProb = { labs: [], admission: { problems: [{ text: "eGFR 19 mL/min/1.73m² (L) — Dec 18", status: "Active" }] } }; assert(/>eGFR 19L</.test(A.egfrChip(fromProb)));
assert.strictEqual(A.egfrChip({ labs: [], admission: { problems: [] } }), "");
// wiring
assert(/\$\{egfrChip\(p\)\}/.test(html) && /function save\(\)\{try\{\(S\.patients\|\|\[\]\)\.forEach\(egfrSync\)/.test(html));
console.log("ok  eGFR aliases / problem sync / My patients chip");
