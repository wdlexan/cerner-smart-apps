/* node tests/test_srau_rule.js  (from hospitalist-toolkit/) - stroke discharge -> SRAU pearl (compound schema, shows in Safety mode via a severity) */
const CP = require("../js/clinical-pearls.js");
let fail = 0;
const ok = (n, c, x) => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + n + (c || !x ? "" : "  -> " + x)); };
CP._reset();
const S = t => CP.evaluateText(t).find(x => x.id === "stroke_srau_followup");
ok("stroke + ready for discharge fires", !!S("Acute ischemic stroke, ready for discharge tomorrow"));
ok("stroke + pending Holter fires", !!S("Stroke admission. Holter pending as outpatient"));
ok("stroke + pending echo fires", !!S("stroke, echo pending"));
ok("discharge without stroke does not fire", !S("CHF, ready for discharge"));
ok("stroke without discharge / pending result does not fire", !S("Acute stroke, on aspirin, neuro checks"));
ok("already mentions SRAU -> silent", !S("Stroke, discharge planned. f/u SRAU with Dr Hegadus"));
const r = S("stroke, discharge planned");
ok("has a severity (so it shows in Safety mode)", r && r.severity && r.severity.level === "base");
ok("pearl names SRAU and the discharge clinic", /SRAU/.test(r.pearl) && /Laura Fraser/.test(r.pearl));
ok("action: no CPOE, CC alone not enough, NUA wording, non-6ab form",
  /does not use CPOE/.test(r.action) && /alone is not enough/.test(r.action) &&
  r.action.includes("f/u SRAU with Dr Hegadus \u2013 please f/u echo and Holter") && r.action.includes("there is a form for SRAU") && /6ab/.test(r.action));
process.exit(fail ? 1 : 0);
