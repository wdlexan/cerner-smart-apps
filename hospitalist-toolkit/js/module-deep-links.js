/* Diagnosis -> toolkit module links (window.HTModuleLinks, window.MODULE_DEEP_LINKS + module.exports for Node tests).
   scan(text) finds whole-word diagnosis keywords / synonyms that are NOT negated and returns the links to show as "🧭 Open: <label>" pills in the Rounding notebook.
   A link is { id, label, tool, tab, q, dk, action, arg, params, urgent, kw[] }:
     tool    shell tab key (shell.js TOOLS): onc, copd, cryo, hypona, withdrawal, stroke, aki, round (guidelines open in the notebook's drawer) ...
     tab     tab / sub-tab key inside the tool (Oncology: emerg, lung, ...), or its visible button text (e.g. "Emergencies")
     q       heading text to scroll to and highlight (js/deeplink.js finds it in <summary> / headings)
     dk      data-k of a <details> to open (Oncology emergency cards)
     action/arg  extra step inside the tool (guideline -> opens that guideline in the drawer)
     params  extra address parameters for the tool page (Cryoneurolysis: problem=spas|kneeoa|hipfx)
     tpl     optional diagnosis-template id (js/diagnosis-templates.js): the notebook also loads that template into today's note when the pill is clicked (once)
     strict  optional: "rule out X", "r/o X" and "? X" count as negated for this link (default: only ruled-out-later wording is)
   Keywords of 3 capital letters or fewer (PE, TLS, AKI, DKA, SVC ...) match in that exact case only; longer ones ignore case.
   Negation: "no X", "not X", "without X", "denies X", "negative for X", "absence of X", "X ruled out / excluded / negative / absent", and "r/o X" when X is later ruled out.
   Navigation aid only; keywords are not diagnostic criteria. */
