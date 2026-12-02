/* "Barriers to Discharge" detector for the Rounding notebook's Discharge tab (no DOM).
   Loaded by tools/round/index.html as <script src="../../js/discharge-barriers.js">; sets window.DB and, under Node, module.exports.
   scan(p, o) reads the patient object p (admission note + meds, notes, labs, pending tests, consults, physio, discharge) plus what the page computes for it in o
   (o.abx, o.o2, o.vitals, o.alerts, o.physio, o.fall) and returns the barriers in 4 domains. The page shows them as an editable text box stored in p.discharge
   (barriers = the text, barriersEdited, barrierAuto = the lines the last scan wrote), so it is saved in localStorage 'rounding-notebook-v1' and in its JSON export.
   Rules are keyword / threshold based decision support (UNVERIFIED): edit the list by hand whenever it is wrong. */
(function (root) {
  "use strict";
  const DB = {};
  DB.DOMAINS = [
    { id: "med", title: "Medical / Active Treatments" },
    { id: "func", title: "Functional / Mobility" },
    { id: "pend", title: "Pending Diagnostics / Consults" },
    { id: "soc", title: "Social / Disposition / Cognition" }
  ];
  const ADDED = "Added by you";
  const uniq = (a) => a.filter((x, i) => a.indexOf(x) === i);
  const dLabel = (iso) => { const a = String(iso || "").split("-").map(Number); return a.length === 3 && a[0] ? new Date(Date.UTC(a[0], a[1] - 1, a[2])).toLocaleDateString("en-CA", { month: "short", day: "numeric", timeZone: "UTC" }) : ""; };
  const clip = (t, n) => { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };
  const active = (m) => m && m.name && !/stop|discontinu|hold/i.test((m.dc || "") + " " + (m.group || ""));
  const FLUID = /\b(?:sodium chloride|normal saline|\bNS\b|lactated ringer|ringer|dextrose|\bD5\w*|plasma-?lyte|saline (?:lock|flush)|flush)\b/i;

  /* everything written about the patient, as one text (admission note, problems, notes, Basics text, PT / OT note, reason) */
  function corpus(p) {
    const a = p.admission || {}, b = p.basics || {}, parts = [a.raw, p.reason, p.physio && p.physio.note];
    (a.problems || []).filter((x) => x && x.text && x.status !== "Resolved").forEach((x) => parts.push(x.text + " " + (x.plan || "")));
    (p.notes || []).forEach((n) => parts.push(n && n.text)); Object.keys(b).forEach((k) => { if (typeof b[k] === "string") parts.push(b[k]); });
    return parts.filter(Boolean).join("\n");
  }
  const NEG = /\b(?:no|not|never|denies|denied|without|negative for|nil|r\/o|rule out)\s+(?:\w+\s+){0,3}$/i, DONE = /^\s*(?:has |have |is |was )?(?:resolved|cleared|improved|ruled out|negative)/i;
  /* matches of re not negated ("no dementia") and not marked resolved ("delirium resolved") */
  function hits(text, re) {
    const out = [], g = new RegExp(re.source, "gi"); let m;
    while ((m = g.exec(text))) { const s = text.slice(Math.max(0, m.index - 40), m.index), cut = Math.max(s.lastIndexOf("."), s.lastIndexOf("\n"), s.lastIndexOf(";"), s.lastIndexOf(",")), pre = cut >= 0 ? s.slice(cut + 1) : s;
      if (NEG.test(pre) || DONE.test(text.slice(m.index + m[0].length, m.index + m[0].length + 20))) continue; out.push(m[0]); }
    return out;
  }
  const SOCIAL = [
    [/\blives? alone\b/, "Lives alone"], [/\bno (?:home |family |social )?supports?\b|\bno one at home\b|\bno caregiver\b|\bunable to return home\b/, "No home support", true],
    [/\bdementia\b|\bcognitive impairment\b/, "Dementia / cognitive impairment"], [/\bdelirium\b/, "Delirium"],
    [/\bLTC\b|long[- ]term care/, "LTC being considered"], [/\b(?:sub-?acute )?rehab\b|\bgeriatric rehab\b|\bGR\b/, "Rehab being considered"],
    [/\bawaiting placement\b|\bpending placement\b|\bplacement (?:pending|needed)\b|\bwaiting for (?:a )?(?:bed|placement)\b/, "Awaiting placement"],
    [/\bGOC\b|\bgoals of care\b/, "Goals-of-care discussion (GOC)"]
  ];
  const DISPO_NEEDS = { "Assisted living": "assisted living bed / assessment", "Long-term care": "LTC bed / assessment", "Rehab / GR": "rehab bed / acceptance", "Transitional care": "transitional care bed", "Other hospital": "transfer acceptance", "Home with home care": "home care start", Hospice: "hospice bed / services" };
  const STAIRS = /\b(?:unsafe (?:for |on )?(?:stairs|home)|stairs? (?:are |is )?(?:unsafe|not safe)|not safe (?:for|on) stairs|unable (?:to (?:do|manage|climb) )?stairs|unsafe home|home environment (?:is )?(?:unsafe|not safe)|home not safe)\b/i;

  /* { domains:{med,func,pend,soc}, count } */
  DB.scan = function (p, o) {
    o = o || {}; const now = o.now || "", d = { med: [], func: [], pend: [], soc: [] }, text = corpus(p), a = p.admission || {};
    // 1. medical / active treatments
    (o.abx || []).forEach((x) => { if (/\biv\b|intraven/i.test(x.route || "")) d.med.push("IV antibiotic: " + x.drug + (x.day && x.days ? " (day " + x.day + "/" + x.days + ")" : "")); });
    const abxNames = (o.abx || []).map((x) => String(x.drug || "").toLowerCase().split(/\s+/)[0]);
    const iv = uniq((a.meds || []).filter((m) => active(m) && !/home|prescri|outpatient/i.test(m.group || "") && (/\biv\b|intraven|ivpb/i.test(m.route || "") || /\b(?:iv|intravenous)\b/i.test(m.name)) && !FLUID.test(m.name)).map((m) => String(m.name).replace(/\(.*?\)/g, " ").trim().split(/\s+/)[0].toLowerCase()).filter((n) => abxNames.indexOf(n) < 0));
    if (iv.length) d.med.push("IV medications: " + iv.slice(0, 5).join(", ") + (iv.length > 5 ? " +" + (iv.length - 5) : ""));
    if (o.o2 && o.o2.on) d.med.push("Supplemental O2: " + [o.o2.flow != null ? o.o2.flow + " L" : "", o.o2.device].filter(Boolean).join(" ") + (o.o2.flow == null && !o.o2.device ? "required" : ""));
    const v = o.vitals || {}, un = []; if (v.tmax >= 38) un.push("T " + v.tmax); if (v.sbp < 90) un.push("SBP " + v.sbp); if (v.hr > 120 || v.hr < 50) un.push("HR " + v.hr); if (v.rr >= 28) un.push("RR " + v.rr); if (v.spo2 < 90) un.push("SpO2 " + v.spo2 + "%");
    if (un.length) d.med.push("Unstable vitals: " + un.join(", "));
    (o.alerts || []).forEach((t) => d.med.push("Unreviewed safety alert: " + t));
    // 2. functional / mobility
    const ph = o.physio, ps = p.physio && p.physio.summary, assist = ps && /(?:1|2)-person assist|mechanical lift/i.test(ps.mobility || "") ? ps.mobility.match(/(?:1|2)-person assist|mechanical lift/ig).join(", ") : "";
    if (ph && (ph.key === "red" || ph.key === "blue")) d.func.push("Physio " + ph.name + " (" + ph.title + ")" + (assist ? ": " + assist : ph.short ? ": " + ph.short : ""));
    else if (assist) d.func.push("Transfers need assistance: " + assist);
    if (STAIRS.test(text)) d.func.push("Unsafe stairs / home environment");
    if (o.fall && o.fall.on) d.func.push("High fall risk" + (o.fall.reasons && o.fall.reasons.length ? " (" + clip(o.fall.reasons.join("; "), 80) + ")" : ""));
    // 3. pending diagnostics / consults
    (p.pending || []).forEach((x) => { if (!x || !(x.test || "").trim() || /^(?:Reviewed|Follow up after discharge)$/.test(x.status || "")) return;
      d.pend.push((x.status === "Resulted – needs review" ? "Result to review: " : "Awaiting: ") + clip(x.test, 60) + (x.status !== "Resulted – needs review" && x.expected ? " (expected " + dLabel(x.expected) + ")" : "")); });
    (p.loop || []).forEach((x) => { if (x && x.status === "Awaiting") d.pend.push((x.kind === "consult" ? "Consult awaited: " : "Awaiting result: ") + clip(x.text.replace(/^Consult\s+/i, ""), 60)); });
    (p.consults || []).forEach((c) => { if (!c || c.status === "Signed off") return; const open = (c.recs || []).filter((r) => !r.done).length;
      if (c.status === "Requested") d.pend.push("Consult not yet seen: " + (c.service || "specialist")); else if (open) d.pend.push("Consult recommendations open: " + (c.service || "specialist") + " (" + open + ")"); });
    // 4. social / disposition / cognition
    SOCIAL.forEach(([re, label, raw]) => { if (raw ? new RegExp(re.source, "i").test(text) : hits(text, re).length > 0) d.soc.push(label); });   // raw: the pattern itself starts with "no", so no negation check
    const dispo = (p.discharge && p.discharge.dispo) || ""; if (DISPO_NEEDS[dispo]) d.soc.push("Disposition " + dispo + ": " + DISPO_NEEDS[dispo] + " needed");
    if (root.BS && p.baseline) { const bl = root.BS.barrierLines(p); d.func.push(...bl.func); d.soc.push(...bl.soc); }   // Baseline & Social (SDOH) card in Basics (js/baseline-sdoh.js)
    DB.DOMAINS.forEach((x) => (d[x.id] = uniq(d[x.id])));
    return { domains: d, count: DB.DOMAINS.reduce((n, x) => n + d[x.id].length, 0) };
  };
  /* the editable text: domain headings + "- " lines (empty when there is nothing) */
  DB.text = (scan) => DB.DOMAINS.filter((x) => scan.domains[x.id].length).map((x) => x.title + ":\n" + scan.domains[x.id].map((l) => "- " + l).join("\n")).join("\n");
  DB.autoLines = (scan) => DB.DOMAINS.reduce((a, x) => a.concat(scan.domains[x.id]), []).map((l) => norm(l));
  const norm = (l) => String(l || "").replace(/^\s*[-•*]\s*/, "").replace(/\s+/g, " ").trim().toLowerCase();
  const isHeading = (l) => /^[^-•*\s][^\n]{1,70}:\s*$/.test(l.trim());
  /* the barrier lines of a (possibly hand-edited) text, by domain heading: { all, byDomain:{med,func,pend,soc,other} } */
  DB.parse = function (text) {
    const by = { med: [], func: [], pend: [], soc: [], other: [] }, all = []; let cur = "other";
    String(text || "").split(/\n/).forEach((raw) => { const l = raw.trim(); if (!l) return;
      if (isHeading(l)) { const dom = DB.DOMAINS.find((x) => l.toLowerCase().replace(/:\s*$/, "") === x.title.toLowerCase()); cur = dom ? dom.id : "other"; return; }
      const t = l.replace(/^[-•*]\s*/, "").trim(); if (!t) return; by[cur].push(t); all.push(t); });
    return { all, byDomain: by };
  };
  DB.count = (text) => DB.parse(text).all.length;
  DB.plain = (text) => DB.parse(text).all.join("; ");
  /* Refresh from Chart: the new scan, plus the lines the user added by hand (anything not written by the previous scan) under "Added by you:" */
  DB.merge = function (currentText, lastAuto, scan) {
    const auto = {}; (lastAuto || []).forEach((l) => (auto[norm(l)] = 1)); const scanLines = {}; DB.autoLines(scan).forEach((l) => (scanLines[l] = 1));
    const user = DB.parse(currentText).all.filter((l) => !auto[norm(l)] && !scanLines[norm(l)]), base = DB.text(scan);
    return { text: base + (user.length ? (base ? "\n" : "") + ADDED + ":\n" + user.map((l) => "- " + l).join("\n") : ""), user };
  };

  root.DB = DB;
  if (typeof module !== "undefined" && module.exports) module.exports = DB;
})(typeof window !== "undefined" ? window : globalThis);
