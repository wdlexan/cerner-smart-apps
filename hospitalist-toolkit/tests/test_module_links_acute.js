// Node test: high-acuity deep-link pills (asplenia, acidbase, lytes, edr, dementia, adrenal, liver, acs, chf, seizure, sbo, ibd) + copd topic in suggest-rules.js
// Run from hospitalist-toolkit/: node tests/test_module_links_acute.js
const assert = require("assert"), ML = require("../js/module-deep-links.js"), R = require("../suggest-rules.js");
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const ids = (t) => ML.scan(t).map((x) => x.link.id);
const has = (t, id) => ids(t).includes(id), no = (t, id) => !ids(t).includes(id);
// positives per module (every keyword the spec lists)
const POS = {
  "tool-asplenia": ["asplenia", "asplenic", "hyposplenism", "splenectomy", "s/p splenectomy", "post-splenectomy", "no spleen", "without a spleen", "OPSI", "Howell-Jolly bodies", "sickle cell disease", "HbSS", "Z90.81", "D73.0"],
  "tool-acidbase": ["metabolic acidosis", "respiratory acidosis", "metabolic alkalosis", "respiratory alkalosis", "DKA", "high anion gap", "HAGMA", "NAGMA", "ABG", "VBG"],
  "tool-lytes": ["hypokalemia", "hyperkalemia", "hypomagnesemia", "hypophosphatemia", "refeeding", "hypercalcemia", "hypocalcemia"],
  "tool-edr": ["eating disorder", "anorexia nervosa", "bulimia", "ARFID", "refeeding syndrome"],
  "tool-dementia": ["dementia", "Alzheimer's disease", "cognitive impairment", "delirium", "acute confusion"],
  "tool-adrenal": ["adrenal insufficiency", "Addison disease", "hypocortisolism", "chronic steroid use", "stress-dose steroids", "stress dose hydrocortisone"],
  "tool-liver": ["cirrhosis", "decompensated liver disease", "ascites", "SBP", "spontaneous bacterial peritonitis", "hepatic encephalopathy", "esophageal varices"],
  "tool-acs": ["NSTEMI", "STEMI", "acute coronary syndrome", "unstable angina", "troponin elevation"],
  "tool-chf": ["heart failure", "CHF", "HFrEF", "HFpEF", "decompensated heart failure", "acute pulmonary edema"],
  "tool-seizure": ["seizure", "status epilepticus", "epilepsy", "convulsion"],
  "tool-sbo": ["small bowel obstruction", "SBO", "ileus", "volvulus"],
  "tool-ibd": ["Crohn's disease", "ulcerative colitis", "IBD flare"]
};
Object.keys(POS).forEach((id) => POS[id].forEach((k) => {
  const want = id === "tool-seizure" && /status/.test(k) ? "tool-seizure-status" : id;
  ok(has("Admitted with " + k + " today.", want), id + " <- " + k);
  ok(has("PMHx: " + k, want), id + " <- PMHx " + k);
}));
// tool keys exist in the registry and link to the right tab
Object.keys(POS).forEach((id) => { const l = ML.byId(id); ok(l && l.tool === id.replace("tool-", "") && !l.tab, id + " target"); });
ok(ML.byId("tool-acs").urgent === true && ML.byId("tool-seizure-status").urgent === true && !ML.byId("tool-liver").urgent, "urgent flags");
// negation: the existing filter applies to all of them
[["no history of cirrhosis", "tool-liver"], ["denies chest pain", "tool-acs"], ["spleen intact", "tool-asplenia"], ["no asplenia", "tool-asplenia"], ["without a history of splenectomy", "tool-asplenia"],
 ["negative for STEMI", "tool-acs"], ["no NSTEMI on serial troponins", "tool-acs"], ["denies seizures", "tool-seizure"], ["no evidence of ileus", "tool-sbo"], ["No Crohn's", "tool-ibd"],
 ["no heart failure", "tool-chf"], ["CHF ruled out", "tool-chf"], ["no hypokalemia", "tool-lytes"], ["without metabolic acidosis", "tool-acidbase"], ["denies dementia", "tool-dementia"],
 ["no eating disorder", "tool-edr"], ["no adrenal insufficiency", "tool-adrenal"], ["no ascites", "tool-liver"], ["no hepatic encephalopathy", "tool-liver"]].forEach(([t, id]) => ok(no(t, id), "negated: " + t));
