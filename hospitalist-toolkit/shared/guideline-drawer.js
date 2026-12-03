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
  var el = null, cur = null, mermaidP = null, renderN = 0, zoom = 1, panX = 0, panY = 0, svgW = 0, svgH = 0;
  var expanded = true;
  try { expanded = localStorage.getItem("gd_expanded") !== "false"; } catch (e) {}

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
      "#gdDrawer.open{transform:none}#gdDrawer.gdwide{width:min(1280px,95vw)}" +
      "#gdDrawer .gdh{display:flex;gap:6px;align-items:center;padding:8px 10px;background:#1f4e79;color:#fff}" +
      "#gdDrawer .gdh b{flex:1}" +
      "#gdDrawer button,#gdDrawer select,#gdDrawer input{font:inherit}" +
      "#gdDrawer .gdx{background:none;border:0;color:#fff;font-size:18px;cursor:pointer}" +
      "#gdDrawer .gdexp{background:rgba(255,255,255,.18);border:1px solid rgba(255,255,255,.5);color:#fff;border-radius:5px;padding:2px 9px;cursor:pointer;font-size:13px}" +
      "#gdDrawer .gdbar{display:flex;gap:6px;padding:8px 10px;border-bottom:1px solid #d5dde5}" +
      "#gdDrawer .gdbar select{flex:1;min-width:0}" +
      "#gdDrawer .gdbar input{width:38%;min-width:0}" +
      "#gdDrawer .gdbody{flex:1;overflow:auto;padding:8px 12px 20px;min-height:0}" +
      "#gdDrawer .gdcols{display:block}" +
      "#gdDrawer.gdwide .gdbody{overflow:hidden;padding:0}" +
      "#gdDrawer.gdwide .gdcols{display:grid;grid-template-columns:38% 62%;height:100%}" +
      "#gdDrawer.gdwide .gdl{overflow:auto;padding:8px 12px 16px;border-right:1px solid #d5dde5;min-height:0}" +
      "#gdDrawer.gdwide .gdr{overflow:hidden;padding:8px 12px;min-height:0;display:flex;flex-direction:column}" +
      "#gdDrawer.gdwide .gdr h4{margin-top:0}" +
      "@media(max-width:800px){#gdDrawer.gdwide .gdbody{overflow:auto;padding:8px 12px 20px}#gdDrawer.gdwide .gdcols{display:block;height:auto}#gdDrawer.gdwide .gdl{overflow:visible;padding:0;border:0}#gdDrawer.gdwide .gdr{overflow:visible;padding:0;display:block}}" +
      "#gdDrawer .gdmeta{color:#5b6b7b;font-size:12px;margin-bottom:6px}" +
      "#gdDrawer h4{margin:12px 0 3px;color:#1f4e79;font-size:13px;text-transform:uppercase;letter-spacing:.03em}" +
      "#gdDrawer ul{margin:0;padding-left:18px}#gdDrawer li{margin:2px 0}" +
      "#gdDrawer .gdlinks{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}" +
      "#gdDrawer .gdlinks a,#gdDrawer .gdbtn{border:1px solid #1f4e79;color:#1f4e79;background:#fff;border-radius:5px;padding:3px 9px;text-decoration:none;cursor:pointer;font-size:13px}" +
      "#gdDrawer .gdbtn.pri{background:#1f4e79;color:#fff}" +
      "#gdDrawer .gdchart{position:relative;border:1px solid #d5dde5;border-radius:6px;overflow:hidden;height:60vh;max-height:75vh;background:#fafcfe;cursor:grab;touch-action:none;user-select:none}" +
      "#gdDrawer.gdwide .gdchart{flex:1;height:auto;min-height:260px}" +
      "#gdDrawer .gdchart.gdgrab{cursor:grabbing}" +
      "#gdDrawer .gdchart svg{position:absolute;left:0;top:0;transform-origin:0 0;max-width:none!important}" +
      "#gdDrawer .gdz{display:flex;gap:4px;align-items:center;margin:4px 0;flex:0 0 auto}" +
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
      '<div class="gdh"><b>📋 Clinical guidelines</b><button class="gdexp" type="button" id="gdExp"></button><button class="gdx" type="button" title="Close (Esc)" aria-label="Close">✕</button></div>' +
      '<div class="gdbar"><select id="gdSel" aria-label="Condition"></select><input id="gdQ" type="search" placeholder="Search…" aria-label="Filter guidelines"></div>' +
      '<div class="gdbody" id="gdBody"></div>';
    document.body.appendChild(el);
    el.querySelector(".gdx").onclick = close;
    el.querySelector("#gdExp").onclick = function () {
      expanded = !expanded;
      try { localStorage.setItem("gd_expanded", String(expanded)); } catch (e) {}
      applyMode();
      requestAnimationFrame(function () { requestAnimationFrame(function () { fit(); }); });
    };
    applyMode();
    window.addEventListener("resize", function () { if (el.classList.contains("open")) fit(); });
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

  function applyMode() {
    el.classList.toggle("gdwide", expanded);
    var b = el.querySelector("#gdExp");
    b.textContent = expanded ? "⤡ Compact" : "⤢ Expand";
    b.title = expanded ? "Back to the narrow side panel" : "Widen the drawer: bullets left, flowchart right";
  }
  function chartBox() { return el && el.querySelector("#gdChart"); }
  function chartSvg() { var b = chartBox(); return b && b.querySelector("svg"); }
  function paint() {
    var svg = chartSvg();
    if (svg) svg.style.transform = "translate(" + panX + "px," + panY + "px) scale(" + zoom + ")";
  }
  // natural size of the rendered SVG (from its viewBox, else its box), sets explicit px size so it never collapses to 0x0
  function measure(svg) {
    var w = 0, h = 0, vb = svg.viewBox && svg.viewBox.baseVal;
    if (vb && vb.width > 0 && vb.height > 0) { w = vb.width; h = vb.height; }
    else { try { var bb = svg.getBBox(); w = bb.width + 20; h = bb.height + 20; } catch (e) {} }
    if (w > 0 && h > 0) { svgW = w; svgH = h; svg.style.width = w + "px"; svg.style.height = h + "px"; svg.style.maxHeight = "none"; svg.removeAttribute("height"); svg.removeAttribute("width"); }
    return w > 0 && h > 0;
  }
  // scale the whole flowchart to fit its pane (never above 1.6x) and centre it
  function fit(tries) {
    var box = chartBox(), svg = chartSvg(), n = typeof tries === "number" ? tries : 0;
    if (!box || !svg) return;
    if (!svgW) measure(svg);
    // pane not laid out yet (0 size): try again next frame, up to ~8 frames
    if ((!box.clientWidth || !box.clientHeight || !svgW) && n < 8) { requestAnimationFrame(function () { fit(n + 1); }); return; }
    var cw = box.clientWidth, ch = box.clientHeight;
    if (!cw || !ch || !svgW || !svgH) return;
    zoom = Math.min(1.6, (cw - 16) / svgW, (ch - 16) / svgH);
    panX = (cw - svgW * zoom) / 2;
    panY = (ch - svgH * zoom) / 2;
    paint();
  }
  function zoomBy(f) {
    var box = chartBox(); if (!box) return;
    var cx = box.clientWidth / 2, cy = box.clientHeight / 2, z = Math.max(0.2, Math.min(4, zoom * f)), k = z / zoom;
    panX = cx - (cx - panX) * k; panY = cy - (cy - panY) * k; zoom = z; paint();
  }
  function enablePan(box) {
    var drag = null;
    box.addEventListener("pointerdown", function (e) { if (e.button) return; drag = { x: e.clientX, y: e.clientY, px: panX, py: panY }; box.classList.add("gdgrab"); try { box.setPointerCapture(e.pointerId); } catch (x) {} });
    box.addEventListener("pointermove", function (e) { if (!drag) return; panX = drag.px + e.clientX - drag.x; panY = drag.py + e.clientY - drag.y; paint(); });
    function end() { drag = null; box.classList.remove("gdgrab"); }
    box.addEventListener("pointerup", end); box.addEventListener("pointercancel", end);
    box.addEventListener("wheel", function (e) {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      var r = box.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, z = Math.max(0.2, Math.min(4, zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12))), k = z / zoom;
      panX = mx - (mx - panX) * k; panY = my - (my - panY) * k; zoom = z; paint();
    }, { passive: false });
  }

  // "+ Daily Note": title + the key action bullets (Initial Management, else the first section) as plain note lines, sent to the shell (shell.js appendDailyNote)
  function dailyNote(g, btn) {
    var sec = g.bullets["Initial Management"] ? "Initial Management" : Object.keys(g.bullets)[0], items = (g.bullets[sec] || []).slice(0, 7);
    var text = g.title + " \u2013 key actions:\n" + items.map(function (b) { return "- " + b; }).join("\n");
    if (root.parent && root.parent !== root) root.parent.postMessage({ type: "HT_APPEND_DAILY_NOTE", text: text, source: "guideline: " + g.id }, root.location.origin);
    else if (typeof root.htAppendDaily === "function") root.htAppendDaily(text);
    else copy(text, btn);
    if (btn) { var o = btn.textContent; btn.textContent = "\u2713 Added"; setTimeout(function () { btn.textContent = o; }, 1500); }
  }

  function show(id) {
    var g = items().filter(function (x) { return x.id === id; })[0];
    if (!g) return;
    cur = g; zoom = 1; panX = panY = svgW = svgH = 0;
    var h = '<div class="gdmeta">' + esc(g.source) + " · updated " + esc(g.updated) + "</div>";
    SECTIONS.forEach(function (k) {
      if (g.bullets[k]) h += "<h4>" + esc(k) + "</h4><ul>" + g.bullets[k].map(function (b) { return "<li>" + esc(b) + "</li>"; }).join("") + "</ul>";
    });
    h += '<div class="gdlinks">' + g.links.map(function (l) { return '<a href="' + esc(l.url) + '" target="_blank" rel="noopener noreferrer">' + esc(l.label) + " ↗</a>"; }).join("") +
      '<button class="gdbtn pri" type="button" id="gdCopy">Copy Point-Form Summary</button><button class="gdbtn" type="button" id="gdDN" title="Add the title and key action bullets to today\'s Daily Note">+ Daily Note</button></div>';
    h = '<div class="gdcols"><div class="gdl">' + h + '<div class="gdwarn">Unverified decision support. Check the source and local protocol before acting.</div></div><div class="gdr">';
    h += "<h4>Flowchart</h4>" +
      '<div class="gdz"><button class="gdbtn" type="button" id="gdZo" aria-label="Zoom out">−</button><button class="gdbtn" type="button" id="gdZi" aria-label="Zoom in">+</button><button class="gdbtn" type="button" id="gdZf">Fit</button><button class="gdbtn" type="button" id="gdZr">Reset</button><span class="gdmeta" style="margin:0 0 0 6px">drag to pan, Ctrl+wheel to zoom</span></div>' +
      '<div class="gdchart" id="gdChart"><span class="gdmeta" style="padding:8px;display:block">Loading flowchart…</span></div></div></div>';
    var body = el.querySelector("#gdBody");
    body.innerHTML = h; body.scrollTop = 0;
    var sel = el.querySelector("#gdSel"); if (sel.value !== g.id) sel.value = g.id;
    body.querySelector("#gdCopy").onclick = function () { copy(summary(g), this); };
    body.querySelector("#gdDN").onclick = function () { dailyNote(g, this); };
    body.querySelector("#gdZi").onclick = function () { zoomBy(1.2); };
    body.querySelector("#gdZo").onclick = function () { zoomBy(1 / 1.2); };
    body.querySelector("#gdZf").onclick = function () { fit(); };
    body.querySelector("#gdZr").onclick = function () { fit(); };
    var n = ++renderN, box = body.querySelector("#gdChart");
    enablePan(box);
    // render only after the drawer is laid out and visible, so the SVG never measures 0x0
    var visible = new Promise(function (res) { requestAnimationFrame(function () { requestAnimationFrame(res); }); });
    Promise.all([loadMermaid(), visible]).then(function (a) { return a[0].render("gdm" + n, g.mermaid); }).then(function (r) {
      if (n !== renderN) return;
      box.innerHTML = r.svg;
      var svg = box.querySelector("svg");
      if (svg) { measure(svg); fit(); }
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
    el.classList.add("open"); // visible first; show() then renders the flowchart a couple of frames later
    fill(q.value, g && g.id);
  }
  function close() { if (el) el.classList.remove("open"); }

  root.openGuideline = open;
  root.closeGuideline = close;
  root.guidelineMatch = match;
  if (typeof module !== "undefined" && module.exports) module.exports = { match: match, summary: summary };
})(typeof window !== "undefined" ? window : globalThis);
