/* Dx Plan tab: UI + chart reading (read-only). Logic is in ../../js/dx-plan.js, guideline data in ../../data/guidelines.json. */
(function () {
  "use strict";
  var DP = window.DxPlan, NB_KEY = "rounding-notebook-v1";
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); };
  var list = [], chart = null, loadError = "", openState = {}, ctx = null;

  function notebookPatient() {
    try { var S = JSON.parse(localStorage.getItem(NB_KEY) || "null"); return (S && (S.patients || []).filter(function (x) { return x.id === S.cur; })[0]) || null; } catch (e) { return null; }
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
    return { matches: DP.match(list, problems), allergy: allergy, renal: renal, who: who, label: label, notes: notes, meta: meta };
  }

  function ul(a) { return "<ul>" + (a || []).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>"; }
  function sec(g, key, title, html, open) {
    var k = g.id + ":" + key, o = k in openState ? openState[k] : open;
    return '<details class="s" data-k="' + esc(k) + '"' + (o ? " open" : "") + "><summary>" + esc(title) + "</summary>" + html + "</details>";
  }
  function card(g, m, on, open) {
    var checks = on
      ? '<div class="chk ' + ctx.allergy.level + '">' + esc(ctx.allergy.text) + "</div>" +
        '<div class="chk ' + ctx.renal.level + '">' + esc(ctx.renal.text) + (ctx.renal.level === "warn" ? " Renal dosing: " + esc(g.renal_notes) : "") + "</div>"
      : '<div class="chk unknown">Patient safety checks are off. Verify allergies and renal function.</div>';
    var o = g.id in openState ? openState[g.id] : open;
    return '<details class="g" data-k="' + esc(g.id) + '"' + (o ? " open" : "") + "><summary>" + esc(g.name) + ' <span class="badge">' + esc(DP.BADGE) + "</span>" +
      (m ? '<span class="why">Matched ' + esc(m.source) + " problem: " + esc(m.problem) + "</span>" : "") + '</summary><div class="body">' + checks +
      (g.severity_branches || []).map(function (b, i) {
        return sec(g, "b" + i, b.label, ul(["First line: " + b.first_line, "Allergy alternative: " + b.allergy_alternatives, "Duration: " + b.duration]), true);
      }).join("") +
      sec(g, "w", "Workup", ul(g.workup), false) + sec(g, "m", "Monitoring", ul(g.monitoring), false) + sec(g, "d", "Discharge readiness", ul(g.discharge_criteria), false) +
      sec(g, "r", "Renal notes", ul([g.renal_notes]), false) +
      '<div class="actions"><button type="button" class="act" data-copy="' + esc(g.id) + '">Copy Plan to Clipboard</button>' +
      '<button type="button" data-oe="' + esc(g.id) + '">Copy De-Identified Prompt for OpenEvidence</button></div>' +
      '<div class="src">' + esc(g.source) + " · reviewed " + esc(g.last_reviewed) + "</div></div></details>";
  }

  function render() {
    var on = DP.active(), lvlOff = DP.level() === 1, q = $("#q").value.trim();
    ctx = context();
    var t = $("#toggle");
    t.textContent = "Dx Plan: " + (on ? "ON" : "OFF"); t.setAttribute("aria-checked", String(on)); t.disabled = lvlOff;
    $("#notice").textContent = loadError || (lvlOff ? "The Assistant level is Off, so patient matching is off. Change the level to use it. Search still works."
      : !on ? "Patient matching and safety checks are off. Search still works." : ctx.notes.join(" "));
    $("#who").textContent = on ? ctx.label : "";
    $("#clear").hidden = !q;
    $("#chips").hidden = !!q;
    var byId = {}; if (on) ctx.matches.forEach(function (m) { byId[m.id] = m; });
    var shown = q ? DP.search(list, q) : list.filter(function (g) { return byId[g.id]; });
    $("#count").textContent = "Showing " + shown.length + " of " + list.length + " guidelines";
    var html = shown.map(function (g, i) { return card(g, byId[g.id], on, q ? i === 0 : true); }).join("");
    if (!shown.length && q) html = '<div class="empty">No local guideline matched \'' + esc(q) + "'.</div><button type=\"button\" class=\"act\" data-oe=\"\">Copy De-Identified Prompt for OpenEvidence</button>";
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
    var find = function (x) { return list.filter(function (g) { return g.id === x; })[0]; };
    var on = DP.active();
    if (id) copy(DP.planText(find(id), on ? { allergy: ctx.allergy, renal: ctx.renal } : null));
    else if (oe !== null) copy(DP.oePrompt({ term: oe ? find(oe).name : $("#q").value, meta: ctx.meta, age: on ? ctx.who.age : null, eGFR: on ? ctx.renal.value : null, betaLactam: on && ctx.allergy.hits.length > 0 }));
  });
  document.addEventListener("toggle", function (e) { var k = e.target.getAttribute && e.target.getAttribute("data-k"); if (k) openState[k] = e.target.open; }, true);

  /* the notebook's inline "Dx Plan" links leave the condition to show here */
  function takeQuery() {
    var q = null; try { q = localStorage.getItem(DP.QUERY_KEY); if (q) localStorage.removeItem(DP.QUERY_KEY); } catch (e) {}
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
  fetch("../../data/guidelines.json").then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (d) { list = d; render(); }, function () { loadError = "Could not load the local guideline file."; render(); });
  loadChart();
})();