ok(has("no spleen on CT, s/p trauma", "tool-asplenia") && has("lives without a spleen", "tool-asplenia"), "'no spleen' / 'without a spleen' are positive findings");
ok(has("Denies chest pain. NSTEMI confirmed", "tool-acs"), "negation stops at the sentence");
// SBP = systolic BP is NOT the liver pill; SBP as a diagnosis is; malignant ascites stays on pc only
["SBP 95 on arrival", "hold if SBP < 100", "SBP: 120", "SBP of 90", "SBP was low overnight"].forEach((t) => ok(no(t, "tool-liver"), "systolic BP: " + t));
ok(has("cirrhosis admitted with SBP, on ceftriaxone", "tool-liver") && has("SBP prophylaxis", "tool-liver"), "SBP as a diagnosis");
ok(no("CT: malignant ascites", "tool-liver") && has("CT: malignant ascites", "tool-pc") && has("new ascites on exam", "tool-liver"), "malignant ascites -> pc only");
// short acronyms need the exact case; long words ignore case
ok(no("the sbo was reviewed", "tool-sbo") && has("SBO on CT", "tool-sbo") && no("chf", "tool-chf") && has("Congestive Heart Failure", "tool-chf"), "case rules");
// STEMI inside NSTEMI is one word
ok(ids("NSTEMI").filter((i) => i === "tool-acs").length === 1, "one acs pill");
// adrenal: crisis wording -> Oncology Emergencies card only; otherwise the adrenal tab
ok(has("adrenal crisis", "onc-adrenal") && no("adrenal crisis", "tool-adrenal"), "adrenal crisis -> onc card, not the adrenal tab");
ok(has("acute adrenal insufficiency, hypotensive", "onc-adrenal") && no("acute adrenal insufficiency, hypotensive", "tool-adrenal"), "acute adrenal insufficiency -> crisis card");
ok(has("Addisonian crisis", "onc-adrenal") && no("Addisonian crisis", "tool-adrenal"), "Addisonian crisis");
ok(has("known adrenal insufficiency on hydrocortisone", "tool-adrenal") && no("known adrenal insufficiency on hydrocortisone", "onc-adrenal"), "no crisis wording -> adrenal tab");
ok(has("no adrenal crisis; chronic steroid use for PMR", "tool-adrenal") && no("no adrenal crisis; chronic steroid use for PMR", "onc-adrenal"), "negated crisis -> adrenal tab");
ok(ML.scan("adrenal crisis")[0].link.urgent === true, "crisis card stays urgent");
// registry shape; ids unique
const all = ML.MODULE_DEEP_LINKS.map((l) => l.id); ok(new Set(all).size === all.length, "unique link ids");
ok(ML.MODULE_DEEP_LINKS.every((l) => l.id && l.label && l.tool && l.kw.length), "registry shape");
// tool keys exist in shell.js TOOLS
const fs = require("fs"), shell = fs.readFileSync(__dirname + "/../shell.js", "utf8");
ML.MODULE_DEEP_LINKS.filter((l) => l.tool !== "round").forEach((l) => ok(new RegExp('key: "' + l.tool + '"').test(shell), "shell tab exists: " + l.tool));
// suggest-rules.js copd topic
["copd", "emphysema", "aecopd", "chronic bronchitis", "home oxygen", "hypercapnic respiratory failure"].forEach((k) => ok(R.topicHits("Admitted with " + k + ".").copd, "copd topic <- " + k));
["no COPD", "denies emphysema", "without home oxygen"].forEach((t) => ok(!R.topicHits(t).copd, "copd negated: " + t));
ok(R.suggest({ text: "known COPD, now hypercapnic respiratory failure" }).some((s) => s.key === "copd"), "suggest() offers copd");
ok(R.TOPICS.map((t) => t.key).filter((k) => k === "copd").length === 1 && /GOLD|exacerbation/i.test(R.HINT.copd), "one copd topic with a hint");
console.log("test_module_links_acute.js: " + n + " checks passed");
