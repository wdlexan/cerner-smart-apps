/* "← Rounding Notebook" return pill + Alt+B / Esc shortcut for every clinical sub-tool page. Classic script, window.HTReturn + module.exports (pure helpers).
   Loaded two ways (the guard makes the second a no-op): injected into every shell tab by js/deeplink.js, and a <script> tag at the end of each tools/<dir>/index.html (tool opened on its own).
   Where "return" goes: inside the toolkit shell -> the shell switches to the Rounding tab (HT_GO_NOTEBOOK; the notebook frame stays loaded and restores its patient + scroll);
   opened from another window (window.opener) -> focus it and close this one; referrer is the notebook -> history.back(); otherwise -> ../round/index.html.
   The notebook itself (tools/round/) never shows the pill. Notebook patient + scroll are restored by tools/round/index.html from sessionStorage 'tk_round_ctx_v1'. */
(function (root) {
  "use strict";
  var NB_PATH = "../round/index.html";
  function pageIsNotebook(path) { return /\/tools\/round\//.test(String(path || "")); }
  /* how to return: 'shell' | 'opener' | 'back' | 'direct' (opts: inFrame, opener {closed}, referrer, origin) */
  function mode(o) {
    o = o || {};
    if (o.inFrame) return "shell";
    if (o.opener && !o.opener.closed) return "opener";
    if (o.referrer && pageIsNotebook(String(o.referrer).replace(o.origin || "", "")) && (o.historyLength || 2) > 1) return "back";
    return "direct";
  }
  var LABEL = { shell: "← Rounding Notebook", opener: "✕ Return to Notebook", back: "← Rounding Notebook", direct: "← Rounding Notebook" };
  /* Esc / Alt+B is ignored while typing in a field, in a select, or while a modal / dialog is open */
  function inField(el) {
    if (!el || !el.tagName) return false; var t = el.tagName.toUpperCase();
    return t === "INPUT" || t === "TEXTAREA" || t === "SELECT" || !!el.isContentEditable;
  }
  function shortcut(e) { var k = String(e.key || ""); return (e.altKey && !e.ctrlKey && !e.metaKey && k.toLowerCase() === "b") || (k === "Escape" && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey); }
  var api = { mode: mode, LABEL: LABEL, inField: inField, shortcut: shortcut, pageIsNotebook: pageIsNotebook, NB_PATH: NB_PATH };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof document === "undefined" || root.__htReturn) return;
  var inFrame = false; try { inFrame = root !== root.parent; } catch (e) { inFrame = true; }
  if (/[?&]source=dxplan(?:&|$)/.test(location.search)) return;   // opened from Dx Plan: no pill or Esc shortcut that closes the window
  if (pageIsNotebook(location.pathname) || /\/hospitalist-toolkit\/(?:index|launch[^\/]*|setup)\.html$/.test(location.pathname)) return;   // the notebook itself and the shell pages
  root.__htReturn = true;
  var cur = function () { return mode({ inFrame: inFrame, opener: root.opener, referrer: document.referrer, origin: location.origin, historyLength: history.length }); };
  function go() {
    var m = cur();
    if (m === "shell") { try { root.parent.postMessage({ type: "HT_GO_NOTEBOOK" }, location.origin); return; } catch (e) {} }
    if (m === "opener") { try { root.opener.focus(); } catch (e) {} root.close(); setTimeout(function () { if (!root.closed) location.href = new URL(NB_PATH, location.href).href; }, 250); return; }
    if (m === "back") { history.back(); return; }
    location.href = new URL(NB_PATH, location.href).href;
  }
  function modalOpen() {
    var q = document.querySelectorAll('dialog[open], [role="dialog"], [aria-modal="true"], .modal.open, .modal.show, .modal.on, .overlay.on, .overlay.open');
    for (var i = 0; i < q.length; i++) { var s = q[i], cs = root.getComputedStyle(s); if (s.id === "htRetPill") continue; if (!s.hidden && cs.display !== "none" && cs.visibility !== "hidden" && (s.offsetWidth || s.offsetHeight)) return true; }
    return false;
  }
  function mount() {
    if (document.getElementById("htRetPill") || !document.body) return;
    var st = document.createElement("style");
    st.textContent = "#htRetPill{position:fixed;top:6px;left:6px;z-index:2147483000;background:#0b3d91;color:#fff;border:2px solid #fff;border-radius:16px;padding:3px 11px;font:600 12.5px/1.3 system-ui,Segoe UI,Arial,sans-serif;cursor:pointer;box-shadow:0 1px 6px rgba(0,0,0,.35)}#htRetPill:hover,#htRetPill:focus-visible{background:#072a66;outline:2px solid #ffbf47}@media print{#htRetPill{display:none!important}}";
    document.head.appendChild(st);
    var b = document.createElement("button"); b.id = "htRetPill"; b.type = "button"; b.className = "no-print";
    b.textContent = LABEL[cur()]; b.title = "Back to the Rounding Notebook (Alt+B or Esc)"; b.addEventListener("click", go); document.body.appendChild(b);
  }
  root.addEventListener("keydown", function (e) {
    if (!shortcut(e) || e.defaultPrevented || inField(e.target) || inField(document.activeElement) || modalOpen()) return;
    e.preventDefault(); go();
  });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
  root.HTReturn = { go: go, mode: cur };
})(typeof window !== "undefined" ? window : globalThis);
