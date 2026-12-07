/* node tests/test_round_linelabs.js : bulleted / colon / full-name, one-lab-per-line results in the admission note (lineLabs). Made-up values only. */
const fs = require("fs"), path = require("path");
const html = fs.readFileSync(path.join(__dirname, "../tools/round/index.html"), "utf8");
global.LabRef = require("../js/lab-reference.js"); global.window = { LabRef };
const _i = html.indexOf("function labReflag("), _fs = html.slice(_i, html.indexOf("\n", html.indexOf("note:''};}", _i)) + 1);
const _j = html.indexOf("function labAutoFlag("), _hs = html.slice(_j, html.indexOf("function mergeLabs(")).split("\n").filter((l) => /^function lab(AutoFlag|ApplyFlag)/.test(l)).join("\n");
const FLAGSRC = "let LAB_SEX='';" + _fs + "\n" + _hs + "\n";
const a = html.indexOf("const FREE_LABS="), b = html.indexOf("function mergeLabs(");
const { lineLabs, freeLabs } = new Function(FLAGSRC + html.slice(a, b) + "; return { lineLabs, freeLabs };")();
let fail = 0; const ok = (n, c, x) => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + n + (!c && x !== undefined ? " | " + JSON.stringify(x).slice(0, 400) : "")); };
const D = "2026-12-07", val = (L, n) => (L.find((x) => x.name === n) || {}).value;

const txt = [
  "- WBC: 10.2 x 10^9/L",
  "* Hemoglobin 98 g/L",
  "• Plt: 45 x 10^9/L (L)",
  "- Sodium: 128 mmol/L",
  "- K 5.9 mmol/L H",
  "Chloride: 96",
  "- Bicarbonate: 18 mmol/L",
  "- Urea: 14.2 mmol/L",
  "- Cr: 180 umol/L (Baseline 82 umol/L)",
  "- GFR 29 mL/min",
  "- Glu: 21.4 mmol/L",
  "- Lactate 3.1",
  "- Troponin I: 45 ng/L",
  "- TSH 2.1 mU/L",
  "- Vitamin B12: 120 pmol/L",
  "- Calcium 2.31 mmol/L",
  "- Magnesium: 0.62 mmol/L",
  "- PO4 1.1 mmol/L",
  "- ALT 55 U/L",
  "- AST: 60 U/L",
  "- ALP 140 U/L",
  "- Bilirubin 30 umol/L",
  "- Albumin 28 g/L",
  "- INR 1.9",
].join("\n");
const L = lineLabs(txt, D);
const want = { WBC: "10.2", Hemoglobin: "98", "Platelet Count": "45", Sodium: "128", Potassium: "5.9", Chloride: "96", "Carbon Dioxide Total": "18", Urea: "14.2",
  Creatinine: "180", eGFR: "29", Glucose: "21.4", Lactate: "3.1", Troponin: "45", TSH: "2.1", "Vitamin B12": "120", Calcium: "2.31", Magnesium: "0.62", Phosphate: "1.1",
  ALT: "55", AST: "60", "Alkaline Phosphatase": "140", "Bilirubin Total": "30", Albumin: "28", INR: "1.9" };
Object.entries(want).forEach(([n, w]) => ok(n + " " + w, val(L, n) === w, L.map((x) => x.name + "=" + x.value)));
ok("24 results, no extras", L.length === 24, L.map((x) => x.name));
ok("baseline in brackets not read as the result", val(L, "Creatinine") === "180");
ok("dated and tagged", L.every((x) => x.date === D && x.src === "note"));
ok("flags: Plt L, K H, Na low, Cr high", ["Platelet Count|Low", "Potassium|High", "Sodium|Low", "Creatinine|High"].every((s) => { const [n, f] = s.split("|"); return (L.find((x) => x.name === n) || {}).flag === f; }), L.map((x) => x.name + ":" + x.flag));

// abbreviations / full names / case
const A = lineLabs("- white blood cell: 3.1\n- HB 80\n- Platelets 120\n- hsTnI 12\n- Vit B12 300\n- BUN 9\n- Creatinine: 90\n- CO2 24\n- GLU 5.5", D);
["WBC|3.1", "Hemoglobin|80", "Platelet Count|120", "Troponin|12", "Vitamin B12|300", "Urea|9", "Creatinine|90", "Carbon Dioxide Total|24", "Glucose|5.5"].forEach((s) => { const [n, v] = s.split("|"); ok("alias -> " + n, val(A, n) === v, A.map((x) => x.name + "=" + x.value)); });

// no bullet, colon optional, equals sign
const P = lineLabs("WBC 10.2\nNa: 135\nK = 4.1", D);
ok("plain, colon and = forms", val(P, "WBC") === "10.2" && val(P, "Sodium") === "135" && val(P, "Potassium") === "4.1", P);

// conventional units converted
const C = lineLabs("- Hgb: 9.8 g/dL\n- Glucose 180 mg/dL\n- Creatinine 2.0 mg/dL\n- Troponin 0.05 ng/mL", D);
ok("Hb g/dL -> g/L", val(C, "Hemoglobin") === "98", C);
ok("glucose mg/dL -> mmol/L", Math.abs(parseFloat(val(C, "Glucose")) - 10) < 0.1, C);
ok("Cr mg/dL -> umol/L", Math.abs(parseFloat(val(C, "Creatinine")) - 176.8) < 0.1, C);
ok("troponin ng/mL -> ng/L", val(C, "Troponin") === "50", C);
ok("unconvertible conventional unit skipped", lineLabs("- Sodium 140 mg/dL", D).length === 0);

// plan / med text is not a result
const N = lineLabs("- K 20 mmol PO BID\n- Mg 2 g IV once\n- Na 2 g diet\n- Plan: recheck K 4 hours after\n- KCl 40 mmol IV\n- Cr trending down, recheck\n- Mg 500 mg PO daily\n- Hb 70 transfuse 2 units", D);
ok("med / plan lines ignored", N.length === 0, N);
ok("first value per test wins", val(lineLabs("- Na 128\n- Na 140", D), "Sodium") === "128");
ok("no date, nothing", lineLabs(txt, "").length === 0);

// still works alongside the old paths
ok("freeLabs unchanged for multi-lab lines", freeLabs("Na 128, K 5.9", D).length === 2);
process.exit(fail ? 1 : 0);
