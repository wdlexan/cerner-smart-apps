/* node tests/test_round_freelabs.js : undated, dictated-style lab lists in the Rounding notebook (freeLabs). Made-up values only. */
const fs = require("fs"), path = require("path");
const html = fs.readFileSync(path.join(__dirname, "../tools/round/index.html"), "utf8");
// shared H/L helper (labAutoFlag / labApplyFlag / labReflag) lives outside the sliced region: prepend it
global.LabRef = require("../js/lab-reference.js"); global.window = { LabRef };
const _i = html.indexOf("function labReflag("), _fs = html.slice(_i, html.indexOf("\n", html.indexOf("note:''};}", _i)) + 1);
const _j = html.indexOf("function labAutoFlag("), _hs = html.slice(_j, html.indexOf("function mergeLabs(")).split("\n").filter((l) => /^function lab(AutoFlag|ApplyFlag)/.test(l)).join("\n");
const FLAGSRC = "let LAB_SEX='';" + _fs + "\n" + _hs + "\n";
const a = html.indexOf("const FREE_LABS="), b = html.indexOf("function mergeLabs(");
const { freeLabs } = new Function(FLAGSRC + html.slice(a, b) + "; return { freeLabs };")();
const X = require("../pdf-extract.js");
let fail = 0; const ok = (n, c, x) => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + n + (!c && x !== undefined ? " | " + JSON.stringify(x).slice(0, 400) : "")); };

const txt = "White blood cell count 3.1 hemoglobin 136 platelets 120 Sodium 136 potassium 4.1 Calcium 2.23, magnesium 0.8, phosphorus 0.73 Creatinine 71 eGFR 93 Bilirubin 7 ALT 22 GGT 16 albumin 36 Lipase 33 CRP 25 point Urinalysis 4+ blood 3+ leukocytes positive for";
const L = freeLabs(txt, "2026-11-28"), v = (n) => (L.find((x) => x.name === n) || {}).value;
const want = { WBC: "3.1", Hemoglobin: "136", "Platelet Count": "120", Sodium: "136", Potassium: "4.1", Calcium: "2.23", Magnesium: "0.8", Phosphate: "0.73",
  Creatinine: "71", eGFR: "93", "Bilirubin Total": "7", ALT: "22", GGT: "16", Albumin: "36", Lipase: "33", "C Reactive Protein": "25" };
Object.entries(want).forEach(([n, w]) => ok(n + " " + w, v(n) === w, L.map((x) => x.name + "=" + x.value)));
ok("17 results (16 numbers + urinalysis)", L.length === 17, L.map((x) => x.name + "=" + x.value));
ok("urinalysis kept as words", /4\+ blood 3\+ leukocytes/.test(v("Urinalysis") || ""), v("Urinalysis"));
ok("all dated to the given date and tagged", L.every((x) => x.date === "2026-11-28" && x.src === "note"));
ok("flags: WBC low, platelets low, CRP high, K normal", L.find((x) => x.name === "WBC").flag === "Low" && L.find((x) => x.name === "Platelet Count").flag === "Low" && L.find((x) => x.name === "C Reactive Protein").flag === "High" && !L.find((x) => x.name === "Potassium").flag);
ok("'25 point' does not make an extra result", !L.some((x) => /point/i.test(x.name)));

// not lab results
ok("med line ignored", freeLabs("Potassium chloride 20 mmol PO BID, magnesium sulfate 2 g IV once", "2026-11-28").length === 0, freeLabs("Potassium chloride 20 mmol PO BID, magnesium sulfate 2 g IV once", "2026-11-28"));
ok("single mention in a plan ignored", freeLabs("Plan: recheck potassium 4 hours after replacement", "2026-11-28").length === 0);
ok("no date, nothing", freeLabs(txt, "").length === 0);
ok("separate lines each read", freeLabs("Na 128, K 5.9\nHb 82 plt 45", "2026-11-28").length === 4);

