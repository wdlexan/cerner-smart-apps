/* Dx Plan editing and pasted plans (classic script, no DOM: window.DxPlanCustom + module.exports). Needs js/dx-plan.js.
   Stored in this browser only:
     dxplan_overrides_v1    { guidelineId: doc }   local edits of a built-in guideline
     dxplan_custom_plans_v1 [ { id, keywords, doc } ]   pasted plans
     dxplan_rationale_v1    { guidelineId: { orderLabel: rationale } }   optional "why" per checklist item (edit screen and card).
   Items are kept as plain strings; { text, why } items are accepted anywhere a plan is read and their why is moved here.
   The why is on-screen help only: copied plan text, notebook ticks and prompts use the label alone.
   doc = { title, note, updated, sections: [{ id, type: "therapy" | "test" | "info", title, note, notes?, items: [], safe: [] }], attachments: [] }
   (note = short duration / subtitle; notes = optional paragraph, line breaks kept, also accepted as "paragraph").
   ("safe" = the "options if beta-lactam allergy" list of a therapy section). Nothing here touches the network.
   attachments = reference PDFs, metadata only: { id, name, type: "pdf", source: "drive" | "url" | "local-idb", url, size, addedAt }.
   A local file's bytes live in IndexedDB (js/dx-plan-files.js), never here. Attachments stay out of copied text and the notebook.
   A built-in override with attachOnly: true holds only attachments: the built-in's own (current) text is still what shows. */
