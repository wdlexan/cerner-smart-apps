/* Marital / living-situation chip for the patient-list Contact column (classic script, no DOM: window.LivingStatus + module.exports).
   LS.parse(text) -> {label, snippet} | null. Order: facility > lives alone > spouse/married/partner > family; negated or ex-partner mentions are skipped.
   LS.sync(p) stores p.livingSituation = {label, snippet, src, manual} (persisted with the patient: localStorage, JSON export, Google Drive);
   `manual` (typed by the user) always wins and is never overwritten by the parser. Keyword rules are unverified decision support. */
(function (root) {
  "use strict";
  var LS = {};
  var WS = /[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g;
  var NEG = /\b(?:not|no|never|isn'?t|wasn'?t|without|ex|former|late|deceased|divorced|separated|estranged)\b[\s-]*(?:\w+\s+){0,2}$/i;
  var RULES = [
    ["Facility", /\b(?:assisted[- ]living|long[- ]term care|LTC|nursing home|care home|residential care|supportive housing|group home|facility)\b(?!\s+(?:placement|bed|referral|application|pending))/i],
    ["Lives alone", /\b(?:lives?|living|resides?|residing|stays?|staying)\s+(?:at home\s+)?(?:alone|by (?:him|her|them)self)\b|\balone at home\b|\bwidow(?:ed|er)?\b[^.;\n]*\balone\b|\balone\b[^.;\n]*\bwidow(?:ed|er)?\b/i],
    ["Spouse", /\b(?:husband|wife|spouse)\b/i],
    ["Married", /\bmarried\b/i],
    ["Partner", /\b(?:partner|common[- ]law|fianc[eé]e?)\b/i],
    ["Family", /\b(?:daughter|son|sons|daughters|family|children|grandchild(?:ren)?|sister|brother)\b/i]
  ];
  LS.norm = function (t) { return String(t == null ? "" : t).replace(WS, " "); };
  var clauses = function (t) { return LS.norm(t).split(/(?<=[.!?])\s+|[\n;]+/).map(function (s) { return s.trim(); }).filter(Boolean); };
  LS.parse = function (text) {
    var cl = clauses(text);
    for (var r = 0; r < RULES.length; r++) {
      for (var i = 0; i < cl.length; i++) {
        var m = RULES[r][1].exec(cl[i]);
        if (!m) continue;
        if (RULES[r][0] !== "Lives alone" && NEG.test(cl[i].slice(0, m.index))) continue;
        if (RULES[r][0] === "Family" && /\b(?:family\s+(?:history|hx|doctor|physician|practice|medicine)|fh)\b/i.test(cl[i])) continue;
        var s = cl[i].replace(/^[-•·*\s]+/, ""); if (s.length > 140) s = s.slice(0, 137) + "…";
        return { label: RULES[r][0], snippet: s };
      }
    }
    return null;
  };
  /* text sources, most specific first: the Baseline & Social card (living dropdown, pasted social note, summary), then social-looking lines of the admission note */
  LS.sources = function (p) {
    var b = (p && p.baseline) || {}, out = [];
    if (b.living) out.push(["baseline", b.living]);
    if (b.raw) out.push(["baseline", b.raw]);
    var a = (p && p.admission && p.admission.raw) || "";
    var ls = LS.norm(a).split(/\r?\n/).filter(function (l) { return /\b(?:lives?|living|married|widow|husband|wife|spouse|partner|social|alone)\b/i.test(l); });
    if (ls.length) out.push(["admission", ls.join("\n")]);
    return out;
  };
  LS.resolve = function (p) { var s = LS.sources(p); for (var i = 0; i < s.length; i++) { var r = LS.parse(s[i][1]); if (r) return { label: r.label, snippet: r.snippet, src: s[i][0] }; } return null; };
  LS.sync = function (p) {
    if (!p) return null;
    var cur = (p.livingSituation && typeof p.livingSituation === "object") ? p.livingSituation : { label: "", snippet: "", src: "", manual: "" };
    var r = LS.resolve(p);
    var next = { label: r ? r.label : "", snippet: r ? r.snippet : "", src: r ? r.src : "", manual: cur.manual || "" };
    if (!p.livingSituation || JSON.stringify(cur) !== JSON.stringify(next)) p.livingSituation = next;
    return LS.view(p);
  };
  LS.setManual = function (p, v) { LS.sync(p); p.livingSituation.manual = String(v || "").trim(); return LS.view(p); };
  /* what the Contact column shows: manual > parsed > null (null = the "?" case) */
  LS.view = function (p) {
    var s = p && p.livingSituation; if (!s) return null;
    if (s.manual) return { label: s.manual, tip: "Set by hand (click to change)", manual: true };
    if (s.label) return { label: s.label, tip: '"' + s.snippet + '"' + (s.src === "admission" ? " — admission note" : " — Baseline & Social"), manual: false };
    return null;
  };
  root.LivingStatus = LS; if (typeof module !== "undefined" && module.exports) module.exports = LS;
})(typeof window !== "undefined" ? window : globalThis);
