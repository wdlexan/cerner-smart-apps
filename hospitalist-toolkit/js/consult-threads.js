/* Consult threads: several tracked consults per patient, each = Stage 1 request (what we sent) -> Stage 2 specialist reply. Classic script, no DOM: window.CT + module.exports.
 * Entry (p.consults[i]) keeps every older field {service, consultant, date, status:'Requested'|'Seen'|'Following'|'Signed off', question, recs, followup, text, added} and adds
 *   id, request:{text, at:'YYYY-MM-DD HH:MM', to:'pager / ext', via:'manual'|'sbar'}, reply:{text, at, consultant}, esc:{path, ack, ackAt}, attachRaw (draft box text).
 * Status 'Requested' = awaiting a consult; anything else = completed. All of it is plain JSON in rounding-notebook-v1, so it persists and exports with the patient. */
(function (root, factory) { var api = factory(); if (typeof module === "object" && module.exports) module.exports = api; else root.CT = api; })(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var ALIAS = { "icu / critical care": "icu", "icu / outreach": "icu", "icu": "icu", "outreach": "icu", "ccu": "ccu", "surgery": "general surgery" };
  function svcKey(s) { var k = String(s || "").trim().toLowerCase().replace(/\s+/g, " "); return ALIAS[k] || k; }
  function two(n) { return (n < 10 ? "0" : "") + n; }
  function stamp(d) { d = d || new Date(); return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()) + " " + two(d.getHours()) + ":" + two(d.getMinutes()); }
  function dateOf(at) { return String(at || "").slice(0, 10); }
  function awaiting(c) { return !!c && c.status === "Requested"; }
  function badge(c) { return planned(c) ? "📋 Noted, request not logged" : awaiting(c) ? "⏳ Awaiting Consult" : "✅ Consult Completed"; }
  var nid = 0; function newId() { return "c" + Date.now().toString(36) + (++nid).toString(36); }
  function ensure(p) { p.consults = p.consults || []; p.consults.forEach(function (c) { if (c && !c.id) c.id = newId(); if (c && !Array.isArray(c.recs)) c.recs = []; }); return p.consults; }
  function findAwaiting(p, service, path) {
    var k = svcKey(service), out = -1; (p.consults || []).forEach(function (c, i) { if (awaiting(c) && svcKey(c.service) === k && (!path || (c.esc && c.esc.path === path))) out = i; }); return out;
  }
  /* o: {service, to, at, text, via, esc:{path}, question}. An open request from the same escalation path is updated, not duplicated. Returns {i, updated}. */
  function request(p, o) {
    ensure(p); o = o || {}; var at = o.at || stamp(), text = String(o.text || "").trim(), svc = o.service || "Other";
    var i = o.esc && o.esc.path ? findAwaiting(p, svc, o.esc.path) : -1;
    if (i >= 0) { var c0 = p.consults[i]; c0.request = Object.assign({}, c0.request, { text: text, at: at, to: o.to || (c0.request && c0.request.to) || "", via: o.via || "manual" }); c0.date = dateOf(at); return { i: i, updated: true }; }
    var k = svcKey(svc), d = k === "other" ? null : p.consults.filter(function (c) { return planned(c) && svcKey(c.service) === k; })[0];
    if (d) {
      d.request = { text: text, at: at, to: o.to || "", via: o.via || "manual" }; d.date = dateOf(at); if (o.consultant) d.consultant = o.consultant; if (o.question) d.question = o.question;
      if (o.esc && o.esc.path) d.esc = { path: o.esc.path, ack: false };
      return { i: p.consults.indexOf(d), updated: true };
    }
    var c = { id: newId(), service: svc, consultant: o.consultant || "", date: dateOf(at), status: "Requested", question: o.question || "", recs: [], followup: "", text: "", added: dateOf(at),
      request: { text: text, at: at, to: o.to || "", via: o.via || "manual" } };
    if (o.esc && o.esc.path) c.esc = { path: o.esc.path, ack: false };
    p.consults.push(c); return { i: p.consults.length - 1, updated: false };
  }
  /* parsed = parseConsult(raw): attaches the specialist note under the request, keeps the request, flips to completed */
  function reply(p, i, parsed, raw, now) {
    var c = (p.consults || [])[i]; if (!c || !raw) return null; parsed = parsed || {}; now = now || stamp();
    c.reply = { text: String(raw).trim(), at: now, consultant: parsed.consultant || c.consultant || "" };
    if (parsed.consultant) c.consultant = parsed.consultant; else if (!c.consultant) c.consultant = "";
    c.date = parsed.date || dateOf(now); c.text = c.reply.text;
    var have = (c.recs || []).map(function (r) { return String(r.text).toLowerCase(); });
    c.recs = (c.recs || []).concat((parsed.recs || []).filter(function (r) { return have.indexOf(String(r.text).toLowerCase()) < 0; }));
    if (parsed.followup) c.followup = parsed.followup;
    c.status = parsed.status && parsed.status !== "Requested" ? parsed.status : "Seen"; c.attachRaw = "";
    return c;
  }
  function ack(p, i, today) { var c = (p.consults || [])[i]; if (!c || !c.esc) return false; c.esc.ack = true; c.esc.ackAt = stamp(); if (c.esc.path) { p.escOff = p.escOff || {}; p.escOff[c.esc.path] = today || dateOf(c.esc.ackAt); } return true; }
  function counts(p) { var cs = (p.consults || []), recs = cs.reduce(function (a, c) { return a + (c.recs || []).filter(function (r) { return !r.done; }).length; }, 0), aw = cs.filter(awaiting).length; return { n: cs.length, awaiting: aw, recs: recs }; }
  function tabLabel(p) { var k = counts(p); if (!k.n) return "Consults"; var dx = (p.consults || []).filter(planned).length, aw = k.awaiting - dx; var x = [aw ? aw + " awaiting" : "", dx ? dx + " from Dx Plan" : "", k.recs ? k.recs + " rec" + (k.recs > 1 ? "s" : "") + " open" : ""].filter(Boolean); return "Consults (" + k.n + (x.length ? " · " + x.join(" · ") : "") + ")"; }
  function trunc(s, n) { s = String(s || "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1) + "…" : s; }
  /* handover / discharge lines. Awaiting consults say so; escalation requests are marked. */
  function lines(p, openOnly) {
    return (p.consults || []).filter(function (c) { return c && (!openOnly || awaiting(c) || (c.recs || []).some(function (r) { return !r.done; })); }).map(function (c) {
      var recs = (c.recs || []).filter(function (r) { return !openOnly || !r.done; });
      var st = planned(c) ? "Noted from Dx Plan, request not logged" : awaiting(c) ? "Awaiting consult" + (c.request && c.request.at ? ", requested " + c.request.at : "") : c.status;
      return "- " + name(c) + (c.consultant ? " (" + c.consultant + ")" : "") + (c.date && !awaiting(c) ? " " + c.date : "") + " [" + st + "]" + (c.esc ? (c.esc.ack ? " [escalation acknowledged]" : " [escalation SBAR sent]") : "") +
        (recs.length ? ": " + recs.map(function (r) { return trunc(r.text, 160).replace(/[.;]\s*$/, ""); }).join("; ") : "") + (c.followup ? " | Follow-up: " + c.followup : "") +
        (awaiting(c) && c.request && c.request.text && openOnly ? " | Asked: " + trunc(c.request.text, 140) : "");
    });
  }
  /* ---------- consults noted from Dx Plan ticks (js/dx-plan.js setItem) ----------
     Entry fields added: label (order text), source "dx-plan", dxRefs [{g, key, dx, label, why}], dxSnap (as created; an edit since then means the entry is kept on untick), dxKept.
     "why" is shown on the card only: it is never put in question / text, so no handover, summary or bundle text carries it. */
  var CONSULT_WORD = /\b(?:consult(?:s|ation|ations)?|referr?als?|refer|service|team)\b/i;
  var NOT_CONSULT = /^\s*(?:911|811|healthlink)\b|\bdebrief\b|\bfollow[\s-]?up with\b/i;
  var MONITORING = /\b(?:q\d|daily|weekly|hourly|vitals|monitor\w*|checks?|continuous|telemetry|repeat|target|i&o|spo2|exam\w*|chart|reassess\w*|recalculate|weights?|supervised|temperature|arterial line)\b/i;
  var SPECIALTY = /(?:olog(?:y|ist)\b|surgery|psychiatry|\bICU\b|critical care|palliative|dietitian|social work|physio|pharmacy|addiction|geriatric|physiatry)/i;
  function isConsult(item, section) {
    var t = String(item || ""); if (NOT_CONSULT.test(t)) return false;
    if (CONSULT_WORD.test(t)) return true;
    return /consult/i.test(String(section || "")) && SPECIALTY.test(t) && !MONITORING.test(t);
  }
  var MAP = [[/cardiac surg/i, "Cardiac Surgery"], [/vascular surg/i, "Vascular Surgery"], [/thoracic surg/i, "Thoracic Surgery"], [/general surg|acute care surg/i, "General Surgery"], [/neurosurg/i, "Neurosurgery"], [/plastic surg/i, "Plastic Surgery"],
    [/\bICU\b|critical care/i, "ICU / Critical Care"], [/\bCCU\b/i, "CCU"], [/nephrolog/i, "Nephrology"], [/cardiolog/i, "Cardiology"], [/respirolog/i, "Respirology"], [/gastroenterolog/i, "Gastroenterology"], [/hepatolog/i, "Hepatology"],
    [/infectious disease/i, "Infectious Diseases"], [/psychiatr/i, "Psychiatry"], [/neurolog(?!ical)/i, "Neurology"], [/endocrinolog/i, "Endocrinology"], [/h(?:a)?ematolog/i, "Hematology"], [/oncolog/i, "Oncology"], [/rheumatolog/i, "Rheumatology"],
    [/geriatric/i, "Geriatrics"], [/palliative/i, "Palliative Care"], [/orthop/i, "Orthopedics"], [/urolog/i, "Urology"], [/physiatr/i, "Physiatry / Rehab"], [/addiction/i, "Addictions"], [/social work/i, "Social Work"]];
  /* "Urgent Cardiology consult ..." -> "Cardiology"; anything that is not a known specialty (TAVI Heart Team, Botulinum toxin referral) -> "Other" */
  function serviceFor(item) {
    var core = String(item || "").replace(/\b(?:consult(?:ation)?|referr?al|program)\b.*$/i, "");
    var hit = MAP.filter(function (m) { return m[0].test(core); })[0];
    return hit ? hit[1] : "Other";
  }
  function name(c) { return c && c.service === "Other" && c.label ? c.label : (c && c.service) || "Other"; }
  var same = function (s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); };
  var snap = function (c) { return JSON.stringify([c.service, c.consultant || "", c.date || "", c.status, c.label || ""]); };
  function edited(c) { return snap(c) !== c.dxSnap || !!(c.request || c.reply || c.esc || c.text || c.followup || c.question || c.attachRaw || (c.recs || []).length); }
  function planned(c) { return awaiting(c) && c.source === "dx-plan" && !c.request; }   // noted from a Dx Plan, no request logged yet
  /* o: {item, why, section, g, key, dx} -> "added" | "linked" (same service already listed from a Dx Plan) | "" */
  function fromDx(p, o, today) {
    var label = String(o.item || "").split("||")[0].replace(/\s+/g, " ").trim();
    if (!label || !isConsult(label, o.section)) return "";
    var svc = serviceFor(label), ref = { g: o.g, key: o.key, dx: o.dx || "", label: label, why: o.why || "" };
    var have = ensure(p).filter(function (c) { return c && c.status !== "Signed off" && (svc !== "Other" ? svcKey(c.service) === svcKey(svc) : same(c.label) === same(label)); })[0];
    if (have) {
      if (have.source !== "dx-plan") return "";   // entered by hand: left alone
      have.dxRefs = (have.dxRefs || []).filter(function (r) { return r.g !== ref.g || r.key !== ref.key; }).concat(ref);
      delete have.dxKept; return "linked";
    }
    var day = today || dateOf(stamp());
    var c = { id: newId(), service: svc, consultant: "", date: day, status: "Requested", question: "", recs: [], followup: "", text: "", added: day, label: label, source: "dx-plan", dxRefs: [ref] };
    c.dxSnap = snap(c); p.consults.push(c); return "added";
  }
  /* untick: drop the reference; the entry goes only when no reference is left and nothing was done with it in Consults */
  function dropDx(p, g, key) {
    p.consults = (p.consults || []).filter(function (c) {
      if (!c || c.source !== "dx-plan" || !(c.dxRefs || []).some(function (r) { return r.g === g && r.key === key; })) return true;
      var was = edited(c);
      c.dxRefs = c.dxRefs.filter(function (r) { return r.g !== g || r.key !== key; });
      if (c.dxRefs.length) { if (!was) { c.label = c.dxRefs[0].label; c.dxSnap = snap(c); } return true; }
      if (was) { c.dxKept = true; return true; }
      return false;
    });
  }
  return { isConsult: isConsult, serviceFor: serviceFor, name: name, planned: planned, fromDx: fromDx, dropDx: dropDx, svcKey: svcKey, stamp: stamp, awaiting: awaiting, badge: badge, ensure: ensure, findAwaiting: findAwaiting, request: request, reply: reply, ack: ack, counts: counts, tabLabel: tabLabel, lines: lines };
});
