/* Warnings & Templates pop-out (classic script, window.AssistPop + module.exports). Used by tools/round/index.html (toolbar toggle "Warnings window", snapshot sender, insert handler)
   and by tools/round/assist-popout.html (the separate half-width page, mountPage).
   On / off: localStorage 'tk_assist_popout' ('1' = on). ON opens (or focuses) ONE named window 'tkAssist' (never a duplicate, also not when the patient changes: the notebook just sends a new snapshot).
   OFF closes it and sends an empty snapshot, so nothing is shown. While it is on, the notebook hides its own automatic pearl strip and template pills (body.ap-on) so the note view stays clean.
   Content = build(level, src): level 1 (Assistant Off) -> nothing; 2 (Safety Only) -> warnings only, no templates; 3 (Full) -> warnings + suggested diagnosis templates.
   Sync: the notebook window is the only writer of the notebook. It posts {type:'snap', from:'main', on, level, pid, name, room, warnings[], templates[]} on a BroadcastChannel; the pop-out answers
   {type:'insert-note'|'insert-problem'|'insert-tpl', pid, ...} and {type:'hello'|'bye'}. Everything inserted is plain text (plain(): no #, *, **, backticks). */
(function (root) {
  "use strict";
  var CHANNEL = "tk-assist-popout-v1", KEY = "tk_assist_popout", SNAP_KEY = "tk_assist_snap", WIN = "tkAssist";
  var MODES = { 1: "off", 2: "safety", 3: "full" };

  /* ---------- plain text ---------- */
  function plain(s) {
    return String(s == null ? "" : s).replace(/\r/g, "").split("\n").map(function (l) {
      return l.replace(/^\s{0,3}#{1,6}\s*/, "").replace(/\*\*|__(?=\S)/g, "").replace(/`+/g, "").replace(/^(\s*)\*\s+/, "$1- ").replace(/\*/g, "").replace(/\s+$/, "");
    }).join("\n");
  }
  var clean = function (s) { return plain(s).replace(/\s+/g, " ").trim(); };
  var lower1 = function (s) { return s ? s.charAt(0).toLowerCase() + s.slice(1) : s; };

  /* ---------- on / off state ---------- */
  function isOn(st) { try { return (st || root.localStorage).getItem(KEY) === "1"; } catch (e) { return false; } }
  function setOn(on, st) { try { (st || root.localStorage).setItem(KEY, on ? "1" : "0"); } catch (e) {} return !!on; }
  function modeOf(level) { return MODES[level] || "safety"; }

  /* ---------- content for one patient ----------
     src = { pearls:[{id,title,severity:{label,level}|string,detail,pearl,action}], dw:[{id,title,severity,action,watchFor}], tpls:[{id,title,src}] } (already matched to the patient by the notebook) */
  function sevOf(x) { var v = x && x.severity; v = v && typeof v === "object" ? (v.level || v.label) : v; return String(v || "").toLowerCase(); }
  function warnLine(title, act) { title = clean(title).replace(/[.;:]+$/, ""); act = clean(act).replace(/\.*$/, ""); return "- " + title + (act ? ": " + lower1(act) : "") + "."; }
  function build(level, src, meta) {
    meta = meta || {}; src = src || {};
    var out = { on: meta.on !== false, level: level, mode: modeOf(level), pid: meta.pid || "", name: meta.name || "", room: meta.room || "", warnings: [], templates: [] };
    if (!out.on || level === 1) { out.empty = true; return out; }       // Off (or toggled off): nothing at all
    (src.dw || []).forEach(function (x) {
      if (!x || !x.title) return;
      out.warnings.push({ key: "dw:" + (x.id || x.title), kind: "Decline Watch", title: clean(x.title), sev: sevOf(x) === "high" ? "high" : "watch", detail: clean(x.watchFor), action: clean(x.action), line: warnLine(x.title, x.action) });
    });
    (src.pearls || []).forEach(function (x) {
      if (!x || !x.title) return;
      var sv = sevOf(x), info = sv === "info" || sv === "low";
      if (level === 2 && info) return;                                   // Safety Only: no informational pearls
      out.warnings.push({ key: "pl:" + (x.id || x.title), kind: "Pearl", title: clean(x.title), sev: /high|critical/.test(sv) ? "high" : info ? "info" : "watch", detail: clean(x.pearl || x.detail), action: clean(x.action), line: warnLine(x.title, x.action || x.pearl) });
    });
    out.warnings.sort(function (a, b) { var r = { high: 0, watch: 1, info: 2 }; return r[a.sev] - r[b.sev]; });
    if (meta.templates == null ? level === 3 : meta.templates) (src.tpls || []).forEach(function (x) { if (x && x.id) out.templates.push({ id: String(x.id), label: clean(x.title), src: clean(x.src) }); });
    out.empty = !out.warnings.length && !out.templates.length;
    return out;
  }

  /* ---------- inserts (pure, work on the patient object) ---------- */
  /* plain bullet appended to the Problem list: plan line added under the matching active problem, or a new active problem; never duplicated. Returns 'added' | 'exists' | 'new' | false */
  function addToProblems(p, title, line) {
    if (!p || !title) return false; var a = p.admission = p.admission || {}; a.problems = a.problems || [];
    line = plain(line).replace(/^-\s*/, "").trim(); title = clean(title); var tl = title.toLowerCase();
    var hit = a.problems.filter(function (x) { return x && x.text && x.status !== "Resolved" && (x.text.toLowerCase().indexOf(tl) >= 0 || tl.indexOf(x.text.toLowerCase()) >= 0); })[0];
    if (!hit) { a.problems.push({ text: title, status: "Active", plan: line, course: "", src: "assist" }); return "new"; }
    var cur = String(hit.plan || ""); if (line && cur.toLowerCase().indexOf(line.toLowerCase()) >= 0) return "exists";
    if (line) hit.plan = cur ? cur.replace(/\s+$/, "") + "\n" + line : line; return "added";
  }
  /* template body -> plain text block under a plain heading line */
  function templateText(label, body) { return clean(label).replace(/[.:]+$/, "") + ":\n" + plain(body).replace(/^\n+|\s+$/g, ""); }

  /* ---------- window ---------- */
  /* The page the window shows. It is written into the window that window.open("") just returned (same click, so the pop-up is never blocked and the reference is never lost),
     so it does not depend on a second navigation. Scripts are added by absolute URL (o.base); if they are slow or blocked, the notebook mounts the page itself (watchdog in launch()). */
  var PAGE_CSS = "*{box-sizing:border-box}html,body{height:100%;margin:0}html{color-scheme:only light}body{display:flex;flex-direction:column;font:14px/1.4 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#111827;background:#fff}" +
    "header{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 14px;padding:8px 12px;background:#f9fafb;border-bottom:1px solid #e5e7eb}#who{font-weight:700;font-size:15px}#mode{color:#374151}#st{padding:8px 12px;font-size:12.5px;color:#374151}" +
    "main{flex:1;overflow:auto;padding:0 12px 10px}.card{border:1px solid #e5e7eb;border-left:4px solid #9ca3af;border-radius:8px;padding:5px 8px;margin-bottom:8px;background:#fff}.card.high{border-left-color:#b91c1c;background:#fef2f2}.card.watch{border-left-color:#d97706;background:#fffbeb}.card.tpl{border-left-color:#2d5bd7}" +
    ".hd{display:flex;align-items:baseline;gap:6px;width:100%;text-align:left;border:0;background:none;color:inherit;padding:1px 0;margin:0;cursor:pointer;font:inherit}.hd.sh{font-size:13px;font-weight:700;color:#374151;margin:8px 0 4px;border-bottom:1px solid #e5e7eb}" +
    ".hd .chev{width:1.1em;font-size:11px;color:#6b7280}.hd .cnt{margin-left:auto;font-size:11.5px;color:#6b7280}.hd.ch .k{margin-left:auto}.bulk{display:flex;gap:6px;margin:8px 0 2px}.bulk button{padding:1px 8px;font-size:12px}" +
    ".t{font-weight:700}.k{font-size:11.5px;color:#6b7280}.d,.a{font-size:13px;margin-top:3px}.row{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}" +
    "button{font:inherit;font-size:12.5px;padding:4px 10px;border-radius:7px;border:1px solid #2d5bd7;background:#fff;color:#2d5bd7;cursor:pointer}button.sm{padding:1px 8px;font-size:12px}" +
    ".dwb{margin:8px 0}.dwb summary .sp{flex:1}.dwwrap{margin:0}footer{display:flex;padding:8px 12px;background:#f9fafb;border-top:1px solid #e5e7eb}footer .sp{flex:1}";
  function pageHtml(base) {
    var sc = base ? ["note-popout.js", "collapse-state.js", "assist-popout.js"].map(function (n) { return '<script src="' + base + n + '"><\/script>'; }).join("") : "";
    return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Warnings &amp; Templates</title><style>' + PAGE_CSS + '</style><style id="dwCss"></style></head><body>' +
      '<header><div id="who">Warnings &amp; Templates</div><div id="mode">Loading warnings…</div></header><div id="st" role="status" aria-live="polite">Loading warnings…</div><main id="list"></main>' +
      '<footer><span class="sp"></span><button id="close" type="button" title="Turn the Warnings window off">Close</button></footer>' + sc +
      '<script>try{if(window.AssistPop&&window.CS)window.AssistPop.mountPage(window);}catch(e){var s=document.getElementById("st");if(s)s.textContent="The Warnings window could not start: "+e.message;}<\/script></body></html>';
  }
  function launch(o) {   // o = {open, metrics, url, base, reg:{win}} -> {action:'opened'|'focused'|'blocked'}. Call it synchronously from the click handler.
    var reg = o.reg || {}, ex = reg.win;
    if (ex && !ex.closed) { try { ex.focus(); } catch (e) {} return { action: "focused", win: ex };}
    var NP = root.NotePop || (typeof require === "function" ? require("./note-popout.js") : null);
    var sz = NP.size(o.metrics, NP.pickSide(o.metrics)), w = o.open("", WIN, NP.features(sz));   // synchronous: still inside the user's click
    if (!w) return { action: "blocked" };
    reg.win = w;
    var live = false; try { live = !!(w.document && w.document.getElementById("list")); } catch (e) { live = false; }   // the named window survived (e.g. the notebook was reloaded): reuse it, never duplicate
    if (live) { try { w.focus(); } catch (e) {} return { action: "focused", win: w, size: sz }; }
    var wrote = false;
    try { var d = w.document; d.open(); d.write(pageHtml(o.base)); d.close(); wrote = true; } catch (e) { wrote = false; }
    if (!wrote) { try { w.location.href = o.url; } catch (e) {} }          // the old way, only if the window will not take a written page
    else if (root.setTimeout) root.setTimeout(function () { try { if (w && !w.closed && !w.__apMounted) mountPage(w); } catch (e) {} }, 1500);   // scripts slow or blocked: mount from here
    return { action: "opened", win: w, size: sz, wrote: wrote };
  }
  function close(reg) { var w = reg && reg.win; if (w && !w.closed) { try { w.close(); } catch (e) {} } if (reg) reg.win = null; }

  /* ---------- delivery: BroadcastChannel is the main path; these two make sure the window gets a snapshot even if it mounted after the push ----------
     publish(msg, reg, st): saves the snapshot in localStorage (SNAP_KEY, read by the window on load and on 'storage') and posts it straight to the open window (window.postMessage). */
  function publish(msg, reg, st) {
    try { (st || root.localStorage).setItem(SNAP_KEY, JSON.stringify(msg)); } catch (e) {}
    var w = reg && reg.win; if (w && !w.closed) { try { w.postMessage(msg, "*"); } catch (e) {} }
  }
  function readSnap(st) { try { var m = JSON.parse((st || root.localStorage).getItem(SNAP_KEY) || "null"); return m && m.type === "snap" ? m : null; } catch (e) { return null; } }

  /* ---------- pop-out page ---------- */
  function mountPage(win) {
    if (win.__apMounted) return win.__apMounted;          // already mounted (by the page's own script or by the notebook): never twice
    win.__apMounted = true;
    var doc = win.document, $ = function (i) { return doc.getElementById(i); }, ch = null, snap = null;
    try { if (win.BroadcastChannel) ch = new win.BroadcastChannel(CHANNEL); } catch (e) { ch = null; }
    var post = function (m) { if (ch) { m.from = "pop"; ch.postMessage(m); } };
    var tries = 0, live = false;
    var st = $("st"), who = $("who"), list = $("list"), main = list, CS = root.CS || require("./collapse-state.js"), cs = CS.create();
    var el = function (tag, cls, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    var btn = function (label, title, fn) { var b = el("button", "", label); b.type = "button"; b.title = title; b.addEventListener("click", fn); return b; };
    function render() { try { draw(); } catch (e) { fail(e); } }
    /* a runtime / DOM error is shown in the window (never a blank page) and logged */
    function fail(e) {
      try { if (root.console) root.console.error("[Warnings window]", e); } catch (x) {}
      try { who.textContent = "Warnings & Templates"; st.textContent = "The Warnings window hit an error: " + ((e && e.message) || e); list.textContent = ""; var pre = el("pre", "diag", String((e && e.stack) || e)); pre.style.cssText = "white-space:pre-wrap;font-size:12px;color:#991b1b"; list.appendChild(pre); } catch (x) {}
    }
    /* 24h Watch-Out: the collapsible card stack (count badge, severity + CIHI tags, Matched chips, Watch / Action, buttons). Drawn only here; clicks go back to the notebook as messages. */
    function labelled(cls, label, text) { var d = el("div", cls); d.appendChild(el("b", "", label)); d.appendChild(doc.createTextNode(" " + text)); return d; }
    function stop(fn) { return function (ev) { try { ev.preventDefault(); ev.stopPropagation(); } catch (e) {} fn(); }; }
    function copyText(t) {
      var done = function () { st.textContent = "If/Then watch-outs copied."; };
      try { win.navigator.clipboard.writeText(t).then(done, function () { fallbackCopy(t); done(); }); } catch (e) { fallbackCopy(t); done(); }
    }
    function fallbackCopy(t) { try { var ta = doc.createElement("textarea"); ta.value = t; doc.body.appendChild(ta); ta.select(); doc.execCommand("copy"); doc.body.removeChild(ta); } catch (e) {} }
    function watchStack(s, wk) {
      var wrap = el("div", "dwb dwwrap");
      if (!wk.length) { wrap.appendChild(el("span", "dwpill", "24h Watch: None triggered")); return wrap; }
      var high = wk.filter(function (w) { return w.sev === "high"; }).length, det = el("details", ""), sum = el("summary", ""), allKeys = ["dw:banner"].concat(wk.map(function (w) { return w.key; }));
      if (CS.isOpen(cs, "dw:banner")) det.open = true;
      det.addEventListener("toggle", function () { cs.open["dw:banner"] = !!det.open; });
      var ttl = el("span", "", "⚠ 24h Watch-Out (" + wk.length + ")"); ttl.style.color = high ? "#991b1b" : "#92400e"; sum.appendChild(ttl); sum.appendChild(el("span", "sp"));
      sum.style.cssText = "cursor:pointer;display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-weight:600";
      var sb = function (label, title, fn) { var b = btn(label, title, stop(fn)); b.className = "sm"; sum.appendChild(b); };
      sb("Expand all", "Open every card", function () { CS.setAll(cs, allKeys, true); render(); });
      sb("Collapse all", "Close every card", function () { CS.setAll(cs, allKeys, false); render(); });
      sb("Copy If/Then for Sign-Out", "Copy the watch-outs as plain If/Then lines", function () { if (s.ifThen) copyText(s.ifThen); else st.textContent = "Nothing to copy."; });
      sb("⚙ Rules", "Open the rules editor in the Rounding notebook", function () { post({ type: "open-rules", pid: s.pid }); });
      det.appendChild(sum);
      wk.forEach(function (w) {
        var c = el("details", "dwcard " + w.sev + (w.pre ? " pc" : "")), h = el("summary", ""); if (CS.isOpen(cs, w.key)) c.open = true;
        c.addEventListener("toggle", function () { cs.open[w.key] = !!c.open; });
        h.appendChild(el("b", "", w.title)); h.appendChild(el("span", "dwbadge", w.badge));
        if (w.cihi) { var cp = el("span", ""); cp.innerHTML = w.cihi; h.appendChild(cp); }
        if (w.guide) { var g = btn("Bedside checklist", "Insert the bedside stabilization checklist (" + (w.guideLabel || "") + ") into today's note as plain text", stop(function () { post({ type: "insert-guide", pid: s.pid, guide: w.guide, title: w.title }); })); g.className = "sm"; g.style.marginLeft = "6px"; h.appendChild(g); }
        if (w.esc) { var e2 = btn("Ward escalation check", "Open the Ward Escalation / Transfer Check in the Rounding notebook", stop(function () { post({ type: "open-esc", pid: s.pid }); })); e2.className = "sm"; e2.style.marginLeft = "6px"; h.appendChild(e2); }
        c.appendChild(h);
        if (w.pre && w.action) { var nw = labelled("dwnow", "Now:", w.action); c.appendChild(nw); }
        var ch = el("div", ""); w.matches.forEach(function (m) { ch.appendChild(el("span", "dwchip", "Matched: " + m)); }); c.appendChild(ch);
        if (w.ss) {
          var cu = el("div", "dwss"); cu.appendChild(el("b", "", "Culprit medications detected: "));
          w.ss.culprits.forEach(function (m) { cu.appendChild(el("span", "dwdrug" + (m.held ? " dwheld" : ""), (m.name ? m.name.charAt(0).toUpperCase() + m.name.slice(1) : "") + (m.held ? " (held / missed)" : ""))); });
          var why = el("div", "", "Triggered because: " + w.ss.why + (w.ss.pathway ? " [" + w.ss.pathway + "]" : "")); why.style.cssText = "font-size:12px;color:#7f1d1d"; cu.appendChild(why); c.appendChild(cu);
        }
        if (w.watchFor) c.appendChild(labelled(w.pre ? "dwwf" : "", "Watch:", w.watchFor));
        if (w.action && !w.pre) c.appendChild(labelled("", "Action:", w.action));
        if (w.ss && w.ss.tests.length) c.appendChild(labelled("dwss", "Suggested test:", w.ss.tests.join(", ")));
        if (w.ss && w.ss.cmp.length) {
          var cd = el("details", "dwcmp"), cm = el("summary", "", "SS vs. NMS Bedside Differentiator"), tb = el("table", ""); cd.appendChild(cm);
          var hr = el("tr", ""); hr.appendChild(el("th", "")); hr.appendChild(el("th", w.ss.isSs ? "hit" : "", "Serotonin syndrome (SS)")); hr.appendChild(el("th", w.ss.isSs ? "" : "hit", "Neuroleptic malignant syndrome (NMS)")); tb.appendChild(hr);
          w.ss.cmp.forEach(function (q) { var tr = el("tr", ""); tr.appendChild(el("th", "", q.k)); tr.appendChild(el("td", w.ss.isSs ? "hit" : "", q.ss)); tr.appendChild(el("td", w.ss.isSs ? "" : "hit", q.nms)); tb.appendChild(tr); });
          cd.appendChild(tb); c.appendChild(cd);
        }
        var line = ""; (s.warnings || []).forEach(function (x) { if (x.key === w.key) line = x.line; });
        if (line) { var r = el("div", "row"); r.appendChild(btn("Add to Daily Note", "Add this as a plain bullet to today's note", function () { post({ type: "insert-note", pid: s.pid, line: line }); })); r.appendChild(btn("Add to Problems", "Add this as a plain plan line on the matching problem", function () { post({ type: "insert-problem", pid: s.pid, title: w.title, line: line }); })); c.appendChild(r); }
        det.appendChild(c);
      });
      wrap.appendChild(det); return wrap;
    }
    function draw() {
      list.textContent = "";
      
      if (!snap) { who.textContent = "Warnings & Templates"; $("mode").textContent = "Loading warnings…"; st.textContent = tries > 3 ? "Still waiting for the Rounding notebook. Keep the notebook window open, then press Warnings window again if this stays empty." : "Loading warnings… (asking the Rounding notebook)"; return; }
      var s = snap; who.textContent = s.name ? (s.room || "—") + " · " + s.name : "No patient open"; doc.title = (s.name ? s.name + " — " : "") + "Warnings & Templates";
      $("mode").textContent = "Assistant: " + (s.level === 1 ? "Off" : s.level === 2 ? "Safety Only" : "Full");
      if (!s.on) { st.textContent = "Warnings & Templates is off."; return; }
      if (s.empty || !s.pid) { st.textContent = s.level === 1 ? "Assistant is Off: no warnings, suggestions or templates." : s.pid ? "Nothing to flag for this patient." : "Open a patient in the notebook."; return; }
      st.textContent = s.templates.length ? "Warnings and suggested templates." : s.level === 2 ? "Safety Only: warnings, no template suggestions." : "Full: warnings and suggested templates.";
      var hasW = Array.isArray(s.watch), wk = hasW ? s.watch : [], warns = hasW ? s.warnings.filter(function (w) { return String(w.key).indexOf("dw:") !== 0; }) : s.warnings;   // the Watch-Out stack replaces the plain Decline Watch cards
      var cssEl = $("dwCss"); if (cssEl && s.css && cssEl.textContent !== s.css) cssEl.textContent = s.css;
      var items = wk.map(function (w) { return { key: w.key, sec: "dw:banner", red: w.sev === "high" }; }).concat(warns.map(function (w) { return { key: w.key, sec: "sec:warn", red: w.sev === "high" }; })).concat(s.templates.map(function (t) { return { key: "tpl:" + t.id, sec: "sec:tpl", red: !!t.urgent }; }));
      CS.sync(cs, s.pid, items);
      var keys = items.map(function (i) { return i.key; }).concat(wk.length ? ["dw:banner"] : [], warns.length ? ["sec:warn"] : [], s.templates.length ? ["sec:tpl"] : []);
      var bulk = el("div", "bulk"); bulk.appendChild(btn("Expand all", "Open every section and card", function () { CS.setAll(cs, keys, true); render(); })); bulk.appendChild(btn("Collapse all", "Close every section and card", function () { CS.setAll(cs, keys, false); render(); }));
      list.appendChild(bulk);
      var section = function (key, title, n, fill) {
        var open = CS.isOpen(cs, key), box = el("section", "sec"), h = el("button", "hd sh"); h.type = "button"; h.setAttribute("aria-expanded", String(open)); h.title = "Click to " + (open ? "collapse" : "expand");
        h.appendChild(el("span", "chev", CS.chev(open))); h.appendChild(el("span", "ht", title)); h.appendChild(el("span", "cnt", "(" + n + ")"));
        h.addEventListener("click", function () { CS.toggle(cs, key); render(); }); box.appendChild(h);
        if (open) fill(box); list.appendChild(box);
      };
      var keep = main.scrollTop;
      if (hasW) list.appendChild(watchStack(s, wk));
      if (warns.length) section("sec:warn", "Warnings & suggestions", warns.length, function (box) {
        warns.forEach(function (w) {
          var open = CS.isOpen(cs, w.key), c = el("div", "card " + w.sev), h = el("button", "hd ch"); h.type = "button"; h.setAttribute("aria-expanded", String(open)); h.title = "Click to " + (open ? "collapse" : "expand");
          h.appendChild(el("span", "chev", CS.chev(open))); h.appendChild(el("span", "t", w.title)); h.appendChild(el("span", "k", w.kind + (w.sev === "high" ? " · high" : "")));
          h.addEventListener("click", function () { CS.toggle(cs, w.key); render(); }); c.appendChild(h);
          if (open) {
            if (w.detail) c.appendChild(el("div", "d", w.detail)); if (w.action) c.appendChild(el("div", "a", "Action: " + w.action));
            var r = el("div", "row");
            r.appendChild(btn("Add to Daily Note", "Add this as a plain bullet to today's note", function () { post({ type: "insert-note", pid: s.pid, line: w.line }); }));
            r.appendChild(btn("Add to Problems", "Add this as a plain plan line on the matching problem", function () { post({ type: "insert-problem", pid: s.pid, title: w.title, line: w.line }); }));
            c.appendChild(r);
          }
          box.appendChild(c);
        });
      });
      if (s.templates.length) section("sec:tpl", "Diagnosis templates", s.templates.length, function (box) {
        s.templates.forEach(function (t) {
          var key = "tpl:" + t.id, open = CS.isOpen(cs, key), c = el("div", "card tpl"), h = el("button", "hd ch"); h.type = "button"; h.setAttribute("aria-expanded", String(open)); h.title = "Click to " + (open ? "collapse" : "expand");
          h.appendChild(el("span", "chev", CS.chev(open))); h.appendChild(el("span", "t", (t.urgent ? "+ " : "") + t.label + " template")); if (t.src) h.appendChild(el("span", "k", "matched in the " + t.src));
          h.addEventListener("click", function () { CS.toggle(cs, key); render(); }); c.appendChild(h);
          if (open) { var r = el("div", "row"); r.appendChild(btn("Insert into Daily Note", "Insert the filled template as plain text", function () { post({ type: "insert-tpl", pid: s.pid, id: t.id }); })); c.appendChild(r); }
          box.appendChild(c);
        });
      });
      main.scrollTop = keep;
    }
    function accept(m) {
      if (!m || m.from !== "main") return;
      if (m.type === "snap") { snap = m; live = true; render(); if (m.on === false) { try { win.close(); } catch (e) {} } }
      else if (m.type === "ping") hello();
      else if (m.type === "result") { st.textContent = m.text || ""; }
    }
    /* handshake: ask on every path (channel, opener.postMessage), read the saved snapshot, and retry until a snapshot arrives */
    function hello() {
      post({ type: "hello" });
      try { if (win.opener && win.opener !== win) win.opener.postMessage({ tkAssist: "hello" }, "*"); } catch (e) {}
    }
    if (ch) ch.onmessage = function (ev) { try { accept(ev.data); } catch (e) { fail(e); } };
    win.addEventListener("message", function (ev) { try { accept(ev.data); } catch (e) { fail(e); } });
    win.addEventListener("storage", function (ev) { if (ev.key === SNAP_KEY && ev.newValue) { try { accept(JSON.parse(ev.newValue)); } catch (e) {} } });
    win.addEventListener("error", function (ev) { fail(ev.error || ev.message); });
    win.addEventListener("unhandledrejection", function (ev) { fail(ev.reason); });
    $("close").addEventListener("click", function () { post({ type: "bye" }); win.close(); });
    win.addEventListener("pagehide", function () { post({ type: "bye" }); });
    snap = readSnap(win.localStorage);       // snapshot saved before this window existed (shown at once; replaced by the live one)
    render(); hello();
    var timer = win.setInterval ? win.setInterval(function () { if (live || ++tries > 12) { win.clearInterval(timer); if (!live) render(); return; } hello(); if (!snap) render(); }, 1000) : null;
    return { render: render, hello: hello, accept: accept, get snap() { return snap; } };
  }

  var api = { CHANNEL: CHANNEL, KEY: KEY, WIN: WIN, plain: plain, isOn: isOn, setOn: setOn, modeOf: modeOf, build: build, addToProblems: addToProblems, templateText: templateText, launch: launch, close: close, mountPage: mountPage, pageHtml: pageHtml, publish: publish, readSnap: readSnap, SNAP_KEY: SNAP_KEY };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.AssistPop = api;
})(typeof window !== "undefined" ? window : globalThis);
