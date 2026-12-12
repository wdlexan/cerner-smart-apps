/* Collapsible warning / alert / pearl / template sections (classic script, no DOM, window.CS + module.exports).
   Rule: red / critical / high items and any section holding one start OPEN; everything else starts COLLAPSED. The state is per patient:
   switching patient resets it; on the same patient a manual toggle is kept, and a NEW red item (not seen before) opens its card and its section.
   state = { pid, open:{key:bool}, seen:{key:1} }. items = [{key, sec, red}]. */
(function (root) {
  "use strict";
  function create() { return { pid: null, open: {}, seen: {} }; }
  function isRed(sev) { var v = sev && typeof sev === "object" ? (sev.level || sev.label) : sev; return /^(critical|danger|high|red)$/i.test(String(v || "").trim()); }
  function sync(st, pid, items) {
    pid = pid == null ? "" : String(pid);
    if (st.pid !== pid) { st.pid = pid; st.open = {}; st.seen = {}; }
    var secRed = {}, secs = [];
    (items || []).forEach(function (i) { if (!i.sec) return; if (!(i.sec in secRed)) { secRed[i.sec] = false; secs.push(i.sec); } if (i.red) secRed[i.sec] = true; });
    secs.forEach(function (s) { if (!st.seen[s]) { st.seen[s] = 1; st.open[s] = secRed[s]; } });
    (items || []).forEach(function (i) {
      if (st.seen[i.key]) return;
      st.seen[i.key] = 1; st.open[i.key] = !!i.red;
      if (i.red && i.sec) st.open[i.sec] = true;          // a new red item that arrives later opens its section too
    });
    return st;
  }
  function isOpen(st, key) { return st.open[key] === true; }
  function toggle(st, key) { st.open[key] = !st.open[key]; return st.open[key]; }
  function setAll(st, keys, open) { (keys || []).forEach(function (k) { st.open[k] = !!open; st.seen[k] = 1; }); return st; }
  function chev(open) { return open ? "▼" : "▶"; }
  var api = { create: create, isRed: isRed, sync: sync, isOpen: isOpen, toggle: toggle, setAll: setAll, chev: chev };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.CS = api;
})(typeof window !== "undefined" ? window : globalThis);
