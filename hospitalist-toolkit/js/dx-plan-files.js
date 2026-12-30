/* Reference PDFs attached to a Dx Plan (classic script, no DOM: window.DxPlanFiles + module.exports).
   The plan keeps only metadata (js/dx-plan-custom.js); a local file's bytes are kept here in IndexedDB under the attachment id,
   so they never enter localStorage, the notebook file or a bundle. upload() copies one to the toolkit's Drive folder
   (GD_FOLDER and gdApi from js/gdrive-core.js; the caller gets the token first, with gdToken(true) straight from the tap). */
(function (root) {
  "use strict";
  var DB = "tk-dxplan-files", STORE = "pdfs", MAX = 30 * 1024 * 1024;
  var UP = "https://www.googleapis.com/upload/drive/v3/files";
  var newId = function () { return "att-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8); };
  var size = function (n) { return !(n > 0) ? "" : n < 1024 ? n + " B" : n < 1048576 ? Math.round(n / 1024) + " KB" : (n / 1048576).toFixed(1) + " MB"; };
  /* -> "" when the file is a PDF we can keep, else why not */
  function check(f) {
    if (!/\.pdf$/i.test(f.name || "")) return Promise.resolve("Only .pdf files can be attached.");
    if (f.size > MAX) return Promise.resolve("That PDF is over " + size(MAX) + ". Attach a Drive link instead.");
    return f.slice(0, 1024).text().then(function (head) { return head.indexOf("%PDF-") >= 0 ? "" : "That file is not a PDF."; },
      function () { return "That file could not be read."; });
  }
  function run(mode, work) {
    return new Promise(function (ok, bad) {
      if (!root.indexedDB) { bad(new Error("This browser has no file storage.")); return; }
      var open = root.indexedDB.open(DB, 1);
      open.onupgradeneeded = function () { open.result.createObjectStore(STORE); };
      open.onerror = function () { bad(open.error); };
      open.onsuccess = function () {
        var db = open.result;
        try {
          var tx = db.transaction(STORE, mode), req = work(tx.objectStore(STORE));
          tx.oncomplete = function () { db.close(); ok(req.result); };
          tx.onerror = tx.onabort = function () { db.close(); bad(tx.error); };
        } catch (e) { db.close(); bad(e); }
      };
    });
  }
  var put = function (id, blob) { return run("readwrite", function (s) { return s.put(blob, id); }); };
  var get = function (id) { return run("readonly", function (s) { return s.get(id); }).then(function (b) { return b || null; }); };
  var del = function (id) { return run("readwrite", function (s) { return s.delete(id); }); };
  /* -> the Drive link of the new copy. Sharing is not changed: it has whatever access the folder gives. */
  function upload(name, blob) {
    var folder = typeof GD_FOLDER === "string" ? GD_FOLDER.trim() : "";
    if (!folder) return Promise.reject(new Error("The Drive folder ID is missing, so nothing was sent. Reload the page and try again."));
    var bd = "tkpdf" + Date.now(), meta = { name: name, parents: [folder], mimeType: "application/pdf" };
    var body = new Blob(["--" + bd + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify(meta) + "\r\n--" + bd + "\r\nContent-Type: application/pdf\r\n\r\n", blob, "\r\n--" + bd + "--"]);
    return root.gdApi(UP + "?uploadType=multipart&supportsAllDrives=true&fields=id,webViewLink", { method: "POST", headers: { "Content-Type": "multipart/related; boundary=" + bd }, body: body })
      .then(function (r) { return r.webViewLink || "https://drive.google.com/file/d/" + encodeURIComponent(r.id) + "/view"; });
  }
  var api = { MAX: MAX, newId: newId, size: size, check: check, put: put, get: get, del: del, upload: upload };
  root.DxPlanFiles = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
