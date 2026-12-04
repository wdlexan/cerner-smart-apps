/* HTDeepLink: jump from the toolkit search box (or any link) straight to a tab, card, form or template inside a tool.
   Classic script, no dependencies. One file, two roles:
   - In the toolkit shell (index.html): HTDeepLink.jump(entry, typedText) opens the tool's tab (shell.js show()), passes
     ?tab=..&q=..&action=..&arg=..&anchor=..&dk=..&ht=<id> on the iframe address AND sends
     postMessage({ type: "HT_JUMP_TO", ... }) once the frame is ready. shell.js calls HTDeepLink.attach(frame) on every frame load,
     which injects this same file into the tool page (so no tool needs editing) and flushes the pending jump.
   - Inside a tool iframe (flag window.__HT_RECEIVER, set by attach): reads the address and listens for HT_JUMP_TO, then
       1. runs a page action if the page defines one in window.HT_JUMP_HANDLERS[action](jump) (Rounding notebook: template, rtab, rview,
          rform, guideline, tm, fn, handover) or a built-in one (form),
       2. otherwise activates the tab (SubTabs panel, or a nav button[data-t]), opens the <details data-k> / matching accordion and
          collapsed calculator card, finds the heading (anchor text, else the typed text),
       3. scrolls it to the middle of the screen (smooth) and highlights it for 2 seconds.
     The tool page may still be filling in from the chart, so it retries for about 20 seconds.
   A page handler may return true (done), a DOM element (scroll to and highlight it) or false (not ready yet, try again). */
