/* Import a previous hospitalist handover written in the Overview & DC layout (classic script, no DOM: window.HI + module.exports).
   Stored per patient as p.handoverImport = {raw, importedAt, overview[], status[], issues[{n,text,abx[],pending[],ifThen[]}], meds[], target, targetISO}.
   It never touches the outgoing handover text or other patient fields; HI.useTarget is the only function that writes elsewhere (discharge date, and only when told to). */
(function (root) {
  "use strict";
  var HI = {};
  var HEADS = [
    ["overview", /^(?:patient\s+)?overview(?:\s*(?:&|and)\s*course)?|^(?:hospital\s+)?course|^summary$/i],
    ["status", /^current\s+status(?:\s*(?:&|and)\s*vitals)?|^vitals?(?:\s*(?:&|and)\s*(?:current\s+)?status)?|^status$/i],
    ["issues", /^issues?\s*(?:\/|&|and)?\s*plans?|^problems?(?:\s*(?:\/|&|and)\s*plans?)?|^plan$/i],
    ["meds", /^med(?:ication)?s?\s+changes?|^medication\s+changes/i],
    ["dc", /^discharge(?:\s*(?:&|and)\s*follow[\s-]*up)?(?:\s+plan)?|^d\/c|^dispo(?:sition)?/i]
  ];
  var clean = function (s) { return String(s == null ? "" : s).replace(/[\u00A0\u2000-\u200A\u202F]/g, " ").replace(/[ \t]+/g, " ").trim(); };
  var unb = function (s) { return clean(s).replace(/^(?:[-•·*]|\[\s?[x ]?\s?\])\s*/, ""); };
  var headOf = function (line) {
    var l = clean(line).replace(/^#{1,6}\s*/, "").replace(/\*+/g, "").replace(/:\s*$/, "");
    if (!l || /^\d+[.)]\s/.test(l) || /^[-•·*]\s/.test(l)) return null;
    for (var i = 0; i < HEADS.length; i++) if (HEADS[i][1].test(l) && l.length < 70) return [HEADS[i][0], l];
    return null;
  };
  var IF = /\bif\b[^.;|]*?(?:,|\bthen\b|->|→)[^.;|]*/gi;
  HI.parse = function (raw, opts) {
    opts = opts || {};
    var r = { raw: String(raw || ""), overview: [], status: [], issues: [], meds: [], followup: [], target: "", targetISO: "" };
    var cur = null, issue = null;
    String(raw || "").replace(/\r/g, "").split("\n").forEach(function (ln) {
      var h = headOf(ln);
      if (h) {
        cur = h[0]; issue = null;
        var m = h[1].match(/target\s*:\s*([^)]*)/i);
        if (m) r.target = clean(m[1]);
        return;
      }
      var t = clean(ln); if (!t || !cur) return;
      if (cur === "issues") {
        var n = t.match(/^(\d{1,2})[.)]\s*(.*)$/), b = /^[-•·]\s+(.+):$/.exec(t);
        if (b) { issue = { n: r.issues.length + 1, title: clean(b[1]), detail: "", text: clean(b[1]) + ":" }; r.issues.push(issue); }
        else if (n) { issue = { n: Number(n[1]), text: clean(n[2]) }; r.issues.push(issue); }
        else if (issue) { issue.text += " " + unb(t); if (issue.title !== undefined) issue.detail = clean(issue.detail + " " + unb(t)); }
        else r.issues.push((issue = { n: r.issues.length + 1, text: unb(t) }));
      } else if (cur === "dc") { r.followup.push(unb(t)); }
      else r[cur].push(unb(t));
    });
    var tm = r.followup.join(" ").match(/\b(?:target|edd|d\/c|discharge)(?:\s+date)?\s*[:\-]?\s*((?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+)?([A-Za-z]{3,9}\.?\s+\d{1,2}|\d{4}-\d{2}-\d{2})/i);
    if (!r.target && tm) r.target = clean((tm[1] || "") + tm[2]);
    if (/^(?:tbd|\[?_*\]?|n\/a|-)$/i.test(r.target)) r.target = "";
    if (r.target && opts.dcParse) r.targetISO = opts.dcParse("DC " + r.target, opts.today) || "";
    r.issues.forEach(function (i) {
      i.abx = (i.text.match(/[A-Za-z][A-Za-z\-\/ ]{2,28}?\s(?:IV|PO)?\s*day\s+\d+\s+of\s+\d+(?:\s*\([^)]*\))?/gi) || []).map(clean);
      i.pending = [];
      var pm = i.text.match(/pending\s*:\s*([^\]|]+)/i); if (pm) i.pending = pm[1].split(/,\s*/).map(clean).filter(Boolean);
      i.ifThen = (i.text.match(IF) || []).map(clean);
    });
    r.found = r.overview.length + r.status.length + r.issues.length + r.meds.length + r.followup.length;
    return r;
  };
  HI.blank = function () { return null; };
  HI.save = function (p, parsed, now) { p.handoverImport = Object.assign({}, parsed, { importedAt: now || "" }); return p.handoverImport; };
  HI.clear = function (p) { delete p.handoverImport; };
  /* only writes the discharge date: when empty, or when force is true (the caller asks the user first). Returns "set" | "same" | "conflict" | "none". */
  HI.useTarget = function (p, force) {
    var h = p.handoverImport; if (!h || !h.targetISO) return "none";
    p.discharge = p.discharge || {};
    if (p.discharge.edd === h.targetISO) return "same";
    if (p.discharge.edd && !force) return "conflict";
    p.discharge.edd = h.targetISO; p.discharge.eddManual = true; delete p.discharge.eddAuto; return "set";
  };
  /* same layout as the outgoing Overview & DC text, so the imported note can be compared or copied back */
  HI.format = function (h) {
    var b = function (a) { return (a && a.length ? a : ["[__]"]).map(function (x) { return "- " + x; }); };
    var o = ["Patient Overview & Course"].concat(b(h.overview), ["Current Status & Vitals"], b(h.status), ["Issues/Plan"]);
    o = o.concat(h.issues && h.issues.length ? h.issues.reduce(function (a, i, k) { return a.concat(i.title !== undefined ? ["- " + i.title + ":"].concat(i.detail ? [i.detail] : []) : [(k + 1) + ". " + i.text]); }, []) : ["- [__]"]);
    o.push("Medication Changes"); o = o.concat(b(h.meds));
    o.push("Discharge & Follow-Up Plan (Target: " + (h.target || "TBD") + ")"); return o.concat(b(h.followup)).join("\n");
  };
  root.HI = HI; if (typeof module !== "undefined" && module.exports) module.exports = HI;
})(typeof window !== "undefined" ? window : globalThis);
