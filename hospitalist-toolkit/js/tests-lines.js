/* "Order: / Orders: / Test: / Tests: / Pending: / Pending tests: / F/U:" lines -> list of test names (window.TestsLines + module.exports for Node tests).
   Classic script, no DOM. parse(text) reads every line that starts (after optional -, *, • bullets) with one of those prefixes, case-insensitive, and splits the rest on
   commas, semicolons and "/" between separate tests ("Mg/K/Phos" -> Mg, K, Phos), keeping unit and modifier pairs together (mg/dL, U/S, V/Q, abdo/pelvis, w/o, c/w ...).
   Short tokens are kept (K, Mg, CT, US, ECG, TSH). Items that say cancelled / declined / resulted etc. are skipped.
   The Rounding notebook (tools/round/index.html: syncPrefixTests) adds the new ones to Tests to review. */
(function (root) {
  "use strict";
  var LINE = /^\s*(?:[-*•–]\s*)*(?:orders?|tests?|pending(?:\s+tests?)?|f\/u)\s*:\s*(\S.*)$/i;
  var KEEP = /\b(?:mg|g|mcg|ug|ng|pg|mmol|umol|µmol|u|iu|meq|ml|l|dl)\/(?:dl|l|ml|min|h|hr|kg|mol|day)\b|\bu\/s\b|\bv\/q\b|\ba\/p\b|\bw\/o?\b|\bc\/w\b|\bn\/v\b|\bs\/p\b|\bh\/o\b|\bc&s\b|\babd(?:o|omen)?\/pelvis\b|\bchest\/abd(?:o|omen)?\b|\bnt-?pro-?bnp\b/gi;
  var SKIP_ITEM = /^(?:none|nil|n\/a|nothing|tbd|\?+|-+)$/i;
  var NEG = /\b(?:cancel(?:l?ed)?|declined|refused|not needed|no need|resulted|already done|done in (?:er|ed))\b/i;
  var UP = /\b(?:ct|cta|mri|mra|mrcp|cxr|axr|kub|ecg|ekg|eeg|emg|ncs|tte|tee|us|pet|hida|cbc|bun|egfr|lft|lfts|bnp|inr|ptt|tsh|t4|b12|ldh|crp|esr|abg|vbg|a1c|hba1c|ck|cpk|ua|lp|egd|ercp|ana|anca|spep|upep|psa|cea|hiv|dvt|pft|pfts)\b/gi;
  var ONE = /^(?:k)$/i;   // the only one-letter lab kept (potassium)

  function protect(s) { return s.replace(KEEP, function (m) { return m.replace(/\//g, "\u0001"); }); }
  function clean(x) {
    x = x.replace(/\u0001/g, "/").replace(/^\s*(?:a|an|the|stat|urgent|repeat|some|also)\s+/i, "").replace(/^[\s(]+|[\s).:]+$/g, "").replace(/\s{2,}/g, " ").trim();
    if (!x || SKIP_ITEM.test(x) || NEG.test(x)) return "";
    var alnum = x.replace(/[^A-Za-z0-9]/g, "");
    if (alnum.length < 2 && !ONE.test(alnum)) return "";
    if (x.split(/\s+/).length > 8 || x.length > 60) return "";
    x = x.replace(UP, function (m) { return m.toUpperCase(); });
    return x.charAt(0).toUpperCase() + x.slice(1);
  }
  // [{ name, key, line }] in order, no repeats inside the text
  function parse(text) {
    var out = [], seen = {};
    String(text == null ? "" : text).split(/\r?\n/).forEach(function (line) {
      var m = LINE.exec(line); if (!m) return;
      protect(m[1]).split(/\s*[,;\/]\s*/).forEach(function (part) {
        var name = clean(part), key = name.toLowerCase().replace(/[^a-z0-9]/g, "");
        if (name && !seen[key]) { seen[key] = 1; out.push({ name: name, key: key, line: line.trim() }); }
      });
    });
    return out;
  }
  // two test names are the same test when their letters/digits match, or (4+ characters) one contains the other
  function same(a, b) {
    var x = String(a).toLowerCase().replace(/[^a-z0-9]/g, ""), y = String(b).toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!x || !y) return false;
    return x === y || (Math.min(x.length, y.length) >= 4 && (x.indexOf(y) >= 0 || y.indexOf(x) >= 0));
  }
  var api = { parse: parse, same: same, LINE: LINE };
  root.TestsLines = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
