/* "+ Daily Note" buttons inside the tool pages (window.HTDailyNoteBtn). Classic script, injected into every tool iframe by the shell
   (js/deeplink.js attach), so no tool page is edited. It adds a small button to
   - every collapsible guideline / emergency section header (<details><summary>): title + key action bullets as plain note lines
   - every calculator / risk-score result box: "Calculator: score - interpretation [criteria: ...]" on one line
   A click posts { type: "HT_APPEND_DAILY_NOTE", text, source } to the shell (same origin), which appends it to the open patient's Today's note.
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

  function run() { try { addSections(); addCalcCards(); addResultBoxes(); } catch (e) { if (root.console) console.warn("HTDailyNoteBtn", e); } }
  var tm = null;
  new root.MutationObserver(function (muts) {
    if (muts.every(function (x) { return x.target && x.target.closest && x.target.closest("." + CLS); })) return;
    clearTimeout(tm); tm = setTimeout(run, 300);   // tools redraw their results; put the buttons back
  }).observe(doc.body, { childList: true, subtree: true, characterData: true });
  run();
  root.HTDailyNoteBtn = { run: run, send: send, calcLine: calcLine };
})(typeof window !== "undefined" ? window : globalThis);
