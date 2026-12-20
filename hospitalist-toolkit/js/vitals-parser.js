/* Vitals screenshot parser: turns OCR text from a Cerner flowsheet / vitals banner into the 7 "Latest vitals" fields.
   Classic script (no DOM): window.VitalsParser + module.exports. Run tests: node tests/test_vitals_parser.js
   parse(text) -> { fields:{t,hr,sbp,dbp,rr,spo2,o2} (strings, only what was found), warnings:[...], count }
   Labeled rows win; unlabeled rows ("37.2 88 120/70 18 97% RA") are matched by physiological range and typical order.
   Flowsheet tables: the first value after a row label is used (Cerner shows the newest column first); check the review strip.
   Unverified decision support: always review the parsed values before applying. */
(function (root) {
  "use strict";
  var LIM = { t: [34, 42], hr: [25, 250], sbp: [50, 260], dbp: [30, 160], rr: [4, 60], spo2: [50, 100] };
  var NUM = "(\\d{2,3}(?:[.,]\\d{1,2})?)";
  var inRange = function (k, n) { return n != null && isFinite(n) && n >= LIM[k][0] && n <= LIM[k][1]; };
  var toNum = function (s) { return parseFloat(String(s).replace(",", ".")); };

  function norm(text) {
    var s = String(text || "").replace(/\r/g, "\n").replace(/[|¦_]+/g, " ").replace(/[–—−]/g, "-").replace(/[°º˚]/g, "°");
    s = s.replace(/\bsp\s*[o0]\s*[2z₂]\b/gi, "SpO2").replace(/\b[o0]\s*[2₂]\s*sats?\b/gi, "SpO2").replace(/\bpulse\s*ox\w*/gi, "SpO2");
    s = s.replace(/(\d)\s*[\\]\s*(\d)/g, "$1/$2").replace(/(\d)\s+\/\s*(\d)/g, "$1/$2").replace(/(\d)\/\s+(\d)/g, "$1/$2");
    s = s.replace(/\bmm\s*hg\b/gi, " ").replace(/\b(?:bpm|br\/min|breaths\/min|\/min)\b/gi, " ");
    return s;
  }

  function firstAfter(s, labelRe, valRe) {
    var re = new RegExp("(?:" + labelRe + ")[^\\d\\n]{0,24}?" + valRe, "i"), m = re.exec(s);
    return m || null;
  }

  function tempVal(raw, warnings) {
    var n = toNum(raw);
    if (n >= 340 && n <= 420 && !/[.,]/.test(raw)) n = n / 10;           // OCR dropped the decimal point: 372 -> 37.2
    if (n >= 90 && n <= 110) n = Math.round(((n - 32) * 5 / 9) * 10) / 10; // Fahrenheit
    if (!inRange("t", n)) { warnings.push("Temp " + raw + " is outside 34-42 °C and was ignored."); return null; }
    return String(Math.round(n * 10) / 10);
  }

  function parse(text) {
    var warnings = [], f = {}, s = norm(text), m, used = [];
    function put(k, v, label) {
      if (v == null) return;
      var n = toNum(v);
      if (k !== "t" && !inRange(k, n)) { warnings.push(label + " " + v + " is outside " + LIM[k][0] + "-" + LIM[k][1] + " and was ignored."); return; }
      f[k] = String(k === "t" ? v : Math.round(n));
    }

    // ---- O2 / device ----
    var ra = /\b(?:r\.?\s*\/\s*a\.?|r\.?a\.?|room\s*air)\b/i.test(s);
    var flow = /(\d{1,2}(?:\.\d)?)\s*(?:l\s*\/\s*min|lpm|lit(?:er|re)s?(?:\s*\/\s*min)?|l)\b/i.exec(s.replace(/(\d)\s*L(?=[A-Z])/g, "$1 L "));
    var dev = /\b(hfnc|high\s*flow|nasal\s*cannula|nasal\s*prongs?|venturi|vm|non[- ]?rebreather|nrb|face\s*mask|simple\s*mask|bipap|cpap|trach\s*mask|nc|np)\b/i.exec(s);
    if (flow || dev) {
      var d = dev ? dev[1].toUpperCase().replace(/NASAL\s*CANNULA/, "NC").replace(/NASAL\s*PRONGS?/, "NP").replace(/\s+/g, " ") : "";
      f.o2 = ((flow ? flow[1] + "L" : "") + (d ? (flow ? " " : "") + d : "")).trim();
    } else if (ra) f.o2 = "r/a";

    // ---- labeled values (rows or banners) ----
    m = firstAfter(s, "temp(?:erature)?|tmax|\\bt\\b", NUM + "(?!\\s*/)");
    if (m) { var tv = tempVal(m[1], warnings); if (tv != null) f.t = tv; }

    m = firstAfter(s, "(?:blood\\s*pressure|\\bn?i?bp\\b|\\babp\\b|\\bbp\\b)", NUM + "\\s*/\\s*" + NUM);
    if (m) {
      var a = toNum(m[1]), b = toNum(m[2]);
      if (inRange("sbp", a) && inRange("dbp", b) && a > b) { f.sbp = String(Math.round(a)); f.dbp = String(Math.round(b)); }
      else warnings.push("BP " + m[1] + "/" + m[2] + " did not look valid and was ignored.");
    } else {
      m = firstAfter(s, "\\bsbp\\b|systolic", NUM); if (m) put("sbp", m[1], "SBP");
      m = firstAfter(s, "\\bdbp\\b|diastolic", NUM); if (m) put("dbp", m[1], "DBP");
    }

    m = firstAfter(s, "heart\\s*rate|\\bhr\\b|pulse(?!\\s*ox)|\\bpr\\b", NUM); if (m) put("hr", m[1], "HR");
    m = firstAfter(s, "resp(?:iratory|irations?)?(?:\\s*rate)?|\\brr\\b", NUM); if (m) put("rr", m[1], "RR");
    m = firstAfter(s, "spo2|oxygen\\s*sat\\w*|\\bsat(?:uration)?s?\\b", NUM); if (m) put("spo2", m[1], "SpO2");

    // ---- unlabeled rows: fill whatever is still missing ----
    var labeled = Object.keys(f).filter(function (k) { return k !== "o2"; }).length + warnings.length;
    var rest = s.replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, " ").replace(/\b\d{4}-\d{2}-\d{2}\b/g, " ").replace(/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b(?!\s*\d)/g, " ");
    if (!f.sbp || !f.dbp) {
      var bp = /(\d{2,3})\s*\/\s*(\d{2,3})/g, mm;
      while ((mm = bp.exec(rest))) {
        var x = toNum(mm[1]), y = toNum(mm[2]);
        if (inRange("sbp", x) && inRange("dbp", y) && x > y) { f.sbp = String(x); f.dbp = String(y); rest = rest.slice(0, mm.index) + " " + rest.slice(mm.index + mm[0].length); break; }
      }
    }
    if (!f.t) {
      var tm = /\b(3[4-9]|4[0-2])[.,](\d)\b/.exec(rest);
      if (tm) { f.t = tm[1] + "." + tm[2]; rest = rest.replace(tm[0], " "); }
    }
    if (!f.spo2) {
      var sp = /\b(\d{2,3})\s*%/.exec(rest);
      if (sp && inRange("spo2", toNum(sp[1]))) { f.spo2 = sp[1]; rest = rest.replace(sp[0], " "); }
    }
    if (!labeled && (!f.hr || !f.rr || !f.spo2)) {
      // leftover bare integers, in order: HR, RR, SpO2 (only when the line looks like a vitals row, not prose)
      var lines = rest.split("\n").filter(function (l) { return !/[a-z]{4,}/i.test(l.replace(/\b(?:r\/a|room air|hfnc|nasal|cannula|prongs?)\b/ig, "")); });
      var ints = [];
      lines.join(" ").replace(/(?:^|[^\d.,])(\d{2,3})(?![\d.,]\d)(?!\s*[%°])/g, function (_, d) { ints.push(toNum(d)); return " "; });
      var need = ["hr", "rr", "spo2"].filter(function (k) { return !f[k]; });
      if (ints.length >= 2 && need.length) { // only for fully unlabeled banners; a labeled sheet never borrows stray numbers
        ints.forEach(function (n) {
          for (var i = 0; i < need.length; i++) {
            var k = need[i];
            if (f[k]) continue;
            if (k === "hr" && inRange("hr", n) && n >= 30) { f.hr = String(n); return; }
            if (k === "rr" && inRange("rr", n)) { f.rr = String(n); return; }
            if (k === "spo2" && n >= 70 && inRange("spo2", n)) { f.spo2 = String(n); return; }
          }
        });
      }
    }

    // ---- consistency ----
    if (f.sbp && f.dbp && +f.sbp <= +f.dbp) { warnings.push("SBP is not above DBP; BP was dropped."); delete f.sbp; delete f.dbp; }
    var count = Object.keys(f).length;
    if (!count) warnings.push("No vitals recognised in the text.");
    return { fields: f, warnings: warnings, count: count };
  }

  var api = { parse: parse, norm: norm, LIM: LIM, FIELDS: ["t", "hr", "sbp", "dbp", "rr", "spo2", "o2"] };
  root.VitalsParser = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
