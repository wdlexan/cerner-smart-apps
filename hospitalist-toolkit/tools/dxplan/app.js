/* Dx Plan tab: UI + chart reading (read-only). Logic is in ../../js/dx-plan.js, guideline data in ../../data/guidelines.json. */
(function () {
  "use strict";
  var VER = String((document.currentScript || {}).src || "").split("?")[1] || "";   // same version as this script, so a cached older data file is never paired with newer code
  var DP = window.DxPlan, NB_KEY = "rounding-notebook-v1";
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); };
  var list = [], chart = null, loadError = "", openState = {}, ctx = null;

  var params = new URLSearchParams(location.search), pin = params.get("pid"), curAtLoad = null, lastPid = null;
  function store() { try { return JSON.parse(localStorage.getItem(NB_KEY) || "null"); } catch (e) { return null; } }
  /* the notebook's open patient; a pop-out opened for a particular patient keeps that one until the notebook moves to someone else */
  function notebookPatient() {
    var S = store(); if (!S) return null;
    if (curAtLoad === null) curAtLoad = S.cur;
    if (pin && S.cur !== curAtLoad) pin = null;
    var id = pin || S.cur;
    return (S.patients || []).filter(function (x) { return x.id === id; })[0] || null;
  }
  function ageFrom(dob) { var t = new Date(dob).getTime(); return isNaN(t) ? null : Math.floor((Date.now() - t) / (365.25 * 864e5)); }

  /* Whose data is this? Chart and notebook are only combined when they are the same person. */
  function context() {
    var nb = notebookPatient(), local = chart && /^pdfpt-nb-/.test(chart.id), c = local ? null : chart;   // a notebook copy is read from the notebook itself
    var useNb = !!nb && (!c || DP.samePatient(nb, c.id, c.patient)), notes = [];
    if (c && nb && !useNb) notes.push("The Rounding notebook patient is a different person, so notebook data is not used here.");
    if (!c && !nb) notes.push("No patient loaded. Open a patient in the Rounding notebook, or launch from Cerner, to match diagnoses.");
    if (c && c.failed.length) notes.push("Could not read from the chart: " + c.failed.join(", ") + ". Check these by hand.");
    var p = useNb ? nb : null;
    var problems = (c ? DP.conditionsToProblems(c.conditions) : []).concat(p ? DP.notebookProblems(p) : []);
    var who = { age: (c && c.patient && c.patient.birthDate ? ageFrom(c.patient.birthDate) : null) || (p && parseInt(p.age, 10)) || null,
      sex: (c && c.patient && c.patient.gender) || (p && p.sex) || "" };
    var allergy = DP.allergyCheck({ chart: c && c.allergies ? DP.fhirAllergies(c.allergies) : null, notebook: p ? DP.notebookAllergies(p) : [] });
    if (c && !c.allergies && allergy.level === "ok") allergy = { level: "unknown", hits: [], text: "Chart allergies could not be read. " + allergy.text + " Verify before prescribing." };
    var renal = DP.renal({ observations: c ? c.observations : [], notebook: p, who: who });
    var n = c && c.patient && (c.patient.name || [])[0];
    var label = [c ? "Chart: " + ((n && (n.text || [(n.given || []).join(" "), n.family].join(" ").trim())) || "patient") : "", p ? "Notebook: " + (p.name || "patient") : ""].filter(Boolean).join(" · ");
    var meta = { name: [p && p.name, n && (n.text || [(n.given || []).join(" "), n.family].join(" "))].filter(Boolean).join(" "), mrn: p && p.mrn, phn: p && p.phn, dob: (p && p.dob) || (c && c.patient && c.patient.birthDate),
      extraNames: nb ? [nb.name] : [] };
    return { patient: p, matches: DP.match(list, problems), allergy: allergy, renal: renal, who: who, label: label, notes: notes, meta: meta };
  }

  function ul(a) { return "<ul>" + (a || []).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>"; }
  function sec(g, key, title, html, open) {
    var k = g.id + ":" + key, o = k in openState ? openState[k] : open;
    return '<details class="s" data-k="' + esc(k) + '"' + (o ? " open" : "") + "><summary>" + esc(title) + "</summary>" + html + "</details>";
  }
  /* one tickable line; checked from the notebook lists, so nothing is stored here */
  function box(g, kind, item) {
    var p = ctx.patient, st = p ? DP.itemState(p, g, kind, item) : "";
    var beta = kind === "therapy" && ctx.allergy.hits.length && DP.betaDrug(item) ? ' <span class="tag beta">beta-lactam</span>' : "";
    return '<li><label><input type="checkbox" data-g="' + esc(g.id) + '" data-kind="' + kind + '" data-item="' + esc(item) + '"' + (st ? " checked" : "") + (!p || st === "listed" ? " disabled" : "") + "> <span>" + esc(item) + beta +
      (st === "listed" ? ' <span class="tag">already in notebook</span>' : "") + "</span></label></li>";
  }
  function boxes(g, kind, items) { return '<ul class="pick">' + (items || []).map(function (x) { return box(g, kind, x); }).join("") + "</ul>"; }
  function testSec(g, key, title) {
    var items = DP.options(g, key);
    var all = ctx.patient && items.length ? '<div class="all"><button type="button" data-all="1" data-g="' + esc(g.id) + '" data-list="' + key + '">Check all</button> <button type="button" data-all="0" data-g="' + esc(g.id) + '" data-list="' + key + '">Clear all</button></div>' : "";
    return sec(g, key, title, all + boxes(g, "test", items), true);
  }
  function branch(g, b, i) {
    var warn = ctx.allergy.level === "warn", safe = DP.options(b, "allergy_safe_options");
    var first = '<div class="sub">' + (warn && safe.length ? "Standard first line, check allergy" : "First line") + "</div>" + boxes(g, "therapy", DP.options(b, "first_line_options"));
    var alt = !safe.length ? "" : '<div class="' + (warn ? "safe" : "") + '"><div class="sub">' + (warn ? '<span class="tag beta">Beta-lactam allergy: choose from these first</span>' : "Options if beta-lactam allergy") + "</div>" + boxes(g, "therapy", safe) + "</div>";
    return sec(g, "b" + i, "Empiric Antibiotics / Therapy: " + b.label, (warn ? alt + first : first + alt) + '<div class="src">Duration: ' + esc(b.duration) + "</div>", true);
  }

  function card(g, m, open) {
    var checks = '<div class="chk ' + ctx.allergy.level + '">' + esc(ctx.allergy.text) + "</div>" +
      '<div class="chk ' + ctx.renal.level + '">' + esc(ctx.renal.text) + (ctx.renal.level === "warn" ? " Renal dosing: " + esc(g.renal_notes) : "") + "</div>" +
      (ctx.patient ? "" : '<div class="chk unknown">Open this patient in the Rounding notebook to tick items into their lists.</div>');
    var o = g.id in openState ? openState[g.id] : open;
    return '<details class="g" data-k="' + esc(g.id) + '"' + (o ? " open" : "") + "><summary>" + esc(g.name) + ' <span class="badge">' + esc(DP.BADGE) + "</span>" +
      (m ? '<span class="why">Matched ' + esc(m.source) + " problem: " + esc(m.problem) + "</span>" : "") + '</summary><div class="body">' + checks +
      (g.severity_branches || []).map(function (b, i) { return branch(g, b, i); }).join("") +
      (DP.testsOn() ? testSec(g, "workup_immediate", "Immediate Workup Tests") + testSec(g, "follow_up_tests", "Follow-Up / Repeat Tests") : "") +
      sec(g, "m", "Monitoring", ul(g.monitoring), false) + sec(g, "d", "Discharge readiness", ul(g.discharge_criteria), false) + sec(g, "r", "Renal notes", ul([g.renal_notes]), false) +
      '<div class="actions"><button type="button" class="act" data-copy="' + esc(g.id) + '">Copy Plan to Clipboard</button>' +
      '<button type="button" data-oe="' + esc(g.id) + '">Copy De-Identified Prompt for OpenEvidence</button></div>' +
      '<div class="src">' + esc(g.source) + " · reviewed " + esc(g.last_reviewed) + "</div></div></details>";
  }

  function localToday() { return new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10); }
  function byGuide(id) { return list.filter(function (g) { return g.id === id; })[0]; }
  /* The notebook page that can save for us: this tab's parent (toolkit) or the window that opened the pop-out, either the notebook itself or the toolkit holding it */
  function notebookWindow() {
    var seen = [window.opener, window.parent];
    for (var i = 0; i < seen.length; i++) {
      var w = seen[i];
      try {
        if (!w || w === window || w.closed) continue;
        if (typeof w.dxPlanApply === "function") return w;
        var fr = w.document.querySelector('#frames iframe[data-k="round"]');
        if (fr && fr.contentWindow && typeof fr.contentWindow.dxPlanApply === "function") return fr.contentWindow;
        if (w.parent && w.parent !== w) { fr = w.parent.document.querySelector('#frames iframe[data-k="round"]'); if (fr && typeof fr.contentWindow.dxPlanApply === "function") return fr.contentWindow; }
      } catch (e) {}
    }
    return null;
  }
  /* Write through an open notebook page so its screen and saved copy stay in step; otherwise write localStorage directly (other windows get the storage event). */
  function apply(g, kind, items, on) {
    if (!DP.active() || !ctx.patient) return;
    var id = ctx.patient.id, frame = notebookWindow();
    var ops = items.map(function (item) { return { g: { id: g.id, name: g.name, aliases: g.aliases }, kind: kind, item: item, on: on, betaLactam: ctx.allergy.hits.length > 0, eGFR: ctx.renal.level === "warn" ? ctx.renal.value : null }; });
    var saved = true;
    if (frame) ops.forEach(function (op) { saved = frame.dxPlanApply(id, op) && saved; });
    else {
      try {
        var S = JSON.parse(localStorage.getItem(NB_KEY)), p = S.patients.filter(function (x) { return x.id === id; })[0], today = localToday();
        if (!p) saved = false;
        else {
          var done = ops.map(function (op) { return DP.setItem(p, op, today); });
          if (done.indexOf("blocked") >= 0) saved = false;
          if (done.indexOf("added") >= 0 || done.indexOf("removed") >= 0) { S.savedAt = Date.now(); localStorage.setItem(NB_KEY, JSON.stringify(S)); }
        }
      } catch (e) { saved = false; }
    }
    render();
    if (!saved) $("#notice").textContent = "Could not save to the Rounding notebook. If a saved daily note is open for editing there, save or cancel it, then tick again.";
  }

  function render() {
    var on = DP.active(), lvlOff = DP.level() === 1, q = $("#q").value.trim();
    ctx = context();
    var pid = ctx.patient ? ctx.patient.id : null;   // another patient: drop the last patient's search so their card is not ticked by mistake
    if (lastPid && pid !== lastPid && q) { $("#q").value = q = ""; openState = {}; }
    lastPid = pid;
    var rt = $("#route"); rt.hidden = !(on && ctx.patient); rt.textContent = rt.hidden ? "" : DP.routeLabel(ctx.patient, localToday());
    var t = $("#toggle");
    t.textContent = "Dx Plan: " + (on ? "ON" : "OFF"); t.setAttribute("aria-checked", String(on)); t.disabled = lvlOff;
    $("#notice").textContent = loadError || (lvlOff ? "The Assistant level is Off, so Dx Plan cards are hidden. Change the level to use it."
      : !on ? "Dx Plan Agent is off, so cards are hidden. Items already ticked stay in the notebook. Turning it on here sets the Assistant to Custom." : ctx.notes.join(" "));
    $("#who").textContent = on ? ctx.label : "";
    $("#clear").hidden = !q;
    $("#chips").hidden = !!q || !on;
    var byId = {}; if (on) ctx.matches.forEach(function (m) { byId[m.id] = m; });
    var shown = !on ? [] : q ? DP.search(list, q) : list.filter(function (g) { return byId[g.id]; });
    $("#count").textContent = "Showing " + shown.length + " of " + list.length + " guidelines";
    var html = shown.map(function (g, i) { return card(g, byId[g.id], q ? i === 0 : true); }).join("");
    if (on && !shown.length && q) html = '<div class="empty">No local guideline matched \'' + esc(q) + "'.</div><button type=\"button\" class=\"act\" data-oe=\"\">Copy De-Identified Prompt for OpenEvidence</button>";
    else if (!shown.length && on && list.length) html = '<div class="empty">No active diagnosis matched a local guideline. Search or pick a condition above.</div>';
    $("#cards").innerHTML = html;
  }

  function copy(text) {
    var box = $("#previewBox"), area = $("#preview");
    box.hidden = false; area.value = text;
    var done = function (ok) { $("#copied").textContent = ok ? "Copied. Review the text below before pasting." : "Could not copy. Select the text below and copy it."; };
    var fallback = function () { area.select(); var ok = false; try { ok = document.execCommand("copy"); } catch (e) {} done(ok); };
    try { navigator.clipboard.writeText(text).then(function () { done(true); }, fallback); } catch (e) { fallback(); }
  }

  $("#chips").innerHTML = DP.CHIPS.map(function (c) { return '<button type="button" data-chip="' + c + '">' + c + "</button>"; }).join("");
  $("#toggle").addEventListener("click", function () { DP.setOn(!DP.isOn()); render(); });
  $("#q").addEventListener("input", function () { openState = {}; render(); });
  $("#clear").addEventListener("click", function () { $("#q").value = ""; openState = {}; render(); $("#q").focus(); });
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("button"); if (!b) return;
    var chip = b.getAttribute("data-chip"), id = b.getAttribute("data-copy"), oe = b.getAttribute("data-oe");
    if (chip) { $("#q").value = chip; openState = {}; render(); return; }
    var find = byGuide;
    var on = DP.active();
    var all = b.getAttribute("data-all");
    if (all !== null) { var g = byGuide(b.getAttribute("data-g")); apply(g, "test", DP.options(g, b.getAttribute("data-list")), all === "1"); return; }
    if (id) copy(DP.planText(find(id), on ? { allergy: ctx.allergy, renal: ctx.renal } : null));
    else if (oe !== null) copy(DP.oePrompt({ term: oe ? find(oe).name : $("#q").value, meta: ctx.meta, age: on ? ctx.who.age : null, eGFR: on ? ctx.renal.value : null, betaLactam: on && ctx.allergy.hits.length > 0 }));
  });
  document.addEventListener("change", function (e) {
    var c = e.target; if (!c.getAttribute || !c.getAttribute("data-item")) return;
    apply(byGuide(c.getAttribute("data-g")), c.getAttribute("data-kind"), [c.getAttribute("data-item")], c.checked);
  });
  document.addEventListener("toggle", function (e) { var k = e.target.getAttribute && e.target.getAttribute("data-k"); if (k) openState[k] = e.target.open; }, true);

  /* the notebook's inline "Dx Plan" links leave the condition to show here */
  function takeQuery() {
    var q = params.get("q"); params.delete("q");
    try { if (!q) { q = localStorage.getItem(DP.QUERY_KEY); if (q) localStorage.removeItem(DP.QUERY_KEY); } } catch (e) {}
    if (q) { $("#q").value = q; openState = {}; }
  }
  var timer = 0;
  window.addEventListener("storage", function (e) { clearTimeout(timer); timer = setTimeout(function () { if (e.key === DP.QUERY_KEY) takeQuery(); render(); }, 200); });

  function loadChart() {
    if (!window.FHIR) return;
    window.FHIR.oauth2.ready().then(function (client) {
      var pid = client.patient.id; if (!pid) return;
      var failed = [];
      var get = function (label, url) { return client.request(url, { pageLimit: 3, flat: true }).then(function (r) { return Array.isArray(r) ? r : []; }, function () { failed.push(label); return null; }); };
      return Promise.all([
        client.patient.read().catch(function () { failed.push("patient"); return null; }),
        get("problem list", "Condition?patient=" + pid + "&_count=100"),
        get("allergies", "AllergyIntolerance?patient=" + pid),
        get("labs", "Observation?patient=" + pid + "&category=laboratory&_count=200")
      ]).then(function (r) { chart = { id: String(pid), patient: r[0], conditions: r[1] || [], allergies: r[2], observations: r[3] || [], failed: failed }; render(); });
    }).catch(function () { /* not launched from a chart: notebook only */ });
  }

  takeQuery();
  render();
  fetch("../../data/guidelines.json?" + VER).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (d) { list = d; render(); }, function () { loadError = "Could not load the local guideline file."; render(); });
  loadChart();
})();
