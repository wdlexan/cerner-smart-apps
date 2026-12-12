/* 24-Hour Clinical Decline Watchlist: matching, banner and rules editor. Classic script: window.DW + module.exports (matching helpers only under Node).
   Rules come from js/decline-rules.js (localStorage 'tk_decline_watch_rules_v1'). Wiring is in tools/round/index.html (block "24h Decline Watch").
   Data priority: a vital / lab from the chart (FHIR Observations, then the notebook's pasted labs) is used first; the pasted admission note is the fallback for any value the chart lacks.
   Keywords inside a negation ("no melena", "denies hematemesis") are ignored. A threshold fires when ANY value of that kind found in the admission note meets it (worst case).
   Unverified decision support: check local protocols. */
(function (root) {
  "use strict";
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var rx = function (s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); };
  // canonical variable -> aliases (text), plausible range (junk is ignored), chart (LOINC codes + display-name regex)
  var VARS = {
    SBP: { alias: ["SBP", "systolic"], r: [40, 300], loinc: ["8480-6"], name: /systolic/i },
    MAP: { alias: ["MAP", "mean arterial pressure"], r: [30, 200], loinc: ["8478-0"], name: /mean (?:arterial|blood) pressure|\bMAP\b/i },
    HR: { alias: ["HR", "heart rate", "pulse"], r: [20, 250], loinc: ["8867-4"], name: /heart rate|pulse rate/i },
    RR: { alias: ["RR", "resp rate", "respiratory rate"], r: [4, 70], loinc: ["9279-1"], name: /respiratory rate|resp rate/i },
    SpO2: { alias: ["SpO2", "O2 sat", "O2 saturation", "oxygen saturation", "sats", "sat"], r: [50, 100], loinc: ["59408-5", "2708-6"], name: /spo2|oxygen saturation|o2 sat/i },
    Na: { alias: ["Na", "sodium"], r: [90, 190], loinc: ["2951-2", "2947-0"], name: /^\s*(?:sodium|na)\b/i },
    K: { alias: ["K", "potassium"], r: [1.5, 10], loinc: ["2823-3", "6298-4"], name: /^\s*(?:potassium|k)\b/i },
    Cr: { alias: ["Cr", "creatinine"], r: [20, 2000], loinc: ["2160-0", "38483-4"], name: /^\s*(?:creatinine|cr)\b(?!.*(?:clearance|ratio|urine))/i },
    Hb: { alias: ["Hb", "Hgb", "hemoglobin", "haemoglobin"], r: [20, 250], loinc: ["718-7", "20509-6"], name: /^\s*(?:hemoglobin|haemoglobin|hgb|hb)\b/i },
    Lactate: { alias: ["Lactate", "lactic acid"], r: [0.1, 30], loinc: ["2524-7", "32693-4"], name: /lactate|lactic/i },
    pCO2: { alias: ["pCO2", "PaCO2", "PCO2"], r: [10, 150], loinc: ["2019-8", "11558-4"], name: /\bp?a?co2\b.*(?:blood|arterial|venous)?|pco2/i },
    Temp: { alias: ["Temp", "temperature", "Tmax"], r: [33, 43], loinc: ["8310-5", "8331-1"], name: /body temperature|^\s*temp/i },
    WBC: { alias: ["WBC", "white count"], r: [0.1, 500], loinc: ["6690-2", "26464-8"], name: /\bwbc\b|white (?:blood )?cell/i },
    Plt: { alias: ["Plt", "platelets", "platelet count"], r: [1, 2000], loinc: ["777-3", "26515-7"], name: /platelet|^\s*plt\b/i },
    Glucose: { alias: ["Glucose", "BG", "blood sugar"], r: [0.5, 100], loinc: ["2345-7", "2339-0", "15074-8"], name: /glucose/i },
    Mg: { alias: ["Mg", "Mg2+", "magnesium"], r: [0.1, 5], loinc: ["19123-9", "2601-3"], name: /magnesium/i },
    INR: { alias: ["INR"], r: [0.5, 20], loinc: ["6301-6", "34714-6"], name: /\binr\b/i },
    CK: { alias: ["CK", "CPK", "creatine kinase"], r: [5, 500000], loinc: ["2157-6"], name: /creatine (?:kinase|phosphokinase)\b(?!.*\b(?:MB|isoenzyme)\b)|^\s*(?:ck|cpk)\b(?!.*\bMB\b)/i },
    eGFR: { alias: ["eGFR", "GFR"], r: [1, 200], loinc: ["33914-3", "48642-3", "62238-1", "77147-7"], name: /egfr|glomerular filtration/i },
    PO4: { alias: ["PO4", "phosphate", "phosphorus", "phos"], r: [0.05, 5], loinc: ["2777-1", "14879-1"], name: /phosph/i },
    NIF: { alias: ["NIF", "NIP", "MIP", "negative inspiratory force"], r: [-150, -1], loinc: [], name: /(?!)/, neg: true },   // written as -20 (or 20): always stored negative, so "NIF > -30" = weaker than -30
    FVC: { alias: ["FVC", "forced vital capacity", "vital capacity"], r: [3, 100], loinc: [], name: /(?!)/ },
    NPO: { alias: [], r: [0, 60], loinc: [], name: /(?!)/ },   // days NPO: read by the special pattern in extractValues ("NPO x 3 days", "NPO for 4 days")
    Age: { alias: ["Age"], r: [0, 120], loinc: [], name: /(?!)/ }
  };
  var ALIAS = {}; Object.keys(VARS).forEach(function (k) { ALIAS[k.toLowerCase()] = k; VARS[k].alias.forEach(function (a) { ALIAS[a.toLowerCase()] = k; }); });
  ALIAS["bp"] = "SBP"; ALIAS["pco2"] = "pCO2"; ALIAS["npo"] = "NPO"; ALIAS["npo days"] = "NPO";
  var OPS = { "<": function (a, b) { return a < b; }, "<=": function (a, b) { return a <= b; }, ">": function (a, b) { return a > b; }, ">=": function (a, b) { return a >= b; } };
  var OPN = { "≤": "<=", "≥": ">=" };

  /* "SBP < 100" -> { v:'SBP', op:'<', n:100, raw } or null */
  function parseThreshold(s) {
    var m = String(s || "").match(/^\s*([A-Za-z][A-Za-z0-9 ]*?)\s*(<=|>=|≤|≥|<|>)\s*(-?\d+(?:\.\d+)?)\s*$/);
    if (!m) return null; var v = ALIAS[m[1].trim().toLowerCase().replace(/\s+/g, " ")]; if (!v) return null;
    return { v: v, op: OPN[m[2]] || m[2], n: parseFloat(m[3]), raw: String(s).trim() };
  }
  /* "Na shift >= 6" (either direction), "Cr rise >= 26.5", "Hb drop >= 20" -> { v, mode:'shift'|'rise'|'drop', op, n, raw } or null; the change is latest minus the earliest value in the last ~24h */
  var DMODE = { shift: "shift", change: "shift", delta: "shift", rise: "rise", drop: "drop", fall: "drop", ratio: "ratio" };
  function parseDelta(s) {
    var m = String(s || "").match(/^\s*([A-Za-z][A-Za-z0-9 ]*?)\s+(shift|change|delta|rise|drop|fall|ratio)\s*(<=|>=|≤|≥|<|>)\s*(\d+(?:\.\d+)?)\s*$/i);
    if (!m) return null; var v = ALIAS[m[1].trim().toLowerCase().replace(/\s+/g, " ")]; if (!v) return null;
    return { v: v, mode: DMODE[m[2].toLowerCase()], op: OPN[m[3]] || m[3], n: parseFloat(m[4]), raw: String(s).trim() };
  }
  /* numeric vitals / labs written in the note: { SBP:[94,...], MAP:[61], ... } (every plausible occurrence) */
  function extractValues(text) {
    var t = String(text || ""), out = {}, add = function (k, n) { var r = VARS[k].r; if (isFinite(n) && n >= r[0] && n <= r[1]) (out[k] = out[k] || []).push(n); };
    var m, bp = /(?<![A-Za-z0-9])(?:BP|blood pressure)\s*[:=]?\s*(\d{2,3})\s*\/\s*(\d{2,3})(?!\d)/gi; while ((m = bp.exec(t))) add("SBP", +m[1]);
    Object.keys(VARS).forEach(function (k) {
      var names = VARS[k].alias.map(rx).join("|"), re = new RegExp("(?<![A-Za-z0-9])(?:" + names + ")\\+?(?![A-Za-z0-9])\\s*(?:[:=]|\\bis\\b|\\bwas\\b|\\bof\\b|\\bat\\b)?\\s*(?:<|>|≤|≥|~|approx\\.?)?\\s*(" + (VARS[k].neg ? "[-−–]?" : "") + "\\d+(?:\\.\\d+)?)(?!\\s*\\/\\s*\\d)", "gi");
      if (!names) return;
      while ((m = re.exec(t))) { if (k === "Mg" && /\d\s*$/.test(t.slice(Math.max(0, m.index - 3), m.index))) continue; var n = parseFloat(m[1].replace(/[−–]/g, "-")); if (VARS[k].neg && n > 0) n = -n; add(k, n); }   // "40 mg 2 tabs" is a dose, not magnesium
    });
    var pp = /(?<![A-Za-z0-9])P\s*[:=]?\s*(\d{2,3})\b(?![.\d]*\s*(?:%|mg|mmol|mmHg|\/(?!\s*min)))/g; if (!out.HR) while ((m = pp.exec(t))) add("HR", +m[1]);   // "T 38.8, P 108": capital P only, never a dose or a percentage
    var tt = /(?<![A-Za-z0-9])T\s*[:=]?\s*(3[3-9](?:\.\d)?|4[0-3](?:\.\d)?)(?![\d%]|\s*(?:%|L\b|mg|kg|mmol))/g; if (!out.Temp) while ((m = tt.exec(t))) add("Temp", +m[1]);   // "T 38.8" (capital T only)
    var np = /(?<![A-Za-z0-9])NPO\s*(?:x|×|for|since|~)?\s*(\d{1,2})\s*(?:d\b|days?\b)/gi; while ((m = np.exec(t))) add("NPO", +m[1]);
    var ag = /(?<![A-Za-z0-9.])(\d{2,3})\s*(?:y\/?o\b|yo\b|y\.o\.|[- ]?(?:year|yr)s?[- ]?old)/gi; while ((m = ag.exec(t))) add("Age", +m[1]);
    return out;
  }
  /* 24h shifts written in the note: "Na 124 -> 131", "Na 124 → 131", "Na from 124 to 131" => { Na:[+7] } (second minus first) */
  function extractShifts(text) {
    var t = String(text || ""), out = {}, m;
    Object.keys(VARS).forEach(function (k) {
      if (k === "Age" || k === "NPO" || VARS[k].neg) return; var names = VARS[k].alias.map(rx).join("|"), r = VARS[k].r,
        re = new RegExp("(?<![A-Za-z0-9])(?:" + names + ")\\+?(?![A-Za-z0-9])\\s*(?:[:=])?\\s*(?:from\\s+)?(\\d+(?:\\.\\d+)?)\\s*(?:->|=>|→|➔|to)\\s*(\\d+(?:\\.\\d+)?)", "gi");
      while ((m = re.exec(t))) { var a = parseFloat(m[1]), b = parseFloat(m[2]); if (a >= r[0] && a <= r[1] && b >= r[0] && b <= r[1]) (out[k] = out[k] || []).push(b - a); }
    });
    return out;
  }
  /* ratio vs baseline written in the note: "Cr 80 -> 130" (130/80), or "baseline Cr 80" with a higher current Cr in the note => { Cr:[1.63] } */
  function extractRatios(text) {
    var t = String(text || ""), out = {}, m, sh = extractShiftPairs(t);
    Object.keys(sh).forEach(function (k) { sh[k].forEach(function (ab) { if (ab[0] > 0) (out[k] = out[k] || []).push(ab[1] / ab[0]); }); });
    var base = /(?:baseline|usual|previous|prior)\s+(?:Cr|creatinine)\s*(?:of|is|was|:|=)?\s*~?(\d+(?:\.\d+)?)/gi, cur = extractValues(t).Cr || [];
    while ((m = base.exec(t))) { var b = parseFloat(m[1]); if (b > 0) cur.forEach(function (c) { if (c !== b) (out.Cr = out.Cr || []).push(c / b); }); }
    var b2 = /(?:Cr|creatinine)\s*(?:of\s*)?(\d+(?:\.\d+)?)\s*\(?\s*(?:baseline|usual)\b/gi; while ((m = b2.exec(t))) { var bb = parseFloat(m[1]); if (bb > 0) cur.forEach(function (c) { if (c !== bb) (out.Cr = out.Cr || []).push(c / bb); }); }
    return out;
  }
  function extractShiftPairs(text) {   // like extractShifts but returns [from, to] pairs
    var t = String(text || ""), out = {}, m;
    Object.keys(VARS).forEach(function (k) {
      if (k === "Age" || k === "NPO" || VARS[k].neg) return; var names = VARS[k].alias.map(rx).join("|"), r = VARS[k].r,
        re = new RegExp("(?<![A-Za-z0-9])(?:" + names + ")\\+?(?![A-Za-z0-9])\\s*(?:[:=])?\\s*(?:from\\s+)?(\\d+(?:\\.\\d+)?)\\s*(?:->|=>|→|➔|to)\\s*(\\d+(?:\\.\\d+)?)", "gi");
      while ((m = re.exec(t))) { var a = parseFloat(m[1]), b = parseFloat(m[2]); if (a >= r[0] && a <= r[1] && b >= r[0] && b <= r[1]) (out[k] = out[k] || []).push([a, b]); }
    });
    return out;
  }
  var NEG = /\b(?:no|denies|denied|without|negative for|neg for|nil|absent|ruled out|no evidence of|not|never|free of|resolved)\b/i;
  /* whole-word / phrase match, case-insensitive; occurrences inside a negation are skipped. returns the matched text or null */
  function matchKeyword(text, kw) {
    kw = String(kw || "").trim(); if (!kw) return null;
    var cs = kw.length <= 3 && kw === kw.toUpperCase() && /[A-Z]/.test(kw);   // "NS", "RL", "D5W": short all-caps tokens match case-sensitively so "ns" / "rl" inside prose do not fire
    var re = new RegExp("(?<![A-Za-z0-9])" + kw.split(/\s+/).map(rx).join("\\s+") + "(?![A-Za-z0-9])", cs ? "g" : "gi"), t = String(text || ""), m;
    while ((m = re.exec(t))) {
      var before = t.slice(Math.max(0, m.index - 45), m.index), cut = Math.max(before.lastIndexOf("."), before.lastIndexOf(";"), before.lastIndexOf("\n"));
      if (!NEG.test(before.slice(cut + 1))) return m[0];
    }
    return null;
  }
  /* chart values: the latest per variable, from FHIR Observations or the notebook's pasted labs [{name,value,date}] */
  var AGE_MS = 3 * 864e5;
  function conv(k, v, unit) {
    unit = String(unit || "");
    if (k === "Hb" && /g\/dl/i.test(unit)) return v * 10; if (k === "Cr" && /mg\/dl/i.test(unit)) return v * 88.4; if (k === "Mg" && /mg\/dl/i.test(unit)) return v * 0.4114;
    if (k === "pCO2" && /kpa/i.test(unit)) return v * 7.5006; if (k === "Temp" && /f/i.test(unit) && v > 50) return (v - 32) * 5 / 9;
    return v;
  }
  function valuesFromObs(obs, now) {
    now = now || Date.now(); var best = {};
    (obs || []).forEach(function (o) {
      if (!o || !o.valueQuantity || o.valueQuantity.value == null || /entered-in-error|cancelled/i.test(o.status || "")) return;
      var t = Date.parse(o.effectiveDateTime || o.issued || (o.meta && o.meta.lastUpdated) || "") || 0; if (t && now - t > AGE_MS) return;
      var nm = [(o.code && o.code.text) || ""].concat(((o.code && o.code.coding) || []).map(function (c) { return c.display || ""; })).join(" "), codes = ((o.code && o.code.coding) || []).map(function (c) { return String(c.code); });
      Object.keys(VARS).forEach(function (k) {
        var V = VARS[k], hit = codes.some(function (c) { return V.loinc.indexOf(c) >= 0; }) || (k !== "pCO2" && V.name.test(nm)); if (!hit) return;
        var q = o.valueQuantity, v = conv(k, +q.value, q.unit || q.code), r = V.r; if (!isFinite(v) || v < r[0] || v > r[1]) return;
        if (!best[k] || t > best[k].t) best[k] = { t: t, v: v };
      });
    });
    var out = {}; Object.keys(best).forEach(function (k) { out[k] = best[k].v; }); return out;
  }
  function valuesFromLabs(labs, now) {
    now = now || Date.now(); var best = {};
    (labs || []).forEach(function (l) {
      if (!l || l.value == null) return; var v0 = parseFloat(l.value); if (!isFinite(v0)) return;
      var t = Date.parse((l.date || "") + "T" + (l.time || "12:00")) || 0; if (t && now - t > AGE_MS) return;
      Object.keys(VARS).forEach(function (k) {
        if (k === "SBP" || k === "MAP" || k === "HR" || k === "RR" || k === "SpO2" || k === "Temp") return;
        var nm = String(l.name || ""); if (!(k === "pCO2" ? /pco2/i.test(nm) : VARS[k].name.test(nm))) return;
        var v = conv(k, v0, l.unit), r = VARS[k].r; if (v < r[0] || v > r[1]) return; if (!best[k] || t > best[k].t) best[k] = { t: t, v: v };
      });
    });
    var out = {}; Object.keys(best).forEach(function (k) { out[k] = best[k].v; }); return out;
  }
  /* 24h change per variable: latest value minus the earliest value that is within DELTA_MS before it (needs 2+ dated values). Chart Observations / pasted labs -> { Na: +8, Hb: -22, ... } */
  var DELTA_MS = 26 * 36e5;
  function seriesFromObs(obs, now) {
    now = now || Date.now(); var out = {};
    (obs || []).forEach(function (o) {
      if (!o || !o.valueQuantity || o.valueQuantity.value == null || /entered-in-error|cancelled/i.test(o.status || "")) return;
      var t = Date.parse(o.effectiveDateTime || o.issued || (o.meta && o.meta.lastUpdated) || "") || 0; if (!t || now - t > AGE_MS) return;
      var nm = [(o.code && o.code.text) || ""].concat(((o.code && o.code.coding) || []).map(function (c) { return c.display || ""; })).join(" "), codes = ((o.code && o.code.coding) || []).map(function (c) { return String(c.code); });
      Object.keys(VARS).forEach(function (k) {
        var V = VARS[k]; if (k === "Age" || k === "pCO2") return;
        if (!(codes.some(function (c) { return V.loinc.indexOf(c) >= 0; }) || V.name.test(nm))) return;
        var q = o.valueQuantity, v = conv(k, +q.value, q.unit || q.code); if (!isFinite(v) || v < V.r[0] || v > V.r[1]) return; (out[k] = out[k] || []).push({ t: t, v: v });
      });
    });
    return out;
  }
  function seriesFromLabs(labs, now) {
    now = now || Date.now(); var out = {};
    (labs || []).forEach(function (l) {
      if (!l || l.value == null) return; var v0 = parseFloat(l.value); if (!isFinite(v0)) return;
      var t = l.date ? Date.parse(l.date + "T" + (l.time || "12:00")) || 0 : 0; if (!t || now - t > AGE_MS) return;
      Object.keys(VARS).forEach(function (k) {
        if (/^(?:SBP|MAP|HR|RR|SpO2|Temp|Age|pCO2)$/.test(k) || !VARS[k].name.test(String(l.name || ""))) return;
        var v = conv(k, v0, l.unit); if (v >= VARS[k].r[0] && v <= VARS[k].r[1]) (out[k] = out[k] || []).push({ t: t, v: v });
      });
    });
    return out;
  }
  function deltasFromSeries(series) {
    var out = {};
    Object.keys(series || {}).forEach(function (k) {
      var a = series[k].slice().sort(function (x, y) { return x.t - y.t; }), last = a[a.length - 1], first = null;
      for (var i = 0; i < a.length - 1; i++) if (last.t - a[i].t <= DELTA_MS && last.t > a[i].t) { first = a[i]; break; }
      if (first) out[k] = last.v - first.v;
    });
    return out;
  }
  /* latest / earliest value in the series (same 24h window as deltas) -> { Cr: 1.6 } */
  function ratiosFromSeries(series) {
    var out = {};
    Object.keys(series || {}).forEach(function (k) {
      var a = series[k].slice().sort(function (x, y) { return x.t - y.t; }), last = a[a.length - 1], first = null;
      for (var i = 0; i < a.length - 1; i++) if (last.t - a[i].t <= DELTA_MS && last.t > a[i].t) { first = a[i]; break; }
      if (first && first.v > 0) out[k] = last.v / first.v;
    });
    return out;
  }
  var fmtN = function (n) { return String(+(+n).toFixed(2)); };
    function deltaLabel(d, x, chart) {
    var note = d.v === "Na" ? (x > 0 ? " – overcorrection/ODS risk" : " – acute hyponatremia") : "";
    return d.v + " " + (x > 0 ? "↑" : "↓") + fmtN(Math.abs(x)) + " in 24h" + note + (chart ? " (chart)" : "");
  }
  /* test one threshold string ("K < 3.5" or "Na shift >= 6") against the context; returns a match label or null */
  function testThreshold(s, c) {
    var d = parseDelta(s);
    if (d && d.mode === "ratio") {
      var rc = c.rt && c.rt[d.v] != null, rs = rc ? [c.rt[d.v]] : (c.trt && c.trt[d.v]) || [];
      for (var q = 0; q < rs.length; q++) if (OPS[d.op](rs[q], d.n)) return d.v + " " + fmtN(rs[q]) + "x baseline" + (rc ? " (chart)" : "");
      return null;
    }
    if (d) {
      var fc = c.dl[d.v] != null, xs = fc ? [c.dl[d.v]] : (c.tdl[d.v] || []);
      for (var j = 0; j < xs.length; j++) { var val = d.mode === "rise" ? xs[j] : d.mode === "drop" ? -xs[j] : Math.abs(xs[j]); if (OPS[d.op](val, d.n)) return deltaLabel(d, xs[j], fc); }
      return null;
    }
    var th = parseThreshold(s); if (!th) return null; var fromChart = c.st[th.v] != null, vals = fromChart ? [c.st[th.v]] : (c.tv[th.v] || []);
    for (var i = 0; i < vals.length; i++) if (OPS[th.op](vals[i], th.n)) return th.v + " " + fmtN(vals[i]) + (fromChart ? " (chart)" : "");
    return null;
  }
  /* "NPO | fasting + insulin | gliclazide" -> [["NPO","fasting"],["insulin","gliclazide"]] */
  function parseCombo(s) { return String(s || "").split("+").map(function (g) { return g.split("|").map(function (x) { return x.trim(); }).filter(Boolean); }).filter(function (g) { return g.length; }); }
  var looksNumeric = /<=|>=|≤|≥|<|>/;
  /* one alternative: a keyword, a threshold, or "x & y" (every part must hit, e.g. "SpO2 > 94 & on oxygen") */
  function altHit(alt, c) {
    var parts = alt.split("&").map(function (x) { return x.trim(); }).filter(Boolean), hs = [];
    for (var i = 0; i < parts.length; i++) {
      var h = looksNumeric.test(parts[i]) ? testThreshold(parts[i], c) : (function (m) { return m ? "“" + m + "”" : null; })(matchKeyword(c.all, parts[i]));
      if (!h) return null; hs.push(h);
    }
    return hs.length ? hs.join(" & ") : null;
  }
  function testCombo(s, c) {   // every group needs one alternative (keyword in the note / meds, or a threshold); returns "a + b" or null
    var groups = parseCombo(s), hits = []; if (groups.length < 1) return null;
    for (var g = 0; g < groups.length; g++) {
      var hit = null;
      for (var a = 0; a < groups[g].length && !hit; a++) {
        var alt = groups[g][a]; hit = altHit(alt, c);
      }
      if (!hit) return null; hits.push(hit);
    }
    return hits.join(" + ");
  }
  /* evaluate(rules, { text, meds, structured:{VAR:number}, deltas:{VAR:24h change} }) -> [{ rule, matches:[{kind,label}] }] for enabled rules with a match, high first.
     meds = extra medication text (chart MedicationRequest / MedicationStatement names, pasted med list); it counts for gate keywords and combos, not for plain keywords. */
  function evaluate(rules, ctx) {
    ctx = ctx || {}; var text = String(ctx.text || ""), st = ctx.structured || {}, out = [],
      c = { st: st, tv: extractValues(text), dl: ctx.deltas || {}, tdl: extractShifts(text), rt: ctx.ratios || {}, trt: extractRatios(text), all: text + (ctx.meds ? "\n" + ctx.meds : "") };
    (rules || []).forEach(function (r, idx) {
      if (!r || r.enabled === false) return; var ms = [];
      (r.keywords || []).forEach(function (kw) { var m = matchKeyword(text, kw); if (m) ms.push({ kind: "keyword", label: "“" + m.toLowerCase() + "”" }); });
      (r.thresholds || []).forEach(function (s) { var l = testThreshold(s, c); if (l) ms.push({ kind: "threshold", label: l }); });
      if ((r.gatedThresholds || []).length) {
        var gm = null; (r.gate || []).forEach(function (kw) { if (!gm) gm = matchKeyword(c.all, kw); });
        if (gm) (r.gatedThresholds || []).forEach(function (s) { var l = testThreshold(s, c); if (l) ms.push({ kind: "threshold", label: l + " on “" + gm + "”" }); });
      }
      (r.combos || []).forEach(function (s) { var l = testCombo(s, c); if (l) ms.push({ kind: "combo", label: l }); });
      if (ms.length) out.push({ rule: r, matches: ms, idx: idx });
    });
    return out.sort(function (a, b) { return (a.rule.severity === "high" ? 0 : 1) - (b.rule.severity === "high" ? 0 : 1) || a.idx - b.idx; });
  }
  var lc1 = function (s) { s = String(s || ""); return s ? s.charAt(0).toLowerCase() + s.slice(1) : s; };
  function ifThenText(res) {
    if (!res.length) return "";
    return "24h watch-outs (If/Then):\n" + res.map(function (x) {
      var r = x.rule; return "- " + (r.category === "precode" ? (r.severity === "high" ? "[RED PRE-CODE] " : "[AMBER PRE-CODE] ") : r.severity === "high" ? "[HIGH] " : "") + r.title + (r.category === "cihi_harm" ? " [CIHI Harm]" : "") + " (" + x.matches.map(function (m) { return m.label; }).join(", ") + "): if " + (lc1(r.watchFor) || "worsening") + " → " + (r.action || "reassess") + ".";
    }).join("\n");
  }
  var invalidThresholds = function (r) {
    var bad = function (s) { return !parseThreshold(s) && !parseDelta(s); }, out = (r.thresholds || []).concat(r.gatedThresholds || []).filter(bad);
    (r.combos || []).forEach(function (c) { parseCombo(c).forEach(function (g) { g.forEach(function (a) { a.split("&").forEach(function (x) { x = x.trim(); if (looksNumeric.test(x) && bad(x)) out.push(x); }); }); }); });
    return out;
  };

  var api = { VARS: VARS, parseThreshold: parseThreshold, parseDelta: parseDelta, parseCombo: parseCombo, extractValues: extractValues, extractShifts: extractShifts, seriesFromObs: seriesFromObs, ratiosFromSeries: ratiosFromSeries, extractRatios: extractRatios, seriesFromLabs: seriesFromLabs, deltasFromSeries: deltasFromSeries, matchKeyword: matchKeyword, valuesFromObs: valuesFromObs, valuesFromLabs: valuesFromLabs, evaluate: evaluate, ifThenText: ifThenText, invalidThresholds: invalidThresholds };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof document === "undefined") return;

  /* ---------------- banner + editor (browser only) ---------------- */
  var CSS = ".dwb{margin:0 0 8px}.dwb summary{cursor:pointer;display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-weight:600}.dwb summary .sp{flex:1}" +
    ".dwcard>summary{cursor:pointer;list-style:none;line-height:1.25}.dwcard>summary::-webkit-details-marker{display:none}.dwcard>summary::before{content:\"\u25B6 \";font-size:10px;color:#6b7280}.dwcard[open]>summary::before{content:\"\u25BC \"}.dwb>details>summary::before{content:\"\u25B6 \";font-size:10px}.dwb>details[open]>summary::before{content:\"\u25BC \"}" +
    ".dwcard{border:1px solid;border-left-width:5px;border-radius:8px;padding:6px 10px;margin:5px 0;font-size:13px}.dwcard.high{background:#fef2f2;border-color:#fecaca;border-left-color:#dc2626}.dwcard.watch{background:#fffbeb;border-color:#fde68a;border-left-color:#d97706}" +
    ".dwcard.pc .dwnow{font-weight:600;margin:3px 0 2px}.dwcard.pc.high .dwnow{color:#991b1b}.dwcard.pc.watch .dwnow{color:#92400e}.dwcard.pc .dwwf{font-size:12px;color:#475569}" +
    ".dwbadge{display:inline-block;border-radius:10px;padding:0 7px;font-size:11px;font-weight:700;margin-left:6px}.high .dwbadge{background:#dc2626;color:#fff}.watch .dwbadge{background:#d97706;color:#fff}" +
    ".dwcihi{display:inline-block;border:1px solid #cbd5e1;background:#f8fafc;color:#64748b;border-radius:10px;padding:0 6px;font-size:10px;font-weight:600;margin-left:6px;vertical-align:1px}.dwcat{font-size:12px;font-weight:700;color:#475569;margin:12px 0 0;border-top:1px solid #e5e7eb;padding-top:6px}" +
    ".dwss{margin:3px 0}.dwss .dwdrug{display:inline-block;border:1px solid #fca5a5;background:#fff;border-radius:10px;padding:0 7px;font-size:12px;font-weight:600;margin:2px 4px 0 0}.dwss .dwheld{border-style:dashed;color:#92400e}" +
    ".dwcmp{margin:6px 0 2px}.dwcmp summary{cursor:pointer;font-weight:600;font-size:12.5px;color:#7f1d1d}.dwcmp table{border-collapse:collapse;width:100%;margin-top:4px;font-size:12px;background:#fff}.dwcmp th,.dwcmp td{border:1px solid #e5e7eb;padding:3px 6px;vertical-align:top;text-align:left}.dwcmp th{background:#f3f4f6}.dwcmp .hit{background:#fef9c3}" +
    ".dwchip{display:inline-block;border:1px solid #d1d5db;background:#fff;border-radius:10px;padding:0 7px;font-size:11.5px;margin:2px 4px 0 0}" +
    ".dwpill{display:inline-flex;gap:6px;align-items:center;border:1px solid #d1d5db;background:#f3f4f6;color:#6b7280;border-radius:12px;padding:1px 4px 1px 10px;font-size:12px;margin:0 0 8px}" +
    "#dwModal{position:fixed;inset:0;background:rgba(0,0,0,.4);z-index:13;display:flex;align-items:flex-start;justify-content:center;padding:14px;overflow:auto}" +
    "#dwModal .dwbox{background:#fff;border-radius:10px;width:min(760px,100%);padding:12px 14px;box-shadow:0 8px 30px rgba(0,0,0,.3)}#dwModal .dwr{border:1px solid #d1d5db;border-radius:8px;padding:8px;margin:8px 0}#dwModal .dwr.off{opacity:.6}" +
    "#dwModal label{display:block;font-size:12px;color:#4b5563;margin-top:4px}#dwModal input[type=text],#dwModal textarea,#dwModal select{width:100%;box-sizing:border-box;font:inherit;font-size:13px}#dwModal .dwrow{display:flex;gap:8px;align-items:center;flex-wrap:wrap}#dwModal .bad{color:#b91c1c;font-size:11.5px}";
  var T = null, cache = {}, last = null, collapsed = false, W = null;
  /* collapsible cards (js/collapse-state.js): red (HIGH) cards and the banner holding one start open, the rest collapsed; per patient, a manual toggle is kept, a new HIGH card opens itself */
  var cs = root.CS ? root.CS.create() : null;
  function ckey(x) { return "dw:" + (x.rule.id || x.rule.title); }
  function csOpen(k) { return cs ? root.CS.isOpen(cs, k) : true; }
  function openAttr(k) { return csOpen(k) ? " open" : ""; }
  function setOpen(k, v) { if (cs) cs.open[k] = !!v; }
  try { collapsed = localStorage.getItem("tk_decline_watch_collapsed") === "1"; } catch (e) {}
  var host = { patient: function () { return null; }, fhir: null, toast: function () {} };
  var rules = function () { return root.DeclineRules ? root.DeclineRules.getDeclineRules() : []; };
  /* low BP + suspected infection / qSOFA >= 2 / SIRS >= 2 (js/sepsis-watch.js): chart values and the notebook's vitals record / notes feed it */
  function swResult(p, chart) {
    if (!root.SW || !p || p.status === "discharged") return null;
    var r; try { r = root.SW.evaluate(p, { values: chart, fhirVitals: (cache[p.id] && cache[p.id].fv) || null }); } catch (e) { return null; }
    if (!r || !r.flag) return null;
    return { idx: -1, matches: r.reasons.map(function (x) { return { kind: "combo", label: x }; }), sw: r.flag, rule: { id: "sepsis-shock", title: r.flag === "shock" ? "🚨 Possible Septic Shock (SBP < 90)" : "Possible sepsis (low BP + criteria)", enabled: true, severity: "high",
      watchFor: r.flag === "shock" ? "SBP < 90 or MAP < 65, rising lactate, new pressor need, falling urine output" : "SBP falling toward 90, rising lactate, RR / HR climbing, new confusion",
      action: "Lactate, blood cultures x2, antibiotics within 1 h, 30 mL/kg crystalloid if shock, escalate to ICU / outreach; use the + Sepsis / Septic Shock template" } };
  }
  function compute(p) {
    if (!p) return { pid: "", text: "", results: [] };
    var text = (p.admission && p.admission.raw) || "", chart = valuesFromLabs(p.labs), c = cache[p.id], deltas = deltasFromSeries(seriesFromLabs(p.labs)), ratios = ratiosFromSeries(seriesFromLabs(p.labs)), meds = medText(p);
    if (c) {   // FHIR Observations / medications win over pasted labs; the pasted admission note is the fallback
      var o = c.vals; Object.keys(o).forEach(function (k) { chart[k] = o[k]; });
      Object.keys(c.dl || {}).forEach(function (k) { deltas[k] = c.dl[k]; });
      Object.keys(c.rt || {}).forEach(function (k) { ratios[k] = c.rt[k]; });
      if (c.meds) meds = c.meds + "\n" + meds;
    }
    var age = parseFloat(p.age); if (isFinite(age) && age >= 0 && age <= 120) chart.Age = age;
    var results = evaluate(rules(), { text: text, meds: meds, structured: chart, deltas: deltas, ratios: ratios }), sw = swResult(p, chart);
    if (sw) results.unshift(sw);
    ssnmsResults(p, chart, meds).reverse().forEach(function (x) { results.unshift(x); });
    return { pid: p.id, text: text, results: results };
  }
  /* Serotonin syndrome / NMS screens (decline-rules.js evaluateSerotoninSyndrome / evaluateNMS). Text = admission note + latest saved daily note + today's draft; meds = chart meds + pasted list + the Meds tab;
     vitals and CK come from the chart / pasted labs first, the text is the fallback. Returned as result objects the banner draws (x.ssnms carries the culprit meds, findings and suggested tests). */
  function ssnmsResults(p, chart, meds) {
    var DR = root.DeclineRules; if (!DR || !DR.evaluateSerotoninSyndrome || !p || p.status === "discharged") return [];
    var notes = (p.notes || []).slice().sort(function (a, b) { return String(a.date || "") < String(b.date || "") ? 1 : -1; }), adm = p.admission || {},
      text = [adm.raw || "", (notes[0] && notes[0].text) || "", (p.noteDraft && p.noteDraft.text) || ""].filter(Boolean).join("\n"),
      all = [meds || "", (adm.meds || []).map(function (m) { return (m && m.name) || ""; }).join("\n"), adm.medsRaw || ""].filter(Boolean).join("\n"),
      pn = { text: text, meds: all, vitals: { Temp: chart.Temp, HR: chart.HR, SBP: chart.SBP } }, labs = chart.CK != null ? { CK: chart.CK } : null, out = [];
    [DR.evaluateSerotoninSyndrome(pn, labs), DR.evaluateNMS(pn, labs)].forEach(function (r) {
      if (!r || !r.triggered) return; var R = (DR.SSNMS_RULES || {})[r.id] || {};
      out.push({ idx: -1, ssnms: r, matches: r.findings.map(function (f) { return { kind: "combo", label: f }; }),
        rule: { id: r.id + "-alert", title: (r.id === "ss" ? "🧠 " : "🌡 ") + r.title, enabled: true, severity: "high", watchFor: R.watchFor || "", action: R.action || "" } });
    });
    return out;
  }
  /* medication names as text: the notebook's pasted med list (string / array / {raw}) */
  function medText(p) {
    var m = p && (p.meds || p.medications); if (!m) return "";
    if (typeof m === "string") return m;
    if (Array.isArray(m)) return m.map(function (x) { return typeof x === "string" ? x : (x && (x.name || x.text || x.drug || x.med)) || ""; }).join("\n");
    return typeof m === "object" ? String(m.raw || m.text || "") : "";
  }
  /* host.meds(p) may return names or FHIR MedicationRequest / MedicationStatement resources */
  function fhirMedText(list) {
    return (list || []).map(function (x) {
      if (typeof x === "string") return x; if (!x) return "";
      var cc = x.medicationCodeableConcept || {}, mr = x.medicationReference || {};
      return cc.text || ((cc.coding || [])[0] || {}).display || mr.display || x.name || "";
    }).join("\n");
  }
  var GUIDE_TAB = { 1: "Hypoxia / dyspnea", 2: "Hypotension / shock", 3: "Fever / agitation / autonomic", 4: "Airway, neuro & drug crises" };
  /* pre-code rule (category "precode"): RED / AMBER badge, one-line bedside action and a link to the bedside checklist (Watch-ahead tab) */
  function precodeCard(x) {
    var r = x.rule, red = r.severity === "high", g = /^([1-4]):([a-z0-9-]+)$/.exec(r.guide || "");
    var ck = ckey(x); return '<details class="dwcard pc ' + (red ? "high" : "watch") + '"' + openAttr(ck) + ' ontoggle="DW.setOpen(\'' + esc(ck) + '\',this.open)"><summary><b>' + esc(r.title) + '</b><span class="dwbadge">' + (red ? "RED" : "AMBER") + ' · PRE-CODE</span>' +
      (g ? '<button class="sm no-print" style="margin-left:6px" onclick="event.stopPropagation();DW.openGuide(\'' + esc(r.guide) + '\')" title="Open the bedside stabilization checklist: ' + esc(GUIDE_TAB[g[1]]) + '">Bedside checklist</button>' : "") +
      (red && root.ESCUI ? '<button class="sm no-print" style="margin-left:6px" onclick="event.stopPropagation();ESCUI.open(\'ward\')">Ward escalation check</button>' : "") +
      '</summary><div class="dwnow"><b>Now:</b> ' + esc(r.action) + "</div><div>" + x.matches.map(function (m) { return '<span class="dwchip">Matched: ' + esc(m.label) + "</span>"; }).join("") + "</div>" +
      (r.watchFor ? '<div class="dwwf"><b>Watch:</b> ' + esc(r.watchFor) + "</div>" : "") + "</details>";
  }
  /* open the Watch-ahead tab at a guide card (the tab reads localStorage 'tk_watch_guide' on load and on change) */
  function openGuide(g) {
    try { localStorage.setItem("tk_watch_guide", String(g) + "|" + Date.now()); } catch (e) {}
    try { if (typeof root.openTool === "function") { root.openTool("watch"); return; } } catch (e) {}
    try { var P = root.parent; if (P && P !== root && typeof P.TKOpenForNotebook === "function") { var m = P.TKOpenForNotebook(host.patient(), "watch"); if (m) host.toast(m); return; } } catch (e) {}
    host.toast("Open the Watch-ahead tab, then Pre-Code Rapid Response.");
  }
  function cardHtml(x) {
    var r = x.rule; if (r.category === "precode") return precodeCard(x);
    var cp = root.CIHI ? root.CIHI.rulePill(r) : "", sn = x.ssnms;
    var ck = ckey(x); return '<details class="dwcard ' + (r.severity === "high" ? "high" : "watch") + '"' + openAttr(ck) + ' ontoggle="DW.setOpen(\'' + esc(ck) + '\',this.open)"><summary><b>' + esc(r.title) + '</b><span class="dwbadge">' + (r.severity === "high" ? "HIGH" : "WATCH") + "</span>" + (cp || (r.category === "cihi_harm" ? '<span class="dwcihi" title="CIHI Harm Prevention">CIHI Harm</span>' : "")) + (r.severity === "high" && root.ESCUI ? '<button class="sm no-print" style="margin-left:6px" onclick="event.stopPropagation();ESCUI.open(\'ward\')" title="Open the Ward Escalation / Transfer Check">Ward escalation check</button>' : "") + "</summary><div>" +
      x.matches.map(function (m) { return '<span class="dwchip">Matched: ' + esc(m.label) + "</span>"; }).join("") + "</div>" +
      (sn ? ssnmsExtra(sn, "before") : "") + (r.watchFor ? "<div><b>Watch:</b> " + esc(r.watchFor) + "</div>" : "") + (r.action ? "<div><b>Action:</b> " + esc(r.action) + "</div>" : "") + (sn ? ssnmsExtra(sn, "after") : "") + "</details>";
  }
  var cmpOpen = false;
  function ssnmsExtra(sn, where) {
    var DR = root.DeclineRules;
    if (where === "before") return '<div class="dwss"><b>Culprit medications detected:</b> ' + sn.culprits.map(function (m) { return '<span class="dwdrug' + (m.held ? " dwheld" : "") + '">' + esc(m.drug.charAt(0).toUpperCase() + m.drug.slice(1)) + (m.held ? " (held / missed)" : "") + "</span>"; }).join("") +
      '<div style="font-size:12px;color:#7f1d1d">Triggered because: ' + esc(sn.why) + (sn.pathway ? " [" + esc(sn.pathway) + "]" : "") + "</div></div>";
    var rows = (DR && DR.SSNMS_COMPARE) || [], isSs = sn.id === "ss";
    return (sn.suggestTests && sn.suggestTests.length ? '<div class="dwss"><b>Suggested test:</b> ' + sn.suggestTests.map(esc).join(", ") + ' <span class="mut">(no recent CK found; tick it under Suggested tests &amp; workup to add it to Tests to review and the daily note)</span></div>' : "") +
      '<details class="dwcmp" ' + (cmpOpen ? "open" : "") + ' ontoggle="DW.setCmp(this.open)"><summary>SS vs. NMS Bedside Differentiator</summary><table><tr><th></th><th' + (isSs ? ' class="hit"' : "") + '>Serotonin syndrome (SS)</th><th' + (isSs ? "" : ' class="hit"') + ">Neuroleptic malignant syndrome (NMS)</th></tr>" +
      rows.map(function (r) { return "<tr><th>" + esc(r.k) + "</th><td" + (isSs ? ' class="hit"' : "") + ">" + esc(r.ss) + "</td><td" + (isSs ? "" : ' class="hit"') + ">" + esc(r.nms) + "</td></tr>"; }).join("") + "</table></details>";
  }
  function html(p) {
    var cur = last && p && last.pid === p.id && last.text === ((p.admission && p.admission.raw) || "") ? last : (last = compute(p)), res = cur.results;
    if (!p) return "";
    if (!res.length) return '<div id="dwBanner"><span class="dwpill no-print">24h Watch: None triggered <button class="sm" onclick="DW.openEditor()">⚙ Rules</button></span></div>';
    var high = res.filter(function (x) { return x.rule.severity === "high"; }).length;
    if (cs) root.CS.sync(cs, p.id, res.map(function (x) { return { key: ckey(x), sec: "dw:banner", red: x.rule.severity === "high" }; }));
    return '<div id="dwBanner" class="dwb"><details' + openAttr("dw:banner") + ' ontoggle="DW.setOpen(\'dw:banner\',this.open);DW.setCollapsed(!this.open)"><summary><span style="color:' + (high ? "#991b1b" : "#92400e") + '">⚠ 24h Watch-Out (' + res.length + ")</span><span class=\"sp\"></span>" +
      '<button class="sm no-print" onclick="event.preventDefault();DW.expandAll(true)" title="Open every card">Expand all</button><button class="sm no-print" onclick="event.preventDefault();DW.expandAll(false)" title="Close every card">Collapse all</button><button class="sm no-print" onclick="event.preventDefault();DW.copy()">Copy If/Then for Sign-Out</button><button class="sm no-print" onclick="event.preventDefault();DW.openEditor()">⚙ Rules</button></summary>' + res.map(cardHtml).join("") + "</details></div>";
  }
  function paint() { var el = document.getElementById("dwBanner"), p = host.patient(); if (el && p) { el.outerHTML = html(p); } }
  function run() {
    var p = host.patient(); last = compute(p); paint(); fire(); if (!p || !host.fhir) return;
    var c = cache[p.id]; if (c && Date.now() - c.at < 60000) return;
    Promise.all([Promise.resolve(host.fhir(p)), host.meds ? Promise.resolve(host.meds(p)).catch(function () { return null; }) : null]).then(function (res) {
      var obs = res[0], ml = res[1]; if (!obs && !ml) return; cache[p.id] = { at: Date.now(), fv: root.RW && root.RW.vitalsFromObs ? root.RW.vitalsFromObs(obs, Date.now()) : null, vals: valuesFromObs(obs), dl: deltasFromSeries(seriesFromObs(obs)), rt: ratiosFromSeries(seriesFromObs(obs)), meds: fhirMedText(ml) }; if (host.patient() === p) { last = compute(p); paint(); fire(); if (host.changed) host.changed(); } }).catch(function () {});
  }
  /* tells other code on this page (the Warnings window sender) that the watch-outs were recomputed; no markup is touched */
  function fire() { try { root.dispatchEvent(new root.CustomEvent("tk-dw-updated")); } catch (e) {} }
  function current(p) { return last && p && last.pid === p.id && last.text === ((p.admission && p.admission.raw) || "") ? last : (last = compute(p)); }
  /* the same cards as html(), as plain data for the separate Warnings window (js/assist-popout.js draws them there; nothing is drawn on the notebook page) */
  function popData(p) {
    if (!p) return [];
    var DR = root.DeclineRules, rows = (DR && DR.SSNMS_COMPARE) || [];
    return current(p).results.map(function (x) {
      var r = x.rule, pre = r.category === "precode", red = r.severity === "high", g = /^([1-4]):([a-z0-9-]+)$/.exec(r.guide || ""), sn = x.ssnms, cp = !pre && root.CIHI ? root.CIHI.rulePill(r) : "";
      var o = { key: ckey(x), id: r.id || "", title: r.title, sev: red ? "high" : "watch", pre: pre, badge: pre ? (red ? "RED" : "AMBER") + " \u00B7 PRE-CODE" : red ? "HIGH" : "WATCH",
        cihi: cp || (!pre && r.category === "cihi_harm" ? '<span class="dwcihi" title="CIHI Harm Prevention">CIHI Harm</span>' : ""),
        matches: x.matches.map(function (m) { return m.label; }), watchFor: r.watchFor || "", action: r.action || "", guide: g ? r.guide : "", guideLabel: g ? GUIDE_TAB[g[1]] : "", esc: red && !!root.ESCUI };
      if (sn) o.ss = { isSs: sn.id === "ss", why: sn.why || "", pathway: sn.pathway || "", culprits: (sn.culprits || []).map(function (m) { return { name: m.drug, held: !!m.held }; }), tests: sn.suggestTests || [], cmp: rows.map(function (q) { return { k: q.k, ss: q.ss, nms: q.nms }; }) };
      return o;
    });
  }
  function refresh(delay) { clearTimeout(T); T = setTimeout(run, delay == null ? 300 : delay); }
  function copy() {
    var t = ifThenText((last && last.results) || []); if (!t) { host.toast("Nothing to copy."); return; }
    var done = function () { host.toast("If/Then watch-outs copied."); };
    try { navigator.clipboard.writeText(t).then(done, function () { fb(t); done(); }); } catch (e) { fb(t); done(); }
  }
  function fb(t) { var ta = document.createElement("textarea"); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); } catch (e) {} ta.remove(); }
  function setCollapsed(v) { collapsed = !!v; try { localStorage.setItem("tk_decline_watch_collapsed", v ? "1" : "0"); } catch (e) {} }

  /* ---- rules editor modal ---- */
  function ruleHtml(r, i) {
    var bad = invalidThresholds(r), DR = root.DeclineRules, custom = !(DR && DR.isDefaultId(r.id));
    return '<div class="dwr' + (r.enabled ? "" : " off") + '" data-i="' + i + '"><div class="dwrow"><label style="display:inline-flex;gap:4px;align-items:center;margin:0"><input type="checkbox" data-f="enabled" ' + (r.enabled ? "checked" : "") + "> Enabled</label>" +
      '<select data-f="severity" style="width:auto"><option value="high"' + (r.severity === "high" ? " selected" : "") + '>High (red)</option><option value="watch"' + (r.severity === "watch" ? " selected" : "") + ">Watch (amber)</option></select>" +
      (custom ? '<button class="sm" data-act="del" style="margin-left:auto">Delete</button>' : '<span class="mut" style="margin-left:auto;font-size:11px">built-in (can be turned off)</span>') + "</div>" +
      '<label>Title<input type="text" data-f="title" value="' + esc(r.title) + '"></label>' +
      '<label>Keywords (comma-separated, whole words / phrases in the admission note)<input type="text" data-f="keywords" value="' + esc((r.keywords || []).join(", ")) + '"></label>' +
      '<label>Thresholds (comma-separated, e.g. SBP &lt; 100, Na &lt; 125; vitals/labs: ' + esc(Object.keys(VARS).join(", ")) + ')<input type="text" data-f="thresholds" value="' + esc((r.thresholds || []).join(", ")) + '"></label><div class="bad" data-bad>' + (bad.length ? "Not understood (ignored): " + esc(bad.join(", ")) : "") + "</div>" +
      '<label>Category<select data-f="category"><option value=""' + (r.category ? "" : " selected") + '>None</option><option value="cihi_harm"' + (r.category === "cihi_harm" ? " selected" : "") + ">CIHI Harm Prevention</option></select></label>" +
      '<label>Context keywords (comma-separated; e.g. drug names. The "only when present" thresholds below fire only if one is in the note / meds)<input type="text" data-f="gate" value="' + esc((r.gate || []).join(", ")) + '"></label>' +
      '<label>Thresholds that need a context keyword (comma-separated, e.g. K &lt; 3.5, Mg &lt; 0.70, Cr rise &gt;= 26.5)<input type="text" data-f="gatedThresholds" value="' + esc((r.gatedThresholds || []).join(", ")) + '"></label>' +
      '<label>Keyword combinations (one per line: <code>a | b + c | d</code> = (a or b) AND (c or d); an item can be a threshold, e.g. Age &gt;= 75)<textarea rows="2" data-f="combos">' + esc((r.combos || []).join("\n")) + "</textarea></label>" +
      '<label>Watch for<textarea rows="2" data-f="watchFor">' + esc(r.watchFor) + '</textarea></label><label>Action<textarea rows="2" data-f="action">' + esc(r.action) + "</textarea></label></div>";
  }
  function editorBody() {
    return '<div class="dwrow"><b style="flex:1;font-size:15px">⚙ 24h Watch rules</b><button data-act="x" title="Close without saving">✕</button></div>' +
      '<div class="mut" style="font-size:12px">Rules run on the pasted admission note and the chart / pasted labs. Edits apply when you press Save. Decision support only: check local protocols.</div>' +
      (function () { var seen = false; return W.map(function (r, i) { var h = ""; if (r.category === "cihi_harm" && !seen) { seen = true; h = '<div class="dwcat">CIHI Harm Prevention</div>'; } return h + ruleHtml(r, i); }).join(""); })() +
      '<div class="dwrow"><button data-act="add">+ Add New Rule</button><button data-act="export">Export JSON</button><label style="display:inline-flex;margin:0">Import JSON <input type="file" accept=".json,application/json" data-act="import" style="width:auto"></label><button data-act="reset">Reset to Defaults</button><span style="flex:1"></span><button data-act="x">Cancel</button><button class="pri" data-act="save">Save</button></div><div class="mut" id="dwMsg" style="font-size:12px;margin-top:4px"></div>';
  }
  function closeEditor() { var m = document.getElementById("dwModal"); if (m) m.remove(); W = null; document.removeEventListener("keydown", escKey, true); }
  function escKey(e) { if (e.key === "Escape") { e.stopPropagation(); closeEditor(); } }
  function openEditor() {
    if (document.getElementById("dwModal")) return; var DR = root.DeclineRules; if (!DR) return;
    if (!document.getElementById("dwCss")) { var st = document.createElement("style"); st.id = "dwCss"; st.textContent = CSS; document.head.appendChild(st); }
    W = JSON.parse(JSON.stringify(rules()));
    var m = document.createElement("div"); m.id = "dwModal"; m.innerHTML = '<div class="dwbox">' + editorBody() + "</div>"; document.body.appendChild(m);
    document.addEventListener("keydown", escKey, true);
    var box = m.firstChild, msg = function (t) { var e = document.getElementById("dwMsg"); if (e) e.textContent = t; }, redraw = function () { box.innerHTML = editorBody(); };
    m.addEventListener("mousedown", function (e) { if (e.target === m) closeEditor(); });
    var edit = function (e) {
      var row = e.target.closest && e.target.closest(".dwr"), f = e.target.dataset && e.target.dataset.f; if (!row || !f) return; var r = W[+row.dataset.i];
      if (f === "enabled") { r.enabled = e.target.checked; row.classList.toggle("off", !r.enabled); }
      else if (f === "combos") { r.combos = e.target.value.split(/\n/).map(function (x) { return x.trim(); }).filter(Boolean); var bc = invalidThresholds(r), ec = row.querySelector("[data-bad]"); ec.textContent = bc.length ? "Not understood (ignored): " + bc.join(", ") : ""; }
      else if (f === "keywords" || f === "thresholds" || f === "gate" || f === "gatedThresholds") { r[f] = e.target.value.split(",").map(function (x) { return x.trim(); }).filter(Boolean); if (f === "thresholds" || f === "gatedThresholds") { var b = invalidThresholds(r), el = row.querySelector("[data-bad]"); el.textContent = b.length ? "Not understood (ignored): " + b.join(", ") : ""; } }
      else r[f] = e.target.value;
    };
    box.addEventListener("input", edit); box.addEventListener("change", function (e) { if (e.target.dataset.act === "import") return; edit(e); });
    box.addEventListener("change", function (e) {
      if (e.target.dataset.act !== "import") return; var f = e.target.files[0]; if (!f) return; var rd = new FileReader();
      rd.onload = function () { var r = DR.parseImport(rd.result); if (!r.ok) { msg(r.error); return; } if (!confirm("Replace the " + W.length + " rules in the editor with the " + r.rules.length + " in the file? (Nothing is saved until you press Save.)")) return; W = r.rules; redraw(); msg("Imported " + W.length + " rules. Press Save to keep them."); };
      rd.readAsText(f); e.target.value = "";
    });
    box.addEventListener("click", function (e) {
      var a = e.target.dataset && e.target.dataset.act; if (!a || a === "import") return;
      if (a === "x") closeEditor();
      else if (a === "add") { W.push(DR.sanitizeRule({ id: "custom-" + Date.now().toString(36), title: "New rule", severity: "watch", keywords: [], thresholds: [], watchFor: "", action: "" }, W.length)); redraw(); var rs = box.querySelectorAll(".dwr"), l = rs[rs.length - 1]; if (l) { l.scrollIntoView({ block: "center" }); var t = l.querySelector('[data-f="title"]'); t.focus(); t.select(); } }
      else if (a === "del") { var i = +e.target.closest(".dwr").dataset.i; W.splice(i, 1); redraw(); }
      else if (a === "export") { var blob = new Blob([DR.exportJson(W)], { type: "application/json" }), l2 = document.createElement("a"); l2.href = URL.createObjectURL(blob); l2.download = "decline-watch-rules.json"; l2.click(); setTimeout(function () { URL.revokeObjectURL(l2.href); }, 2000); }
      else if (a === "reset") { if (!confirm("Reset to the " + DR.DEFAULT_DECLINE_RULES.length + " default rules? Your custom rules and edits will be lost (after you press Save).")) return; W = JSON.parse(JSON.stringify(DR.DEFAULT_DECLINE_RULES)); redraw(); msg("Defaults loaded. Press Save to keep them."); }
      else if (a === "save") { var r2 = DR.saveDeclineRules(W); if (!r2.ok) { msg(r2.error); return; } closeEditor(); last = null; refresh(0); if (host.changed) host.changed(); host.toast("Watch rules saved (" + r2.rules.length + ")."); }
    });
  }
  function attach(h) { host = Object.assign(host, h || {}); if (!document.getElementById("dwCss")) { var st = document.createElement("style"); st.id = "dwCss"; st.textContent = CSS; document.head.appendChild(st); } }
  Object.assign(api, { popData: popData, ifThen: function (p) { return p ? ifThenText(current(p).results) : ""; }, css: function () { return CSS; }, results: function (p) { return compute(p).results; }, ssnms: function (p) { return compute(p).results.filter(function (x) { return x.ssnms; }).map(function (x) { return x.ssnms; }); }, setCmp: function (v) { cmpOpen = !!v; }, attach: attach, html: html, refresh: refresh, copy: copy, openEditor: openEditor, setCollapsed: setCollapsed, setOpen: setOpen, expandAll: function (v) { if (!cs || !last) return; root.CS.setAll(cs, ["dw:banner"].concat(last.results.map(ckey)), v); paint(); }, openGuide: openGuide, closeEditor: closeEditor });
  root.DW = api;
})(typeof window !== "undefined" ? window : globalThis);
