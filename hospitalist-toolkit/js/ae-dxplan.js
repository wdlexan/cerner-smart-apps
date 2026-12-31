/* Autoimmune tool <-> Dx Plan bridge logic (classic script, no DOM: window.AEDx + module.exports).
   Zero PHI by construction: the message holds only ids from the fixed lists below, met / not met flags and counts.
   All wording is looked up here on the receiving side, so no chart or typed text can travel between windows. */
(function (root) {
  "use strict";
  var KEY = "toolkit_ae_to_dxplan", TYPE = "ae-to-dxplan", GUIDE = "autoimmune-encephalitis", WIN = "aeToolWin";
  var TERM = "Autoimmune Encephalitis", FEATURES = "width=1240,height=880,noopener=false";
  var MATCH = /(?:auto-?immune|limbic)(?:\s+limbic)?\s+encephal|anti[\s-]?nmda|nmda(?:r|[\s-]receptor)?\s+encephal/i;
  var CRITERIA = { possible: "Possible autoimmune encephalitis", limbic: "Definite autoimmune limbic encephalitis", nmdar: "Probable anti-NMDAR encephalitis" };
  var ORDER = ["possible", "limbic", "nmdar"];   // the order criteria() returns them in the tool
  var GROUPS = [["workup", "Workup"], ["monitoring", "Monitoring"], ["treatment", "Treatment and consults"]];
  /* [id, group, label, pattern of the matching Dx Plan checklist line (none = paragraph notes only)] */
  var ITEMS = [
    ["lp", "workup", "LP: cell count, protein, glucose", /lumbar puncture/i],
    ["ocb", "workup", "CSF oligoclonal bands and IgG index", /lumbar puncture|oligoclonal/i],
    ["hsv", "workup", "HSV and VZV PCR on CSF", /lumbar puncture/i],
    ["abs", "workup", "Neural antibody panels, paired serum and CSF", /neural antibody/i],
    ["mri", "workup", "MRI brain with gadolinium", /\bMRI brain\b/i],
    ["eeg", "workup", "EEG, continuous if fluctuating consciousness", /^EEG\b/i],
    ["sodium", "workup", "Serum sodium", null],
    ["thyroid", "workup", "TSH and anti-TPO", /\bTSH\b/i],
    ["mimics", "workup", "B12, ammonia, HIV, syphilis, tox screen", /\bB12\b/i],
    ["pelvis", "workup", "Pelvic MRI or ultrasound, testicular ultrasound", /testicular ultrasound|pelvic/i],
    ["ct", "workup", "CT chest, abdomen and pelvis", /CT chest/i],
    ["pet", "workup", "Whole-body FDG-PET if CT negative and high suspicion", /FDG[\s-]?PET/i],
    ["neurochecks", "monitoring", "Neuro checks and autonomic vitals q4h", /neuro checks/i],
    ["telemetry", "monitoring", "Telemetry for dysautonomia or arrhythmia", /telemetry/i],
    ["na-watch", "monitoring", "Monitor sodium", /monitor sodium|daily sodium/i],
    ["glucose", "monitoring", "Glucose monitoring while on steroids", /glucose monitoring/i],
    ["nms", "monitoring", "Watch for NMS-like reaction to antipsychotics", /NMS|antipsychotic/i],
    ["acyclovir", "treatment", "Acyclovir until HSV PCR negative", /^acyclovir/i],
    ["mp", "treatment", "IV methylprednisolone", /methylprednisolone/i],
    ["ivig", "treatment", "IVIG", /^IVIG\b/i],
    ["plex", "treatment", "Plasma exchange", /plasma exchange/i],
    ["rituximab", "treatment", "Rituximab, second line", /rituximab/i],
    ["cyclophosphamide", "treatment", "Cyclophosphamide, second line", /cyclophosphamide/i],
    ["neurology", "treatment", "Neurology consult", /neurology consult/i],
    ["psychiatry", "treatment", "Psychiatry consult", /psychiatry consult/i],
    ["icu", "treatment", "ICU / Critical Care consult", /critical care consult/i],
    ["rehab", "treatment", "Cognitive rehabilitation and OT referral", /cognitive rehab/i]
  ];
  var byId = {}; ITEMS.forEach(function (i) { byId[i[0]] = { id: i[0], group: i[1], label: i[2], rx: i[3] }; });

  function matches(text) { return MATCH.test(String(text || "")); }
  function url(base) { return (base || "") + "?source=dxplan&q=" + encodeURIComponent(TERM); }
  var count = function (n) { n = Math.round(Number(n)); return n >= 0 && n <= 20 ? n : 0; };
  /* anything read from storage or a message -> a clean copy holding only known values, or null */
  function clean(d) {
    if (!d || typeof d !== "object" || d.type !== TYPE || d.v !== 1) return null;
    var seen = {};
    return { v: 1, type: TYPE, id: /^[a-z0-9]{1,24}$/.test(d.id) ? d.id : "",
      criteria: (Array.isArray(d.criteria) ? d.criteria : []).filter(function (c) {
        if (!c || !Object.prototype.hasOwnProperty.call(CRITERIA, c.id) || seen["c" + c.id]) return false;
        return (seen["c" + c.id] = true);
      }).map(function (c) { return { id: c.id, met: c.met === true, n: count(c.n), of: count(c.of) }; }),
      picks: (Array.isArray(d.picks) ? d.picks : []).filter(function (p) {
        if (typeof p !== "string" || !Object.prototype.hasOwnProperty.call(byId, p) || seen["p" + p]) return false;
        return (seen["p" + p] = true);
      }) };
  }
  function payload(criteria, picks) {
    return clean({ v: 1, type: TYPE, id: Math.random().toString(36).slice(2, 12), criteria: criteria, picks: picks });
  }

  /* ---------- the Dx Plan card ---------- */
  var sections = function (g) { return (g && g.doc && g.doc.sections) || []; };
  var isMonitor = function (s) { return s.type !== "test" && /monitor/i.test(s.title); };
  function kindOf(s, item) { return s.type === "test" || (s.tests || []).indexOf(item) >= 0 ? "test" : isMonitor(s) ? "monitor" : "therapy"; }
  /* picks -> { lines: [{ item, kind }], unmatched: [ids with no checklist line on this card] } */
  function lines(g, picks) {
    var out = [], unmatched = [], seen = {};
    (picks || []).forEach(function (id) {
      var x = byId[id], hit = null;
      if (x && x.rx) sections(g).some(function (s) {
        if (s.type === "info" && !isMonitor(s)) return false;   // those lines have no checkbox
        return (s.items || []).concat(s.safe || []).some(function (item) { if (x.rx.test(item)) hit = { item: item, kind: kindOf(s, item) }; return !!hit; });
      });
      if (!hit) unmatched.push(id);
      else if (!seen[hit.item]) { seen[hit.item] = 1; out.push(hit); }
    });
    return { lines: out, unmatched: unmatched };
  }
  /* the section whose paragraph notes carry a group */
  function sectionFor(g, group) {
    var a = sections(g), f = function (test) { return a.filter(test)[0]; };
    var s = group === "workup" ? f(function (x) { return x.type === "test"; })
      : group === "monitoring" ? f(isMonitor)
      : f(function (x) { return x.type === "therapy" && !/monitor|discharge/i.test(x.title); });
    return s || a[0] || null;
  }
  /* paragraph lines for one section of the card */
  function paragraph(g, data, sectionId) {
    var out = [];
    if (!data) return out;
    var first = sections(g)[0];
    if (first && first.id === sectionId && data.criteria.length) out.push("Graus 2016: " + data.criteria.map(function (c) {
      return CRITERIA[c.id] + " " + (c.met ? "MET" : "not met") + " (" + c.n + "/" + c.of + ")";
    }).join("; "));
    GROUPS.forEach(function (gr) {
      var labels = data.picks.filter(function (p) { return byId[p].group === gr[0]; }).map(function (p) { return byId[p].label; });
      var s = sectionFor(g, gr[0]);
      if (labels.length && s && s.id === sectionId) out.push(gr[1] + " selected: " + labels.join("; "));
    });
    return out;
  }

  var api = { KEY: KEY, TYPE: TYPE, GUIDE: GUIDE, WIN: WIN, TERM: TERM, FEATURES: FEATURES, CRITERIA: CRITERIA, ORDER: ORDER, GROUPS: GROUPS, ITEMS: ITEMS,
    item: function (id) { return byId[id]; }, matches: matches, url: url, clean: clean, payload: payload, lines: lines, paragraph: paragraph };
  root.AEDx = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
