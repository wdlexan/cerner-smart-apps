/* Point-form Clinical Guidelines & Flowchart Drawer.
   Needs shared/guidelines-data.js (window.GUIDELINES) loaded first. Classic script, no MutationObserver.
   window.openGuideline(name)   open the drawer on a condition (id, title, keyword, or any text; unknown text pre-fills the search)
   window.guidelineMatch(text)  returns the matching guide {id,title,...} or null (whole-word keyword match), used to decide where to show "Guide" buttons
   window.closeGuideline()      close the drawer
   Mermaid.js is fetched from jsDelivr only the first time a flowchart is shown. */
(function (root) {
  "use strict";
  var MERMAID_URL = "https://cdn.jsdelivr.net/npm/mermaid@10.9.3/dist/mermaid.min.js";
  var SECTIONS = ["Workup", "Initial Management", "Meds/Dosing", "Discharge/HaH Criteria"];
  var el = null, cur = null, mermaidP = null, zoom = 1, renderN = 0;

  function items() { return (root.GUIDELINES && root.GUIDELINES.items) || []; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function rx(k) { return new RegExp("(^|[^a-z0-9])" + String(k).toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "([^a-z0-9]|$)"); }

  function match(text) {
    var t = String(text || "").toLowerCase().trim();
    if (!t) return null;
    var list = items(), i, j;
    for (i = 0; i < list.length; i++) if (list[i].id === t || list[i].title.toLowerCase() === t) return list[i];
    for (i = 0; i < list.length; i++) for (j = 0; j < list[i].keywords.length; j++) if (rx(list[i].keywords[j]).test(t)) return list[i];
    return null;
  }
  function find(name) {
    var g = match(name);
    if (g) return g;
    var t = String(name || "").toLowerCase().trim();
    if (t.length < 3) return null;
    var list = items();
    for (var i = 0; i < list.length; i++) if (list[i].title.toLowerCase().indexOf(t) >= 0) return list[i];
    return null;
  }
  function haystack(g) {
    var s = g.title + " " + g.source + " " + g.keywords.join(" ");
    Object.keys(g.bullets).forEach(function (k) { s += " " + g.bullets[k].join(" "); });
    return s.toLowerCase();
  }

  function css() {
    if (document.getElementById("gdStyle")) return;
    var st = document.createElement("style");
    st.id = "gdStyle";
    st.textContent =
      "#gdDrawer{position:fixed;top:0;right:0;height:100%;width:min(520px,100vw);background:#fff;color:#1d2733;z-index:100000;box-shadow:-4px 0 18px rgba(0,0,0,.25);transform:translateX(105%);transition:transform .2s;display:flex;flex-direction:column;font:14px/1.4 system-ui,Segoe UI,Arial,sans-serif}" +
      "#gdDrawer.open{transform:none}" +
      "#gdDrawer .gdh{display:flex;gap:6px;align-items:center;padding:8px 10px;background:#1f4e79;color:#fff}" +
      "#gdDrawer .gdh b{flex:1}" +
      "#gdDrawer button,#gdDrawer select,#gdDrawer input{font:inherit}" +
      "#gdDrawer .gdx{background:none;border:0;color:#fff;font-size:18px;cursor:pointer}" +
      "#gdDrawer .gdbar{display:flex;gap:6px;padding:8px 10px;border-bottom:1px solid #d5dde5}" +
      "#gdDrawer .gdbar select{flex:1;min-width:0}" +
      "#gdDrawer .gdbar input{width:38%;min-width:0}" +
      "#gdDrawer .gdbody{flex:1;overflow:auto;padding:8px 12px 20px}" +
      "#gdDrawer .gdmeta{color:#5b6b7b;font-size:12px;margin-bottom:6px}" +
      "#gdDrawer h4{margin:12px 0 3px;color:#1f4e79;font-size:13px;text-transform:uppercase;letter-spacing:.03em}" +
      "#gdDrawer ul{margin:0;padding-left:18px}#gdDrawer li{margin:2px 0}" +
      "#gdDrawer .gdlinks{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}" +
      "#gdDrawer .gdlinks a,#gdDrawer .gdbtn{border:1px solid #1f4e79;color:#1f4e79;background:#fff;border-radius:5px;padding:3px 9px;text-decoration:none;cursor:pointer;font-size:13px}" +
      "#gdDrawer .gdbtn.pri{background:#1f4e79;color:#fff}" +
      "#gdDrawer .gdchart{border:1px solid #d5dde5;border-radius:6px;padding:6px;overflow:auto;max-height:60vh;background:#fafcfe}" +
      "#gdDrawer .gdchart svg{transform-origin:0 0;max-width:none}" +
      "#gdDrawer .gdz{display:flex;gap:4px;align-items:center;margin:4px 0}" +
      "#gdDrawer .gdwarn{font-size:11px;color:#8a5a00;margin-top:10px}" +
      "#gdDrawer pre{white-space:pre-wrap;font-size:12px;margin:0}" +
      "@media print{#gdDrawer{display:none}}";
    document.head.appendChild(st);
  }

  function build() {
    if (el) return;
    css();
    el = document.createElement("aside");
    el.id = "gdDrawer";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", "Clinical guidelines");
    el.className = "no-print";
    el.innerHTML =
      '<div class="gdh"><b>📋 Clinical guidelines</b><button class="gdx" type="button" title="Close (Esc)" aria-label="Close">✕</button></div>' +
      '<div class="gdbar"><select id="gdSel" aria-label="Condition"></select><input id="gdQ" type="search" placeholder="Search…" aria-label="Filter guidelines"></div>' +
      '<div class="gdbody" id="gdBody"></div>';
    document.body.appendChild(el);
    el.querySelector(".gdx").onclick = close;
    el.querySelector("#gdSel").onchange = function () { show(this.value); };
    el.querySelector("#gdQ").oninput = function () { fill(this.value, cur && cur.id); };
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && el.classList.contains("open")) close(); });
  }

  function fill(q, keepId) {
    var sel = el.querySelector("#gdSel"), t = String(q || "").toLowerCase().trim(), list = items().filter(function (g) { return !t || haystack(g).indexOf(t) >= 0; });
    sel.innerHTML = list.length ? list.map(function (g) { return '<option value="' + esc(g.id) + '">' + esc(g.title) + "</option>"; }).join("") : '<option value="">No match</option>';
    if (!list.length) { cur = null; el.querySelector("#gdBody").innerHTML = '<p class="gdmeta">No guideline matches "' + esc(q) + '".</p>'; return; }
    var pick = list.filter(function (g) { return g.id === keepId; })[0] || list[0];
    sel.value = pick.id;
    if (!cur || cur.id !== pick.id || el.querySelector("#gdBody").children.length === 0) show(pick.id);
  }

  function loadMermaid() {
    if (root.mermaid) return Promise.resolve(root.mermaid);
    if (mermaidP) return mermaidP;
    mermaidP = new Promise(function (res, rej) {
      var s = document.createElement("script");
      s.src = MERMAID_URL;
      s.async = true;
      s.onload = function () {
        try { root.mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: "default", flowchart: { useMaxWidth: false, htmlLabels: true } }); res(root.mermaid); }
        catch (e) { rej(e); }
      };
      s.onerror = function () { mermaidP = null; rej(new Error("Could not load Mermaid from jsDelivr (offline?)")); };
      document.head.appendChild(s);
    });
    return mermaidP;
  }

  function summary(g) {
    var s = g.title + " (" + g.source + ", updated " + g.updated + ")\n";
    SECTIONS.forEach(function (k) {
      if (g.bullets[k]) s += "\n" + k + ":\n" + g.bullets[k].map(function (b) { return "- " + b; }).join("\n") + "\n";
    });
    return s.replace(/\s+$/, "") + "\n";
  }

  function copy(text, btn) {
    function done(ok) { var o = btn.textContent; btn.textContent = ok ? "Copied ✓" : "Copy failed"; setTimeout(function () { btn.textContent = o; }, 1500); }
    function fallback() {
      var ta = document.createElement("textarea"); ta.value = text; ta.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(ta); ta.select();
      var ok = false; try { ok = document.execCommand("copy"); } catch (e) {} ta.remove(); done(ok);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { done(true); }, fallback); else fallback();
  }

  function setZoom(z) {
    zoom = Math.max(0.4, Math.min(2.5, z));
    var svg = el.querySelector(".gdchart svg");
    if (svg) svg.style.transform = "scale(" + zoom + ")";
  }

  function show(id) {
    var g = items().filter(function (x) { return x.id === id; })[0];
    if (!g) return;
    cur = g; zoom = 1;
    var h = '<div class="gdmeta">' + esc(g.source) + " · updated " + esc(g.updated) + "</div>";
    SECTIONS.forEach(function (k) {
      if (g.bullets[k]) h += "<h4>" + esc(k) + "</h4><ul>" + g.bullets[k].map(function (b) { return "<li>" + esc(b) + "</li>"; }).join("") + "</ul>";
    });
    h += '<div class="gdlinks">' + g.links.map(function (l) { return '<a href="' + esc(l.url) + '" target="_blank" rel="noopener noreferrer">' + esc(l.label) + " ↗</a>"; }).join("") +
      '<button class="gdbtn pri" type="button" id="gdCopy">Copy Point-Form Summary</button></div>';
    h += "<h4>Flowchart</h4>" +
      '<div class="gdz"><button class="gdbtn" type="button" id="gdZo" aria-label="Zoom out">−</button><button class="gdbtn" type="button" id="gdZi" aria-label="Zoom in">+</button><button class="gdbtn" type="button" id="gdZr">Reset</button></div>' +
      '<div class="gdchart" id="gdChart"><span class="gdmeta">Loading flowchart…</span></div>' +
      '<div class="gdwarn">Unverified decision support. Check the source and local protocol before acting.</div>';
    var body = el.querySelector("#gdBody");
    body.innerHTML = h; body.scrollTop = 0;
    var sel = el.querySelector("#gdSel"); if (sel.value !== g.id) sel.value = g.id;
    body.querySelector("#gdCopy").onclick = function () { copy(summary(g), this); };
    body.querySelector("#gdZi").onclick = function () { setZoom(zoom + 0.2); };
    body.querySelector("#gdZo").onclick = function () { setZoom(zoom - 0.2); };
    body.querySelector("#gdZr").onclick = function () { setZoom(1); };
    var n = ++renderN, box = body.querySelector("#gdChart");
    loadMermaid().then(function (m) { return m.render("gdm" + n, g.mermaid); }).then(function (r) {
      if (n !== renderN) return;
      box.innerHTML = r.svg;
    }).catch(function (e) {
      if (n !== renderN) return;
      box.innerHTML = '<div class="gdmeta">Flowchart unavailable: ' + esc(e && e.message || e) + "</div><pre>" + esc(g.mermaid) + "</pre>";
    });
  }

  function open(name) {
    if (!items().length) { alert("Guidelines data did not load."); return; }
    build();
    var g = find(name), q = el.querySelector("#gdQ");
    q.value = (!g && name) ? String(name) : "";
    cur = null;
    fill(q.value, g && g.id);
    el.classList.add("open");
  }
  function close() { if (el) el.classList.remove("open"); }

  root.openGuideline = open;
  root.closeGuideline = close;
  root.guidelineMatch = match;
  if (typeof module !== "undefined" && module.exports) module.exports = { match: match, summary: summary };
})(typeof window !== "undefined" ? window : globalThis);
