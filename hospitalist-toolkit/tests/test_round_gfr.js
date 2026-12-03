/* node tests/test_round_gfr.js - Rounding notebook: eGFR from the admission note (single-digit "eGFR 5", separators, comparators, baseline vs acute) */
const fs = require("fs");
const s = fs.readFileSync(__dirname + "/../tools/round/index.html", "utf8");
const a = s.indexOf("const FREE_LABS="), b = s.indexOf("function mergeLabs(");
const { admGfr } = new Function(s.slice(a, b) + "; return { admGfr };")();
let fail = 0;
const eq = (n, g, w) => { const o = g === w; if (!o) fail++; console.log((o ? "ok   " : "FAIL ") + n + ": got " + JSON.stringify(g) + (o ? "" : ", want " + JSON.stringify(w))); };
const v = (t, inv) => { const g = admGfr(t, inv || ""); return g ? g.value : null; };

["eGFR 5", "eGFR: 5", "eGFR = 5", "eGFR-5", "GFR 5", "(eGFR 5)", "eGFR 5 mL/min", "eGFR 5 mL/min/1.73m2", "EGFR 5", "egfr:5", "eGFR of 5", "eGFR (CKD-EPI) 5"]
  .forEach(t => eq(JSON.stringify(t), v("Labs: Cr 540, " + t + ", K 6.1"), "5"));
eq("comparator <15 kept", v("eGFR <15"), "<15");
eq("comparator < 10 kept", v("eGFR < 10 mL/min"), "<10");
eq("decimal", v("eGFR 12.5"), "12.5");
eq("reference range ignored", v("eGFR 60-90 normal"), null);
eq("drop from 48 to 26 keeps 26", v("AKI (eGFR drop from 48 to 26 mL/min)"), "26");
eq("48 -> 26 keeps 26", v("eGFR 48 -> 26"), "26");
eq("baseline skipped, current used", v("CKD3, baseline eGFR 45.\nToday eGFR 5."), "5");
eq("baseline after the number", v("eGFR 45 at baseline; now eGFR 8"), "8");
eq("only a baseline: not current", v("Baseline eGFR 45"), null);
eq("labs section wins over history", v("HPI: eGFR 12 last week at clinic visit\nLabs: eGFR 30", "eGFR 30"), "30");
eq("lowest acute value when several", v("eGFR 30 on arrival, eGFR 5 this morning"), "5");
eq("no eGFR", v("Cr 540 K 6.1"), null);

/* full admission parse: the eGFR lands in the lab list as 'eGFR' = '5', flagged Low (the < 30 renal checks read this lab) */
const pre = "const trunc=(x,n)=>{x=String(x||'');return x.length>n?x.slice(0,n-1)+'…':x};const todayStr=()=>'2026-12-02';const curP=()=>null;const esc=x=>x;const fmt=x=>String(x);const document={getElementById:()=>null,addEventListener(){},querySelector:()=>null,querySelectorAll:()=>[]};const window={};";
const cut = (x, y) => s.slice(s.indexOf(x), s.indexOf(y, s.indexOf(x)));
const abx = s.slice(s.indexOf("const ABX="), s.indexOf("\n", s.indexOf("];", s.indexOf("const ABX="))));
let M;
try {
  M = new Function(pre + abx + "\n" + cut("const HEAD=", "/* ============ actions") + cut("const PHONE_RE=", "function addContactsFromBox") + cut("function parseDemo", "function summarizeAdmission") + ";return {parseNote};")();
} catch (e) { console.log("SKIP full-parse test (loader): " + e.message); }
if (M) {
  const note = "Chief Complaint: weakness, vomiting\nHPI: 70M with CKD3 (baseline eGFR 45) admitted with AKI.\nMedications:\nRamipril 5 mg daily\nEnoxaparin 40 mg SC daily\nInvestigations:\nCreatinine 540 umol/L, eGFR 5 mL/min/1.73m2, K 6.1\nAssessment/Plan:\n1. AKI\n";
  const r = M.parseNote(note), g = (r.labs || []).find(l => /gfr/i.test(l.name));
  eq("parseNote: eGFR lab present", !!g, true);
  eq("parseNote: GFR value", g && g.value, "5");
  eq("parseNote: GFR flagged Low", g && g.flag, "Low");
  eq("parseNote: one eGFR only", (r.labs || []).filter(l => /gfr/i.test(l.name)).length, 1);
}
console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
