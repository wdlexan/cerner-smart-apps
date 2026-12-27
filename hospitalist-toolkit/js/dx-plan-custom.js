/* Dx Plan editing and pasted plans (classic script, no DOM: window.DxPlanCustom + module.exports). Needs js/dx-plan.js.
   Stored in this browser only:
     dxplan_overrides_v1    { guidelineId: doc }   local edits of a built-in guideline
     dxplan_custom_plans_v1 [ { id, keywords, doc } ]   pasted plans
   doc = { title, note, updated, sections: [{ id, type: "therapy" | "test" | "info", title, note, items: [], safe: [] }] }
   ("safe" = the "options if beta-lactam allergy" list of a therapy section). Nothing here touches the network. */
(function (root) {
  "use strict";
  var DP = root.DxPlan || (typeof require === "function" ? require("./dx-plan.js") : null);
  var OKEY = "dxplan_overrides_v1", CKEY = "dxplan_custom_plans_v1";
  var str = function (s) { return typeof s === "string" ? s : ""; };
  var line = function (s) { return str(s).replace(/\s+/g, " ").trim(); };
  var block = function (s) { return str(s).replace(/\r/g, "").trim(); };
  var okId = function (s) { return typeof s === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(s) && !(s in {}); };
  var lines = function (a) { return (Array.isArray(a) ? a : []).map(line).filter(Boolean); };

  /* anything read from storage or an imported file is forced into the doc shape */
  function cleanDoc(d) {
    if (!d || typeof d !== "object" || !line(d.title) || !Array.isArray(d.sections)) return null;
    var used = {};
    return { title: line(d.title), note: block(d.note), updated: line(d.updated), sections: d.sections.filter(function (s) { return s && typeof s === "object"; }).map(function (s, i) {
      var id = okId(s.id) && !used[s.id] ? s.id : "s" + i; while (used[id]) id += "x"; used[id] = 1;
      return { id: id, type: s.type === "test" || s.type === "info" ? s.type : "therapy", title: line(s.title) || "Section", note: block(s.note), items: lines(s.items), safe: lines(s.safe) };
    }) };
  }

  /* a built-in guideline as a doc: the same sections, ids and lines the card shows */
  function toDoc(g) {
    var sec = function (id, type, title, items, note, safe) { return { id: id, type: type, title: title, note: note || "", items: (items || []).slice(), safe: (safe || []).slice() }; };
    var s = (g.severity_branches || []).map(function (b, i) { return sec("b" + i, "therapy", "Empiric Antibiotics / Therapy: " + b.label, DP.options(b, "first_line_options"), b.duration ? "Duration: " + b.duration : "", DP.options(b, "allergy_safe_options")); });
    s.push(sec("workup_immediate", "test", "Immediate Workup Tests", DP.options(g, "workup_immediate")), sec("follow_up_tests", "test", "Follow-Up / Repeat Tests", DP.options(g, "follow_up_tests")),
      sec("m", "info", "Monitoring", g.monitoring), sec("d", "info", "Discharge readiness", g.discharge_criteria), sec("r", "info", "Renal notes", g.renal_notes ? [g.renal_notes] : []));
    return cleanDoc({ title: g.name, note: "", sections: s });
  }
  function sameDoc(a, b) { var strip = function (d) { var c = cleanDoc(d); if (c) c.updated = ""; return JSON.stringify(c); }; return strip(a) === strip(b); }

  /* ---------- pasted plain text -> sections ---------- */
  var BULLET = /^(?:[-*\u2022\u25e6\u25aa\u2023\u00b7\u2013]|\[\s?[xX]?\])\s+(.*)$/, NUMBERED = /^\d{1,2}[.)]\s+\S/;
  var TESTHEAD = /\b(?:work[\s-]?up|investigations?|tests?|labs|bloodwork|imaging)\b/i, NOTTEST = /monitor|therapy|treat|management/i;
  function parse(text, title) {
    var rows = str(text).split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean), doc = { title: line(title), note: "", sections: [] }, preamble = [], cur = null;
    function open(name) {
      name = line(name.replace(/^#+\s*/, "").replace(/\*\*/g, "").replace(/\s*:\s*$/, ""));
      cur = { id: "s" + doc.sections.length, type: TESTHEAD.test(name) && !NOTTEST.test(name) ? "test" : "therapy", title: name || "Section", note: "", items: [], safe: [] };
      doc.sections.push(cur);
    }
    rows.forEach(function (row, i) {
      var b = BULLET.exec(row);
      if (b) { if (!cur) open("Plan"); var item = line(b[1].replace(/^\[\s?[xX]?\]\s*/, "").replace(/\*\*/g, "")); if (item) cur.items.push(item); return; }
      if (/:\**$/.test(row) || /^#+\s/.test(row) || NUMBERED.test(row)) { open(row); return; }
      if (cur) { cur.note += (cur.note ? "\n" : "") + row; return; }
      if (!preamble.length && doc.title && DP.norm(row) === DP.norm(doc.title)) return;   // the title pasted again as the first line
      if (BULLET.test(rows[i + 1] || "")) open(row); else preamble.push(row);   // before any section, a line with bullets under it is its heading
    });
    doc.note = preamble.join("\n");
    return doc;
  }
  function keywords(s) { return (Array.isArray(s) ? s : str(s).split(/[,;\n]+/)).map(line).filter(function (x) { return DP.norm(x).length >= 2; }); }

  /* ---------- storage ---------- */
  function read(k) { try { return JSON.parse(root.localStorage.getItem(k) || "null"); } catch (e) { return null; } }
  function write(k, v) { try { root.localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function cleanOverrides(o) {
    var out = {};
    Object.keys(o && typeof o === "object" && !Array.isArray(o) ? o : {}).forEach(function (id) { var d = okId(id) && cleanDoc(o[id]); if (d) out[id] = d; });
    return out;
  }
  function cleanCustom(a) {
    return (Array.isArray(a) ? a : []).map(function (c) { var d = c && okId(c.id) && /^custom-/.test(c.id) && cleanDoc(c.doc); return d ? { id: c.id, keywords: keywords(c.keywords), doc: d } : null; }).filter(Boolean);
  }
  var overrides = function () { return cleanOverrides(read(OKEY)); };
  var custom = function () { return cleanCustom(read(CKEY)); };

  /* built-ins with local edits applied, then the pasted plans: what the cards, search and count use */
  function merge(base) {
    var o = overrides();
    return (base || []).map(function (g) {
      var d = o[g.id]; if (!d) return g;
      var aliases = (g.aliases || []).slice(); if (aliases.indexOf(g.name) < 0) aliases.push(g.name);
      return Object.assign({}, g, { name: d.title, aliases: aliases, doc: d, edited: true });
    }).concat(custom().map(function (c) { return { id: c.id, name: c.doc.title, aliases: c.keywords.length ? c.keywords : [c.doc.title], keywords: c.keywords, doc: c.doc, custom: true, source: "Pasted plan" }; }));
  }
  /* saving a built-in that equals its repo definition removes the override */
  function saveOverride(g, doc) {
    var o = overrides(), d = cleanDoc(doc); if (!d) return false;
    if (sameDoc(d, toDoc(g))) delete o[g.id]; else o[g.id] = d;
    return write(OKEY, o);
  }
  function resetOverride(id) { var o = overrides(); delete o[id]; return write(OKEY, o); }
  function saveCustom(id, doc, kw) {
    var d = cleanDoc(doc); if (!d) return "";
    var a = custom(), at = a.map(function (c) { return c.id; }).indexOf(id);
    var rec = { id: at >= 0 ? id : "custom-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7), keywords: kw === undefined && at >= 0 ? a[at].keywords : keywords(kw), doc: d };
    if (at >= 0) a[at] = rec; else a.push(rec);
    return write(CKEY, a) ? rec.id : "";
  }
  function removeCustom(id) { return write(CKEY, custom().filter(function (c) { return c.id !== id; })); }

  /* ---------- backup ---------- */
  function exportJson(now) { return JSON.stringify({ app: "dxplan", version: 1, exportedAt: (now || new Date()).toISOString(), overrides: overrides(), custom: custom() }, null, 2); }
  function readImport(text) {
    var d; try { d = JSON.parse(text); } catch (e) { return null; }
    if (!d || d.app !== "dxplan") return null;
    return { overrides: cleanOverrides(d.overrides), custom: cleanCustom(d.custom) };
  }
  /* merge: what the file has replaces the same id here; everything else is kept */
  function applyImport(data) {
    var o = Object.assign(overrides(), data.overrides), by = {};
    data.custom.forEach(function (c) { by[c.id] = c; });
    var a = custom().map(function (c) { var n = by[c.id]; delete by[c.id]; return n || c; }).concat(data.custom.filter(function (c) { return by[c.id]; }));
    return write(OKEY, o) && write(CKEY, a);
  }

  /* ---------- plain text copy of an edited or pasted plan ---------- */
  function renalLines(g) { var s = g.doc && g.doc.sections.filter(function (x) { return x.id === "r"; })[0]; return s ? s.items : []; }
  function planText(g, checks) {
    var d = g.doc, K = DP.keepText, out = [K(d.title) + " - " + DP.BADGE, ""], renal = renalLines(g);
    if (checks) {
      out.push("Safety checks", "- " + DP.clean(checks.allergy.text), "- " + DP.clean(checks.renal.text));
      if (checks.renal.level === "warn" && renal.length) out.push("- Renal dosing: " + K(renal.join(", ")));
      out.push("");
    } else out.push("Allergies and renal function not checked. Verify before ordering.", "");
    if (d.note) out = out.concat(d.note.split("\n").map(K), "");
    d.sections.forEach(function (s) {
      out.push(K(s.title));
      if (s.note) out = out.concat(s.note.split("\n").map(K));
      out = out.concat(s.items.map(function (x) { return "- " + K(x); }));
      if (s.safe.length) out = out.concat("Options if beta-lactam allergy", s.safe.map(function (x) { return "- " + K(x); }));
      out.push("");
    });
    var when = d.updated ? " " + d.updated : "";
    out.push(g.custom ? "Source: pasted plan, saved locally" + when + "." : "Source: " + DP.clean(g.source) + ". Reviewed " + g.last_reviewed + ". Edited locally" + when + ".");
    return out.join("\n");
  }

  var api = { OKEY: OKEY, CKEY: CKEY, cleanDoc: cleanDoc, toDoc: toDoc, sameDoc: sameDoc, parse: parse, keywords: keywords, overrides: overrides, custom: custom, merge: merge,
    saveOverride: saveOverride, resetOverride: resetOverride, saveCustom: saveCustom, removeCustom: removeCustom, exportJson: exportJson, readImport: readImport, applyImport: applyImport, renalLines: renalLines, planText: planText };
  root.DxPlanCustom = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