(function (root) {
  "use strict";
  var DP = root.DxPlan || (typeof require === "function" ? require("./dx-plan.js") : null);
  var OKEY = "dxplan_overrides_v1", CKEY = "dxplan_custom_plans_v1", WKEY = "dxplan_rationale_v1";
  var str = function (s) { return typeof s === "string" ? s : ""; };
  var line = function (s) { return str(s).replace(/\s+/g, " ").trim(); };
  var block = function (s) { return str(s).replace(/\r/g, "").trim(); };
  var okId = function (s) { return typeof s === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(s) && !(s in {}); };
  /* one item, "order" or "order || Why: rationale" or { text, why } -> { text, why } */
  var WHY = /\s*\|\|\s*why\s*:\s*/i;
  function split(x) {
    var o = x && typeof x === "object", p = str(o ? x.text : x).split(WHY);
    return { text: line(p[0]), why: line(o && line(x.why) ? x.why : p.slice(1).join(" ")) };
  }
  var itemText = function (x) { return split(x).text; };
  var lines = function (a) { return (Array.isArray(a) ? a : []).map(itemText).map(line).filter(Boolean); };
  /* { label: why } from the { text, why } items of a doc (or of a guidelines.json entry) */
  function whysIn(doc) {
    var out = {}, take = function (a) { (Array.isArray(a) ? a : []).forEach(function (x) { var p = split(x); if (p.text && p.why) out[p.text] = p.why; }); };
    ((doc && Array.isArray(doc.sections) && doc.sections) || []).forEach(function (s) { if (s) { take(s.items); take(s.safe); } });
    return out;
  }

  /* a web link, or "" for anything else (javascript:, data:, file: ...) */
  var webUrl = function (u) { var s = str(u).trim(); return /^https?:\/\/[^\s\/?#][^\s]*$/i.test(s) && s.length <= 2000 ? s : ""; };
  var linkSource = function (u) { return /^https?:\/\/(?:drive|docs)\.google\.com\//i.test(u) ? "drive" : "url"; };
  /* only the metadata fields survive, so file bytes can never ride along into storage */
  function cleanAttachments(a) {
    var used = {};
    return (Array.isArray(a) ? a : []).map(function (x) {
      if (!x || typeof x !== "object" || !okId(x.id) || used[x.id] || !line(x.name)) return null;
      var local = x.source === "local-idb", url = local ? "" : webUrl(x.url);
      if (!local && !url) return null;
      used[x.id] = 1;
      var out = { id: x.id, name: line(x.name).slice(0, 200), type: "pdf", source: local ? "local-idb" : x.source === "drive" ? "drive" : linkSource(url) };
      if (url) out.url = url;
      if (x.size > 0 && isFinite(x.size)) out.size = Math.round(x.size);
      out.addedAt = line(x.addedAt);
      return out;
    }).filter(Boolean);
  }
  /* both lists, without the same file or link twice */
  function addAttachments(into, more) {
    var seen = {};
    into.forEach(function (x) { seen["=" + x.id] = seen["=" + (x.url || x.id)] = 1; });
    (more || []).forEach(function (x) { if (!seen["=" + x.id] && !seen["=" + (x.url || x.id)]) { seen["=" + x.id] = seen["=" + (x.url || x.id)] = 1; into.push(x); } });
    return into;
  }

  /* anything read from storage or an imported file is forced into the doc shape */
  function cleanDoc(d) {
    if (!d || typeof d !== "object" || !line(d.title) || !Array.isArray(d.sections)) return null;
    var used = {};
    return { title: line(d.title), note: block(d.note), updated: line(d.updated), sections: d.sections.filter(function (s) { return s && typeof s === "object"; }).map(function (s, i) {
      var id = okId(s.id) && !used[s.id] ? s.id : "s" + i; while (used[id]) id += "x"; used[id] = 1;
      var out = { id: id, type: s.type === "test" || s.type === "info" ? s.type : "therapy", title: line(s.title) || "Section", note: block(s.note), items: lines(s.items), safe: lines(s.safe) };
      var para = block(s.notes) || block(s.paragraph); if (para) out.notes = para;
      var tests = lines(s.tests); if (tests.length) out.tests = tests;   // items that also go to Tests to review
      return out;
    }), attachments: cleanAttachments(d.attachments) };
  }

  /* a built-in guideline as a doc: the same sections, ids and lines the card shows */
  function toDoc(g) {
    if (g.sections) return cleanDoc({ title: g.name, note: "", sections: g.sections, attachments: g.attachments });
    var sec = function (id, type, title, items, note, safe) { return { id: id, type: type, title: title, note: note || "", items: (items || []).slice(), safe: (safe || []).slice() }; };
    var s = (g.severity_branches || []).map(function (b, i) { return sec("b" + i, "therapy", "Empiric Antibiotics / Therapy: " + b.label, DP.options(b, "first_line_options"), b.duration ? "Duration: " + b.duration : "", DP.options(b, "allergy_safe_options")); });
    s.push(sec("workup_immediate", "test", "Immediate Workup Tests", DP.options(g, "workup_immediate")), sec("follow_up_tests", "test", "Follow-Up / Repeat Tests", DP.options(g, "follow_up_tests")),
      sec("m", "info", "Monitoring", g.monitoring), sec("d", "info", "Discharge readiness", g.discharge_criteria), sec("r", "info", "Renal notes", g.renal_notes ? [g.renal_notes] : []));
    return cleanDoc({ title: g.name, note: "", sections: s, attachments: g.attachments });
  }
  function sameDoc(a, b) { var strip = function (d) { var c = cleanDoc(d); if (c) c.updated = ""; return JSON.stringify(c); }; return strip(a) === strip(b); }
  var sameText = function (a, b) { return sameDoc(Object.assign({}, a, { attachments: [] }), Object.assign({}, b, { attachments: [] })); };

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
      if (b) { if (!cur) open("Plan"); var item = split(b[1].replace(/^\[\s?[xX]?\]\s*/, "").replace(/\*\*/g, "")); if (item.text) cur.items.push(item.why ? item : item.text); return; }
      if (/:\**$/.test(row) || /^#+\s/.test(row) || NUMBERED.test(row)) { open(row); return; }
      if (cur) { cur.note += (cur.note ? "\n" : "") + row; return; }
      if (!preamble.length && doc.title && DP.norm(row) === DP.norm(doc.title)) return;   // the title pasted again as the first line
      if (BULLET.test(rows[i + 1] || "")) open(row); else preamble.push(row);   // before any section, a line with bullets under it is its heading
    });
    doc.note = preamble.join("\n");
    return doc;
  }
  function keywords(s) { return (Array.isArray(s) ? s : str(s).split(/[,;\n]+/)).map(line).filter(function (x) { return DP.norm(x).length >= 2; }); }

  /* ---------- Gemini drafts: de-identified prompt, reading the answer, guidelines.json shaped download ---------- */
  var AI_SOURCE = "AI-generated draft from Google Gemini, not verified";
  /* the searched words with anything that could identify a patient taken out; meta = the open patient's identifiers */
  function safeTerm(term, meta) {
    var t = String(term || "").replace(/\s+/g, " "), oe = root.HTOE || (typeof require === "function" ? require("./oe-handoff.js") : null);
    meta = meta || {};
    [meta.name].concat(meta.extraNames || []).join(" ").split(/[\s,()]+/).forEach(function (n) {
      if (n.length >= 2) t = t.replace(new RegExp("\\b" + n.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&") + "(?:'s)?\\b", "gi"), " ");
    });
    // identifiers are cut out first: the general scrubber would otherwise turn a DOB or "76F" into an age and sex
    t = t.replace(/\b(?:MRN|PHN|DOB|FIN)\b\s*[:#]?/gi, " ")
      .replace(/\b\d{1,4}[\/.-]\d{1,2}[\/.-]\d{1,4}\b/g, " ").replace(/\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d{1,2},? \d{4}\b/gi, " ")
      .replace(/\b\d{1,3}[\s-]?(?:yo|y\/o|years?[\s-]old|[MF])\b/g, " ").replace(/\d(?:[\d -]{3,}\d)/g, " ");
    if (oe && oe.scrubText) t = oe.scrubText(t, meta);
    return t.replace(/\[REDACTED\]/g, " ").replace(/["*]/g, "").replace(/\s{2,}/g, " ").trim().slice(0, 100);
  }
  function geminiPrompt(dx) {
    return ["Create a concise inpatient hospitalist Dx Plan for " + dx + " tailored to Canadian/BC practice. Output plain text only (no Markdown asterisks, no bolding, no 'Treat:' prefixes) using this exact structure:",
      "Title: " + dx, "Keywords: [comma-separated aliases/abbreviations]",
      "1. Immediate Workup Tests:", "- [checkable test item]",
      "2. Empiric Therapy / Management:", "- [checkable treatment/order item with typical inpatient dosing and BC/Canadian caveats]",
      "3. Monitoring & Consults:", "- [checkable monitoring or consult item]",
      "4. Discharge / Follow-up & Safety Flags:", "- [checkable discharge/follow-up item]"].join("\n");
  }
  /* Gemini's answer -> { doc, keywords }: the Title / Keywords lines are lifted out, Markdown is stripped, the rest goes to parse() */
  function parseGemini(text, fallback) {
    var title = "", kw = [], rest = [];
    str(text).split(/\r?\n/).forEach(function (row) {
      if (/^\s*```/.test(row)) return;
      var l = row.replace(/\*\*|__(?=\S)|(\S)__/g, "$1").replace(/^\s*#+\s*/, "").replace(/\btreat(?:ment)?\s*:\s*/i, ""), m;
      if (!title && (m = /^\s*title\s*:\s*(.+)$/i.exec(l))) { title = line(m[1].replace(/^\[|\]$/g, "")); return; }
      if (!kw.length && (m = /^\s*(?:keywords|aliases)\s*:\s*(.+)$/i.exec(l))) { kw = keywords(m[1].replace(/[\[\]]/g, "")); return; }
      rest.push(l);
    });
    return { doc: parse(rest.join("\n"), title || fallback), keywords: kw };
  }
  function slug(title) { return DP.norm(title).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "plan"; }
  /* one entry in the shape of data/guidelines.json; dxplan_sections keeps the exact checklist for re-importing (the app ignores it inside guidelines.json) */
  function toGuideline(doc, kw, ai) {
    var d = cleanDoc(doc); if (!d) return null;
    var bare = function (t) { return t.replace(/^\d{1,2}[.)]\s*/, ""); };
    var g = { id: slug(d.title), name: d.title, aliases: keywords(kw).length ? keywords(kw) : [d.title], source: ai ? AI_SOURCE : "Pasted plan, not verified", last_reviewed: "not yet reviewed",
      severity_branches: [], renal_notes: "Not specified in this draft. Check renal dosing before ordering.", workup: [], workup_immediate: [], follow_up_tests: [], monitoring: [], discharge_criteria: [] };
    d.sections.forEach(function (s) {
      var t = bare(s.title), items = s.items.concat(s.safe);
      if (s.type === "test") { var list = /follow[\s-]?up|repeat/i.test(t) ? g.follow_up_tests : g.workup_immediate; [].push.apply(list, items); [].push.apply(g.workup, items); }
      else if (/discharge/i.test(t)) [].push.apply(g.discharge_criteria, items);
      else if (/monitor/i.test(t)) [].push.apply(g.monitoring, items);
      else if (s.items.length) g.severity_branches.push({ label: t, first_line: s.items.join("; "), allergy_alternatives: s.safe.join("; ") || "Not specified in this draft.",
        duration: s.note.replace(/^duration\s*:\s*/i, "") || "Not specified in this draft.", first_line_options: s.items.slice(), allergy_safe_options: s.safe.length ? s.safe.slice() : undefined });
    });
    var why = whysIn(doc), put = function (x) { return why[x] ? { text: x, why: why[x] } : x; };
    g.dxplan_sections = { note: d.note, sections: d.sections.map(function (s) { return Object.assign({}, s, { items: s.items.map(put), safe: s.safe.map(put) }); }) };
    return g;
  }
  /* a guidelines.json entry (or a file holding a list of them) -> pasted-plan records */
  function fromGuidelines(d) {
    return (Array.isArray(d) ? d : [d]).map(function (g) {
      if (!g || typeof g !== "object" || !line(g.name) || !(g.dxplan_sections || g.sections || g.severity_branches)) return null;
      var x = g.dxplan_sections, doc;
      try { doc = x ? cleanDoc({ title: g.name, note: x.note, sections: x.sections, attachments: g.attachments || x.attachments }) : toDoc(g); } catch (e) { return null; }
      return doc ? { id: "custom-" + slug(line(g.id) || g.name), keywords: keywords(g.aliases), doc: doc, origin: /gemini|\bAI\b/i.test(str(g.source)) ? "gemini" : "" } : null;
    }).filter(Boolean);
  }

  /* ---------- storage ---------- */
  function read(k) { try { return JSON.parse(root.localStorage.getItem(k) || "null"); } catch (e) { return null; } }
  function write(k, v) { try { root.localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function cleanOverrides(o) {
    var out = {};
    Object.keys(o && typeof o === "object" && !Array.isArray(o) ? o : {}).forEach(function (id) { var d = okId(id) && cleanDoc(o[id]); if (d) { if (o[id].attachOnly === true && d.attachments.length) d.attachOnly = true; out[id] = d; } });
    return out;
  }
  function cleanCustom(a) {
    return (Array.isArray(a) ? a : []).map(function (c) { var d = c && okId(c.id) && /^custom-/.test(c.id) && cleanDoc(c.doc); if (!d) return null; var r = { id: c.id, keywords: keywords(c.keywords), doc: d }; if (c.origin === "gemini") r.origin = "gemini"; return r; }).filter(Boolean);
  }
  /* a stored plan holding { text, why } items: move each why to the rationale store (one already there wins) and keep plain strings */
  function absorb() {
    var o = read(OKEY), c = read(CKEY), found = {};
    Object.keys(o && typeof o === "object" ? o : {}).forEach(function (id) { var w = whysIn(o[id]); if (Object.keys(w).length) found[id] = w; });
    (Array.isArray(c) ? c : []).forEach(function (r) { var w = r && whysIn(r.doc); if (w && Object.keys(w).length) found[r.id] = w; });
    if (!Object.keys(found).length) return;
    var have = cleanWhys(read(WKEY));
    Object.keys(found).forEach(function (id) { have[id] = Object.assign(found[id], have[id]); });
    if (write(WKEY, have)) { if (o) write(OKEY, cleanOverrides(o)); if (c) write(CKEY, cleanCustom(c)); }
  }
  function keepWhys(id, doc) { var w = whysIn(doc); Object.keys(w).forEach(function (k) { setRationale(id, k, w[k]); }); }
  var overrides = function () { absorb(); return cleanOverrides(read(OKEY)); };
  var custom = function () { absorb(); return cleanCustom(read(CKEY)); };

  /* a guidelines.json entry whose lines carry a why -> the same entry with plain lines; its whys are the defaults shown until edited here */
  var defaults = {};
  var LISTS = ["workup", "workup_immediate", "follow_up_tests", "monitoring", "discharge_criteria"], BRANCH = ["first_line_options", "allergy_safe_options"];
  function plainGuide(g) {
    var found = {}, strip = function (from, key) {
      var a = from[key]; if (!Array.isArray(a)) return;
      from[key] = a.map(function (x) { var p = split(x); if (p.text && p.why) found[p.text] = p.why; return p.text; }).filter(Boolean);
    };
    var c = JSON.parse(JSON.stringify(g));
    LISTS.forEach(function (k) { strip(c, k); });
    (c.severity_branches || []).forEach(function (b) { BRANCH.forEach(function (k) { strip(b, k); }); });
    (c.sections || []).forEach(function (s) { strip(s, "items"); strip(s, "safe"); if (s.tests) s.tests = s.tests.map(itemText); });
    return { g: Object.keys(found).length ? c : g, whys: found };
  }
  /* built-ins with local edits applied, then the pasted plans: what the cards, search and count use */
  function merge(base) {
    var o = overrides();
    return dedupe((base || []).map(function (entry) {
      var plain = plainGuide(entry), g = plain.g; defaults[g.id] = plain.whys;
      var d = o[g.id];
      if (d && d.attachOnly) { g = Object.assign({}, g, { attachments: d.attachments }); d = null; }
      if (!d) return g.sections ? Object.assign({}, g, { doc: toDoc(g) }) : g;
      var aliases = (g.aliases || []).slice(); if (aliases.indexOf(g.name) < 0) aliases.push(g.name);
      return Object.assign({}, g, { name: d.title, aliases: aliases, doc: d, edited: true });
    }).concat(custom().map(function (c) { return { id: c.id, name: c.doc.title, aliases: c.keywords.length ? c.keywords : [c.doc.title], keywords: c.keywords, doc: c.doc, custom: true, ai: c.origin === "gemini", source: c.origin === "gemini" ? AI_SOURCE : "Pasted plan" }; })));
  }

  /* ---------- one card per diagnosis: plans with the same title (any case, spacing or punctuation) are shown merged ----------
     Read-time only: storage is not rewritten until the merged card is saved (settle). The built-in (with its local edits) leads, else the
     most recently updated pasted plan. Orders found only in another copy go into their own "(from merged copy)" sections, never mixed in. */
  var inherited = {}, warned = {}, MERGED = " (from merged copy)";
  function dedupe(all) {
    inherited = {};
    var groups = {}, order = [];
    all.forEach(function (g, i) { var k = "=" + DP.norm(g.name); if (!groups[k]) { groups[k] = []; order.push(k); } groups[k].push({ g: g, i: i }); });
    return order.map(function (k) {
      var set = groups[k];
      if (set.length < 2) return set[0].g;
      set.sort(function (a, b) {
        return (a.g.custom ? 1 : 0) - (b.g.custom ? 1 : 0) || String((b.g.doc || {}).updated || "").localeCompare(String((a.g.doc || {}).updated || "")) || (a.g.custom ? b.i - a.i : a.i - b.i);
      });
      return combine(set.map(function (x) { return x.g; }));
    });
  }
  function combine(set) {
    var lead = set[0], doc = JSON.parse(JSON.stringify(lead.doc || toDoc(lead))), store = rationales(), seen = {}, notes = {}, whys = {};
    var aliases = (lead.aliases || []).slice(), words = (lead.keywords || []).slice();
    var add = function (a, x) { if (x && a.map(DP.norm).indexOf(DP.norm(x)) < 0) a.push(x); };
    var each = function (d, fn) { d.sections.forEach(function (s) { s.items.concat(s.safe).forEach(fn); }); };
    each(doc, function (x) { seen["=" + DP.norm(x)] = x; });
    doc.sections.forEach(function (s) { [s.note, s.notes].forEach(function (t) { if (t) notes["=" + DP.norm(t)] = 1; }); });
    if (doc.note) notes["=" + DP.norm(doc.note)] = 1;
    set.slice(1).forEach(function (other, n) {
      var d = other.doc || toDoc(other);
      addAttachments(doc.attachments, d.attachments);
      each(d, function (x) {   // a why typed on the other copy stays with the order, under the label now shown
        var label = seen["=" + DP.norm(x)] || x, mine = store[other.id], w = mine && has(mine, x) ? mine[x] : "";
        if (w) whys[label] = whys[label] || w;
        else if (defaults[other.id] && has(defaults[other.id], x) && !(defaults[lead.id] && has(defaults[lead.id], label))) whys[label] = whys[label] || defaults[other.id][x];
      });
      var fresh = function (a) { return a.filter(function (x) { var k = "=" + DP.norm(x); if (has(seen, k)) return false; seen[k] = x; return true; }); };
      var extra = function (j, s, items, safe, note) {
        var out = { id: "merged" + n + "-" + j, type: s.type, title: s.title + MERGED, note: note, items: items, safe: safe };
        if (s.tests) out.tests = s.tests;
        if (s.notes && !notes["=" + DP.norm(s.notes)]) { notes["=" + DP.norm(s.notes)] = 1; out.notes = s.notes; }
        doc.sections.push(out);
      };
      if (d.note && !notes["=" + DP.norm(d.note)]) { notes["=" + DP.norm(d.note)] = 1; extra("n", { type: "info", title: "Notes" }, [], [], d.note); }
      d.sections.forEach(function (s, j) {
        var items = fresh(s.items), safe = fresh(s.safe), note = s.note && !notes["=" + DP.norm(s.note)] ? s.note : "";
        if (note) notes["=" + DP.norm(note)] = 1;
        if (items.length || safe.length || note || (s.notes && !notes["=" + DP.norm(s.notes)])) extra(j, s, items, safe, note);
      });
      (other.aliases || []).forEach(function (a) { add(lead.custom ? aliases : words, a); });   // a built-in does not start auto-matching on a copy's broader words
      (other.keywords || []).forEach(function (a) { add(words, a); });
    });
    inherited[lead.id] = whys;
    var ids = set.slice(1).map(function (g) { return g.id; }), sig = lead.id + " <- " + ids.join(", ");
    if (!warned[sig] && root.console) { warned[sig] = 1; root.console.warn('Dx Plan: merged duplicate plans titled "' + lead.name + '": ' + sig); }
    return Object.assign({}, lead, { doc: doc, aliases: aliases, keywords: words, merged: ids });
  }
  /* after a merged card has been saved: keep the inherited whys and drop the pasted copies it absorbed */
  function settle(id, ids) {
    var mine = inherited[id] || {}, w = rationales();
    Object.keys(mine).forEach(function (k) { w[id] = w[id] || {}; if (!has(w[id], k)) w[id][k] = mine[k]; });
    if (!write(WKEY, w)) return false;
    return (ids || []).filter(function (x) { return /^custom-/.test(x); }).every(removeCustom);
  }
  /* saving a built-in that equals its repo definition removes the override */
  function saveOverride(g, doc) {
    var o = overrides(), d = cleanDoc(doc); if (!d) return false;
    keepWhys(g.id, doc);
    if (!sameText(d, toDoc(g))) o[g.id] = d;
    else if (d.attachments.length) { d.attachOnly = true; o[g.id] = d; }
    else delete o[g.id];
    return write(OKEY, o);
  }
  /* back to the built-in text; attached PDFs are only removed with their own Remove button */
  function resetOverride(id) {
    var o = overrides();
    if (o[id] && o[id].attachments.length) o[id].attachOnly = true; else delete o[id];
    return write(OKEY, o);
  }
  /* ids of every PDF whose bytes should be in this browser's IndexedDB */
  function localFileIds() {
    var docs = custom().map(function (c) { return c.doc; }), o = overrides(), out = [];
    Object.keys(o).forEach(function (id) { docs.push(o[id]); });
    docs.forEach(function (d) { d.attachments.forEach(function (a) { if (a.source === "local-idb") out.push(a.id); }); });
    return out;
  }
  function saveCustom(id, doc, kw, origin) {
    var d = cleanDoc(doc); if (!d) return "";
    var a = custom(), at = a.map(function (c) { return c.id; }).indexOf(id);
    var rec = { id: at >= 0 ? id : "custom-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7), keywords: kw === undefined && at >= 0 ? a[at].keywords : keywords(kw), doc: d };
    if (origin === "gemini" || (at >= 0 && a[at].origin === "gemini")) rec.origin = "gemini";
    if (at >= 0) a[at] = rec; else a.push(rec);
    keepWhys(rec.id, doc);
    return write(CKEY, a) ? rec.id : "";
  }
  function removeCustom(id) {
    var w = rationales(); if (w[id]) { delete w[id]; write(WKEY, w); }
    return write(CKEY, custom().filter(function (c) { return c.id !== id; }));
  }

  /* ---------- rationale ("why") beside an order: never part of an item, a doc, a note or an export to the chart ---------- */
  var has = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  function cleanWhys(w) {
    var out = {};
    Object.keys(w && typeof w === "object" && !Array.isArray(w) ? w : {}).forEach(function (id) {
      var m = w[id]; if (!okId(id) || !m || typeof m !== "object") return;
      Object.keys(m).forEach(function (k) { var label = line(k), why = line(m[k]); if (label && typeof m[k] === "string" && !(label in {})) (out[id] = out[id] || {})[label] = why; });
    });
    return out;
  }
  var rationales = function () { absorb(); return cleanWhys(read(WKEY)); };
  function rationale(id, label) { var m = rationales()[id], n = inherited[id], d = defaults[id], k = line(label); return m && has(m, k) ? m[k] : n && has(n, k) ? n[k] : d && has(d, k) ? d[k] : ""; }
  function setRationale(id, label, text) {   // empty text removes it
    var w = rationales(), k = line(label), why = line(text);
    if (!okId(id) || !k || k in {}) return false;
    if (why || (defaults[id] && has(defaults[id], k)) || (inherited[id] && has(inherited[id], k))) (w[id] = w[id] || {})[k] = why;   // "" hides a built-in or merged why
    else if (w[id]) { delete w[id][k]; if (!Object.keys(w[id]).length) delete w[id]; }
    return write(WKEY, w);
  }
  /* ---------- backup ---------- */
  function exportJson(now) { return JSON.stringify({ app: "dxplan", version: 1, exportedAt: (now || new Date()).toISOString(), overrides: overrides(), custom: custom(), rationale: rationales() }, null, 2); }
  function readImport(text) {
    var d; try { d = JSON.parse(text); } catch (e) { return null; }
    if (!d || typeof d !== "object") return null;
    var found = {}, note = function (id, doc) { var w = whysIn(doc); if (Object.keys(w).length) found[id] = w; };
    if (d.app !== "dxplan") {
      var one = fromGuidelines(d); if (!one.length) return null;
      [].concat(d).forEach(function (g) {
        if (!g || !line(g.name)) return;
        var id = "custom-" + slug(line(g.id) || g.name), w = Object.assign(plainGuide(g).whys, whysIn(g.dxplan_sections));
        if (Object.keys(w).length) found[id] = w;
      });
      var res = { overrides: {}, custom: one }; if (Object.keys(found).length) res.rationale = found; return res;
    }
    Object.keys(d.overrides || {}).forEach(function (id) { note(id, d.overrides[id]); });
    [].concat(d.custom || []).forEach(function (c) { if (c) note(c.id, c.doc); });
    Object.keys(cleanWhys(d.rationale)).forEach(function (id) { found[id] = Object.assign(found[id] || {}, cleanWhys(d.rationale)[id]); });
    var out = { overrides: cleanOverrides(d.overrides), custom: cleanCustom(d.custom) }, w = cleanWhys(found);
    if (Object.keys(w).length) out.rationale = w;
    return out;
  }
  /* merge: what the file has replaces the same id here; everything else is kept */
  function applyImport(data) {
    var o = overrides(), by = {};
    /* a file that lists no attachments for a plan (an older backup, a bundle) does not drop the ones already here */
    var keep = function (next, old) { if (old && !(next.attachments || []).length && old.attachments.length) next.attachments = old.attachments; return next; };
    Object.keys(data.overrides).forEach(function (id) { o[id] = keep(data.overrides[id], o[id]); });
    custom().forEach(function (c) { data.custom.forEach(function (n) { if (n.id === c.id) keep(n.doc, c.doc); }); });
    data.custom.forEach(function (c) { by[c.id] = c; });
    var a = custom().map(function (c) { var n = by[c.id]; delete by[c.id]; return n || c; }).concat(data.custom.filter(function (c) { return by[c.id]; }));
    var w = rationales();
    Object.keys(data.rationale || {}).forEach(function (id) { w[id] = Object.assign(w[id] || {}, data.rationale[id]); });
    return write(OKEY, o) && write(CKEY, a) && write(WKEY, w);
  }

  /* for the notebook file (OneDrive / Google Drive / Export backup): null when there is nothing to back up */
  function backup() { return Object.keys(overrides()).length || custom().length || Object.keys(rationales()).length ? JSON.parse(exportJson()) : null; }
  /* onlyIfEmpty: an automatic load must never overwrite or bring back plans in a browser that already has its own */
  function restore(obj, onlyIfEmpty) {
    if (!obj || (onlyIfEmpty && backup())) return false;
    var data = readImport(JSON.stringify(obj)); return !!data && applyImport(data);
  }

  /* ---------- plain text copy of an edited or pasted plan ---------- */
  function renalLines(g) { var s = g.doc && g.doc.sections.filter(function (x) { return x.id === "r"; })[0]; return s ? s.items : g.renal_notes ? [g.renal_notes] : []; }
  function planText(g, checks) {
    var d = g.doc, K = DP.keepText, out = [K(d.title) + " - " + DP.BADGE, ""], renal = renalLines(g);
    if (checks) {
      out.push("Safety checks", "- " + DP.clean(checks.allergy.text), "- " + DP.clean(checks.renal.text));
      if (checks.renal.level === "warn" && renal.length) out.push("- Renal dosing: " + K(renal.join(", ")));
      out.push("");
    } else out.push("Allergies and renal function not checked. Verify before ordering.", "");
    if (d.note) out = out.concat(d.note.split("\n").map(K), "");
    d.sections.forEach(function (s) {
      out.push(K(s.title.replace(MERGED, "")));
      if (s.note) out = out.concat(s.note.split("\n").map(K));
      if (s.notes) out = out.concat(DP.paraLines(s.notes));
      out = out.concat(s.items.map(function (x) { return "- " + K(x); }));
      if (s.safe.length) out = out.concat("Options if beta-lactam allergy", s.safe.map(function (x) { return "- " + K(x); }));
      out.push("");
    });
    var when = d.updated ? " " + d.updated : "";
    out.push(g.ai ? "Source: " + AI_SOURCE + ". Saved locally" + when + "." : g.custom ? "Source: pasted plan, saved locally" + when + "." : "Source: " + DP.clean(g.source) + ". Reviewed " + g.last_reviewed + "." + (g.edited ? " Edited locally" + when + "." : ""));
    return out.join("\n");
  }

  var api = { split: split, OKEY: OKEY, CKEY: CKEY, WKEY: WKEY, rationales: rationales, rationale: rationale, setRationale: setRationale, cleanDoc: cleanDoc, toDoc: toDoc, sameDoc: sameDoc, parse: parse, keywords: keywords, overrides: overrides, custom: custom, merge: merge,
    webUrl: webUrl, linkSource: linkSource, cleanAttachments: cleanAttachments, localFileIds: localFileIds, safeTerm: safeTerm, geminiPrompt: geminiPrompt, parseGemini: parseGemini, slug: slug, toGuideline: toGuideline, saveOverride: saveOverride, resetOverride: resetOverride, saveCustom: saveCustom, removeCustom: removeCustom, settle: settle, exportJson: exportJson, backup: backup, restore: restore, readImport: readImport, applyImport: applyImport, renalLines: renalLines, planText: planText };
  root.DxPlanCustom = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
