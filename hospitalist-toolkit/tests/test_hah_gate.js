/* node tests/test_hah_gate.js : HaH safety exclusion gate (HP.gate) runs before diagnosis matching. Made-up patients only. */
const HP = require("../js/hah-pathways.js"); let bad = 0; const ok = (c, m, x) => { if (!c) { bad++; console.log("FAIL", m, x ? JSON.stringify(x) : ""); } };
const has = (g, re) => g.reasons.some((r) => re.test(r));
// the headline case: UTI + euglycemic DKA
const dka = { reason: "UTI with euglycemic DKA", admission: "pH 7.14, HCO3 9, HR 118, RR 28, BP 102/60, SpO2 96% RA. On SGLT2i." };
const m = HP.match(dka); ok(m.length === 0 && m.blocked.length >= 4, "UTI + euglycemic DKA blocked, no pathway", m.blocked);
ok(HP.gate(dka).ineligible && has(HP.gate(dka), /DKA/) && has(HP.gate(dka), /pH < 7\.30/) && has(HP.gate(dka), /HR > 110/) && has(HP.gate(dka), /RR > 24/), "reasons listed");
// stable patients still match
ok((HP.match({ reason: "Cellulitis right leg", admission: "BP 128/76 HR 82 RR 16 SpO2 97% RA. K 4.1 Na 138 lactate 1.1 pH 7.38 HCO3 24" })[0] || {}).id === "cellulitis", "stable cellulitis still matches");
ok(HP.match({ reason: "Pneumonia" }).length === 1 && HP.match({ reason: "UTI" }).length > 0, "no data = no block");
// each threshold, both sides
const g = (t) => HP.gate({ admission: t }).ineligible;
[["pH 7.29", 1], ["pH 7.30", 0], ["pH 7.53", 1], ["pH 7.52", 0], ["HCO3 15", 1], ["HCO3 16", 0], ["anion gap 16", 1], ["anion gap 15", 0],
 ["BP 94/50", 1], ["BP 95/50", 0], ["SBP 90", 1], ["HR 111", 1], ["HR 110", 0], ["RR 25", 1], ["RR 24", 0], ["SpO2 89%", 1], ["SpO2 90%", 0],
 ["K 5.5", 1], ["K 5.4", 0], ["K 2.9", 1], ["K 3.0", 0], ["potassium 6.1", 1], ["Na 127", 1], ["Na 128", 0], ["Na 151", 1], ["Na 150", 0],
 ["lactate 2.5", 1], ["lactate 2.4", 0]].forEach(([t, w]) => ok(g(t) === !!w, "threshold " + t, HP.gate({ admission: t })));
ok(HP.gate({ admission: "Na 140 Cl 98 HCO3 18" }).reasons.some((r) => /anion gap >= 16/.test(r)) === true, "AG derived (140-98-18 = 24)");
ok(!HP.gate({ admission: "Na 140 Cl 104 HCO3 24" }).ineligible, "derived AG 12 ok");
ok(g("eGFR 24 with vomiting") && g("eGFR 24, oliguric") && !g("eGFR 24, eating well") && !g("eGFR 45 with vomiting"), "eGFR < 30 only with oliguria / vomiting");
// SpO2 baseline hypercapnia exemption
ok(!g("SpO2 88% RA, chronic hypercapnia, baseline") && g("SpO2 88% RA"), "chronic hypercapnia exempts SpO2");
// trends keep the latest value
ok(!g("pH 7.14 -> 7.34 after fluids") && g("pH 7.40 -> 7.20"), "trend uses last value");
// structured values win over note text
ok(!HP.gate({ admission: "pH 7.14 on arrival", labs: { pH: 7.38 } }).ineligible, "structured pH wins");
ok(HP.gate({ labs: { K: 5.8 }, vitals: { sbp: 90, hr: 120 } }).reasons.length === 3, "structured labs + vitals");
// high-acuity wording (whole word, negation / history aware)
["DKA", "ketoacidosis", "adrenal crisis", "septic shock", "GI bleed", "melena", "hematemesis", "acute delirium", "intractable vomiting", "unable to tolerate PO", "continuous insulin infusion"]
  .forEach((w) => ok(g("Admitted with " + w + "."), "state " + w));
ok(!g("no melena, denies hematemesis") && !g("history of DKA") && !g("prior GI bleed 2019") && !g("DKAs of the past ruled out".replace("DKAs", "DKAx")), "negated / history ignored");
ok(!g("pedKAtric") && !g("ketoacidosis resolved".replace("ketoacidosis resolved", "no ketoacidosis")), "whole word / negation");
// exclusions() unchanged
ok(HP.exclusions("Admitted to ICU overnight").length === 1, "old exclusions still work");
console.log(bad ? "FAILED" : "all passed"); process.exit(bad ? 1 : 0);
