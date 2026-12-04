/* Acuity x Discharge Readiness matrix for the patient roster. Classic script: window.AM + module.exports.
   Pure logic (classify / drop / counts) plus an HTML builder; the page (tools/round/index.html, block "Acuity x Discharge Readiness matrix") gathers each patient's facts (amInfo)
   from existing state and handles clicks, drag-and-drop and rendering. Manual overrides are stored on the patient as p.matrix = { acuity?, ready? } in rounding-notebook-v1.
   Unverified decision support: the tiers are suggestions from keyword / threshold rules; drag a card to correct it. */
(function (root) {
  "use strict";
  var ACU = ["high", "moderate", "low"], RDY = ["ready", "soon", "blocked"];
  var ACU_LABEL = { high: "High Acuity", moderate: "Moderate Acuity", low: "Low Acuity" }, RDY_LABEL = { ready: "Ready Today", soon: "1-2 Days", blocked: "Complex-Blocked" };
  var RDY_COLOR = { ready: "#15803d", soon: "#b45309", blocked: "#b91c1c" }, ACU_COLOR = { high: "#b91c1c", moderate: "#b45309", low: "#15803d" };
  var HEAT = { // soft cell tint: acuity row x readiness column (worse = redder, better = greener)
    "high|ready": "#fef9c3", "high|soon": "#fee2e2", "high|blocked": "#fecaca",
    "moderate|ready": "#ecfccb", "moderate|soon": "#fef9c3", "moderate|blocked": "#fee2e2",
    "low|ready": "#dcfce7", "low|soon": "#ecfccb", "low|blocked": "#fef9c3" };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var dayDiff = function (a, b) { return Math.round((Date.parse(b + "T12:00") - Date.parse(a + "T12:00")) / 864e5); };   // b - a, whole days

  /* info: { stability:'Stable'|'Watcher'|'Unstable'|'D/C Ready', dwHigh, dwWatch, critUnreviewed, ivActive, problemFlag, readyMarked, edd, today,
             barriers:{count, placement, med}, physioRed, override:{acuity,ready} } */
  function acuityAuto(i) {
    if (i.stability === "Unstable" || (i.dwHigh | 0) > 0 || (i.critUnreviewed | 0) > 0) return "high";
    if (i.stability === "Watcher" || (i.dwWatch | 0) > 0 || i.ivActive || i.problemFlag) return "moderate";
    return "low";
  }
  function readyAuto(i) {
    var b = i.barriers || {}, n = b.count | 0, edd = i.edd || "", d = edd && i.today ? dayDiff(i.today, edd) : null;
    if (n > 2 || b.placement || (b.med | 0) > 0 || i.stability === "Unstable" || (i.critUnreviewed | 0) > 0) return "blocked";
    if ((i.stability === "D/C Ready" || i.readyMarked || (d != null && d <= 0)) && n === 0 && !i.physioRed) return "ready";
    return "soon";   // EDD in 1-2 days, 1-2 open barriers, or nothing documented against discharge yet
  }
  function classify(i) {
    var ov = i.override || {}, a = acuityAuto(i), r = readyAuto(i);
    return { acuity: ACU.indexOf(ov.acuity) >= 0 ? ov.acuity : a, ready: RDY.indexOf(ov.ready) >= 0 ? ov.ready : r, auto: { acuity: a, ready: r },
      manual: { acuity: ACU.indexOf(ov.acuity) >= 0, ready: RDY.indexOf(ov.ready) >= 0 } };
  }
  /* dropping a card on a cell: keep an override only for a dimension that differs from the automatic tier. returns the new p.matrix (or null when nothing is overridden) */
  function applyDrop(auto, target) {
    var m = {}; if (target.acuity !== auto.acuity) m.acuity = target.acuity; if (target.ready !== auto.ready) m.ready = target.ready;
    return m.acuity || m.ready ? m : null;
  }
  /* info.verify = number of drug classes (diuretic, RAAS, SGLT2i, insulin, anticoagulant) started / held / dose-changed in the last 24 h (RW.medChanges24); info.verifyTip = the prompts */
  var verifyN = function (i) { return (i && i.verify) | 0; };
  var hahBadge = function (c, i) { return c.acuity !== "high" && !!(i.ivActive || i.monitoring); };
  /* rows: [{ id, room, name, tag, info }] -> { cells:{"high|ready":[row...]}, rows:[...with .c], ready, high } */
  function build(list) {
    var cells = {}, out = [];
    ACU.forEach(function (a) { RDY.forEach(function (r) { cells[a + "|" + r] = []; }); });
    (list || []).forEach(function (x) { var c = classify(x.info || {}); var row = Object.assign({}, x, { c: c, hah: hahBadge(c, x.info || {}) }); cells[c.acuity + "|" + c.ready].push(row); out.push(row); });
    var rk = function (r) { var m = String(r.room || "~").match(/\d+/); return m ? +m[0] : 1e9; };
    Object.keys(cells).forEach(function (k) { cells[k].sort(function (a, b) { return rk(a) - rk(b) || String(a.room || "").localeCompare(String(b.room || "")); }); });
    return { cells: cells, rows: out, ready: out.filter(function (r) { return r.c.ready === "ready"; }).length, high: out.filter(function (r) { return r.c.acuity === "high"; }).length };
  }
  var initials = function (n) { var p = String(n || "").replace(/[(),]/g, " ").split(/\s+/).filter(Boolean); if (!p.length) return "?"; return (p.length > 1 ? p[1][0] + p[0][0] : p[0].slice(0, 2)).toUpperCase(); };
  var countText = function (m) { return m.ready + " Ready Today | " + m.high + " High Acuity"; };

  function cardHtml(r) {
    var ov = r.c.manual.acuity || r.c.manual.ready;
    return '<div class="amcard" draggable="true" data-id="' + esc(r.id) + '" ondragstart="amDrag(event,this)" ondragend="amDragEnd(this)" onclick="amOpen(\'' + esc(r.id) + '\')" title="' + esc((r.name || "Unnamed") + " — click to open the chart; drag to another cell to override") + '">' +
      '<div class="amtop"><b>' + esc(r.room || "—") + '</b><span>' + esc(initials(r.name)) + "</span>" +
      (r.elos ? '<span class="elos ' + esc(r.elos.cls) + '" title="' + esc(r.elos.tip) + '">' + esc(r.elos.short) + "</span>" : "") + (verifyN(r.info) ? '<span class="ambadge vfy" title="' + esc((r.info.verifyTip || "Medication change in the last 24 h") + "") + '">⟳ Verify</span>' : "") + (r.hah ? '<span class="ambadge hah" title="Moderate/low acuity with IV or monitoring needs: possible Hospital at Home">HaH</span>' : "") +
      (ov ? '<span class="ambadge ov" title="Tier set by you (drag keeps it). Click to go back to automatic" onclick="event.stopPropagation();amReset(\'' + esc(r.id) + '\')">✎ ↺</span>' : "") + "</div>" +
      (r.tag ? '<div class="amtag">' + esc(r.tag) + "</div>" : "") + "</div>";
  }
  function html(list) {
    var m = build(list), h = '<div class="amwrap"><div class="amhead"><b>⊞ Acuity × Discharge Readiness</b><span class="amsum">' + esc(countText(m)) + '</span><span class="mut">Click a card to open the chart · drag a card to override its tier · ✎ = set by you</span></div><div class="amgrid">';
    h += '<div class="amcorner"></div>' + RDY.map(function (r) { return '<div class="amch" style="border-top-color:' + RDY_COLOR[r] + ';color:' + RDY_COLOR[r] + '">' + RDY_LABEL[r] + "</div>"; }).join("");
    ACU.forEach(function (a) {
      var rowN = RDY.reduce(function (n, r) { return n + m.cells[a + "|" + r].length; }, 0);
      h += '<div class="amrh" style="border-left-color:' + ACU_COLOR[a] + ';color:' + ACU_COLOR[a] + '">' + ACU_LABEL[a] + ' <span class="amn">' + rowN + "</span></div>";
      RDY.forEach(function (r) {
        var cs = m.cells[a + "|" + r];
        h += '<div class="amcell" style="background:' + HEAT[a + "|" + r] + '" ondragover="amOver(event,this)" ondragleave="this.classList.remove(\'over\')" ondrop="amDrop(event,\'' + a + "','" + r + '\',this)"><div class="amcn"><span class="amn" title="' + cs.length + ' patient' + (cs.length === 1 ? "" : "s") + '">' + cs.length + "</span></div>" + cs.map(cardHtml).join("") + "</div>";
      });
    });
    return h + "</div></div>";
  }
  var CSS = ".amwrap{max-width:1200px}.amhead{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:8px}.amsum{background:#eef2ff;border:1px solid #c7d2fe;color:#3730a3;border-radius:12px;padding:1px 10px;font-weight:600;font-size:12.5px}" +
    ".amgrid{display:grid;grid-template-columns:110px repeat(3,minmax(190px,1fr));gap:6px}.amch,.amrh{font-weight:700;font-size:13px;background:#fff;border:1px solid #e5e7eb;border-radius:6px;padding:6px 8px}.amch{border-top:4px solid}.amrh{border-left:5px solid;display:flex;align-items:flex-start;justify-content:space-between}" +
    ".amcell{min-height:84px;border:1px solid #e5e7eb;border-radius:8px;padding:6px;position:relative;display:flex;flex-direction:column;gap:5px}.amcell.over{outline:3px dashed #2563eb;outline-offset:-3px}.amcn{position:absolute;top:4px;right:6px}" +
    ".amn{display:inline-block;min-width:18px;text-align:center;background:#111827;color:#fff;border-radius:9px;padding:0 5px;font-size:11px;font-weight:700}.amcell .amn{background:rgba(17,24,39,.65)}" +
    ".amcard{background:#fff;border:1px solid #d1d5db;border-radius:6px;padding:4px 7px;font-size:12.5px;cursor:grab;box-shadow:0 1px 2px rgba(0,0,0,.08);margin-right:22px}.amcard:hover{border-color:#2563eb}.amcard.dragging{opacity:.4}" +
    ".ambadge.vfy{background:#fef3c7;color:#92400e;border:1px solid #fcd34d}.amtop{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.amtag{color:#4b5563;font-size:11.5px;margin-top:1px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ambadge{border-radius:8px;padding:0 6px;font-size:10.5px;font-weight:700}.ambadge.hah{background:#0e7490;color:#fff}.ambadge.ov{background:#fef3c7;color:#92400e;cursor:pointer}" +
    "@media print{.amcard{box-shadow:none}}";
  var api = { ACU: ACU, RDY: RDY, ACU_LABEL: ACU_LABEL, RDY_LABEL: RDY_LABEL, acuityAuto: acuityAuto, readyAuto: readyAuto, classify: classify, applyDrop: applyDrop, build: build, html: html, countText: countText, verifyN: verifyN, initials: initials, CSS: CSS };
  root.AM = api; if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
