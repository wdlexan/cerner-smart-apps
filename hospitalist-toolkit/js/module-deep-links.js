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
   rx      optional: extra RegExp[] (global, own word boundaries) for words that need context, e.g. SBP not followed by a number, ascites not preceded by "malignant"; same negation filter
   suppressIf  optional: link ids; the link is dropped when any of them also matched (adrenal tab yields to the Oncology adrenal-crisis card)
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
    T("calc", "Calculators \u203a CHA\u2082DS\u2082-VASc", ["CHA2DS2-VASc", "CHADS-VASc", "HAS-BLED"], false, { suffix: "-chads", q: "CHA2DS2-VASc" }),

    // ---- High-acuity inpatient modules (same scan: problems, PMHx, admission note, today's live note; same negation filter) ----
    // Whole words only, so plurals / alternate spellings are listed. `rx` = extra regexes for words that need context (SBP also means systolic BP; "malignant ascites" belongs to the pc link).
    T("asplenia", "Asplenia (no spleen)", ["asplenia", "asplenic", "hyposplenism", "hyposplenia", "splenectomy", "splenectomized", "splenectomised", "post-splenectomy", "no spleen", "absent spleen", "without a spleen", "OPSI", "Howell-Jolly", "Howell-Jolly bodies", "sickle cell", "HbSS", "Z90.81", "D73.0"], false),
    // Peripheral smear: schistocytes (TMA) and blasts are urgent pills; the tab opens with that finding already ticked (?finding=)
    T("smear", "Peripheral smear \u203a Schistocytes (TMA / TTP)", ["schistocyte", "schistocytes", "fragmented red cells", "fragmented red blood cells", "fragmented RBCs", "helmet cells", "MAHA", "microangiopathic hemolytic anemia", "microangiopathic haemolytic anaemia", "microangiopathic hemolysis"], true, { suffix: "-tma", params: { finding: "schisto" } }),
    T("smear", "Peripheral smear \u203a Circulating blasts", ["blast", "blasts", "circulating blasts", "peripheral blasts", "myeloblasts", "lymphoblasts", "blast crisis"], true, { suffix: "-blasts", params: { finding: "blasts" } }),
    T("smear", "Peripheral smear", ["peripheral smear", "blood smear", "blood film", "peripheral blood film", "spherocyte", "spherocytes", "bite cell", "bite cells", "blister cells", "teardrop cells", "tear drop cells", "dacrocytes", "rouleaux", "smudge cells", "smudge cell", "platelet clumping", "clumped platelets", "leukoerythroblastic", "leukoerythroblastosis", "giant platelets", "toxic granulation", "hypersegmented neutrophils", "atypical lymphocytes", "Howell-Jolly", "Howell-Jolly bodies", "target cells", "basophilic stippling"], false),
    T("acidbase", "Acid-base", ["metabolic acidosis", "respiratory acidosis", "metabolic alkalosis", "respiratory alkalosis", "DKA", "high anion gap", "HAGMA", "NAGMA", "ABG", "VBG"], false, { rx: [/\bpH\s*[:=]?\s*(?:6\.[5-9]\d*|7\.[0-2]\d*|7\.3[0-4]\d*|7\.4[6-9]\d*|7\.[5-9]\d*)(?!\d)/gi, /\bHCO3-?\s*[:=]?\s*(?:\d|1[0-7])(?:\.\d)?(?![\d.])/gi] }),   // an abnormal pH / low bicarbonate written with its value opens the tab even without a diagnosis word
    T("lytes", "Electrolytes (K, PO4, Ca, Mg)", ["hypokalemia", "hypokalaemia", "hyperkalemia", "hyperkalaemia", "hypomagnesemia", "hypomagnesaemia", "hypermagnesemia", "hypophosphatemia", "hypophosphataemia", "hyperphosphatemia", "refeeding", "hypercalcemia", "hypercalcaemia", "hypocalcemia", "hypocalcaemia"], false, { rx: [/\bK\+?\s*[:=]?\s*(?:[12]\.\d|3\.[0-4])(?!\d)/gi, /\bMg\s*[:=]?\s*0\.[0-6]\d?(?!\d)/g, /\b(?:PO4|phosphate|phos)\s*[:=]?\s*0\.[0-7]\d?(?!\d)/gi] }),   // low K / Mg / PO4 written with its value
    T("edr", "Eating disorder (ED)", ["eating disorder", "eating disorders", "anorexia nervosa", "bulimia", "bulimia nervosa", "ARFID", "refeeding syndrome"], false),
    T("dementia", "Dementia workup", ["dementia", "Alzheimer", "cognitive impairment", "delirium", "acute confusion"], false),
    // adrenal crisis wording stays on the Oncology > Emergencies card (onc-adrenal, urgent); without crisis wording the adrenal tab opens (suppressIf)
    T("adrenal", "Adrenal insufficiency / stress-dose steroids", ["adrenal insufficiency", "Addison", "Addison's disease", "hypocortisolism", "chronic steroid", "chronic steroids", "chronic steroid use", "stress-dose steroid", "stress-dose steroids", "stress dose hydrocortisone"], false, { suppressIf: ["onc-adrenal"] }),
    T("liver", "Liver (cirrhosis)", ["cirrhosis", "cirrhotic", "decompensated liver", "spontaneous bacterial peritonitis", "hepatic encephalopathy", "esophageal varices", "oesophageal varices", "gastric varices", "variceal bleed", "variceal bleeding"], false, {
      rx: [/(?<![A-Za-z0-9])(?<!malignant\s+)ascites(?![A-Za-z0-9])/gi,
        /(?<![A-Za-z0-9])SBP(?![A-Za-z0-9])(?!\s*(?:[:=<>\u2264\u2265~\u2193\u2191(\d]|of\b|was\b|is\b|up\b|down\b|drop|low\b|high\b|goal\b|target\b|mmhg))/g] }),
    T("acs", "NSTEMI (ACS)", ["NSTEMI", "STEMI", "acute coronary syndrome", "unstable angina", "troponin elevation", "elevated troponin", "raised troponin"], true),
    T("chf", "Heart failure (CHF)", ["heart failure", "CHF", "HFrEF", "HFpEF", "decompensated heart failure", "acute pulmonary edema", "acute pulmonary oedema", "flash pulmonary edema"], false),
    T("seizure", "Seizure", ["seizure", "seizures", "epilepsy", "epileptic", "convulsion", "convulsions"], false),
    T("seizure", "Seizure \u203a Status epilepticus", ["status epilepticus"], true, { suffix: "-status" }),
    T("sbo", "Small bowel obstruction (SBO)", ["small bowel obstruction", "small-bowel obstruction", "SBO", "ileus", "volvulus"], false),
    T("ibd", "IBD flowsheet (Crohn/UC)", ["Crohn", "ulcerative colitis", "IBD flare"], false)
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

  /* ---- UNIFIED TRIGGER REGISTRY (Jun 2027 note-bridge layer) ----
     ONE place to add a module's keywords: TRIGGERS[<shell.js tab key>] = { label, kw[], urgent?, strict?, rx?, pill? }.
     It powers BOTH the "🧭 Open: <label>" pills here (a "tool-<key>" link is generated for every entry, unless pill:false because the module already has a hand-written link above)
     AND the "Which tool?" suggestions in suggest-rules.js (topicHits merges triggerHits(), same negation handling). Keywords follow the rules at the top of this file
     (whole words, <= 3 capitals = exact case, negation / r/o aware). Modules not listed here and not in UTILITY_TABS fail tests/test_note_bridge.js. */
  var UTILITY_TABS = ["today", "plist", "round", "notes", "ai", "forms", "labs", "crit", "exam", "calc", "quiz", "mypearls", "bedflow", "transition", "handouts", "dxplan", "incidental"];   // tabs that do not follow one clinical topic (no pill, no "Insert Plan" bar)
  var TRIGGERS = {
    deprx: { label: "Deprescribing", kw: ["deprescribing", "polypharmacy", "STOPP", "anticholinergic burden"] },
    meds: { label: "Meds review (Beers)", kw: ["Beers criteria", "potentially inappropriate medications"] },
    ddi: { label: "Drug interactions", kw: ["QT prolongation", "QTc prolongation", "serotonin syndrome", "drug interaction", "drug interactions", "drug-drug interaction"] },
    supp: { label: "Supplement interactions", kw: ["supplement", "supplements", "herbal", "natural health product", "St John's wort", "naturopath"] },
    g6pd: { label: "G6PD check", kw: ["G6PD", "G6PD deficiency", "rasburicase", "primaquine", "dapsone"] },
    risk: { label: "Risk screen", kw: ["pressure injury", "pressure ulcer", "fall risk", "high fall risk", "dysphagia", "malnutrition", "aspiration risk"] },
    wound: { label: "Wound care", kw: ["wound", "wounds", "diabetic foot ulcer", "dehiscence", "NPWT", "skin tear", "decubitus"] },
    opioid: { label: "Opioid safety", kw: ["opioid toxicity", "opioid-induced", "naloxone", "respiratory depression", "oversedation"] },
    pain: { label: "Pain management", kw: ["chronic pain", "neuropathic pain", "pain management", "uncontrolled pain", "opioid conversion", "breakthrough pain"] },
    abx: { label: "Antibiotic stewardship", kw: ["bacteremia", "bacteraemia", "IV to PO", "antibiotic duration"] },
    abxmap: { label: "Antibiotic chooser", kw: ["which antibiotic", "empiric antibiotics", "cellulitis", "pyelonephritis", "cholangitis", "diverticulitis", "septic arthritis", "osteomyelitis", "urosepsis"] },
    hahabx: { label: "HaH IV antibiotics", kw: ["OPAT", "elastomeric", "home IV antibiotics", "IV antibiotics at home"] },
    fever: { label: "New fever in hospital", kw: ["new fever", "febrile", "nosocomial fever", "hospital-acquired fever"] },
    fuo: { label: "Fever of unknown origin", kw: ["fever of unknown origin", "FUO", "unexplained fever", "prolonged fever"] },
    rbc: { label: "Red cell transfusion", kw: ["transfusion", "transfuse", "PRBC", "packed red cells", "symptomatic anemia", "anemia", "anaemia"] },
    covid: { label: "COVID-19", kw: ["COVID", "COVID-19", "SARS-CoV-2", "Paxlovid"] },
    inf: { label: "Infections by site", kw: ["sepsis", "septic shock", "necrotizing fasciitis", "abscess", "source control"] },
    cw: { label: "Choosing Wisely", kw: ["choosing wisely", "low-value test", "low-value imaging"] },
    det: { label: "Early deterioration", kw: ["clinical deterioration", "deteriorating", "early warning score", "NEWS2", "MEWS", "rapid response", "failure to rescue", "nurse is worried"] },
    dx: { label: "Diagnosis check", kw: ["diagnostic error", "anchoring bias", "diagnostic uncertainty", "diagnosis check"] },
    ed: { label: "ED screen", kw: ["ED screen", "emergency department screen"] },
    hah: { label: "Hospital at Home", kw: ["hospital at home", "HaH", "virtual ward"] },
    ild: { label: "ILD", kw: ["interstitial lung disease", "ILD", "pulmonary fibrosis", "IPF", "UIP", "hypersensitivity pneumonitis", "pneumonitis"] },
    tox: { label: "Oncology toxicity", kw: ["chemotherapy toxicity", "chemo toxicity", "immunotherapy toxicity", "oncology toxicity", "CTCAE"] },
    watch: { label: "Watch-ahead \u203a Pre-Code Rapid Response", urgent: true, kw: ["early warning", "clinical deterioration", "deteriorating", "NEWS score",
      // high-risk pre-code phrases (negation / rule-out aware like every trigger): they open the Pre-Code Rapid Response bedside guide
      "myasthenic crisis", "Guillain-Barre", "Guillain-Barr\u00e9", "serotonin syndrome", "neuroleptic malignant", "neuroleptic malignant syndrome", "thyroid storm", "thyrotoxic storm", "myxedema", "myxoedema", "myxedema coma",
      "angioedema", "angio-oedema", "autonomic dysreflexia", "leukostasis", "hyperviscosity", "compartment syndrome", "Ogilvie", "Ogilvie's", "Ogilvie syndrome", "toxic megacolon", "necrotizing fasciitis", "necrotising fasciitis",
      "cholangitis", "tamponade", "cardiac tamponade", "pericardial tamponade"] },
    bsab: { label: "CRS / ICANS (bispecific)", urgent: true, kw: ["CRS", "ICANS", "cytokine release syndrome", "teclistamab", "elranatamab", "talquetamab", "epcoritamab", "glofitamab", "bispecific antibody", "CAR-T"] },
    hip: { label: "Hip fracture", kw: ["hip fracture", "femoral neck fracture", "intertrochanteric fracture", "fractured hip", "NOF fracture"] },
    consult: { label: "Consult summary", kw: ["consult summary", "consultation summary"] },
    mobility: { label: "Mobility & discharge", kw: ["mobility", "PT/OT", "physiotherapy", "gait aid", "non-weight bearing", "weight bearing"] },
    discharge: { label: "Discharge note", kw: ["discharge summary", "discharge planning", "ready for discharge", "medically ready for discharge"] },
    dcclinic: { label: "Discharge Clinic", kw: ["discharge clinic", "SIDC", "rapid access follow-up"] },
    pd: { label: "Parkinson disease", kw: ["Parkinson", "Parkinson's disease", "Parkinson disease", "levodopa", "carbidopa", "Sinemet"] },
    as: { label: "Aortic stenosis", kw: ["aortic stenosis", "severe AS", "TAVI", "TAVR", "low-flow low-gradient"] },
    echo: { label: "Echo compare", kw: ["echo", "echocardiogram", "TTE", "TEE", "LVEF", "ejection fraction"] },
    pleural: { label: "Pleural effusion", kw: ["pleural effusion", "empyema", "chest tube", "thoracentesis", "pleurodesis", "hemothorax", "parapneumonic effusion"] },
    ecg: { label: "ECG interpreter", kw: ["QTc", "long QT", "Brugada", "Wellens", "Sgarbossa", "torsades", "WPW"] },
    acls: { label: "ACLS", urgent: true, kw: ["cardiac arrest", "code blue", "ACLS", "PEA", "asystole", "ROSC", "pulseless"] },
    ktx: { label: "Kidney transplant", kw: ["kidney transplant", "renal transplant", "tacrolimus", "transplant rejection"] },
    dm: { label: "Diabetes (inpatient)", kw: ["diabetes", "diabetes mellitus", "type 2 diabetes", "type 1 diabetes", "T2DM", "T1DM", "hyperglycemia", "hypoglycemia", "insulin"] },
    neuro: { label: "Neuro (non-stroke)", kw: ["Guillain-Barre", "GBS", "myasthenia gravis", "cauda equina", "subdural hematoma", "myelopathy", "vertigo"] },
    sero: { label: "Autoimmune serology", kw: ["ANA", "ANCA", "lupus", "SLE", "vasculitis", "rheumatoid arthritis", "anti-dsDNA", "antiphospholipid"] },
    ae: { label: "Autoimmune encephalitis", kw: ["autoimmune encephalitis", "NMDA receptor encephalitis", "anti-NMDA", "limbic encephalitis", "LGI1", "CASPR2"] },
    adrenal: { label: "Adrenal insufficiency", pill: false, kw: ["adrenal insufficiency", "adrenal crisis", "stress dose steroids", "stress-dose steroids", "Addison's disease", "cosyntropin"] }   // pill:false = link already hand-written above; the entry only feeds "Which tool?"
  };
  function triggerLink(key, t) { return { id: "tool-" + key, label: t.label, tool: key, tab: "", q: "", kw: t.kw, urgent: !!t.urgent, strict: !!t.strict, rx: t.rx || [] }; }
  // addTrigger("newkey", { label, kw:[...] }): registers a module in the one registry (pill + "Which tool?"); safe to call twice (replaces)
  function addTrigger(key, t) {
    TRIGGERS[key] = t; var id = "tool-" + key;
    if (t.pill === false) return;   // hand-written link stays; the entry only feeds "Which tool?"
    for (var i = MODULE_DEEP_LINKS.length - 1; i >= 0; i--) if (MODULE_DEEP_LINKS[i].id === id) MODULE_DEEP_LINKS.splice(i, 1);
    MODULE_DEEP_LINKS.push(triggerLink(key, t));
  }
  Object.keys(TRIGGERS).forEach(function (k) { addTrigger(k, TRIGGERS[k]); });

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

  /* ---- PE trigger: study / order titles never count; only a PE mention or positive finding that is not negated ---- */
  var PE_WORD = "(?:PE|[Pp]ulmonary\\s+[Ee]mbol(?:us|ism|i)|PULMONARY\\s+EMBOL(?:US|ISM|I))(?![A-Za-z0-9])";
  var PE_ASK = "(?:r\\/o|rule[- ]?out|to\\s+exclude|query|evaluat(?:e|ion)\\s+for|assess(?:ment)?\\s+for|\\?)";
  var PE_TITLE = [   // blanked out before looking for PE: "CT Chest for PE", "CT PE protocol", "PE study", "R/O PE"
    "\\b(?:CTA?|CTPA|V\\/Q|VQ)\\b[^.:;\\n(]{0,40}?\\b(?:for|" + PE_ASK + ")\\s*(?:an?\\s+)?(?:acute\\s+)?" + PE_WORD,
    "\\bCTA?\\s+(?:(?:chest|thorax)\\s+)?" + PE_WORD + "(?:\\s+(?:protocol|study))?",
    "\\b" + PE_WORD + "\\s+(?:protocol|study)\\b",
    "(?:\\b|(?=\\?))" + PE_ASK + "\\s*(?:an?\\s+)?(?:acute\\s+)?" + PE_WORD
  ].map(function (s) { return new RegExp(s, "gi"); });
  var PE_FOUND = [
    /(?<![A-Za-z0-9])PE(?![A-Za-z0-9])/g,   // exact case: "pe" is physical exam
    /\bpulmonary\s+embol(?:us|ism|i)\b/gi,
    /\bsaddle\s+embol(?:us|i)\b/gi,
    /\bfilling\s+defects?\b(?=[^.\n]{0,60}\bpulmonary\s+arter)/gi,
    /\b(?:CTPA|for\s+PE|PE\s+protocol)\b[^\n]{0,80}?\b(?:filling\s+defects?|positive)\b/gi
  ];
  var PE_WINDOW = /\b(?:no|negative for|ruled out|absence of|without|not seen|no evidence of)\b/i;
  function peNegated(text, start, end) {
    var pre = text.slice(Math.max(0, start - 80), start).split(/[.;:\n!?]|\b(?:but|however|although|except|though)\b/i).pop();
    var last5 = pre.split(/\s+/).filter(Boolean).slice(-5).join(" ");
    return PE_WINDOW.test(last5) || negated(text, start, end);
  }
  // peMentioned(text) -> the matched words, or "" when PE appears only in a study title / order, or negated
  function peMentioned(text) {
    text = String(text == null ? "" : text);
    var clean = text;   // same length as text, so positions line up
    PE_TITLE.forEach(function (re) { clean = clean.replace(re, function (m) { return m.replace(/[^\n]/g, "_"); }); });
    for (var i = 0; i < PE_FOUND.length; i++) {
      var re = PE_FOUND[i], src = i === PE_FOUND.length - 1 ? text : clean, m; re.lastIndex = 0;   // the last pattern reads the title itself
      while ((m = re.exec(src))) {
        var e = m.index + m[0].length, at = i === PE_FOUND.length - 1 ? e - /(?:filling\s+defects?|positive)$/i.exec(m[0])[0].length : m.index;
        if (!peNegated(src, at, e)) { re.lastIndex = 0; return m[0]; }
      }
    }
    return "";
  }

  function hit(text, link) {
    if (link.match) { var found = link.match(text); if (found) return found; }
    for (var i = 0; i < link.kw.length; i++) {
      if (link.match && /^(?:PE|pulmonary embol\w+)$/i.test(link.kw[i])) continue;   // PE words are decided by link.match only
      var re = rxFor(link.kw[i]), m;
      re.lastIndex = 0;
      while ((m = re.exec(text))) {
        var s = m.index + m[1].length, e = s + m[2].length;
        if (!negated(text, s, e, link.strict)) return link.kw[i];
        if (m[0].length === 0) re.lastIndex++;
      }
    }
    var xs = link.rx || [];   // extra regexes (own boundaries, whole match = the word); same negation filter
    for (var j = 0; j < xs.length; j++) {
      var rx = xs[j], r; rx.lastIndex = 0;
      while ((r = rx.exec(text))) {
        if (!negated(text, r.index, r.index + r[0].length, link.strict)) { rx.lastIndex = 0; return r[0]; }
        if (r[0].length === 0) rx.lastIndex++;
      }
    }
    return "";
  }

  // scan(text [, links]) -> [{ link, kw }] in registry order, urgent first
  function scan(text, links) {
    text = String(text == null ? "" : text); if (!text.trim()) return [];
    var out = [];
    (links || MODULE_DEEP_LINKS).forEach(function (l) { var k = hit(text, l); if (k) out.push({ link: l, kw: k }); });
    var have = {}; out.forEach(function (o) { have[o.link.id] = 1; });
    out = out.filter(function (o) { return !(o.link.suppressIf || []).some(function (id) { return have[id]; }); });   // e.g. adrenal tab steps aside when the crisis card matched
    return out.sort(function (a, b) { return (b.link.urgent ? 1 : 0) - (a.link.urgent ? 1 : 0); });
  }
  // triggerHits(text) -> { <tab key>: matched keyword } for every TRIGGERS entry with a non-negated hit (used by suggest-rules.js "Which tool?")
  function triggerHits(text) {
    text = String(text == null ? "" : text); var out = {}; if (!text.trim()) return out;
    Object.keys(TRIGGERS).forEach(function (k) { var h = hit(text, { kw: TRIGGERS[k].kw, rx: TRIGGERS[k].rx, strict: TRIGGERS[k].strict }); if (h) out[k] = h; });
    return out;
  }
  MODULE_DEEP_LINKS.forEach(function (l) { if (l.id === "gl-pe") l.match = peMentioned; });
  var byId = function (id) { return MODULE_DEEP_LINKS.filter(function (l) { return l.id === id; })[0] || null; };

  var api = { MODULE_DEEP_LINKS: MODULE_DEEP_LINKS, TRIGGERS: TRIGGERS, UTILITY_TABS: UTILITY_TABS, addTrigger: addTrigger, triggerHits: triggerHits, scan: scan, byId: byId, negated: negated, peMentioned: peMentioned };
  root.MODULE_DEEP_LINKS = MODULE_DEEP_LINKS; root.HTModuleLinks = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
