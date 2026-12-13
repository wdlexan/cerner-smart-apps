/* Daily Note pop-out window (classic script, window.NotePop + module.exports). Used by tools/round/index.html (button "Pop out", handler for the messages below)
   and by tools/round/note-popout.html (the half-width editor page, mountPage).
   Window: NotePop.size(w, side) = { width: max(480, availWidth / 2), height: 92% of availHeight, left, top } (falls back to innerWidth / innerHeight when window.screen has no avail* values);
   NotePop.launch() opens it with a NAMED window per patient (tkNote_<id>) and a registry, so a second click focuses the existing window instead of opening another. No "noopener": the pop-out may use window.opener.
   Sync: the notebook window is the only writer of the notebook store (localStorage 'rounding-notebook-v1'). The pop-out sends {type:'edit', pid, seq, from, text, course} on a BroadcastChannel and the notebook applies it to
   p.noteDraft, saves, and answers {type:'ack', to, seq, ok}. Notebook edits go the other way as {type:'edit', from:'main', text, course, date}. If an edit is not acknowledged within ACK_MS (notebook window closed / busy), or the
   pop-out is closing with unacknowledged edits, the pop-out writes ONLY that patient's noteDraft.text / course into the stored notebook itself (writeStore), so nothing is lost. Without BroadcastChannel the pop-out uses that
   storage path directly and listens to the 'storage' event for notebook edits. Plain text only (no Markdown). */
