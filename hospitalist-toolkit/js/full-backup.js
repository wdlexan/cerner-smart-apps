/* Full toolkit backup (classic script: window.TKBackup + module.exports). One JSON file holds every toolkit localStorage key and the
   IndexedDB stores (attached images, Dx Plan PDFs, added handouts). Sign-in tokens, the OAuth Client ID, device sync ids and caches
   are left out on save AND refused on restore. The notebook's "Save All to Google Drive" button and its three loaders use it.
   Drive helpers (GD_FOLDER, gdApi, gdToken) come from js/gdrive-core.js. */
(function (root) {
  "use strict";
  var TYPE = "hospitalist-toolkit-backup", VERSION = 1, NB_KEY = "rounding-notebook-v1", IMG_LS = "tk-inc-images-v1";
  var UP = "https://www.googleapis.com/upload/drive/v3/files", MULTIPART_MAX = 5 * 1024 * 1024;
  var APP_VERSION = (function () {
    var s = root.document && root.document.currentScript, m = s && /[?&]v=([\w.-]+)/.exec(s.src);
    return m ? m[1] : "unknown";
  })();
  /* files other parts of the toolkit find by name in the same folder */
  var RESERVED = ["rounding-notebook.json", "med_notes.json", "fp_directory.json", "prescriber_profile.json", "dx-plans.json"];

  /* ---------- which localStorage keys travel ---------- */
  var SKIP_KEY = /token(?!_usage)|secret|oauth|client_?id|api_?key|passw|^tk_gdrive_|^tk_drive_cache|_cache_v\d|^tk_gd_autosave|^tk_preceptor_field_notes|^preceptor-field-notes|^tk-fhirdata|^SMART_KEY|^nb-switch-guard|^nb-active-sig|-before-(open|bundle|restore)$/i;
  var SECRET_PROP = /^(api_?key|access_?token|refresh_?token|id_?token|client_?secret|password)$/i;
  var SECRET_VALUE = /^"?(ya29\.|sk-ant-|sk-proj-|AIza)/;
  function allowed(k) { return typeof k === "string" && k !== IMG_LS && !SKIP_KEY.test(k); }
  function strip(v) {
    var n = 0;
    if (v && typeof v === "object") Object.keys(v).forEach(function (k) {
      if (SECRET_PROP.test(k)) { delete v[k]; n++; } else n += strip(v[k]);
    });
    return n;
  }
  /* -> the value without secrets, or null when the whole value is one */
  function clean(value) {
    if (SECRET_VALUE.test(value)) return null;
    if (!/^\s*[\[{]/.test(value)) return value;
    try { var o = JSON.parse(value); return strip(o) ? JSON.stringify(o) : value; } catch (e) { return value; }
  }
  function readStorage(store) {
    var out = {};
    for (var i = 0; i < store.length; i++) {
      var k = store.key(i);
      if (!allowed(k)) continue;
      var v = clean(String(store.getItem(k)));
      if (v !== null) out[k] = v;
    }
    return out;
  }

  /* ---------- IndexedDB ---------- */
  function openDb(name, create) {
    return new Promise(function (ok, bad) {
      var r = root.indexedDB.open(name, 1);
      r.onupgradeneeded = function () { create(r.result); };
      r.onsuccess = function () { ok(r.result); };
      r.onerror = function () { bad(r.error); };
    });
  }
  function inTx(db, store, mode, work) {
    return new Promise(function (ok, bad) {
      var t = db.transaction(store, mode), out = work(t.objectStore(store));
      t.oncomplete = function () { db.close(); ok(out); };
      t.onabort = t.onerror = function () { db.close(); bad(t.error || new Error("Browser storage failed")); };
    });
  }
  /* same names and schemas as js/image-attachments.js, js/dx-plan-files.js and tools/handouts/app.js */
  var DBS = {
    images: { db: "tk-incidental-images", store: "images", create: function (d) { d.createObjectStore("images", { keyPath: "id" }).createIndex("cat", "cat"); } },
    dxFiles: { db: "tk-dxplan-files", store: "pdfs", outOfLine: true, create: function (d) { d.createObjectStore("pdfs"); } },
    handouts: { db: "tk-handouts", store: "h", create: function (d) { d.createObjectStore("h", { keyPath: "id" }); } }
  };
  var idb = {
    all: function (name) {
      var c = DBS[name];
      return openDb(c.db, c.create).then(function (db) {
        var rows = [];
        return inTx(db, c.store, "readonly", function (s) {
          s.openCursor().onsuccess = function (e) { var cur = e.target.result; if (cur) { rows.push({ key: cur.key, value: cur.value }); cur.continue(); } };
          return rows;
        });
      });
    },
    put: function (name, rows) {
      var c = DBS[name];
      if (!rows.length) return Promise.resolve();
      return openDb(c.db, c.create).then(function (db) {
        return inTx(db, c.store, "readwrite", function (s) { rows.forEach(function (r) { if (c.outOfLine) s.put(r.value, r.key); else s.put(r.value); }); });
      });
    }
  };

  /* ---------- blobs <-> base64 ---------- */
  function toBase64(blob) {
    return blob.arrayBuffer().then(function (buf) {
      var b = new Uint8Array(buf), s = "";
      for (var i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
      return root.btoa(s);
    });
  }
  function fromBase64(x) {
    var s = root.atob(x.data), b = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return new root.Blob([b], { type: x.type || "application/octet-stream" });
  }
  function packBlob(blob) { return toBase64(blob).then(function (data) { return { type: blob.type, data: data }; }); }

  /* ---------- build ----------
     o = { storage, db, now }. A store that cannot be read stops the backup, so a file is never silently partial. */
  function build(o) {
    o = o || {};
    var store = o.storage || root.localStorage, db = o.db || idb, hasDb = !!(o.db || root.indexedDB);
    var read = function (name) { return hasDb ? db.all(name) : Promise.resolve([]); };
    return Promise.all([read("images"), read("dxFiles"), read("handouts")]).then(function (r) {
      var images = r[0].map(function (x) { return x.value; }), have = {};
      images.forEach(function (x) { have[x.id] = 1; });
      var fallback = []; try { fallback = JSON.parse(store.getItem(IMG_LS) || "[]"); } catch (e) {}
      fallback.forEach(function (x) { if (x && x.id && !have[x.id]) images.push(x); });
      var files = Promise.all(r[1].map(function (x) { return packBlob(x.value).then(function (f) { return { id: x.key, file: f }; }); }));
      var handouts = Promise.all(r[2].map(function (x) {
        var h = Object.assign({}, x.value);
        return h.file ? packBlob(h.file).then(function (f) { h.file = f; return h; }) : h;
      }));
      return Promise.all([files, handouts]).then(function (p) {
        return { app: TYPE, schemaVersion: VERSION, exportedAt: (o.now || new Date()).toISOString(), appVersion: APP_VERSION,
          localStorage: readStorage(store), images: images, dxPlanFiles: p[0], handouts: p[1] };
      });
    });
  }

  /* ---------- reading a file ---------- */
  function isBackup(text) { return /^\uFEFF?\s*\{\s*"app"\s*:\s*"hospitalist-toolkit-backup"/.test(String(text).slice(0, 200)); }
  function parse(text) {
    var d; try { d = JSON.parse(String(text).replace(/^\uFEFF/, "")); } catch (e) { throw new Error("The file is not valid JSON."); }
    if (!d || d.app !== TYPE) throw new Error("This is not a toolkit backup.");
    if (d.schemaVersion !== VERSION) throw new Error("This backup uses schema " + d.schemaVersion + "; reload the page to get the newest toolkit.");
    if (!d.localStorage || typeof d.localStorage !== "object" || Array.isArray(d.localStorage)) throw new Error("This backup holds no saved data.");
    return d;
  }
  function json(s, fallback) { try { var v = JSON.parse(s); return v == null ? fallback : v; } catch (e) { return fallback; } }
  function counts(b) {
    var ls = b.localStorage, plans = {};
    Object.keys(json(ls.dxplan_overrides_v1, {})).forEach(function (id) { plans[id] = 1; });
    [].concat(json(ls.dxplan_custom_plans_v1, [])).forEach(function (c) { if (c && c.id) plans[c.id] = 1; });
    Object.keys(json(ls.dxplan_rationale_v1, {})).forEach(function (id) { plans[id] = 1; });
    return { patients: (json(ls[NB_KEY], {}).patients || []).length, plans: Object.keys(plans).length, images: (b.images || []).length,
      files: (b.dxPlanFiles || []).length + (b.handouts || []).filter(function (h) { return h.file; }).length };
  }
  function many(n, word) { return n + " " + word + (n === 1 ? "" : "s"); }
  function sizeText(n) { return n < 1048576 ? Math.max(1, Math.round(n / 1024)) + " KB" : (n / 1048576).toFixed(1) + " MB"; }
  function describe(b) {
    var c = counts(b);
    return [many(c.patients, "patient"), many(c.plans, "Dx Plan"), many(c.images, "image")].concat(c.files ? [many(c.files, "PDF")] : []).join(", ");
  }

  /* ---------- restore ----------
     IndexedDB first (adds and replaces by id), then localStorage, which is put back as it was if any write fails.
     Entries only in this browser are kept. The notebook is stamped "now" so a linked file does not replace it on the next sync. */
  function restore(b, o) {
    o = o || {};
    var store = o.storage || root.localStorage, db = o.db || idb, now = o.now || new Date();
    var keys = Object.keys(b.localStorage).filter(function (k) { return allowed(k) && typeof b.localStorage[k] === "string"; });
    return Promise.resolve().then(function () {
      var images = (b.images || []).filter(function (x) { return x && x.id && x.cat && /^data:image\//.test(x.data); }).map(function (x) { return { key: x.id, value: x }; });
      var files = (b.dxPlanFiles || []).filter(function (x) { return x && x.id && x.file; }).map(function (x) { return { key: x.id, value: fromBase64(x.file) }; });
      var handouts = (b.handouts || []).filter(function (h) { return h && h.id; }).map(function (h) {
        var v = Object.assign({}, h); if (v.file) v.file = fromBase64(v.file); return { key: v.id, value: v };
      });
      return db.put("images", images).then(function () { return db.put("dxFiles", files); }).then(function () { return db.put("handouts", handouts); });
    }).then(function () {
      var before = {}, old = store.getItem(NB_KEY);
      keys.forEach(function (k) { before[k] = store.getItem(k); });
      try {
        if (old !== null) store.setItem(NB_KEY + "-before-restore", old);
        keys.forEach(function (k) {
          var v = clean(b.localStorage[k]);
          if (v === null) return;
          if (k === NB_KEY) { var nb = JSON.parse(v); nb.savedAt = now.getTime(); v = JSON.stringify(nb); }
          store.setItem(k, v);
        });
      } catch (err) {
        keys.forEach(function (k) { try { if (before[k] === null) store.removeItem(k); else store.setItem(k, before[k]); } catch (x) {} });
        throw new Error("Saved data was not changed: " + (err && err.message || "browser storage is full or blocked"));
      }
      return { keys: keys.length, label: describe(b) };
    });
  }

  /* ---------- names and upload ---------- */
  function defaultName(now) {
    var d = now || new Date(), p = function (n) { return (n < 10 ? "0" : "") + n; };
    return TYPE + "-" + d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + ".json";
  }
  function fileName(s) {
    var n = String(s == null ? "" : s).replace(/[\\\/\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().replace(/\.json$/i, "").trim();
    return n ? n + ".json" : defaultName();
  }
  function reserved(name) { return RESERVED.indexOf(String(name).toLowerCase()) >= 0; }
  /* always a new file, so every snapshot is kept. Drive takes multipart up to 5 MB; larger files use a resumable session. */
  function upload(name, body) {
    var meta = JSON.stringify({ name: name, parents: [GD_FOLDER], mimeType: "application/json" });
    var blob = new root.Blob([body], { type: "application/json" }), q = "&supportsAllDrives=true&fields=id,name";
    if (blob.size <= MULTIPART_MAX) {
      var bd = "tkbk" + Date.now();
      var mp = new root.Blob(["--" + bd + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + meta + "\r\n--" + bd + "\r\nContent-Type: application/json\r\n\r\n", blob, "\r\n--" + bd + "--"]);
      return root.gdApi(UP + "?uploadType=multipart" + q, { method: "POST", headers: { "Content-Type": "multipart/related; boundary=" + bd }, body: mp });
    }
    return root.gdToken(false).then(function (token) {
      return root.fetch(UP + "?uploadType=resumable" + q, { method: "POST", body: meta,
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": "application/json" } });
    }).then(function (r) {
      var to = r.ok && r.headers.get("Location");
      if (to) return root.gdApi(to, { method: "PUT", headers: { "Content-Type": "application/json" }, body: blob });
      return r.json().catch(function () { return {}; }).then(function (j) {
        var e = new Error("Drive " + r.status + (j.error && j.error.message ? ": " + j.error.message : ": upload could not start")); e.status = r.status; throw e;
      });
    });
  }

  var api = { TYPE: TYPE, VERSION: VERSION, MULTIPART_MAX: MULTIPART_MAX, allowed: allowed, build: build, isBackup: isBackup, parse: parse, counts: counts,
    describe: describe, sizeText: sizeText, restore: restore, defaultName: defaultName, fileName: fileName, reserved: reserved, upload: upload };
  root.TKBackup = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
