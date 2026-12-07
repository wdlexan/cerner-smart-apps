/* node tests/test_learned_rules.js  (from hospitalist-toolkit/) */
require("../js/test-suggest.js");
const TX = require("../js/treatment-suggest.js");
const LR = require("../js/learned-rules.js");
const DT = require("../js/diagnosis-templates.js");
let fail = 0;
const ok = (n, c, extra) => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + n + (c || !extra ? "" : "  -> " + extra)); };
const J = (x) => JSON.stringify(x);
LR._reset();

// ---- PHI scrub ----
const ids = ["Margaret Smith", "Smith", "Margaret", "9876543210", "1957-03-02"];
ok("identifiers removed", LR.clean("Call Smith re: hydrocortisone for Margaret", ids) === "Call re: hydrocortisone for", LR.clean("Call Smith re: hydrocortisone for Margaret", ids));
ok("dates, phones, e-mail, MRN removed", !/\d{3}[- ]\d{4}|@|2026|MRN|12345678/.test(LR.clean("Stress steroid 250-819-0168 a@b.ca Dec 7, 2026 MRN 12345678 on 2026-12-07", [])), LR.clean("Stress steroid 250-819-0168 a@b.ca Dec 7, 2026 MRN 12345678 on 2026-12-07", []));
ok("doctor names removed", !/Patel/.test(LR.clean("Discuss with Dr. Patel", [])));
ok("clinical doses are kept", LR.clean("Unfractionated heparin 5,000 U SC q8–12h", []) === "Unfractionated heparin 5,000 U SC q8–12h" && LR.clean("Heparin 10000 U SC", []) === "Heparin 10000 U SC");
ok("label length capped", LR.clean("x".repeat(500), []).length <= 140);

// ---- Plan -> checkboxes ----
const note = "S: tired\nPlan:\n- Stat random cortisol & ACTH\n- Stress-dose IV hydrocortisone 100 mg IV stat\n- Test ordered: Sodium level, CBC\n- Test reviewed: lytes\n- Hold ramipril for Margaret Smith\n\nDisposition:\n- Home Friday";
const pi = LR.planItems(note, ids);
ok("tests extracted from diagnostic lines + Test ordered list", J(pi.tests) === J(["Stat random cortisol & ACTH", "Sodium level", "CBC"]), J(pi.tests));
ok("treatments extracted, identifiers stripped", J(pi.treatments) === J(["Stress-dose IV hydrocortisone 100 mg IV stat", "Hold ramipril for"]), J(pi.treatments));
ok("lines outside Plan ignored", !J(pi).includes("Home Friday"));
ok("no Plan heading -> nothing", LR.planItems("- Hold ramipril", []).treatments.length === 0);

// ---- Save Rule ----
let r = LR.saveRule({ keywords: "adrenal crisis, cortisol, hydrocortisone", group: "ENDOCRINE / METABOLIC", tests: pi.tests, treatments: pi.treatments });
ok("rule saved", r.ok && r.rule.keywords.length === 3 && r.rule.id.startsWith("learned-adrenal-crisis-"), J(r));
ok("rule is template-shaped for js/diagnosis-templates.js", ["id", "title", "category", "keywords", "body"].every((k) => r.rule[k]) && /^- /.test(r.rule.body));
ok("needs a keyword", !LR.saveRule({ keywords: "", tests: ["CBC"] }).ok);
ok("needs an item", !LR.saveRule({ keywords: "sepsis", tests: [], treatments: [] }).ok);
ok("bad keyword dropped (must start/end alphanumeric)", LR.saveRule({ keywords: "-bad-, ok kw", treatments: ["Do thing"] }).rule.keywords.join() === "ok kw");
const again = LR.saveRule({ keywords: "cortisol, adrenal crisis, hydrocortisone", group: "ENDOCRINE / METABOLIC", tests: ["TSH"], treatments: ["Hold ramipril for"] });
ok("same keywords merge into the existing rule (no duplicate)", again.merged && LR.rules().filter((x) => x.keywords.includes("cortisol")).length === 1 && again.rule.tests.includes("TSH") && again.rule.tests.length === 4);
ok("stored under tk_learned_rules_v1 and nothing patient-specific in it", LR.KEY === "tk_learned_rules_v1" && !/Smith|Margaret/.test(J(LR.state())));

// ---- surfacing ----
let ctxText = "68F with presumed adrenal crisis";
let t = LR.surface("tests", ctxText, []), x = LR.surface("treatments", ctxText, []);
ok("learned tests surface when a keyword is in the text", t.some((i) => i.name === "Sodium level") && t[0].group === "Endocrine & metabolic" && t[0].learned.kind === "rule", J(t[0]));
ok("learned treatments surface with action + pill", x.some((i) => i.action === "Stress-dose IV hydrocortisone 100 mg IV stat" && i.why[0].t === "adrenal crisis"), J(x[0]));
ok("negated keyword does not trigger", LR.surface("tests", "no adrenal crisis. routine", []).length === 0);
ok("no keyword -> nothing", LR.surface("tests", "knee pain", []).length === 0);
ok("already-suggested item is not duplicated", LR.surface("treatments", ctxText, [{ action: "stress-dose iv hydrocortisone 100 mg iv stat" }]).every((i) => i.action !== "Stress-dose IV hydrocortisone 100 mg IV stat"));
const own = "S: x\nPlan:\n- Stress-dose IV hydrocortisone 100 mg IV stat\n- Test ordered: Sodium level, CBC";
ok("inserted note lines never re-trigger their own rule (unticked row must stay)", LR.surface("treatments", own.replace(/adrenal crisis/g, ""), []).length === 0 && LR.matchRules(own).length === 0);
ok("mergeGroups keeps each group together", J(LR.mergeGroups([{ group: "A", n: 1 }, { group: "B", n: 2 }, { group: "A", n: 3 }]).map((i) => i.n)) === "[1,3,2]");

