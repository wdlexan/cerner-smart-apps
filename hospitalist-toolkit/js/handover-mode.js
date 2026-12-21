/* Handover summary mode: Brief (rapid verbal sign-out) | Detailed (full chart-dated handover). Classic script, no DOM: window.HM + module.exports.
   Used by handoverText() / hoRender() in tools/round/index.html. Pure helpers only: mode normalisation + header label, one-line trimming, and the
   "Discrepancies & Gaps" checks (blank fields, date mismatches, missing antibiotic day counts, overdue / undated tests). Keyword-free; nothing here edits patient data.
   The chosen mode is kept in localStorage HM.KEY and mirrored in the notebook state S.settings.hoMode (so it is in the JSON export / Drive file). Default = detailed (the long-standing output). */
(function (root) {
  "use strict";
  var HM = { KEY: "tk_handover_mode_v1", MODES: ["brief", "detailed"] };
  HM.norm = function (m) { return String(m || "").toLowerCase() === "brief" ? "brief" : "detailed"; };
  HM.label = function (m) { return HM.norm(m) === "brief" ? "BRIEF (verbal sign-out)" : "DETAILED (full chart-dated handover)"; };
  HM.header = function (mode, o) {
    o = o || {}; return "HANDOVER SUMMARY — " + HM.label(mode) + " — " + (o.stamp || o.today || "");
  };
  /* first sentence / line of a text, cut to max characters at a word boundary */
  HM.one = function (t, max) {
    var s = String(t == null ? "" : t).replace(/\*+/g, "").replace(/\s*\n\s*/g, " ").replace(/\s+/g, " ").trim();
    var k = s.search(/[.;](\s|$)/); if (k >= 8) s = s.slice(0, k);
    max = max || 110; if (s.length > max) s = s.slice(0, max - 1).replace(/\s+\S*$/, "") + "…";
    return s;
  };
  var iso = function (d) { return /^\d{4}-\d{2}-\d{2}/.test(String(d || "")) ? String(d).slice(0, 10) : ""; };
  /* p = notebook patient; o = {today:'YYYY-MM-DD', flags:[extra strings, e.g. HS.flags]} -> [string] */
  HM.gaps = function (p, o) {
    o = o || {}; p = p || {}; var t = iso(o.today), b = p.basics || {}, adm = iso(p.admitDate), g = [];
    if (!String(b.code || "").trim()) g.push("Code status is blank.");
    if (!String(b.allergies || "").trim()) g.push("Allergies are blank (not recorded).");
    if (!adm) g.push("Admission date is blank, so day counts cannot be checked.");
    if (/\b(dnr|comfort|no cpr)\b/i.test(b.code || "") && !String(b.codeConfirmed || "").trim()) g.push("Code status (" + b.code + ") has no confirmation date / person recorded.");
    if (String(b.sdmName || "").trim() && !String(b.sdmPhone || "").trim()) g.push("SDM " + b.sdmName + " has no phone number.");
    (p.abx || []).forEach(function (a) {
      if (!a) return; var n = a.drug || "antibiotic", s = iso(a.start);
      if (!s || !Number(a.days)) g.push(n + ": " + (!s ? "start date" : "planned duration") + " missing, so no antibiotic day count.");
      else if (t && s > t) g.push(n + ": start date " + s + " is in the future.");
    });
    (p.imaging || []).forEach(function (x) {
      var n = x.exam || x.mod || "imaging";
      if (!iso(x.date)) g.push(n + ": imaging has no date.");
      else if (t && iso(x.date) > t) g.push(n + ": imaging date " + x.date + " is in the future.");
      if (iso(x.date) && !x.reviewed) g.push(n + " (" + x.date + ") not yet reviewed.");
    });
    var undatedLabs = (p.labs || []).filter(function (l) { return !iso(l.date); }).length;
    if (undatedLabs) g.push(undatedLabs + " lab result" + (undatedLabs > 1 ? "s" : "") + " without a collection date.");
    (p.pending || []).filter(function (x) { return x && x.status !== "Reviewed"; }).forEach(function (x) {
      var n = x.test || x.text || "test";
      if (!iso(x.expected)) g.push(n + ": pending, no expected date.");
      else if (t && iso(x.expected) < t && x.status === "Pending") g.push(n + ": overdue (expected " + x.expected + ").");
    });
    (p.notes || []).forEach(function (n) {
      var d = iso(n && n.date); if (!d) return;
      if (adm && d < adm) g.push("Daily note dated " + d + " is before the admission date " + adm + ".");
      if (t && d > t) g.push("Daily note dated " + d + " is in the future.");
    });
    var fam = String(b.familyLog || "").split(/\n/).map(function (x) { return x.trim(); }).filter(Boolean);
    var undated = fam.filter(function (x) { return !/^(?:\w{3,9}\s+\d{1,2}|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2})\b/.test(x); }).length;
    if (undated) g.push(undated + " family / GOC log line" + (undated > 1 ? "s" : "") + " without a date.");
    var edd = iso((p.discharge || {}).edd); if (edd && t && edd < t) g.push("Target discharge date " + edd + " has passed.");
    (o.flags || []).forEach(function (f) { if (f && g.indexOf(f) < 0) g.push(f); });
    return g;
  };
  if (typeof module !== "undefined" && module.exports) module.exports = HM;
  root.HM = HM;
})(typeof window !== "undefined" ? window : globalThis);
