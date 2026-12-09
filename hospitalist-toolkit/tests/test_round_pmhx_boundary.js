// PMHx section boundaries + content guardrails (dummy admission note). Same loader as test_round_pmhx.js: node tests/test_round_pmhx_boundary.js
// PMHx tab logic from tools/round/index.html (parser stop headings, merge, promote, list / discharge feed). Run: node tests/test_round_pmhx.js
const fs = require("fs"), path = require("path");
const html = fs.readFileSync(path.join(__dirname, "../tools/round/index.html"), "utf8");
const grab = (re) => { const m = html.match(re); if (!m) throw new Error("not found: " + re); return m[0]; };
const src = [grab(/const ABBR=[\s\S]*?\n(?=function abbr)/), grab(/function abbr\(t\)\{[^\n]*\n/), grab(/function headOnly\(t\)\{[^\n]*\n/),
  grab(/const PMHX_STOP=[\s\S]*?\/\* ---- end PMHx tab ---- \*\//).replace(/VIEWS\.pmhx=function[\s\S]*?\n(?=function pmhxEdit)/, "")].join("\n");
const trunc = (t, n) => { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };
const toasts = []; const toast = (m) => toasts.push(m); const S = { tab: "", view: "" }, curP = () => null, save = () => {}, renderMain = () => {}, window = { parent: null };
const api = new Function("trunc", "toast", "S", "curP", "save", "renderMain", "window", "document", "esc", src + "\nreturn {pmhxFromNote,pmhxClean,pmhxMerge,pmhxList,pmhxItems,pmhxSet,pmhxHas,pmhxFromAdmission,pmhxAutoFill,pmhxRefresh};")(trunc, toast, S, curP, save, renderMain, window, {}, (x) => x);

let bad = 0; const ok = (n, c, x) => { console.log((c ? "ok   " : "FAIL ") + n); if (!c) { bad++; if (x !== undefined) console.log("     ", JSON.stringify(x)); } };
const note = `ADMISSION NOTE
HPI: 72F with COPD flare, 3 days of cough and worsening dyspnea.

PAST MEDICAL HISTORY
COPD GOLD IV on 2 L/min home oxygen
Obstructive sleep apnea
Osteoporosis
Hypertension, 2012
Chronic kidney disease stage 3a, baseline Cr 95

MEDICATIONS ON ADMISSION
Tiotropium 18 mcg inhaled daily
Prednisone 5 mg PO daily
Alendronate 70 mg PO weekly

ALLERGIES
Penicillin: rash

SOCIAL HISTORY
Ex-smoker, 40 pack-years

LABS ON ADMISSION
WBC 14.2, Hgb 118, Plt 310
Na 132, K 4.1, Cl 96, HCO3 31, Cr 95
VBG: pH 7.29, pCO2 68, lactate 1.4

ASSESSMENT AND PLAN
1. Acute hypercapnic COPD exacerbation [POA: Y]
- continue steroids, BiPAP overnight
2. Hyponatremia [POA: Y]
- recheck Na in AM
`;
const got = api.pmhxFromNote(note);   // the tab abbreviates as usual: Obstructive sleep apnea -> OSA
ok("real PMHx items are kept (COPD GOLD IV on home oxygen, OSA, osteoporosis)", got[0] === "COPD GOLD IV on 2 L/min home oxygen" && got[1] === "OSA" && got[2] === "Osteoporosis", got);
ok("no medication, lab or A&P text in the list", !got.some((g) => /tiotropium|prednisone|alendronate|mcg|\bmg\b|WBC|Hgb|Plt|HCO3|VBG|lactate|hyponatremia|exacerbation|POA|penicillin|smok/i.test(g)), got);
ok("list is exactly the five history lines", got.length === 5, got);
ok("hypertension and CKD with a baseline creatinine survive", got.some((g) => /^(?:Hypertension|HTN)/i.test(g)) && got.some((g) => /kidney|CKD/i.test(g)), got);
// section boundaries, every header spelled several ways
const heads = ["MEDICATIONS", "Medications on admission", "HOME MEDICATIONS", "Meds", "meds:", "ALLERGIES", "Allergies:", "SOCIAL HISTORY", "Family History", "REVIEW OF SYSTEMS", "Physical Exam", "VITALS", "Vitals on admission",
  "LABS", "Labs on Admission:", "INVESTIGATIONS", "Imaging", "ASSESSMENT", "Assessment and Plan", "ASSESSMENT & PLAN", "IMPRESSION", "Plan", "Medications (BPMH):"];
heads.forEach((h) => { const r = api.pmhxFromNote("PMHx:\nHTN\nGERD\n" + h + "\nsalbutamol 100 mcg inhaled PRN\nWBC 12"); ok("stops at '" + h + "'", r.join() === "HTN,GERD", r); });
ok("stops at a header that carries text on the same line", api.pmhxFromNote("PMH:\nHTN\nMedications: ramipril 5 mg PO daily\nGERD").join() === "HTN" && api.pmhxFromNote("PMH:\nHTN\nLABS ON ADMISSION: Na 130\nGERD").join() === "HTN");
// guardrails when the headers are missing (items typed straight under the PMHx header)
const g = api.pmhxFromNote("PMHx\nHTN\nSalbutamol 100 mcg inhaled PRN\nFurosemide 40 mg IV BID\nMetformin 500 mg PO daily\nCeftriaxone 1 g IV q24h\nInsulin 10 units SC qHS\nWBC 14.2\nHgb 118\nNa 132, K 4.1\npH 7.29\nTroponin 45\nBNP 900\nLactate 2.1\n1. Acute COPD exacerbation [POA: Y]\n2. AKI [POA: N]\nGERD");
ok("medication dosing, lab values and numbered A&P lines are rejected", g.join() === "HTN,GERD", g);
ok("a numbered PMHx list is kept", api.pmhxFromNote("PMHx:\n1. HTN\n2. Paroxysmal AF\n3. T2DM\nMedications\nramipril").join() === "HTN,Paroxysmal AF,T2DM");
ok("IV as a classification is not a route", api.pmhxFromNote("PMHx\nCOPD GOLD IV\nHeart failure NYHA class IV\nCancer stage IV").length === 3);
ok("history details with units that are not doses survive", api.pmhxFromNote("PMHx\nHome oxygen 2 L/min\nWeight loss 10 kg").length === 2);
// stale summary fallback is guarded too
ok("summary fallback drops medication and lab text", api.pmhxItems({ admission: { raw: "", summary: "PMHx: HTN; ramipril 5 mg PO daily; WBC 14.2; GERD" } }, { pmhx: "" }).join() === "HTN,GERD");
console.log(bad ? bad + " FAILED" : "all passed"); process.exit(bad ? 1 : 0);
