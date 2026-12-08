/* "+ Daily Note" buttons inside the tool pages (window.HTDailyNoteBtn). Classic script, injected into every tool iframe by the shell
   (js/deeplink.js attach), so no tool page is edited. It adds a small button to
   - every collapsible guideline / emergency section header (<details><summary>): title + key action bullets as plain note lines
   - every calculator / risk-score result box: "Calculator: score - interpretation [criteria: ...]" on one line
   A click posts { type: "HT_APPEND_DAILY_NOTE", text, source } to the shell (same origin), which appends it to the open patient's Today's note.
   - every individual item of a "Tests" list and every "Treat" / "Treatment" row or option ("+ Note", one line per item; Treat rows with several therapies get one button per therapy) and an orange
     accent on every Treat row / card / option so it stands out from Tests, Causes and Symptoms. Duplicates are ignored by the shell (it says "Already in Daily Note").
   Opt out for one element with data-ht-dn="off". Not added in the Rounding notebook itself (it has its own note box) or on Patient list / Forms.
   Wording is taken from what is on screen; the text is a draft for the clinician to check. */
(function (root) {
  "use strict";
  var doc = root.document; if (!doc || root.HTDailyNoteBtn) return;
  var path = String(root.location && root.location.pathname || "");
  var m = /\/tools\/([^\/]+)\//.exec(path), tool = m ? m[1] : "";
  if (/^(round|plist|forms)$/.test(tool)) return;
  var CLS = "ht-dn", MAXB = 8, SKIP_TITLE = /patient and|chart alerts|^alerts?\b|sync to|note draft|settings|sources?\b|references?\b|how (this|it) works|^about\b|handout|debug|import|upload/i;
  var sq = function (s) { return String(s == null ? "" : s).replace(/\s+/g, " ").trim(); };
  var cut = function (s, n) { s = sq(s); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : s; };
  // text of an element without our own buttons
  function textOf(el) { var c = el.cloneNode(true); Array.prototype.forEach.call(c.querySelectorAll("." + CLS + ", script, style, button, select, textarea"), function (x) { x.remove(); }); return sq(c.textContent); }

  var st = doc.createElement("style");
  st.textContent = "." + CLS + "{display:inline-block;margin-left:8px;padding:1px 7px;font:600 11px/1.5 system-ui,sans-serif;color:#0b6bcb;background:#fff;border:1px solid #9cc3ec;border-radius:10px;cursor:pointer;vertical-align:middle;white-space:nowrap}" +
    "." + CLS + ":hover{background:#e3effb}." + CLS + ".done{color:#1a7f37;border-color:#8fd1a1}@media print{." + CLS + "{display:none!important}}";
  (doc.head || doc.documentElement).appendChild(st);

  function send(text, source, btn) {
    text = String(text || "").trim(); if (!text) return;
    var msg = { type: "HT_APPEND_DAILY_NOTE", text: text, source: source || tool };
    if (root.parent && root.parent !== root) root.parent.postMessage(msg, root.location.origin);
    else { try { navigator.clipboard.writeText(text); } catch (e) {} }   // tool opened on its own: nothing to append to, so copy
    if (btn) { var o = btn.textContent; btn.classList.add("done"); btn.textContent = "✓ Added"; setTimeout(function () { btn.classList.remove("done"); btn.textContent = o; }, 1500); }
  }
  function mkBtn(title, getText, source) {
    var b = doc.createElement("button"); b.type = "button"; b.className = CLS; b.textContent = "+ Daily Note"; b.title = title;
    b.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); send(getText(), source, b); });
    return b;
  }

  /* a tool that registers window.HTDnPlan[key] = { heading, key, plan, rx, legacy, getBullets } gets a "+ Daily Note" button that goes through js/nb-bridge.js (Plan section, de-duplicated, replaces its earlier lines) */
  function mkPlanBtn(pk, d) {
    var b = doc.createElement("button"); b.type = "button"; b.className = CLS; b.textContent = "+ Daily Note"; b.title = "Put these lines in the Plan section of today's Daily Note (earlier lines from this tool are replaced)";
    b.addEventListener("click", function (e) {
      e.preventDefault(); e.stopPropagation();
      var cfg = root.HTDnPlan && root.HTDnPlan[pk], NB = root.NBBridge, o = b.textContent, msg = "";
      if (!cfg || !NB) { msg = "Not available"; }
      else {
        var bl = NB.bullets(typeof cfg.getBullets === "function" ? cfg.getBullets() : cfg.getBullets);
        if (!bl.length) msg = "No plan lines yet";
        else { var res = NB.apply({ heading: cfg.heading, rx: cfg.rx, bullets: bl, plan: !!cfg.plan, key: cfg.key, legacy: cfg.legacy }); msg = !res.ok ? "Not added" : res.added.length || res.mode !== "none" ? "\u2713 Updated Plan" : "Already in Plan"; b.title = NB.say(res, cfg.heading); }
      }
      b.textContent = msg; b.classList.add("done"); setTimeout(function () { b.classList.remove("done"); b.textContent = o; }, 1800);
    });
    return b;
  }

  /* ---- guideline / emergency sections ---- */
  function sectionTitle(sm) { return cut(textOf(sm).replace(/\(\d+\)\s*$/, ""), 90); }
  function sectionText(d, title) {
    var items = [], seen = {};
    Array.prototype.forEach.call(d.querySelectorAll(":scope li, :scope tr"), function (li) {
      if (li.closest("." + CLS) || items.length >= MAXB) return;
      var t = cut(li.tagName === "TR" ? Array.prototype.map.call(li.children, function (c) { return textOf(c); }).filter(Boolean).join(": ") : textOf(li), 170);
      if (t.length > 3 && !seen[t]) { seen[t] = 1; items.push(t); }
    });
    if (!items.length) { var p = textOf(d).replace(title, "").split(/(?<=[.!?])\s+/); p.slice(0, 4).forEach(function (s) { if (sq(s).length > 15) items.push(cut(s, 170)); }); }
    return title + " – key actions:\n" + items.map(function (x) { return "- " + x; }).join("\n");
  }
  function addSections() {
    Array.prototype.forEach.call(doc.querySelectorAll("details > summary"), function (sm) {
      var d = sm.parentElement; if (sm.querySelector("." + CLS) || d.getAttribute("data-ht-dn") === "off") return;
      var pk = d.getAttribute("data-ht-dn-plan");
      if (pk) { sm.appendChild(mkPlanBtn(pk, d)); return; }   // plan lines of a tool: into the note's Plan section (replacing its earlier lines), not appended at the bottom
      var title = sectionTitle(sm);
      if (!title || SKIP_TITLE.test(title) || d.querySelector("textarea")) return;
      if (d.querySelectorAll("li, tr").length < 2 && textOf(d).length < 140) return;   // nothing worth sending
      sm.appendChild(mkBtn("Add this section's key points to today's Daily Note", function () { return sectionText(d, sectionTitle(sm)); }, tool + ": " + title));
    });
  }

  /* ---- calculators / score boxes ---- */
  var SCORE_RX = /\b\d+(?:\.\d+)?\s*\/\s*\d+\b|\bscore\b|\bindex\b|\brisk\b|\bpoints?\b|\bgrade\b|\bstage\b/i;
  function criteria(scope) {
    var out = [];
    Array.prototype.forEach.call(scope.querySelectorAll("input[type=checkbox]:checked, input[type=radio]:checked"), function (i) {
      var l = i.closest("label") || (i.id && doc.querySelector('label[for="' + i.id + '"]')); var t = l ? textOf(l) : "";
      t = cut(t.replace(/\s*[+−-]?\d+\s*$/, ""), 60); if (t && out.indexOf(t) < 0) out.push(t);
    });
    return out.slice(0, 10);
  }
  function calcLine(name, result, scope) {
    var c = scope ? criteria(scope) : [];
    return cut(name, 60) + ": " + cut(result, 200) + (c.length ? " [criteria: " + c.join("; ") + "]" : "");
  }
  function nameFor(box) {
    var h = box.closest("details"); if (h && h.querySelector(":scope > summary")) return sectionTitle(h.querySelector(":scope > summary"));
    var card = box.closest(".card, .calc, section, .panel") || box.parentElement, hd = card && card.querySelector("h2, h3, h4, b, strong");
    return hd ? cut(textOf(hd), 60) : "Score";
  }
  function addCalcCards() {   // Calculators tab: header holds the name and score, .calc-result the interpretation
    Array.prototype.forEach.call(doc.querySelectorAll(".calc-card > h3"), function (h) {
      if (h.querySelector("." + CLS)) return;
      var card = h.parentElement, sc = h.querySelector(".calc-score");
      var name = sq(Array.prototype.filter.call(h.childNodes, function (n) { return n.nodeType === 3; }).map(function (n) { return n.textContent; }).join(" ")) || cut(textOf(h).replace(textOf(sc || h), ""), 60);
      h.appendChild(mkBtn("Add this score to today's Daily Note", function () {
        var res = card.querySelector(".calc-result"), score = sc ? textOf(sc) : "";
        return calcLine(name, [score, res ? textOf(res) : ""].filter(function (x) { return x && x !== "–"; }).join(" – ") || "no score yet", card);
      }, "calculator: " + name));
    });
  }
  function addResultBoxes() {
    var sel = ".flag:has(.score), .calc-result, [id$='Out']:not([id*='handout' i]), [id$='out']:not([id*='handout' i])";
    var boxes; try { boxes = doc.querySelectorAll(sel); } catch (e) { boxes = doc.querySelectorAll(".calc-result, [id$='Out']"); }
    Array.prototype.forEach.call(boxes, function (box) {
      if (box.closest(".calc-card") || box.querySelector("." + CLS) || box.getAttribute("data-ht-dn") === "off") return;
      var inner = box.matches(".flag, .calc-result") ? box : box.querySelector(".flag") || box;
      var t = textOf(inner); if (t.length < 4 || t.length > 400 || !/\d/.test(t) || !SCORE_RX.test(t)) return;
      var holder = inner;
      holder.appendChild(mkBtn("Add this result to today's Daily Note", function () {
        var tt = textOf(holder), scope = holder.closest(".card, .calc, details, section") || holder.parentElement;
        return calcLine(nameFor(holder), tt, scope);
      }, "calculator: " + nameFor(holder)));
    });
  }

  /* ---- individual Tests items and Treat rows / options ---- */
  var TESTS_ROW = /^tests?$/i, TREAT_LAB = /^treat(?:ment)?\b/i, TESTS_HEAD = /^tests?\b/i, HEAD_SKIP = /\b(?:length|duration|history|goals?|failure|response|options? by)\b/i;
  var ICON = "ht-it";
  var itemCss = "." + CLS + "." + ICON + "{margin-left:5px;padding:0 6px;font-size:10.5px}" +
    ".ht-treat-row>td,.ht-treat-row>th{background:rgba(249,115,22,.12)!important}.ht-treat-row>:first-child{box-shadow:inset 3px 0 0 #f97316}" +
    ".ht-treat-row>:first-child,.ht-treat-lab{color:#c2410c!important;font-weight:700}" +
    "details.ht-treat-card{border-left:3px solid #f97316!important;background-image:linear-gradient(rgba(249,115,22,.07),rgba(249,115,22,.07))}details.ht-treat-card>summary{color:#c2410c}" +
    "li.ht-treat-li{background:rgba(249,115,22,.12);box-shadow:inset 3px 0 0 #f97316;padding-left:8px;border-radius:3px}" +
    "." + CLS + ".ht-treat-btn{color:#9a3412;background:#ffedd5;border-color:#f97316}." + CLS + ".ht-treat-btn:hover{background:#fed7aa}." + CLS + ".ht-treat-btn.done{color:#166534;background:#dcfce7;border-color:#86efac}" +
    ".ht-dark .ht-treat-row>:first-child,.ht-dark .ht-treat-lab,.ht-dark details.ht-treat-card>summary{color:#fdba74!important}.ht-dark .ht-treat-row>td,.ht-dark .ht-treat-row>th{color:#fde8d3}" +
    ".ht-dark ." + CLS + ".ht-treat-btn{color:#fdba74;background:rgba(249,115,22,.16);border-color:#f97316}.ht-dark ." + CLS + ".ht-treat-btn:hover{background:rgba(249,115,22,.3)}.ht-dark ." + CLS + ".ht-treat-btn.done{color:#86efac;background:rgba(34,197,94,.16);border-color:#4ade80}" +
    ".ht-dark li.ht-treat-li{background:rgba(249,115,22,.14)}";
  st.textContent += itemCss;
  function detectDark() {   // the page's own background behind the Treat rows decides the orange shades: light orange text on dark, deep orange on light
    try {
      var el = doc.querySelector(".ht-treat-row, .ht-treat-li, details.ht-treat-card") || doc.body, dark = null;
      for (var n = el; n && dark === null; n = n.parentElement) {
        var m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/.exec(root.getComputedStyle(n).backgroundColor);
        if (m && !(m[4] != null && +m[4] < 0.5)) dark = (0.2126 * m[1] + 0.7152 * m[2] + 0.0722 * m[3]) < 110;
      }
      doc.documentElement.classList.toggle("ht-dark", !!dark);
    } catch (e) {}
  }
  function ctxTitle(el) {
    var d = el.closest("details"), sm = d && d.querySelector(":scope > summary"); if (sm) return sectionTitle(sm);
    var card = el.closest(".card, section, .panel, article"), h = card && card.querySelector("h2, h3"); return h ? cut(textOf(h), 80) : "";
  }
  var line = function (ctx, what, text) { return (ctx ? ctx + " – " : "") + what + ": " + cut(text, 400); };
  function itemBtn(treat, title, getText, source) {
    var b = mkBtn(title, getText, source); b.textContent = "+ Note"; b.classList.add(ICON); if (treat) b.classList.add("ht-treat-btn"); return b;
  }
  // boundaries between separate therapies in one text: sentence ends, and ";" before a new "drug 10 mg" phrase (not "; repeat if ...")
  function optionSpans(t) {
    var segs = [], start = 0, re = /(?<=[.!?])\s+(?=[A-Z0-9])|;\s+(?=[A-Za-z][\w\/-]*(?:\s\([^)]*\))?\s+\d)/g, m, STOP = /^(?:then|repeat|max|or|and|plus|may|if|until|after|with|use|up|also|do|avoid|check)$/i;
    while ((m = re.exec(t))) {
      var before = t.slice(Math.max(0, m.index - 6), m.index + 1);
      if (m[0].charAt(0) !== ";" && /(?:e\.g|i\.e|vs|approx|etc|Dr)\.$/.test(before)) continue;
      if (m[0].charAt(0) === ";" && STOP.test((t.slice(m.index + m[0].length).match(/^[A-Za-z]+/) || [""])[0])) continue;
      var end = m[0].charAt(0) === ";" ? m.index + 1 : m.index; segs.push([start, end]); start = m.index + m[0].length;
    }
    segs.push([start, t.length]);
    var out = []; segs.forEach(function (g) { if (t.slice(g[0], g[1]).trim().length < 12 && out.length) out[out.length - 1][1] = g[1]; else out.push(g); });
    return out;
  }
  function insertAt(cell, offset, btn) {
    var w = doc.createTreeWalker(cell, 4), n, acc = 0;
    while ((n = w.nextNode())) {
      var len = n.nodeValue.length; if (acc + len >= offset) { var rest = n.splitText(offset - acc); rest.parentNode.insertBefore(btn, rest); return true; } acc += len;
    }
    return false;
  }
  function addItemButtons() {
    // 1. table rows: "Tests | <ul>..." and "Treat: 2. Shift K | therapies"
    Array.prototype.forEach.call(doc.querySelectorAll("tr"), function (tr) {
      if (tr.getAttribute("data-ht-it") || tr.closest("[data-ht-dn=off]")) return;
      var cells = tr.children; if (cells.length < 2 || !tr.querySelector(":scope > td")) return;
      var lab = sq(textOf(cells[0])), isTests = TESTS_ROW.test(lab), isTreat = TREAT_LAB.test(lab); if (!isTests && !isTreat) return;
      var body = cells[1]; if (!sq(textOf(body))) return;
      tr.setAttribute("data-ht-it", "1"); var ctx = ctxTitle(tr), src = tool + ": " + (ctx || lab);
      if (isTests) {
        var lis = body.querySelectorAll("li"), items = lis.length ? Array.prototype.slice.call(lis) : [body];
        items.forEach(function (li) { if (li.querySelector("." + CLS)) return; var b = itemBtn(false, "Add only this test to today's Daily Note", function () { return line(ctx, "Test", textOf(li)); }, src); li.appendChild(b); });
        return;
      }
      tr.classList.add("ht-treat-row");
      var what = "Treat" + (lab.replace(TREAT_LAB, "").replace(/^[:\s]+/, "") ? " " + lab.replace(TREAT_LAB, "").replace(/^[:\s]+/, "") : ""), full = sq(textOf(body));
      cells[0].appendChild(itemBtn(true, "Add this whole Treat row to today's Daily Note", function () { return line(ctx, what, textOf(body)); }, src));
      if (body.querySelector("li, table, button, input, select")) return;
      var spans = optionSpans(body.textContent); if (spans.length < 2) return;
      var txt = body.textContent;
      spans.slice().reverse().forEach(function (g) {
        var piece = sq(txt.slice(g[0], g[1])); if (!piece) return;
        insertAt(body, g[1], itemBtn(true, "Add only this treatment option to today's Daily Note", function () { return line(ctx, what, piece); }, src));
      });
    });
    // 2. collapsible cards and headings named Tests / Treat...: every list item inside gets its own button
    var heads = Array.prototype.slice.call(doc.querySelectorAll("details > summary")).concat(Array.prototype.slice.call(doc.querySelectorAll("h2, h3, h4, .lab")));
    heads.forEach(function (h) {
      if (h.getAttribute("data-ht-it") || h.closest("[data-ht-dn=off]")) return;
      var lab = sq(textOf(h)), isSum = h.tagName === "SUMMARY", isTreat = TREAT_LAB.test(lab), isTests = TESTS_HEAD.test(lab); if (!isTreat && !isTests) return;
      if (!isSum && HEAD_SKIP.test(lab)) return;
      var lis = [];
      if (isSum) lis = Array.prototype.slice.call(h.parentElement.querySelectorAll("li"));
      else { var n = h.nextElementSibling; while (n && !/^H[1-6]$/.test(n.tagName) && !n.classList.contains("lab")) { lis = lis.concat(n.matches("li") ? [n] : Array.prototype.slice.call(n.querySelectorAll("li"))); n = n.nextElementSibling; } }
      lis = lis.filter(function (li) { return !li.querySelector("." + CLS) && !li.closest("[data-ht-dn=off]") && sq(textOf(li)).length > 3; });
      if (!lis.length) return;
      h.setAttribute("data-ht-it", "1"); var ctx = isSum ? "" : ctxTitle(h), hd = isSum ? sectionTitle(h) : lab, src = tool + ": " + (ctx || hd);
      if (isTreat) { if (isSum) h.parentElement.classList.add("ht-treat-card"); else h.classList.add("ht-treat-lab"); }
      lis.forEach(function (li) {
        if (isTreat) li.classList.add("ht-treat-li");
        li.appendChild(itemBtn(isTreat, isTreat ? "Add only this treatment to today's Daily Note" : "Add only this test to today's Daily Note", function () { return line(isSum ? ctxTitle(h.parentElement.parentElement || h) : ctx, isTreat ? "Treat" : "Test", textOf(li)); }, src));
      });
    });
  }

  function run() { try { addSections(); addCalcCards(); addResultBoxes(); addItemButtons(); detectDark(); } catch (e) { if (root.console) console.warn("HTDailyNoteBtn", e); } }
  var tm = null;
  new root.MutationObserver(function (muts) {
    if (muts.every(function (x) { return x.target && x.target.closest && x.target.closest("." + CLS); })) return;
    clearTimeout(tm); tm = setTimeout(run, 300);   // tools redraw their results; put the buttons back
  }).observe(doc.body, { childList: true, subtree: true, characterData: true });
  run();
  root.HTDailyNoteBtn = { run: run, send: send, calcLine: calcLine };
})(typeof window !== "undefined" ? window : globalThis);
