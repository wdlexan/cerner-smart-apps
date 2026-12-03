/* Zero-PHI local usage learning (window.HTUsage + module.exports for Node tests).
   Stored ONLY in this browser (localStorage "ht_usage_stats_v1"); nothing is sent anywhere. It never sees a patient: callers pass item ids
   (tool keys, template ids, alert ids), counts and timestamps. Search terms that find nothing are kept only if they look like a clinical term
   (short, no long digit runs / dates / emails, none of the open patient's name words).
   Stats: { v, created, tools:{key:{n,last}}, search:{entryId:{n,last}}, tpl:{id:{acc,dis,last}}, alerts:{id:{acc,dis,last}}, zero:{term:{n,last}}, rage:{target:{n,last}} }
   What it drives: frecency ranking of search results and template pills, auto-quieting of alerts that are dismissed >= 5 times and never used,
   the Usage Insights panel and the "Copy Claude Improvement Prompt" text, and the "save my edits as the default template" diff (diffTemplate). */
(function (root) {
  "use strict";
  var KEY = "ht_usage_stats_v1", DAY = 864e5, HALF_LIFE_DAYS = 14, QUIET_AFTER = 5;
  var CAP = { tools: 120, search: 300, tpl: 60, alerts: 60, zero: 150, rage: 60 };
  var GROUPS = Object.keys(CAP);
  var mem = null;
  var store = (function () { try { return root.localStorage || null; } catch (e) { return null; } })();

  function blank() { var o = { v: 1, created: Date.now() }; GROUPS.forEach(function (g) { o[g] = {}; }); return o; }
  function load() {
    try { var s = store && store.getItem(KEY); if (s) { var o = JSON.parse(s); if (o && o.v === 1) { GROUPS.forEach(function (g) { if (!o[g] || typeof o[g] !== "object") o[g] = {}; }); return o; } } } catch (e) {}
    return mem || blank();
  }
  function save(o) { mem = o; try { if (store) store.setItem(KEY, JSON.stringify(o)); } catch (e) {} }
  function cleanId(id) { id = String(id == null ? "" : id).replace(/[^A-Za-z0-9:_.\-\/ ]/g, "").trim().slice(0, 80); return id; }
  function bump(group, id, field) {
    id = cleanId(id); if (!id) return;
    var o = load(), g = o[group], r = g[id] || (g[id] = { n: 0, acc: 0, dis: 0, last: 0 });
    r[field] = (r[field] || 0) + 1; r.last = Date.now();
    var ks = Object.keys(g);
    if (ks.length > CAP[group]) { ks.sort(function (a, b) { return (g[a].last || 0) - (g[b].last || 0); }); for (var i = 0; i < ks.length - CAP[group]; i++) delete g[ks[i]]; }   // drop the stalest
    save(o);
  }

  /* ---------- logging ---------- */
  function logTool(key) { bump("tools", key, "n"); }
  function logSearchPick(entryId) { bump("search", entryId, "n"); }
  function logAccept(kind, id) { bump(kind === "tpl" ? "tpl" : "alerts", id, "acc"); }
  function logDismiss(kind, id) { bump(kind === "tpl" ? "tpl" : "alerts", id, "dis"); }
  // Only a plain clinical term is kept. blockText = anything that must not be recorded (e.g. the open patient's name).
  function safeQuery(q, blockText) {
    q = String(q || "").toLowerCase().replace(/\s+/g, " ").trim();
    if (q.length < 3 || q.length > 40 || q.split(" ").length > 5) return "";
    if (/\d{5,}|@|\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}|\d{4}-\d{2}-\d{2}/.test(q)) return "";
    var bad = String(blockText || "").toLowerCase().split(/[^a-z']+/).filter(function (w) { return w.length >= 3; });
    var words = q.split(/[^a-z']+/);
    for (var i = 0; i < words.length; i++) if (bad.indexOf(words[i]) >= 0) return "";
    return q;
  }
  function logZero(q, blockText) { var s = safeQuery(q, blockText); if (s) bump("zero", s, "n"); return s; }
  function logRage(desc) { bump("rage", desc, "n"); }

  /* ---------- frecency, urgency, quieting ---------- */
  function frecency(rec, now) {
    if (!rec) return 0;
    var n = (rec.n || 0) + (rec.acc || 0), days = Math.max(0, ((now || Date.now()) - (rec.last || 0)) / DAY);
    return n * Math.pow(0.5, days / HALF_LIFE_DAYS);   // count * recencyDecay
  }
  // Clinical urgency: emergencies float above everyday tools whatever the usage. Navigation ranking only, not clinical advice.
  var URGENT_RX = /\b(acls|code blue|arrest|sepsis|septic|dka|ketoacidosis|gi bleed|ugib|bleed|pulmonary embol|pe|stemi|nstemi|stroke|anaphyla\w*|status epilepticus|hyperkal\w*|febrile neutropenia|cord compression|mscc|tamponade|svc|tls|tumou?r lysis|emergenc\w*)\b/i;
  var URGENT_TPL = { dka: 8, gib: 8, pe: 8, cap: 2, afib: 2 };
  function urgencyOf(entry) {
    if (!entry) return 0;
    if (entry.action === "template") return URGENT_TPL[entry.arg] || 0;
    return URGENT_RX.test(String(entry.title || "") + " " + String(entry.pill || "")) || entry.tool === "acls" ? 8 : 0;
  }
  function boostEntry(entry) {
    var o = load(), now = Date.now();
    var f = frecency(o.tools[entry.tool], now) * 1.5 + frecency(o.search[entry.id], now) * 3;
    return Math.min(20, f) + urgencyOf(entry);
  }
  function tplRank(id) { var o = load(); return { urgency: URGENT_TPL[id] || 0, frecency: frecency(o.tpl[id], Date.now()) }; }
  // A non-emergency suggestion dismissed >= 5 times and never accepted drops from a banner to a quiet pill
  function isQuiet(kind, id) {
    var rec = load()[kind === "tpl" ? "tpl" : "alerts"][cleanId(id)];
    if (!rec || (URGENT_TPL[String(id).replace(/^tpl:/, "")] || 0) >= 8) return false;
    return (rec.dis || 0) >= QUIET_AFTER && !(rec.acc || 0);
  }

  /* ---------- dead / rapid repeated clicks (no page change after 3 clicks on the same element) ---------- */
  var rageOn = false;
  function describe(el, mod) {
    if (!el || !el.tagName) return "";
    var id = el.id && /^[A-Za-z][\w-]{0,30}$/.test(el.id) && !/\d{4,}/.test(el.id) ? "#" + el.id : "";
    var cls = Array.prototype.slice.call(el.classList || []).filter(function (c) { return /^[a-z][\w-]{1,20}$/i.test(c) && !/\d{3,}/.test(c); }).slice(0, 2).map(function (c) { return "." + c; }).join("");
    return (mod || "page") + ":" + el.tagName.toLowerCase() + id + cls;   // never the element's text (could hold a name)
  }
  function installRageClicks(mod) {
    var doc = root.document; if (rageOn || !doc || !root.MutationObserver) return; rageOn = true;
    var muts = 0, last = null;
    new root.MutationObserver(function (m) { muts += m.length; }).observe(doc, { childList: true, subtree: true, attributes: true, characterData: true });
    doc.addEventListener("click", function (e) {
      var el = e.target; if (!el || !el.closest || el.closest("input, textarea, select, option, [contenteditable]")) return;
      var d = describe(el, mod), now = Date.now();
      if (!last || last.d !== d || now - last.t > 1200) last = { d: d, c: 0, m: muts, t: now };
      last.c++; last.t = now;
      if (last.c === 3) { var snap = last; setTimeout(function () { if (muts === snap.m) logRage(snap.d); }, 350); }   // nothing on the page changed
    }, true);
  }
  function init(opts) { installRageClicks((opts && opts.module) || "page"); }

  /* ---------- insights + Claude prompt ---------- */
  function top(g, field, n, keyName) {
    return Object.keys(g).map(function (k) { var r = g[k], o = { n: r[field] || 0, last: r.last }; o[keyName] = k; return o; }).filter(function (x) { return x.n > 0; }).sort(function (a, b) { return b.n - a.n || b.last - a.last; }).slice(0, n);
  }
  function insights() {
    var o = load(), alerts = [];
    ["tpl", "alerts"].forEach(function (g) { Object.keys(o[g]).forEach(function (k) { var r = o[g][k]; if (r.dis) alerts.push({ id: (g === "tpl" ? "template:" : "") + k, dis: r.dis, acc: r.acc || 0, quiet: isQuiet(g === "tpl" ? "tpl" : "alert", k) }); }); });
    alerts.sort(function (a, b) { return b.dis - a.dis; });
    return { since: o.created, modules: top(o.tools, "n", 10, "key"), dismissed: alerts.slice(0, 8), zero: top(o.zero, "n", 15, "q"), rage: top(o.rage, "n", 8, "target"),
      templates: top(o.tpl, "acc", 8, "id") };
  }
  function claudePrompt() {
    var i = insights(), L = [];
    L.push("Improve the Hospitalist Toolkit (repo wdlexan/cerner-smart-apps, folder hospitalist-toolkit/) from these anonymized local usage stats. They contain no patient data: only tool keys, template ids, search terms and counts.");
    L.push("");
    L.push("Most-used modules (opens): " + (i.modules.length ? i.modules.map(function (m) { return m.key + " x" + m.n; }).join(", ") : "none yet"));
    L.push("Search terms that found nothing locally: " + (i.zero.length ? i.zero.map(function (z) { return '"' + z.q + '" x' + z.n; }).join(", ") : "none yet"));
    L.push("Most-dismissed suggestions (dismissed / accepted): " + (i.dismissed.length ? i.dismissed.map(function (d) { return d.id + " " + d.dis + "/" + d.acc + (d.quiet ? " (auto-quieted)" : ""); }).join(", ") : "none yet"));
    L.push("Most-inserted templates: " + (i.templates.length ? i.templates.map(function (t) { return t.id + " x" + t.n; }).join(", ") : "none yet"));
    L.push("Elements clicked 3+ times with no response: " + (i.rage.length ? i.rage.map(function (r) { return r.target + " x" + r.n; }).join(", ") : "none yet"));
    L.push("");
    L.push("Please: (1) add search keywords/aliases or new index entries in js/search-index.js (or a new tool/template) so each zero-result term lands on the right place; (2) review the most-dismissed suggestions and make their triggers less noisy; (3) look at the unresponsive-click targets and fix or remove them; (4) pre-position the most-used modules. Keep edits minimal, follow CLAUDE.md, run the relevant tests, bump TOOL_V, regenerate pocket-files.js, and commit and push to main.");
    return L.join("\n");
  }
  function reset() { save(blank()); }

  /* ---------- template refinement: what did the user change after inserting a template? ---------- */
  var mask = function (line) { return String(line).replace(/\b\d+(?:[.,]\d+)?\b/g, "[__]").replace(/(\[__\])(\s*\[__\])+/g, "$1"); };
  // The edited block in the note: from the line that was the first inserted line to the next "# heading" (or first blank line for bullet-only bodies)
  function extractBlock(noteText, insertedBody) {
    var ins = String(insertedBody || "").split("\n"), ls = String(noteText || "").split("\n"), first = ins[0].trim(), start = -1, i;
    if (!first) return null;
    for (i = 0; i < ls.length && start < 0; i++) if (ls[i].trim() === first) start = i;
    for (i = 0; i < ls.length && start < 0; i++) if (first.length >= 8 && ls[i].trim().indexOf(first.slice(0, 12)) === 0) start = i;
    if (start < 0) return null;
    var hasBlank = ins.some(function (x) { return !x.trim(); }), end = ls.length;
    for (i = start + 1; i < ls.length; i++) { if (/^\s*#/.test(ls[i]) || (!hasBlank && !ls[i].trim())) { end = i; break; } }
    var out = ls.slice(start, end); while (out.length && !out[out.length - 1].trim()) out.pop();
    return out;
  }
  // tplBody = blank template (with [__]); inserted = what was put in the note (blanks filled from the chart); edited = what the note holds now.
  // Unchanged lines keep the blank template line, so chart values never become part of the default. Added / reworded lines have their
  // numbers replaced by [__] (the user still reviews the result before it is saved).
  function diffTemplate(tplBody, insertedBody, editedLines) {
    var T = String(tplBody || "").split("\n"), I = String(insertedBody || "").split("\n"), E = editedLines || [], sameLen = T.length === I.length;
    var n = I.length, m = E.length, i, j, L = [];
    for (i = 0; i <= n; i++) { L.push(new Array(m + 1).fill(0)); }
    for (i = n - 1; i >= 0; i--) for (j = m - 1; j >= 0; j--) L[i][j] = I[i].trim() === E[j].trim() ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    var out = [], added = 0, removed = 0; i = 0; j = 0;
    while (i < n && j < m) {
      if (I[i].trim() === E[j].trim()) { out.push(sameLen ? T[i] : mask(I[i])); i++; j++; }
      else if (L[i + 1][j] >= L[i][j + 1]) { removed++; i++; }
      else { out.push(mask(E[j])); added++; j++; }
    }
    while (i < n) { removed++; i++; }
    while (j < m) { out.push(mask(E[j])); added++; j++; }
    return { body: out.join("\n"), added: added, removed: removed, changed: added + removed > 0 };
  }

  var api = { init: init, logTool: logTool, logSearchPick: logSearchPick, logAccept: logAccept, logDismiss: logDismiss, logZero: logZero, logRage: logRage, safeQuery: safeQuery,
    frecency: frecency, urgencyOf: urgencyOf, boostEntry: boostEntry, tplRank: tplRank, isQuiet: isQuiet, insights: insights, claudePrompt: claudePrompt, reset: reset,
    extractBlock: extractBlock, diffTemplate: diffTemplate, describe: describe, KEY: KEY, QUIET_AFTER: QUIET_AFTER, _load: load };
  root.HTUsage = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
