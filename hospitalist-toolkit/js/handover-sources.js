/* Source-labelled excerpts + cross-note checks for the outgoing handover summary (classic script, no DOM: window.HS + module.exports).
   Used by handoverText() in tools/round/index.html. Groups what the three note types say, by type and date, so the summary (or the AI rewrite) can catch conflicts:
     ADMISSION NOTE  = p.admission.raw (dated p.admitDate)
     DAILY NOTES     = p.notes[] {date,text} (every note, complete text, oldest first; the cross-note checks read the latest 3)
     HANDOVER NOTES  = p.priorHandover {rawText,fromPhysician,handoverDate,importedAt} and p.handoverImport {raw,importedAt} (previous physician's handover)
   Flags are keyword checks (unverified decision support); nothing here edits patient data. */
(function (root) {
  "use strict";
  var HS = {};
  /* max 0 = no cap. The bullet strip leaves a minus sign in front of a number ("-1.2 L") alone. */
  var clean = function (t, max) {
    var s = String(t == null ? "" : t).replace(/\r/g, "").split("\n").map(function (l) { return l.replace(/^\s*(?!-\d)[-•*]+\s*/, "").trim(); }).filter(Boolean).join(" | ").replace(/\s+/g, " ");
    return max && s.length > max ? s.slice(0, max - 1).replace(/\s+\S*$/, "") + "…" : s;
  };
  var CODES = [["Full code", /\bfull code\b|\bfull resus\w*/gi], ["DNR", /\bDNR\b|do not resuscitate|\bno CPR\b/gi], ["Comfort care", /\bcomfort (?:care|measures|focused)\b/gi]];
  /* last positively-stated code status in a text ("not DNR" / "no DNR" is skipped) */
  HS.code = function (text) {
    var best = null, t = String(text || "");
    CODES.forEach(function (c) { var re = new RegExp(c[1].source, "gi"), m; while ((m = re.exec(t))) { if (/\b(?:not|no|non|never)[- ]?\s*$/i.test(t.slice(Math.max(0, m.index - 8), m.index))) continue; if (!best || m.index > best.i) best = { code: c[0], i: m.index }; } });
    return best ? best.code : "";
  };
  var iso = function (d) { return /^\d{4}-\d{2}-\d{2}/.test(String(d || "")) ? String(d).slice(0, 10) : ""; };
  /* sources: [{type:'Admission note'|'Daily note'|'Handover note', date, from, text}] oldest first within type */
  HS.sources = function (p) {
    var out = [], a = (p.admission && p.admission.raw) || "";
    if (a.trim()) out.push({ type: "Admission note", date: iso(p.admitDate), text: a });
    (p.notes || []).filter(function (n) { return n && String(n.text || "").trim(); }).slice().sort(function (x, y) { return String(x.date || "").localeCompare(String(y.date || "")); })
      .forEach(function (n) { out.push({ type: "Daily note", date: iso(n.date), text: n.text }); });
    var h = p.priorHandover || {};
    if (String(h.rawText || "").trim()) out.push({ type: "Handover note", date: iso(h.handoverDate) || iso(h.importedAt), from: h.fromPhysician || "", text: h.rawText });
    var hi = p.handoverImport || {};
    if (String(hi.raw || "").trim()) out.push({ type: "Handover note", date: iso(hi.importedAt), from: "imported Overview & DC", text: hi.raw });
    return out;
  };
  /* o: {abx:[{drug,day}]} computed antibiotic day counts from the Antibiotics tab */
  HS.flags = function (p, o) {
    o = o || {}; var all = HS.sources(p), fl = [], adm = iso(p.admitDate);
    var recent = all.filter(function (s) { return s.type === "Daily note"; }).slice(-3);
    var src = all.filter(function (s) { return s.type !== "Daily note" || recent.indexOf(s) >= 0; });
    var dailyDates = src.filter(function (s) { return s.type === "Daily note" && s.date; }).map(function (s) { return s.date; }).sort();
    var newestDaily = dailyDates[dailyDates.length - 1] || "";
    src.forEach(function (s) {
      if (adm && s.date && s.date < adm && s.type !== "Admission note") fl.push(s.type + " dated " + s.date + " is before the admission date " + adm + ".");
      if (s.type === "Handover note" && s.date && newestDaily && s.date < newestDaily) fl.push("Handover note (" + s.date + ") is older than the latest daily note (" + newestDaily + "): its plans may be out of date.");
    });
    var byCode = {}, chart = HS.code((p.basics && p.basics.code) || "");
    src.forEach(function (s) { var c = HS.code(s.text); if (c) (byCode[c] = byCode[c] || []).push(s.type + (s.date ? " " + s.date : "")); });
    var cs = Object.keys(byCode);
    if (cs.length > 1) fl.push("Code status differs between notes: " + cs.map(function (c) { return c + " (" + byCode[c].join(", ") + ")"; }).join(" vs ") + (chart ? "; Basics says " + (p.basics.code) : "") + ".");
    else if (cs.length === 1 && chart && chart !== cs[0]) fl.push("Code status in notes (" + cs[0] + ", " + byCode[cs[0]].join(", ") + ") differs from Basics (" + p.basics.code + ").");
    (o.abx || []).forEach(function (a) {
      if (!a || !a.drug) return; var seen = {}, d = String(a.drug).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      src.forEach(function (s) { var m = new RegExp(d + "[^.\\n]{0,40}?\\bday\\s*(\\d{1,2})\\b", "i").exec(s.text); if (m && +m[1] !== +a.day) seen[s.type + (s.date ? " " + s.date : "")] = m[1]; });
      Object.keys(seen).forEach(function (k) { fl.push(a.drug + " day count: " + k + " says day " + seen[k] + ", Antibiotics tab says day " + a.day + "."); });
    });
    return fl;
  };
  HS.lines = function (p, o) {
    var src = HS.sources(p), L = [];
    if (!src.length) return L;
    L.push("SOURCE NOTES (by type and date, for cross-checking; the sections above are built from the chart):");
    src.forEach(function (s) { L.push("[" + s.type + (s.date ? " " + s.date : " (undated)") + (s.from ? ", " + s.from : "") + "] " + clean(s.text, s.type === "Daily note" ? 0 : 700)); });
    var fl = HS.flags(p, o);
    L.push(fl.length ? "INCONSISTENCIES TO CHECK:" : "Inconsistencies: none found by keyword check.");
    fl.forEach(function (f) { L.push("⚠ " + f); });
    if (!src.some(function (s) { return s.type === "Handover note"; })) L.push("(No previous handover note on file.)");
    return L;
  };
  if (typeof module !== "undefined" && module.exports) module.exports = HS;
  root.HS = HS;
})(typeof window !== "undefined" ? window : globalThis);
