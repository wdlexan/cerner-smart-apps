/* 24-Hour Clinical Decline Watchlist: the rule list (data + storage). Classic script (no DOM): window.DeclineRules + module.exports.
   Rules live in localStorage 'tk_decline_watch_rules_v1' and are edited in the app (Problems tab -> 24h Watch -> "⚙ Rules"); no code edits needed.
   Rule: { id, title, enabled, severity: 'high'|'watch', keywords: string[], thresholds: string[] ("SBP < 100"), watchFor, action }.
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
      watchFor: "Delayed hypotension, new confusion, rigors on antibiotics", action: "Confirm blood cultures drawn + first antibiotic given; monitor BP/temp q4h" }
  ];
  var clone = function (o) { return JSON.parse(JSON.stringify(o)); };
  var list = function (v) {   // "a, b" or ["a","b"] -> trimmed, non-empty, unique strings
    var a = Array.isArray(v) ? v : String(v == null ? "" : v).split(",");
    var out = []; a.forEach(function (x) { x = String(x == null ? "" : x).trim(); if (x && out.indexOf(x) < 0) out.push(x); }); return out;
  };
  function sanitizeRule(r, i) {
    if (!r || typeof r !== "object") return null;
    var title = String(r.title == null ? "" : r.title).trim();
    var id = String(r.id || "").trim() || "custom-" + Date.now().toString(36) + "-" + (i || 0);
    return { id: id, title: title || "Untitled rule", enabled: r.enabled !== false, severity: r.severity === "watch" ? "watch" : "high",
      keywords: list(r.keywords), thresholds: list(r.thresholds), watchFor: String(r.watchFor || "").trim(), action: String(r.action || "").trim(), cihi_harm: /^(?:A0[1579]|B13|C21|POA1)$/.test(String(r.cihi_harm || "")) ? String(r.cihi_harm) : "" };
  }
  function sanitizeRules(arr) {
    var seen = {}, out = [];
    (Array.isArray(arr) ? arr : []).forEach(function (r, i) { var s = sanitizeRule(r, i); if (!s) return; while (seen[s.id]) s.id += "-x"; seen[s.id] = 1; out.push(s); });
    return out;
  }
  function getDeclineRules() {
    try { var raw = root.localStorage && root.localStorage.getItem(KEY); if (raw != null) { var a = sanitizeRules(JSON.parse(raw)); if (a.length || raw === "[]") return a; } } catch (e) {}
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
