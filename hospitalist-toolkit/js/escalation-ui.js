/* Inpatient Escalation & Service-Appropriateness Screen: UI (window.ESCUI). Engine = js/escalation-rules.js (window.ESC), shared with the ED Screen tab.
   Wired in tools/round/index.html (block "Escalation screen"). Exception-only header pill (nothing is shown for a clean chart), plus a modal with two tabs:
   "ED Screen" (admission triage checklist: auto-ticked from the ED / admission note, every tick can be changed) and "Ward Escalation / Transfer Check" (live triggers from recent notes + chart values, Decline Watch HIGH items, Copy SBAR).
   Per-patient state (rounding-notebook-v1): p.escScreen = {ticks:{triggerId:true|false}}, p.escOff = {pathId:'YYYY-MM-DD'} (dismissed for today). Unverified decision support: it calls and orders nothing. */
(function (root) {
  "use strict";
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var host = { patient: function () { return null; }, wardText: function () { return ""; }, edText: function () { return ""; }, fhir: null, labs: function () { return []; }, dw: function () { return []; }, today: function () { return new Date().toISOString().slice(0, 10); }, toast: function () {}, save: function () {}, dx: function () { return ""; }, code: function () { return ""; } };
  var cache = {}, T = null, tab = "ward";
  var CSS = ".escpill{display:inline-block;background:#fee2e2;border:1px solid #b91c1c;color:#7f1d1d;border-radius:12px;padding:0 9px;font-size:12px;font-weight:700;cursor:pointer;margin:0 4px 2px 0;max-width:420px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:middle}.escpill.chk{background:#fef3c7;border-color:#d97706;color:#78350f}" +
    "#escOv{position:fixed;inset:0;z-index:2100;background:rgba(15,23,42,.55);display:flex;align-items:flex-start;justify-content:center;padding:18px;overflow:auto}#escOv .eb{background:#fff;color:#1f2933;border-radius:10px;max-width:760px;width:100%;box-shadow:0 10px 40px rgba(0,0,0,.35)}" +
    "#escOv .eh{display:flex;gap:6px;align-items:center;padding:10px 14px;border-bottom:1px solid #dde3ea}#escOv .eh b{flex:1;font-size:15px}#escOv .et{display:flex;gap:4px;padding:6px 14px 0}#escOv .et button{border:1px solid #cbd5e1;border-bottom:0;border-radius:6px 6px 0 0;background:#f1f5f9;padding:4px 12px;cursor:pointer;font-weight:600;font-size:13px}#escOv .et button.on{background:#fff;color:#0b6bcb}" +
    "#escOv .ec{padding:10px 14px 14px;font-size:13px;border-top:1px solid #dde3ea}#escOv .ep{border-left:4px solid #b91c1c;background:#fef2f2;border-radius:6px;padding:6px 10px;margin:6px 0}#escOv .ep.off{opacity:.55;border-color:#94a3b8;background:#f8fafc}#escOv .er{display:flex;gap:6px;align-items:flex-start;margin:2px 0}#escOv .em{color:#64748b;font-size:12px}#escOv .eg{background:#fff4e5;border:1px solid #f0c27b;border-radius:6px;padding:6px 10px;margin:8px 0}#escOv pre{white-space:pre-wrap;background:#f8fafc;border:1px solid #dde3ea;border-radius:6px;padding:8px;font-size:12px}";
  function css() { if (document.getElementById("escCss")) return; var s = document.createElement("style"); s.id = "escCss"; s.textContent = CSS; document.head.appendChild(s); }

  function chartValues(p) { var c = cache[p && p.id], v = ESC.valuesFromLabs(host.labs(p) || []); var o = c && c.obs ? ESC.valuesFromObs(c.obs) : {}; Object.keys(o).forEach(function (k) { v[k] = o[k]; }); return v; }   // FHIR first, pasted labs fill the gaps
  function wardEval(p, all) {
    var r = ESC.evaluate({ text: host.wardText(p), values: chartValues(p), mode: "ward" }), off = (p && p.escOff) || {}, t = host.today();
    if (all) return r;
    r.hits = r.hits.filter(function (h) { return off[h.path] !== t; }); r.paths = r.paths.filter(function (k) { return off[k] !== t; }); return r;
  }
  function pill(p) {
    if (!p || !root.ESC) return ""; var r = wardEval(p); if (!r.paths.length) return "";
    return r.paths.slice(0, 2).map(function (k) {
      var hs = r.byPath[k], ev = hs.map(function (h) { return h.ev.join(", "); }).join(" · "), chk = hs.every(function (h) { return h.check; });
      return '<span class="escpill no-print' + (chk ? " chk" : "") + '" onclick="ESCUI.open(\'ward\')" title="' + esc(ESC.PATHS[k].title + ": " + hs.map(function (h) { return h.label + " (" + h.ev.join(", ") + ")"; }).join("; ") + ". Confirm Goals of Care / Code Status before calling.") + '">⚠ ' + esc(ESC.PATHS[k].dest) + ": " + esc(ev) + " · confirm GOC / code status</span>";
    }).join("") + (r.paths.length > 2 ? '<span class="escpill no-print" onclick="ESCUI.open(\'ward\')">+' + (r.paths.length - 2) + " more</span>" : "");
  }
  function paint() { var el = document.getElementById("escBar"), p = host.patient(); if (el) el.innerHTML = p ? pill(p) : ""; }
  var tm; function refresh(delay) {
    clearTimeout(tm); tm = setTimeout(function () {
      var p = host.patient(); if (!p) return; paint();
      if (host.fhir && (!cache[p.id] || Date.now() - cache[p.id].at > 3e5)) Promise.resolve(host.fhir(p)).then(function (obs) { cache[p.id] = { at: Date.now(), obs: obs || [] }; if (host.patient() === p) paint(); }).catch(function () { cache[p.id] = { at: Date.now(), obs: [] }; });
    }, delay == null ? 400 : delay);
  }

  function edAuto(p) { var r = ESC.evaluate({ text: host.edText(p), mode: "ed" }), m = {}; r.hits.forEach(function (h) { m[h.id] = h; }); return m; }
  function edTab(p) {
    var auto = edAuto(p), ticks = (p.escScreen && p.escScreen.ticks) || {}, on = {};
    var rows = ESC.ORDER.map(function (k) {
      return "<div><b>" + esc(ESC.PATHS[k].dest) + '</b> <span class="em">' + esc(ESC.PATHS[k].title) + "</span>" + ESC.TRIGGERS.filter(function (d) { return d.path === k; }).map(function (d) {
        var chk = ticks[d.id] != null ? !!ticks[d.id] : !!auto[d.id]; if (chk) on[k] = 1;
        return '<label class="er"><input type="checkbox" ' + (chk ? "checked" : "") + " onchange=\"ESCUI.tick('" + d.id + "',this.checked)\"><span>" + esc(d.label) + (auto[d.id] ? ' <span class="em">found: ' + esc(auto[d.id].ev.join(", ")) + "</span>" : "") + "</span></label>";
      }).join("") + "</div>";
    }).join("");
    var dest = ESC.ORDER.filter(function (k) { return on[k]; }).map(function (k) { return ESC.PATHS[k].dest; });
    return '<p class="em">Admission triage: should this consult go to ICU / HDU, CCU, Surgery or Psychiatry instead of the Hospitalist? Ticks come from the admission / ED note; change any of them.</p>' + rows +
      '<div class="eg"><b>' + (dest.length ? "Consider redirecting to: " + esc(dest.join(" / ")) : "No redirect criteria ticked: appropriate for Hospitalist review") + "</b><br>Confirm Goals of Care / Code Status first. Decision support only.</div>";
  }
  function wardTab(p) {
    var r = wardEval(p, true), off = p.escOff || {}, t = host.today(), dw = ESC.severeDecline(host.dw(p) || []), code = host.code(p);
    var body = r.paths.length ? r.paths.map(function (k) {
      var dis = off[k] === t;
      return '<div class="ep' + (dis ? " off" : "") + '"><b>' + esc(ESC.PATHS[k].dest) + '</b> <span class="em">' + esc(ESC.PATHS[k].title) + "</span> " + (dis ? '<button type="button" onclick="ESCUI.dismiss(\'' + k + "',false)\">Restore</button>" : '<button type="button" onclick="ESCUI.dismiss(\'' + k + "',true)\" title=\"Hide the header pill for today\">Dismiss today</button>") +
        r.byPath[k].map(function (h) { return '<div class="er">• ' + esc(h.label) + ' <span class="em">' + esc(h.ev.join(", ")) + (h.check ? " (confirm refractory to fluids)" : "") + "</span></div>"; }).join("") + "</div>";
    }).join("") : '<p class="em">No escalation trigger found in the recent notes (last 2 days + today\'s draft) or chart values. Nothing to do.</p>';
    return '<div class="eg"><b>Before calling:</b> confirm Goals of Care / Code Status. ' + (code ? "Documented: " + esc(code) + "." : "Code status is not documented.") + "</div>" + body +
      (dw.length ? '<div class="eg"><b>24-Hour Decline Watch (HIGH):</b> ' + dw.map(esc).join(" · ") + "<br>Check the pathways above and consider early Outreach / ICU review.</div>" : "") +
      '<button type="button" class="sm" onclick="ESCUI.copy()">Copy SBAR Escalation Note</button>' + logBtns(p, r) + '<pre id="escSbar">' + esc(sbarText(p)) + "</pre>";
  }
  /* Save the SBAR as a tracked consult request (Consults tab, "Awaiting Consult") per escalation pathway */
  function logBtns(p, r) {
    if (!host.logConsult) return "";
    return r.paths.map(function (k) {
      var st = host.consultState ? host.consultState(k) : null, d = ESC.PATHS[k].dest, line = "";
      if (st) line = st.awaiting ? '<span class="em"> ⏳ Saved to Consults — awaiting ' + esc(st.service) + (st.at ? " (sent " + esc(st.at) + ")" : "") + '. <a href="#" onclick="ESCUI.goConsults();return false">Open Consults</a> to attach the specialist note.</span>'
        : '<span class="em"> ✅ Consult note attached. ' + (st.ack ? "Escalation acknowledged." : '<a href="#" onclick="ESCUI.ackConsult(' + st.i + ');return false">Mark escalation acknowledged / resolved</a>') + ' <a href="#" onclick="ESCUI.goConsults();return false">Open Consults</a></span>';
      return '<div class="eg"><button type="button" class="sm" onclick="ESCUI.log(\'' + k + '\')">Save SBAR &amp; Log Consult Request (' + esc(d) + ")</button>" + line + "</div>";
    }).join("");
  }
  function log(path) { var p = host.patient(); if (!p || !host.logConsult) return; host.logConsult({ path: path, dest: ESC.PATHS[path].dest, title: ESC.PATHS[path].title, text: sbarText(p) }); render(); }
  function goConsults() { if (host.openConsults) host.openConsults(); }
  function ackConsult(i) { if (host.ackConsult) host.ackConsult(i); render(); paint(); }
  function sbarText(p) {
    var r = wardEval(p, true), txt = host.wardText(p);
    return ESC.sbar({ res: r, age: p.age, sex: p.sex, dx: host.dx(p), code: host.code(p), day: p.admitDate ? Math.max(1, Math.round((Date.parse(host.today()) - Date.parse(p.admitDate)) / 864e5) + 1) : "", tried: ESC.interventions(txt) });
  }
  function render() {
    var p = host.patient(), o = document.getElementById("escOv"); if (!p || !o) return;
    o.querySelector(".et").innerHTML = [["ed", "ED Screen"], ["ward", "Ward Escalation / Transfer Check"]].map(function (x) { return '<button type="button" class="' + (tab === x[0] ? "on" : "") + '" onclick="ESCUI.open(\'' + x[0] + "')\">" + x[1] + "</button>"; }).join("");
    o.querySelector(".ec").innerHTML = tab === "ed" ? edTab(p) : wardTab(p);
  }
  function open(t) {
    var p = host.patient(); if (!p) return; css(); tab = t === "ed" ? "ed" : "ward";
    if (!document.getElementById("escOv")) {
      var o = document.createElement("div"); o.id = "escOv"; o.innerHTML = '<div class="eb" role="dialog" aria-modal="true"><div class="eh"><b>Inpatient Escalation &amp; Service-Appropriateness Screen</b><button type="button" onclick="ESCUI.close()" aria-label="Close">✕</button></div><div class="et"></div><div class="ec"></div></div>';
      o.addEventListener("mousedown", function (e) { if (e.target === o) close(); }); document.body.appendChild(o); document.addEventListener("keydown", key, true);
    }
    render();
  }
  function key(e) { if (e.key === "Escape") { e.stopPropagation(); close(); } }
  function close() { var o = document.getElementById("escOv"); if (o) o.remove(); document.removeEventListener("keydown", key, true); }
  function tick(id, on) { var p = host.patient(); if (!p) return; p.escScreen = p.escScreen || { ticks: {} }; p.escScreen.ticks[id] = !!on; host.save(); render(); }
  function dismiss(path, on) { var p = host.patient(); if (!p) return; p.escOff = p.escOff || {}; if (on) p.escOff[path] = host.today(); else delete p.escOff[path]; host.save(); render(); paint(); }
  function copy() {
    var p = host.patient(); if (!p) return; var t = sbarText(p), done = function () { host.toast("SBAR escalation note copied."); };
    try { navigator.clipboard.writeText(t).then(done, function () { fb(t); done(); }); } catch (e) { fb(t); done(); }
  }
  function fb(t) { var ta = document.createElement("textarea"); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); } catch (e) {} ta.remove(); }
  function attach(h) { Object.keys(h).forEach(function (k) { host[k] = h[k]; }); css(); }
  root.ESCUI = { attach: attach, pill: pill, refresh: refresh, paint: paint, open: open, close: close, tick: tick, dismiss: dismiss, copy: copy, log: log, goConsults: goConsults, ackConsult: ackConsult, evalWard: wardEval, sbarText: sbarText };
})(window);
