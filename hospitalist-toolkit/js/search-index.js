/* Central search index for the whole toolkit (shell typeahead + deep links).
   Classic script (no DOM): sets window.HTSearchIndex and, under Node (tests), module.exports.
   HTSearchIndex.build(ctx)  -> entries. ctx = { tools, groups, pinned, templates, onc:{CANCERS,EMERG}, guidelines:{items}, forms }
                               (any part may be missing: that source is just skipped)
   HTSearchIndex.search(entries, "febrile neut", 12, boostFn?) -> [{ entry, snippet, score }]
   An entry is { id, title, kw:[phrases], pill, tool, tab, dk, anchor, action, arg, desc }:
     tool    shell tab key (TOOLS key in shell.js) that is opened
     tab     tab / sub-tab inside that tool (Oncology: emerg, lung, ...; Rounding notebook: its tab key)
     dk      data-k of a <details> to open (Oncology cards)
     anchor  heading text to scroll to and highlight (matched against summary / h1-h4 / card titles, diacritics ignored)
     action  extra step run inside the tool: template | rtab | rview | rform | form | guideline | tm | fn | handover
     arg     argument for the action (template id, notebook tab key, form id, guideline id ...)
   Keywords and wording are navigation aids only, not clinical content. */
(function (root) {
  "use strict";

  var norm = function (x) {
    return String(x == null ? "" : x).normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  };

  // Short module names for the pill badge (shell tool key -> label)
  var MODULE = { onc: "Oncology", copd: "COPD", round: "Round", forms: "Forms", calc: "Calculator", plist: "Patient list" };

  // Oncology emergency cards (EMERG keys from tools/onc/content.js) -> extra search words
  var EMERG_KW = {
    fn: ["febrile neutropenia", "FN", "MASCC", "neutropenic fever", "neutropenia sepsis", "pip-tazo", "fever chemo"],
    mscc: ["MSCC", "spinal cord compression", "cord compression", "metastatic epidural", "dexamethasone cord", "back pain cancer"],
    hcal: ["hypercalcemia", "hypercalcaemia of malignancy", "high calcium", "zoledronate", "pamidronate", "calcitonin"],
    tls: ["TLS", "tumour lysis", "tumor lysis", "Cairo-Bishop", "rasburicase", "uric acid", "hyperkalemia chemo"],
    leukostasis: ["leukostasis", "hyperleukocytosis", "high WBC", "hydroxyurea", "leukapheresis"],
    apl: ["APL", "acute promyelocytic", "ATRA", "DIC", "tretinoin"],
    diffs: ["differentiation syndrome", "retinoic acid syndrome", "ATRA syndrome"],
    hlh: ["HLH", "hemophagocytic", "ferritin", "HScore"],
    svc: ["SVC", "superior vena cava", "SVC syndrome", "facial swelling", "stent"],
    brain: ["brain mets", "intracranial pressure", "raised ICP", "dexamethasone brain", "brain metastases"],
    peri: ["pericardial effusion", "tamponade", "malignant pericardial"],
    airway: ["massive hemoptysis", "airway obstruction", "stridor"],
    na: ["SIADH", "hyponatremia cancer"],
    irae: ["irAE", "immune related adverse events", "immunotherapy", "checkpoint inhibitor", "pembrolizumab", "nivolumab", "ipilimumab", "colitis", "pneumonitis", "hepatitis", "immune side effects"],
    crs: ["CRS", "ICANS", "cytokine release", "bispecific", "CAR-T", "tocilizumab"],
    vte: ["cancer VTE", "cancer associated thrombosis", "DOAC cancer", "LMWH"],
    adrenal: ["adrenal crisis", "adrenal insufficiency", "hydrocortisone"],
    mbo: ["malignant bowel obstruction", "MBO", "octreotide"]
  };

  // COPD tool sections (summary text of each card in tools/copd/index.html)
  var COPD = [
    ["GOLD staging", "Spirometry and GOLD", ["GOLD grade", "GOLD 2026", "ABE group", "FEV1", "FEV1/FVC", "PFT", "post-bronchodilator", "airflow obstruction"]],
    ["Spirometry", "Spirometry and GOLD", ["PFT", "pulmonary function test", "FEV1", "FVC", "ratio", "parse PFT"]],
    ["Inhalers and COPD medications", "Medications (Canadian", ["inhaler", "LABA", "LAMA", "ICS", "triple therapy", "Trelegy", "Breztri", "Special Authority", "eosinophils", "bronchodilator"]],
    ["COPD action plan", "COPD Action Plan", ["action plan", "green yellow red zones", "patient handout", "prednisone rescue pack", "print action plan"]],
    ["COPD exacerbation and inpatient bundle", "Exacerbation and inpatient bundle", ["AECOPD", "exacerbation", "Anthonisen", "prednisone", "antibiotics", "steroid 5 days", "inpatient bundle"]],
    ["VBG and acid-base (COPD)", "Venous gas and acid-base", ["VBG", "venous blood gas", "pCO2", "hypercapnia", "BiPAP", "NIV", "respiratory acidosis"]],
    ["BC Home Oxygen", "BC home oxygen", ["home oxygen", "home O2", "Island Health", "MedPro", "oxygen funding", "SpO2 criteria"]],
    ["BODE index and prognosis", "Prognosis: FEV1 and BODE", ["BODE", "6 minute walk", "mMRC", "BMI", "prognosis", "mortality"]],
    ["Lung-function graph (FEV1 decline)", "Lung-function graph", ["FEV1 graph", "smoking cessation", "lung age", "decline", "bedside view"]],
    ["Sync COPD to Rounding notebook", "Sync to the Rounding notebook", ["sync", "problem list", "discharge checklist", "handoff"]]
  ];

  // Calculators tab (h3 titles in tools/calc/calculators.js)
  var CALC = [
    ["CHA₂DS₂-VASc", "CHA2DS2-VASc", ["CHADS-VASc", "stroke risk AF", "atrial fibrillation anticoagulation", "CHADS2"]],
    ["HAS-BLED", "HAS-BLED", ["bleeding risk", "anticoagulation bleed", "HASBLED"]],
    ["HEART score", "HEART score", ["chest pain risk", "troponin", "MACE", "ED chest pain"]],
    ["GRACE (ACS)", "GRACE", ["ACS risk", "NSTEMI mortality", "GRACE score"]],
    ["Clinical Frailty Scale", "Clinical Frailty Scale", ["CFS", "frailty", "Rockwood"]],
    ["Delirium score", "Delirium", ["4AT", "CAM", "delirium screen", "confusion"]],
    ["Ulcerative colitis: Truelove-Witts / Oxford / Ho", "Ulcerative colitis", ["UC", "acute severe ulcerative colitis", "ASUC", "Truelove Witts", "Oxford index", "Ho index", "colitis score", "IBD"]]
  ];

  // Rounding notebook tabs (S.tab keys; PT_TAB_ORDER in tools/round/index.html)
  var ROUND_TABS = [
    ["admission", "Admission", ["admission note", "paste admission", "summarize admission", "contact info", "HPI", "one liner"]],
    ["basics", "Basics", ["baseline", "social", "SDOH", "code status", "SDM", "family communication", "goals of care", "discharge readiness"]],
    ["physio", "Physio / Mobility", ["PT", "OT", "mobility", "gait aid", "weight bearing", "walker", "falls", "physiotherapy"]],
    ["slp", "SLP", ["speech language pathology", "speech therapy", "swallowing", "dysphagia", "aspiration", "diet texture", "VFSS"]],
    ["labs", "Labs", ["lab results", "paste labs", "trends", "abnormal labs"]],
    ["imaging", "Imaging", ["CT", "xray", "ultrasound", "radiology", "MRI", "chest x-ray"]],
    ["consults", "Consults", ["consult recs", "specialist recommendations", "consult notes"]],
    ["notes", "Daily Notes", ["progress note", "today's note", "SOAP", "daily note", "template bar", "24h changes", "sign-out", "sign out"]],
    ["problems", "Problems", ["problem list", "plan by problem", "scores", "CURB-65", "Wells", "MELD", "CHA2DS2-VASc", "HAS-BLED", "course by problem"]],
    ["pmhx", "PMHx", ["past medical history", "PMH", "medical history", "comorbidities", "past history"]],
    ["watch", "Watch for", ["watch for", "nudges", "fall risk", "overnight watch", "if then"]],
    ["tasks", "To-do", ["to do", "tasks", "checklist", "follow up tasks"]],
    ["pending", "Tests to review", ["pending tests", "awaiting results", "results to follow", "tests pending", "have ordered", "will get"]],
    ["meds", "Meds", ["medications", "home meds", "medication list", "med rec"]],
    ["abx", "Antibiotics", ["antibiotic countdown", "stop date", "abx", "antimicrobial", "duration"]],
    ["discharge", "Discharge", ["discharge summary", "barriers to discharge", "follow-up needed", "EDD", "medication changes", "HaH"]]
  ];

  // Notebook screens that are not patient tabs (action `rview` / `tm` / `fn` / `handover`)
  var ROUND_VIEWS = [
    ["Overnight Handover", "rview", "ovn", ["overnight handover", "sign-out unstable patients", "on-call hospitalist", "night handover", "cross cover"]],
    ["Patient list (notebook)", "rview", "list", ["all patients", "patient list", "census", "to-dos all patients"]],
    ["Nurses (assignments)", "rview", "nurses", ["nurse assignments", "RN", "nursing screenshot"]],
    ["Handover summary", "handover", "", ["handover", "handoff", "sign out summary", "one patient handover"]],
    ["Teaching / M&M", "tm", "", ["teaching", "M&M", "morbidity and mortality", "teaching rounds", "diagnostic pearl", "QI opportunity", "teaching archive", "de-identified case"]],
    ["Resident Eval (One45 evaluation summary)", "fn", "", ["resident evaluation", "learner evaluation", "One45", "field notes", "preceptor notes", "student eval", "teaching mode", "evaluation summary"]]
  ];

  // Referral / clinical forms that open as a popup in the Rounding notebook (frmOpen ids)
  var ROUND_FORMS = [
    ["bccancer", "BC Cancer referral", "New cancer diagnosis referral form", ["BC Cancer", "oncology referral", "cancer referral", "new cancer", "biopsy proven"]],
    ["seizure", "First seizure / rapid neurology referral", "Island Health first seizure clinic", ["seizure referral", "first seizure", "neurology referral", "RJH neurology", "rapid neurology"]],
    ["hfc", "Heart Function Clinic referral", "Island Health HFC", ["HFC", "heart failure clinic", "new CHF", "heart function clinic", "cardiology referral"]],
    ["mha", "Mental health: Mental Health Act Form 4.1", "Medical certificate, involuntary admission", ["mental health", "Form 4.1", "involuntary admission", "certification", "MHA", "psychiatry", "certify", "gravely disabled"]],
    ["umac", "UMAC referral", "Urgent Medical Assessment Clinic (South Island)", ["UMAC", "urgent medical assessment clinic", "rapid access clinic", "outpatient medicine referral"]],
    ["gi", "GI referral", "Gastroenterology / rapid endoscopy referral", ["GI referral", "gastroenterology", "endoscopy", "colonoscopy", "GI bleed referral", "rapid endoscopy", "central access"]]
  ];

  // Clinical Quiz drawer (js/quiz-generator.js, opened by quizOpen in the Rounding notebook; generic questions, no patient data). arg = quizOpen kind
  var QUIZ = [
    ["Clinical Quiz (drawer)", "due", "Pearls, bias vignettes and daily drafts, spaced repetition", ["quiz", "clinical quiz", "pearl", "pearls", "clinical pearls", "daily pearls", "daily discovery", "flashcards", "spaced repetition", "self-study", "vignette", "questions", "CanMEDS", "CanMEDS-FM", "medical expert", "scholar", "teaching"]],
    ["Which bias is this? (quiz)", "bias", "Time-Out cognitive bias questions", ["bias", "which bias is this", "cognitive bias", "diagnostic time-out", "time out", "time-out", "anchoring", "premature closure", "diagnostic error", "quiz bias", "CanMEDS", "CanMEDS-FM", "scholar"]],
    ["Quick Bedside Question (quiz)", "bedside", "One due teaching question, Bedside Precepting mode", ["bedside precepting", "precepting", "teaching question", "quick question", "learner", "resident", "quiz", "CanMEDS", "CanMEDS-FM", "medical expert", "scholar"]]
  ];

  function mkId(parts) { return parts.filter(function (x) { return x !== "" && x != null; }).join(":"); }

  function build(ctx) {
    ctx = ctx || {};
    var out = [], seen = {};
    function add(e) {
      e.kw = (e.kw || []).filter(Boolean);
      e.id = e.id || mkId([e.tool, e.tab, e.dk, e.action, e.arg, e.title]);
      if (seen[e.id]) return; seen[e.id] = 1; out.push(e);
    }
    var groupOf = {};
    (ctx.pinned || []).forEach(function (k) { groupOf[k] = "Pinned"; });
    (ctx.groups || []).forEach(function (g) { (g.keys || []).forEach(function (k) { groupOf[k] = g.name; }); });

    // 1. Every toolkit tab
    (ctx.tools || []).forEach(function (t) {
      add({ id: "tool:" + t.key, title: t.label, kw: String(t.tags || "").split(/\s+/).length > 1 ? [t.tags] : [], pill: "Tab · " + (groupOf[t.key] || "Tools"), tool: t.key, tab: "", action: "", arg: "" });
    });

    // 2. Rounding notebook: tabs, screens, forms
    ROUND_TABS.forEach(function (r) { add({ title: "Round › " + r[1], kw: r[2], pill: "Round · Tab", tool: "round", tab: r[0], action: "rtab", arg: r[0] }); });
    ROUND_VIEWS.forEach(function (r) { add({ title: r[0], kw: r[3], pill: "Round · " + (r[1] === "rview" ? "View" : r[1] === "tm" ? "Teaching" : r[1] === "fn" ? "Evaluation" : "Summary"), tool: "round", action: r[1], arg: r[2] }); });
    ROUND_FORMS.forEach(function (f) { add({ title: f[1], desc: f[2], kw: f[3], pill: "Round · Form", tool: "round", action: "rform", arg: f[0] }); });

    // 3. Diagnosis note templates (js/diagnosis-templates.js) -> Daily notes, template bar
    (ctx.templates || []).forEach(function (t) {
      if (!t || !t.id) return;
      add({ id: "template:" + t.id, title: t.title + " template", desc: t.category || "", kw: [].concat(t.keywords || [], t.category || []), pill: "Round · Template", tool: "round", tab: "notes", action: "template", arg: t.id });
    });

    // 4. Oncology: tabs, 12 cancers (+ their cards), emergencies, drug list, handout, note
    var onc = ctx.onc;
    add({ title: "Oncology › Chart (this patient)", kw: ["cancer found", "key labs", "anticancer drugs", "tumour markers", "PSA", "CEA"], pill: "Oncology · Chart", tool: "onc", tab: "chart" });
    add({ title: "Oncology › Emergencies", kw: ["oncologic emergencies", "oncology emergency"], pill: "Oncology · Emergencies", tool: "onc", tab: "emerg" });
    add({ title: "Oncology › Cancer drug list", kw: ["chemo", "immunotherapy drugs", "targeted therapy", "side effects", "drug class"], pill: "Oncology · Drugs", tool: "onc", tab: "drugs" });
    add({ title: "Oncology › Patient handout", kw: ["handout", "patient information", "fever neutropenia handout"], pill: "Oncology · Handout", tool: "onc", tab: "handout" });
    add({ title: "Oncology › Note draft", kw: ["oncology note", "consult note"], pill: "Oncology · Note", tool: "onc", tab: "note" });
    if (onc) {
      (onc.EMERG || []).forEach(function (x) {
        add({ title: x.t, kw: EMERG_KW[x.key] || [], pill: "Oncology · Emergencies", tool: "onc", tab: "emerg", dk: "em-" + x.key, anchor: x.t });
      });
      add({ title: "MASCC risk index", kw: ["MASCC", "febrile neutropenia risk", "low risk neutropenia", "outpatient neutropenic fever"], pill: "Oncology · Emergencies", tool: "onc", tab: "emerg", dk: "em-fn", anchor: "MASCC risk index" });
      add({ title: "Cairo-Bishop laboratory TLS", kw: ["TLS criteria", "tumour lysis labs", "uric acid", "phosphate", "potassium"], pill: "Oncology · Emergencies", tool: "onc", tab: "emerg", dk: "em-tls", anchor: "Cairo-Bishop" });
      (onc.CANCERS || []).forEach(function (c) {
        add({ title: (c.full || c.name) + " (Oncology)", kw: [c.name, c.key, c.full], pill: "Oncology · " + (c.name || c.key), tool: "onc", tab: c.key });
        (c.sections || []).forEach(function (s, i) {
          if (!s || !s.t) return;
          add({ title: c.name + " › " + s.t, kw: [c.name, c.full], pill: "Oncology · " + c.name, tool: "onc", tab: c.key, dk: c.key + "-" + i, anchor: s.t });
        });
      });
    }

    // 5. COPD tool sections
    COPD.forEach(function (c) { add({ title: c[0], kw: c[2], pill: "COPD · Section", tool: "copd", anchor: c[1] }); });

    // 6. Clinical guidelines & flowcharts (shared/guidelines-data.js; opens the drawer in the Rounding notebook)
    var gl = ctx.guidelines && ctx.guidelines.items;
    (gl || []).forEach(function (g) {
      add({ id: "guideline:" + g.id, title: g.title, desc: g.source || "", kw: [].concat(g.keywords || [], "guideline", "flowchart", "algorithm"), pill: "Guideline", tool: "round", action: "guideline", arg: g.id });
      Object.keys(g.bullets || {}).forEach(function (sec) {
        add({ id: "guideline:" + g.id + ":" + sec, title: g.title + " › " + sec, kw: [].concat(g.keywords || [], sec), pill: "Guideline · " + sec, tool: "round", action: "guideline", arg: g.id });
      });
      if (g.mermaid) add({ id: "guideline:" + g.id + ":flow", title: g.title + " › Flowchart", kw: [].concat(g.keywords || [], "flowchart", "algorithm", "pathway"), pill: "Guideline · Flowchart", tool: "round", action: "guideline", arg: g.id });
    });

    // 6b. Clinical Quiz drawer (any Rounding-notebook screen; no patient needed)
    QUIZ.forEach(function (q) { add({ id: "quiz:" + q[1], title: q[0], desc: q[2], kw: q[3], pill: "Round · Quiz", tool: "round", action: "quiz", arg: q[1] }); });

    // 7. Calculators
    CALC.forEach(function (c) { add({ title: c[0], kw: c[2], pill: "Calculator", tool: "calc", anchor: c[1] }); });

    // 8. Forms tab (PDF forms; opens the form directly)
    (ctx.forms || []).forEach(function (f) {
      if (!f || !f.id) return;
      add({ id: "form:" + f.id, title: f.title, desc: f.description || "", kw: [f.category, f.description, f.id], pill: "Forms · " + (f.category || "Form"), tool: "forms", action: "form", arg: f.id });
    });
    return out;
  }

  // Word-prefix match on title + keywords + pill; every word typed must match. Best title matches first.
  function search(entries, query, limit, boost) {   // boost(entry) -> extra points (frecency / urgency from usage-learning.js)
    var words = norm(query).split(" ").filter(Boolean);
    if (!words.length) return [];
    var res = [];
    entries.forEach(function (e, idx) {
      var h = e.__h || (e.__h = {
        t: " " + norm(e.title) + " ",
        k: " " + norm((e.kw || []).join(" ") + " " + (e.desc || "")) + " ",
        p: " " + norm(e.pill) + " ",
        phr: (e.kw || []).concat(e.desc || []).filter(Boolean).map(function (p) { return { raw: p, n: " " + norm(p) + " " }; })
      });
      var score = 0, ok = true;
      for (var i = 0; i < words.length; i++) {
        var w = words[i], sw = " " + w, s = 0;
        if (h.t.indexOf(sw) >= 0) s = 10;
        else if (w.length > 2 && h.t.indexOf(w) >= 0) s = 5;
        else if (h.k.indexOf(sw) >= 0) s = 4;
        else if (h.p.indexOf(sw) >= 0) s = 1;
        if (!s) { ok = false; break; }
        score += s;
      }
      if (!ok) return;
      var q = words.join(" ");
      if (h.t.trim() === q) score += 30; else if (h.t.indexOf(" " + q) === 0 || h.t.trim().indexOf(q) === 0) score += 15;
      if (e.id.indexOf("tool:") === 0) score -= 1;
      if (boost) { try { score += boost(e) || 0; } catch (x) {} }   // a specific section beats its parent tab on ties
      var snippet = "";
      for (var j = 0; j < h.phr.length && !snippet; j++) {
        var ph = h.phr[j];
        if (words.some(function (w) { return ph.n.indexOf(" " + w) >= 0; }) && h.t.indexOf(ph.n) < 0) snippet = ph.raw;
      }
      if (!snippet && e.desc) snippet = e.desc;
      res.push({ entry: e, snippet: String(snippet || "").slice(0, 90), score: score, idx: idx });
    });
    res.sort(function (a, b) { return b.score - a.score || a.idx - b.idx; });
    return res.slice(0, limit || 12);
  }

  var cache = null;
  function get(ctx) { if (!cache || ctx) cache = build(ctx); return cache; }

  var api = { build: build, search: search, get: get, norm: norm, MODULE: MODULE };
  root.HTSearchIndex = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
