/* Work Notes / QI & Workflow Log - a slide-over drawer in the toolkit shell (opens over any tab, never reloads the patient screen).
   Classic script: window.WorkNotes + module.exports (pure helpers, for Node tests). No patient data is read or copied in here:
   entries hold only what you type. Stored in localStorage "hospitalist_toolkit_work_notes_v1". */
(function (root) {
  "use strict";
  var KEY = "hospitalist_toolkit_work_notes_v1";
  var CATS = ["Improvement / QI", "Question", "Workflow Concern", "Bug / Toolkit Idea"];
  var STATUSES = ["Open", "In Progress", "Done"];

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function stamp(d) { d = d || new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()); }
  function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function makeEntry(text, cat, status, d) {
    return { id: newId(), created: stamp(d), cat: CATS.indexOf(cat) >= 0 ? cat : CATS[0], status: STATUSES.indexOf(status) >= 0 ? status : "Open", text: String(text || "").trim() };
  }
  /* accept a backup (array or {entries:[...]}); keep only well-formed rows, drop ids already present */
  function normalizeImport(data, existing) {
    var rows = Array.isArray(data) ? data : (data && Array.isArray(data.entries) ? data.entries : null);
    if (!rows) return null;
    var have = {}; (existing || []).forEach(function (e) { have[e.id] = 1; });
    var out = [];
    rows.forEach(function (r) {
      if (!r || typeof r.text !== "string" || !r.text.trim()) return;
      var id = typeof r.id === "string" && r.id ? r.id : newId();
      if (have[id]) return;
      have[id] = 1;
      out.push({ id: id, created: /^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(r.created || "") ? r.created : stamp(),
        cat: CATS.indexOf(r.cat) >= 0 ? r.cat : CATS[0], status: STATUSES.indexOf(r.status) >= 0 ? r.status : "Open", text: r.text.trim() });
    });
    return out;
  }
  function sorted(list) { return list.slice().sort(function (a, b) { return a.created < b.created ? 1 : a.created > b.created ? -1 : (a.id < b.id ? 1 : -1); }); }
  function activeCount(list) { return list.filter(function (e) { return e.status !== "Done"; }).length; }
  function filterList(list, filter, q) {
    q = (q || "").trim().toLowerCase();
    return sorted(list).filter(function (e) {
      if (filter === "Open" && e.status === "Done") return false;
      if (CATS.indexOf(filter) >= 0 && e.cat !== filter) return false;
      return !q || (e.text + " " + e.cat + " " + e.status + " " + e.created).toLowerCase().indexOf(q) >= 0;
    });
  }
  function toMarkdown(list) {
    var rows = sorted(list);
    if (!rows.length) return "# Work Notes / QI & Workflow Log\n\n_No entries._\n";
    var out = ["# Work Notes / QI & Workflow Log", "", "_Exported " + stamp() + " - " + rows.length + " entries, " + activeCount(rows) + " not done_", ""];
    CATS.forEach(function (c) {
      var g = rows.filter(function (e) { return e.cat === c; });
      if (!g.length) return;
      out.push("## " + c, "");
      g.forEach(function (e) {
        var lines = e.text.split("\n");
        out.push("- [" + (e.status === "Done" ? "x" : " ") + "] **" + e.created + "** (" + e.status + ") " + lines[0]);
        lines.slice(1).forEach(function (l) { out.push("  " + l); });
      });
      out.push("");
    });
    return out.join("\n");
  }
  var api = { KEY: KEY, CATS: CATS, STATUSES: STATUSES, stamp: stamp, makeEntry: makeEntry, normalizeImport: normalizeImport, filterList: filterList, activeCount: activeCount, toMarkdown: toMarkdown };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.WorkNotes = api;
  if (typeof document === "undefined") return;

  /* ---------------- storage ---------------- */
  function load() { try { var v = JSON.parse(localStorage.getItem(KEY) || "[]"); return normalizeImport(v, []) || []; } catch (e) { return []; } }
  var entries = load(), filter = "All", query = "", editId = null, formCat = CATS[0], open = false;
  function save() { try { localStorage.setItem(KEY, JSON.stringify(entries)); } catch (e) { toast("Could not save (browser storage full or blocked)"); } badge(); }

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  var $ = function (id) { return document.getElementById(id); };

  /* ---------------- DOM ---------------- */
  var css = document.createElement("style");
  css.textContent =
    "#wnBtn{background:rgba(255,255,255,.16);color:#fff;border:1px solid rgba(255,255,255,.45);border-radius:6px;padding:3px 10px;font:inherit;font-size:12.5px;cursor:pointer;white-space:nowrap}" +
    "#wnBtn:hover,#wnBtn[aria-expanded=true]{background:rgba(255,255,255,.3)}" +
    "#wnBtn .wn-n{display:inline-block;min-width:18px;padding:0 5px;margin-left:4px;border-radius:9px;background:#f0b429;color:#1d2433;font-weight:700;font-size:11px;text-align:center}" +
    "#wnBtn .wn-n[hidden]{display:none}" +
    ".wn-right{display:flex;align-items:center;gap:12px;flex-wrap:wrap}" +
    "#wnDrawer{position:fixed;top:0;right:0;bottom:0;width:min(440px,100vw);z-index:60;background:#fff;color:#1f2933;border-left:1px solid #dde3ea;box-shadow:-8px 0 24px rgba(0,0,0,.18);display:flex;flex-direction:column;font:14px/1.4 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;transform:translateX(105%);transition:transform .18s;visibility:hidden}" +
    "#wnDrawer.on{transform:none;visibility:visible}" +
    "#wnDrawer *{box-sizing:border-box}" +
    ".wn-h{display:flex;align-items:center;gap:8px;padding:10px 12px;background:#1d2433;color:#fff}.wn-h b{flex:1;font-size:14px}" +
    ".wn-h button{background:transparent;border:0;color:#fff;font-size:20px;cursor:pointer;line-height:1}" +
    ".wn-body{flex:1;overflow:auto;padding:10px 12px}" +
    ".wn-warn{font-size:11.5px;color:#6b7785;margin:0 0 8px}" +
    ".wn-pills{display:flex;flex-wrap:wrap;gap:5px;margin:4px 0}" +
    ".wn-pill{font:inherit;font-size:12px;padding:2px 9px;border-radius:13px;border:1px solid #dde3ea;background:#fff;color:#1f2933;cursor:pointer}" +
    ".wn-pill.on{background:#0b6bcb;border-color:#0b6bcb;color:#fff}" +
    "#wnDrawer textarea,#wnDrawer input[type=search],#wnDrawer select{font:inherit;font-size:13px;width:100%;padding:6px 8px;border:1px solid #c5ccd6;border-radius:6px}" +
    "#wnDrawer textarea{min-height:70px;resize:vertical}" +
    ".wn-row{display:flex;gap:6px;align-items:center;margin:6px 0}.wn-row select{width:auto}" +
    ".wn-btn{font:inherit;font-size:12.5px;padding:5px 11px;border-radius:6px;border:1px solid #0b6bcb;background:#0b6bcb;color:#fff;cursor:pointer}" +
    ".wn-btn.sec{background:#fff;color:#0b6bcb}.wn-btn.sm{padding:2px 8px;font-size:12px}.wn-btn.del{border-color:#b42318;color:#b42318;background:#fff}" +
    ".wn-form{border-bottom:1px solid #dde3ea;padding-bottom:8px;margin-bottom:8px}" +
    ".wn-item{border:1px solid #dde3ea;border-radius:8px;padding:7px 9px;margin:7px 0}" +
    ".wn-item.done .wn-t{text-decoration:line-through;color:#6b7785}.wn-item.done{background:#f5f7fa}" +
    ".wn-meta{display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:11.5px;color:#6b7785}" +
    ".wn-tag{padding:0 7px;border-radius:9px;background:#eaf2fc;color:#0b4f99;font-weight:600}.wn-tag.s{background:#eef0f3;color:#3b4552}.wn-tag.s.ip{background:#fff3d6;color:#7a5200}.wn-tag.s.dn{background:#e7f5ee;color:#1f7a4d}" +
    ".wn-t{white-space:pre-wrap;word-break:break-word;margin:4px 0}" +
    ".wn-acts{display:flex;gap:6px;margin-top:4px}.wn-empty{color:#6b7785;font-size:13px;padding:10px 0}" +
    ".wn-foot{border-top:1px solid #dde3ea;padding:8px 12px;display:flex;flex-wrap:wrap;gap:6px}" +
    "#wnToast{position:fixed;right:16px;bottom:16px;z-index:70;background:#1d2433;color:#fff;padding:7px 14px;border-radius:8px;font-size:13px;opacity:0;transition:opacity .2s;pointer-events:none}#wnToast.on{opacity:1}" +
    "html.pocket #wnBtn{padding:3px 8px}";
  document.head.appendChild(css);

  var drawer = document.createElement("aside");
  drawer.id = "wnDrawer"; drawer.setAttribute("role", "dialog"); drawer.setAttribute("aria-label", "Work Notes, QI and Workflow Log");
  drawer.innerHTML =
    '<div class="wn-h"><b>💡 Work Notes / QI &amp; Workflow Log</b><button id="wnClose" aria-label="Close" title="Close (Esc)">×</button></div>' +
    '<div class="wn-body">' +
      '<p class="wn-warn">Saved only in this browser. Nothing is pulled from the chart: do not type patient names, MRNs or DOBs.</p>' +
      '<div class="wn-form"><div class="wn-pills" id="wnCatPills"></div>' +
        '<textarea id="wnText" placeholder="Jot a question, concern or idea…  (Ctrl/Cmd+Enter to save)"></textarea>' +
        '<div class="wn-row"><label for="wnStatus">Status</label><select id="wnStatus">' + STATUSES.map(function (s) { return "<option>" + s + "</option>"; }).join("") + '</select><span style="flex:1"></span><button class="wn-btn" id="wnAdd">Add</button></div></div>' +
      '<div class="wn-pills" id="wnFilters"></div>' +
      '<input type="search" id="wnSearch" placeholder="Search notes…" aria-label="Search notes">' +
      '<div id="wnList"></div>' +
    '</div>' +
    '<div class="wn-foot"><button class="wn-btn sec sm" id="wnCopy">Copy All (Markdown)</button><button class="wn-btn sec sm" id="wnMd">Download .md</button><button class="wn-btn sec sm" id="wnJson">Download .json</button><button class="wn-btn sec sm" id="wnImp">Import JSON</button><input type="file" id="wnFile" accept=".json,application/json" hidden></div>';
  var toastEl = document.createElement("div"); toastEl.id = "wnToast";

  function toast(msg) { toastEl.textContent = msg; toastEl.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(function () { toastEl.classList.remove("on"); }, 1800); }

  var btn = document.createElement("button");
  btn.id = "wnBtn"; btn.type = "button"; btn.setAttribute("aria-expanded", "false"); btn.title = "Work notes, QI and workflow ideas (stay on this patient)";
  btn.innerHTML = '💡 QI &amp; Notes<span class="wn-n" id="wnN" hidden>0</span>';
  function badge() { var n = activeCount(entries), el = $("wnN"); if (el) { el.textContent = n; el.hidden = !n; } }

  function pill(label, on, attr) { return '<button type="button" class="wn-pill' + (on ? " on" : "") + '" ' + attr + '="' + esc(label) + '">' + esc(label) + "</button>"; }
  function renderForm() { $("wnCatPills").innerHTML = CATS.map(function (c) { return pill(c, c === formCat, "data-cat"); }).join(""); }
  function renderFilters() { $("wnFilters").innerHTML = ["All", "Open"].concat(CATS).map(function (f) { return pill(f, f === filter, "data-f"); }).join(""); }

  function itemHtml(e) {
    var sc = e.status === "Done" ? " dn" : e.status === "In Progress" ? " ip" : "";
    if (e.id === editId) {
      return '<div class="wn-item" data-id="' + e.id + '"><textarea data-edit>' + esc(e.text) + '</textarea><div class="wn-row"><select data-ecat>' +
        CATS.map(function (c) { return "<option" + (c === e.cat ? " selected" : "") + ">" + esc(c) + "</option>"; }).join("") + '</select><select data-estat>' +
        STATUSES.map(function (s) { return "<option" + (s === e.status ? " selected" : "") + ">" + s + "</option>"; }).join("") +
        '</select></div><div class="wn-acts"><button class="wn-btn sm" data-act="save">Save</button><button class="wn-btn sec sm" data-act="cancel">Cancel</button></div></div>';
    }
    return '<div class="wn-item' + (e.status === "Done" ? " done" : "") + '" data-id="' + e.id + '"><div class="wn-meta"><span>' + e.created + '</span><span class="wn-tag">' + esc(e.cat) + '</span><span class="wn-tag s' + sc + '">' + e.status + '</span></div>' +
      '<div class="wn-t">' + esc(e.text) + '</div><div class="wn-acts"><button class="wn-btn sec sm" data-act="toggle">' + (e.status === "Done" ? "Reopen" : "Mark done") + '</button><button class="wn-btn sec sm" data-act="edit">Edit</button><button class="wn-btn del sm" data-act="del">Delete</button></div></div>';
  }
  function renderList() {
    var rows = filterList(entries, filter, query);
    $("wnList").innerHTML = rows.length ? rows.map(itemHtml).join("") : '<div class="wn-empty">' + (entries.length ? "No notes match this filter." : "No notes yet. Add your first one above.") + "</div>";
  }
  function renderAll() { renderForm(); renderFilters(); renderList(); badge(); }

  function add() {
    var ta = $("wnText"), t = ta.value.trim();
    if (!t) { ta.focus(); return; }
    entries.push(makeEntry(t, formCat, $("wnStatus").value));
    save(); ta.value = ""; $("wnStatus").value = "Open"; renderList(); ta.focus(); toast("Saved");
  }
  function download(name, text, type) {
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: type })); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }
  function copy(text) {
    var done = function () { toast("Copied as Markdown"); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
    function fallback() { var t = document.createElement("textarea"); t.value = text; document.body.appendChild(t); t.select(); try { document.execCommand("copy"); done(); } catch (e) { toast("Copy failed"); } t.remove(); }
  }

  function setOpen(v) {
    open = v; drawer.classList.toggle("on", v); btn.setAttribute("aria-expanded", v ? "true" : "false");
    if (v) { entries = load(); renderAll(); setTimeout(function () { $("wnText").focus(); }, 60); } else if (btn.isConnected) btn.focus();
  }

  function init() {
    var top = document.querySelector("header .top"), pt = $("patient");
    document.body.appendChild(drawer); document.body.appendChild(toastEl);
    if (top) {
      var wrap = document.createElement("div"); wrap.className = "wn-right";
      wrap.appendChild(btn); if (pt) wrap.appendChild(pt); top.appendChild(wrap);
    } else { btn.style.cssText = "position:fixed;top:8px;right:8px;z-index:55"; document.body.appendChild(btn); }
    badge();
    btn.onclick = function () { setOpen(!open); };
    $("wnClose").onclick = function () { setOpen(false); };
    document.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && open) setOpen(false); });
    $("wnAdd").onclick = add;
    $("wnText").addEventListener("keydown", function (ev) { if (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); add(); } });
    $("wnCatPills").onclick = function (ev) { var c = ev.target.getAttribute && ev.target.getAttribute("data-cat"); if (c) { formCat = c; renderForm(); } };
    $("wnFilters").onclick = function (ev) { var f = ev.target.getAttribute && ev.target.getAttribute("data-f"); if (f) { filter = f; renderFilters(); renderList(); } };
    $("wnSearch").oninput = function () { query = this.value; renderList(); };
    $("wnList").onclick = function (ev) {
      var b = ev.target.closest && ev.target.closest("[data-act]"); if (!b) return;
      var card = b.closest(".wn-item"), e = entries.filter(function (x) { return x.id === card.getAttribute("data-id"); })[0]; if (!e) return;
      var act = b.getAttribute("data-act");
      if (act === "toggle") { e.status = e.status === "Done" ? "Open" : "Done"; save(); renderList(); }
      else if (act === "edit") { editId = e.id; renderList(); var t = $("wnList").querySelector("[data-edit]"); if (t) t.focus(); }
      else if (act === "cancel") { editId = null; renderList(); }
      else if (act === "save") {
        var txt = card.querySelector("[data-edit]").value.trim();
        if (!txt) { toast("A note cannot be empty"); return; }
        e.text = txt; e.cat = card.querySelector("[data-ecat]").value; e.status = card.querySelector("[data-estat]").value;
        editId = null; save(); renderList(); toast("Updated");
      }
      else if (act === "del") { if (confirm("Delete this note? This cannot be undone.")) { entries = entries.filter(function (x) { return x !== e; }); save(); renderList(); } }
    };
    $("wnList").addEventListener("keydown", function (ev) { if (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey) && ev.target.hasAttribute("data-edit")) { ev.preventDefault(); ev.target.closest(".wn-item").querySelector('[data-act="save"]').click(); } });
    $("wnCopy").onclick = function () { copy(toMarkdown(entries)); };
    $("wnMd").onclick = function () { download("work-notes-" + stamp().slice(0, 10) + ".md", toMarkdown(entries), "text/markdown"); };
    $("wnJson").onclick = function () { download("work-notes-" + stamp().slice(0, 10) + ".json", JSON.stringify({ version: 1, exported: stamp(), entries: entries }, null, 2), "application/json"); };
    $("wnImp").onclick = function () { $("wnFile").click(); };
    $("wnFile").onchange = function () {
      var f = this.files[0], inp = this; if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        var rows; try { rows = normalizeImport(JSON.parse(r.result), entries); } catch (e) { rows = null; }
        if (!rows) toast("That file is not a work-notes backup");
        else { entries = entries.concat(rows); save(); renderAll(); toast("Imported " + rows.length + " new note" + (rows.length === 1 ? "" : "s")); }
        inp.value = "";
      };
      r.readAsText(f);
    };
    window.addEventListener("storage", function (ev) { if (ev.key === KEY) { entries = load(); if (open) renderList(); badge(); } });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})(typeof window !== "undefined" ? window : globalThis);
