/* node tests/test_round_consult_suggest.js - "complex X" in notes → consult suggestion */
const fs = require("fs");
const s = fs.readFileSync(__dirname + "/../tools/round/index.html", "utf8");
const a = s.indexOf("const CX_MAP="), b = s.indexOf("/* open the toolkit's Consult message screen");
const P = new Function("function trunc(t,n){return String(t||'').slice(0,n);}const todayStr=()=>'2026-11-28';" + s.slice(a, b) + "; return {consultSuggestions};")();
let fail = 0;
const eq = (n, g, w) => { const o = JSON.stringify(g) === JSON.stringify(w); if (!o) fail++; console.log((o ? "ok   " : "FAIL ") + n + ": got " + JSON.stringify(g) + (o ? "" : ", want " + JSON.stringify(w))); };
const S = (t, extra) => P.consultSuggestions(Object.assign({ notes: [{ date: "2026-11-27", text: t }], noteDraft: { text: "" }, tasks: [], consults: [] }, extra || {})).map(x => x.svc);
eq("complex neuro", S("A/P: complex neuro, new seizures."), ["Neurology"]);
eq("complex infection", S("Complex infection - MSSA bacteremia with possible spine involvement"), ["Infectious Diseases"]);
eq("complicated UTI", S("Complicated UTI in renal transplant"), ["Infectious Diseases"]);
eq("two in one note", S("Complex renal picture. Also complex dispo, lives alone."), ["Nephrology", "Social Work"]);
eq("complex medical history - nothing", S("Complex medical history as below."), []);
eq("complex partial seizure → neuro", S("Hx complex partial seizures"), ["Neurology"]);
eq("already consulted flagged", P.consultSuggestions({ notes: [{ date: "2026-11-27", text: "complex neuro" }], noteDraft: { text: "" }, tasks: [], consults: [{ service: "Neurology" }] })[0].have, true);
eq("dismissed hidden", S("complex neuro", { consultDismiss: ["Neurology"] }), []);
eq("draft note counts", P.consultSuggestions({ notes: [], noteDraft: { text: "complex cardiac issues" }, tasks: [], consults: [] }).map(x => x.svc), ["Cardiology"]);
eq("back-to-back phrases", S("pt with complex renal issues Complex neuro."), ["Nephrology", "Neurology"]);
console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
