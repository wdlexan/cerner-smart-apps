/* node tests/test_round_problems.js - Rounding notebook: problems from the Assessment/Plan */
const fs = require("fs");
const html = fs.readFileSync(__dirname + "/../tools/round/index.html", "utf8");
const grab = (start, end) => html.slice(html.indexOf(start), html.indexOf(end));
const src = html.slice(html.indexOf("function trunc("), html.indexOf("\n", html.indexOf("function trunc(")))
  + "\n" + grab("function problemFromBlock(", "function rebuildProblems(");
const P = new Function(src + "; return {problemsFromAP, apAdminLines};")();
let fail = 0;
const eq = (n, g, w) => { const o = JSON.stringify(g) === JSON.stringify(w); if (!o) fail++; console.log((o ? "ok   " : "FAIL ") + n + ": got " + JSON.stringify(g) + (o ? "" : ", want " + JSON.stringify(w))); };

// Note from the screenshot: plan items numbered like problems, no blank lines
const ap = ["1. Pneumonia", "1. Plan to continue 1 g IV ceftriaxone daily for 5 days + 500 mg IV azithromycin daily for 3 days",
  "2. Continue on 2 L O2 nasal prong - can down titrate as requirements lessen and clinical status improves",
  "4. Plan to administer influenza vaccine when clinically well", "5. Continue to monitor oxygen requirements and SOB",
  "MOST: C2", "Estimated length of stay: 3 to 5 days", "Dispo: Home when well"];
let r = P.problemsFromAP(ap, ap.join(" "));
eq("one problem", r.map(x => x.text), ["Pneumonia"]);
eq("plan holds all 4 items", r[0].plan.split("; ").length, 4);
eq("admin lines kept out of problems, MOST excluded", P.apAdminLines(ap), ["Estimated length of stay: 3 to 5 days", "Dispo: Home when well"]);

// Real multi-problem numbered list still splits
const ap2 = ["1. CAP - ceftriaxone + azithro", "2. AKI - hold ramipril, IV fluids", "3. Delirium", "Continue CAM daily"];
r = P.problemsFromAP(ap2, ap2.join(" "));
eq("three problems", r.map(x => x.text), ["CAP", "AKI", "Delirium"]);
eq("unnumbered action joins Delirium", r[2].plan, "Continue CAM daily");

// Blank-line blocks unchanged
const ap3 = ["# Pneumonia", "ceftriaxone", "", "# AKI", "hold ramipril", "", "Dispo: home"];
r = P.problemsFromAP(ap3, "");
eq("blocks", r.map(x => x.text), ["Pneumonia", "AKI"]);

console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
