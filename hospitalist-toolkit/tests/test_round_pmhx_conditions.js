// PMHx shows ONLY core conditions: numbered blocks with sub-bullets, A1c reconciliation, and bleed-over into New/changed meds / Active issues. Run: node tests/test_round_pmhx_conditions.js
const fs = require("fs"), path = require("path");
const html = fs.readFileSync(path.join(__dirname, "../tools/round/index.html"), "utf8");
const grab = (re) => { const m = html.match(re); if (!m) throw new Error("not found: " + re); return m[0]; };
const src = [grab(/const ABBR=[\s\S]*?\n(?=function abbr)/), grab(/function abbr\(t\)\{[^\n]*\n/), grab(/function headOnly\(t\)\{[^\n]*\n/),
  grab(/const PMHX_STOP=[\s\S]*?\/\* ---- end PMHx tab ---- \*\//).replace(/VIEWS\.pmhx=function[\s\S]*?\n(?=function pmhxEdit)/, "")].join("\n");
const trunc = (t, n) => String(t || "").slice(0, n);
const api = new Function("trunc", "toast", "S", "curP", "save", "renderMain", "window", "document", "esc", src + "\nreturn {pmhxFromNote,pmhxFromAdmission,pmhxSet,pmhxList};")(trunc, () => {}, { tab: "", view: "" }, () => null, () => {}, () => {}, { parent: null }, {}, (x) => x);
let bad = 0; const ok = (n, c, x) => { console.log((c ? "ok   " : "FAIL ") + n); if (!c) { bad++; if (x !== undefined) console.log("     ", JSON.stringify(x)); } };
const note = `HPI: 68M with volume overload.

PMHx
1. Severe OSA (noncompliant with CPAP)
   – Polysomnogram 2019: AHI 62
   – declines CPAP, "it keeps me awake"
2. Class III obesity
   - BMI 46
3. History of bilateral unprovoked DVT
   • on lifelong apixaban? not documented
4. Nonobstructive coronary artery disease
   – CTCA 2022: 30% mid LAD
5. Hypertension
6. Prediabetes – updated to T2DM by A1c 6.8% on Nov 4
   – A1c 6.8%, repeat 6.9%
7. Chronic lower extremity edema – lymphedema / chronic venous stasis
8. Chronic dyspnea with exertional limitation
   – NT-proBNP 410, RVSP 38 mmHg
9. Atrial flutter
   – CHADS2 2

New/changed meds
- furosemide 40 mg PO BID

Active issues
1. Acute on chronic HFpEF [POA: Y]
- continue IV diuresis
`;
const want = ["Severe OSA (noncompliant with CPAP)", "Class III obesity", "History of bilateral unprovoked DVT", "Nonobstructive coronary artery disease", "Hypertension", "Type 2 diabetes mellitus", "Chronic lower extremity edema (lymphedema / chronic venous stasis)", "Chronic dyspnea with exertional limitation", "Atrial flutter"];
const got = api.pmhxFromNote(note);
ok("nine conditions, exact labels, no sub-bullets / diagnostics / scores", JSON.stringify(got) === JSON.stringify(want), got);
ok("multi-line numbered entries are grouped (sub-bullets never become items)", !got.some((g) => /polysomnogram|CTCA|NT-proBNP|RVSP|CHADS|BMI|apixaban|CPAP\b.*awake/i.test(g)), got);
ok("A1c reconciliation keeps the reconciled diagnosis without the lab commentary", got.includes("Type 2 diabetes mellitus") && !got.some((g) => /prediabetes|a1c|6\.8/i.test(g)), got);
ok("bleed-over: New/changed meds and Active issues are not read", !got.some((g) => /furosemide|HFpEF|diuresis|POA/i.test(g)) && got.length === 9, got);
ok("en-dash sub-bullets flush-left are also dropped", api.pmhxFromNote("PMHx\n1. Hypertension\n– BP 150/90 in clinic\n2. Atrial flutter\n– CHADS2 2\nActive issues\n1. AKI").join() === "Hypertension,Atrial flutter");
for (const h of ["New/changed meds", "New/changed meds:", "Active issues", "Active issues:", "Nursing visit Dec 3", "Diuretics held: furosemide", "Social", "Allergies"])
  ok("stops at '" + h + "'", api.pmhxFromNote("PMHx\n1. Hypertension\n2. Atrial flutter\n" + h + "\n3. Something else\n- text").join() === "Hypertension,Atrial flutter");
ok("commas inside a numbered entry do not split it", api.pmhxFromNote("PMHx\n1. Heart failure, preserved EF, NYHA III\n2. CKD, stage 3a\nMeds\nx").length === 2);
ok("plain (un-numbered) lists still work", api.pmhxFromNote("PMHx: HTN, GERD, COPD GOLD IV").join() === "HTN,GERD,COPD GOLD IV");
// state: raw note kept intact, list filtered, labels keep parentheses through auto-fill
const p = { admission: { raw: note, summary: "" } };
api.pmhxSet(p, api.pmhxFromAdmission(p), true, true);
ok("saved list keeps the parenthetical labels", p.pmhxList.join("|") === want.join("|"), p.pmhxList);
ok("admission.raw is untouched", p.admission.raw === note);
const ro = {}; api.pmhxFromNote(note, ro);
ok("raw PMHx block available for the toggle, ends before New/changed meds", /Polysomnogram/.test(ro.text) && !/New\/changed|furosemide/.test(ro.text), ro.text);
console.log(bad ? bad + " FAILED" : "all passed"); process.exit(bad ? 1 : 0);
