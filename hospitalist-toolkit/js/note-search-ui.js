/* Header search bar for the Rounding notebook: "/" focuses it (Ctrl/Cmd+K too when the notebook is opened on its own; inside the toolkit
   that key is the shell's command palette). Matching is in js/note-search.js (window.NS). Uses the notebook's S, selectP, closeList, setTab,
   renderMain, neExpand, fmt, todayStr, esc. Filter choices are held in memory only. */
(function () {
  "use strict";
  var header = document.querySelector("header");
  if (!header || !window.NS) return;
  var MAX = 100, DELAY = 170;
  var F = { scope: "all", type: "all", days: 0 };
  var res = [], sel = -1, timer = null, flashEl = null, flashT = null;

  var css = document.createElement("style");
  css.textContent =
    "#nsWrap{position:relative;display:inline-flex;align-items:center}" +
    "#nsQ{width:210px;max-width:52vw;padding:4px 24px 4px 8px;border-radius:6px;border:0;font:inherit;font-size:13px;background:#fff;color:#1d2a33}#nsQ::-webkit-search-cancel-button{display:none}" +
    "header #nsX{position:absolute;right:2px;background:transparent;border:0;color:#5f6f7a;padding:0 5px;cursor:pointer;font-size:13px}" +
    "#nsPanel{position:fixed;z-index:60;width:min(540px,96vw);max-height:min(72vh,640px);display:flex;flex-direction:column;background:var(--card,#fff);color:var(--ink,#1d2a33);border:1px solid var(--line,#d9e1e6);border-radius:10px;box-shadow:0 10px 30px rgba(0,0,0,.25);font-size:12.5px}" +
    "#nsPanel[hidden]{display:none}" +
    "#nsPanel .nsf{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:8px 10px;border-bottom:1px solid var(--line,#d9e1e6)}" +
    "#nsPanel .nsg{display:inline-flex;gap:3px}" +
    "#nsPanel .nsg button{font-size:12px;padding:1px 9px;border-radius:12px;border:1px solid var(--line,#d9e1e6);background:transparent;color:inherit;cursor:pointer}" +
    "#nsPanel .nsg button.on{background:var(--acc,#0b6e7f);border-color:var(--acc,#0b6e7f);color:#fff}" +
    "#nsPanel select{font-size:12px;padding:1px 4px}" +
    "#nsCount{padding:5px 10px;color:var(--mut,#5f6f7a)}" +
    "#nsList{overflow-y:auto;padding:0 4px 6px}" +
    "#nsList .nsr{display:block;width:100%;text-align:left;border:0;border-top:1px solid var(--line,#d9e1e6);border-radius:0;background:transparent;color:inherit;padding:6px 8px;cursor:pointer;font:inherit}" +
    "#nsList .nsr:hover,#nsList .nsr.on{background:var(--acc2,#e6f3f5)}" +
    "#nsList .nsm{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:2px}" +
    "#nsList .nsb{font-size:10.5px;font-weight:700;border-radius:10px;padding:0 7px}" +
    "#nsList .nsb.daily{background:#dbeafe;color:#1e4f9c}#nsList .nsb.admission{background:#dcf5e1;color:#1d6b32}#nsList .nsb.handover{background:#fff3c4;color:#8a5a00}" +
    "#nsList .nss{overflow-wrap:anywhere}#nsList mark{background:#ffe066;color:#1d2a33;font-weight:700;padding:0}" +
    "#nsList .nse{padding:14px 8px;text-align:center;color:var(--mut,#5f6f7a)}" +
    ".ns-flash{outline:3px solid #f2c200!important;outline-offset:2px}.ns-flash::selection,.ns-flash ::selection{background:#ffe066;color:#1d2a33}::highlight(ns-hit){background:#ffe066;color:#1d2a33}" +
    "@media print{#nsWrap,#nsPanel{display:none!important}}";
  document.head.appendChild(css);

  var wrap = document.createElement("span");
  wrap.id = "nsWrap"; wrap.className = "no-print";
  wrap.innerHTML = '<input id="nsQ" type="search" autocomplete="off" spellcheck="false" placeholder="Search notes…  ( / )" aria-label="Search all notes" aria-controls="nsPanel">' +
    '<button type="button" id="nsX" title="Clear search" aria-label="Clear search" hidden>✕</button>';
  var brand = header.querySelector(".brand");
  header.insertBefore(wrap, brand ? brand.nextSibling : header.firstChild);

  var panel = document.createElement("div");
  panel.id = "nsPanel"; panel.hidden = true; panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "Note search results");
  var chips = function (k, list) { return '<span class="nsg" data-g="' + k + '">' + list.map(function (o) { return '<button type="button" data-v="' + o[0] + '">' + o[1] + "</button>"; }).join("") + "</span>"; };
  panel.innerHTML = '<div class="nsf">' + chips("scope", [["patient", "This patient"], ["all", "All active"]]) +
    chips("type", [["all", "All"], ["daily", "Daily"], ["admission", "Admission"], ["handover", "Handover"]]) +
    '<select id="nsDays" aria-label="Date range"><option value="0">All dates</option><option value="1">Last 24h</option><option value="3">Last 3 days</option><option value="7">Last 7 days</option></select></div>' +
    '<div id="nsCount" role="status"></div><div id="nsList"></div>';
  document.body.appendChild(panel);

  var q = document.getElementById("nsQ"), x = document.getElementById("nsX"), list = panel.querySelector("#nsList"), count = panel.querySelector("#nsCount");

  function paintChips() {
    panel.querySelectorAll(".nsg button").forEach(function (b) { var on = F[b.parentNode.dataset.g] === b.dataset.v; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
  }
  function place() {
    var r = wrap.getBoundingClientRect(), w = panel.offsetWidth;
    panel.style.top = Math.max(4, r.bottom + 6) + "px";
    panel.style.left = Math.max(4, Math.min(r.left, document.documentElement.clientWidth - w - 4)) + "px";
  }
  function open() { panel.hidden = false; paintChips(); place(); }
  function close() { panel.hidden = true; }

  function run() {
    clearTimeout(timer); timer = null;
    var term = q.value.trim();
    x.hidden = !q.value;
    res = []; sel = -1;
    if (!term) { count.textContent = ""; list.innerHTML = '<div class="nse">Type a diagnosis or clinical term.</div>'; return; }
    var out = NS.search(S.patients, term, { scope: F.scope, curId: S.cur, type: F.type, days: F.days, today: todayStr() });
    res = out.results.slice(0, MAX);
    var n = out.results.length;
    var other = F.scope === "patient" ? (S.patients.find(function (p) { return p.id === S.cur; }) || null) : null;
    count.textContent = F.scope === "patient" && !other ? "No patient is selected." :
      n ? out.total + " match" + (out.total === 1 ? "" : "es") + " in " + n + " section" + (n === 1 ? "" : "s") + (n > MAX ? " — showing the newest " + MAX : "") : "0 matches";
    if (!n) {
      list.innerHTML = '<div class="nse">No matches found in ' + (F.scope === "patient" ? "this patient's notes" : "active notes") + "." + (F.type !== "all" || F.days ? " Try All and All dates." : "") + "</div>";
      return;
    }
    list.innerHTML = res.map(function (r, i) {
      var who = F.scope === "all" ? "<b>" + esc(r.name || "Unnamed patient") + "</b>" + (r.room ? '<span class="mut">Rm ' + esc(r.room) + "</span>" : "") : "";
      return '<button type="button" class="nsr" data-i="' + i + '"><span class="nsm">' + who + '<span class="nsb ' + r.type + '">' + r.type.charAt(0).toUpperCase() + r.type.slice(1) + "</span>" +
        '<span class="mut">' + esc(r.label) + " · " + esc(r.date ? fmt(r.date) : "undated") + (r.hits > 1 ? " · " + r.hits + " matches" : "") + "</span></span>" +
        '<span class="nss">' + r.snippet.map(function (s) { return s.hit ? "<mark>" + esc(s.t) + "</mark>" : esc(s.t); }).join("") + "</span></button>";
    }).join("");
    list.scrollTop = 0;
  }
  function soon() { clearTimeout(timer); x.hidden = !q.value; timer = setTimeout(function () { open(); run(); }, DELAY); }

  /* ---- jump to a result ---- */
  var TAB = { note: "notes", course: "notes", draft: "notes", draftCourse: "notes", reason: "admission", oneLiner: "admission", summary: "admission", raw: "admission",
    probText: "problems", probPlan: "problems", probAdmPlan: "problems", probCourse: "problems", prior: "admission", imported: "handover" };

  function target(r) {
    var one = function (s) { return document.querySelector("#main " + s); };
    var prob = function (k) { return one('[data-l="admission.problems"][data-i="' + r.index + '"][data-k="' + k + '"]'); };
    switch (r.field) {
      case "note": return one('[data-l="notes"][data-i="' + r.index + '"][data-k="text"]');
      case "course": return one('[data-l="notes"][data-i="' + r.index + '"][data-k="course"]');
      case "draft": return one('[data-b="noteDraft.text"]');
      case "draftCourse": return one('[data-b="noteDraft.course"]');
      case "reason": return one('[data-b="reason"]');
      case "oneLiner": return one('[data-b="admission.oneLiner"]');
      case "summary": return one("#admSum");
      case "raw": return one('[data-b="admission.raw"]');
      case "probText": return prob("text");
      case "probPlan": return prob("plan");
      case "probCourse": return prob("course");
      case "probAdmPlan": var t = prob("text"), c = t && t.closest(".probcard"); return c && c.querySelector(".pcwrap .mut");
      case "prior": return one("#phText");
      case "imported": return one("#hiText");
    }
    return null;
  }

  function reveal(el) {
    if (/^noteDraft\./.test(el.getAttribute("data-b") || "") && typeof neExpand === "function") neExpand();
    for (var n = el.parentElement; n; n = n.parentElement) if (n.tagName === "DETAILS") n.open = true;
    var card = el.closest(".probcard");
    if (card) card.classList.remove("pfold", "pmin", "nfold");
  }

  // Pixel offset of a character inside a textarea, measured with a hidden copy of its text
  function caretTop(ta, pos) {
    var cs = getComputedStyle(ta), m = document.createElement("div");
    ["fontFamily", "fontSize", "fontWeight", "fontStyle", "letterSpacing", "lineHeight", "paddingTop", "paddingLeft", "paddingRight", "tabSize", "textIndent", "textTransform", "wordSpacing"].forEach(function (k) { m.style[k] = cs[k]; });
    m.style.cssText += ";position:absolute;visibility:hidden;left:-9999px;top:0;white-space:pre-wrap;overflow-wrap:break-word;box-sizing:border-box;width:" + ta.clientWidth + "px";
    m.textContent = ta.value.slice(0, pos);
    var s = document.createElement("span"); s.textContent = "."; m.appendChild(s);
    document.body.appendChild(m);
    var top = s.offsetTop;
    m.remove();
    return top;
  }
  function centre(y) { window.scrollBy(0, y - window.innerHeight / 2); }

  // Range over hit [start,end) of an element's text (contenteditable summary, read-only lines)
  function textRange(el, term) {
    var walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), nodes = [], all = "", n;
    while ((n = walk.nextNode())) { nodes.push({ n: n, at: all.length }); all += n.nodeValue; }
    var hit = NS.find(all, term)[0];
    if (!hit) return null;
    var point = function (pos, end) {
      for (var i = nodes.length - 1; i >= 0; i--) if (end ? nodes[i].at < pos : nodes[i].at <= pos) return [nodes[i].n, pos - nodes[i].at];
      return [nodes[0].n, 0];
    };
    var rg = document.createRange(), a = point(hit.start, false), b = point(hit.end, true);
    rg.setStart(a[0], a[1]); rg.setEnd(b[0], b[1]);
    return rg;
  }

  function clearFlash() {
    clearTimeout(flashT);
    if (flashEl) flashEl.classList.remove("ns-flash");
    flashEl = null;
    if (window.CSS && CSS.highlights) CSS.highlights.delete("ns-hit");
  }
  function highlight(el, term) {
    clearFlash();
    reveal(el);
    flashEl = el; el.classList.add("ns-flash");
    el.scrollIntoView({ block: "center" });
    if (el.tagName === "TEXTAREA" || el.tagName === "INPUT") {
      var hit = NS.find(el.value, term)[0];
      el.focus({ preventScroll: true });
      if (hit) {
        try { el.setSelectionRange(hit.start, hit.end); } catch (e) {}
        if (el.tagName === "TEXTAREA") {
          var top = caretTop(el, hit.start);
          el.scrollTop = Math.max(0, top - el.clientHeight / 2);
          centre(el.getBoundingClientRect().top + top - el.scrollTop);
        }
      }
    } else {
      var rg = textRange(el, term);
      if (rg) {
        if (window.CSS && CSS.highlights && window.Highlight) CSS.highlights.set("ns-hit", new Highlight(rg));
        else { var s = getSelection(); s.removeAllRanges(); s.addRange(rg); }
        var box = rg.getBoundingClientRect();
        if (el.scrollHeight > el.clientHeight) el.scrollTop += box.top - el.getBoundingClientRect().top - el.clientHeight / 2;
        centre(rg.getBoundingClientRect().top);
      }
    }
    flashT = setTimeout(clearFlash, 6000);
  }

  function go(r) {
    var term = q.value.trim();
    close(); q.blur();
    if (r.pid !== S.cur) selectP(r.pid);
    else if (S.view) closeList();
    var p = S.patients.find(function (v) { return v.id === r.pid; });
    if (!p) return;
    setTab(TAB[r.field]);
    setTimeout(function () {                      // after the tab's own late strips have rendered
      var el = target(r);
      if (el) highlight(el, term);
      else toast("Could not open that section — the note may have changed.");
    }, 120);
  }

  /* ---- events ---- */
  q.addEventListener("input", soon);
  q.addEventListener("focus", function () { open(); run(); });
  q.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); q.blur(); return; }
    if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter") {
      e.preventDefault();
      if (timer && e.key === "Enter") run();          // Enter before the debounce fired
      if (!res.length) return;
      if (e.key === "Enter") { go(res[sel < 0 ? 0 : sel]); return; }
      sel = (sel + (e.key === "ArrowDown" ? 1 : sel < 0 ? 0 : -1) + res.length) % res.length;
      list.querySelectorAll(".nsr").forEach(function (b, i) { b.classList.toggle("on", i === sel); if (i === sel) b.scrollIntoView({ block: "nearest" }); });
    }
  });
  x.addEventListener("click", function () { q.value = ""; clearFlash(); run(); q.focus(); });
  panel.addEventListener("click", function (e) {
    var chip = e.target.closest(".nsg button");
    if (chip) { F[chip.parentNode.dataset.g] = chip.dataset.v; paintChips(); run(); return; }
    var row = e.target.closest(".nsr");
    if (row) go(res[+row.dataset.i]);
  });
  panel.querySelector("#nsDays").addEventListener("change", function () { F.days = +this.value; run(); });
  panel.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } });
  document.addEventListener("mousedown", function (e) { if (!panel.hidden && !panel.contains(e.target) && !wrap.contains(e.target)) close(); });
  window.addEventListener("resize", function () { if (!panel.hidden) place(); });
  document.addEventListener("keydown", function (e) {
    var t = e.target, typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    var slash = e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey && !typing;
    var cmdK = window.parent === window && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && String(e.key).toLowerCase() === "k";
    if (slash || cmdK) { e.preventDefault(); q.focus(); q.select(); }
  });
})();
