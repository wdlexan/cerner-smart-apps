/* node tests/test_round_ap_detect.js - multi-signal Assessment & Plan problem detector */
const fs = require("fs");
const html = fs.readFileSync(__dirname + "/../tools/round/index.html", "utf8");
const grab = (start, end) => html.slice(html.indexOf(start), html.indexOf(end));
const src = html.slice(html.indexOf("function trunc("), html.indexOf("\n", html.indexOf("function trunc(")))
  + "\n" + grab("function problemFromBlock(", "function rebuildProblems(");
const dt = require("../js/diagnosis-templates.js");
const P = new Function("window", src + "; return {problemsFromAP, apIsolate};")({ DIAGNOSIS_TEMPLATES: dt.DIAGNOSIS_TEMPLATES });
let fail = 0;
const eq = (n, g, w) => { const o = JSON.stringify(g) === JSON.stringify(w); if (!o) fail++; console.log((o ? "ok   " : "FAIL ") + n + ": got " + JSON.stringify(g) + (o ? "" : ", want " + JSON.stringify(w))); };
const T = (lines) => P.problemsFromAP(lines, lines.join(" ")).map(x => x.text);

// extra blank lines never split a problem (Rule A)
let r = P.problemsFromAP(["1. AECOPD", "", "", "- prednisone 40 mg x5d", "", "", "2) Hypoxemic Resp Failure", "", "- wean O2", "", "", "Dispo: home"], "");
eq("A: blank lines inside", r.map(x => x.text), ["AECOPD", "Hypoxemic Resp Failure"]);
eq("A: plan kept", r[0].plan, "prednisone 40 mg x5d");
eq("A: # headers", T(["# CHF", "diurese", "# AKI", "hold ramipril"]), ["CHF", "AKI"]);
// Rule B
r = P.problemsFromAP(["AECOPD", "  - prednisone", "", "  - nebs", "", "Hypoxemic Resp Failure", "- wean O2"], "");
eq("B: header + indents", r.map(x => x.text), ["AECOPD", "Hypoxemic Resp Failure"]);
eq("B: both bullets grouped", r[0].plan, "prednisone; nebs");
// Rule C and sub-header merge (Plan:, Workup:, Consults: never become problems)
r = P.problemsFromAP(["Pneumonia: start ceftriaxone", "Plan: 5 days", "Workup: sputum culture", "", "Consults: RT", "Acute kidney injury: hold ACEi", "Labs: repeat Cr"], "");
eq("C: colon titles", r.map(x => x.text), ["Pneumonia", "Acute kidney injury"]);
eq("C: sub-headers merged", r[0].plan, "start ceftriaxone; 5 days; sputum culture; RT");
// Rule D
eq("D: keywords", T(["Acute on chronic heart failure with volume overload.", "Furosemide 40 IV BID.", "Sepsis from urinary source."]), ["Acute on chronic heart failure with volume overload", "Sepsis from urinary source"]);
// isolation
eq("isolate", P.apIsolate("HPI: x\nAssessment and Plan:\n1. CHF\nSign-out: y\n2. fake"), ["1. CHF"]);
eq("isolate none", P.apIsolate("HPI: only"), null);
eq("end header cuts", T(["1. CHF", "- diurese", "DVT prophylaxis: heparin", "2. Fake"]), ["CHF"]);
// whole-note fallback only keeps short diagnosis lines
eq("fallback", P.problemsFromAP([], "", "HPI: long story about a patient.\n1. Pneumonia\nMeds: x").map(x => x.text), ["Pneumonia"]);
console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