// each name is one the toolkit tabs recognise (pdf-extract, used when the notebook patient is opened in a tab)
const ALIAS = [[/^carbon dioxide(?: total)?/i, "Bicarbonate"], [/\s+level$/i, ""]];
L.filter((x) => x.name !== "Urinalysis").forEach((l) => {
  const n = ALIAS.reduce((s, [re, to]) => s.replace(re, to), l.name);
  const r = X.fromText(`${n} ${l.value} ${l.unit}`.trim(), {}); const it = (r.items || []).find((i) => i.kind === "lab");
  ok("tabs recognise " + l.name, !!it && it.value === parseFloat(l.value), r.items);
});
// Hemoglobin stays in g/L: "Hb 132 g/L" must not become 13 (Low). x10 only for g/dL (explicit, or an unlabelled number < 30).
{ const hb = (t) => freeLabs(t, "2026-12-06").filter((x) => x.name === "Hemoglobin").map((x) => x.value + "|" + x.unit + "|" + x.flag).join(",");
  ok("Hb 132 g/L (single lab) = 132, normal", hb("Hb 132 g/L") === "132|g/L|", hb("Hb 132 g/L"));
  ok("Hb 138 g/L (single lab) = 138, normal", hb("Hb 138 g/L") === "138|g/L|");
  ok("Hgb 13.2 g/dL (single lab) = 132 g/L", hb("Hgb 13.2 g/dL") === "132|g/L|");
  ok("Hgb 132 g/L, WBC, Plt (multi-lab line) = 132, not 13 Low", hb("Hgb 132 g/L, WBC 6.1, Plt 210") === "132|g/L|", hb("Hgb 132 g/L, WBC 6.1, Plt 210"));
  ok("Hb 138 g/L multi-lab line = 138", hb("Hb 138 g/L, Na 140, K 4.1") === "138|g/L|");
  ok("Hgb 13.2 g/dL multi-lab line = 132 (not 13)", hb("Hgb 13.2 g/dL, WBC 6.1, Plt 210") === "132|g/L|", hb("Hgb 13.2 g/dL, WBC 6.1, Plt 210"));
  ok("unlabelled 13.2 (< 30) read as g/dL", hb("Hb 13.2, WBC 6.1") === "132|g/L|");
  ok("unlabelled 132 kept", hb("Hb 132, WBC 6.1") === "132|g/L|");
  ok("a true low (Hb 68 g/L) is still flagged Low", hb("Hb 68 g/L, WBC 6.1") === "68|g/L|Low");
  ok("Hb 9.5 g/dL = 95, Low", hb("Hb 9.5 g/dL, WBC 6.1") === "95|g/L|Low");
  const o = freeLabs("Albumin 36 g/L, CRP 25 mg/L, K 4.1 mEq/L, Na 140", "2026-12-06"), g = (n) => (o.find((x) => x.name === n) || {}).value;
  ok("same-line g/L, mg/L, mEq/L values are not cut short", g("Albumin") === "36" && g("C Reactive Protein") === "25" && g("Potassium") === "4.1", o); }
// Mg false positive: medication doses are not serum magnesium
{ const f = (t) => freeLabs(t, "2026-12-08"), g = (L, n) => (L.find((x) => x.name === n) || {}).value;
  let L = f("K 2.9, Cr 211, ondansetron 4 mg IV q8h PRN, hydromorphone 4 mg PO q4h");
  ok("dose 'N mg' is not Mg; K 2.9 and Cr 211 still parse; Mg absent", g(L, "Potassium") === "2.9" && g(L, "Creatinine") === "211" && !L.some((x) => x.name === "Magnesium"), L);
  ok("'mg 4 PO' is a dose, not Mg", !f("K 2.9, mg 4 PO").some((x) => x.name === "Magnesium"));
  ok("bare Mg 4 (> 3.0, no unit) rejected", !f("K 2.9, Mg 4").some((x) => x.name === "Magnesium"));
  ok("Mg 0.45 and 'magnesium 0.8' and 'Mg: 0.62' still parse", g(f("K 3.1, Mg 0.45"), "Magnesium") === "0.45" && g(f("K 3.1, magnesium 0.8"), "Magnesium") === "0.8" && g(f("K 3.1, Mg: 0.62"), "Magnesium") === "0.62");
  ok("Mg 0.7 mmol/L parses", g(f("K 3.1, Mg 0.7 mmol/L"), "Magnesium") === "0.7"); }
console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
