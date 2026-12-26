/* node tests/test_round_adm_problems.js - Rounding notebook: problem-list headings in a pasted admission note */
const fs = require("fs"), assert = require("assert");
const s = fs.readFileSync(__dirname + "/../tools/round/index.html", "utf8");
const cut = (a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a)));
const pre = "const trunc=(x,n)=>{x=String(x||'');return x.length>n?x.slice(0,n-1)+'…':x};const todayStr=()=>'2026-12-02';const curP=()=>null;const esc=x=>x;const fmt=x=>String(x);const document={getElementById:()=>null,addEventListener(){},querySelector:()=>null};const window={};const localStorage={getItem:()=>null,setItem(){}};";
const abx = s.slice(s.indexOf("const ABX="), s.indexOf("\n", s.indexOf("];", s.indexOf("const ABX="))));
const M = new Function(pre + abx + "\n" + cut("const HEAD=", "/* ============ actions") + cut("const PHONE_RE=", "function addContactsFromBox") + ";return {parseNote,newProblems};")();
const texts = (n) => M.parseNote(n, { fullFallback: true }).problems.map((p) => p.text);
const want = ["Community-acquired pneumonia, non-severe inpatient requiring supplemental oxygen", "Acute kidney injury, likely pre-renal secondary to dehydration and sepsis", "Chronic kidney disease baseline stage 2", "Hypertension"];
const note = "Active Problems / Impression:\n" + want.map((t, i) => i + 1 + ". " + t).join("\n") + "\n\nHome Medications:\n- Ramipril 10 mg PO daily\n- Hydrochlorothiazide 25 mg PO daily";
const r = M.parseNote(note, { fullFallback: true });
assert.deepStrictEqual(r.problems.map((p) => p.text), want);
assert(r.problems.every((p) => !p.plan), "medications must not leak into a plan");
assert.strictEqual(r.meds.length, 2);
assert.strictEqual(M.newProblems(r.problems, M.parseNote(note).problems).length, 0, "pasting twice adds nothing");
assert.strictEqual(M.newProblems([{ text: "HYPERTENSION [POA - Type 1]" }], r.problems).length, 3, "case and POA tag ignored");
for (const h of ["Active Problems / Impression", "Active Problems", "Problems", "Problem List", "Impression", "Impression / Plan", "Assessment", "Assessment / Plan", "Active Issues"])
  for (const head of [h + ":", h.toUpperCase()])
    for (const stop of ["Home Medications", "Medications", "Plan", "Allergies", "Labs", "Imaging"])
      assert.deepStrictEqual(texts(head + "\n- Pneumonia\n* Gout\n\n" + stop + ":\n- Ramipril 10 mg daily"), ["Pneumonia", "Gout"], head + " / " + stop);
assert.deepStrictEqual(texts("Assessment / Plan:\n1. CAP\n2. AKI\n\nPlan:\n1. Ceftriaxone 1 g IV daily"), ["CAP", "AKI"], "separate Plan section ends the list");
assert.deepStrictEqual(texts("Assessment / Plan:\n1. CAP\n\nPlan:\n- ceftriaxone\n2. AKI"), ["CAP", "AKI"], "per-problem Plan stays with its problem");
console.log("ok: admission problem headings");
