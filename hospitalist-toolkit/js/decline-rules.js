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
    var cat = String(r.category || "").trim().toLowerCase().replace(/[^a-z0-9_]/g, ""), gate = list(r.gate), gt = list(r.gatedThresholds), cb = lines(r.combos);
    if (cat) o.category = cat; if (gate.length) o.gate = gate; if (gt.length) o.gatedThresholds = gt; if (cb.length) o.combos = cb;
    return o;
  }
  function sanitizeRules(arr) {
    var seen = {}, out = [];
    (Array.isArray(arr) ? arr : []).forEach(function (r, i) { var s = sanitizeRule(r, i); if (!s) return; while (seen[s.id]) s.id += "-x"; seen[s.id] = 1; out.push(s); });
    return out;
  }
  /* rules saved before a built-in category existed would never see it: add any missing CIHI Harm defaults (the user's own edits to an existing id are kept) */
  function withNewDefaults(a) {
    DEFAULT_DECLINE_RULES.forEach(function (d) { if (d.category === "cihi_harm" && !a.some(function (r) { return r.id === d.id; })) a.push(sanitizeRule(clone(d))); });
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
  var api = { KEY: KEY, DEFAULT_DECLINE_RULES: DEFAULT_DECLINE_RULES, getDeclineRules: getDeclineRules, saveDeclineRules: saveDeclineRules, resetDeclineRules: resetDeclineRules,
    sanitizeRules: sanitizeRules, sanitizeRule: sanitizeRule, isDefaultId: isDefaultId, exportJson: exportJson, parseImport: parseImport };
  root.DeclineRules = api; root.DEFAULT_DECLINE_RULES = DEFAULT_DECLINE_RULES;
  root.getDeclineRules = getDeclineRules; root.saveDeclineRules = saveDeclineRules; root.resetDeclineRules = resetDeclineRules;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
