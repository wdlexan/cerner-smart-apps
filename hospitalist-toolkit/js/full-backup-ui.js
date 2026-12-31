/* "Save All to Google Drive" button and the restore prompt (needs js/full-backup.js, js/gdrive-core.js and the notebook's
   esc / toast / save / gdExplain / gdCidForm). The filename is asked in a small inline form, not prompt(), so the Upload tap
   can open the Google sign-in window itself. */
(function () {
  "use strict";
  var B = window.TKBackup, $ = function (id) { return document.getElementById(id); };
  if (!B || !$("fbWrap")) return;
  var busy = false, last = null;   // last = { name, body } for the local download fallback

  function status(html, warn) { var s = $("fbStatus"); s.innerHTML = html; s.style.color = warn ? "#ffd479" : ""; }
  function form(on) {
    $("fbForm").hidden = !on;
    if (on) { $("fbName").value = B.defaultName(); $("fbName").focus(); $("fbName").select(); }
  }
  function download() {
    if (!last) return;
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([last.body], { type: "application/json" })); a.download = last.name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }
  function snapshot(name) {
    save();   // flush what is on screen
    return B.build().then(function (b) { last = { name: name, body: JSON.stringify(b) }; return b; });
  }
  function fail(e) {
    var why = e && e.needCid ? "Google Client ID needed." : !navigator.onLine ? "You are offline." : gdExplain(e);
    status('⚠ ' + esc(why) + (last ? ' <button type="button" id="fbDl">Download JSON locally</button>' : ""), true);
    if (last) $("fbDl").onclick = download;
    if (e && e.needCid) gdCidForm();
  }
  function run() {
    if (busy) return;
    var name = B.fileName($("fbName").value);
    if (B.reserved(name)) { status("⚠ “" + esc(name) + "” is used by the toolkit itself. Choose another name.", true); return; }
    busy = true; last = null; form(false); $("fbBtn").disabled = true; status("Saving…");
    var auth = gdToken(true);   // first, while the tap still counts
    auth.catch(function () {});
    var built = snapshot(name);
    built.then(function (b) {
      return auth.then(function () { return B.upload(name, last.body); }).then(function () {
        var msg = "Saved " + B.describe(b) + " (" + B.sizeText(new Blob([last.body]).size) + ")";
        status("Saved ✓ (" + new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false }) + ")");
        $("fbStatus").title = msg + " as " + name; toast(msg);
      });
    }).catch(fail).then(function () { busy = false; $("fbBtn").disabled = false; });
  }

  $("fbBtn").onclick = function () { form($("fbForm").hidden); };
  $("fbForm").onsubmit = function (e) { e.preventDefault(); run(); };
  $("fbCancel").onclick = function () { form(false); };
  $("fbLocal").onclick = function () {
    var name = B.fileName($("fbName").value); form(false);
    snapshot(name).then(function (b) { download(); status("Downloaded ✓"); toast("Downloaded " + B.describe(b)); })
      .catch(function (e) { status("⚠ " + esc(e && e.message || e), true); });
  };

  /* used by Load from Drive, Load Bundle and Import backup */
  window.fbRestore = function (text) {
    var b;
    try { b = B.parse(text); } catch (e) { toast(e.message); return Promise.resolve(false); }
    var when = isNaN(Date.parse(b.exportedAt)) ? "unknown date" : new Date(b.exportedAt).toLocaleString();
    if (!confirm("Restore the full toolkit backup from " + when + "?\n\n" + B.describe(b) +
      "\n\nThis OVERWRITES the patients, Dx Plans, links, pearls and settings in this browser with the backup. A copy of the current notebook is kept. Images and PDFs are added back.")) return Promise.resolve(false);
    return B.restore(b).then(function (r) {
      load();   // so nothing still in memory can write the old notebook back before the reload
      alert("Restored " + r.label + ". The page will now reload.");
      try { window.top.location.reload(); } catch (e) { location.reload(); }
      return true;
    }, function (e) { alert("Restore failed. " + (e && e.message || e)); return false; });
  };
})();