// ---- habits: 2-use promotion ----
const dx = [{ id: "copd", label: "COPD" }];
ok("1st use is recorded but not surfaced", LR.recordHabits(dx, ["Incentive spirometry q2h"], "p1|2026-12-06").length === 0 && LR.habitItems(dx, []).length === 0);
ok("same patient + day again does not double count", LR.recordHabits(dx, ["Incentive spirometry q2h"], "p1|2026-12-06").length === 0 && LR.state().habits["copd||incentive spirometry q2h"].useCount === 1);
const pr = LR.recordHabits(dx, ["incentive  spirometry q2h"], "p2|2026-12-07");
ok("2nd use (another patient/day, normalised text) promotes it", pr.length === 1 && pr[0].useCount === 2, J(pr));
let hi = LR.habitItems(dx, []);
ok("promoted habit surfaces as a Learned item under its diagnosis", hi.length === 1 && hi[0].action === "Incentive spirometry q2h" && hi[0].learned.kind === "habit" && hi[0].why[0].t === "COPD", J(hi));
ok("not surfaced for a different diagnosis", LR.habitItems([{ id: "cap", label: "CAP" }], []).length === 0);
ok("no patient id stored, only hashes", !/p1|p2/.test(J(LR.state().habits).replace(/"seen":\[[^\]]*\]/g, "")) );
ok("identifiers stripped before counting", (LR.recordHabits(dx, ["Call Smith about spirometry"], "p3|d", ["Smith"]), !J(LR.state().habits).includes("Smith")));
LR.forget(hi[0].learned.id, "habit");
ok("forgetting a habit hides it", LR.habitItems(dx, []).length === 0);
LR.recordHabits(dx, ["Incentive spirometry q2h"], "p9|2026-12-09"); LR.recordHabits(dx, ["Incentive spirometry q2h"], "p8|2026-12-10");
ok("and it stays dismissed (does not come back by recounting)", LR.habitItems(dx, []).length === 0);

// ---- forget a rule ----
const rid = LR.rules().find((q) => q.keywords.includes("cortisol")).id;
ok("forget rule removes it", LR.forget(rid, "rule") && !LR.rules().some((q) => q.id === rid));

// ---- JSON backup / import (rides inside exportTemplatesJson / importTemplatesJson) ----
LR._reset();
LR.saveRule({ keywords: "adrenal crisis", group: "ENDOCRINE / METABOLIC", tests: ["Stat random cortisol & ACTH"], treatments: ["Stress-dose IV hydrocortisone 100 mg IV stat"] });
LR.recordHabits(dx, ["Incentive spirometry q2h"], "a|1"); LR.recordHabits(dx, ["Incentive spirometry q2h"], "b|2");
const out = DT.exportTemplatesJson ? JSON.parse(globalThis.exportTemplatesJson()) : null;
ok("template export carries learned rules + habits", out && out.learned && out.learned.rules.length === 1 && Object.keys(out.learned.habits).length === 1 && out.app === "diagnosis-templates", out && J(Object.keys(out)));
ok("export has no per-patient hashes", !/"seen"/.test(J(out.learned)));
const dump = globalThis.exportTemplatesJson();
LR._reset();
ok("store is empty after reset", LR.rules().length === 0);
const imp = globalThis.importTemplatesJson(dump);
ok("template import restores learned rules + habits", imp.ok && imp.learned && imp.learned.rules === 1 && imp.learned.habits === 1 && LR.rules().length === 1 && LR.habitItems(dx, []).length === 1, J(imp));
const imp2 = globalThis.importTemplatesJson(J({ learned: { rules: [{ keywords: ["sepsis"], treatments: ["Blood cultures x2, call Dr. Patel 250-819-0168"] }, { keywords: [], tests: ["x"] }, "junk"], habits: { "bad key": { dx: "a b", action: "zz" } } } }));
ok("learned-only file imports; junk skipped; PHI scrubbed again", imp2.ok && imp2.learned.rules === 1 && imp2.learned.skipped >= 2 && !/Patel|819/.test(J(LR.rules())), J(imp2));
ok("a plain templates export (no learned key) still imports", globalThis.importTemplatesJson(J({ app: "diagnosis-templates", version: 1, records: [] })).ok);

console.log(fail ? "\n" + fail + " FAILED" : "\nall passed");
process.exit(fail ? 1 : 0);
