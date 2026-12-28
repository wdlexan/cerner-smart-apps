/* Opens the Dx Plan in its own window: right half of the screen, full height (classic script, window.DxPop + module.exports).
   One NAMED window (dxPlanPopout): a second click re-points and focuses it instead of opening another. No "noopener": the pop-out writes ticks through window.opener's notebook.
   open({ base: path to the toolkit folder from the calling page, q: guideline to search, term: free text to search (kept in the #fragment), pid: notebook patient id }) -> the window, or null when blocked (a notice is shown). */
(function (root) {
  "use strict";
  var VER = String(((root.document || {}).currentScript || {}).src || "").split("?")[1] || "";   // fresh pop-out page after an update
  var NAME = "dxPlanPopout", MSG = "Pop-up blocked \u2014 allow pop-ups for this site or open Dx Plan in a new tab.";
  function url(o) {
    return (o.base || "") + "tools/dxplan/dx-plan-popout.html?complete=1" + (VER ? "&" + VER : "") + (o.q ? "&q=" + encodeURIComponent(o.q) : "") + (o.pid ? "&pid=" + encodeURIComponent(o.pid) : "") + (o.term ? "#q=" + encodeURIComponent(o.term) : "");   // complete=1: chart sign-in is already done
  }
  function features(screen) {
    var w = Math.round(screen.availWidth / 2), h = screen.availHeight, left = (screen.availLeft || 0) + Math.round(screen.availWidth / 2), top = screen.availTop || 0;
    return "width=" + w + ",height=" + h + ",left=" + left + ",top=" + top + ",resizable=yes,scrollbars=yes";
  }
  function hide(doc) { var n = doc.getElementById("dxPopNote"); if (n) n.remove(); }
  function notice(doc, href) {
    hide(doc);
    var n = doc.createElement("div"); n.id = "dxPopNote"; n.className = "no-print"; n.setAttribute("role", "alert");
    n.style.cssText = "position:fixed;left:50%;top:8px;transform:translateX(-50%);z-index:10000;max-width:92vw;background:#fff8e6;border:1px solid #f3d9a4;color:#7a4b00;border-radius:8px;padding:9px 12px;font:13.5px/1.4 system-ui,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.2)";
    n.appendChild(doc.createTextNode(MSG + " "));
    var a = doc.createElement("a"); a.href = href; a.target = NAME; a.rel = "opener"; a.textContent = "Open in a new tab"; a.onclick = function () { setTimeout(function () { hide(doc); }, 0); };
    var x = doc.createElement("button"); x.type = "button"; x.textContent = "\u2715"; x.setAttribute("aria-label", "Dismiss"); x.style.cssText = "border:0;background:none;cursor:pointer;margin-left:10px"; x.onclick = function () { hide(doc); };
    n.appendChild(a); n.appendChild(x); doc.body.appendChild(n);
  }
  function open(o) {
    o = o || {};
    var href = url(o), w = root.open(href, NAME, features(root.screen));
    if (!w) { notice(root.document, href); return null; }
    hide(root.document);
    try { w.focus(); } catch (e) {}
    return w;
  }
  var api = { NAME: NAME, MSG: MSG, url: url, features: features, open: open };
  root.DxPop = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
