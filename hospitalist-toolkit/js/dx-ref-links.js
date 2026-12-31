/* Personal OneNote / web reference links on each Dx Plan card (window.DxRefLinks + module.exports; used by tools/dxplan/app.js).
   localStorage "tk_dxplan_reflinks_v1" = { "<dxId>": [{ id, label, url }] }. Only https:, http: and onenote: links are kept or drawn.
   mount(el, dxId) draws the section. */
(function (root) {
  "use strict";
  var KEY = "tk_dxplan_reflinks_v1", MAX_URL = 2000;
  var ICON = '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/></svg>';

  /* -> the link to keep, or "". "Copy Link to Page" in OneNote gives a web line and a onenote: line: the desktop one wins. */
  function cleanUrl(raw) {
    var s = String(raw == null ? "" : raw).trim(), at = s.search(/onenote:/i);
    if (at > 0 && /^https?:\/\//i.test(s) && /\s*onenote:/i.test(s.slice(at - 2))) s = s.slice(at);
    s = s.split(/[\r\n]+/)[0].trim();
    if (!s || s.length > MAX_URL) return "";
    if (/^onenote:/i.test(s)) return s.length > 8 ? s : "";
    if (!/^https?:\/\/[^\s\/]/i.test(s)) return "";
    try { var u = new root.URL(s); return u.protocol === "https:" || u.protocol === "http:" ? u.href : ""; } catch (e) { return ""; }
  }
  var isOneNote = function (url) { return /^onenote:/i.test(url); };

  function readAll() {
    try { var o = JSON.parse(root.localStorage.getItem(KEY) || "{}"); return o && typeof o === "object" && !Array.isArray(o) ? o : {}; } catch (e) { return {}; }
  }
  function list(dxId) { return [].concat(readAll()[dxId] || []).filter(function (x) { return x && x.id && cleanUrl(x.url); }); }
  function write(dxId, links) {
    var all = readAll(); if (links.length) all[dxId] = links; else delete all[dxId];
    try { root.localStorage.setItem(KEY, JSON.stringify(all)); return true; } catch (e) { return false; }
  }
  /* -> "" when saved, else why not */
  function add(dxId, label, url) {
    var u = cleanUrl(url);
    if (!u) return "Use a link that starts with https://, http:// or onenote:";
    var name = String(label || "").replace(/\s+/g, " ").trim().slice(0, 100) || (isOneNote(u) ? "OneNote page" : u.replace(/^https?:\/\/(?:www\.)?/i, "").split(/[\/?#]/)[0]);
    var links = list(dxId);
    links.push({ id: "ln-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7), label: name, url: u });
    return write(dxId, links) ? "" : "Could not save: browser storage is full or blocked.";
  }
  function remove(dxId, id) { return write(dxId, list(dxId).filter(function (x) { return x.id !== id; })); }

  /* ---------- UI ---------- */
  var CSS = "details.dxl{border:1px solid var(--line,#dde3ea);border-radius:8px;padding:0 10px;margin:6px 0}.dxl>summary{cursor:pointer;font-weight:600;padding:6px 0}" +
    ".dxl .dxl-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:8px}.dxl .dxl-row:empty,.dxl form[hidden]{display:none}" +
    ".dxl .dxl-chip{display:inline-flex;align-items:center;max-width:100%;border:1px solid var(--line,#dde3ea);border-radius:999px;font-size:13px}" +
    ".dxl .dxl-chip a{display:inline-flex;align-items:center;gap:5px;padding:3px 4px 3px 10px;color:inherit;text-decoration:none;overflow-wrap:anywhere}.dxl .dxl-chip svg{flex:none;opacity:.6}" +
    ".dxl .dxl-chip button{border:0;background:transparent;color:inherit;cursor:pointer;padding:3px 9px;font-size:14px;opacity:.7}" +
    ".dxl input{flex:1 1 180px;min-width:0;box-sizing:border-box;padding:4px 7px;font:inherit;font-size:13px;border:1px solid var(--line,#dde3ea);border-radius:6px;background:transparent;color:inherit}" +
    ".dxl .dxl-btn{border:1px solid var(--line,#dde3ea);background:var(--card,#fff);color:inherit;border-radius:6px;padding:4px 11px;cursor:pointer;font-size:13px}" +
    ".dxl .dxl-warn{color:#b45309;font-size:12.5px;margin-bottom:6px}.dxl .dxl-warn:empty{display:none}.dxl .dxl-note{font-size:12px;opacity:.65}";
  var openBy = {}, drafts = {};   // section open state and a half-typed link, kept when the cards are redrawn
  function el(tag, cls, text) { var n = root.document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; }
  function mount(host, dxId) {
    var doc = root.document;
    if (!doc.getElementById("dxlCss")) { var st = el("style"); st.id = "dxlCss"; st.textContent = CSS; doc.head.appendChild(st); }
    var box = el("details", "dxl"), sum = el("summary"), chips = el("div", "dxl-row"), bar = el("div", "dxl-row"), more = el("button", "dxl-btn", "+ Add Link"),
      form = el("form"), row = el("div", "dxl-row"), label = el("input"), url = el("input"), save = el("button", "dxl-btn", "Save"), cancel = el("button", "dxl-btn", "Cancel"), warn = el("div", "dxl-warn");
    box.open = !!openBy[dxId]; box.ontoggle = function () { openBy[dxId] = box.open; };
    more.type = cancel.type = "button"; save.type = "submit"; label.type = url.type = "text"; label.maxLength = 100;
    label.placeholder = "Label, e.g. Amantadine notes (OneNote)"; label.setAttribute("aria-label", "Link label");
    url.placeholder = "onenote:… or https://…"; url.setAttribute("aria-label", "Link URL"); url.autocomplete = "off"; warn.setAttribute("role", "status");
    bar.appendChild(more); bar.appendChild(el("span", "dxl-note", "No patient identifiers in labels or links."));
    [label, url, save, cancel].forEach(function (n) { row.appendChild(n); });
    form.appendChild(row); form.appendChild(warn);
    [sum, chips, bar, form].forEach(function (n) { box.appendChild(n); });
    host.textContent = ""; host.appendChild(box);

    function draw() {
      var links = list(dxId);
      sum.textContent = "Reference / OneNote Links (" + links.length + ")";
      chips.textContent = "";
      links.forEach(function (x) {
        var chip = el("span", "dxl-chip"), a = el("a", "", x.label), del = el("button", "", "×");
        a.setAttribute("href", cleanUrl(x.url)); a.title = x.url; a.insertAdjacentHTML("beforeend", ICON);
        if (!isOneNote(x.url)) { a.target = "_blank"; a.rel = "noopener noreferrer"; }   // onenote: goes straight to the app, so no empty tab is left
        del.type = "button"; del.title = "Delete link"; del.setAttribute("aria-label", "Delete link " + x.label);
        del.onclick = function () {
          if (!root.confirm("Delete the link \"" + x.label + "\"?")) return;
          if (!remove(dxId, x.id)) warn.textContent = "Could not delete: browser storage is blocked.";
          draw();
        };
        chip.appendChild(a); chip.appendChild(del); chips.appendChild(chip);
      });
    }
    function show(on) {
      form.hidden = !on; bar.hidden = on; warn.textContent = "";
      if (on) { var d = drafts[dxId] || (drafts[dxId] = { label: "", url: "" }); label.value = d.label; url.value = d.url; }
      else delete drafts[dxId];
    }
    more.onclick = function () { show(true); label.focus(); };
    cancel.onclick = function () { show(false); };
    label.oninput = url.oninput = function () { drafts[dxId] = { label: label.value, url: url.value }; };
    /* a text box would run OneNote's two copied lines together, so take the wanted one here */
    url.onpaste = function (e) {
      var t = (e.clipboardData && e.clipboardData.getData("text")) || "";
      if (!/[\r\n]/.test(t.trim())) return;
      var u = cleanUrl(t); if (!u) return;
      e.preventDefault(); url.value = u; url.oninput();
    };
    form.onsubmit = function (e) {
      e.preventDefault();
      var problem = add(dxId, label.value, url.value);
      if (problem) { warn.textContent = problem; url.focus(); return; }
      show(false); draw();
    };
    show(dxId in drafts); draw();
  }

  var api = { KEY: KEY, cleanUrl: cleanUrl, list: list, add: add, remove: remove, mount: mount };
  root.DxRefLinks = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
