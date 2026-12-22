/* node tests/test_round_lab_names.js : equivalent lab names share one row (normalizeLabKey / labGroups in tools/round/index.html). Made-up values. */
const fs = require("fs"), path = require("path");
global.window = { LabRef: require("../js/lab-reference.js") };
const html = fs.readFileSync(path.join(__dirname, "../tools/round/index.html"), "utf8");
const cut = (s, e) => html.slice(html.indexOf(s), html.indexOf(e, html.indexOf(s)));
const line = (s) => cut(s, "\n") + "\n";
const src = cut("const FREE_LABS=", "]];") + "]];\n" + cut("function labStrip(", "function slNum(") + cut("function gfrAlias(", "function egfrOf(") + line("function labSame(") + cut("function labDedupe(", "const isAbn=");
const { normalizeLabKey, labGroups, labSame } = new Function(src + ";return {normalizeLabKey,labGroups,labSame};")();
let fail = 0; const ok = (n, c, x) => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + n + (!c && x !== undefined ? " | " + JSON.stringify(x).slice(0, 300) : "")); };
[["Creatinine Level", "Creatinine"], ["PST Potassium Level", "Potassium"], ["SODIUM LEVEL:", "Sodium"], ["Magnesium Level", "Magnesium"], ["Phosphorus Level", "Phosphate"], ["eGlomerular Filtration Rate", "eGFR"], ["Platelets", "Platelet Count"]]
  .forEach(([a, b]) => ok(a + " = " + b, normalizeLabKey(a) === normalizeLabKey(b), [normalizeLabKey(a), normalizeLabKey(b)]));
ok("urine sodium stays separate", normalizeLabKey("Sodium Urine") !== "sodium");
const L = (name, value, date, time, flag) => ({ name, value, unit: "mmol/L", flag: flag || "", date, time });
const labs = [L("Potassium Level", "3.3", "2026-12-20", "06:00", "Low"), L("Potassium", "3.3", "2026-12-20", "06:00"), L("Potassium", "3.8", "2026-12-21", "06:00"),
  L("Sodium Level", "134", "2026-12-20", "06:00", "Low"), L("Sodium", "136", "2026-12-21", "06:00"), L("Creatinine Level", "120", "2026-12-20", "06:00", "High"), L("Creatinine", "101", "2026-12-21", "06:00")];
const n = labs.length, g = labGroups({ labs }), k = g.find((x) => x.name === "Potassium");
ok("three rows", g.map((x) => x.name).sort().join() === "Creatinine,Potassium,Sodium", g.map((x) => x.name));
ok("same reading kept once, with its L flag", k.vals.length === 2 && k.latest.value === "3.8" && k.first.flag === "Low", k.vals);
ok("saved labs untouched", labs.length === n);
const e = L("Sodium", "150", "2026-12-20", "06:00"); e.edited = true; e.orig = { value: "134", date: "2026-12-20", time: "06:00" };
ok("edited copy hides the old duplicate", labGroups({ labs: [L("Sodium Level", "134", "2026-12-20", "06:00"), e] })[0].vals.map((l) => l.value).join() === "150");
ok("re-import under the other name is skipped", labSame(labs[0], L("Potassium", "3.3", "2026-12-20", "06:00")));
console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
