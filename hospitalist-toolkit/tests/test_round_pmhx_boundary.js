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
ok("list is exactly the five history lines", got.length === 5 && got.join() === "COPD GOLD IV on 2 L/min home oxygen,OSA,Osteoporosis,HTN, 2012,CKD3a", got);
ok("hypertension and CKD survive; the creatinine fragment does not", got.some((g) => /^(?:Hypertension|HTN)/i.test(g)) && got.some((g) => /kidney|CKD/i.test(g)) && !got.some((g) => /\bCr\b/i.test(g)), got);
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

// blank line + heading, all-caps rules
ok("a blank line followed by a heading closes the section", api.pmhxFromNote("PMHx:\nHTN\nGERD\n\nSomething Else:\nfoo bar").join() === "HTN,GERD" && api.pmhxFromNote("PMHx:\nHTN\n\nFAMILY CONCERNS\nxyz").join() === "HTN");
ok("a blank line inside the list does not close it", api.pmhxFromNote("PMHx:\nHTN\n\nGERD\nMedications\nramipril").join() === "HTN,GERD");
ok("all-caps abbreviations are items, not headings", api.pmhxFromNote("PAST MEDICAL HISTORY\nCOPD\nHTN\nGERD\nCKD\nMEDICATIONS\nsalbutamol").join() === "COPD,HTN,GERD,CKD");
ok("an all-caps heading with a colon closes it", api.pmhxFromNote("PMHx\nHTN\nHOME OXYGEN ASSESSMENT:\nGERD").join() === "HTN");
ok("start only at a heading line", api.pmhxFromNote("Her past medical history is unremarkable and PMH was reviewed.").length === 0);
// the same note through every other extractor (note bridge, Patient List chart paste)
const BR = require("../js/tk-note-bridge.js"), PC = require("../tools/plist/chart.js");
const bridge = BR.pmhxFromText(note); ok("note bridge: only history lines", bridge.length >= 4 && bridge[0] === "COPD GOLD IV on 2 L/min home oxygen" && !bridge.some((x) => /tiotropium|prednisone|mcg|\bmg\b|WBC|Hgb|VBG|POA|hyponatremia|penicillin|\bCr\b/i.test(x)), bridge);
ok("note bridge: stops at every heading and drops dosing / labs / numbering", BR.pmhxFromText("PMHx:\nHTN\nGERD\nMEDICATIONS ON ADMISSION\nsalbutamol 100 mcg inhaled PRN").join() === "HTN,GERD" && BR.pmhxFromText("PMHx\nHTN\nSalbutamol 100 mcg inhaled PRN\nWBC 12\n1. AKI [POA: Y]\nGERD").join() === "HTN,GERD");
ok("note bridge: IV classification kept, all-caps abbreviations kept", BR.pmhxFromText("PMHx\nCOPD GOLD IV\nCOPD\nHTN\nLabs on admission\nNa 130").join() === "COPD GOLD IV,COPD,HTN");
const chartNote = "\nPast Medical History\n- HTN\n- COPD GOLD IV on 2 L/min home oxygen\n- Salbutamol 100 mcg inhaled PRN\n- WBC 14.2\n\nMEDICATIONS ON ADMISSION\nTiotropium 18 mcg daily\n";
const pcr = PC.parse(chartNote, {}), pm = JSON.stringify(pcr.fields && (pcr.fields.pmhx || pcr.fields));
ok("plist chart paste: PMHx has only history", /HTN/.test(pm) && /COPD GOLD IV/.test(pm) && !/Salbutamol|WBC|Tiotropium|mcg/.test(pm), pm);
// saved lists: an auto-filled list is cleaned on read / save, a list typed by hand is kept as typed
const sv = { admission: { raw: "", summary: "" }, pmhxList: ["HTN", "Tiotropium 18 mcg inhaled daily", "WBC 14.2", "GERD"], pmhxAuto: true };
ok("auto-filled list saved by an older parser is cleaned on read", api.pmhxList(sv).join() === "HTN,GERD" && api.pmhxItems(sv, {}).join() === "HTN,GERD", api.pmhxList(sv));
api.pmhxSet(sv, ["HTN", "Prednisone 5 mg PO daily", "AF"], true); ok("auto save filters", sv.pmhxList.join() === "HTN,AF", sv.pmhxList);
const man = { admission: { raw: "", summary: "" }, pmhxList: ["HTN", "on warfarin 5 mg daily"], pmhxAuto: false }; ok("a hand-typed list is kept as typed", api.pmhxList(man).length === 2);
console.log(bad ? bad + " FAILED" : "all passed"); process.exit(bad ? 1 : 0);
