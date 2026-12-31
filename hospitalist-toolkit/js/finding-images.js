/* Reference pictures for the Incidental Findings modal (window.FindingImageAttachments; used by js/incidental-ui.js).
   One gallery per finding category (the card key: pancreas, renal, lung, ...), shared by every patient, so de-identified images only.
   Stored as compressed data URLs in IndexedDB "tk-incidental-images"; when IndexedDB is unavailable, in a size-capped localStorage key
   so pictures cannot use up the space the Rounding notebook needs.
   mount(el, categoryKey) draws the section; el.fia.add(files) adds picked or pasted files. */
(function (root) {
  "use strict";

  var DB = "tk-incidental-images", STORE = "images", LS_KEY = "tk-inc-images-v1", LS_MAX = 1500000, MAX_W = 1000, MAX_H = 4000, QUALITY = 0.75;
  var FULL = "Storage is full. Delete some attached images and try again.";

  /* ---------- storage ---------- */
  var dbp = null;
  function openDb() {
    if (!dbp) {
      dbp = new Promise(function (ok) {
        try {
          var r = root.indexedDB.open(DB, 1);
          r.onupgradeneeded = function () { r.result.createObjectStore(STORE, { keyPath: "id" }).createIndex("cat", "cat"); };
          r.onsuccess = function () { r.result.onversionchange = function () { r.result.close(); dbp = null; }; ok(r.result); };
          r.onerror = function () { ok(null); };
        } catch (e) { ok(null); }
      });
    }
    return dbp;
  }
  /* run one request in a transaction; settles when the transaction does, so a quota failure on commit is reported */
  function tx(db, mode, run) {
    return new Promise(function (ok, bad) {
      var t = db.transaction(STORE, mode), req = run(t.objectStore(STORE));
      t.oncomplete = function () { ok(req && req.result); };
      t.onabort = t.onerror = function () { bad(t.error || (req && req.error) || new Error("Storage failed")); };
    });
  }
  function lsRead() { try { return JSON.parse(root.localStorage.getItem(LS_KEY) || "[]"); } catch (e) { return []; } }
  function lsWrite(all, growing) {
    var s = JSON.stringify(all);
    if (growing && s.length > LS_MAX) { var full = new Error("full"); full.name = "QuotaExceededError"; throw full; }
    root.localStorage.setItem(LS_KEY, s);
  }
  function byAge(a, b) { return a.at - b.at || (a.id < b.id ? -1 : 1); }
  var store = {
    list: function (cat) {
      return openDb().then(function (db) {
        if (!db) return lsRead().filter(function (x) { return x.cat === cat; }).sort(byAge);
        return tx(db, "readonly", function (s) { return s.index("cat").getAll(cat); }).then(function (r) { return r.sort(byAge); });
      });
    },
    put: function (rec) {
      return openDb().then(function (db) {
        if (db) return tx(db, "readwrite", function (s) { return s.put(rec); });
        var all = lsRead(), i = all.map(function (x) { return x.id; }).indexOf(rec.id);
        if (i < 0) all.push(rec); else all[i] = rec;
        lsWrite(all, i < 0);
      });
    },
    remove: function (id) {
      return openDb().then(function (db) {
        if (db) return tx(db, "readwrite", function (s) { return s.delete(id); });
        lsWrite(lsRead().filter(function (x) { return x.id !== id; }), false);
      });
    }
  };
  function why(e) { return e && /quota/i.test(e.name + " " + e.message) ? FULL : "Could not save the image in this browser."; }

  /* ---------- compression ---------- */
  function fit(w, h) { var k = Math.min(1, MAX_W / w, MAX_H / h); return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) }; }
  function compress(file) {
    return new Promise(function (ok, bad) {
      var url = root.URL.createObjectURL(file), img = new root.Image();
      img.onload = function () {
        root.URL.revokeObjectURL(url);
        var d = fit(img.naturalWidth || MAX_W, img.naturalHeight || MAX_W), c = document.createElement("canvas"), g;
        c.width = d.w; c.height = d.h; g = c.getContext("2d");
        g.fillStyle = "#fff"; g.fillRect(0, 0, d.w, d.h);   // transparent diagrams stay readable as JPEG
        g.drawImage(img, 0, 0, d.w, d.h);
        var out = c.toDataURL("image/webp", QUALITY);
        if (out.indexOf("data:image/webp") !== 0) out = c.toDataURL("image/jpeg", QUALITY);
        ok(out);
      };
      img.onerror = function () { root.URL.revokeObjectURL(url); bad(new Error("decode")); };
      img.src = url;
    });
  }

  /* ---------- UI ---------- */
  var CSS = "#incBox .fia-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:8px}" +
    "#incBox .fia-note{font-size:12px;opacity:.65}" +
    "#incBox .fia-grid{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:8px}#incBox .fia-grid:empty{display:none}" +
    "#incBox .fia-item{width:120px;position:relative}" +
    "#incBox .fia-thumb{display:block;width:120px;height:90px;padding:0;border:1px solid var(--line,#dde3ea);border-radius:6px;background:#fff;cursor:zoom-in;overflow:hidden}" +
    "#incBox .fia-thumb img{width:100%;height:100%;object-fit:contain;display:block}" +
    "#incBox .fia-del{position:absolute;top:-7px;right:-7px;width:22px;height:22px;padding:0;line-height:20px;border:1px solid var(--line,#dde3ea);border-radius:50%;background:var(--card,#fff);color:inherit;cursor:pointer}" +
    "#incBox .fia-cap{width:100%;box-sizing:border-box;margin-top:4px;padding:2px 5px;font:inherit;font-size:12px;border:1px solid var(--line,#dde3ea);border-radius:5px;background:transparent;color:inherit}" +
    "#fiaLight{position:fixed;inset:0;z-index:2100;background:rgba(0,0,0,.85);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:20px;cursor:zoom-out;color:#fff;font-size:14px}" +
    "#fiaLight img{max-width:100%;max-height:calc(100% - 30px);background:#fff;cursor:default}";
  var seq = 0;
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; }
  function styles() { if (!document.getElementById("fiaCss")) { var s = el("style"); s.id = "fiaCss"; s.textContent = CSS; document.head.appendChild(s); } }

  function closeLightbox() { var o = document.getElementById("fiaLight"); if (o) o.remove(); root.removeEventListener("keydown", lightKey, true); }
  /* capture on window, so Esc closes only the picture and not the modal under it */
  function lightKey(e) { if (e.key === "Escape") { e.stopImmediatePropagation(); e.preventDefault(); closeLightbox(); } }
  function lightbox(rec) {
    closeLightbox();
    var o = el("div", "no-print"), img = el("img");
    o.id = "fiaLight"; o.setAttribute("role", "dialog"); o.setAttribute("aria-modal", "true"); o.setAttribute("aria-label", "Image preview"); o.tabIndex = -1;
    img.src = rec.data; img.alt = rec.caption || "Attached image"; o.appendChild(img);
    if (rec.caption) o.appendChild(el("div", "", rec.caption));
    o.addEventListener("click", function (e) { if (e.target !== img) closeLightbox(); });
    document.body.appendChild(o); root.addEventListener("keydown", lightKey, true); o.focus();
  }

  function mount(host, cat) {
    styles();
    var box = el("details"), sum = el("summary", "", "Attached Images"), row = el("div", "fia-row"), btn = el("button", "incb", "+ Add Image"),
      pick = el("input"), note = el("span", "fia-note", "De-identified images only (no patient identifiers)."), grid = el("div", "fia-grid"), warn = el("div", "incwarn");
    box.open = true; btn.type = "button"; pick.type = "file"; pick.accept = "image/*"; pick.multiple = true; pick.hidden = true; warn.setAttribute("role", "status");
    row.appendChild(btn); row.appendChild(pick); row.appendChild(note); row.appendChild(el("span", "fia-note", "Ctrl+V pastes a picture."));
    box.appendChild(sum); box.appendChild(row); box.appendChild(grid); box.appendChild(warn); host.textContent = ""; host.appendChild(box);
    btn.onclick = function () { pick.click(); };
    pick.onchange = function () { var files = [].slice.call(pick.files); pick.value = ""; add(files); };

    function thumb(rec) {
      var item = el("div", "fia-item"), open = el("button", "fia-thumb"), img = el("img"), del = el("button", "fia-del", "×"), cap = el("input", "fia-cap");
      open.type = "button"; del.type = "button"; img.src = rec.data; img.alt = rec.caption || "Attached image"; open.setAttribute("aria-label", "View image"); open.appendChild(img);
      del.title = "Delete image"; del.setAttribute("aria-label", "Delete image");
      cap.type = "text"; cap.maxLength = 80; cap.value = rec.caption || ""; cap.placeholder = "Label (optional)"; cap.setAttribute("aria-label", "Image label");
      open.onclick = function () { lightbox(rec); };
      cap.oninput = function () { rec.caption = cap.value; img.alt = cap.value || "Attached image"; store.put(rec).catch(function (e) { warn.textContent = why(e); }); };
      del.onclick = function () {
        if (!root.confirm("Delete this attached image?")) return;
        store.remove(rec.id).then(refresh, function () { warn.textContent = "Could not delete the image."; });
      };
      item.appendChild(open); item.appendChild(del); item.appendChild(cap);
      return item;
    }
    function refresh() {
      return store.list(cat).then(function (list) {
        sum.textContent = "Attached Images (" + list.length + ")";
        grid.textContent = ""; list.forEach(function (rec) { grid.appendChild(thumb(rec)); });
      }, function () { warn.textContent = "Could not read the saved images."; });
    }
    var queue = Promise.resolve();
    /* one file at a time, so two large pictures cannot both slip under the fallback size cap */
    function add(files) {
      box.open = true; warn.textContent = "";
      var problems = [];
      files.forEach(function (file) {
        queue = queue.then(function () {
          if (!/^image\//.test(file.type)) { problems.push("Unsupported file type. Choose an image."); return; }
          return compress(file).then(function (data) {
            var at = Date.now();
            return store.put({ id: cat + "-" + at.toString(36) + "-" + (seq++) + "-" + Math.random().toString(36).slice(2, 7), cat: cat, data: data, caption: "", at: at })
              .catch(function (e) { problems.push(why(e)); });
          }, function () { problems.push("This image format cannot be read. Try PNG or JPEG."); });
        });
      });
      queue = queue.then(refresh).then(function () { if (problems.length) warn.textContent = problems[0]; });
      return queue;
    }
    host.fia = { add: add };
    refresh();
  }

  /* image files on a paste event's clipboard */
  function pastedImages(e) {
    var items = [].slice.call((e.clipboardData && e.clipboardData.items) || []);
    return items.filter(function (i) { return i.kind === "file" && /^image\//.test(i.type); }).map(function (i) { return i.getAsFile(); }).filter(Boolean);
  }

  var api = { mount: mount, pastedImages: pastedImages, closeLightbox: closeLightbox, store: store, fit: fit, why: why };
  root.FindingImageAttachments = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