(function (root) {
  "use strict";
  var HL = "ht-jump-hl", MS = 2000, GIVE_UP = 20000, TICK = 250;
  var norm = function (x) { return String(x == null ? "" : x).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); };
  var KEYS = ["tab", "q", "action", "arg", "anchor", "dk"];

  /* ---------- shell side ---------- */
  function query(j) {
    var p = new URLSearchParams();
    KEYS.forEach(function (k) { if (j[k]) p.set(k, j[k]); });
    if (j.id) p.set("ht", j.id);
    if (j.params) Object.keys(j.params).forEach(function (k) { if (KEYS.indexOf(k) < 0 && k !== "ht" && k !== "complete" && k !== "v") p.set(k, j.params[k]); });   // e.g. problem=spas for Cryoneurolysis
    var s = p.toString(); return s ? "&" + s : "";
  }
  function post(f, j) {
    try { f.contentWindow.postMessage(Object.assign({ type: "HT_JUMP_TO" }, j), location.origin); } catch (e) {}
  }
  // Called by shell.js for a tab that is already loaded (a new frame gets the address query and is flushed in attach)
  function deliver(f, j) {
    f.__htPending = j;
    if (f.__htReady) { f.__htPending = null; post(f, j); }
  }
  // Called by shell.js on every frame load: put the receiver into the tool page, then flush the pending jump
  function attach(f) {
    f.__htReady = false;
    var d, w; try { d = f.contentDocument; w = f.contentWindow; } catch (e) { return; }   // not same-origin: leave it
    if (!d || !d.head || !w) return;
    var ready = function () { f.__htReady = true; var j = f.__htPending; f.__htPending = null; if (j) post(f, j); };
    var addBtn = function () {   // "+ Daily Note" buttons (js/daily-note-btn.js) go into the same page
      if (w.HTDailyNoteBtn) return; var b = d.createElement("script"); b.src = SRC.replace(/deeplink\.js/, "daily-note-btn.js"); d.head.appendChild(b);
    };
    var addKeys = function () {   // Ctrl+K / Alt+1..9 relay (js/keys-relay.js)
      if (w.__htKeysRelay) return; var k = d.createElement("script"); k.src = SRC.replace(/deeplink\.js/, "keys-relay.js"); d.head.appendChild(k);
    };
    var addRet = function () {   // "← Rounding Notebook" pill + Alt+B / Esc (js/return-pill.js)
      if (w.__htReturn) return; var r = d.createElement("script"); r.src = SRC.replace(/deeplink\.js/, "return-pill.js"); d.head.appendChild(r);
    };
    if (w.HTDeepLink && w.HTDeepLink.receive) { ready(); addBtn(); addKeys(); addRet(); return; }
    w.__HT_RECEIVER = true;
    var s = d.createElement("script");
    s.src = SRC; s.onload = function () { ready(); addBtn(); addKeys(); addRet(); }; s.onerror = function () { /* tool still works, just without the jump */ };
    d.head.appendChild(s);
  }
  var SRC = (function () { try { var c = document.currentScript; return c && c.src ? c.src : new URL("js/deeplink.js", location.href).href; } catch (e) { return "js/deeplink.js"; } })();

  function jump(entry, typed) {
    if (!entry || !entry.tool) return false;
    var j = { id: "ht" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), tool: entry.tool,
      tab: entry.tab || "", q: typed || "", action: entry.action || "", arg: entry.arg || "", anchor: entry.anchor || "", dk: entry.dk || "" };
    if (entry.params) j.params = entry.params;
    if (typeof root.show === "function") root.show(entry.tool, j);
    return j;
  }

  /* ---------- tool (iframe) side ---------- */
  var styled = false, lastId = "";
  function css() {
    if (styled || !document.head) return; styled = true;
    var s = document.createElement("style");
    s.textContent = "@keyframes htjump{0%,70%{box-shadow:0 0 0 4px rgba(245,166,35,.85);background-color:rgba(255,214,102,.45)}100%{box-shadow:0 0 0 4px rgba(245,166,35,0);background-color:transparent}}" +
      "." + HL + "{animation:htjump " + MS + "ms ease-out 1;outline:2px solid #f5a623;outline-offset:2px;border-radius:6px;scroll-margin:80px}";
    document.head.appendChild(s);
  }
  function esc(s) { return (root.CSS && CSS.escape) ? CSS.escape(s) : String(s).replace(/["\\]/g, "\\$&"); }

  // Heading whose words all appear in `text`; the shortest (most specific) match wins
  function findText(text) {
    var words = norm(text).split(" ").filter(Boolean); if (!words.length) return null;
    var best = null, bl = 1e9, nodes = document.querySelectorAll("summary, h1, h2, h3, h4, legend, .card > b, .card > strong, [role=tab]");
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i], t = " " + norm(n.textContent) + " ";
      if (words.every(function (w) { return t.indexOf(w) >= 0; }) && t.length < bl) { best = n; bl = t.length; }
    }
    return best;
  }
  function findTarget(j) {
    var el = null;
    if (j.dk) { var d = document.querySelector('details[data-k="' + esc(j.dk) + '"]'); if (d) el = d.querySelector(":scope > summary") || d; }
    if (!el && j.anchor) el = findText(j.anchor);
    if (!el && !j.anchor && !j.dk && j.q) el = findText(j.q);
    return el;
  }

  function activateTab(tab) {
    if (!tab) return true;
    var panel = document.querySelector('section.st-panel[data-tab="' + esc(tab) + '"]');
    if (panel) { var h = panel.closest("[data-st-mounted]"); if (h && h.__stShow) { h.__stShow(tab); return true; } }
    var b = document.querySelector('nav button[data-t="' + esc(tab) + '"], [role=tablist] [data-tab="' + esc(tab) + '"], button[data-tab="' + esc(tab) + '"]');
    if (!b) { var want = norm(tab); Array.prototype.some.call(document.querySelectorAll("nav button"), function (x) { if (norm(x.textContent) === want) { b = x; return true; } return false; }); }   // visible button text, e.g. "Emergencies"
    if (b) { if (!b.classList.contains("on")) b.click(); return true; }
    return !!document.getElementById("tab-" + tab) && (document.getElementById("tab-" + tab).classList.contains("on") || false);
  }

  // Make everything around el visible: tab panels, <details>, collapsed calculator cards
  function open(el) {
    var node = el;
    if (el.tagName === "DETAILS") el.open = true;
    while (node && node !== document.body) {
      if (node.tagName === "DETAILS") node.open = true;
      if (node.matches && node.matches("section.st-panel") && !node.classList.contains("on")) { var h = node.closest("[data-st-mounted]"); if (h && h.__stShow) h.__stShow(node.dataset.tab); }
      if (node.matches && node.matches("section.tab") && !node.classList.contains("on")) { var b = document.querySelector('nav button[data-t="' + esc(node.id.replace(/^tab-/, "")) + '"]'); if (b) b.click(); }
      node = node.parentElement;
    }
    if (el.parentElement && el.parentElement.classList.contains("collapsed")) el.click();   // collapsed card: its heading toggles it
  }
  function reveal(el) {
    if (!el) return false;
    css(); open(el);
    var box = el.tagName === "SUMMARY" && el.parentElement ? el.parentElement : el;   // highlight the whole accordion card
    var go = function (hl) {
      try { (el.tagName === "SUMMARY" ? el : box).scrollIntoView({ behavior: "smooth", block: "center" }); } catch (e) {}
      if (hl) { box.classList.remove(HL); void box.offsetWidth; box.classList.add(HL); setTimeout(function () { box.classList.remove(HL); }, MS); }
    };
    setTimeout(function () { go(true); }, 60);          // after the tab / accordion has switched
    setTimeout(function () { go(false); }, 1200);       // the page may reflow once the chart fills in
    return true;
  }

  var BUILTIN = {
    form: function (j) { if (typeof root.openForm !== "function") return false; root.openForm(j.arg); return true; }
  };

  function attempt(j, st) {
    var H = (root.HT_JUMP_HANDLERS || {})[j.action] || BUILTIN[j.action];
    if (j.action && H) {
      var r = H(j, { reveal: reveal, findText: findText, open: open });
      if (r && r.nodeType === 1) return reveal(r);
      return !!r;
    }
    if (!st.tabDone) st.tabDone = activateTab(j.tab);
    var wants = j.anchor || j.dk || j.q;
    var el = wants ? findTarget(j) : null;
    if (el) return reveal(el);
    return !wants && st.tabDone;   // tab-only jump: done once the tab is showing
  }

  function receive(j) {
    if (!j || (j.id && j.id === lastId)) return;
    lastId = j.id || ""; var t0 = Date.now(), st = {};
    var step = function () {
      var done = false; try { done = attempt(j, st); } catch (e) { if (root.console) console.warn("HTDeepLink", e); }
      if (!done && Date.now() - t0 < GIVE_UP) setTimeout(step, TICK);
    };
    step();
  }
  function fromAddress() {
    var p = new URLSearchParams(location.search), j = { id: p.get("ht") || "" };
    if (!j.id) return null;
    KEYS.forEach(function (k) { j[k] = p.get(k) || ""; });
    return j;
  }
  function installReceiver() {
    root.addEventListener("message", function (e) {
      if (e.origin !== location.origin) return;
      var d = e.data; if (d && d.type === "HT_JUMP_TO") receive(d);
    });
    var j = fromAddress(); if (j) receive(j);
  }

  var api = { jump: jump, attach: attach, deliver: deliver, query: query, receive: receive, reveal: reveal, findText: findText, activateTab: activateTab, norm: norm };
  root.HTDeepLink = api;
  if (root.__HT_RECEIVER) installReceiver();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
