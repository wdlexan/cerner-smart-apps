/* Incidental Findings follow-up modal, shared by the Incidental Findings tab and the Rounding notebook (window.IncidentalUI; needs js/incidental-findings.js; saved pictures: js/image-attachments.js).
   IncidentalUI.open({ finding, sel, onApply(finding, sel) -> true when saved })   finding omitted = start on the category list. */
(function () {
  "use strict";
  var IF = window.Incidental; if (!IF) return;
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); };
  var CSS = "#incOv{position:fixed;inset:0;z-index:2000;background:rgba(0,0,0,.45);display:flex;align-items:flex-start;justify-content:center;padding:24px 10px;overflow:auto}" +
    "#incBox{background:var(--card,#fff);color:var(--fg,var(--ink,#1b2430));border:1px solid var(--line,#dde3ea);border-radius:10px;width:min(760px,100%);padding:12px 14px;font-size:14px;line-height:1.4}" +
    "#incBox h3{margin:0;font-size:16px;flex:1}#incBox .inch{display:flex;gap:8px;align-items:center;margin-bottom:6px}" +
    "#incBox details{border:1px solid var(--line,#dde3ea);border-radius:8px;margin:6px 0;padding:0 10px}#incBox summary{cursor:pointer;font-weight:600;padding:6px 0}" +
    "#incBox ul{list-style:none;margin:0 0 8px;padding:0}#incBox li{display:flex;flex-wrap:wrap;gap:6px;align-items:flex-start;padding:3px 0}#incBox li label{display:flex;gap:6px;flex:1;cursor:pointer}" +
    "#incBox li input{width:auto;margin:3px 0 0}#incBox .incwhy{flex:0 0 100%;font-size:12px;opacity:.75;padding-left:22px}" +
    "#incBox .inci{border:1px solid var(--line,#dde3ea);background:transparent;color:inherit;border-radius:10px;font-size:11px;padding:0 7px;cursor:pointer;font-style:italic}" +
    "#incBox .incsn{font-size:12.5px;opacity:.8;border-left:3px solid var(--line,#dde3ea);padding-left:8px;margin:4px 0 8px}" +
    "#incBox button.incb{border:1px solid var(--line,#dde3ea);background:var(--card,#fff);color:inherit;border-radius:6px;padding:5px 11px;cursor:pointer;font-size:13px}" +
    "#incBox button.incpri{background:#0b6bcb;border-color:#0b6bcb;color:#fff;font-weight:600}#incBox .incwarn{color:#b45309;font-size:12.5px;margin:6px 0}" +
    "#incBox .inccats{display:flex;flex-wrap:wrap;gap:6px}#incBox .incfoot{display:flex;gap:8px;margin-top:8px;align-items:center;flex-wrap:wrap}";
  var st = null;
  function styles() { if (!document.getElementById("incCss")) { var s = document.createElement("style"); s.id = "incCss"; s.textContent = CSS; document.head.appendChild(s); } }
  var FIA = function () { return window.ImageAttachments; };
  function close() { var o = document.getElementById("incOv"); if (o) o.remove(); st = null; document.removeEventListener("keydown", onKey); window.removeEventListener("paste", onPaste, true); if (FIA()) FIA().closeLightbox(); }
  /* window capture: a picture pasted into the open modal must not also reach the notebook tab underneath */
  function onPaste(e) {
    var files = FIA() ? FIA().pastedImages(e) : []; if (!files.length) return;
    e.preventDefault(); e.stopImmediatePropagation();
    var host = document.querySelector("#incBox [data-fia]"); if (host) host.fia.add(files);
  }
  function onKey(e) { if (e.key === "Escape") close(); }
  function manual(type) { var title = IF.titleOf(type, "", ""); return { type: type, side: "", title: title, snippet: "", size: "", key: type }; }
  function draw() {
    var box = document.getElementById("incBox"), f = st.finding, h;
    if (!f) {
      h = '<div class="inch"><h3>Incidental Findings: categories</h3><button type="button" class="incb" data-a="close">✕</button></div><div class="inccats">' +
        IF.ORDER.map(function (t) { return '<button type="button" class="incb" data-cat="' + t + '">' + esc(IF.CARDS[t].name) + "</button>"; }).join("") + "</div>";
    } else {
      var c = IF.card(f.type), uni = IF.UNIVERSAL.title, n = 0;
      h = '<div class="inch"><button type="button" class="incb" data-a="cats">← Return to Categories</button><h3>' + esc(f.title) + '</h3><button type="button" class="incb" data-a="close">✕</button></div>' +
        "<div>" + esc(c.name) + (f.size ? " · " + esc(f.size) : "") + (c.cite ? " · " + esc(c.cite) : "") + "</div>" + (f.snippet ? '<div class="incsn">' + esc(f.snippet) + "</div>" : "") +
        c.groups.map(function (grp) {
          return "<details open data-g><summary>" + esc(grp.title) + "</summary><ul>" + grp.items.map(function (i) {
            var p = IF.splitWhy(i.text), id = "incw" + (n++);
            return '<li><label><input type="checkbox" value="' + i.id + '"' + (st.sel.indexOf(i.id) >= 0 ? " checked" : "") + "> <span>" + esc(p.text) + "</span></label>" +
              (p.why ? '<button type="button" class="inci" data-why="' + id + '" aria-expanded="false" aria-label="Why: ' + esc(p.text) + '">i</button><div class="incwhy" id="' + id + '" hidden>' + esc(p.why) + "</div>" : "") + "</li>";
          }).join("") + "</ul></details>";
        }).join("") +
        '<div data-fia></div><div class="incwarn" id="incWarn" role="status"></div><div class="incfoot"><button type="button" class="incb incpri" data-a="apply">Apply to Problem</button><button type="button" class="incb" data-a="close">Cancel</button><span style="font-size:12px;opacity:.7">Decision support only. Verify against the current guideline.</span></div>';
    }
    box.innerHTML = h;
    var host = box.querySelector("[data-fia]"); if (host && FIA()) FIA().mount(host, "finding:" + f.type, { open: true });
  }
  function ticked() { return [].map.call(document.querySelectorAll("#incBox input[type=checkbox]:checked"), function (x) { return x.value; }); }
  function onClick(e) {
    if (e.target.id === "incOv") return;   // a stray click outside must not lose the ticks
    var b = e.target.closest("button"); if (!b) return;
    var why = b.getAttribute("data-why");
    if (why) { var el = document.getElementById(why); el.hidden = !el.hidden; b.setAttribute("aria-expanded", String(!el.hidden)); return; }
    var cat = b.getAttribute("data-cat");
    if (cat) { var m = manual(cat), was = st.finding0; st.finding = was && was.type === cat ? was : m; st.sel = was && was.type === cat ? st.sel0.slice() : st.selFor(st.finding); st.warned = ""; draw(); return; }
    var a = b.getAttribute("data-a");
    if (a === "close") close();
    else if (a === "cats") { if (st.finding0 && st.finding && st.finding.key === st.finding0.key) st.sel0 = ticked(); st.finding = null; draw(); }
    else if (a === "apply") {
      var sel = ticked(), warn = document.getElementById("incWarn");
      if (!sel.length) { warn.textContent = "Tick at least one item first."; return; }
      var c = IF.conflicts(st.finding.type, sel), sig = sel.join();
      if (c && st.warned !== sig) { st.warned = sig; warn.textContent = c + " Press Apply to Problem again to keep both."; return; }
      if (st.onApply(st.finding, sel) === false) { warn.textContent = "Not saved. Check that the right patient is open in the Rounding notebook."; return; }
      close();
    }
  }
  /* opts: finding, onApply, selFor(finding) -> ids already saved for it */
  function open(opts) {
    close(); styles();
    var selFor = opts.selFor || function () { return []; };
    st = { finding: opts.finding || null, finding0: opts.finding || null, onApply: opts.onApply, selFor: selFor, warned: "" };
    st.sel = st.finding ? selFor(st.finding) : []; st.sel0 = st.sel.slice();
    var ov = document.createElement("div"); ov.id = "incOv"; ov.className = "no-print";
    ov.innerHTML = '<div id="incBox" role="dialog" aria-modal="true" aria-label="Incidental finding follow-up"></div>';
    ov.addEventListener("click", onClick); document.body.appendChild(ov); document.addEventListener("keydown", onKey); window.addEventListener("paste", onPaste, true); draw();
  }
  window.IncidentalUI = { open: open, close: close };
})();
