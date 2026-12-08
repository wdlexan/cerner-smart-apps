/* 24-Hour Clinical Decline Watchlist: the rule list (data + storage). Classic script (no DOM): window.DeclineRules + module.exports.
   Rules live in localStorage 'tk_decline_watch_rules_v1' and are edited in the app (Problems tab -> 24h Watch -> "⚙ Rules"); no code edits needed.
   Rule: { id, title, enabled, severity: 'high'|'watch', keywords: string[], thresholds: string[] ("SBP < 100"), watchFor, action,
     optional: category ("cihi_harm" = CIHI Harm Prevention badge), gate: string[] (context keywords, e.g. drug names), gatedThresholds: string[] (only fire when a gate keyword is in the note / meds),
     combos: string[] (co-occurrence, "a | b + c | d" = (a or b) AND (c or d); an alternative may be a threshold such as "Age >= 75") }.
   Thresholds: "Na < 125", or a 24h change: "Na shift >= 6" (either direction), "Cr rise >= 26.5", "Hb drop >= 20".
   Matching lives in js/decline-watch.js. Rules are unverified decision support: check local protocols. */
(function (root) {
  "use strict";
  var KEY = "tk_decline_watch_rules_v1";
  var DEFAULT_DECLINE_RULES = [
    { id: "hemodynamics", title: "Borderline Hemodynamics", enabled: true, severity: "high",
      keywords: ["borderline bp", "fluid responsive", "vasopressor", "levophed", "shock"], thresholds: ["SBP < 100", "MAP < 65", "Lactate > 2.0"],
      watchFor: "Silent shock progression, oliguria, rising lactate", action: "Repeat lactate/vitals q2-4h; clarify fluid bolus vs. pressor threshold" },
    { id: "resp-fatigue", title: "Respiratory Fatigue / CO2 Retention", enabled: true, severity: "high",
      keywords: ["hypercapnia", "hypercapnic", "bipap", "optiflow", "high flow", "work of breathing", "accessory muscle"], thresholds: ["RR > 22", "SpO2 < 90", "pCO2 > 50"],
      watchFor: "Rising PaCO2, somnolence, worsening tachypnea (RR > 24)", action: "Target SpO2 88-92% if COPD; repeat VBG in 2-4h; low threshold for RT/ICU" },
    { id: "hyponatremia", cihi_harm: "A09", title: "Severe Hyponatremia (Overcorrection Risk)", enabled: true, severity: "high",
      keywords: ["hyponatremia", "siadh", "osmotic demyelination", "desmopressin", "ddavp"], thresholds: ["Na < 125"],
      watchFor: "Auto-diuresis (>100 mL/h) causing Na rise > 8 mmol/L in 24h", action: "Monitor strict I&O; recheck Na q4h; have D5W/DDAVP rescue plan ready" },
    { id: "gi-bleed", cihi_harm: "A01", title: "Active / Recent GI Bleed", enabled: true, severity: "high",
      keywords: ["melena", "hematemesis", "hematochezia", "gi bleed", "ugib", "lgib", "varices"], thresholds: ["Hb < 80"],
      watchFor: "Re-bleeding, orthostasis, Hb drop, hemodynamic instability", action: "Confirm active Type & Screen; hold anticoagulants/antiplatelets; PPI + GI scope plan" },
    { id: "delirium-falls", cihi_harm: "A05", title: "Acute Delirium / Withdrawal / Fall Risk", enabled: true, severity: "watch",
      keywords: ["delirium", "ciwa", "alcohol withdrawal", "agitated", "sundowning", "fall risk"], thresholds: [],
      watchFor: "Escalating agitation, aspiration, oversedation, inpatient falls", action: "PRN CIWA/CAM protocol; minimize sedatives; apply fall bundle / hip protector" },
    { id: "cardiorenal", cihi_harm: "A09", title: "Cardiorenal / Diuretic Tightrope", enabled: true, severity: "watch",
      keywords: ["decompensated hf", "volume overload", "diuresis", "cardiorenal"], thresholds: ["Cr > 180"],
      watchFor: "Worsening Cr, hypotension, or inadequate net negative fluid balance", action: "Strict daily weights + I&O; check lytes/Cr AM; adjust diuretic if UOP < 500 mL" },
    { id: "sepsis", title: "Sepsis / Fragile Infection", enabled: true, severity: "watch",
      keywords: ["sepsis", "bacteremia", "febrile neutropenia", "urosepsis", "cholangitis", "qsofa"], thresholds: ["HR > 115"],
      watchFor: "Delayed hypotension, new confusion, rigors on antibiotics", action: "Confirm blood cultures drawn + first antibiotic given; monitor BP/temp q4h" },
    /* ---- Pre-code surveillance (category "precode"): compound rules for inpatient emergencies that look like "just SpO2 / just a low BP" until too late.
       severity high = RED, watch = AMBER; action = the ONE-LINE immediate bedside action; guide "<tab>:<card>" = bedside checklist in the Watch-ahead tab (tools/watch, "Pre-Code Rapid Response") ---- */
    { id: "pc-neuromuscular", title: "Silent Neuromuscular Respiratory Failure", enabled: true, severity: "high", category: "precode", guide: "1:neuromuscular",
      keywords: [], thresholds: [],
      combos: ["myasthenia | myasthenia gravis | myasthenic crisis | Guillain-Barre | Guillain-Barré | GBS + weak cough | orthopnea | dysphagia | staccato speech | NIF > -30 | FVC < 20"],
      watchFor: "Hypercapnic failure with a normal SpO2 until late: weak cough, orthopnea, trouble swallowing, breathless mid-sentence, falling FVC / NIF",
      action: "Order bedside NIF/FVC immediately; do not rely on SpO2." },
    { id: "pc-co2-narcosis", title: "CO2 Narcosis Risk", enabled: true, severity: "high", category: "precode", guide: "1:co2",
      keywords: [], thresholds: [],
      combos: ["COPD | OSA | obstructive sleep apnea | emphysema + opioid | opioids | morphine | hydromorphone | oxycodone | fentanyl | benzodiazepine | benzodiazepines | lorazepam | diazepam | clonazepam | SpO2 > 94 & on oxygen | SpO2 > 94 & on O2 + somnolence | somnolent | lethargy | lethargic | pCO2 > 50"],
      watchFor: "Rising PaCO2 with drowsiness in a retainer on sedatives or too much oxygen",
      action: "Titrate O2 to 88-92%, check VBG/ABG, hold sedatives." },
    { id: "pc-ss-nms", title: "Serotonin Syndrome / NMS Alert", enabled: true, severity: "high", category: "precode", guide: "3:serotonin",
      keywords: [], thresholds: [],
      combos: ["SSRI | SNRI | sertraline | citalopram | escitalopram | fluoxetine | paroxetine | venlafaxine | duloxetine + linezolid | fentanyl | tramadol | ondansetron | methylene blue + fever | febrile | rigidity | clonus | CK > 1000",
        "antipsychotic | antipsychotics | haloperidol | olanzapine | quetiapine | risperidone | aripiprazole | chlorpromazine | metoclopramide + fever | febrile | rigidity | clonus | CK > 1000"],
      watchFor: "Fever, rigidity, clonus or rising CK after a serotonergic overlap or a dopamine blocker",
      action: "Check ankle clonus/rigidity, stop offending agents, check CK/VBG." },
    { id: "pc-mala-renal", title: "MALA & Renal Drug Accumulation", enabled: true, severity: "high", category: "precode", guide: "4:mala",
      keywords: [], thresholds: [],
      combos: ["metformin | digoxin | lithium | morphine + AKI | acute kidney injury | Cr rise >= 26.5 | Cr ratio >= 1.5 | eGFR < 30"],
      watchFor: "Metformin lactic acidosis, digoxin / lithium toxicity or morphine-6-glucuronide narcosis as the kidney fails",
      action: "Hold drug immediately; check VBG/lactate if on metformin." },
    { id: "pc-leukostasis", title: "Leukostasis Transfusion Trap", enabled: true, severity: "high", category: "precode", guide: "1:leukostasis",
      keywords: ["blasts", "circulating blasts", "leukostasis", "hyperleukocytosis"], thresholds: ["WBC > 100"],
      watchFor: "Hypoxia, confusion or stroke-like signs with a very high WBC / circulating blasts",
      action: "Urgent hematology consult; avoid PRBC transfusion until cytoreduction to prevent hyperviscosity arrest." },
    { id: "pc-rv-spiral", title: "RV Death Spiral Guardrail", enabled: true, severity: "high", category: "precode", guide: "2:rv",
      keywords: [], thresholds: [],
      combos: ["pulmonary hypertension | pulmonary HTN | cor pulmonale | massive PE + hypotension | hypotensive | SBP < 90 | MAP < 65"],
      watchFor: "A failing RV that dilates with each fluid bolus, drops LV filling and spirals into arrest",
      action: "Avoid aggressive IV fluid boluses; prioritize early vasopressor support and oxygenation." },
    { id: "pc-refeeding", title: "Refeeding & Wernicke Guardrail", enabled: true, severity: "watch", category: "precode", guide: "4:refeeding",
      keywords: [], thresholds: [],
      combos: ["malnutrition | anorexia | anorexia nervosa | alcohol withdrawal | NPO >= 3 + PO4 < 0.65 | K < 3.5 | Mg < 0.70 | dextrose | D5W | D10"],
      watchFor: "Falling PO4 / K / Mg, confusion or ophthalmoplegia once carbohydrate (dextrose) restarts in a depleted patient",
      action: "Give IV thiamine 200-500 mg before dextrose and replete PO4/K/Mg." },
    { id: "pc-procedure", title: "Catheter / Post-Procedure Red Flags", enabled: true, severity: "high", category: "precode", guide: "1:procedure",
      keywords: [], thresholds: [],
      combos: ["central line | CVC | thoracentesis | ERCP | tracheostomy | PEG + sudden hypoxia | sudden desaturation | hypotension | hypotensive | sentinel bleed | subcutaneous emphysema | peritoneal pain"],
      watchFor: "New hypoxia, shock, bleeding, crepitus or abdominal pain hours after a line / tube / endoscopic procedure",
      action: "Rule out tension pneumothorax, air embolism, perforation, or fistula immediately." },
    /* ---- CIHI Harm Prevention (category "cihi_harm") ---- */
    { id: "cihi-electrolyte", cihi_harm: "A09", title: "Electrolyte & Fluid Drift", enabled: true, severity: "high", category: "cihi_harm",
      keywords: [], thresholds: ["Na shift >= 6"],
      gate: ["furosemide", "lasix", "HCTZ", "metolazone", "spironolactone", "NS", "0.9% NaCl", "RL", "D5W"],
      gatedThresholds: ["K < 3.5", "K > 5.2", "Mg < 0.70", "Cr rise >= 26.5"],
      watchFor: "Na rise >= 6 mmol/L in 24h = overcorrection / ODS risk; Na fall >= 6 = acute hyponatremia; K / Mg / Cr drift while on diuretics or IV fluids",
      action: "Recheck Na/K/Mg/Cr q4-6h; strict I&O; if Na rising too fast consider D5W +/- DDAVP rescue; replace K/Mg; review diuretic and IV fluid orders" },
    { id: "cihi-hypoglycemia", cihi_harm: "A07", title: "NPO / Poor-PO Hypoglycemia Risk", enabled: true, severity: "high", category: "cihi_harm",
      keywords: [], thresholds: ["Glucose < 4.5"],
      combos: ["NPO | fasting | poor PO | decreased intake + insulin | gliclazide | glyburide | sulfonylurea"],
      watchFor: "Hypoglycemia on insulin or a sulfonylurea while NPO / eating poorly",
      action: "Hold or reduce sulfonylurea and prandial insulin when NPO; adjust basal; POC glucose q4-6h; hypoglycemia protocol active" },
    { id: "cihi-anticoag", cihi_harm: "A01", title: "Anticoagulation / Bleed Risk", enabled: true, severity: "high", category: "cihi_harm",
      keywords: [], thresholds: [],
      gate: ["apixaban", "rivaroxaban", "edoxaban", "dabigatran", "warfarin", "heparin", "enoxaparin", "dalteparin"],
      gatedThresholds: ["Hb drop >= 20", "Plt < 100", "INR > 3.5"],
      watchFor: "Occult bleeding, falling Hb, thrombocytopenia (HIT if on heparin), supratherapeutic INR",
      action: "Repeat CBC/INR; look for a bleeding source; hold or dose-adjust the anticoagulant; Type & Screen; consider reversal" },
    { id: "cihi-sedative", cihi_harm: "C21", title: "High-Risk Sedative / Delirium Trigger", enabled: true, severity: "watch", category: "cihi_harm",
      keywords: [], thresholds: [],
      combos: ["Age >= 75 | delirium | confusion + lorazepam | diazepam | zopiclone | trazodone | diphenhydramine | dimenhydrinate | quetiapine"],
      watchFor: "Delirium, oversedation, falls and aspiration from Beers-list sedatives / anticholinergics in an older or confused patient",
      action: "Stop or taper the sedative / anticholinergic if possible; non-drug sleep and delirium measures; fall bundle; review PRNs" }
  ];
  var clone = function (o) { return JSON.parse(JSON.stringify(o)); };
  var list = function (v) {   // "a, b" or ["a","b"] -> trimmed, non-empty, unique strings
    var a = Array.isArray(v) ? v : String(v == null ? "" : v).split(",");
    var out = []; a.forEach(function (x) { x = String(x == null ? "" : x).trim(); if (x && out.indexOf(x) < 0) out.push(x); }); return out;
  };
  var lines = function (v) {   // newline-separated string or array -> trimmed, non-empty, unique
    var a = Array.isArray(v) ? v : String(v == null ? "" : v).split(/\n/);
    var out = []; a.forEach(function (x) { x = String(x == null ? "" : x).trim(); if (x && out.indexOf(x) < 0) out.push(x); }); return out;
  };
  function sanitizeRule(r, i) {
    if (!r || typeof r !== "object") return null;
    var title = String(r.title == null ? "" : r.title).trim();
    var id = String(r.id || "").trim() || "custom-" + Date.now().toString(36) + "-" + (i || 0);
    var o = { id: id, title: title || "Untitled rule", enabled: r.enabled !== false, severity: r.severity === "watch" ? "watch" : "high",
      keywords: list(r.keywords), thresholds: list(r.thresholds), watchFor: String(r.watchFor || "").trim(), action: String(r.action || "").trim(), cihi_harm: /^(?:A0[1579]|B13|C21|POA1)$/.test(String(r.cihi_harm || "")) ? String(r.cihi_harm) : "" };
    if (/^[1-4]:[a-z0-9-]+$/.test(String(r.guide || ""))) o.guide = String(r.guide);   // bedside checklist in the Watch-ahead tab
    var cat = String(r.category || "").trim().toLowerCase().replace(/[^a-z0-9_]/g, ""), gate = list(r.gate), gt = list(r.gatedThresholds), cb = lines(r.combos);
    if (cat) o.category = cat; if (gate.length) o.gate = gate; if (gt.length) o.gatedThresholds = gt; if (cb.length) o.combos = cb;
    return o;
  }
  function sanitizeRules(arr) {
    var seen = {}, out = [];
    (Array.isArray(arr) ? arr : []).forEach(function (r, i) { var s = sanitizeRule(r, i); if (!s) return; while (seen[s.id]) s.id += "-x"; seen[s.id] = 1; out.push(s); });
    return out;
  }
  /* rules saved before a built-in category existed would never see it: add any missing CIHI Harm / pre-code defaults (the user's own edits to an existing id are kept) */
  function withNewDefaults(a) {
    DEFAULT_DECLINE_RULES.forEach(function (d) { if ((d.category === "cihi_harm" || d.category === "precode") && !a.some(function (r) { return r.id === d.id; })) a.push(sanitizeRule(clone(d))); });
    return a;
  }
  function getDeclineRules() {
    try { var raw = root.localStorage && root.localStorage.getItem(KEY); if (raw != null) { var a = sanitizeRules(JSON.parse(raw)); if (a.length) return withNewDefaults(a); if (raw === "[]") return a; } } catch (e) {}
    return clone(DEFAULT_DECLINE_RULES);
  }
  function saveDeclineRules(rules) {
    var s = sanitizeRules(rules);
    try { root.localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { return { ok: false, rules: s, error: "Could not save in this browser" }; }
    return { ok: true, rules: s };
  }
  function resetDeclineRules() { try { root.localStorage.removeItem(KEY); } catch (e) {} return clone(DEFAULT_DECLINE_RULES); }
  var isDefaultId = function (id) { return DEFAULT_DECLINE_RULES.some(function (r) { return r.id === id; }); };
  // export / import file format: { app, version, rules }; a bare array of rules is accepted on import
  function exportJson(rules) { return JSON.stringify({ app: "decline-watch-rules", version: 1, rules: sanitizeRules(rules) }, null, 1); }
  function parseImport(text) {
    var o; try { o = JSON.parse(text); } catch (e) { return { ok: false, error: "That file is not valid JSON." }; }
    var a = Array.isArray(o) ? o : o && o.app === "decline-watch-rules" ? o.rules : null;
    if (!Array.isArray(a)) return { ok: false, error: "That file is not a decline-watch rules export." };
    var rules = sanitizeRules(a); if (!rules.length) return { ok: false, error: "No rules found in that file." };
    return { ok: true, rules: rules };
  }
  /* ---- Serotonin syndrome (SS) / neuroleptic malignant syndrome (NMS): deterministic screens (not user-editable rules) ----
     evaluateSerotoninSyndrome(parsedNote, parsedLabs) / evaluateNMS(parsedNote, parsedLabs) -> { id, triggered, title, culprits:[{drug,held}], findings:[string], why, suggestTests:[string], ck }
     parsedNote = { text, meds (string | string[]), vitals:{Temp,HR,SBP,DBP} (chart values win; anything missing is read from the text, worst value) }
     parsedLabs = { CK: number } | [{name,value,unit,date}] | null (CK missing = read "CK 4500" from the text). Terms inside a negation ("no clonus") are ignored. Unverified decision support: check local protocols. */
  var SS_MEDS = ["sertraline", "citalopram", "escitalopram", "fluoxetine", "paroxetine", "fluvoxamine", "venlafaxine", "duloxetine", "desvenlafaxine", "trazodone", "mirtazapine", "amitriptyline", "nortriptyline", "clomipramine", "tramadol", "fentanyl", "ondansetron", "metoclopramide", "linezolid", "methylene blue", "dextromethorphan", "lithium", "buspirone"];
  var NMS_ANTAGONISTS = ["haloperidol", "olanzapine", "quetiapine", "risperidone", "aripiprazole", "paliperidone", "ziprasidone", "clozapine", "chlorpromazine", "loxapine", "methotrimeprazine", "metoclopramide", "prochlorperazine"];
  var NMS_DOPAMINERGIC = ["levodopa", "carbidopa", "sinemet", "pramipexole", "ropinirole", "rotigotine", "amantadine"];
  var SSNMS_COMPARE = [
    { k: "Onset", ss: "Hours (< 24 h)", nms: "Days (1–3+ days)" },
    { k: "Neuromuscular exam", ss: "Lower-extremity hyperreflexia, inducible / spontaneous / ocular clonus, tremor", nms: "Diffuse “lead-pipe” rigidity, hyporeflexia / bradyreflexia" },
    { k: "Labs", ss: "Usually normal CK / WBC", nms: "Markedly elevated CK (> 1,000 U/L), leukocytosis, metabolic acidosis, AKI" },
    { k: "Immediate action", ss: "Stop all serotonergic agents ± cyproheptadine", nms: "Stop dopamine blockers (or restart held levodopa), aggressive IV hydration, cooling, ICU / telemetry consult" }
  ];
  var SSNMS_NEG = /\b(?:no|not|denies|denied|without|negative for|neg for|nil|absent|ruled out|rule out|r\/o|resolved|allerg\w*|intoleran\w*)\b[^.;,\n]{0,40}$/i;
  var reEsc = function (s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); };
  var nameRe = function (names, flags) { return new RegExp("(?<![A-Za-z0-9])(?:" + names.map(function (n) { return reEsc(n).replace(/\\? /g, "\\s+").replace(/ /g, "\\s+"); }).join("|") + ")(?![A-Za-z0-9])", flags || "gi"); };
  /* first occurrence of re in text that is not negated and not on an "Allergies:" line; returns the matched text or null */
  function findTerm(text, re) {
    var t = String(text || ""), g = new RegExp(re.source, re.flags.indexOf("g") >= 0 ? re.flags : re.flags + "g"), m;
    while ((m = g.exec(t))) {
      var ls = t.lastIndexOf("\n", m.index - 1) + 1, before = t.slice(Math.max(ls, m.index - 60), m.index), cut = Math.max(before.lastIndexOf("."), before.lastIndexOf(";"));
      var lineStart = t.slice(ls, m.index);
      if (!SSNMS_NEG.test(before.slice(cut + 1)) && !/^\s*(?:drug\s+)?allerg\w*\s*[:\-]/i.test(lineStart)) return m[0];
      if (m[0].length === 0) g.lastIndex++;
    }
    return null;
  }
  var HELD_RE = /\b(?:held|hold|holding|stopped|discontinued|d\/c'?d?|missed|omitted|withheld|not (?:given|taken|received))\b/i;
  /* which of `names` are in the text (not negated); held = a held / stopped / missed word within ~40 characters on the same line */
  function medsFound(text, names) {
    var t = String(text || ""), out = [], seen = {};
    names.forEach(function (n) {
      var g = nameRe([n]), m;
      while ((m = g.exec(t))) {
        var ls = t.lastIndexOf("\n", m.index - 1) + 1, le = t.indexOf("\n", m.index); if (le < 0) le = t.length;
        var before = t.slice(Math.max(ls, m.index - 60), m.index), cut = Math.max(before.lastIndexOf("."), before.lastIndexOf(";"));
        if (SSNMS_NEG.test(before.slice(cut + 1)) || /^\s*(?:drug\s+)?allerg\w*\s*[:\-]/i.test(t.slice(ls, m.index))) continue;
        var key = n.toLowerCase(), win = t.slice(Math.max(ls, m.index - 35), Math.min(le, m.index + n.length + 45)), held = HELD_RE.test(win);
        if (!seen[key]) { seen[key] = { drug: n, held: held }; out.push(seen[key]); } else if (!held) seen[key].held = false;
      }
    });
    return out;
  }
  /* dopaminergic agents noted as held / stopped / missed / "not taking" / "off" (negation words are the signal here, so they are not skipped) */
  function dopaminergicHeld(text) {
    var out = [], t = String(text || "");
    NMS_DOPAMINERGIC.forEach(function (n) {
      var nm = reEsc(n), a = new RegExp("\\b(?:held|hold|holding|stopped|discontinued|d\\/c'?d?|missed|omitted|withheld|ran out of|off|not\\s+(?:been\\s+)?(?:given|taking|taken|receiving|received))\\W+(?:\\w+\\W+){0,3}?" + nm + "(?![A-Za-z0-9])", "i"),
        b = new RegExp("(?<![A-Za-z0-9])" + nm + "\\W+(?:[\\w.]+\\W+){0,6}?(?:held|stopped|discontinued|missed|omitted|withheld|not\\s+(?:been\\s+)?(?:given|taken|received))\\b", "i");
      if ((a.test(t) || b.test(t)) && !out.some(function (x) { return x.drug === n; })) out.push({ drug: n, held: true });
    });
    return out;
  }
  var maxOf = function (t, re, lo, hi) { var g = new RegExp(re.source, "gi"), m, best = null; while ((m = g.exec(t))) { var v = parseFloat(m[1]); if (isFinite(v) && v >= lo && v <= hi && (best == null || v > best)) best = v; } return best; };
  function ssnmsVitals(parsedNote, text) {
    var v = (parsedNote && parsedNote.vitals) || {}, num = function (x) { var n = parseFloat(x); return isFinite(n) ? n : null; }, out = { Temp: num(v.Temp), HR: num(v.HR), SBP: num(v.SBP), DBP: num(v.DBP) }, m;
    if (out.Temp == null) out.Temp = maxOf(text, /(?<![A-Za-z0-9])(?:Temp(?:erature)?|Tmax|T)\s*[:=]?\s*(3[3-9](?:\.\d)?|4[0-3](?:\.\d)?)(?!\d)(?!\s*(?:%|\/|mg|mmol|L\b))/, 33, 43);
    if (out.HR == null) out.HR = maxOf(text, /(?<![A-Za-z0-9])(?:HR|heart rate|pulse)\s*[:=]?\s*(\d{2,3})(?!\d)/, 20, 250);
    if (out.SBP == null || out.DBP == null) { var bp = /(?<![A-Za-z0-9])(?:BP|blood pressure)\s*[:=]?\s*(\d{2,3})\s*\/\s*(\d{2,3})(?!\d)/gi, sMax = null, dMax = null; while ((m = bp.exec(text))) { sMax = Math.max(sMax || 0, +m[1]); dMax = Math.max(dMax || 0, +m[2]); } if (out.SBP == null) out.SBP = sMax; if (out.DBP == null) out.DBP = dMax; }
    return out;
  }
  function ssnmsCk(parsedLabs, text) {
    var ck = null;
    if (parsedLabs && typeof parsedLabs === "object" && !Array.isArray(parsedLabs) && parsedLabs.CK != null && isFinite(parseFloat(parsedLabs.CK))) ck = parseFloat(parsedLabs.CK);
    else if (Array.isArray(parsedLabs)) {
      var best = null; parsedLabs.forEach(function (l) { if (!l || !/^\s*(?:ck|cpk|creatine\s+(?:kinase|phosphokinase))\b(?!.*\bMB\b)/i.test(String(l.name || ""))) return; var v = parseFloat(String(l.value).replace(/[<>,]/g, "")); if (!isFinite(v)) return; var t = Date.parse(l.date || "") || 0; if (!best || t >= best.t) best = { t: t, v: v }; });
      if (best) ck = best.v;
    }
    if (ck == null) { var g = /(?<![A-Za-z0-9])(?:CK|CPK|creatine\s+(?:kinase|phosphokinase))\s*(?:total\s*)?[:=]?\s*(?:>|<|~)?\s*(\d[\d,]*)(?!\d)/gi, m, b = null; while ((m = g.exec(String(text || "")))) { var n = parseFloat(m[1].replace(/,/g, "")); if (isFinite(n) && (b == null || n > b)) b = n; } ck = b; }
    return ck;
  }
  var medsText = function (parsedNote) { var m = parsedNote && parsedNote.meds; return Array.isArray(m) ? m.map(String).join("\n") : String(m == null ? "" : m); };
  var cap = function (s) { return s.charAt(0).toUpperCase() + s.slice(1); };
  var drugLabel = function (x) { return cap(x.drug) + (x.held ? " (held)" : ""); };
  function evaluateSerotoninSyndrome(parsedNote, parsedLabs) {
    var text = String((parsedNote && (typeof parsedNote === "string" ? parsedNote : parsedNote.text)) || ""), pn = typeof parsedNote === "string" ? { text: parsedNote } : (parsedNote || {}), all = text + "\n" + medsText(pn),
      meds = medsFound(all, SS_MEDS), v = ssnmsVitals(pn, text), f = [], hit = function (re, label) { var m = findTerm(text, re); if (m) f.push(label || m.toLowerCase()); return !!m; };
    var neuro = [hit(/\bclonus\b/i, "clonus"), hit(/\bhyper-?reflex(?:ia|ic)\b/i, "hyperreflexia"), hit(/\bmyoclon(?:us|ic)\b/i, "myoclonus")].filter(Boolean).length > 0;
    var tone = [hit(/\btremors?\b|\btremulous\b/i, "tremor"), hit(/\bhypertoni(?:a|c)\b/i, "hypertonia")].filter(Boolean).length > 0;
    var fever = v.Temp != null && v.Temp > 38.0; if (fever) f.push("Temp " + v.Temp + " °C");
    var auto = [];
    if (v.HR != null && v.HR > 100) auto.push("HR " + v.HR);
    if ((v.SBP != null && v.SBP > 140) || (v.DBP != null && v.DBP > 90)) auto.push("BP " + (v.SBP != null ? v.SBP : "?") + "/" + (v.DBP != null ? v.DBP : "?"));
    if (findTerm(text, /\bagitat(?:ion|ed)\b/i)) auto.push("agitation"); if (findTerm(text, /\bdeliri(?:um|ous)\b/i)) auto.push("delirium"); if (findTerm(text, /\bdiaphore(?:sis|tic)\b/i)) auto.push("diaphoresis"); if (findTerm(text, /\bdiarrh(?:ea|oea)\b/i)) auto.push("diarrhea");
    auto.forEach(function (a) { f.push(a); });
    var A = meds.length >= 1 && neuro, B = (meds.length >= 2 || (meds.length >= 1 && tone)) && (fever || auto.length > 0), triggered = A || B;
    var names = meds.map(drugLabel).join(" + ");
    return { id: "ss", triggered: triggered, title: "Possible Serotonin Syndrome", culprits: meds, findings: f, pathway: A ? "med + neuromuscular sign" : B ? "serotonergic meds + fever / autonomic signs" : "",
      why: triggered ? names + " (serotonergic) with " + f.join(", ") : "", suggestTests: [], ck: null };
  }
  function evaluateNMS(parsedNote, parsedLabs) {
    var pn = typeof parsedNote === "string" ? { text: parsedNote } : (parsedNote || {}), text = String(pn.text || ""), all = text + "\n" + medsText(pn),
      ant = medsFound(all, NMS_ANTAGONISTS), da = dopaminergicHeld(all), v = ssnmsVitals(pn, text), ck = ssnmsCk(parsedLabs, text), f = [];
    var fever = v.Temp != null && v.Temp > 38.0, rig = findTerm(text, /\brigidity\b|\blead[- ]?pipe\b|\bcogwheel(?:ing)?\b|\bhypertoni(?:a|c)\b/i), ckHigh = ck != null && ck > 1000;
    var mental = findTerm(text, /\bdeliri(?:um|ous)\b|\baltered\b|\blethargi(?:c|y)\b|\bsomnolen(?:t|ce)\b|\bmutism\b/i), tachy = v.HR != null && v.HR > 100, diaph = findTerm(text, /\bdiaphore(?:sis|tic)\b/i);
    if (fever) f.push("Temp " + v.Temp + " °C"); if (rig) f.push(rig.toLowerCase()); if (ckHigh) f.push("CK " + ck + " U/L");
    if (mental) f.push(mental.toLowerCase()); if (tachy) f.push("HR " + v.HR); if (diaph) f.push("diaphoresis");
    var culprits = ant.concat(da), triggered = culprits.length > 0 && (fever || !!rig || ckHigh) && (!!mental || tachy || !!diaph);
    var parts = []; if (ant.length) parts.push(ant.map(drugLabel).join(" + ") + " (dopamine antagonist)"); if (da.length) parts.push(da.map(drugLabel).join(" + ") + " (dopaminergic, withdrawal risk)");
    return { id: "nms", triggered: triggered, title: "Possible Neuroleptic Malignant Syndrome", culprits: culprits, findings: f, pathway: triggered ? "dopamine blockade / dopaminergic withdrawal + fever / rigidity / CK + mental-status or autonomic change" : "",
      why: triggered ? parts.join(" + ") + " with " + f.join(", ") : "", suggestTests: triggered && ck == null ? ["Serum CK (creatine kinase)"] : [], ck: ck };
  }
  var SSNMS_RULES = {
    ss: { watchFor: "Rapid-onset clonus / hyperreflexia, hyperthermia, agitation, diaphoresis, diarrhea after a serotonergic start or dose rise", action: SSNMS_COMPARE[3].ss },
    nms: { watchFor: "Evolving rigidity, hyperthermia, autonomic instability, rising CK, AKI, over days after a dopamine blocker start / dose rise or missed levodopa", action: SSNMS_COMPARE[3].nms }
  };
  var api = { KEY: KEY, DEFAULT_DECLINE_RULES: DEFAULT_DECLINE_RULES, getDeclineRules: getDeclineRules, saveDeclineRules: saveDeclineRules, resetDeclineRules: resetDeclineRules,
    sanitizeRules: sanitizeRules, sanitizeRule: sanitizeRule, evaluateSerotoninSyndrome: evaluateSerotoninSyndrome, evaluateNMS: evaluateNMS, SS_MEDS: SS_MEDS, NMS_ANTAGONISTS: NMS_ANTAGONISTS, NMS_DOPAMINERGIC: NMS_DOPAMINERGIC, SSNMS_COMPARE: SSNMS_COMPARE, SSNMS_RULES: SSNMS_RULES, isDefaultId: isDefaultId, exportJson: exportJson, parseImport: parseImport };
  root.DeclineRules = api; root.DEFAULT_DECLINE_RULES = DEFAULT_DECLINE_RULES;
  root.evaluateSerotoninSyndrome = evaluateSerotoninSyndrome; root.evaluateNMS = evaluateNMS; root.getDeclineRules = getDeclineRules; root.saveDeclineRules = saveDeclineRules; root.resetDeclineRules = resetDeclineRules;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