(function (root) {
  "use strict";
  var E = function (key, title, kw, urgent) { return { id: "onc-" + key, label: "Oncology \u203a Emergencies \u203a " + title, tool: "onc", tab: "emerg", q: title, dk: "em-" + key, kw: kw, urgent: !!urgent }; };
  var C = function (key, name, kw) { return { id: "onc-" + key, label: "Oncology \u203a " + name, tool: "onc", tab: key, q: "", kw: kw, urgent: false }; };
  var G = function (id, label, kw, urgent) { return { id: "gl-" + id, label: "Guideline \u203a " + label, tool: "round", tab: "", q: "", action: "guideline", arg: id, kw: kw, urgent: !!urgent }; };
  var T = function (key, label, kw, urgent, extra) { var o = { id: "tool-" + key + (extra && extra.suffix || ""), label: label, tool: key, tab: "", q: "", kw: kw, urgent: !!urgent }; Object.keys(extra || {}).forEach(function (k) { if (k !== "suffix") o[k] = extra[k]; }); return o; };

  var MODULE_DEEP_LINKS = [
    // Oncology emergencies
    E("fn", "Febrile neutropenia", ["neutropenic fever", "febrile neutropenia", "neutropenic sepsis", "febrile neutropaenia"], true),
    E("mscc", "Spinal cord compression", ["MSCC", "cord compression", "spinal cord compression", "malignant spinal cord compression", "epidural cord compression"], true),
    E("tls", "Tumour lysis syndrome", ["TLS", "tumor lysis", "tumour lysis", "tumor lysis syndrome", "tumour lysis syndrome"], true),
    E("hcal", "Hypercalcemia of malignancy", ["hypercalcemia", "hypercalcaemia", "hypercalcemia of malignancy"], true),
    E("svc", "Superior vena cava (SVC) syndrome", ["SVC syndrome", "SVC obstruction", "superior vena cava syndrome", "superior vena cava obstruction"], true),
    E("irae", "Immunotherapy side effects (irAEs)", ["irAE", "irAEs", "immunotherapy toxicity", "immune related adverse event", "immune-related adverse event", "immune related adverse events", "immune-related adverse events", "checkpoint inhibitor colitis", "checkpoint inhibitor pneumonitis"], false),
    E("adrenal", "Adrenal crisis", ["adrenal crisis", "addisonian crisis", "acute adrenal insufficiency"], true),
    // the 12 cancer tabs
    C("lung", "Lung", ["lung cancer", "NSCLC", "SCLC", "lung adenocarcinoma", "small cell lung cancer", "non-small cell lung cancer", "lung carcinoma"]),
    C("breast", "Breast", ["breast cancer", "breast carcinoma"]),
    C("crc", "Colorectal", ["colorectal cancer", "colon cancer", "rectal cancer", "CRC", "colorectal carcinoma"]),
    C("prostate", "Prostate", ["prostate cancer", "prostate carcinoma", "prostatic adenocarcinoma"]),
    C("leuk", "Leukemia", ["leukemia", "leukaemia", "AML", "CLL", "CML", "MDS", "myelodysplastic syndrome", "acute myeloid leukemia", "chronic lymphocytic leukemia", "chronic myeloid leukemia"]),
    C("lymph", "Lymphoma", ["lymphoma", "DLBCL", "Hodgkin", "Hodgkin lymphoma", "non-Hodgkin lymphoma", "follicular lymphoma"]),
    C("myeloma", "Myeloma", ["multiple myeloma", "myeloma", "MGUS", "smoldering myeloma", "smouldering myeloma", "plasmacytoma"]),
    C("bladder", "Bladder", ["bladder cancer", "urothelial carcinoma", "urothelial cancer", "bladder carcinoma"]),
    C("melanoma", "Melanoma", ["melanoma"]),
    C("hn", "Head & neck", ["head and neck cancer", "head & neck cancer", "HNSCC", "oropharyngeal cancer", "laryngeal cancer", "oral cavity cancer"]),
    C("kidney", "Kidney", ["renal cell carcinoma", "RCC", "kidney cancer", "renal cell cancer"]),
    C("panc", "Pancreas", ["pancreatic cancer", "pancreatic adenocarcinoma", "pancreas cancer"]),
    // COPD
    { id: "copd-exac", label: "COPD \u203a Exacerbation bundle", tool: "copd", tab: "", q: "Exacerbation and inpatient bundle", kw: ["AECOPD", "COPD exacerbation", "exacerbation of COPD"], urgent: false },
    { id: "copd-o2", label: "COPD \u203a BC home oxygen", tool: "copd", tab: "", q: "BC home oxygen", kw: ["home oxygen", "home O2", "home oxygen assessment"], urgent: false },
    { id: "copd", label: "COPD tool", tool: "copd", tab: "", q: "", kw: ["COPD", "emphysema", "chronic obstructive pulmonary disease"], urgent: false },
    // Cryoneurolysis (opens with the problem pre-selected)
    T("cryo", "Cryoneurolysis \u203a Spasticity", ["spasticity", "focal spasticity", "post-stroke spasticity", "spastic hemiparesis"], false, { suffix: "-spas", params: { problem: "spas" } }),
    T("cryo", "Cryoneurolysis \u203a Knee OA", ["knee OA", "knee osteoarthritis", "osteoarthritis of the knee", "knee arthritis"], false, { suffix: "-knee", params: { problem: "kneeoa" } }),
    T("cryo", "Cryoneurolysis \u203a Non-operative hip fracture", ["non-operative hip fracture", "nonoperative hip fracture", "non operative hip fracture", "palliative hip fracture", "hip fracture non-operative", "hip fracture nonoperative"], false, { suffix: "-hip", params: { problem: "hipfx" } }),
    // core hospitalist diagnoses -> guideline drawer / tool
    G("pe", "Pulmonary embolism / DVT", ["PE", "pulmonary embolism", "pulmonary embolus", "DVT", "deep vein thrombosis"], true),
    G("dka", "Diabetic ketoacidosis", ["DKA", "diabetic ketoacidosis"], true),
    G("ugib", "Upper GI bleed", ["GI bleed", "GIB", "UGIB", "upper GI bleed", "GI bleeding", "melena", "hematemesis", "upper gastrointestinal bleed", "gastrointestinal bleed"], true),
    G("aki", "AKI & contrast / med hold rules", ["AKI", "acute kidney injury", "acute renal failure"], false),
    G("hf", "Acute decompensated heart failure", ["acute decompensated heart failure", "ADHF", "decompensated heart failure", "CHF exacerbation"], false),
    G("cap", "Community-acquired pneumonia", ["CAP", "community acquired pneumonia", "community-acquired pneumonia", "pneumonia"], false),
    G("delirium", "Delirium & fall prevention", ["delirium"], false),
    T("hypona", "Sodium (hypo / hyper)", ["hyponatremia", "hyponatraemia", "hypernatremia", "hypernatraemia", "SIADH"], false),
    T("withdrawal", "Withdrawal (alcohol, opioids\u2026)", ["CIWA", "alcohol withdrawal", "withdrawal seizure", "delirium tremens", "opioid withdrawal"], true),
    T("stroke", "Stroke follow-up", ["stroke", "CVA", "cerebral infarct", "ischemic stroke", "ischaemic stroke", "TIA"], false),
    T("aki", "AKI tool", ["AKI", "acute kidney injury"], false, { suffix: "-tool" }),
    // Peritoneal carcinomatosis: opens the pc tab and loads the peritoneal_carcinomatosis template (same keywords as that template; "rule out" / "r/o" / "?" mentions do not count)
    { id: "tool-pc", label: "Peritoneal Carcinomatosis", tool: "pc", tab: "", q: "", tpl: "peritoneal_carcinomatosis", strict: true, urgent: false, kw: ["peritoneal carcinomatosis", "peritoneal metastases", "omental caking", "malignant ascites"] },
    T("af", "AF (acute illness)", ["atrial fibrillation", "AFib", "rapid AF", "atrial flutter"], false),
    T("calc", "Calculators \u203a CHA\u2082DS\u2082-VASc", ["CHA2DS2-VASc", "CHADS-VASc", "HAS-BLED"], false, { suffix: "-chads", q: "CHA2DS2-VASc" })
  ];

  var esc = function (s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); };
  var rxCache = {};
  function rxFor(kw) {
    if (rxCache[kw]) return rxCache[kw];
    var cs = kw.length <= 3 && kw === kw.toUpperCase() && /[A-Z]/.test(kw);   // short all-capital acronyms: exact case
    return (rxCache[kw] = new RegExp("(^|[^A-Za-z0-9])(" + esc(kw).replace(/\\? /g, "\\s+").replace(/-/g, "[-\\s]?") + ")(?![A-Za-z0-9])", cs ? "g" : "gi"));
  }

  var PRE_NEG = /\b(?:no|not|without|denies|denied|deny|negative for|neg for|absence of|free of|nil|never|no evidence of|no signs? of|no history of|no hx of|no known|nor)\b[^.;:\n]*$/i;
  var PRE_RO = /(?:\br\/o\b|\brule[- ]?out\b|\bto exclude\b|\bexclude\b)[^.;:\n]*$/i;
  var POST_NEG = /^[\s,)\]-]*(?:was |is |has been |were |now )?(?:ruled out|excluded|negative|neg\b|absent|not (?:seen|present|suspected|found|likely)|r\/o'?d)/i;
  var POST_RO = /\b(?:ruled out|excluded|negative|r\/o'?d)\b/i;

  function negated(text, start, end, strict) {
    var b = Math.max(text.lastIndexOf(".", start), text.lastIndexOf(";", start), text.lastIndexOf(":", start), text.lastIndexOf("\n", start), text.lastIndexOf("!", start), text.lastIndexOf("?", start));
    var pre = text.slice(b + 1, start), cut = /\b(?:but|however|although|except|though)\b/ig, m, last = -1; while ((m = cut.exec(pre))) last = m.index + m[0].length;
    if (last >= 0) pre = pre.slice(last);   // a new clause after "but"
    pre = pre.slice(-70);
    var after = text.slice(end, end + 80), stop = after.search(/[.;\n]/); if (stop >= 0) after = after.slice(0, stop);
    if (PRE_NEG.test(pre)) return true;
    if (POST_NEG.test(after)) return true;
    if (PRE_RO.test(pre) && POST_RO.test(after)) return true;
    if (strict && (PRE_RO.test(pre) || /\?\s*$/.test(text.slice(Math.max(0, start - 6), start)))) return true;   // strict links: "rule out X" / "r/o X" / "? X"
    return false;
  }

  function hit(text, link) {
    for (var i = 0; i < link.kw.length; i++) {
      var re = rxFor(link.kw[i]), m;
      re.lastIndex = 0;
      while ((m = re.exec(text))) {
        var s = m.index + m[1].length, e = s + m[2].length;
        if (!negated(text, s, e, link.strict)) return link.kw[i];
        if (m[0].length === 0) re.lastIndex++;
      }
    }
    return "";
  }

  // scan(text [, links]) -> [{ link, kw }] in registry order, urgent first
  function scan(text, links) {
    text = String(text == null ? "" : text); if (!text.trim()) return [];
    var out = [];
    (links || MODULE_DEEP_LINKS).forEach(function (l) { var k = hit(text, l); if (k) out.push({ link: l, kw: k }); });
    return out.sort(function (a, b) { return (b.link.urgent ? 1 : 0) - (a.link.urgent ? 1 : 0); });
  }
  var byId = function (id) { return MODULE_DEEP_LINKS.filter(function (l) { return l.id === id; })[0] || null; };

  var api = { MODULE_DEEP_LINKS: MODULE_DEEP_LINKS, scan: scan, byId: byId, negated: negated };
  root.MODULE_DEEP_LINKS = MODULE_DEEP_LINKS; root.HTModuleLinks = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
