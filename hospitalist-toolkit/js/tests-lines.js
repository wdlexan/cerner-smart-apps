/* "Order(s): / Test(s): / Monitor: / Check: / Follow: / F/U: / Pending (tests):" lines, and plan bullets like "- Check ECG, troponin, TSH" -> list of test names
   (window.TestsLines + module.exports for Node tests).
   Classic script, no DOM. parse(text) reads every line that starts (after optional -, *, •, 1. bullets) with one of those prefixes, case-insensitive, and splits the rest on
   commas, semicolons and "/" between separate tests ("Mg/K/Phos" -> Mg, K, Phos), keeping unit and modifier pairs together (mg/dL, U/S, V/Q, abdo/pelvis, w/o, c/w ...).
   Monitor / Check / Follow (with a colon, or as the first word of a plan bullet) only count for items that are lab / imaging terms, so "monitor vitals" and
   "follow up with GP" are ignored while "Monitor Na, K, Cr q6h" and "Follow blood cultures, repeat CXR" are kept (frequencies stay on the item).
   Short tokens are kept (K, Mg, CT, US, ECG, TSH). Items that say cancelled / declined / resulted etc. are skipped.
   The Rounding notebook (tools/round/index.html: syncPrefixTests) adds the new ones to Tests to review. */
(function (root) {
  "use strict";
  var LINE = /^\s*(?:[-*•–]\s*)*(orders?|tests?|monitor|check|follow|pending(?:\s+tests?)?|f\/u)\s*:\s*(\S.*)$/i;
  // plan bullet that starts with the verb: "- Check ECG, troponin", "Monitor Na, K, Cr q6h" (not "follow up", "follow-up")
  var INLINE = /^\s*(?:(?:[-*•–]|\d+[.)])\s*)*(monitor|check|follow)\b(?![-\s]*ups?\b)\s+(?:the\s+|for\s+|on\s+)?(\S.*)$/i;
  var KEEP = /\b(?:mg|g|mcg|ug|ng|pg|mmol|umol|µmol|u|iu|meq|ml|l|dl)\/(?:dl|l|ml|min|h|hr|kg|mol|day)\b|\bu\/s\b|\bv\/q\b|\ba\/p\b|\bw\/o?\b|\bc\/w\b|\bn\/v\b|\bs\/p\b|\bh\/o\b|\bc&s\b|\babd(?:o|omen)?\/pelvis\b|\bchest\/abd(?:o|omen)?\b|\bnt-?pro-?bnp\b/gi;
  var SKIP_ITEM = /^(?:none|nil|n\/a|nothing|tbd|\?+|-+)$/i;
  var NEG = /\b(?:cancel(?:l?ed)?|declined|refused|not needed|no need|resulted|already done|done in (?:er|ed))\b/i;
  var UP = /\b(?:ct|cta|mri|mra|mrcp|cxr|axr|kub|ecg|ekg|eeg|emg|ncs|tte|tee|us|pet|hida|cbc|bun|egfr|lft|lfts|bnp|inr|ptt|tsh|t4|b12|ldh|crp|esr|abg|vbg|a1c|hba1c|ck|cpk|ua|lp|egd|ercp|ana|anca|spep|upep|psa|cea|hiv|dvt|pft|pfts)\b/gi;
  var ONE = /^(?:k)$/i;   // the only one-letter lab kept (potassium)
  // lab / imaging vocabulary: an item must contain one of these to count under Monitor / Check / Follow
  var TERM = /\b(?:cbc|hb|hgb|wbc|plt|platelets?|lytes|electrolytes|na|k|cl|hco3|co2|mg|phos|po4|ca|calcium|magnesium|phosphate|potassium|sodium|cr|creatinine|egfr|urea|bun|glucose|lactate|troponins?|trop|bnp|nt-?pro-?bnp|d-?dimer|inr|ptt|coags?|fibrinogen|tsh|t4|b12|folate|ferritin|iron|lfts?|alt|ast|alp|bili(?:rubin)?|albumin|lipase|amylase|crp|esr|procalcitonin|pct|ldh|ck|cpk|a1c|hba1c|abg|vbg|cultures?|c&s|urinalysis|ua|sputum|ecg|ekg|ct|cta|mri|mra|us|u\/s|ultrasound|doppler|x-?ray|cxr|axr|echo|tte|tee|eeg|emg|pfts?|v\/q|scan|biopsy|bloodwork|bloods|labs?|urate|uric acid|ammonia|cortisol|hiv|swab|c\.? ?diff|osm|osmolality|vitamin d)\b/i;
  // trailing prose after the test ("K and replace as needed", "lytes then replete")
  var TRAIL = /\s+(?:and|then|until|if|prn|as|to|while|with|for|given|since|because|before|after|when|which|so)\b.*$/i;
  // frequencies are ignored when comparing ("Cr" == "Cr q6h")
  var FREQ = /\bq\s?\d+(?:-\d+)?\s*h(?:r|rs|ours?)?\b|\bq\s?(?:am|pm|day|shift)\b|\b(?:qd|daily|bid|tid|qid|qam|qpm)\b|\bx\s*\d+\b|\bat\s+\d+\s*h\b/gi;

  function keyOf(x) { return String(x).replace(FREQ, " ").toLowerCase().replace(/[^a-z0-9]/g, ""); }
  function protect(s) { return s.replace(KEEP, function (m) { return m.replace(/\//g, "\u0001"); }); }
  function clean(x, strict) {
    x = x.replace(/\u0001/g, "/").replace(/^\s*(?:a|an|the|stat|urgent|repeat|some|also)\s+/i, "").replace(/^[\s(]+|[\s).:]+$/g, "").replace(/\s{2,}/g, " ").trim();
    if (strict) x = x.replace(TRAIL, "").trim();
    if (!x || SKIP_ITEM.test(x) || NEG.test(x)) return "";
    var alnum = x.replace(/[^A-Za-z0-9]/g, "");
    if (alnum.length < 2 && !ONE.test(alnum)) return "";
    if (x.split(/\s+/).length > (strict ? 5 : 8) || x.length > 60) return "";
    if (strict && !TERM.test(x)) return "";   // Monitor / Check / Follow: only lab and imaging items
    x = x.replace(UP, function (m) { return m.toUpperCase(); });
    if (strict) x = x.replace(/\b(?:na|k|cr|mg|ca|cl)\b/gi, function (m) { return m.charAt(0).toUpperCase() + m.slice(1).toLowerCase(); });
    return x.charAt(0).toUpperCase() + x.slice(1);
  }
  // [{ name, key, line }] in order, no repeats inside the text
  function parse(text) {
    var out = [], seen = {};
    String(text == null ? "" : text).split(/\r?\n/).forEach(function (line) {
      var m = LINE.exec(line), verb = m ? m[1] : "", rest = m ? m[2] : "";
      if (!m) { m = INLINE.exec(line); if (!m) return; verb = m[1]; rest = m[2]; }
      var strict = /^(?:monitor|check|follow)$/i.test(verb);
      protect(rest).split(/\s*[,;\/]\s*/).forEach(function (part) {
        var name = clean(part, strict), key = keyOf(name);
        if (name && !seen[key]) { seen[key] = 1; out.push({ name: name, key: key, line: line.trim() }); }
      });
    });
    return out;
  }
  // two test names are the same test when their letters/digits match (frequencies ignored), or (4+ characters) one contains the other
  function same(a, b) {
    var x = keyOf(a), y = keyOf(b);
    if (!x || !y) return false;
    return x === y || (Math.min(x.length, y.length) >= 4 && (x.indexOf(y) >= 0 || y.indexOf(x) >= 0));
  }
  var api = { parse: parse, same: same, LINE: LINE };
  root.TestsLines = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
