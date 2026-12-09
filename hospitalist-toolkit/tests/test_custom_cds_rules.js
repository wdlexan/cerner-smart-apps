/* node tests/test_custom_cds_rules.js  (from hospitalist-toolkit/) */
require("../js/test-suggest.js");
const TX = require("../js/treatment-suggest.js");
const CCR = require("../js/custom-cds-rules.js");
let fail = 0; const J = (x) => JSON.stringify(x);
const ok = (n, c, extra) => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + n + (c || !extra ? "" : "  -> " + extra)); };
CCR._reset();

ok("storage key", CCR.KEY === "tk_custom_cds_rules_v1");
ok("cleanLine strips Treat: and (...)", CCR.cleanLine("Treat: Hydrocortisone 100 mg IV (stress dose) q8h (then taper)") === "Hydrocortisone 100 mg IV q8h");
let r = CCR.saveRule({ condition: "Adrenal crisis", keywords: "adrenal crisis, addisonian crisis", workup: "Random cortisol (before steroids)\nACTH", treatments: "Treat: Hydrocortisone 100 mg IV (stat)\n- Normal saline bolus" });
ok("save ok", r.ok && r.rule.id && r.rule.createdAt, J(r));
ok("schema", Object.keys(r.rule).sort().join() === "condition,createdAt,id,keywords,treatments,workup");
ok("workup cleaned", r.rule.workup.join("|") === "Random cortisol|ACTH");
ok("treatments cleaned", r.rule.treatments.join("|") === "Hydrocortisone 100 mg IV|Normal saline bolus");
ok("persisted array", Array.isArray(CCR.rules()) && CCR.rules().length === 1);
ok("requires condition", !CCR.saveRule({ keywords: "x1", treatments: "a b" }).ok);
ok("requires keywords", !CCR.saveRule({ condition: "X", treatments: "a b" }).ok);
ok("requires treatments", !CCR.saveRule({ condition: "X", keywords: "xx" }).ok);

const tx = (t) => CCR.surface("treatments", t, []);
ok("fires on keyword", tx("Likely adrenal crisis on admission").length === 2);
ok("treatment item shape", tx("adrenal crisis")[0].action === "Hydrocortisone 100 mg IV" && tx("adrenal crisis")[0].custom && tx("adrenal crisis")[0].why[0].t === "Adrenal crisis");
ok("tests fire too", CCR.surface("tests", "adrenal crisis", []).map(x => x.name).join("|") === "Random cortisol|ACTH");
ok("negated: no", tx("No adrenal crisis").length === 0);
ok("negated: ruled out", tx("Addisonian crisis ruled out").length === 0 || tx("ruled out addisonian crisis").length === 0);
ok("negated: denies", tx("denies adrenal crisis").length === 0);
ok("whole word", tx("preadrenal crises").length === 0);
ok("own note line does not retrigger", tx("- Hydrocortisone 100 mg IV\n- Normal saline bolus").length === 0);
ok("skips duplicates already suggested", CCR.surface("treatments", "adrenal crisis", [{ action: "Normal saline bolus" }]).length === 1);

// edit in place, re-scan sees the change at once
const id = r.rule.id;
const e = CCR.saveRule({ id, condition: "Adrenal crisis", keywords: "adrenal crisis, cortisol deficiency", workup: "", treatments: "Hydrocortisone 100 mg IV" });
ok("edit keeps id + createdAt", e.ok && e.edited && e.rule.id === id && e.rule.createdAt === r.rule.createdAt);
ok("edited rule live", tx("cortisol deficiency").length === 1 && CCR.rules().length === 1);
ok("exportJson parses back", JSON.parse(CCR.exportJson())[0].id === id);
ok("delete", CCR.remove(id) && CCR.rules().length === 0 && tx("adrenal crisis").length === 0);
process.exit(fail ? 1 : 0);
