/* TKLabHandoff: structured lab / blood-gas hand-off from the Rounding notebook (admission note, daily notes, Labs list) and the chart's FHIR Observations
   into the Acid-base (`acidbase`) and Electrolytes (`lytes`) tabs. Classic script, no DOM, window.TKLabHandoff + module.exports.
   - Data priority (CLAUDE.md): live cached FHIR Observations first, then the notebook's Labs list, then regex parsing of the pasted note text. Values missing everywhere stay absent
     (the tab leaves the box empty), nothing is guessed.
   - The blood gas (pH, pCO2, HCO3) is atomic: all three come from ONE source / sample (the first source that has a pH or pCO2), so a venous gas is never mixed with another day's HCO3.
   - Text parsing tolerates inline units ("pH 7.14, pCO2 24 mmHg, HCO3 9 mmol/L", "Cr 1.8 mg/dL", "Mg 0.45", "iCa 1.02") and converts to the tools' units (mmHg, mmol/L, g/L, umol/L).
   - The result travels as URL query + HT_JUMP_TO postMessage (js/deeplink.js, params) and localStorage tk_active_acid_base_inputs / tk_active_lytes_inputs ({ts, values}, 10 min, read once by the tab).
   Unverified decision support; check values against the chart. */
(function (root) {
  "use strict";
  var UNIT = "mmHg|kPa|mmol\\/L|mEq\\/L|mg\\/dL|g\\/L|g\\/dL|[uµμ]mol\\/L|mL\\/min(?:\\/1\\.73\\s*m[2²])?";
  var TAIL = new RegExp("^\\s*(?:[:=]|\\b(?:of|is|was|at|now)\\b)?\\s*[~≈]?\\s*(\\d+(?:\\.\\d+)?)\\s*(" + UNIT + ")?", "i");
  var AFTER_DOSE = /^\s*(?:g\b|gm\b|mg\b|mmol\b(?!\/)|meq\b(?!\/)|units?\b|ml\b|iv\b|po\b|sc\b|sq\b|im\b|bid\b|tid\b|qid\b|prn\b|daily\b|qd\b|q\s*\d+\s*h\b)/i;     // "Mg 2 g IV", "K 40 mmol PO": an order, not a result
  var ORDER_PRE = /\b(?:give|giving|replace|replete|repleting|order|ordered|start|add|bolus|infuse|infusing|dose|supplement)\s*$/i;
  var URINE_PRE = /(?:urine|urinary|\bu|\bur)\s*$/i;

  function conv(k, v, unit) {
    var u = String(unit || "").toLowerCase().replace("µ", "u").replace("μ", "u");
    switch (k) {
      case "pco2": return u === "kpa" || (!u && v <= 12) ? v * 7.50062 : v;
      case "alb": return u === "g/dl" || (!u && v < 10) ? v * 10 : v;
      case "lactate": return u === "mg/dl" ? v * 0.111 : v;
      case "glucose": return u === "mg/dl" || (!u && v > 40) ? v / 18.016 : v;
      case "mg": return u === "mg/dl" ? v * 0.4114 : u === "meq/l" ? v / 2 : v;
      case "po4": return u === "mg/dl" ? v * 0.3229 : v;
      case "ca": return u === "mg/dl" || (!u && v > 5 && v < 20) ? v / 4.008 : u === "meq/l" ? v / 2 : v;
      case "ica": return u === "mg/dl" ? v / 4.008 : v;
      case "cr": return u === "mg/dl" || (!u && v < 20) ? v * 88.4 : v;
      default: return v;
    }
  }
  var RND = { ph: 2, pco2: 1, lactate: 1, glucose: 1, k: 1, mg: 2, po4: 2, ca: 2, ica: 2, alb: 0, cr: 0, egfr: 0, na: 0, cl: 0, hco3: 1 };
  function rnd(k, v) { var d = RND[k] != null ? RND[k] : 2, f = Math.pow(10, d); return Math.round(v * f) / f; }
  /* name pattern, plausible range after conversion (rejects ordering text, tumour markers, urine values that slip through) */
  var DEFS = [
    { k: "ica", re: /\b(?:ioni[sz]ed|ion\.?)\s*(?:ca|calcium)\b|\bi\s?ca\b|\bcalcium,?\s*(?:ionised|ionized)\b|\bca\s*\(?\s*(?:ionised|ionized|ion)\b\)?/gi, lo: 0.4, hi: 2.2 },     // first: its name is masked so the total-Ca pattern cannot reuse it
    { k: "ph", re: /\bph\b/gi, lo: 6.8, hi: 7.8, urine: true },
    { k: "pco2", re: /\bp[av]?\s?co(?:2|₂)\b/gi, lo: 10, hi: 150 },
    { k: "hco3", re: /\b(?:hco3|hco₃|bicarb(?:onate)?)\b-?/gi, lo: 3, hi: 60 },
    { k: "na", re: /\b(?:na|sodium)\b\+?/gi, lo: 100, hi: 190, urine: true },
    { k: "cl", re: /\b(?:cl|chloride)\b-?/gi, lo: 60, hi: 140, urine: true },
    { k: "k", re: /\b(?:k|potassium)\b\+?/gi, lo: 1.2, hi: 9.5, urine: true },
    { k: "alb", re: /\b(?:albumin|alb)\b/gi, lo: 5, hi: 60 },
    { k: "lactate", re: /\b(?:lactate|lactic acid|lact)\b/gi, lo: 0.2, hi: 35 },
    { k: "glucose", re: /\b(?:glucose|gluc|bg|cbg|blood sugar)\b/gi, lo: 1, hi: 80, urine: true },
    { k: "mg", re: /\b(?:[Mm]agnesium|[Mm]ag|Mg|MG)\b/g, lo: 0.1, hi: 4, mg: true },       // case-sensitive: lower-case "mg" is a unit; see magOk
    { k: "po4", re: /\b(?:po4|po₄|phos(?:phate|phorus)?)\b/gi, lo: 0.1, hi: 6 },
    { k: "ca", re: /\b(?:ca|calcium)\b/gi, lo: 0.8, hi: 4.5, corrSkip: true },
    { k: "cr", re: /\b(?:creatinine|creat|cr)\b/gi, lo: 15, hi: 2800, urine: true },
    { k: "egfr", re: /\be?gfr\b/gi, lo: 1, hi: 160 }
  ];
  /* Mg needs lab context: not "4 mg" (number before), not "Mg 4 PO / BID / q4h" (route / frequency after), and no bare number above 3.0 (mmol/L) without an explicit unit. */
  function magOk(s, start, word, t, raw) {
    var before = s.slice(0, start), after = s.slice(start + word.length + t[0].length), full = /^magnesium$/i.test(word), sep = /^\s*[:=]/.test(s.slice(start + word.length));
    if (!full && !sep && /\d(?:\.\d+)?\s*$/.test(before)) return false;
    if (/^\s*(?:po|iv|sc|sq|im|pr|sl|bid|tid|qid|qhs|prn|daily|od|qd|q\s*\d+\s*h|once|stat|tabs?|caps?)\b/i.test(after)) return false;
    if (!t[2] && raw > 3.0) return false;
    return true;
  }
  /* Every plausible reading in the text with its position: { k: [{v, pos}] } (in text order). */
  /* Positional gas strings, pH / pCO2 / HCO3 in that order after a gas label: "ABG 7.29 / 64 / 30", "VBG: 7.42, 38, 24", "pH 7.14 24 9", "VBG 7.3/55" (slash pair).
     The label (VBG, ABG, CBG, blood gas, venous / arterial gas, gas, pH) is required so a bare "7.5/12/20" in a note is never read as a gas. Ranges: pH 6.80-7.80, pCO2 10-150 (kPa converted), HCO3 3-60. */
  var GAS_LABEL = "(?:\\b(?:vbg|abg|cbg|vgas|agas|blood\\s*gas(?:es)?|venous\\s*gas|arterial\\s*gas|capillary\\s*gas|gas|ph)\\b)\\s*[:=\\-–]?\\s*";
  var GAS_TRIPLE = new RegExp(GAS_LABEL + "(?:\\(?\\s*ph\\s*[\\/,]\\s*p?co2\\s*[\\/,]\\s*hco3\\s*\\)?\\s*[:=]?\\s*)?([67]\\.\\d{1,3})\\s*(?:\\/|,|;|\\s)\\s*(\\d{1,3}(?:\\.\\d)?)\\s*(mmHg|kPa)?\\s*(?:\\/|,|;|\\s)\\s*(\\d{1,2}(?:\\.\\d)?)(?![\\d.]*\\s*(?:%|mg\\b|mcg\\b|g\\b|mL\\b|L\\b))", "gi");
  var GAS_PAIR = new RegExp(GAS_LABEL + "([67]\\.\\d{1,3})\\s*\\/\\s*(\\d{2,3}(?:\\.\\d)?)\\s*(mmHg|kPa)?(?![\\d\\/.])", "gi");
  function positionalGas(s, mask, found) {
    [GAS_TRIPLE, GAS_PAIR].forEach(function (rx) {
      var re = new RegExp(rx.source, "gi"), m;
      while ((m = re.exec(mask))) {
        var ph = parseFloat(m[1]), pc = conv("pco2", parseFloat(m[2]), m[3]), hc = m[4] != null ? parseFloat(m[4]) : null;
        if (!(ph >= 6.8 && ph <= 7.8) || !(pc >= 10 && pc <= 150) || (hc != null && !(hc >= 3 && hc <= 60))) { if (m.index === re.lastIndex) re.lastIndex++; continue; }
        (found.ph = found.ph || []).push({ v: rnd("ph", ph), pos: m.index });
        (found.pco2 = found.pco2 || []).push({ v: rnd("pco2", pc), pos: m.index });
        if (hc != null) (found.hco3 = found.hco3 || []).push({ v: rnd("hco3", hc), pos: m.index });
        mask = mask.slice(0, m.index) + new Array(m[0].length + 1).join(" ") + mask.slice(m.index + m[0].length);
        re.lastIndex = m.index + m[0].length;
      }
    });
    return mask;
  }
  function scan(text) {
    var s = String(text == null ? "" : text), mask = s, found = {};
    mask = positionalGas(s, mask, found);
    DEFS.forEach(function (d) {
      var re = new RegExp(d.re.source, d.re.flags), m;
      while ((m = re.exec(mask))) {
        if (!m[0].length) { re.lastIndex++; continue; }
        var start = m.index, end = start + m[0].length, pre = mask.slice(Math.max(0, start - 18), start);
        var t = TAIL.exec(mask.slice(end)); if (!t) continue;
        if (ORDER_PRE.test(pre)) continue;
        if (d.urine && URINE_PRE.test(pre.slice(-9))) continue;
        if (d.corrSkip && /corr(?:ected|\.)?\s*$/i.test(pre)) continue;
        var raw = parseFloat(t[1]); if (isNaN(raw)) continue;
        if (d.mg && !magOk(mask, start, m[0], t, raw)) continue;
        if (!t[2] && AFTER_DOSE.test(mask.slice(end + t[0].length))) continue;
        var v = conv(d.k, raw, t[2]); if (!(v >= d.lo && v <= d.hi)) continue;
        (found[d.k] = found[d.k] || []).push({ v: rnd(d.k, v), pos: start });
        if (d.k === "ica") mask = mask.slice(0, start) + new Array(m[0].length + 1).join(" ") + mask.slice(end);
      }
    });
    return found;
  }
  var GAS = ["ph", "pco2", "hco3"];
  function pickGas(found) {
    var out = {}, base = (found.ph && found.ph[0]) || (found.pco2 && found.pco2[0]); if (!base) return out;
    if (found.ph) out.ph = found.ph[0].v;
    if (found.pco2) { var c0 = nearest(found.pco2, base.pos); if (c0) out.pco2 = c0.v; }
    var c1 = nearest(found.hco3, base.pos); if (c1) out.hco3 = c1.v;
    return out;
  }
  function nearest(list, pos) { return (list || []).filter(function (x) { return Math.abs(x.pos - pos) <= 160; }).sort(function (a, b) { return Math.abs(a.pos - pos) - Math.abs(b.pos - pos); })[0] || null; }

  /* ---- refeeding / eating-disorder triggers (negation aware) ---- */
  var REFEED_RX = /\b(?:anorexia nervosa|eating disorder|bulimi\w*|ARFID|malnutrition|malnourish\w*|cachexi?a|refeeding|starvation|poor (?:oral )?intake|minimal (?:oral )?intake|NPO (?:for )?(?:>\s*)?\d+\s*days?|not eating (?:for )?\d+\s*days?|alcohol use disorder|chronic alcohol\w*|alcoholism|heavy alcohol use)\b/gi;
  function refeedTriggers(text) {
    var s = String(text == null ? "" : text), out = [], m, re = new RegExp(REFEED_RX.source, "gi");
    while ((m = re.exec(s))) {
      var b = Math.max(s.lastIndexOf(".", m.index), s.lastIndexOf("\n", m.index), s.lastIndexOf(";", m.index)), pre = s.slice(b + 1, m.index).slice(-45);
      if (/\b(?:no|denies|denied|without|negative for|nil|not|ruled out|r\/o|no history of|no hx of)\b[^,]*$/i.test(pre) && !/\bbut\b/i.test(pre)) continue;
      var w = m[0].toLowerCase().replace(/\s+/g, " "); if (out.indexOf(w) < 0) out.push(w);
    }
    return out;
  }
  function specimenOf(text) {
    var v = /\bVBG\b|\bvenous\b/i.test(text), a = /\bABG\b|\barterial\b/i.test(text);
    return v && !a ? "venous" : a && !v ? "arterial" : "";
  }

  /* fromText(text) -> { ph, pco2, hco3, na, cl, k, alb, lactate, glucose, mg, po4, ca, ica, cr, egfr, specimen?, refeed[] } (only what the text gives) */
  function fromText(text) {
    var found = scan(text), out = pickGas(found);
    Object.keys(found).forEach(function (k) { if (GAS.indexOf(k) < 0 && found[k].length) out[k] = found[k][0].v; });
    var sp = specimenOf(String(text || "")); if (sp && (out.ph != null || out.pco2 != null)) out.specimen = sp;
    out.refeed = refeedTriggers(text);
    return out;
  }

  /* ---- structured sources ---- */
  var QUAL = /\b(?:arterial|venous|capillary|mixed venous|whole blood|blood|serum|plasma|poc|point[- ]of[- ]care|result|level|total)\b/gi;
  function fromLines(rows) {   // rows: [{name, value, unit, ts}], newest ts wins; gas keys come from the newest sample that has a pH (else a pCO2)
    var per = {};   // k -> [{v, ts}]
    rows.forEach(function (r) {
      var nm = String(r.name || "").replace(QUAL, " ").replace(/[,()]/g, " ").replace(/\s+/g, " ").trim(), val = String(r.value == null ? "" : r.value).trim();
      if (!nm || !val) return;
      var f = scan(nm + " " + val + " " + (r.unit || ""));
      Object.keys(f).forEach(function (k) { if (f[k].length) (per[k] = per[k] || []).push({ v: f[k][0].v, ts: r.ts || "", sp: r.sp || "" }); });
    });
    Object.keys(per).forEach(function (k) { per[k].sort(function (a, b) { return a.ts < b.ts ? 1 : a.ts > b.ts ? -1 : 0; }); });
    var out = {}, gk = per.ph ? "ph" : per.pco2 ? "pco2" : null;
    if (gk) { var ts = per[gk][0].ts; GAS.forEach(function (k) { var e = (per[k] || []).filter(function (x) { return x.ts === ts || (!x.ts && !ts); })[0]; if (e) out[k] = e.v; }); }
    Object.keys(per).forEach(function (k) { if (GAS.indexOf(k) < 0) out[k] = per[k][0].v; });
    return out;
  }
  function fromLabs(labs) {   // the notebook Labs list: [{name, value, unit, date, time}]
    return fromLines((labs || []).map(function (l) { return { name: l && l.name, value: l && l.value, unit: l && l.unit, ts: String((l && l.date) || "") + " " + String((l && l.time) || "") }; }));
  }
  var LOINC = { ph: ["2744-1", "2746-8", "11558-4", "33254-4"], pco2: ["2019-8", "2021-4", "11557-6", "34728-6"], hco3: ["1960-4", "14627-4", "1959-6", "1963-8", "19230-2"], na: ["2951-2", "2947-0", "39791-9"], k: ["2823-3", "6298-4", "39789-3"],
    cl: ["2075-0", "2069-3", "41656-0"], alb: ["1751-7", "2862-1"], lactate: ["2524-7", "32693-4", "2519-7", "30242-2"], glucose: ["2345-7", "2339-0", "15074-8", "14749-6", "41653-7"], mg: ["2601-3", "19123-9"],
    po4: ["2777-1", "14879-1", "14878-3"], ca: ["17861-6", "2000-8"], ica: ["1994-3", "12180-6", "1995-0", "19072-8"], cr: ["2160-0", "38483-4", "14682-9"], egfr: ["33914-3", "62238-1", "48642-3", "77147-7", "98979-8", "69405-9"] };
  var UCUM = { "mm[hg]": "mmHg", "mmol/l": "mmol/L", "meq/l": "mEq/L", "mg/dl": "mg/dL", "g/dl": "g/dL", "g/l": "g/L", "umol/l": "umol/L", "µmol/l": "umol/L", "[ph]": "" };
  function fromObs(observations) {   // FHIR Observations (valueQuantity), LOINC first, then the display name
    var rows = [];
    (observations || []).forEach(function (o) {
      if (!o || o.resourceType !== "Observation" || o.status === "entered-in-error" || !o.valueQuantity || o.valueQuantity.value == null) return;
      var codes = ((o.code && o.code.coding) || []).map(function (c) { return String(c.code || ""); }), name = (o.code && (o.code.text || ((o.code.coding || [])[0] || {}).display)) || "";
      if (/urine|csf|fluid|pleural|ascit|stool/i.test(name)) return;
      var q = o.valueQuantity, ul = String(q.unit || q.code || "").toLowerCase(), unit = UCUM[ul] != null ? UCUM[ul] : (q.unit || ""), ts = String(o.effectiveDateTime || o.issued || (o.effectivePeriod && o.effectivePeriod.start) || "");
      var key = null; Object.keys(LOINC).forEach(function (k) { if (!key && codes.some(function (c) { return LOINC[k].indexOf(c) >= 0; })) key = k; });
      rows.push(key ? { name: { ph: "pH", pco2: "pCO2", hco3: "HCO3", na: "Na", k: "K", cl: "Cl", alb: "albumin", lactate: "lactate", glucose: "glucose", mg: "Mg", po4: "PO4", ca: "Ca", ica: "iCa", cr: "Cr", egfr: "eGFR" }[key], value: q.value, unit: unit, ts: ts }
        : { name: name, value: q.value, unit: unit, ts: ts });
    });
    return fromLines(rows);
  }

  /* merge([a, b, ...]) first source wins per key; the gas (pH / pCO2 / HCO3) comes whole from the first source that has a pH or pCO2 */
  function merge(list) {
    var out = {}, src = (list || []).filter(Boolean), g = src.filter(function (v) { return v.ph != null || v.pco2 != null; })[0];
    if (g) GAS.forEach(function (k) { if (g[k] != null) out[k] = g[k]; });
    var rf = [];
    src.forEach(function (v) {
      Object.keys(v).forEach(function (k) {
        if (k === "refeed") { (v.refeed || []).forEach(function (w) { if (rf.indexOf(w) < 0) rf.push(w); }); return; }
        if (k === "specimen") { if (g && v === g && !out.specimen) out.specimen = v.specimen; return; }
        if (GAS.indexOf(k) >= 0 || out[k] != null || v[k] == null) return;
        out[k] = v[k];
      });
    });
    out.refeed = rf;
    return out;
  }

  /* ---- the notebook patient ---- */
  function noteTexts(p, extra) {
    var a = (p && p.admission) || {}, t = [];
    if (extra) t.push(String(extra));
    if (p && p.noteDraft && p.noteDraft.text) t.push(p.noteDraft.text);
    ((p && p.notes) || []).slice().sort(function (x, y) { return String(y.date || "") < String(x.date || "") ? -1 : 1; }).forEach(function (n) { if (n && n.text) t.push(n.text); });
    if (a.raw) t.push(a.raw);
    if (a.summary) t.push(a.summary);
    return t.filter(function (x, i, arr) { return arr.indexOf(x) === i; });
  }
  function fromPatient(p, extraText) {
    if (!p) return merge([fromText(extraText || "")]);
    var texts = noteTexts(p, extraText), parts = [fromLabs(p.labs)].concat(p.labsRaw ? [fromText(p.labsRaw)] : [], texts.map(fromText));
    var probs = ((p.admission && p.admission.problems) || []).filter(function (x) { return x && x.text && x.status !== "Resolved"; }).map(function (x) { return x.text; }).concat(Array.isArray(p.pmhxList) ? p.pmhxList : []);
    var rf = refeedTriggers(probs.join("\n"));
    var m = merge(parts); rf.forEach(function (w) { if (m.refeed.indexOf(w) < 0) m.refeed.push(w); });
    return m;
  }

  /* ---- per tool ---- */
  var TOOLS = {
    acidbase: { store: "tk_active_acid_base_inputs", map: { ph: "ph", pco2: "pco2", hco3: "hco3", na: "na", cl: "cl", k: "k", alb: "albumin", lactate: "lactate", glucose: "glucose" } },
    lytes: { store: "tk_active_lytes_inputs", map: { k: "k", mg: "mg", po4: "po4", ca: "ca", ica: "ica", alb: "albumin", cr: "cr", egfr: "egfr", glucose: "glucose" } }
  };
  function forTool(key, vals) {
    var T = TOOLS[key], out = {}; if (!T || !vals) return out;
    Object.keys(T.map).forEach(function (k) { if (vals[k] != null && !isNaN(vals[k])) out[T.map[k]] = vals[k]; });
    if (key === "acidbase" && vals.specimen && (out.ph != null || out.pco2 != null)) out.specimen = vals.specimen;
    if (key === "lytes" && vals.refeed && vals.refeed.length) out.refeed = vals.refeed.slice(0, 4).join(",");
    return out;
  }
  /* paramsFor(key, nbPatient, { fhir: {observations}, extraText }) -> { <tool param>: value } (FHIR first, then notebook labs, then note text) */
  function paramsFor(key, p, o) {
    o = o || {};
    var f = o.fhir && o.fhir.observations && o.fhir.observations.length ? fromObs(o.fhir.observations) : null;
    return forTool(key, merge([f, fromPatient(p, o.extraText)]));
  }
  function stage(key, params, store) {
    var T = TOOLS[key]; if (!T || !params || !Object.keys(params).length) return false;
    try { (store || root.localStorage).setItem(T.store, JSON.stringify({ ts: Date.now(), values: params })); return true; } catch (e) { return false; }
  }

  /* ---- "Insert Electrolyte / Acid-Base Plan into B.V.S.H.B." ---- */
  function clean(s) {   // same rule as TKNoteBridge.cleanBullet: no "Treat:" prefix, no parentheses (a numeric parenthetical becomes ", 5 days")
    s = String(s == null ? "" : s).replace(/\s+/g, " ").trim().replace(/^[-•*–·]+\s*/, "").replace(/^treat(?:ment)?s?\s*[:\-–]\s*/i, "");
    for (var i = 0; i < 6 && /\([^()]*\)/.test(s); i++) s = s.replace(/\s*\(([^()]*)\)/g, function (m, inner) { inner = inner.replace(/\s+/g, " ").trim(); return inner && /\d/.test(inner) ? ", " + inner : ""; });
    return s.replace(/[()]/g, "").replace(/\s+([,.;:])/g, "$1").replace(/,(\s*,)+/g, ",").replace(/^[\s,;:]+/, "").replace(/\s{2,}/g, " ").trim();
  }
  function insertPlan(o) {
    o = o || {};
    var bullets = (o.bullets || []).map(clean).filter(Boolean).filter(function (b, i, a) { return a.indexOf(b) === i; });
    if (!bullets.length) return { ok: false, reason: "empty", added: [], skipped: [], text: "Nothing to insert yet: enter or load values first." };
    var B = root.TKNoteBridge, r;
    if (B && typeof B.applyToDailyNote === "function") r = B.applyToDailyNote({ problem: o.problem, section: o.section || "Plan", bullets: bullets });
    else { try { root.navigator.clipboard.writeText(bullets.map(function (b) { return "- " + b; }).join("\n")); } catch (e) {} r = { ok: false, reason: "no-bridge", added: [], skipped: [], copied: true }; }
    r.text = r.ok ? (r.added.length ? "Added " + r.added.length + " line" + (r.added.length > 1 ? "s" : "") + " to today's note under " + (o.problem || o.section || "Plan") + "." : "Already in today's note.")
      : r.reason === "no-patient" || r.reason === "no-bridge" ? "No Rounding Notebook patient is open: the bullets were copied instead." : "Could not insert: " + (r.reason || "unknown");
    r.bullets = bullets; return r;
  }

  /* gasLabRows(text, date, time) -> notebook Labs rows [{name, value, unit, flag, date, time, src:'note'}] for the pH / pCO2 / HCO3 found in the text (empty when no gas).
     Names carry the specimen when known ("pH (venous)") and never collide with the serum "Carbon Dioxide Total" row. */
  var REFR = { venous: { ph: [7.31, 7.41], pco2: [41, 51], hco3: [22, 29] }, arterial: { ph: [7.35, 7.45], pco2: [35, 45], hco3: [22, 29] } };
  function gasLabRows(text, date, time) {
    var g = fromText(text), out = []; if (g.ph == null && g.pco2 == null) return out;
    var sp = g.specimen || "", R = REFR[sp] || REFR.arterial, suf = sp ? " (" + sp + ")" : "";
    function row(key, name, unit, v) { if (v == null) return; var r = R[key], fl = v < r[0] ? "Low" : v > r[1] ? "High" : ""; out.push({ name: name, value: String(v), unit: unit, flag: fl, date: date || "", time: time || "", src: "note" }); }
    row("ph", "pH" + suf, "", g.ph); row("pco2", "pCO2" + suf, "mmHg", g.pco2); row("hco3", sp ? "HCO3" + suf : "HCO3 (gas)", "mmol/L", g.hco3);
    return out;
  }
  var api = { gasLabRows: gasLabRows, scan: scan, fromText: fromText, fromLabs: fromLabs, fromObs: fromObs, merge: merge, fromPatient: fromPatient, forTool: forTool, paramsFor: paramsFor, stage: stage, refeedTriggers: refeedTriggers, clean: clean, insertPlan: insertPlan, TOOLS: TOOLS, conv: conv };
  root.TKLabHandoff = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
