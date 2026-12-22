/* Move a Home medication into the active Inpatient list (classic script, no DOM: window.MP + module.exports).
   Meds live in one flat list, p.admission.meds, each with {name, dose, route, freq, prn, group, cls[], dc, ...}; Home meds have a group such as "Home", inpatient meds anything else ("Inpatient", ...).
   deps = {medKeys(name) -> Set of generic keys, isHome(group) -> bool, medClass(name) -> [class names]} (the notebook page passes its own helpers).
   MP.plan builds one entry per home med (editable draft + duplicate / dose-mismatch finding); MP.apply adds / replaces / skips per entry, keeps the Home item (flagged "Started inpatient"),
   and logs every change in p.discharge.medChanges (read by the discharge summary and the Overview & DC style summaries). Never touches notes. Unverified decision support: check every dose. */
(function (root) {
  "use strict";
  var MP = {};
  var norm = function (s) { return String(s == null ? "" : s).toLowerCase().replace(/\s+/g, ""); };
  MP.norm = norm;
  /* where promoted meds go: an existing "Inpatient…" group, else the first non-home group, else "Inpatient" */
  MP.targetGroup = function (meds, deps) {
    var gs = []; (meds || []).forEach(function (m) { var g = m && m.group; if (g && !deps.isHome(g) && gs.indexOf(g) < 0) gs.push(g); });
    return gs.filter(function (g) { return /^inpatient/i.test(g); })[0] || gs[0] || "Inpatient";
  };
  MP.isInpatient = function (m, deps) { return !!(m && m.name && m.group && !deps.isHome(m.group)); };
  /* the inpatient med with the same active ingredient: kind "same" (same dose + route) or "dose" (different dose / route / schedule) */
  MP.findDup = function (meds, home, deps, draft) {
    var k = deps.medKeys(draft ? draft.name : home.name), d = draft || home, hit = null;
    (meds || []).forEach(function (m) {
      if (hit || m === home || !MP.isInpatient(m, deps)) return;
      var mk = deps.medKeys(m.name), shared = false; mk.forEach(function (x) { if (k.has(x)) shared = true; });
      if (!shared) return;
      var same = norm(m.dose) === norm(d.dose) && norm(m.route) === norm(d.route) && norm(m.freq) === norm(d.freq) && !!m.prn === !!d.prn;
      hit = { med: m, kind: same ? "same" : "dose" };
    });
    return hit;
  };
  MP.plan = function (meds, homeMeds, deps) {
    return (homeMeds || []).filter(function (h) { return h && h.name && deps.isHome(h.group); }).map(function (h) {
      var draft = { name: h.name, dose: h.dose || "", route: h.route || "", freq: h.freq || "", prn: !!h.prn };
      var dup = MP.findDup(meds, h, deps, draft);
      return { home: h, draft: draft, dup: dup, decision: dup ? "skip" : "add" };
    });
  };
  var line = function (d) { return [d.name.replace(/\s*\(.*?\)\s*/g, " ").trim(), d.dose, d.route, String(d.freq || "").replace(/,?\s*Start:.*$/i, "")].filter(Boolean).join(" ") + (d.prn ? " PRN" : ""); };
  MP.line = line;
  MP.apply = function (p, entries, deps, opts) {
    opts = opts || {}; var today = opts.today || new Date().toISOString().slice(0, 10);
    var ms = (p.admission.meds = p.admission.meds || []), target = opts.group || MP.targetGroup(ms, deps), out = { added: 0, replaced: 0, skipped: 0, log: [] };
    p.discharge = p.discharge || {}; p.discharge.medChanges = p.discharge.medChanges || [];
    (entries || []).forEach(function (e) {
      var h = e.home, d = e.draft || {}, dec = e.decision || (e.dup ? "skip" : "add");
      if (dec === "skip" || !h || !String(d.name || "").trim()) { out.skipped++; return; }
      var cls = (h.cls && h.cls.length ? h.cls.slice() : deps.medClass ? deps.medClass(d.name) : []), now;
      var dup = MP.findDup(ms, h, deps, d);           // re-check against the list as it is now
      if (dup && dec === "replace") {
        now = dup.med; now.name = d.name; now.dose = d.dose; now.route = d.route; now.freq = d.freq; now.prn = !!d.prn; now.cls = cls; now.group = now.group || target; now.promotedFrom = today; out.replaced++;
      } else if (dup && dec !== "add") { out.skipped++; return; }
      else {
        now = { name: d.name, dose: d.dose, route: d.route, freq: d.freq, prn: !!d.prn, group: target, cls: cls, dc: "Continue", added: true, nameSet: true, src: "home", promotedFrom: today, startDate: today };
        ms.push(now); out.added++;
      }
      h.inptStarted = true; h.inptStartedOn = today;   // Home item stays; the row shows "Started inpatient"
      var changed = norm(h.dose) !== norm(d.dose), type = changed ? "Dose changed" : "Continued in hospital", med = line(d);
      var reason = "Moved from Home list to Inpatient" + (changed ? " — home " + (h.dose || "[__]") + " → inpatient " + (d.dose || "[__]") : "") + (dec === "replace" ? " (replaced the existing inpatient order)" : "");
      var key = (type + "|" + med).toLowerCase();
      if (!p.discharge.medChanges.some(function (x) { return x && (x.type + "|" + x.med).toLowerCase() === key; })) { p.discharge.medChanges.push({ type: type, med: med, reason: reason, src: "promote" }); out.log.push(med); }
    });
    return out;
  };
  /* counts shown in the headers: Home (N), Inpatient (N) and their Scheduled / PRN sub-counts */
  MP.counts = function (meds, deps) {
    var c = { home: { n: 0, sch: 0, prn: 0 }, inpt: { n: 0, sch: 0, prn: 0 } };
    (meds || []).forEach(function (m) { if (!m || !m.name) return; var s = deps.isHome(m.group) ? c.home : (m.group ? c.inpt : null); if (!s) return; s.n++; if (m.prn) s.prn++; else s.sch++; });
    return c;
  };
  root.MP = MP;
  if (typeof module !== "undefined" && module.exports) module.exports = MP;
})(typeof window !== "undefined" ? window : globalThis);
