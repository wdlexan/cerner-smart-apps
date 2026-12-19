/* Automatic H / L flags for pasted labs that carry no flag. Classic script (no DOM): window.LabRef + module.exports.
   Canadian SI reference ranges, with aliases (Carbon Dioxide Total / HCO3 / Bicarbonate, Cr / Creatinine, Hb / Hemoglobin, BHB / Beta-hydroxybutyrate ...).
   LabRef.flag(lab, {sex})   -> 'High' | 'Low' | ''   (numeric value vs range; common US units are converted first; an unrecognised unit gives '')
   LabRef.apply(lab, {sex})  -> true when it set lab.flag ('High' / 'Low', the same strings Cerner pastes use, so the table pill, "Abnormal only" and every alert that reads l.flag treat it identically)
                                and lab.autoFlag = true. A lab that already has a flag (anything, incl. "Normal"), was edited by hand (lab.edited) or came with its own paste range (lab.rng) is never touched.
   LabRef.applyAll(list, {sex}) -> how many labs got a flag
   Ranges are the user's list; where the list is ambiguous the choice is noted on the rule. Unverified decision support: check local reference ranges. */
(function (root, factory) { var api = factory(); if (typeof module === "object" && module.exports) module.exports = api; else root.LabRef = api; })(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var EXCL = /urine|\bur\b|csf|fluid|pleural|ascit|stool|synovial|dialysate|a1c|clearance|ratio|corpusc|\bmean\b|\bmch\w*|\bmcv\b|esterase/i;
  var KPA = 7.50062;
  var RULES = [
    { key: "ph", re: /^ph\b/i, lo: 7.35, hi: 7.45, range: [6.5, 8.0], units: [[/./, 1]], nu: function () { return 1; } },
    { key: "paco2", re: /^(?:paco2|pa\s?co2|pco2[\s,]*(?:arterial|art)\b)/i, lo: 35, hi: 45, units: [[/mmhg|torr/, 1], [/kpa/, KPA]], nu: function (v) { return v < 15 ? KPA : 1; } },
    /* PaO2: only LOW is flagged. A high PaO2 on supplemental oxygen is expected, so an "H" would just be noise. */
    { key: "pao2", re: /^(?:pao2|pa\s?o2|po2[\s,]*(?:arterial|art)\b)/i, lo: 80, hi: null, units: [[/mmhg|torr/, 1], [/kpa/, KPA]], nu: function (v) { return v < 25 ? KPA : 1; } },
    { key: "hco3", re: /^(?:carbon dioxide(?:,?\s*total)?|co2,?\s*total|total\s*co2|tco2|bicarbonate|bicarb|hco3\w*)\b/i, lo: 22, hi: 28, units: [[/mmol\/l|meq\/l/, 1]], nu: function () { return 1; } },
    /* Lactate: only HIGH is flagged (a low lactate is not a finding). */
    { key: "lactate", re: /^(?:lactate|lactic acid)\b/i, lo: null, hi: 2.0, units: [[/mmol\/l/, 1], [/mg\/dl/, 0.111]], nu: function () { return 1; } },
    { key: "na", re: /^(?:sodium|na)\b/i, lo: 135, hi: 145, units: [[/mmol\/l|meq\/l/, 1]], nu: function () { return 1; } },
    { key: "k", re: /^(?:potassium|k)\b/i, lo: 3.5, hi: 5.0, units: [[/mmol\/l|meq\/l/, 1]], nu: function () { return 1; } },
    { key: "cl", re: /^(?:chloride|cl)\b/i, lo: 98, hi: 107, units: [[/mmol\/l|meq\/l/, 1]], nu: function () { return 1; } },
    /* Anion gap: your list says "8 - 16 (or > 14 flagged H)"; the stricter > 14 is used for High. */
    { key: "ag", re: /^anion gap\b/i, lo: 8, hi: 14, units: [[/mmol\/l|meq\/l/, 1]], nu: function () { return 1; } },
    { key: "alb", re: /^(?:albumin|alb)\b/i, lo: 35, hi: 50, units: [[/^g\/l$/, 1], [/g\/dl/, 10]], nu: function (v) { return v < 10 ? 10 : 1; } },
    /* Glucose: your list says "3.9 - 7.8 (random) / > 11.0 flagged H"; Low < 3.9, High > 11.0 (random inpatient value). */
    { key: "glucose", re: /^(?:glucose|gluc|bg|blood glucose|poc glucose|point of care glucose)\b/i, lo: 3.9, hi: 11.0, units: [[/mmol\/l/, 1], [/mg\/dl/, 1 / 18.016]], nu: function (v) { return v > 55 ? 1 / 18.016 : 1; } },
    { key: "bhb", re: /^(?:beta[\s-]*hydroxybutyrate|b[\s-]*hydroxybutyrate|3[\s-]*hydroxybutyrate|bhb|ketones?,?\s*blood)\b/i, lo: null, hi: null, hiGE: 0.6, units: [[/mmol\/l/, 1], [/mg\/dl/, 0.096]], nu: function () { return 1; } },
    { key: "cr", re: /^(?:creatinine|creat|cr)\b/i, sex: { m: [60, 110], f: [45, 90], u: [45, 110] }, units: [[/umol\/l|µmol\/l/, 1], [/mg\/dl/, 88.4]], nu: function (v) { return v < 20 ? 88.4 : 1; } },
    { key: "hb", re: /^(?:h(?:a)?emoglobin|hgb|hb)\b/i, lo: 120, hi: 175, units: [[/^g\/l$/, 1], [/g\/dl/, 10]], nu: function (v) { return v < 30 ? 10 : 1; } },
    { key: "wbc", re: /^(?:white blood cells?|white cells?|white count|wbc|wcc|leuk(?:o|oc)cytes?)\b/i, lo: 4.0, hi: 11.0, units: [[/10\W*9|x10e9|k\/ul|\/nl|g\/l$/, 1], [/\/ul|\/mm3|cells\/mm3/, 0.001]], nu: function (v) { return v > 500 ? 0.001 : 1; } },
    { key: "plt", re: /^(?:platelets?(?: count)?|plt)\b/i, lo: 150, hi: 400, units: [[/10\W*9|x10e9|k\/ul|\/nl|g\/l$/, 1], [/\/ul|\/mm3/, 0.001]], nu: function (v) { return v > 3000 ? 0.001 : 1; } },
    /* Natriuretic peptides. NT-proBNP and BNP are different assays: never merged. ng/L = pg/mL (same number); ng/mL x 1000.
       NT-proBNP: High > 125 ng/L (general upper reference). Acute HF rule-out is > 300 ng/L, and the age-adjusted cut-offs (rule-in > 450 under 50 y, > 900 at 50-75 y, > 1800 over 75 y) only matter for the diagnosis,
       so every one of them is already above 125 and the High flag is the same. BNP: High > 100 pg/mL. Change either with LabRef.configure("nt_probnp", {hi: 300}). */
    { key: "nt_probnp", re: /^(?:nt[\s-]*pro[\s-]*bnp|n[\s-]*terminal[\s-]*pro[\s-]*(?:bnp|b[\s-]*type natriuretic peptide))\b/i, lo: null, hi: 125, acuteHF: 300, ageCutoffs: [[50, 450], [75, 900], [Infinity, 1800]], units: [[/^(?:ng\/l|pg\/ml)$/, 1], [/ng\/ml/, 1000]], nu: function () { return 1; } },
    { key: "bnp", re: /^(?:bnp|b[\s-]*type natriuretic peptide|brain natriuretic peptide)\b/i, lo: null, hi: 100, units: [[/^(?:ng\/l|pg\/ml)$/, 1], [/ng\/ml/, 1000]], nu: function () { return 1; } }
  ];
  var NAMES = { ph: "pH", paco2: "PaCO2", pao2: "PaO2", hco3: "Carbon Dioxide Total", lactate: "Lactate", na: "Sodium", k: "Potassium", cl: "Chloride", ag: "Anion Gap", alb: "Albumin", glucose: "Glucose", bhb: "Beta-hydroxybutyrate", cr: "Creatinine", hb: "Hemoglobin", wbc: "WBC", plt: "Platelet Count" };

  function find(name) {
    var n = String(name || "").trim();
    if (!n || EXCL.test(n)) return null;
    for (var i = 0; i < RULES.length; i++) if (RULES[i].re.test(n)) return RULES[i];
    return null;
  }
  function sexKey(s) { s = String(s || ""); return /^f/i.test(s) ? "f" : /^m/i.test(s) ? "m" : "u"; }
  function factor(rule, unit, v) {
    var u = String(unit || "").toLowerCase().replace(/\s+/g, "").replace(/μ|µ/g, "u");
    if (!u) return rule.nu(v);
    for (var i = 0; i < rule.units.length; i++) if (rule.units[i][0].test(u)) return rule.units[i][1];
    return null;   // unit not recognised: no flag rather than a wrong one
  }
  function flag(lab, o) {
    var rule = find(lab && lab.name); if (!rule) return "";
    var raw = String(lab.value == null ? "" : lab.value).replace(/\s+/g, ""), cmp = (raw.match(/^[<>≤≥]/) || [""])[0], v = parseFloat(raw.replace(/^[<>≤≥]=?/, ""));
    if (isNaN(v) || !/^[<>≤≥]?\d+(?:\.\d+)?$/.test(raw)) return "";
    var f = factor(rule, lab.unit, v); if (f == null) return "";
    v = v * f;
    if (rule.range && (v < rule.range[0] || v > rule.range[1])) return "";
    var lo = rule.lo, hi = rule.hi;
    if (rule.sex) { var r = rule.sex[sexKey(o && o.sex)]; lo = r[0]; hi = r[1]; }
    var below = cmp === "<" || cmp === "≤", above = cmp === ">" || cmp === "≥";
    if (lo != null && v < lo && !above) return "Low";
    if (hi != null && v > hi && !below) return "High";
    if (rule.hiGE != null && v >= rule.hiGE && !below) return "High";
    return "";
  }
  function apply(lab, o) {
    if (!lab || lab.flag || lab.edited || lab.rng) return false;
    var f = flag(lab, o); if (!f) return false;
    lab.flag = f; lab.autoFlag = true; return true;
  }
  /* Thresholds are data: LabRef.configure(key, {lo, hi, hiGE, acuteHF}) changes a range, LabRef.addRule(rule) adds a test (same shape as RULES: key, re, lo, hi, units [[unitRegex, factor]], nu). */
  function configure(key, o) { for (var i = 0; i < RULES.length; i++) if (RULES[i].key === key) { for (var k in o) RULES[i][k] = o[k]; return true; } return false; }
  function addRule(r) { if (!r || !r.key || !r.re || !r.units) return false; if (!r.nu) r.nu = function () { return 1; }; RULES.push(r); return true; }
  function keyOf(name) { var r = find(name); return r ? r.key : ""; }
  function applyAll(list, o) { var n = 0; (list || []).forEach(function (l) { if (apply(l, o)) n++; }); return n; }
  return { RULES: RULES, NAMES: NAMES, find: find, configure: configure, addRule: addRule, keyOf: keyOf, flag: flag, apply: apply, applyAll: applyAll };
});
