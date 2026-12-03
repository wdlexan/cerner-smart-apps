/* Keyboard relay: injected by HTDeepLink.attach into every tool iframe (same origin). Ctrl+K / Cmd+K and Alt+1..9 pressed inside a tool are sent to the
   toolkit shell (postMessage HT_KEY), which opens the command palette or switches view. Classic script, no dependencies; harmless when not in a frame. */
(function (root) {
  "use strict";
  if (root.__htKeysRelay || root === root.parent) return; root.__htKeysRelay = true;
  root.addEventListener("keydown", function (e) {
    var k = String(e.key || "").toLowerCase(), msg = null;
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && k === "k") msg = { type: "HT_KEY", cmd: "palette" };
    else if (e.altKey && !e.ctrlKey && !e.metaKey && /^Digit[1-9]$/.test(e.code || "")) msg = { type: "HT_KEY", cmd: "view", n: +e.code.slice(5) };
    if (!msg) return;
    e.preventDefault(); e.stopPropagation();
    try { root.parent.postMessage(msg, location.origin); } catch (x) {}
  }, true);
})(typeof window !== "undefined" ? window : globalThis);
