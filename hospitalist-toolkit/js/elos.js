/* Estimated Length of Stay (ELOS) PROXY (separate from js/cmg-proxy.js, which owns the CMG+ comorbidity estimate; pass its level in as `level`). Classic script, no DOM: window.ELOS + module.exports.
   NOT the official CIHI CMG+ grouper: a rough local estimate = base days for the main diagnosis (keyword match) x comorbidity-level multiplier (level 0-4 from
   chronic-condition keywords + age). Unverified decision support; edit BASE / COMORB below to match local ALOS data.
   estimate({level:0-4 (optional, e.g. CMG.estimate(p).level), problems:[text], reason, text, age, admitDate:'YYYY-MM-DD', today:'YYYY-MM-DD', edd}) -> {dx, base, level, elos, day, ratio, cls:'ok'|'amb'|'red', projected, projectedFrom:'edd'|'estimate', pill, tip} | null */
(function (root) {
  "use strict";
  var BASE = [ // [label, regex, base ALOS days]; first match in the active-problem order wins
    ["CHF", /\b(?:chf|heart failure|hfref|hfpef|cardiac failure)\b/i, 5.5], ["COPD", /\b(?:copd|aecopd|emphysema)\b/i, 4.5],
    ["Pneumonia", /\b(?:cap|pneumonia|lrti|aspiration)\b/i, 4.5], ["UTI", /\b(?:uti|pyelonephritis|urosepsis|cystitis)\b/i, 3.5],
    ["AKI", /\b(?:aki|acute kidney injury)\b/i, 4.5], ["Delirium", /\bdelirium\b/i, 5.5], ["GI bleed", /\b(?:gib|gi bleed|melena|hematemesis)\b/i, 4],
    ["DKA/HHS", /\b(?:dka|hhs|ketoacidosis)\b/i, 3], ["Cellulitis", /\b(?:cellulitis|abscess)\b/i, 4.5], ["AF", /\b(?:afib|a-?fib|atrial fibrillation|rvr)\b/i, 3.5],
    ["Sepsis", /\b(?:sepsis|septic)\b/i, 6], ["Stroke/TIA", /\b(?:stroke|cva|tia)\b/i, 6], ["PE/DVT", /\b(?:pe|pulmonary embolism|dvt)\b/i, 4],
    ["Cirrhosis", /\b(?:cirrhosis|ascites|hepatic encephalopathy)\b/i, 6], ["Pancreatitis", /\bpancreatitis\b/i, 5], ["SBO", /\b(?:sbo|bowel obstruction)\b/i, 5],
    ["Hip fracture", /\bhip fracture\b/i, 7], ["Syncope", /\bsyncope\b/i, 2.5], ["Chest pain/ACS", /\b(?:nstemi|acs|chest pain)\b/i, 3.5]];
  var DEFAULT_BASE = 5, MULT = [1, 1.1, 1.25, 1.45, 1.7];
  var COMORB = [ // [regex, points]
    [/\b(?:ckd|chronic kidney|esrd|dialysis)\b/i, 1], [/\b(?:dm2?|t2dm|diabetes|diabetic)\b/i, 1], [/\b(?:dementia|alzheimer)/i, 2], [/\b(?:copd|emphysema)\b/i, 1],
    [/\b(?:chf|heart failure|hfref|hfpef)\b/i, 1], [/\b(?:cancer|carcinoma|malignan|metasta|lymphoma|leukemia)/i, 2], [/\b(?:cirrhosis)\b/i, 2],
    [/\b(?:frail|bedbound|palliative)/i, 1], [/\b(?:cad|mi|stroke|cva|pvd|pad)\b/i, 1], [/\b(?:immunosuppress|transplant)/i, 1]];
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var ms = function (s) { return Date.parse(s + "T12:00:00Z"); };
  var dayDiff = function (a, b) { return Math.round((ms(b) - ms(a)) / 864e5); };
  var addDays = function (s, n) { return new Date(ms(s) + n * 864e5).toISOString().slice(0, 10); };
  var fmt = function (s) { var d = new Date(ms(s)); return MON[d.getUTCMonth()] + " " + d.getUTCDate(); };
  var valid = function (s) { return /^\d{4}-\d{2}-\d{2}$/.test(s || "") && !isNaN(ms(s)); };

  function estimate(i) {
    i = i || []; if (!valid(i.admitDate) || !valid(i.today)) return null;
    var probs = (i.problems || []).filter(Boolean), dx = null, base = DEFAULT_BASE, k, j;
    for (k = 0; k < probs.length && !dx; k++) for (j = 0; j < BASE.length; j++) if (BASE[j][1].test(probs[k])) { dx = BASE[j][0]; base = BASE[j][2]; break; }
    if (!dx) for (j = 0; j < BASE.length; j++) if (BASE[j][1].test(i.reason || "")) { dx = BASE[j][0]; base = BASE[j][2]; break; }
    var hay = probs.join("\n") + "\n" + (i.reason || "") + "\n" + (i.text || ""), pts = 0;
    COMORB.forEach(function (c) { if (c[0].test(hay) && !(dx && BASE.some(function (b) { return b[0] === dx && b[1].source === c[0].source; }))) pts += c[1]; });
    if ((+i.age || 0) >= 85) pts += 2; else if ((+i.age || 0) >= 75) pts += 1;
    var level = (i.level != null && +i.level >= 0 && +i.level <= 4) ? Math.round(+i.level) : pts === 0 ? 0 : pts === 1 ? 1 : pts <= 3 ? 2 : pts <= 5 ? 3 : 4;
    var elos = Math.round(base * MULT[level] * 2) / 2, day = dayDiff(i.admitDate, i.today) + 1, ratio = day / elos;
    var cls = ratio > 1 ? "red" : ratio >= 0.8 ? "amb" : "ok";
    var calc = addDays(i.admitDate, Math.max(1, Math.ceil(elos))), fromEdd = valid(i.edd), projected = fromEdd ? i.edd : calc;
    return { dx: dx || "unmatched (default " + DEFAULT_BASE + "d)", base: base, level: level, elos: elos, day: day, ratio: ratio, cls: cls, projected: projected, projectedFrom: fromEdd ? "edd" : "estimate",
      pill: "D" + day + " / " + elos + "d", short: "D" + day + "/" + elos + "d",
      tip: "Est. ELOS: " + elos + "d | Projected EDD: " + fmt(projected) + (fromEdd ? " (your EDD)" : "") + " | CMG+ Comorb Lvl " + level + " (proxy estimate, " + (dx || "no dx match") + ")" };
  }
  var CSS = ".elos{display:inline-block;border-radius:9px;padding:0 6px;font-size:10.5px;font-weight:600;white-space:nowrap;cursor:help;background:#f1f5f9;color:#475569;border:1px solid #cbd5e1}" +
    ".elos.ok{background:#f0fdf4;color:#15803d;border-color:#bbf7d0}.elos.amb{background:#fef3c7;color:#92400e;border-color:#fde68a}.elos.red{background:#fee2e2;color:#b91c1c;border-color:#fecaca}";
  var api = { estimate: estimate, BASE: BASE, COMORB: COMORB, MULT: MULT, CSS: CSS };
  root.ELOS = api; if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
