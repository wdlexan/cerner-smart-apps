/* Notebook bridge for the toolkit tabs (window.NBBridge + module.exports for Node tests). Classic script, no network.
   Two jobs, both modeled on the COPD tab (tools/copd/app.js nbTarget / copdPlanApply):
   1. NB direct context: read the open Rounding-notebook patient from localStorage 'rounding-notebook-v1' (admission note, problems, PMHx, meds, labs, today's note)
      so a tab can highlight what the note already says, on top of the FHIR sync (notebook-open.js).
   2. Daily-note write-back: insertPlan() puts plain bullets under the matching "# Problem:" heading of today's note draft (p.noteDraft.text), or adds a new heading;
      apply() sends the bullets to the notebook frame (window.nbPlanApply in tools/round/index.html, so its screen and saved list stay in step) or, when that frame is not
      loaded, writes localStorage directly. Bullets already in the note are never added twice.
   Bullet rules: plain "- " lines; no "Treat:" prefixes; no markdown asterisks; no parentheses (a parenthetical with a number or unit is turned into ", ..." so doses survive, other glosses are dropped).
   Wording of the bullets comes from each tab; this file only cleans, de-duplicates and places them. Decision support, check before relying on it. */
(function (root) {
  "use strict";
  var KEY = "rounding-notebook-v1";
  var sq = function (s) { return String(s == null ? "" : s).replace(/\s+/g, " ").trim(); };

  /* ------------------------------------------------------------------ bullet cleaning */
  var DROP = /^(?:\[?\s*(?:your )?decision\b|\[?\s*decision\s*:|decision support|auto-generated|a draft for you|nothing is sent|check against|unverified|draft\b.*generated)/i;
  function stripParens(s) {
    for (var i = 0; i < 6 && /\([^()]*\)/.test(s); i++) {
      s = s.replace(/\s*\(([^()]*)\)/g, function (m, inner) { inner = sq(inner); return inner && /\d/.test(inner) ? ", " + inner : ""; });
    }
    return s.replace(/\(|\)/g, "");
  }
  /* one plan line -> clean bullet text ("" when it should not be written) */
  function clean(line) {
    var s = String(line == null ? "" : line).replace(/\*\*|`/g, "").replace(/^\s*(?:[-*\u2022\u2013]\s+)+/, "");
    s = s.replace(/^\s*(?:[^:\u2013\-]{0,60}[\u2013-]\s*)?treat(?:ment)?s?\b\s*\d*[.)]?\s*[:\u2013-]\s*/i, "");   // "Treat: ..." and "Heading - Treat: ..." prefixes
    s = s.replace(/\btreat(?:ment)?\s*\d*\s*:\s*/gi, "");
    s = stripParens(s).replace(/\s+,/g, ",").replace(/,(\s*,)+/g, ",").replace(/,\s*([.;:])/g, "$1").replace(/^[\s,;:]+/, "");
    s = sq(s);
    if (!s || DROP.test(s) || /^\[?_+\]?$/.test(s)) return "";
    if (/^[A-Z][A-Z0-9 &\/-]{2,40}:?$/.test(s)) return "";            // an all-capital section header such as PLAN
    return s;
  }
  var norm = function (s) { return sq(String(s || "").toLowerCase().replace(/^\s*[-*\u2022]\s*/, "").replace(/[^a-z0-9]+/g, " ")); };
  /* text or array -> unique clean bullets */
  function bullets(input, max) {
    var arr = Array.isArray(input) ? input : String(input == null ? "" : input).split(/\r?\n/), out = [], seen = {};
    arr.forEach(function (l) { var c = clean(l), k = norm(c); if (c && !seen[k]) { seen[k] = 1; out.push(c); } });
    return out.slice(0, max || 30);
  }

  /* ------------------------------------------------------------------ placing bullets in today's note */
  var SOAPLINE = /^\s*(?:S|O|A|P|A\/P|A&P|Pending|To do)\s*:/i;
  /* insertPlan(text, { heading, rx, bullets }) -> { text, added[], skipped[], mode }
     Existing "# heading" line matching rx: new bullets go at the end of that heading's block (before its S:/O:/A:/P: lines). No such heading: "# Heading:" + bullets at the end.
     A bullet whose words already appear as a line anywhere in the note is skipped. */
  /* Plan section of a note (same rules as js/treatment-suggest.js): "# Plan" / "Plan:" / A&P. Plain "Plan" ends at the next non-bullet heading; an A&P runs to the end. */
  var PLAN_H = /^\s*(?:#{1,3}\s*)?\**(?:plan|a\s*&\s*p|a\/p|assessment\s*(?:and|&|\/)\s*plan|impression\s*(?:and|&|\/)\s*plan)\**\s*:?\s*$/i, PLAN_WHOLE = /a\s*&\s*p|a\/p|assessment|impression/i,
    PLAN_END = /^\s*(?:#{1,3}\s+\S.*|[A-Z][A-Za-z0-9 &\/()'-]{1,40}:)\s*$/;
  function findPlan(lines) {
    var whole = -1, plain = -1, i;
    for (i = 0; i < lines.length; i++) { if (!PLAN_H.test(lines[i])) continue; if (PLAN_WHOLE.test(lines[i])) { if (whole < 0) whole = i; } else plain = i; }
    var i0 = whole >= 0 ? whole : plain; if (i0 < 0) return null; var end = lines.length;
    if (whole < 0) for (var j = i0 + 1; j < lines.length; j++) if (!/^\s*[-*\u2022]/.test(lines[j]) && PLAN_END.test(lines[j])) { end = j; break; }
    return { i: i0, end: end };
  }
  /* spec.plan = true: the lines go into the note's Plan section (created as "# Plan:" at the end when there is none; a matching problem heading is used only when it exists and there is no Plan).
     spec.prev = bullets this module put in earlier (spec.key names the module): they are replaced, never duplicated, and keep their place. spec.legacy = regex of an older "# heading" block of this module that is folded in. */
  function insertPlanSection(text, spec, rx, bl) {
    var lines = text.split("\n"), own = {}, drop = {}, k, i;
    (spec.prev || []).forEach(function (b) { own[norm(b)] = 1; });
    if (spec.legacy instanceof RegExp) for (i = 0; i < lines.length; i++) if (/^\s*#/.test(lines[i]) && spec.legacy.test(lines[i].replace(/^\s*#+\s*/, ""))) {
      drop[i] = 1; for (k = i + 1; k < lines.length && lines[k].trim() && !/^\s*#/.test(lines[k]) && !SOAPLINE.test(lines[k]); k++) { drop[k] = 1; own[norm(lines[k])] = 1; }
    }
    for (i = 0; i < lines.length; i++) if (!drop[i] && own[norm(lines[i])] && /^\s*[-*\u2022]/.test(lines[i])) drop[i] = 1;
    var first = -1, kept = [], gone = {}; for (i = 0; i < lines.length; i++) { if (drop[i]) { if (first < 0) first = kept.length; if (/^\s*[-*\u2022]/.test(lines[i])) gone[norm(lines[i])] = 1; } else kept.push(lines[i]); }
    var have = {}; kept.forEach(function (l) { var n = norm(l); if (n) have[n] = 1; });
    var ins = [], skipped = [], seen = {}; bl.forEach(function (b) { var n = norm(b); if (have[n] || seen[n]) skipped.push(b); else { seen[n] = 1; ins.push(b); } });
    var added = ins.filter(function (b) { return !gone[norm(b)]; }), removed = Object.keys(gone).filter(function (n) { return !seen[n]; }), add = ins.map(function (b) { return "- " + b; });
    var pl = findPlan(kept), mode = "plan", out;
    if (!ins.length) { out = kept.join("\n"); }
    else if (pl) {
      var at = pl.i + 1; for (k = pl.end - 1; k > pl.i; k--) if (kept[k].trim()) { at = k + 1; break; }
      if (first > pl.i && first <= at) at = first;
      kept.splice.apply(kept, [at, 0].concat(add)); out = kept.join("\n");
    } else {
      var ph = -1; for (i = 0; i < kept.length; i++) if (/^\s*#/.test(kept[i]) && rx && rx.test(kept[i].replace(/^\s*#+\s*/, ""))) { ph = i; break; }
      if (ph >= 0) { var j = ph + 1; while (j < kept.length && kept[j].trim() && !/^\s*#/.test(kept[j]) && !SOAPLINE.test(kept[j])) j++; kept.splice.apply(kept, [j, 0].concat(add)); out = kept.join("\n"); mode = "existing"; }
      else { var base = kept.join("\n").replace(/\s+$/, ""); out = (base ? base + "\n\n" : "") + "# Plan:\n" + add.join("\n") + "\n"; mode = "plan-new"; }
    }
    out = out.replace(/\n{3,}/g, "\n\n"); if (/\n$/.test(text) && !/\n$/.test(out)) out += "\n";
    var changed = out !== text;
    return { text: out, added: added, skipped: skipped, removed: removed, own: ins, changed: changed, mode: changed ? mode : "none" };
  }
  function insertPlan(text, spec) {
    text = String(text == null ? "" : text); spec = spec || {};
    if (spec.plan) { var prx = spec.rx instanceof RegExp ? spec.rx : spec.rx ? new RegExp(spec.rx, "i") : null; return insertPlanSection(text, spec, prx, bullets(spec.bullets)); }
    var rx = spec.rx instanceof RegExp ? spec.rx : spec.rx ? new RegExp(spec.rx, "i") : null, heading = sq(spec.heading || "Plan");
    var have = {}; text.split(/\r?\n/).forEach(function (l) { var k = norm(l); if (k) have[k] = 1; });
    var added = [], skipped = [], seen = {};
    bullets(spec.bullets).forEach(function (b) { var k = norm(b); if (have[k] || seen[k]) skipped.push(b); else { seen[k] = 1; added.push(b); } });
    if (!added.length) return { text: text, added: added, skipped: skipped, mode: "none" };
    var lines = text.split("\n"), at = -1;
    for (var i = 0; i < lines.length; i++) if (/^\s*#/.test(lines[i]) && ((rx && rx.test(lines[i].replace(/^\s*#+\s*/, ""))) || norm(lines[i].replace(/^\s*#+\s*/, "").replace(/:.*$/, "")) === norm(heading))) { at = i; break; }
    var add = added.map(function (b) { return "- " + b; });
    if (at >= 0) {
      var j = at + 1; while (j < lines.length && lines[j].trim() && !/^\s*#/.test(lines[j]) && !SOAPLINE.test(lines[j])) j++;
      lines.splice.apply(lines, [j, 0].concat(add));
      return { text: lines.join("\n"), added: added, skipped: skipped, mode: "existing" };
    }
    var base = text.replace(/\s+$/, "");
    return { text: (base ? base + "\n\n" : "") + "# " + heading + ":\n" + add.join("\n") + "\n", added: added, skipped: skipped, mode: "new" };
  }

  /* ------------------------------------------------------------------ reading the notebook patient */
  function readStore(win) { try { return JSON.parse((win || root).localStorage.getItem(KEY) || "null"); } catch (e) { return null; } }
  function current(win) {
    win = win || root; var id = ""; try { id = (win.parent && win.parent.TKCurrentNotebookPt && win.parent.TKCurrentNotebookPt()) || ""; } catch (e) {}
    var S = readStore(win); if (!id && S) id = S.cur || "";
    var p = S && (S.patients || []).find(function (x) { return x.id === id; });
    return p ? { id: id, p: p, store: S } : null;
  }
  var PRE_NEG = /\b(?:no|not|without|denies|denied|deny|negative for|neg for|absence of|free of|nil|never|no evidence of|no signs? of|no history of|no hx of|no known|nor|ruled out|resolved)\b[^.;:\n]*$/i;
  var POST_NEG = /^[\s,)\]-]*(?:was |is |has been |were |now )?(?:ruled out|excluded|negative|neg\b|absent|not (?:seen|present|suspected|found|likely))/i;
  function negatedAt(text, start, end) {
    var b = Math.max(text.lastIndexOf(".", start), text.lastIndexOf(";", start), text.lastIndexOf(":", start), text.lastIndexOf("\n", start)), pre = text.slice(b + 1, start), cut = /\b(?:but|however|although|except|though)\b/ig, m, last = -1;
    while ((m = cut.exec(pre))) last = m.index + m[0].length;
    if (last >= 0) pre = pre.slice(last);
    var after = text.slice(end, end + 60), stop = after.search(/[.;\n]/); if (stop >= 0) after = after.slice(0, stop);
    return PRE_NEG.test(pre.slice(-70)) || POST_NEG.test(after);
  }
  /* what the notebook holds for this patient, as plain text sections plus lists */
  function contextOf(p) {
    p = p || {}; var a = p.admission || {}, meds = (a.meds || []).filter(function (m) { return m && m.name && !/stop|discontinu|hold/i.test((m.dc || "") + " " + (m.group || "")); }),
      medLines = meds.map(function (m) { return [m.name, m.dose, m.route, m.freq].filter(Boolean).join(" "); }),
      probs = (a.problems || []).filter(function (x) { return x && x.text && x.status !== "Resolved"; }).map(function (x) { return x.text + (x.plan ? ": " + x.plan : ""); }),
      pm = Array.isArray(p.pmhxList) ? p.pmhxList.map(String) : [], labs = (p.labs || []).filter(function (l) { return l && l.name; });
    var sec = { adm: [a.oneLiner, a.summary, a.raw].filter(Boolean).join("\n"), probs: probs.join("\n"), pmhx: pm.join("\n"), meds: medLines.concat(String(a.medsRaw || "").split("\n")).filter(Boolean).join("\n"),
      allergy: String((p.basics && p.basics.allergies) || ""), labs: labs.map(function (l) { return l.name + " " + l.value + " " + (l.unit || ""); }).join("\n"),
      imaging: (p.imaging || []).map(function (x) { return [x.title, x.text, x.result, x.impression].filter(Boolean).join(" "); }).join("\n"), today: String((p.noteDraft && p.noteDraft.text) || "") };
    return { id: p.id || "", name: p.name || "", age: p.age || "", sex: p.sex || "", reason: p.reason || "", sec: sec, labs: labs, meds: medLines, problems: probs, hasAdmission: !!String(a.raw || "").trim() };
  }
  var ORDER = ["probs", "adm", "pmhx", "meds", "allergy", "imaging", "labs", "today"], LABEL = { probs: "problem list", adm: "admission note", pmhx: "PMHx", meds: "medications", allergy: "allergies", imaging: "imaging", labs: "labs", today: "today's note" };
  /* first non-negated match of rx in the notebook text: { section, label, text } or null. only = list of section keys to look in */
  function find(ctx, rx, only) {
    if (!ctx) return null; var g = new RegExp(rx.source, rx.flags.indexOf("g") >= 0 ? rx.flags : rx.flags + "g");
    var secs = only || ORDER;
    for (var i = 0; i < secs.length; i++) {
      var t = ctx.sec[secs[i]] || "", m; g.lastIndex = 0;
      while (t && (m = g.exec(t))) {
        if (!negatedAt(t, m.index, m.index + m[0].length)) { var s0 = Math.max(0, m.index - 30); return { section: secs[i], label: LABEL[secs[i]], text: sq(t.slice(s0, m.index + m[0].length + 40)), match: m[0] }; }
        if (!m[0].length) g.lastIndex++;
      }
    }
    return null;
  }
  /* newest value of a lab whose name matches rx from the notebook's labs (then "name 128" typed in the admission note): { v, unit, date, src } or null */
  function lab(ctx, rx, adm) {
    if (!ctx) return null; var best = null;
    ctx.labs.forEach(function (l) { if (rx.test(l.name)) { var v = parseFloat(String(l.value).replace(/[^\d.\-]/g, "")); if (isFinite(v)) { var d = (l.date || "") + " " + (l.time || ""); if (!best || d >= best.d) best = { v: v, unit: l.unit || "", date: l.date || "", d: d, src: "labs" }; } } });
    if (best || !adm) return best;
    var m = adm.exec(ctx.sec.adm || ""); if (m) { var v2 = parseFloat(m[1]); if (isFinite(v2)) return { v: v2, unit: "", date: "", d: "", src: "admission note" }; }
    return null;
  }

  /* ------------------------------------------------------------------ in a tool frame */
  function apply(spec, win) {
    win = win || root; var tg = current(win);
    if (!tg) return { ok: false, added: [], skipped: [], reason: "No Rounding Notebook patient is open." };
    var res = null;
    try { var fr = win.parent.document.querySelector('#frames iframe[data-k="round"]'), w = fr && fr.contentWindow; if (w && typeof w.nbPlanApply === "function") res = w.nbPlanApply(tg.id, spec); } catch (e) {}
    if (res) return res;
    var S = tg.store, p = tg.p; p.noteDraft = p.noteDraft || { date: today(), text: "", course: "" };
    if (p.noteDraft.editId) return { ok: false, added: [], skipped: [], reason: "A saved note is open for editing in the notebook. Save or cancel it first." };
    var r = insertPlan(p.noteDraft.text || "", ownSpec(p, spec));
    if (r.added.length || r.changed) { if (!String(p.noteDraft.text || "").trim()) p.noteDraft.date = today(); p.noteDraft.text = r.text; remember(p, spec, r); S.savedAt = Date.now(); try { win.localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { return { ok: false, added: [], skipped: [], reason: "Could not save: " + e.message }; } }
    return { ok: true, added: r.added, skipped: r.skipped, removed: r.removed || [], mode: r.mode };
  }
  /* plan-mode modules (spec.key): remember which bullets they put in, so the next insert replaces them */
  function ownSpec(p, spec) { if (!spec || !spec.plan || !spec.key) return spec; var o = Object.assign({}, spec); o.prev = ((p.noteDraft || {}).planOwn || {})[spec.key] || []; return o; }
  function remember(p, spec, r) { if (spec && spec.plan && spec.key && r.own) { p.noteDraft.planOwn = p.noteDraft.planOwn || {}; p.noteDraft.planOwn[spec.key] = r.own; } }
  function today() { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function say(res, heading) {
    if (!res.ok) return res.reason || "Could not write to the notebook.";
    var pm = /^plan/.test(res.mode || "") || (res.removed && res.removed.length);
    if (pm && (res.added.length || res.mode !== "none")) return (res.added.length ? "Added " + res.added.length + " line" + (res.added.length === 1 ? "" : "s") : "Updated the lines") + (res.mode === "plan-new" ? " under a new # Plan" : " in the Plan section") + (res.removed && res.removed.length ? "; replaced " + res.removed.length + " earlier line" + (res.removed.length === 1 ? "" : "s") : "") + ".";
    if (!res.added.length) return res.skipped.length || pm ? "Already in today's note: nothing added." : "No plan lines to add.";
    return "Added " + res.added.length + " line" + (res.added.length === 1 ? "" : "s") + (res.mode === "new" ? " under a new heading " : " under ") + "# " + heading + (res.skipped.length ? "; " + res.skipped.length + " already there." : ".");
  }
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  /* "Insert Plan into Daily Note" button. opts: { heading, rx, getBullets() -> string | string[], label } ; returns the element */
  function button(opts) {
    var d = root.document, wrap = d.createElement("span"); wrap.className = "nb-ins";
    wrap.innerHTML = '<button type="button" class="nb-ins-btn" title="Adds these lines as plain bullets under the matching problem heading in today\'s Daily note (Rounding notebook); lines already there are skipped">' + esc(opts.label || "Insert Plan into Daily Note") + '</button> <span class="nb-ins-msg" aria-live="polite" style="font-size:12.5px;opacity:.85"></span>';
    var b = wrap.querySelector("button"), m = wrap.querySelector(".nb-ins-msg");
    b.onclick = function () {
      var bl = bullets(typeof opts.getBullets === "function" ? opts.getBullets() : opts.getBullets);
      if (!bl.length) { m.textContent = "No plan lines to add yet."; return; }
      var res = apply({ heading: opts.heading, rx: opts.rx, bullets: bl, plan: !!opts.plan, key: opts.key, legacy: opts.legacy }); m.textContent = say(res, opts.heading);
      if (res.ok && (res.added.length || res.mode !== "none")) { b.textContent = "\u2713 Inserted"; setTimeout(function () { b.textContent = opts.label || "Insert Plan into Daily Note"; }, 1800); }
    };
    return wrap;
  }
  var CSS = ".nb-ins-btn{font:inherit;font-size:13px;font-weight:700;padding:5px 12px;border-radius:8px;cursor:pointer;color:#0b3d6b;background:#e3effb;border:1px solid #9cc3ec}.nb-ins-btn:hover{background:#d3e6f8}" +
    ".nb-ctx{border:1px solid #9cc3ec;border-left:4px solid #0b6bcb;border-radius:10px;background:rgba(11,107,203,.06);margin:0 0 12px;font-size:13.5px}.nb-ctx>summary{padding:8px 14px;font-weight:700;cursor:pointer}.nb-ctx .in{padding:0 14px 12px}" +
    ".nb-chips{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}.nb-chip{padding:3px 10px;border-radius:12px;font-size:12.5px;border:1px solid #c9d2dc;background:rgba(127,127,127,.08)}.nb-chip.on{border-color:#2e8b57;background:rgba(46,139,87,.14);font-weight:600}.nb-chip.warn{border-color:#d9822b;background:rgba(217,130,43,.16);font-weight:700}.nb-chip.off{opacity:.65}@media print{.nb-ctx,.nb-ins{display:none!important}}";
  function style() { var d = root.document; if (d.getElementById("nb-css")) return; var s = d.createElement("style"); s.id = "nb-css"; s.textContent = CSS; (d.head || d.documentElement).appendChild(s); }
  /* context card: factors = [{ label, rx?, only?, get?(ctx) -> {text, warn?} | null }] ; refreshed when the notebook changes. returns { el, update(), found } */
  function card(opts) {
    var d = root.document; style(); var el = d.createElement("details"); el.className = "nb-ctx"; el.open = true; var found = {};
    function render() {
      var tg = current(); found = {};
      if (!tg) { el.innerHTML = "<summary>\ud83d\udcd3 Rounding notebook</summary><div class=\"in\">No notebook patient is open, so nothing is read from the notebook. Open a patient in the Rounding notebook, then open this tab from there.</div>"; return found; }
      var ctx = contextOf(tg.p), chips = [];
      (opts.factors || []).forEach(function (f) {
        var r = f.get ? f.get(ctx) : (f.rx ? find(ctx, f.rx, f.only) : null);
        if (r && r.section) r = { text: r.match + " · " + r.label, src: r.text };   // a find() hit: matched word + where, snippet as the tooltip
        if (r) { found[f.id || f.label] = r; chips.push('<span class="nb-chip ' + (r.warn ? "warn" : "on") + '" title="' + esc(r.src || r.label || "") + '">\u2713 ' + esc(f.label) + (r.text ? ": " + esc(r.text) : "") + "</span>"); }
        else chips.push('<span class="nb-chip off">' + esc(f.label) + ": not found in the notebook</span>");
      });
      el.innerHTML = "<summary>\ud83d\udcd3 From the Rounding notebook: " + esc(ctx.name || "patient") + (ctx.age ? ", " + esc(ctx.age) + " y" : "") + "</summary><div class=\"in\">" +
        (ctx.hasAdmission ? "" : "<div style=\"margin-bottom:4px\">No admission note is pasted for this patient yet; only problems, meds and labs are read.</div>") +
        '<div class="nb-chips">' + chips.join("") + "</div><div style=\"font-size:12px;opacity:.8\">Read straight from the notebook note (negated mentions such as \u201cno history of\u2026\u201d are ignored). Check against the chart.</div></div>";
      if (opts.onUpdate) { try { opts.onUpdate(found, ctx, tg); } catch (e) {} }
      return found;
    }
    var t = null, later = function () { clearTimeout(t); t = setTimeout(render, 250); };
    root.addEventListener("storage", function (e) { if (!e.key || e.key === KEY) later(); }); root.addEventListener("focus", later);
    d.addEventListener("visibilitychange", function () { if (!d.hidden) later(); });
    render();
    return { el: el, update: render, get found() { return found; } };
  }

  var api = { KEY: KEY, clean: clean, norm: norm, bullets: bullets, insertPlan: insertPlan, findPlan: findPlan, ownSpec: ownSpec, remember: remember, contextOf: contextOf, find: find, lab: lab, negatedAt: negatedAt, current: current, readStore: readStore, apply: apply, say: say, button: button, card: card };
  root.NBBridge = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
