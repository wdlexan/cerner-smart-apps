/* Sepsis / septic shock screen + inline vitals reader. Classic script (no DOM): window.SW + module.exports.
 *   parseVitals(text)          -> {t,hr,sbp,dbp,map,rr,spo2,o2:{on,flow,device}} from pasted text ("BP 84/48", "SBP 84", "MAP 58", "T 36.4", "SpO2 94% on RA"); the LAST mention of each wins
 *   record(p, text, src)       -> stores the readings on p.vitals (structured record the Latest Vital Signs strip shows); true when something changed
 *   gather(p, o)               -> best vitals: chart (o.fhirVitals from RW.vitalsFromObs) first, then p.vitals, then the notes
 *   infection(p, o)            -> reasons a bacterial infection is suspected (diagnosis wording, antibiotic orders)
 *   assess(i)                  -> { flag:'shock'|'sepsis'|null, qsofa, sirs, lowBp, reasons[] } from plain numbers (shared with tools/dx/dx.js)
 *   evaluate(p, o)             -> gather + infection + assess for one patient
 * Unverified decision support (qSOFA / SIRS / SBP cut-offs as asked); check local protocols. */
(function (root, factory) { var api = factory(); if (typeof module === "object" && module.exports) module.exports = api; else root.SW = api; })(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var NEG = /\b(?:no|not|without|denies|denied|negative for|ruled out|rule out|r\/o|history of|hx of|h\/o|prior|previous|remote|resolved|nil)\b[^.\n;]{0,28}$/i;
  var INF_RE = /\b(?:sepsis|septic|bacter[a]?emia|pneumonia|CAP|HAP|VAP|aspiration pneumonia|UTI|urosepsis|urinary tract infection|pyelonephritis|cystitis|cellulitis|erysipelas|abscess|empyema|endocarditis|meningitis|osteomyelitis|diverticulitis|peritonitis|cholangitis|cholecystitis|necrotizing|fasciitis|C\.? ?diff(?:icile)?|infection|infected|infectious)\b/gi;
  var ABX_RE = /\b(?:piperacillin|tazobactam|pip[- ]?tazo|ceftriaxone|cefazolin|cefepime|ceftazidime|cefuroxime|cephalexin|vancomycin|meropenem|ertapenem|imipenem|azithromycin|clarithromycin|doxycycline|levofloxacin|ciprofloxacin|moxifloxacin|metronidazole|amoxicillin|amox[- ]clav|clavulanate|ampicillin|cloxacillin|cloxacilin|clindamycin|linezolid|gentamicin|tobramycin|amikacin|nitrofurantoin|trimethoprim|sulfamethoxazole|cotrimoxazole|TMP[- ]?SMX|daptomycin|acyclovir)\b/i;
  var MENT_RE = /\b(?:confus\w*|delirium|delirious|disorient\w*|altered mental(?: status)?|\bAMS\b|encephalopath\w*|obtunded|lethargic|new agitation|GCS\s*(?:1[0-4]|[3-9])\b)/gi;

  function num(x) { var v = parseFloat(x); return isFinite(v) ? v : null; }
  function lastMatch(t, re) { var g = new RegExp(re.source, re.flags.indexOf("g") >= 0 ? re.flags : re.flags + "g"), m, best = null; while ((m = g.exec(t))) { best = m; if (m[0].length === 0) g.lastIndex++; } return best; }

  function parseVitals(text) {
    var t = String(text || ""), o = {}, m;
    m = lastMatch(t, /(?:\bT(?:emp(?:erature)?|max)?|\bT\s*max)\s*[:=]?(?:\s*(?:of|is|was|at|~))?\s*(3[4-9](?:\.\d)?|4[0-2](?:\.\d)?)\s*(?:°\s*C|C\b|°)?(?!\d|\s*(?:%|L\b|mg|kg|mmol))/i); if (m) o.t = num(m[1]);
    m = lastMatch(t, /\b(?:HR|heart rate|pulse(?: rate)?)\s*[:=]?(?:\s*(?:of|is|was|at|~))?\s*(\d{2,3})\b/i); if (m) o.hr = num(m[1]);
    else { m = lastMatch(t, /(?<![A-Za-z0-9])P\s*[:=]?\s*(\d{2,3})\b(?![.\d]*\s*(?:%|mg|mmol|mmHg|\/(?!\s*min)))/); if (m && num(m[1]) >= 20 && num(m[1]) <= 250) o.hr = num(m[1]); }
    m = lastMatch(t, /\b(?:BP|blood pressure)\s*[:=]?(?:\s*(?:of|is|was|at|~))?\s*(\d{2,3})\s*\/\s*(\d{2,3})/i); if (m) { o.sbp = num(m[1]); o.dbp = num(m[2]); }
    var s = lastMatch(t, /\bSBP\s*[:=]?\s*(?:<|≤|~|of|to)?\s*(\d{2,3})\b(?!\s*\/)/i); if (s && (!m || s.index > m.index)) { o.sbp = num(s[1]); delete o.dbp; }
    m = lastMatch(t, /\bMAP\s*[:=]?\s*(?:<|≤|~|of|to)?\s*(\d{2,3})\b/i); if (m) o.map = num(m[1]);
    else if (o.sbp != null && o.dbp != null) o.map = Math.round((o.sbp + 2 * o.dbp) / 3);
    m = lastMatch(t, /\b(?:RR|resp(?:iratory)? rate)\s*[:=]?(?:\s*(?:of|is|was|at|~))?\s*(\d{1,2})\b/i); if (m) o.rr = num(m[1]);
    m = lastMatch(t, /\b(?:SpO2|SaO2|O2 sats?|sats?|oxygen saturation)\s*[:=]?\s*(\d{2,3})\s*%?(?:\s*(?:on|@|with)\s*(\d+(?:\.\d+)?\s*L(?:\/min)?(?:\s*(?:NP|NC|nasal prongs?|nasal cannula|O2))?|room air|RA\b|\d{2}\s*%\s*(?:venturi|venti\w*|face ?mask)[^.\n;,]*|(?:high[- ]flow|HFNC|BiPAP|CPAP|NRB|non-rebreather|venturi|face ?mask)[^.\n;,]*))?/i);
    if (m) { o.spo2 = num(m[1]); if (m[2]) { if (/^(?:room air|RA)$/i.test(m[2].trim())) o.o2 = { on: false, flow: null, device: "" }; else { var f = m[2].match(/(\d+(?:\.\d+)?)\s*L/i); o.o2 = { on: true, flow: f ? +f[1] : null, device: m[2].replace(/^\d+(?:\.\d+)?\s*L(?:\/min)?\s*/i, "").trim() }; } } }
    return o;
  }
  var KEYS = ["t", "hr", "sbp", "dbp", "map", "rr", "spo2"];
  function any(v) { return KEYS.some(function (k) { return v[k] != null; }) || !!v.o2; }
  function record(p, text, src) {
    if (!p) return false; var v = parseVitals(text); if (!any(v)) return false;
    var cur = p.vitals || {}, next = Object.assign({}, cur), ch = false;
    KEYS.forEach(function (k) { if (v[k] != null && v[k] !== cur[k]) { next[k] = v[k]; ch = true; } });
    if (v.sbp != null && v.dbp == null && cur.dbp != null && v.sbp !== cur.sbp) { delete next.dbp; if (v.map == null) delete next.map; }
    if (v.o2 && JSON.stringify(v.o2) !== JSON.stringify(cur.o2)) { next.o2 = v.o2; ch = true; }
    if (ch) { next.src = src || "note"; next.at = new Date().toISOString(); p.vitals = next; }
    return ch;
  }
  function noteTexts(p) { var a = (p && p.admission) || {}, d = (p && p.noteDraft) || {}, ns = (p && p.notes) || [], last = ns.length ? ns[ns.length - 1] : null;
    return { draft: d.text || "", last: (last && last.text) || "", admission: a.raw || "" }; }
  /* chart first, then the structured record, then whatever the notes say (draft > last note > admission note) */
  function gather(p, o) {
    o = o || {}; var out = {}, src = {}, take = function (v, name) { if (!v) return; KEYS.forEach(function (k) { if (out[k] == null && v[k] != null) { out[k] = v[k]; src[k] = name; } }); if (!out.o2 && v.o2) { out.o2 = v.o2; src.o2 = name; } };
    var f = o.fhirVitals; if (f) take({ t: f.tmax, hr: f.hr, sbp: f.sbp, dbp: f.dbp, rr: f.rr, spo2: f.spo2, o2: f.o2 }, "chart");
    take(p && p.vitals, "record"); var tx = noteTexts(p); ["draft", "last", "admission"].forEach(function (k) { take(parseVitals(tx[k]), "note"); });
    if (out.map == null && out.sbp != null && out.dbp != null) out.map = Math.round((out.sbp + 2 * out.dbp) / 3);
    out.source = src.sbp || src.hr || src.rr || src.t || ""; return out;
  }
  function hits(text, re) { var t = String(text || ""), g = new RegExp(re.source, re.flags.indexOf("g") >= 0 ? re.flags : re.flags + "g"), m, out = []; while ((m = g.exec(t))) { if (!NEG.test(t.slice(Math.max(0, m.index - 40), m.index))) out.push(m[0]); if (m[0].length === 0) g.lastIndex++; } return out; }
  function infection(p, o) {
    o = o || {}; var a = (p && p.admission) || {}, why = [], tx = noteTexts(p);
    var probs = (a.problems || []).filter(function (x) { return x && x.text && x.status !== "Resolved"; }).map(function (x) { return x.text + " " + (x.plan || ""); }).join("\n");
    var dx = hits([probs, p && p.reason, a.oneLiner, a.summary, tx.draft, tx.last, tx.admission, o.extraText].join("\n"), INF_RE);
    if (dx.length) why.push("infection / diagnosis: " + dx[0].toLowerCase());
    var abx = []; ((p && p.abx) || []).forEach(function (x) { if (x && x.drug && !x.stopped) abx.push(x.drug); });
    (a.meds || []).forEach(function (m) { if (m && m.name && ABX_RE.test(m.name) && !/home|pre-?admission/i.test(m.group || "") && !/stop|discontinu|hold|held/i.test((m.dc || "") + " " + (m.group || ""))) abx.push(m.name); });
    (o.medNames || []).forEach(function (n) { if (ABX_RE.test(n)) abx.push(n); });
    if (abx.length) why.push("antibiotic order: " + abx[0]);
    return why;
  }
  function mentation(p, o) { var tx = noteTexts(p), t = [tx.draft, tx.last, tx.admission, o && o.extraText].join("\n"); return hits(t, MENT_RE).length > 0; }
  function wbcOf(p, o) { if (o && o.wbc != null) return o.wbc; var tx = noteTexts(p), m = lastMatch([tx.draft, tx.last, tx.admission].join("\n"), /\bWBC\s*[:=]?\s*(\d{1,2}(?:\.\d)?)\b/i); return m ? num(m[1]) : null; }

  /* i: {sbp,map,rr,hr,temp,wbc,mentation:bool,infection:[reasons]|bool,pressors:bool} */
  function assess(i) {
    i = i || {}; var inf = Array.isArray(i.infection) ? i.infection : (i.infection ? ["suspected infection"] : []), has = function (v) { return v != null && isFinite(v); };
    var sbpLow = has(i.sbp) && i.sbp <= 100, shockBp = (has(i.sbp) && i.sbp < 90) || (has(i.map) && i.map < 65), lowBp = sbpLow || (has(i.map) && i.map < 65);
    var q = [], s = [];
    if (sbpLow) q.push("SBP " + i.sbp); if (has(i.rr) && i.rr >= 22) q.push("RR " + i.rr); if (i.mentation) q.push("altered mentation");
    if (has(i.temp) && (i.temp > 38 || i.temp < 36)) s.push("T " + i.temp); if (has(i.hr) && i.hr > 90) s.push("HR " + i.hr); if (has(i.rr) && i.rr > 20) s.push("RR " + i.rr); if (has(i.wbc) && (i.wbc > 12 || i.wbc < 4)) s.push("WBC " + i.wbc);
    var reasons = [], bp = has(i.sbp) ? "SBP " + i.sbp + (has(i.map) ? " / MAP " + i.map : "") : "MAP " + i.map;
    var flag = null;
    if (lowBp) {
      if (inf.length) reasons.push(bp + " with " + inf[0]);
      if (q.length >= 2) reasons.push("qSOFA " + q.length + " (" + q.join(", ") + ")");
      if (s.length >= 2 && inf.length) reasons.push("SIRS " + s.length + " (" + s.join(", ") + ") + suspected infection");
      if (reasons.length) flag = shockBp && inf.length ? "shock" : "sepsis";
    }
    return { flag: flag, shock: flag === "shock", lowBp: lowBp, qsofa: q.length, qsofaWhy: q, sirs: s.length, sirsWhy: s, reasons: reasons, infection: inf, bp: bp };
  }
  function evaluate(p, o) {
    o = o || {}; var v = gather(p, o), inf = infection(p, o), vals = o.values || {};
    var wbc = vals.WBC != null ? vals.WBC : wbcOf(p, o), r = assess({ sbp: v.sbp != null ? v.sbp : vals.SBP, map: v.map != null ? v.map : vals.MAP, rr: v.rr, hr: v.hr, temp: v.t, wbc: wbc, mentation: mentation(p, o), infection: inf });
    r.vitals = v; r.wbc = wbc; return r;
  }
  var CHIP = "🚨 Possible Septic Shock (SBP < 90) — + Sepsis Template";
  return { parseVitals: parseVitals, record: record, gather: gather, infection: infection, mentation: mentation, assess: assess, evaluate: evaluate, INF_RE: INF_RE, ABX_RE: ABX_RE, MENT_RE: MENT_RE, NEG: NEG, CHIP: CHIP };
});
