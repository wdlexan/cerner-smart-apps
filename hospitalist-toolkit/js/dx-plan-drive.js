/* Dx Plan <-> Google Drive (classic script, no DOM: window.DxPlanDrive + module.exports). Sign-in, token, folder and error text are
   the globals of js/gdrive-core.js (GD_FOLDER, gdApi). The caller gets the token first, with gdToken(true) straight from the tap.
   The file is the Dx Plan backup (DxPlanCustom.exportJson: edits, pasted plans, whys) plus "plans": a full readable snapshot. */
(function (root) {
  "use strict";
  var FILES = "https://www.googleapis.com/drive/v3/files", UP = "https://www.googleapis.com/upload/drive/v3/files", DEF = "dx-plans.json";
  /* files other parts of the toolkit keep in the same folder */
  var OTHER = ["rounding-notebook.json", "med_notes.json", "fp_directory.json", "prescriber_profile.json"];
  var CU = root.DxPlanCustom || (typeof require === "function" ? require("./dx-plan-custom.js") : null);
  var DP = root.DxPlan || (typeof require === "function" ? require("./dx-plan.js") : null);

  function fileName(s) {
    var n = String(s == null ? "" : s).replace(/[\\\/\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().replace(/\.json$/i, "").trim();
    return n ? n + ".json" : DEF;
  }
  /* list = DxPlanCustom.merge(guidelines): what the cards show, with every why and badge */
  function snapshot(list, now) {
    var data = JSON.parse(CU.exportJson(now));
    data.plans = (list || []).map(function (g) {
      var d = g.doc || CU.toDoc(g);
      var put = function (x) { var w = CU.rationale(g.id, x); return w ? x + " || Why: " + w : x; };
      return { id: g.id, title: g.name, badges: [DP.BADGE].concat(g.edited ? ["Edited"] : g.ai ? ["AI draft, not verified"] : g.custom ? ["Pasted"] : []),
        source: g.source || "", attachments: d.attachments, lastReviewed: g.last_reviewed || "not yet reviewed", edited: !!g.edited, custom: !!g.custom, note: d.note, updated: d.updated,
        sections: d.sections.map(function (s) { return Object.assign({}, s, { items: s.items.map(put), safe: s.safe.map(put) }); }) };
    });
    return JSON.stringify(data, null, 2);
  }
  function query(q, fields, size) {
    return root.gdApi(FILES + "?spaces=drive&supportsAllDrives=true&includeItemsFromAllDrives=true&orderBy=modifiedTime%20desc&fields=files(" + fields + ")&pageSize=" + size + "&q=" + encodeURIComponent(q));
  }
  /* GD_FOLDER is a top-level const in gdrive-core.js: visible by name to every classic script, but never a property of window */
  var folderId = function () { return typeof GD_FOLDER === "string" ? GD_FOLDER.trim() : ""; };
  var inFolder = function () { return "'" + folderId() + "' in parents and trashed=false"; };
  /* an Error when a query would be sent without its folder or file name, else null */
  function missing(name) {
    var bad = function (v) { var s = String(v == null ? "" : v).trim(); return !s || s === "undefined" || s === "null"; };
    var what = bad(folderId()) ? "Drive folder ID (folderId)" : name !== undefined && bad(name) ? "file name (fileName)" : "";
    return what ? new Error("The " + what + " is missing, so nothing was sent to Google Drive. Reload the page and try again.") : null;
  }
  function read(id) { return root.gdApi(FILES + "/" + encodeURIComponent(id) + "?alt=media&supportsAllDrives=true"); }
  function taken(name) { var e = new Error("\u201c" + name + "\u201d is used by another part of the toolkit or is not a Dx Plan file. Choose a different name."); e.taken = true; return e; }
  /* create in the folder, or update the same-named Dx Plan file; anything else under that name is left alone */
  function save(name, body) {
    var err = missing(name === undefined ? null : name);
    if (err) return Promise.reject(err);
    var n = fileName(name);
    if (OTHER.indexOf(n.toLowerCase()) >= 0) return Promise.reject(taken(n));
    return query("name='" + n.replace(/'/g, "\\'") + "' and " + inFolder(), "id,name", 1).then(function (j) {
      var hit = j.files && j.files[0];
      if (hit) return read(hit.id).then(function (old) { if (!old || old.app !== "dxplan") throw taken(n); }, function (e) { if (e && e.name === "SyntaxError") throw taken(n); throw e; })
        .then(function () { return root.gdApi(UP + "/" + hit.id + "?uploadType=media&supportsAllDrives=true&fields=id,name", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: body }); })
        .then(function () { return { name: n, created: false }; });
      var bd = "tkdx" + Date.now(), meta = { name: n, parents: [folderId()], mimeType: "application/json" };
      var mp = "--" + bd + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify(meta) + "\r\n--" + bd + "\r\nContent-Type: application/json\r\n\r\n" + body + "\r\n--" + bd + "--";
      return root.gdApi(UP + "?uploadType=multipart&supportsAllDrives=true&fields=id,name", { method: "POST", headers: { "Content-Type": "multipart/related; boundary=" + bd }, body: mp })
        .then(function () { return { name: n, created: true }; });
    });
  }
  /* JSON files in the folder that could be Dx Plans, newest first */
  function list() {
    var err = missing();
    if (err) return Promise.reject(err);
    return query(inFolder() + " and (mimeType='application/json' or name contains '.json')", "id,name,modifiedTime", 100).then(function (j) {
      return (j.files || []).filter(function (f) { return OTHER.indexOf(String(f.name).toLowerCase()) < 0; });
    });
  }
  /* -> what DxPlanCustom.applyImport takes, or null when the file holds no Dx Plans */
  function load(id) {
    return read(id).then(function (j) {
      var d = CU.readImport(JSON.stringify(j));
      return d && (Object.keys(d.overrides).length + d.custom.length + Object.keys(d.rationale || {}).length) ? d : null;
    }, function (e) { if (e && e.name === "SyntaxError") return null; throw e; });
  }

  var api = { DEF: DEF, fileName: fileName, snapshot: snapshot, save: save, list: list, load: load };
  root.DxPlanDrive = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
