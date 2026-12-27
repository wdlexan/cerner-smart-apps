/* Hold / Stop / Increase / Remove on the notebook med list (no DOM). Used by the "Plan vs chart" card (tools/round/index.html) and the Meds window
   (js/meds-popout.js). Sets window.MedAct and, under Node, module.exports. Needs js/plan-gap.js (same brand -> generic drug matching as the gap check).
   Writes the fields the Meds tab already uses: m.dc ("At discharge") and m.why. These change the notebook only, never a Cerner order: p.planGap.handled
   remembers the action so the gap check can clear the gap and still remind you while the chart order stays active. */
(function (root) {
  "use strict";
  const PG = root.PG || (typeof require === "function" ? require("./plan-gap.js") : null);
  const MA = {};
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const HELD = "Held — restart later";
  const isHomeG = (g) => /home|documented|prescri|outpatient/i.test(g || ""), isInptG = (g) => !!g && !isHomeG(g);
  const copy = (x) => JSON.parse(JSON.stringify(x));
  const newId = () => "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const listOf = (p) => { p.admission = p.admission || {}; return (p.admission.meds = p.admission.meds || []); };

  MA.shortDate = (iso) => { const a = String(iso || "").split("-").map(Number); return a[1] && a[2] ? MON[a[1] - 1] + " " + a[2] : ""; };
  MA.status = (m) => { const t = ((m && m.dc) || "") + " " + ((m && m.group) || ""); return /stop|discontinu/i.test(t) ? "stopped" : /hold|held/i.test(t) ? "held" : "active"; };
  MA.ensureIds = (p) => { let ch = false; listOf(p).forEach((m) => { if (m && !m.id) { m.id = newId(); ch = true; } }); return ch; };
  /* target = {id} (that one row) or {name, groups} (every entry of that drug, home and inpatient) */
  MA.matches = (p, t) => { const ms = listOf(p); if (t.id) return ms.filter((m) => m && m.id === t.id);
    const g = t.groups && t.groups.length ? t.groups : PG._internal.medGroups(t.name);
    return ms.filter((m) => m && m.name && (g.length ? PG._internal.medGroups(m.name).some((x) => g.indexOf(x) >= 0) : norm(m.name) === norm(t.name))); };
  /* the entry "Increase" edits: an active inpatient one, else an active one, else the first */
  MA.primary = (list) => list.find((m) => isInptG(m.group) && MA.status(m) === "active") || list.find((m) => MA.status(m) === "active") || list[0] || null;

  const handledKeys = (t, list) => { const g = (t.groups && t.groups.slice()) || []; (list.length ? list.map((m) => m.name) : [t.name]).forEach((n) => PG._internal.medGroups(n).forEach((x) => { if (g.indexOf(x) < 0) g.push(x); })); return g.map(String); };

  /* action: 'hold' | 'stop' | 'increase' | 'remove' | 'resume'. opts: {reason, dose, freq}. Returns {action, name, undo} or null when there is nothing to do. */
  MA.apply = function (p, target, action, opts, today) {
    opts = opts || {}; const ms = listOf(p); MA.ensureIds(p);
    let list = MA.matches(p, target); const undo = { entries: [], handled: {} };
    if (!list.length && target.id) return null;
    const name = (list[0] && list[0].name) || target.name || "", day = MA.shortDate(today), why = String(opts.reason || "").trim();
    if (!list.length && action !== "remove") {                       // only the chart has it: add it to the notebook so it shows on handover
      const m = { id: newId(), name: String(target.name || "").replace(/^./, (c) => c.toUpperCase()), dose: "", route: "", freq: "", prn: false, group: "Inpatient", cls: [], dc: "Continue", added: true, nameSet: true };
      ms.push(m); list = [m]; undo.entries.push({ id: m.id, before: null });
    }
    if (action === "increase") list = [target.id ? list[0] : MA.primary(list)];
    list.forEach((m) => {
      if (!undo.entries.some((e) => e.id === m.id)) undo.entries.push({ id: m.id, before: copy(m), index: ms.indexOf(m) });
      if (action === "hold") { m.dc = HELD; m.why = "Held " + day + (why ? ": " + why : ""); }
      else if (action === "stop") { m.dc = "Stopped"; m.why = "Stopped " + day + (why ? ": " + why : ""); }
      else if (action === "resume") { m.dc = "Continue"; m.why = ""; }
      else if (action === "increase") {
        const was = [m.dose, m.freq].filter(Boolean).join(" ");
        if (opts.dose != null) m.dose = String(opts.dose).trim(); if (opts.freq != null) m.freq = String(opts.freq).trim();
        m.dc = "Dose changed"; m.why = "Increased " + day + (was ? " (was " + was + ")" : "") + (why ? ": " + why : ""); m.edited = true;
      }
    });
    if (action === "remove") list.forEach((m) => { const i = ms.indexOf(m); if (i >= 0) ms.splice(i, 1); });
    p.planGap = p.planGap || {}; const h = (p.planGap.handled = p.planGap.handled || {});
    handledKeys(target, list).forEach((k) => { undo.handled[k] = h[k] ? copy(h[k]) : null; if (action === "resume") delete h[k]; else h[k] = { action, date: today, name }; });
    return { action, name, undo };
  };

  /* puts back only what that action touched, so later edits to other meds survive */
  MA.undo = function (p, rec) {
    if (!rec || !rec.undo) return false; const ms = listOf(p);
    rec.undo.entries.slice().sort((a, b) => (a.index || 0) - (b.index || 0)).forEach((e) => {
      const i = ms.findIndex((m) => m && m.id === e.id);
      if (!e.before) { if (i >= 0) ms.splice(i, 1); }
      else if (i >= 0) ms[i] = copy(e.before);
      else ms.splice(Math.min(e.index == null ? ms.length : e.index, ms.length), 0, copy(e.before));
    });
    const h = ((p.planGap = p.planGap || {}).handled = p.planGap.handled || {});
    Object.keys(rec.undo.handled).forEach((k) => { if (rec.undo.handled[k]) h[k] = copy(rec.undo.handled[k]); else delete h[k]; });
    return true;
  };

  MA.done = (rec) => ({ hold: "Held", stop: "Stopped", increase: "Dose increased:", remove: "Removed", resume: "Resumed" })[rec.action] + " " + rec.name;

  root.MedAct = MA; if (typeof module !== "undefined" && module.exports) module.exports = MA;
})(typeof window !== "undefined" ? window : globalThis);
