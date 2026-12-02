/* node tests/test_round_admission_demo.js - Rounding notebook: demographics block, working diagnoses, eGFR trend, contact line */
const fs = require("fs");
const s = fs.readFileSync(__dirname + "/../tools/round/index.html", "utf8");
const cut = (a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a)));
const pre = "const trunc=(x,n)=>{x=String(x||'');return x.length>n?x.slice(0,n-1)+'…':x};const todayStr=()=>'2026-12-02';const curP=()=>null;const esc=x=>x;const fmt=x=>String(x);const document={getElementById:()=>null,addEventListener(){},querySelector:()=>null};const window={};const localStorage={getItem:()=>null,setItem(){}};";
const abx = s.slice(s.indexOf("const ABX="), s.indexOf("\n", s.indexOf("];", s.indexOf("const ABX="))));
const src = pre + abx + "\n" + cut("const HEAD=", "/* ============ actions") + cut("const PHONE_RE=", "function addContactsFromBox") + cut("function parseDemo", "function summarizeAdmission") + ";return {parseNote,parseDemo,parseContacts};";
const M = new Function(src)();
let fail = 0;
const eq = (n, g, w) => { const o = JSON.stringify(g) === JSON.stringify(w); if (!o) fail++; console.log((o ? "ok   " : "FAIL ") + n + ": got " + JSON.stringify(g) + (o ? "" : ", want " + JSON.stringify(w))); };
const note = `Patient Name: TEST, ARTHUR PENDLETON (or SYNTHETIC, JANE DOE)
Date of Birth: 1944-03-14 (Age: 82)
Sex / Gender: Male
MRN: TEST-884920
Emergency Contact: Sarah Test (Daughter) — 250-555-0199
Chief Complaint: Shortness of breath, lower extremity edema, and acute confusion
Working Diagnoses:
Acute decompensated heart failure (HFrEF, EF 30%)
Acute-on-chronic kidney injury (eGFR drop from 48 to 26 mL/min)
Community-acquired pneumonia (right lower lobe)
Delirium (superimposed on mild cognitive impairment)
Code Status: Full Code (Leave blank/unconfirmed)`;
const d = M.parseDemo(note), r = M.parseNote(note);
eq("name (alternate dropped)", d.name, "TEST, ARTHUR PENDLETON");
eq("sex", d.sex, "M");
eq("age", d.age, "82");
eq("mrn", d.mrn, "TEST-884920");
eq("problems", r.problems.map(p => p.text), ["Acute decompensated heart failure (HFrEF, EF 30%)", "Acute-on-chronic kidney injury (eGFR drop from 48 to 26 mL/min)", "Community-acquired pneumonia (right lower lobe)", "Delirium (superimposed on mild cognitive impairment)"]);
eq("chief complaint not swallowing the list", r.cc, "Shortness of breath, lower extremity edema, and acute confusion");
eq("eGFR = current value", r.labs.map(l => [l.name, l.value]), [["eGFR", "26"]]);
eq("code status without a MOST level", r.code, "Full code (MOST not documented)");
eq("emergency contact", M.parseContacts("Emergency Contact: Sarah Test (Daughter) — 250-555-0199").map(c => c.line), ["Sarah Test (daughter, emergency contact) 250-555-0199"]);
eq("MOST level still read", M.parseNote("Code Status: MOST M2\nPlan: continue").code, "M2");
console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