(function (root) {
  "use strict";
  var CHANNEL = "tk-note-popout-v1", STORE_KEY = "rounding-notebook-v1", MIN_W = 480, H_FRAC = 0.92, ACK_MS = 1200, SAVE_DELAY = 120;
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var num = function (x) { return typeof x === "number" && isFinite(x) ? x : 0; };

  /* ---------- window size / position ---------- */
  function metrics(w) {
    var s = (w && w.screen) || {};
    return { aw: s.availWidth || (w && w.innerWidth) || 0, ah: s.availHeight || (w && w.innerHeight) || 0, al: num(s.availLeft), at: num(s.availTop) };
  }
  /* width = Math.max(480, Math.round((screen.availWidth || innerWidth) / 2)), height = Math.round((screen.availHeight || innerHeight) * 0.92); side 'right' (default) or 'left' half */
  function size(w, side) {
    var m = metrics(w), width = Math.max(MIN_W, Math.round(m.aw / 2)), height = Math.round(m.ah * H_FRAC);
    var left = side === "left" ? m.al : m.al + Math.max(0, m.aw - width), top = m.at + Math.max(0, Math.round((m.ah - height) / 2));
    return { width: width, height: height, left: left, top: top };
  }
  /* open on the half of the screen the notebook window is NOT mostly on (a maximised notebook counts as the left half, so the pop-out goes right) */
  function pickSide(w) {
    var m = metrics(w), cx = num(w && w.screenX) + (num(w && w.outerWidth) || num(w && w.innerWidth)) / 2;
    return cx <= m.al + m.aw / 2 ? "right" : "left";
  }
  function features(sz) { return "popup=yes,width=" + sz.width + ",height=" + sz.height + ",left=" + sz.left + ",top=" + sz.top + ",resizable=yes,scrollbars=yes"; }
  var winName = function (pid) { return "tkNote_" + String(pid || "").replace(/[^\w-]/g, "_"); };

  /* launch({open, metrics, pid, url, reg}) -> {action: 'opened' | 'focused' | 'blocked', win, size}
     open(url, name, features) is the notebook window's own window.open (so the click's user activation counts); metrics is the window whose screen / position is used (the top window);
     reg is the notebook's { pid: Window } map. A window of the same name that is already open (even after the notebook page was reloaded) is focused, never navigated. */
  function launch(o) {
    var reg = o.reg || {}, ex = reg[o.pid];
    if (ex && !ex.closed) { try { ex.focus(); } catch (e) {} return { action: "focused", win: ex }; }
    var sz = size(o.metrics, pickSide(o.metrics)), w = o.open("", winName(o.pid), features(sz));
    if (!w) return { action: "blocked" };
    var blank = true; try { var h = w.location && w.location.href; blank = !h || h === "about:blank"; } catch (e) { blank = false; }
    if (blank) w.location.href = o.url; else { try { w.focus(); } catch (e) {} }
    reg[o.pid] = w; return { action: blank ? "opened" : "focused", win: w, size: sz };
  }


  /* ---------- shared bottom-right Daily Note window (one window for every patient) ---------- */
  var POPUP_WIDTH_RATIO = 0.42, POPUP_HEIGHT_RATIO = 0.65, POPUP_MARGIN = 32, POPUP_MIN_W = 580, POPUP_MIN_H = 660, SHARED_NAME = "hospitalist_daily_note_popout";
  function popupSpecs(w) {
    var m = metrics(w), aw = m.aw || 1440, ah = m.ah || 900;
    var width = Math.max(POPUP_MIN_W, Math.round(aw * POPUP_WIDTH_RATIO)), height = Math.max(POPUP_MIN_H, Math.round(ah * POPUP_HEIGHT_RATIO));
    return { width: width, height: height, left: m.al + Math.max(0, aw - width - POPUP_MARGIN), top: m.at + Math.max(0, ah - height - POPUP_MARGIN) };
  }
  /* launchShared({open, metrics, pid, url, reg, noOpen}) -> {action: 'opened' | 'focused' | 'switched' | 'blocked' | 'none', win, size}
     reg = { win, pid } (module-level in the notebook). An open window is re-pointed at the new patient's page (no second window); noOpen = true (not a click) never opens a new window. */
  function launchShared(o) {
    var reg = o.reg || {}, ex = reg.win;
    if (ex && !ex.closed) {
      var sw = reg.pid !== o.pid;
      if (sw) { try { ex.location.href = o.url; } catch (e) { return { action: "blocked" }; } reg.pid = o.pid; }
      if (!o.noOpen) { try { ex.focus(); } catch (e) {} }
      return { action: sw ? "switched" : "focused", win: ex };
    }
    reg.win = null; reg.pid = null;
    if (o.noOpen) return { action: "none" };
    var sz = popupSpecs(o.metrics), w = o.open(o.url, o.name || SHARED_NAME, features(sz));
    if (!w) return { action: "blocked" };
    try { w.resizeTo(sz.width, sz.height); w.moveTo(sz.left, sz.top); w.focus(); } catch (e) {}
    reg.win = w; reg.pid = o.pid; return { action: "opened", win: w, size: sz };
  }

  /* ---------- labels ---------- */
  var dnum = function (s) { var a = String(s || "").split("-").map(Number); return a[0] && a[1] && a[2] ? Date.UTC(a[0], a[1] - 1, a[2]) / 864e5 : null; };
  function fmtDate(iso) { var a = String(iso || "").split("-").map(Number); return a[0] && a[1] && a[2] ? MONTHS[a[1] - 1] + " " + a[2] + ", " + a[0] : String(iso || ""); }
  function dayLabel(admit, date) { var a = dnum(admit), b = dnum(date); return a == null || b == null ? "" : "Hospital day " + (b - a + 1); }
  function contextLine(date, admit) { return [fmtDate(date), dayLabel(admit, date)].filter(Boolean).join(" | "); }

  /* ---------- notebook side (pure: works on the notebook state object S) ---------- */
  var findIn = function (S, pid) { var l = (S && S.patients) || []; for (var i = 0; i < l.length; i++) if (l[i] && l[i].id === pid) return l[i]; return null; };
  function mainHandle(S, m) {
    var out = { reply: null, changed: false, bye: false };
    if (!m || !m.pid || m.from === "main") return out;
    if (m.type === "bye") { out.bye = true; return out; }
    var p = findIn(S, m.pid);
    if (!p) { out.reply = { type: "ack", pid: m.pid, seq: m.seq || 0, ok: false, reason: "gone" }; return out; }
    p.noteDraft = p.noteDraft || { date: "", text: "", course: "" }; var d = p.noteDraft;
    if (m.type === "hello" || m.type === "ping") out.reply = { type: "state", pid: m.pid, seq: m.seq || 0, ok: true, text: d.text || "", course: d.course || "", date: d.date || "", name: p.name || "", room: p.room || "", admitDate: p.admitDate || "" };
    else if (m.type === "edit") {
      if (typeof m.text === "string" && m.text !== (d.text || "")) { d.text = m.text; out.changed = true; }
      if (typeof m.course === "string" && m.course !== (d.course || "")) { d.course = m.course; out.changed = true; }
      out.reply = { type: "ack", pid: m.pid, seq: m.seq || 0, ok: true };
    }
    return out;
  }

  /* ---------- stored notebook (fallback writer) ---------- */
  function readStore(storage, key) { try { var s = JSON.parse(storage.getItem(key || STORE_KEY)); return s && s.patients ? s : null; } catch (e) { return null; } }
  /* changes only this patient's noteDraft text / course in the stored notebook; returns false when the notebook or patient is not there */
  function writeStore(storage, key, pid, f) {
    try {
      var s = readStore(storage, key); if (!s) return false; var p = findIn(s, pid); if (!p) return false;
      p.noteDraft = p.noteDraft || { date: "", text: "", course: "" };
      if (typeof f.text === "string") p.noteDraft.text = f.text; if (typeof f.course === "string") p.noteDraft.course = f.course;
      s.savedAt = Date.now(); storage.setItem(key || STORE_KEY, JSON.stringify(s)); return true;
    } catch (e) { return false; }
  }

  /* ---------- pop-out side: sync controller ---------- */
  function createSync(env) {
    var id = env.id || "pop" + Math.random().toString(36).slice(2, 9), pid = env.pid, seq = 0, pending = {}, np = 0, timer = null, st = { text: env.text || "", course: env.course || "", date: env.date || "" }, status = "idle", cb = {};
    var setStatus = function (s) { status = s; if (cb.status) cb.status(s); };
    var clear = function () { if (timer != null && env.clearTimeout) env.clearTimeout(timer); timer = null; };
    function fallback() {
      clear(); if (!np) return false; pending = {}; np = 0;
      var ok = env.storage ? writeStore(env.storage, env.key || STORE_KEY, pid, { text: st.text, course: st.course }) : false; setStatus(ok ? "local" : "error"); return ok;
    }
    function applyRemote(m) {
      var ch = false; ["text", "course", "date"].forEach(function (k) { if (typeof m[k] === "string" && m[k] !== st[k]) { st[k] = m[k]; ch = true; } });
      if (ch && cb.remote) cb.remote(st);
    }
    var api = {
      id: id, get state() { return st; }, get status() { return status; }, get pendingCount() { return np; },
      onRemote: function (f) { cb.remote = f; }, onStatus: function (f) { cb.status = f; },
      hello: function () { if (env.post) env.post({ type: "hello", pid: pid, from: id, seq: 0 }); },
      bye: function () { if (env.post) env.post({ type: "bye", pid: pid, from: id }); },
      edit: function (f) {
        if (f && typeof f.text === "string") st.text = f.text; if (f && typeof f.course === "string") st.course = f.course;
        seq++; pending[seq] = 1; np++;
        if (!env.post) { fallback(); return; }
        env.post({ type: "edit", pid: pid, from: id, seq: seq, text: st.text, course: st.course });
        clear(); timer = env.setTimeout(fallback, env.ackMs || ACK_MS); setStatus("saving");
      },
      /* page is closing / Save now: anything the notebook has not acknowledged goes straight into the stored notebook */
      flush: function () { return fallback(); },
      /* apply a message from the notebook window (or from storage in degraded mode) */
      onMessage: function (m) {
        if (!m || m.pid !== pid || m.from === id) return;
        if (m.type === "ack" && m.to === id) {
          if (m.ok === false) { setStatus("gone"); return; }
          Object.keys(pending).forEach(function (k) { if (+k <= m.seq) { delete pending[k]; np--; } });
          if (!np) { clear(); setStatus("synced"); }
        } else if (m.type === "state" && m.to === id) { if (!np) applyRemote(m); if (!np) setStatus("synced"); }
        else if (m.type === "edit" && m.from === "main") applyRemote(m);
      }
    };
    return api;
  }

  /* ---------- pop-out page ---------- */
  var STATUS_TEXT = { idle: "", saving: "Saving…", synced: "Saved · in sync with the notebook", local: "Saved in this browser (the notebook window did not answer)", error: "Could not save – copy the note before closing", gone: "This patient is no longer in the notebook – copy the note before closing" };
  function mountPage(win) {
    var doc = win.document, $ = function (i) { return doc.getElementById(i); };
    var pid = new win.URLSearchParams(win.location.search).get("pid") || "", who = $("who"), ctx = $("ctx"), st = $("st"), note = $("note"), course = $("course");
    var pt = findIn(readStore(win.localStorage), pid);
    if (!pt) { who.textContent = "Patient not found"; st.textContent = "This patient is not in the Rounding notebook."; note.disabled = true; course.disabled = true; $("copy").disabled = true; $("save").disabled = true; return null; }
    var d = pt.noteDraft || {}, label = (pt.room || "—") + " · " + (pt.name || "Unnamed");
    who.textContent = label; ctx.textContent = contextLine(d.date, pt.admitDate); doc.title = label + " — Daily note";
    note.value = d.text || ""; course.value = d.course || "";
    var ch = null; try { if (win.BroadcastChannel) ch = new win.BroadcastChannel(CHANNEL); } catch (e) { ch = null; }
    var sync = createSync({ pid: pid, text: note.value, course: course.value, date: d.date || "", storage: win.localStorage, post: ch ? function (m) { ch.postMessage(m); } : null,
      setTimeout: function (f, ms) { return win.setTimeout(f, ms); }, clearTimeout: function (t) { win.clearTimeout(t); } });
    var setVal = function (el, v) { if (el.value === v) return; var a = el.selectionStart, b = el.selectionEnd; el.value = v; try { el.setSelectionRange(Math.min(a, v.length), Math.min(b, v.length)); } catch (e) {} };
    sync.onRemote(function (s) { setVal(note, s.text); setVal(course, s.course); ctx.textContent = contextLine(s.date, pt.admitDate); });
    sync.onStatus(function (s) { st.textContent = STATUS_TEXT[s] || ""; if (s === "gone") { note.classList.add("gone"); } });
    if (ch) ch.onmessage = function (ev) { sync.onMessage(ev.data); };
    else win.addEventListener("storage", function (e) {   // degraded mode (no BroadcastChannel): pick up the notebook's edits from the stored notebook
      if (e.key !== STORE_KEY || sync.pendingCount || dt != null) return; var q = findIn(readStore(win.localStorage), pid); if (q && q.noteDraft) sync.onMessage({ type: "edit", pid: pid, from: "main", text: q.noteDraft.text || "", course: q.noteDraft.course || "", date: q.noteDraft.date || "" }); });
    var dt = null;
    var push = function () { dt = null; sync.edit({ text: note.value, course: course.value }); };
    var queue = function () { if (dt != null) win.clearTimeout(dt); dt = win.setTimeout(push, SAVE_DELAY); st.textContent = STATUS_TEXT.saving; };
    var flushAll = function () { if (dt != null) { win.clearTimeout(dt); push(); } sync.flush(); };
    note.addEventListener("input", queue); course.addEventListener("input", queue);
    /* Save now: send the pending edit and wait for the notebook's answer (the storage fallback still runs if none comes); with nothing pending it just re-checks that the notebook window answers */
    $("save").addEventListener("click", function () { if (dt != null) { win.clearTimeout(dt); push(); } if (!sync.pendingCount) { st.textContent = "Saved"; sync.hello(); } });
    $("copy").addEventListener("click", function () {   // plain text; empty S:/O:/A:/P: lines are dropped like the notebook's own "Copy note"
      var t = note.value; try { if (win.SOAP && win.SOAP.prune) t = win.SOAP.prune(t); } catch (e) {} t = t.replace(/\s+$/, "");
      var done = function () { st.textContent = "Copied"; }, legacy = function () { try { note.select(); doc.execCommand("copy"); done(); } catch (e) { st.textContent = "Copy failed – select the text and copy it"; } };
      try { if (win.navigator && win.navigator.clipboard && win.navigator.clipboard.writeText) { win.navigator.clipboard.writeText(t).then(done, legacy); return; } } catch (e) {}
      legacy(); });
    $("close").addEventListener("click", function () { flushAll(); win.close(); });
    var bye = function () { flushAll(); sync.bye(); };
    win.addEventListener("pagehide", bye); doc.addEventListener("visibilitychange", function () { if (doc.visibilityState === "hidden") flushAll(); });
    sync.hello();
    return { sync: sync, flushAll: flushAll, bye: bye };
  }

  var api = { CHANNEL: CHANNEL, STORE_KEY: STORE_KEY, MIN_W: MIN_W, ACK_MS: ACK_MS, size: size, pickSide: pickSide, features: features, winName: winName, launch: launch, launchShared: launchShared, popupSpecs: popupSpecs, SHARED_NAME: SHARED_NAME, fmtDate: fmtDate, dayLabel: dayLabel, contextLine: contextLine,
    mainHandle: mainHandle, readStore: readStore, writeStore: writeStore, createSync: createSync, mountPage: mountPage };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.NotePop = api;
})(typeof window !== "undefined" ? window : globalThis);
