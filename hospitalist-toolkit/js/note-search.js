/* Full-text search across Daily, Admission and Handover notes (classic script, no DOM: window.NS + module.exports).
   Reads the notebook's in-memory patient list and returns matches. Nothing is stored or sent anywhere. UI: js/note-search-ui.js. */
(function (root) {
  "use strict";
  var NS = {};

  // Each group: every entry finds every other. Entries of 5 characters or fewer with no space are abbreviations and match whole words only.
  NS.SYNONYMS = [
    ["htn", "hypertension"],
    ["aki", "acute kidney injury"],
    ["chf", "hf", "heart failure"],
    ["copd", "chronic obstructive pulmonary disease"],
    ["dm", "diabetes"],
    ["uti", "urinary tract infection"],
    ["cap", "pneumonia"],
    ["afib", "a fib", "af", "atrial fibrillation"],
    ["pe", "pulmonary embolism", "pulmonary embolus"],
    ["dvt", "deep vein thrombosis", "deep venous thrombosis"],
    ["gi", "gastrointestinal"]
  ];

  var str = function (x) { return typeof x === "string" ? x : x == null ? "" : String(x); };
  var reEsc = function (s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); };
  var key = function (s) { return str(s).toLowerCase().replace(/[\s-]+/g, " ").trim(); };
  var isAbbr = function (t) { return t.length <= 5 && t.indexOf(" ") < 0; };
  var known = {};
  NS.SYNONYMS.forEach(function (g) { g.forEach(function (t) { known[key(t)] = g; }); });

  /* Query -> [{term, whole}]. The typed text is a plain substring match unless it is itself a known abbreviation
     (so "PE" does not hit "repeat"). Synonyms apply to the whole query and to each known word or phrase inside it. */
  NS.terms = function (query) {
    var q = key(query), out = [], seen = {};
    if (!q) return out;
    function add(t, whole) { var k = t + "|" + whole; if (!seen[k]) { seen[k] = 1; out.push({ term: t, whole: whole }); } }
    add(q, !!known[q] && isAbbr(q));
    Object.keys(known).forEach(function (k) {
      var at = (" " + q + " ").indexOf(" " + k + " ");
      if (at < 0) return;
      known[k].forEach(function (alt) {
        var a = key(alt);
        if (a === k) return;
        var t = (" " + q + " ").slice(0, at + 1) + a + (" " + q + " ").slice(at + 1 + k.length);
        t = t.trim();
        add(t, isAbbr(t));
      });
    });
    return out;
  };

  // Regex for the terms. Spaces also match hyphens and line breaks; abbreviations need a non-letter on both sides (plural "s" allowed; "T2DM" and "DM2" still count).
  NS.regex = function (terms) {
    if (!terms || !terms.length) return null;
    var parts = terms.slice().sort(function (a, b) { return b.term.length - a.term.length; }).map(function (t) {
      var body = t.term.split(" ").map(reEsc).join("[\\s\\-]+");
      return t.whole ? "(?<![a-z])" + body + "(?=s?(?![a-z]))" : body;
    });
    return new RegExp(parts.join("|"), "gi");
  };

  // All hits in a text as [{start, end}]
  NS.find = function (text, query) {
    var t = str(text), re = NS.regex(NS.terms(query)), out = [], m;
    if (!t || !re) return out;
    while ((m = re.exec(t))) { out.push({ start: m.index, end: m.index + m[0].length }); if (!m[0].length) re.lastIndex++; }
    return out;
  };

  // About `pad` characters either side of the first hit, as [{t, hit}] pieces, with every hit inside the window marked
  NS.snippet = function (text, hits, pad) {
    var t = str(text);
    pad = pad || 60;
    if (!hits || !hits.length) return [];
    var from = Math.max(0, hits[0].start - pad), to = Math.min(t.length, hits[0].end + pad), sp;
    if (from > 0) { sp = t.slice(from, hits[0].start).search(/\s/); if (sp >= 0) from += sp + 1; }
    if (to < t.length) { sp = t.slice(hits[0].end, to).search(/\s\S*$/); if (sp >= 0) to = hits[0].end + sp; }
    var out = [], at = from, flat = function (s) { return s.replace(/\s+/g, " "); };
    hits.forEach(function (h) {
      if (h.start < at || h.end > to) return;
      if (h.start > at) out.push({ t: flat(t.slice(at, h.start)), hit: false });
      out.push({ t: flat(t.slice(h.start, h.end)), hit: true });
      at = h.end;
    });
    if (to > at) out.push({ t: flat(t.slice(at, to)), hit: false });
    if (from > 0) out.unshift({ t: "…", hit: false });
    if (to < t.length) out.push({ t: "…", hit: false });
    return out;
  };

  NS.isActive = function (p) { return !!p && !p.discharged && (!p.status || p.status === "active"); };

  var day = function (d) { var m = str(d).match(/^\d{4}-\d{2}-\d{2}/); return m ? m[0] : ""; };

  /* The searchable fields of one patient. type: daily | admission | handover. field/index tell the UI where the text lives. */
  NS.docs = function (p) {
    var out = [];
    if (!p) return out;
    function add(type, field, label, date, text, index) {
      text = str(text);
      if (text.trim()) out.push({ pid: p.id, name: str(p.name), room: str(p.room), type: type, field: field, label: label, date: day(date), text: text, index: index == null ? null : index });
    }
    (p.notes || []).forEach(function (n, i) {
      if (!n) return;
      add("daily", "note", "Daily note", n.date, n.text, i);
      add("daily", "course", "Course line", n.date, n.course, i);
    });
    var d = p.noteDraft || {};
    var untouched = d.autoText && d.text === d.autoText;          // an auto-drafted copy of the last note is not a note yet
    if (!untouched) add("daily", "draft", "Unsaved draft", d.date, d.text);
    add("daily", "draftCourse", "Draft course line", d.date, d.course);
    var a = p.admission || {}, ad = p.admitDate;
    add("admission", "reason", "Reason for admission", ad, p.reason);
    add("admission", "oneLiner", "One-liner", ad, a.oneLiner);
    add("admission", "summary", "Admission summary", ad, a.summary);
    add("admission", "raw", "Admission note", ad, a.raw);
    (a.problems || []).forEach(function (x, i) {
      if (!x) return;
      add("admission", "probText", "Problem", ad, x.text, i);
      add("admission", "probPlan", "Problem plan", ad, x.plan, i);
      add("admission", "probAdmPlan", "Plan on admission", ad, x.admPlan, i);
      add("admission", "probCourse", "Problem course", ad, x.course, i);
    });
    var h = p.priorHandover || {}, hi = p.handoverImport || {};
    add("handover", "prior", "Previous handover", h.handoverDate || h.importedAt, h.rawText);
    add("handover", "imported", "Imported handover", hi.importedAt, hi.raw);
    return out;
  };

  var minusDays = function (today, n) { var d = new Date(day(today) + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };

  /* opts: {scope:'patient'|'all', curId, type:'all'|'daily'|'admission'|'handover', days: 0 (all) | 1 | 3 | 7, today:'YYYY-MM-DD'}
     Returns {results:[doc + {hits, snippet}], total} with the most recent first; undated notes come last and drop out of a date filter. */
  NS.search = function (patients, query, opts) {
    opts = opts || {};
    var terms = NS.terms(query), res = { results: [], total: 0 };
    if (!terms.length) return res;
    var since = opts.days && day(opts.today) ? minusDays(opts.today, opts.days) : "";
    (patients || []).forEach(function (p) {
      if (!p) return;
      if (opts.scope === "patient" ? p.id !== opts.curId : !NS.isActive(p)) return;
      NS.docs(p).forEach(function (doc) {
        if (opts.type && opts.type !== "all" && doc.type !== opts.type) return;
        if (since && !(doc.date >= since)) return;
        var hits = NS.find(doc.text, query);
        if (!hits.length) return;
        doc.hits = hits.length;
        doc.snippet = NS.snippet(doc.text, hits);
        res.total += hits.length;
        res.results.push(doc);
      });
    });
    res.results.sort(function (x, y) { return x.date < y.date ? 1 : x.date > y.date ? -1 : 0; });
    return res;
  };

  if (typeof module !== "undefined" && module.exports) module.exports = NS;
  root.NS = NS;
})(typeof window !== "undefined" ? window : globalThis);
