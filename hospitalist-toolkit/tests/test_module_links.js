// Node test for js/module-deep-links.js (diagnosis -> toolkit module links). Run from hospitalist-toolkit/: node tests/test_module_links.js
const assert = require("assert"), ML = require("../js/module-deep-links.js");
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const ids = (t) => ML.scan(t).map((x) => x.link.id);
ok(ids("Neutropenic fever day 3 on R-CHOP").includes("onc-fn"), "neutropenic fever");
ok(ML.scan("febrile neutropenia")[0].link.urgent === true && ML.scan("febrile neutropenia")[0].link.dk === "em-fn", "FN urgent, dk");
["MSCC", "cord compression"].forEach((t) => ok(ids("new " + t + " on MRI").includes("onc-mscc"), t));
ok(ids("TLS after venetoclax").includes("onc-tls") && ids("tumor lysis").includes("onc-tls"), "TLS");
ok(ids("hypercalcemia of malignancy").includes("onc-hcal") && ids("SVC syndrome").includes("onc-svc") && ids("irAE colitis").includes("onc-irae") && ids("immunotherapy toxicity").includes("onc-irae"), "other emergencies");
// 12 cancer tabs
const cancers = { lung: "NSCLC", breast: "breast cancer", crc: "colorectal cancer", prostate: "prostate cancer", leuk: "CLL", lymph: "DLBCL", myeloma: "smoldering myeloma", bladder: "bladder cancer", melanoma: "melanoma", hn: "head and neck cancer", kidney: "RCC", panc: "pancreatic cancer" };
Object.keys(cancers).forEach((k) => ok(ids("Hx of " + cancers[k] + " on treatment").includes("onc-" + k), k));
["AML", "CML", "MDS"].forEach((a) => ok(ids("known " + a).includes("onc-leuk"), a)); ["Hodgkin", "plasmacytoma", "MGUS", "SCLC"].forEach((a) => ok(ids("has " + a).some((i) => /onc-(lymph|myeloma|lung)/.test(i)), a));
// COPD, cryo, core
ok(ids("AECOPD").includes("copd-exac") && ids("COPD on home oxygen").includes("copd-o2") && ids("COPD on home oxygen").includes("copd"), "COPD");
const cr = ML.scan("knee OA pain").map((x) => x.link).find((l) => l.tool === "cryo"); ok(cr && cr.params.problem === "kneeoa", "cryo knee OA problem param");
ok(ML.scan("spasticity left arm").some((x) => x.link.params && x.link.params.problem === "spas") && ML.scan("non-operative hip fracture").some((x) => x.link.params && x.link.params.problem === "hipfx"), "cryo spasticity / hip");
const core = { PE: "gl-pe", DKA: "gl-dka", "GI bleed": "gl-ugib", AKI: "gl-aki", hyponatremia: "tool-hypona", CIWA: "tool-withdrawal", stroke: "tool-stroke" };
Object.keys(core).forEach((k) => ok(ids("admitted with " + k).includes(core[k]), k));
ok(ids("adrenal crisis").includes("onc-adrenal"), "adrenal crisis");
// negation safety
["no PE", "No evidence of PE", "negative for DKA", "denies cord compression", "PE ruled out", "r/o PE, ruled out", "without hypercalcemia", "TLS excluded", "no fever, no neutropenic fever", "CT negative for pulmonary embolism"].forEach((t) => ok(ids(t).length === 0, "negated: " + t + " -> " + ids(t)));
ok(!ids("r/o PE").includes("gl-pe"), "r/o PE is an order, not a finding");
// PE: study titles and negated results never trigger
const DT = require("../js/diagnosis-templates.js"), peTpl = DT.DIAGNOSIS_TEMPLATES.find((t) => t.id === "pe");
const snippet = "CT Chest for PE w/ Contrast (2026-12-21): 1. No pulmonary embolus.";
const peFires = (t) => ids(t).includes("gl-pe") || DT.templateMentioned(peTpl, t);
[snippet, "CTPA ordered", "R/O PE", "?PE", "CT PE protocol pending", "negative for pulmonary embolism", "PE ruled out", "ruled out PE", "absence of PE", "without evidence of PE", "PE not seen",
  "no evidence of acute or chronic pulmonary embolism", "CTPA: no filling defects"].forEach((t) => ok(!peFires(t), "PE must not fire: " + t));
["CT Chest for PE: acute right lower lobe pulmonary embolus.", "R/O PE. PE confirmed on CTPA", "CTPA: bilateral segmental filling defects", "saddle embolus", "history of PE on apixaban"].forEach((t) => ok(peFires(t), "PE fires: " + t));
ok(ids("no cough but new PE on CT").includes("gl-pe"), "'but' starts a new clause");
ok(ids("Denies chest pain. PE confirmed on CTPA").includes("gl-pe"), "negation stops at the sentence");
ok(ids("known DKA; no TLS").includes("gl-dka") && !ids("known DKA; no TLS").includes("onc-tls"), "only the non-negated one (DKA also opens Acid-base)");
// whole word / case
ok(!ids("hope pending").length && !ids("the pe was reviewed").includes("gl-pe") && !ids("PEEP 8 and TLSX").length, "whole word, short acronyms exact case");
ok(ids("Pulmonary Embolism").includes("gl-pe"), "long keyword ignores case");
ok(ML.scan("DKA and febrile neutropenia")[0].link.urgent, "urgent first");
// Peritoneal carcinomatosis -> pc tab + template
["peritoneal carcinomatosis", "peritoneal metastases", "omental caking", "malignant ascites"].forEach((k) => ok(ids("CT: " + k + " with ascites").includes("tool-pc"), "pc keyword " + k));
const pcl = ML.byId("tool-pc"); ok(pcl && pcl.tool === "pc" && pcl.tpl === "peritoneal_carcinomatosis" && !pcl.urgent, "pc link target + template");
["No peritoneal carcinomatosis on CT", "rule out peritoneal carcinomatosis", "r/o omental caking", "? malignant ascites", "without peritoneal metastases", "peritoneal carcinomatosis was ruled out", "Plan: rule out peritoneal carcinomatosis."].forEach((t) => ok(!ids(t).includes("tool-pc"), "pc negated: " + t));
ok(ids("PMHx: no peritoneal carcinomatosis.\nA&P: 1. Peritoneal carcinomatosis, for paracentesis").includes("tool-pc"), "negated in one section, confirmed in another");
ok(ids("r/o DVT").includes("gl-pe"), "strict negation is per link: r/o DVT still suggests the guideline");
ok(ML.MODULE_DEEP_LINKS.every((l) => l.id && l.label && l.tool && l.kw.length), "registry shape");
console.log("test_module_links.js: " + n + " checks passed (" + ML.MODULE_DEEP_LINKS.length + " links)");
