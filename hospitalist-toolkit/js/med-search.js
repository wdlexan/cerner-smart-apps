/* Cross-patient medication search for the Rounding notebook. Read-only: never writes to a patient. Classic script (no DOM): window.MEDS + module.exports.
   An entry counts as active when it is not held / stopped and is on the inpatient list (or the patient has no inpatient list). Everything else is returned labelled, not counted. */
(function (root) {
  "use strict";
  const PRESETS = [
    { id: "opioid", label: "Narcotics / Opioids", terms: ["morphine", "hydromorphone", "dilaudid", "oxycodone", "oxyneo", "percocet", "fentanyl", "codeine", "tramadol", "tramacet", "methadone", "buprenorphine", "suboxone", "tapentadol", "meperidine", "demerol", "statex", "doloral"] },
    /* "regular" is matched only as regular insulin (a bare "regular" would also catch bowel "regular" orders) */
    { id: "insulin", label: "Insulin", terms: ["insulin", "aspart", "novorapid", "fiasp", "lispro", "humalog", "glulisine", "apidra", "humulin", "novolin", "nph", "glargine", "lantus", "basaglar", "toujeo", "detemir", "levemir", "degludec", "tresiba", "icodec", "awiqli", "novomix"] },
    { id: "anticoag", label: "Anticoagulants", terms: ["warfarin", "apixaban", "eliquis", "rivaroxaban", "xarelto", "edoxaban", "lixiana", "dabigatran", "pradaxa", "enoxaparin", "lovenox", "tinzaparin", "innohep", "dalteparin", "fragmin", "heparin"] }
  ];
  /* brand <-> generic, so typing either one finds both */
  const SAME = [["hydromorphone", "dilaudid"], ["morphine", "statex", "doloral"], ["oxycodone", "oxyneo", "percocet"], ["tramadol", "tramacet"], ["buprenorphine", "suboxone"], ["meperidine", "demerol"],
    ["aspart", "novorapid", "fiasp"], ["lispro", "humalog"], ["glulisine", "apidra"], ["glargine", "lantus", "basaglar", "toujeo"], ["detemir", "levemir"], ["degludec", "tresiba"], ["icodec", "awiqli"],
    ["apixaban", "eliquis"], ["rivaroxaban", "xarelto"], ["edoxaban", "lixiana"], ["dabigatran", "pradaxa"], ["enoxaparin", "lovenox"], ["tinzaparin", "innohep"], ["dalteparin", "fragmin"]];
  const NOT_A_DRUG = /pen needle|needles?\b|syringe|test strip|lancet|glucometer|heparin (?:lock )?flush|heparin lock/i;
  const HOME = /home|documented|prescri|outpatient/i;
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  function matcher(q) {
    const preset = q && q.preset && PRESETS.find(p => p.id === q.preset);
    if (preset) { const re = new RegExp("\\b(?:" + preset.terms.map(esc).join("|") + ")", "i"); return n => re.test(n) && !NOT_A_DRUG.test(n); }
    const t = String((q && q.text) || "").trim().toLowerCase();
    if (t.length < 2) return null;
    const terms = [t];
    SAME.forEach(g => { if (g.indexOf(t) >= 0) g.forEach(x => { if (x !== t) terms.push(x); }); });
    return n => { const s = n.toLowerCase(); return terms.some(x => s.indexOf(x) >= 0); };
  }
  const label = q => { const p = q && q.preset && PRESETS.find(x => x.id === q.preset); return p ? p.label : "“" + String((q && q.text) || "").trim() + "”"; };
  const line = m => {
    const prn = m.prn && !/\bPRN\b/i.test(m.freq || "") ? "PRN" : "";
    return [m.name, m.dose, m.route, m.freq, prn].map(x => String(x || "").trim()).filter(Boolean).join(" ");
  };
  /* the patient's list; an unparsed pasted med list is searched only when there are no structured entries */
  function entries(p) {
    const a = (p && p.admission) || {}, meds = (a.meds || []).filter(m => m && m.name);
    if (!meds.length) return String(a.medsRaw || "").split(/\n/).map(x => x.trim()).filter(Boolean).map(t => ({ name: t, text: t, note: /\b(?:held|hold|stop\w*|discontinu\w*)\b/i.test(t) ? "held / stopped (pasted list)" : "", tag: "pasted list" }));
    const hasInpt = meds.some(m => m.group && !HOME.test(m.group));
    return meds.map(m => {
      const st = (m.dc || "") + " " + (m.group || ""), home = HOME.test(m.group || "");
      let note = /stop|discontinu/i.test(st) ? "stopped" : /\bheld\b|\bhold\b/i.test(st) ? "held" : "";
      if (!note && home && hasInpt) note = "home list only, not on inpatient list";
      return { name: String(m.name), text: line(m), note: note, tag: !note && home ? "home list" : "" };
    });
  }
  /* -> {hits:[{id,name,room,potential,meds}], other:[same shape, inactive only], hiddenPotential:n} */
  function search(patients, q, opts) {
    const o = opts || {}, test = matcher(q), out = { hits: [], other: [], hiddenPotential: 0 };
    if (!test) return out;
    (patients || []).filter(p => p && p.status === "active").slice()
      .sort((a, b) => String(a.room || "~").localeCompare(String(b.room || "~"), undefined, { numeric: true }))
      .forEach(p => {
        const found = entries(p).filter(e => test(e.name));
        if (!found.length) return;
        if (p.potential && o.hidePotential) { out.hiddenPotential++; return; }
        const row = { id: p.id, name: p.name || "Unnamed", room: p.room || "—", potential: !!p.potential, meds: found };
        (found.some(e => !e.note) ? out.hits : out.other).push(row);
      });
    return out;
  }
  const summary = (r, q) => r.hits.length + " patient" + (r.hits.length === 1 ? "" : "s") + " on " + label(q);
  const medText = e => e.text + (e.note ? " [" + e.note + "]" : e.tag ? " [" + e.tag + "]" : "");
  function text(r, q) {
    const o = [summary(r, q)];
    const rows = list => list.forEach(p => { o.push(p.room + " · " + p.name + (p.potential ? " (potential)" : "")); p.meds.forEach(e => o.push("  - " + medText(e))); });
    rows(r.hits);
    if (r.other.length) { o.push("", "Not counted (held, stopped or home list only):"); rows(r.other); }
    return o.join("\n");
  }
  const api = { PRESETS: PRESETS, search: search, summary: summary, text: text, label: label, matcher: matcher };
  root.MEDS = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
