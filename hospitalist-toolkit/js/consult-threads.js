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
  function badge(c) { return awaiting(c) ? "⏳ Awaiting Consult" : "✅ Consult Completed"; }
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
  function tabLabel(p) { var k = counts(p); if (!k.n) return "Consults"; var x = [k.awaiting ? k.awaiting + " awaiting" : "", k.recs ? k.recs + " rec" + (k.recs > 1 ? "s" : "") + " open" : ""].filter(Boolean); return "Consults (" + k.n + (x.length ? " · " + x.join(" · ") : "") + ")"; }
  function trunc(s, n) { s = String(s || "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1) + "…" : s; }
  /* handover / discharge lines. Awaiting consults say so; escalation requests are marked. */
  function lines(p, openOnly) {
    return (p.consults || []).filter(function (c) { return c && (!openOnly || awaiting(c) || (c.recs || []).some(function (r) { return !r.done; })); }).map(function (c) {
      var recs = (c.recs || []).filter(function (r) { return !openOnly || !r.done; });
      var st = awaiting(c) ? "Awaiting consult" + (c.request && c.request.at ? ", requested " + c.request.at : "") : c.status;
      return "- " + c.service + (c.consultant ? " (" + c.consultant + ")" : "") + (c.date && !awaiting(c) ? " " + c.date : "") + " [" + st + "]" + (c.esc ? (c.esc.ack ? " [escalation acknowledged]" : " [escalation SBAR sent]") : "") +
        (recs.length ? ": " + recs.map(function (r) { return trunc(r.text, 160).replace(/[.;]\s*$/, ""); }).join("; ") : "") + (c.followup ? " | Follow-up: " + c.followup : "") +
        (awaiting(c) && c.request && c.request.text && openOnly ? " | Asked: " + trunc(c.request.text, 140) : "");
    });
  }
  return { svcKey: svcKey, stamp: stamp, awaiting: awaiting, badge: badge, ensure: ensure, findAwaiting: findAwaiting, request: request, reply: reply, ack: ack, counts: counts, tabLabel: tabLabel, lines: lines };
});
