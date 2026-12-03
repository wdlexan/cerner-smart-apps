/* Command palette (Ctrl+K / Cmd+K) and Alt+1..9 view shortcuts for the toolkit shell. Classic script; window.HTPalette + module.exports (VIEWS for tests).
   HTPalette.init({ getIndex(), search(index, q, n), jump(entry, typed), openEvidence(q) }):
   - Ctrl+K / Cmd+K opens a centered modal with its own search box over the same index as the header search; ArrowUp/ArrowDown move, Enter jumps, Esc closes.
   - Alt+1..9 jump straight to a core view (VIEWS below) through ctx.jump.
   - Both keys also work while focus is inside a tool: js/keys-relay.js (injected by deeplink.js) posts { type: "HT_KEY" } here.
   No patient data is read or stored. */
(function (root) {
  "use strict";
  var VIEWS = [
    { n: 1, label: "Round", entry: { tool: "round", id: "key:round" } },
    { n: 2, label: "Daily Notes", entry: { tool: "round", action: "rtab", arg: "notes", id: "key:notes" } },
    { n: 3, label: "Problems", entry: { tool: "round", action: "rtab", arg: "problems", id: "key:problems" } },
    { n: 4, label: "Admission", entry: { tool: "round", action: "rtab", arg: "admission", id: "key:admission" } },
    { n: 5, label: "Labs/Tests", entry: { tool: "round", action: "rtab", arg: "labs", id: "key:labs" } },
    { n: 6, label: "Oncology", entry: { tool: "onc", id: "key:onc" } },
    { n: 7, label: "COPD", entry: { tool: "copd", id: "key:copd" } },
    { n: 8, label: "Cryoneurolysis", entry: { tool: "cryo", id: "key:cryo" } },
    { n: 9, label: "Guidelines", entry: { tool: "round", action: "guideline", arg: "", id: "key:guidelines" } }
  ];
  var ctx = null, ov = null, inp = null, list = null, res = [], sel = 0;
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };

  function build() {
    if (ov) return;
    var st = document.createElement("style");
    st.textContent = "#htpal{position:fixed;inset:0;z-index:100;background:rgba(15,25,40,.45);display:flex;justify-content:center;align-items:flex-start;padding-top:12vh}#htpal[hidden]{display:none}" +
      "#htpal .box{width:min(620px,94vw);background:#fff;color:#1f2933;border-radius:12px;box-shadow:0 18px 50px rgba(0,0,0,.35);overflow:hidden}" +
      "#htpal input{width:100%;box-sizing:border-box;border:0;border-bottom:1px solid #dde3ea;padding:14px 16px;font-size:16px;outline:none}" +
      "#htpal .rows{max-height:min(52vh,420px);overflow-y:auto;padding:4px}#htpal .r{display:flex;gap:10px;align-items:center;padding:8px 12px;border-radius:6px;cursor:pointer}" +
      "#htpal .r.on{background:#e3effb}#htpal .m{flex:1;min-width:0;display:flex;flex-direction:column}#htpal .t{font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
      "#htpal .s{font-size:12px;color:#6b7785;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#htpal .p{flex:none;font-size:11px;font-weight:600;color:#0b3d6b;background:#dbe9f8;border-radius:10px;padding:2px 8px}" +
      "#htpal .h{padding:6px 14px;font-size:11px;color:#6b7785;border-top:1px solid #dde3ea}";
    document.head.appendChild(st);
    ov = document.createElement("div"); ov.id = "htpal"; ov.hidden = true; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "Command palette");
    ov.innerHTML = '<div class="box"><input type="text" autocomplete="off" aria-label="Search the toolkit" placeholder="Jump to a tab, guideline, template, calculator…  (Alt+1..9 = core views)"><div class="rows" role="listbox"></div><div class="h">↑ ↓ choose · Enter open · Esc close · Alt+1 Round · 2 Daily Notes · 3 Problems · 4 Admission · 5 Labs/Tests · 6 Oncology · 7 COPD · 8 Cryoneurolysis · 9 Guidelines</div></div>';
    document.body.appendChild(ov);
    inp = ov.querySelector("input"); list = ov.querySelector(".rows");
    ov.addEventListener("mousedown", function (e) {
      var r = e.target.closest(".r"); if (r) { e.preventDefault(); pick(+r.dataset.i); } else if (e.target === ov) close();
    });
    list.addEventListener("mousemove", function (e) { var r = e.target.closest(".r"); if (r && +r.dataset.i !== sel) mark(+r.dataset.i, false); });
    inp.addEventListener("input", draw);
    inp.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (res.length) mark((sel + (e.key === "ArrowDown" ? 1 : res.length - 1)) % res.length, true); }
      else if (e.key === "Enter") { e.preventDefault(); pick(sel); }
      else if (e.key === "Escape") { e.preventDefault(); close(); }
      else if (e.key === "Tab") e.preventDefault();
    });
  }
  function mark(i, scroll) {
    sel = i;
    Array.prototype.forEach.call(list.querySelectorAll(".r"), function (r) { var on = +r.dataset.i === i; r.classList.toggle("on", on); r.setAttribute("aria-selected", on); if (on && scroll) r.scrollIntoView({ block: "nearest" }); });
  }
  function draw() {
    var q = inp.value.trim();
    if (!q) {   // nothing typed yet: show the nine core views
      res = VIEWS.map(function (v) { return { entry: v.entry, title: v.label, snippet: "Alt+" + v.n, pill: "Core view" }; });
    } else {
      var found = ctx && ctx.search ? ctx.search(ctx.getIndex(), q, 12) : [];
      res = found.map(function (r) { return { entry: r.entry, title: r.entry.title, snippet: r.snippet || "", pill: r.entry.pill }; });
      res.push({ oe: true, title: "Search OpenEvidence for “" + (q.length > 60 ? q.slice(0, 60) + "…" : q) + "” ↗", snippet: "Copies your search text and opens OpenEvidence (nothing else is sent)", pill: "OpenEvidence", q: q });
    }
    list.innerHTML = res.map(function (r, i) {
      return '<div class="r" role="option" data-i="' + i + '"><span class="m"><span class="t">' + esc(r.title) + '</span>' + (r.snippet ? '<span class="s">' + esc(r.snippet) + "</span>" : "") + '</span><span class="p">' + esc(r.pill) + "</span></div>";
    }).join("");
    mark(0, false);
  }
  function pick(i) {
    var r = res[i]; if (!r) return;
    var typed = inp.value.trim(); close();
    if (r.oe) { if (ctx && ctx.openEvidence) ctx.openEvidence(r.q); return; }
    if (ctx && ctx.jump) ctx.jump(r.entry, r.entry.id && /^key:/.test(r.entry.id) ? "" : typed);
  }
  function open() {
    if (!ctx) return; build(); ov.hidden = false; inp.value = ""; draw();
    setTimeout(function () { inp.focus(); }, 0);
  }
  function close() { if (ov) ov.hidden = true; try { if (root.focus) root.focus(); } catch (e) {} }
  function isOpen() { return !!ov && !ov.hidden; }
  function view(n) {
    var v = VIEWS.filter(function (x) { return x.n === n; })[0];
    if (v && ctx && ctx.jump) { if (isOpen()) close(); ctx.jump(v.entry, ""); }
    return !!v;
  }
  // true when this key event was a palette / view shortcut (and has been handled)
  function onKey(e) {
    var k = String(e.key || "").toLowerCase();
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && k === "k") { e.preventDefault(); if (isOpen()) close(); else open(); return true; }
    if (e.altKey && !e.ctrlKey && !e.metaKey && /^Digit[1-9]$/.test(e.code || "")) { e.preventDefault(); return view(+e.code.slice(5)); }
    if (e.key === "Escape" && isOpen()) { e.preventDefault(); close(); return true; }
    return false;
  }
  function init(c) {
    ctx = c; if (!root.addEventListener) return;   // (Node tests)
    root.addEventListener("keydown", onKey, true);
    root.addEventListener("message", function (e) {
      if (e.origin !== location.origin) return;
      var d = e.data; if (!d || d.type !== "HT_KEY") return;
      if (d.cmd === "palette") { if (isOpen()) close(); else open(); } else if (d.cmd === "view") view(+d.n);
    });
  }
  var api = { init: init, open: open, close: close, view: view, isOpen: isOpen, onKey: onKey, VIEWS: VIEWS };
  root.HTPalette = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
