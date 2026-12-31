/* Dx Plan tab: UI + chart reading (read-only). Logic is in ../../js/dx-plan.js, guideline data in ../../data/guidelines.json. */
(function () {
  "use strict";
  var VER = String((document.currentScript || {}).src || "").split("?")[1] || "";   // same version as this script, so a cached older data file is never paired with newer code
  var DP = window.DxPlan, CU = window.DxPlanCustom, NAV = window.DxPlanNav, NB_KEY = "rounding-notebook-v1";
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); };
  var active = "", lit = "";   // ids: picked from the selector; highlighted now (the pick, else the top search hit)
  var pill = "all", navHtml = "", navClosed = {};   // selector: system pill, last drawn list, groups closed by hand
  var base = [], list = [], edit = null, chart = null, loadError = "", openState = {}, ctx = null;
  var MT = window.DxModTab, cardTab = {};   // cards showing their Toolkit Tab (this window only)
  var whyEdit = null, whySeen = {}, evOpen = {};   // the one rationale being typed; kept here so a redraw does not lose it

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

  function ul(g, a) { return '<ul class="pick">' + (a || []).filter(Boolean).map(function (x) { return '<li class="order"><span class="info">' + esc(x) + "</span>" + why(g, x) + "</li>"; }).join("") + "</ul>"; }
  var COUNTED = /monitor|discharge|renal/i;
  function sec(g, key, title, html, open) {
    var k = g.id + ":" + key, o = k in openState ? openState[k] : open;
    return '<details class="s" data-k="' + esc(k) + '"' + (o ? " open" : "") + "><summary>" + esc(title) + (COUNTED.test(title) ? ' <span class="tag n">' + (html.match(/<li class="order">/g) || []).length + "</span>" : "") + "</summary>" + html + "</details>";
  }
  /* one tickable line; checked from the notebook lists, so nothing is stored here */
  function box(g, kind, item) {
    var p = ctx.patient, st = p ? DP.itemState(p, g, kind, item) : "";
    var beta = kind === "therapy" && ctx.allergy.hits.length && DP.betaDrug(item) ? ' <span class="tag beta">beta-lactam</span>' : "";
    return '<li class="order"><label><input type="checkbox" data-g="' + esc(g.id) + '" data-kind="' + kind + '" data-item="' + esc(item) + '"' + (st ? " checked" : "") + (!p || st === "listed" ? " disabled" : "") + "> <span>" + esc(item) + beta +
      (st === "listed" ? ' <span class="tag">already in notebook</span>' : "") + "</span></label>" + why(g, item) + "</li>";
  }
  /* escaped text with its http(s) addresses as links; trailing punctuation stays outside the link */
  function linked(t) {
    return String(t).split(/(https?:\/\/[^\s<>"']+)/).map(function (part, i) {
      if (!(i % 2)) return esc(part);
      var url = part.replace(/[.,;:!?)\]]+$/, "");
      return '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(url) + "</a>" + esc(part.slice(url.length));
    }).join("");
  }
  /* beside the checkbox and outside its label, collapsed behind [i] or G/C. Copied text, ticks and prompts use the order label (data-item) alone. */
  function why(g, item) {
    var key = g.id + "\n" + item, n = whySeen[key] = (whySeen[key] || 0) + 1, text = CU.rationale(g.id, item);   // n: the same order can be on a card twice
    var at = ' data-g="' + esc(g.id) + '" data-order="' + esc(item) + '" data-n="' + n + '"';
    if (whyEdit && whyEdit.key === key && whyEdit.n === n) {
      return '<span class="rat editingWhy" data-export="false"><input type="text" class="whyText" value="' + esc(whyEdit.text) + '" aria-label="Why: ' + esc(item) + '" placeholder="Why (no patient details)">' +
        '<button type="button" class="mini" data-why="save">Save</button><button type="button" class="mini" data-why="cancel">Cancel</button></span>';
    }
    var open = !!evOpen[key + "\n" + n], trial = DP.hasTrial(text), tip = trial ? "Evidence" : "Guideline / Consensus \u2014 no landmark trial attached";
    return '<button type="button" class="evBtn' + (trial ? "" : " gc") + '" data-export="false" data-ev="' + esc(key + "\n" + n) + '" aria-expanded="' + open + '" title="' + tip + '" aria-label="' + tip + ": " + esc(item) + '">' + (trial ? "i" : "G/C") + "</button>" +
      '<div class="rat evBox" data-export="false"' + (open ? "" : " hidden") + ">" + (text ? linked(text) : "No rationale added yet.") + ' <button type="button" class="whyBtn" data-why="open"' + at + ' title="Edit why" aria-label="Edit why">\u270e</button></div>';
  }
  function toggleEvidence(b) {
    var k = b.getAttribute("data-ev"), open = b.getAttribute("aria-expanded") !== "true";
    evOpen[k] = open; b.setAttribute("aria-expanded", String(open));
    if (b.nextElementSibling) b.nextElementSibling.hidden = !open;
  }
  function saveWhy() {
    if (!whyEdit) return true;
    var i = whyEdit.key.indexOf("\n");
    if (!CU.setRationale(whyEdit.key.slice(0, i), whyEdit.key.slice(i + 1), whyEdit.text)) { $("#notice").textContent = "Could not save the why: browser storage is full or blocked."; return false; }
    whyEdit = null; return true;
  }
  function whyAction(b) {
    var act = b.getAttribute("data-why");
    if (act === "cancel") { whyEdit = null; render(); return; }
    if (!saveWhy()) return;   // opening another one saves the one being typed
    if (act === "open") {
      var id = b.getAttribute("data-g"), item = b.getAttribute("data-order");
      whyEdit = { key: id + "\n" + item, n: +b.getAttribute("data-n"), text: CU.rationale(id, item), fresh: true };
    }
    render();
  }
  function boxes(g, kind, items, tests) { return '<ul class="pick">' + (items || []).map(function (x) { return box(g, tests && tests.indexOf(x) >= 0 ? "test" : kind, x); }).join("") + "</ul>"; }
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

  function banners(g) {
    var renal = g.doc ? CU.renalLines(g).join(" ") : g.renal_notes;
    return '<div class="chk ' + ctx.allergy.level + '">' + esc(ctx.allergy.text) + "</div>" +
      '<div class="chk ' + ctx.renal.level + '">' + esc(ctx.renal.text) + (ctx.renal.level === "warn" && renal ? " Renal dosing: " + esc(renal) : "") + "</div>" +
      (ctx.patient ? "" : '<div class="chk unknown">Open this patient in the Rounding notebook to tick items into their lists.</div>');
  }
  function note(t) { return t ? '<div class="src note">' + esc(t) + "</div>" : ""; }
  /* a section's paragraph, line breaks kept; "|| Why:" rationale is not shown as part of it */
  function para(t) { t = DP.noWhy(t).trim(); return t ? '<div class="para">' + esc(t) + "</div>" : ""; }
  function aePara(g, s) { return window.AELink ? window.AELink.paraHtml(g, s) : ""; }   // pop-out only: what the Autoimmune tool sent
  /* a section of an edited or pasted plan, drawn like the built-in ones */
  function docSec(g, s) {
    var mon = s.type !== "test" && /monitor/i.test(s.title);   // monitoring lines are ticked into the notebook, never as drugs
    if (s.type === "info") return sec(g, s.id, s.title, note(s.note) + para(s.notes) + aePara(g, s) + (mon ? boxes(g, "monitor", s.items) : ul(g, s.items)), false);
    if (s.type === "test") {
      if (!g.custom && !DP.testsOn() && !aePara(g, s)) return "";   // workup sent by the Autoimmune tool is always shown
      var all = ctx.patient && s.items.length ? '<div class="all"><button type="button" data-all="1" data-g="' + esc(g.id) + '" data-list="' + esc(s.id) + '">Check all</button> <button type="button" data-all="0" data-g="' + esc(g.id) + '" data-list="' + esc(s.id) + '">Clear all</button></div>' : "";
      return sec(g, s.id, s.title, note(s.note) + para(s.notes) + aePara(g, s) + all + boxes(g, "test", s.items), true);
    }
    var warn = ctx.allergy.level === "warn", std = g.sections ? "Standard" : "First line", bottom = /^duration\b/i.test(s.note);   // a duration line stays under the drugs, any other note sits under the heading
    var first = (s.safe.length ? '<div class="sub">' + (warn ? (g.sections ? "Standard" : "Standard first line") + ", check allergy" : std) + "</div>" : "") + boxes(g, mon ? "monitor" : "therapy", s.items, s.tests);
    var alt = !s.safe.length ? "" : '<div class="' + (warn ? "safe" : "") + '"><div class="sub">' + (warn ? '<span class="tag beta">Beta-lactam allergy: choose from these first</span>' : "Options if beta-lactam allergy") + "</div>" + boxes(g, mon ? "monitor" : "therapy", s.safe) + "</div>";
    return sec(g, s.id, s.title, (bottom ? "" : note(s.note)) + para(s.notes) + aePara(g, s) + (warn ? alt + first : first + alt) + (bottom ? note(s.note) : ""), true);
  }
  function sections(g) {
    if (g.doc) return note(g.doc.note) + g.doc.sections.map(function (s) { return docSec(g, s); }).join("");
    return (g.severity_branches || []).map(function (b, i) { return branch(g, b, i); }).join("") +
      (DP.testsOn() ? testSec(g, "workup_immediate", "Immediate Workup Tests") + testSec(g, "follow_up_tests", "Follow-Up / Repeat Tests") : "") +
      sec(g, "m", "Monitoring", boxes(g, "monitor", g.monitoring), false) + sec(g, "d", "Discharge readiness", ul(g, g.discharge_criteria), false) + sec(g, "r", "Renal notes", ul(g, [g.renal_notes]), false);
  }

  /* ---------- reference PDFs (../../js/dx-plan-files.js): shown on the card and in the editor only, never copied or ticked anywhere ---------- */
  var FL = window.DxPlanFiles, PHI = "Reference PDFs only \u2014 no patient details / PHI.";
  var WHERE = { drive: "Google Drive", url: "Link", "local-idb": "This device only" };
  var attsOf = function (g) { return (g.doc ? g.doc.attachments : g.attachments) || []; };
  function chips(atts, gid, editing) {
    return '<ul class="atts">' + atts.map(function (a) {
      var at = ' data-att="' + esc(a.id) + '" data-g="' + esc(gid) + '"';
      return '<li><span class="attName">\ud83d\udcc4 ' + esc(a.name) + '</span><span class="tag">' + WHERE[a.source] + (a.size ? " \u00b7 " + FL.size(a.size) : "") + "</span>" +
        '<button type="button" class="mini" data-attact="open"' + at + ">Open</button>" +
        (editing && a.source === "local-idb" ? '<button type="button" class="mini" data-attact="upload"' + at + ' title="Upload to the toolkit\u2019s Google Drive folder so it opens on other devices">\u2601 Upload to Drive</button>' : "") +
        (editing ? '<button type="button" class="mini danger" data-attact="remove"' + at + ">Remove</button>" : "") + "</li>";
    }).join("") + "</ul>";
  }
  function viewAtts(g) {
    var a = attsOf(g);
    return a.length ? '<div class="refs" data-export="false"><div class="sub">Reference PDFs</div>' + chips(a, g.id) + '<div class="src">' + PHI + "</div></div>" : "";
  }
  function attachInner() {
    return (edit.draft.attachments.length ? chips(edit.draft.attachments, edit.id, true) : "") +
      '<div class="attRow"><input type="text" id="attName" class="grow" autocomplete="off" aria-label="PDF title" placeholder="PDF title"><input type="url" id="attUrl" class="grow" autocomplete="off" aria-label="PDF link" placeholder="Paste URL / Google Drive link"><button type="button" data-attact="addurl">Attach link</button></div>' +
      '<div class="attRow"><button type="button" data-attact="pick">Select local PDF file</button><input type="file" id="attFile" accept=".pdf,application/pdf" hidden></div>' +
      '<div id="attMsg" class="meta" role="status">' + esc(edit.attMsg) + "</div>";
  }
  function attachBox() { return '<fieldset class="attach" data-export="false"><legend>Attach PDF</legend><div class="chk unknown">' + PHI + '</div><div id="attBox">' + attachInner() + "</div></fieldset>"; }
  function drawAtts(msg) { if (!edit) return; edit.attMsg = msg || ""; var box = $("#attBox"); if (box) box.innerHTML = attachInner(); }
  function attSay(msg) { edit.attMsg = msg; var el = $("#attMsg"); if (el) el.textContent = msg; }
  /* -> false when what is typed is not a usable link (nothing typed is fine) */
  function addUrl() {
    var u = $("#attUrl"), n = $("#attName"); if (!u) return true;
    var raw = u.value.trim(), name = n.value.trim();
    if (!raw && !name) return true;
    var url = CU.webUrl(raw);
    if (!url) { attSay("Paste a full link starting with https://"); u.focus(); return false; }
    if (!name) { attSay("Give the PDF a title."); n.focus(); return false; }
    edit.draft.attachments.push({ id: FL.newId(), name: name, type: "pdf", source: CU.linkSource(url), url: url, addedAt: new Date().toISOString() });
    edit.dirty = true; drawAtts(""); return true;
  }
  /* a picked file waits in memory until Save Changes, so Cancel leaves nothing behind */
  function pickFile(input) {
    var f = input.files[0], session = edit; if (!f) return;
    input.value = "";
    FL.check(f).then(function (problem) {
      if (edit !== session) return;
      if (problem) { attSay(problem); return; }
      var a = { id: FL.newId(), name: f.name, type: "pdf", source: "local-idb", size: f.size, addedAt: new Date().toISOString() };
      edit.files[a.id] = f; edit.draft.attachments.push(a); edit.dirty = true;
      drawAtts("Added " + f.name + " (" + FL.size(f.size) + "). Press Save Changes to keep it.");
    });
  }
  function openPdf(a) {
    var lost = "\u201c" + a.name + "\u201d is not stored on this device. Attach it again, or use a Drive link so it works everywhere.";
    if (a.url) { window.open(a.url, "_blank", "noopener,noreferrer"); return; }
    var w = window.open("", "_blank");   // opened inside the tap, filled once the file has been read
    if (!w) { $("#notice").textContent = "The browser blocked the new window. Allow pop-ups and tap Open again."; return; }
    w.opener = null;
    var waiting = edit && edit.files[a.id];
    (waiting ? Promise.resolve(waiting) : FL.get(a.id)).then(function (blob) {
      if (!blob) { w.close(); $("#notice").textContent = lost; return; }
      var url = URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
      w.location.replace(url);
      setTimeout(function () { URL.revokeObjectURL(url); }, 6e5);
    }, function () { w.close(); $("#notice").textContent = lost; });
  }
  function uploadPdf(a) {
    var session = edit;
    driveRun("Uploading to Google Drive\u2026", "Google Drive upload failed", function () { uploadPdf(a); }, function () {
      return Promise.resolve(session.files[a.id] || FL.get(a.id)).then(function (blob) {
        if (!blob) throw new Error("That file is not stored on this device.");
        return FL.upload(a.name, blob);
      }).then(function (link) {
        a.source = "drive"; a.url = link;
        if (edit !== session) { driveSay("Uploaded " + a.name + " to Drive, but the plan was closed, so the link was not saved.", true); return; }
        delete edit.files[a.id]; edit.dirty = true; drawAtts("");
        driveSay("Uploaded " + a.name + " to " + GD_FOLDER_NAME + ". Press Save Changes to keep the link.");
      });
    });
  }
  function attAction(b) {
    var act = b.getAttribute("data-attact"), id = b.getAttribute("data-att");
    if (act === "addurl") { addUrl(); return; }
    if (act === "pick") { $("#attFile").click(); return; }
    var atts = edit && edit.id === b.getAttribute("data-g") ? edit.draft.attachments : attsOf(byGuide(b.getAttribute("data-g")) || {});
    var a = atts.filter(function (x) { return x.id === id; })[0]; if (!a) return;
    if (act === "open") openPdf(a);
    else if (act === "upload") uploadPdf(a);
    else if (act === "remove") { atts.splice(atts.indexOf(a), 1); delete edit.files[a.id]; edit.dirty = true; drawAtts("Removed " + a.name + ". Press Save Changes to keep this."); }
  }
  /* run a change to the stored plans, then delete the bytes of files that no plan lists any more */
  function tidyFiles(change) {
    var before = CU.localFileIds(), result = change(), after = CU.localFileIds();
    before.forEach(function (id) { if (after.indexOf(id) < 0) FL.del(id).catch(function () {}); });
    return result;
  }

  function card(g, m, open) {
    var o = g.id in openState ? openState[g.id] : open;
    return '<details class="g' + (g.id === lit ? " on" : "") + '" data-k="' + esc(g.id) + '"' + (o ? " open" : "") + "><summary>" + esc(g.name) + ' <span class="badge">' + esc(DP.BADGE) + "</span>" + (g.edited ? '<span class="badge edited">Edited</span>' : g.ai ? '<span class="badge ai">AI draft, not verified</span>' : g.custom ? '<span class="badge custom">Pasted</span>' : "") + (g.merged ? '<span class="badge custom" title="Plans with the same title are shown as one. Saving this card keeps one copy.">Merged duplicates</span>' : "") +
      '<button type="button" class="editBtn" data-edit="' + esc(g.id) + '">Edit</button>' +
      (m ? '<span class="why">Matched ' + esc(m.source) + " problem: " + esc(m.problem) + "</span>" : "") + '</summary><div class="body">' + banners(g) + MT.tabs(g, sections(g) + viewAtts(g) + '<div data-links="' + esc(g.id) + '" data-export="false"></div><div data-imgs="' + esc(g.id) + '" data-export="false"></div>' +
      '<div class="actions"><button type="button" class="act" data-copy="' + esc(g.id) + '">Copy Plan to Clipboard</button>' +
      '<button type="button" data-oe="' + esc(g.id) + '">Copy De-Identified Prompt for OpenEvidence</button></div>' +
      '<div class="metaStrip">' + (g.custom ? (g.ai ? "AI draft from Google Gemini, not verified: check every item and dose. Saved in this browser" : "Pasted plan, saved in this browser") + (g.doc.updated ? " " + esc(g.doc.updated) : "") : esc(g.source) + " · " + (/^not yet/i.test(g.last_reviewed) ? "" : "reviewed ") + esc(g.last_reviewed) + (g.edited ? " · edited locally " + esc(g.doc.updated) : "")) + "</div>", cardTab[g.id]) + "</div></details>";
  }

  /* ---------- edit mode: the draft lives in memory until Save Changes ---------- */
  function ta(cls, attrs, value, label) { return '<textarea class="' + cls + '" rows="' + Math.max(1, Math.ceil(String(value).length / 70), String(value).split("\n").length) + '" aria-label="' + esc(label) + '" ' + attrs + ">" + esc(value) + "</textarea>"; }
  function tool(act, attrs, text, label, off) { return '<button type="button" class="mini" data-ed="' + act + '" ' + attrs + ' title="' + label + '" aria-label="' + label + '"' + (off ? " disabled" : "") + ">" + text + "</button>"; }
  var WHY_HINT = "Why / Rationale (optional, no patient details)";
  function editList(s, i, key) {
    var a = s[key], at = 'data-s="' + i + '" data-l="' + key + '"';
    return '<ul class="editList">' + a.map(function (x, j) {
      var here = at + ' data-i="' + j + '"';
      return '<li><div class="grow">' + ta("itemBox", here + ' data-f="item"', x, "Item") + '<input type="text" class="whyIn" data-f="why" ' + here + ' value="' + esc(s[key + "Why"][j]) + '" placeholder="' + WHY_HINT + '" aria-label="Why for item ' + (j + 1) + '"></div>' + tool("up", here, "&#8593;", "Move item up", !j) + tool("down", here, "&#8595;", "Move item down", j === a.length - 1) + tool("del", here, "&#10005;", "Delete item") + "</li>";
    }).join("") + '</ul><div class="addRow"><div class="grow"><textarea class="itemBox" rows="4" placeholder="+ Add item (Enter adds it)" aria-label="New item" data-new="' + key + '" data-s="' + i + '"></textarea><input type="text" class="whyIn" placeholder="' + WHY_HINT + '" aria-label="Why for new item" data-newwhy="' + key + '" data-s="' + i + '"></div><button type="button" data-ed="add" ' + at + ">+ Add item</button></div>";
  }
  function editor(g) {
    var d = edit.draft, n = d.sections.length;
    return '<div class="g editing">' + banners(g) +
      '<label class="fld">Title<input type="text" data-f="title" value="' + esc(d.title) + '"></label>' +
      (g.custom ? '<label class="fld">Keywords / aliases, comma separated<input type="text" data-f="keywords" value="' + esc(edit.keywords) + '"></label>' : "") +
      (g.custom || d.note ? '<label class="fld">Note under the title' + ta("", 'data-f="planNote"', d.note, "Note under the title") + "</label>" : "") +
      attachBox() +
      d.sections.map(function (s, i) {
        var at = 'data-s="' + i + '"', k = "edit:" + s.id, open = k in openState ? openState[k] : true;
        return '<details class="s" data-k="' + esc(k) + '"' + (open ? " open" : "") + "><summary>" + esc(s.title || "Section") + "</summary>" +
          '<div class="addRow"><input type="text" class="grow head" data-f="stitle" ' + at + ' value="' + esc(s.title) + '" aria-label="Section header">' + tool("sup", at, "&#8593;", "Move section up", !i) + tool("sdown", at, "&#8595;", "Move section down", i === n - 1) + tool("sdel", at, "&#10005;", "Delete section") + "</div>" +
          (/\n/.test(s.note) ? ta("noteBox", at + ' data-f="snote" placeholder="Duration or subtitle note"', s.note, "Duration or subtitle note")
            : '<input type="text" class="noteBox" data-f="snote" ' + at + ' value="' + esc(s.note) + '" placeholder="Duration or subtitle note" aria-label="Duration or subtitle note">') +
          '<textarea class="paraBox" rows="5" data-f="snotes" ' + at + ' placeholder="Paragraph notes (optional, no patient details)" aria-label="Paragraph notes">' + esc(s.notes) + "</textarea>" + editList(s, i, "items") +
          (s.safe.length || /^b\d+$/.test(s.id) ? '<div class="sub">Options if beta-lactam allergy</div>' + editList(s, i, "safe") : "") + "</details>";
      }).join("") +
      '<div class="actions"><button type="button" data-ed="addsec">+ Add section</button></div>' +
      '<div class="actions"><button type="button" class="act" data-ed="save">Save Changes</button><button type="button" data-ed="cancel">Cancel</button>' +
      (g.edited ? '<button type="button" data-ed="reset">Reset to Default</button>' : "") + (g.custom ? '<button type="button" class="danger" data-ed="delete">Delete plan</button>' : "") + "</div></div>";
  }
  function startEdit(id) {
    var g = byGuide(id); if (!g) return;
    var d = JSON.parse(JSON.stringify(g.doc || CU.toDoc(g)));
    whyEdit = null;
    d.sections.forEach(function (s) { ["items", "safe"].forEach(function (k) { s[k + "Why"] = s[k].map(function (x) { return CU.rationale(id, x); }); }); });
    d.attachments = d.attachments || [];
    edit = { id: id, draft: d, keywords: (g.keywords || []).join(", "), dirty: false, drawn: false, files: {}, attMsg: "" };
    render();
  }
  function stopEdit() { edit = null; render(); }
  function redraw() { edit.drawn = false; render(); }
  function move(a, i, by) { var x = a.splice(i, 1)[0]; a.splice(i + by, 0, x); }
  function newBox(attr, key, i) { return document.querySelector("#cards [" + attr + '="' + key + '"][data-s="' + i + '"]'); }
  /* what was typed against each line; only a changed why is written, so a line listed twice is not wiped by its untouched copy */
  function saveWhys(id, d) {
    var changed = {}, ok = true;
    d.sections.forEach(function (s) { ["items", "safe"].forEach(function (k) { s[k].forEach(function (x, j) {
      var label = x.replace(/\s+/g, " ").trim(), why = String(s[k + "Why"][j] || "").replace(/\s+/g, " ").trim();
      if (label && why !== CU.rationale(id, label) && !changed["=" + label]) changed["=" + label] = { label: label, why: why };
    }); }); });
    Object.keys(changed).forEach(function (k) { ok = CU.setRationale(id, changed[k].label, changed[k].why) && ok; });
    return ok;
  }
  function oneLine(t) { return t.replace(/\s+/g, " ").trim(); }
  function editAction(b) {
    if (edit.saving) return;
    var act = b.getAttribute("data-ed"), g = byGuide(edit.id), d = edit.draft;
    var i = +b.getAttribute("data-s"), key = b.getAttribute("data-l"), j = +b.getAttribute("data-i"), s = d.sections[i];
    if (act === "cancel") { if (!edit.dirty || confirm("Discard your unsaved changes?")) stopEdit(); return; }
    if (act === "reset") { if (confirm("Reset this guideline to the built-in version? Your local edits are removed.")) { tidyFiles(function () { CU.resetOverride(g.id); }); stopEdit(); } return; }
    if (act === "delete") { if (confirm("Delete this pasted plan" + (g.merged ? " and its duplicate copies" : "") + "? Items already ticked stay in the notebook.")) { tidyFiles(function () { (g.merged || []).concat(g.id).forEach(CU.removeCustom); }); stopEdit(); } return; }
    if (act === "save") {
      if (!d.title.trim()) { $("#notice").textContent = "A title is needed before saving."; return; }
      if (!addUrl()) return;   // a link still waiting in its boxes is saved too
      // text still waiting in an "+ Add item" box is saved too
      [].forEach.call(document.querySelectorAll("#cards [data-new]"), function (x) {
        var n = +x.getAttribute("data-s"), k = x.getAttribute("data-new"), w = newBox("data-newwhy", k, n);
        if (x.value.trim()) { d.sections[n][k].push(oneLine(x.value)); d.sections[n][k + "Why"].push(w.value.trim()); x.value = w.value = ""; }
      });
      // "order || Why: x" typed into an order box moves to its why box (a why already typed there wins)
      d.sections.forEach(function (s) { ["items", "safe"].forEach(function (k) { s[k].forEach(function (x, j) { var p = CU.split(x); s[k][j] = p.text; if (!s[k + "Why"][j]) s[k + "Why"][j] = p.why; }); }); });
      d.updated = localToday();
      var original = base.filter(function (x) { return x.id === g.id; })[0];
      var session = edit, finish = function () {
        session.saving = false;
        var ok = tidyFiles(function () {
          var saved = g.custom ? !!CU.saveCustom(g.id, d, session.keywords) : CU.saveOverride(original, d);
          if (!saved || !saveWhys(g.id, d)) return false;
          if (g.merged) CU.settle(g.id, g.merged);
          return true;
        });
        if (!ok) { redraw(); $("#notice").textContent = "Could not save: browser storage is full or blocked. Your changes are still on screen."; return; }
        stopEdit();
      };
      var waiting = d.attachments.filter(function (a) { return session.files[a.id]; });
      if (!waiting.length) { finish(); return; }
      session.saving = true;
      Promise.all(waiting.map(function (a) { return FL.put(a.id, session.files[a.id]); })).then(function () { if (edit === session) finish(); }, function () {
        session.saving = false;
        if (edit === session) attSay("Could not store the PDF on this device (storage full, blocked or private browsing). Remove it or attach a link instead, then Save.");
      });
      return;
    }
    if (act === "up") { move(s[key], j, -1); move(s[key + "Why"], j, -1); }
    else if (act === "down") { move(s[key], j, 1); move(s[key + "Why"], j, 1); }
    else if (act === "del") { s[key].splice(j, 1); s[key + "Why"].splice(j, 1); }
    else if (act === "add") {
      var box = newBox("data-new", key, i), v = oneLine(box.value);
      if (!v) { box.focus(); return; }
      s[key].push(v); s[key + "Why"].push(newBox("data-newwhy", key, i).value.trim());
    } else if (act === "sup") move(d.sections, i, -1);
    else if (act === "sdown") move(d.sections, i, 1);
    else if (act === "sdel") { if (!confirm("Delete the section \"" + s.title + "\" and its items?")) return; d.sections.splice(i, 1); }
    else if (act === "addsec") d.sections.push({ id: "n" + Date.now().toString(36), type: "therapy", title: "New section", note: "", items: [], safe: [], itemsWhy: [], safeWhy: [] });
    edit.dirty = true; redraw();
    if (act === "add") { var next = document.querySelector('#cards [data-new="' + key + '"][data-s="' + i + '"]'); if (next) next.focus(); }
  }
  function editInput(el) {
    var f = el.getAttribute("data-f"); if (!edit || !f) return false;
    var s = edit.draft.sections[+el.getAttribute("data-s")];
    if (f === "title") edit.draft.title = el.value;
    else if (f === "keywords") edit.keywords = el.value;
    else if (f === "planNote") edit.draft.note = el.value;
    else if (f === "stitle") { s.title = el.value; el.closest("details").querySelector("summary").textContent = el.value || "Section"; }
    else if (f === "snote") s.note = el.value;
    else if (f === "snotes") s.notes = el.value;
    else if (f === "item" || f === "why") s[el.getAttribute("data-l") + (f === "why" ? "Why" : "")][+el.getAttribute("data-i")] = el.value;
    edit.dirty = true; return true;
  }

  /* ---------- no plan found -> draft one in Gemini. Only the de-identified diagnosis words go into the prompt. ---------- */
  var genTerm = "";
  function alsoIn(q) {
    var m = DP.mentions(list, q);
    return !m.length ? "" : '<div class="src also">Also mentioned in: ' + m.map(function (g) { return '<button type="button" class="linkBtn" data-chip="' + esc(g.name) + '">' + esc(g.name) + "</button>"; }).join(", ") + "</div>";
  }
  function emptyState(q) {
    return '<div class="noPlan"><h2>No Dx Plan found for "' + esc(q) + '"</h2><div class="actions"><button type="button" class="act" data-gen="open">Generate with Gemini</button>' +
      '<button type="button" data-add="1">Paste / Add Manually</button><button type="button" data-oe="">Copy De-Identified Prompt for OpenEvidence</button></div>' + alsoIn(q) + "</div>";
  }
  function genModal() {
    var m = $("#genModal"); if (m) return m;
    m = document.createElement("div"); m.id = "genModal"; m.className = "overlay"; m.hidden = true;
    m.innerHTML = '<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="genHead"><div class="top"><h1 id="genHead">Generate with Gemini</h1><button type="button" data-gen="close" aria-label="Close">&#10005;</button></div>' +
      '<label class="fld">Prompt (diagnosis words only, no patient details. Check it before sending)<textarea id="gPrompt" rows="11" readonly></textarea></label>' +
      '<div class="actions"><button type="button" class="act" data-gen="go">Copy Prompt &amp; Open Gemini</button></div><div id="gMsg" class="meta" role="status"></div>' +
      '<div id="gStep2" hidden><label class="fld">Paste Gemini\'s Dx Plan output below to save to app or download as JSON<textarea id="gText" rows="10"></textarea></label>' +
      '<div class="chk unknown">AI output can be wrong. Check every item and dose against a current guideline before using it.</div>' +
      '<div class="actions"><button type="button" class="act" data-gen="save">Save to App</button><button type="button" data-gen="download">Download JSON</button></div>' +
      '<div id="gCount" class="meta" role="status"></div><div id="gPreview"></div></div></div>';
    document.body.appendChild(m);
    $("#gText").addEventListener("input", function () {
      var d = $("#gText").value.trim() ? CU.parseGemini($("#gText").value, genTerm).doc : null;
      $("#gCount").textContent = d ? countText(d) : ""; $("#gPreview").innerHTML = d ? previewHtml(d) : "";
    });
    return m;
  }
  function openGen() {
    var term = CU.safeTerm($("#q").value, ctx.meta);
    if (term.length < 3) { $("#notice").textContent = "Search for the diagnosis name only (no patient details) to generate a plan."; return; }
    var m = genModal();
    if (term !== genTerm) { genTerm = term; $("#gText").value = ""; $("#gStep2").hidden = true; $("#gCount").textContent = $("#gPreview").innerHTML = ""; }
    $("#gPrompt").value = CU.geminiPrompt(term); $("#gMsg").textContent = ""; m.hidden = false;
  }
  function goGemini() {
    var area = $("#gPrompt"), msg = $("#gMsg");
    var done = function (ok) { msg.innerHTML = (ok ? "Prompt copied. Paste it into Gemini, then bring the answer back here." : "Could not copy. Select the prompt above and copy it.") +
      ' <a href="https://gemini.google.com/app" target="_blank" rel="noopener noreferrer">Open Gemini</a> if no tab opened.'; };
    var fallback = function () { area.select(); var ok = false; try { ok = document.execCommand("copy"); } catch (e) {} done(ok); };
    // the copy starts first, while this window still has focus; the tab must open inside the same click
    try { navigator.clipboard.writeText(area.value).then(function () { done(true); }, fallback); } catch (e) { fallback(); }
    window.open("https://gemini.google.com/app", "_blank", "noopener,noreferrer");
    $("#gStep2").hidden = false;
  }
  function genParsed() {
    var t = $("#gText").value;
    var r = t.trim() ? CU.parseGemini(t, genTerm) : null;
    if (!r || !r.doc.sections.some(function (s) { return s.items.length; })) { $("#gCount").textContent = "Paste Gemini's answer first: it needs headings and lines starting with -."; return null; }
    r.doc.updated = localToday();
    var words = r.keywords.slice();
    if (words.map(DP.norm).indexOf(DP.norm(genTerm)) < 0) words.push(genTerm);   // so the search that found nothing now finds it
    r.keywords = words;
    return r;
  }
  function download(name, text) {
    var a = document.createElement("a"), url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }
  function genAction(b) {
    var act = b.getAttribute("data-gen");
    if (act === "open") { openGen(); return; }
    if (act === "close") { genModal().hidden = true; return; }
    if (act === "go") { goGemini(); return; }
    var r = genParsed(); if (!r) return;
    if (act === "download") {
      var g = CU.toGuideline(r.doc, r.keywords, true);
      download("dxplan-" + g.id + ".json", JSON.stringify(g, null, 2)); $("#gCount").textContent = "Downloaded dxplan-" + g.id + ".json"; return;
    }
    var id = CU.saveCustom("", r.doc, r.keywords, "gemini");
    if (!id) { $("#gCount").textContent = "Could not save: browser storage is full or blocked. Use Download JSON."; return; }
    genModal().hidden = true; genTerm = "";
    $("#q").value = r.doc.title; openState = {}; openState[id] = true;
    render();
  }

  /* ---------- paste / add a plan, export and import ---------- */
  function modal() {
    var m = $("#addModal"); if (m) return m;
    m = document.createElement("div"); m.id = "addModal"; m.className = "overlay"; m.hidden = true;
    m.innerHTML = '<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="addHead"><div class="top"><h1 id="addHead">Paste / Add Dx Plan</h1><button type="button" data-m="close" aria-label="Close">&#10005;</button></div>' +
      '<label class="fld">Title<input type="text" id="mTitle" autocomplete="off"></label>' +
      '<label class="fld">Keywords / aliases (optional, comma separated)<input type="text" id="mKeys" autocomplete="off" placeholder="e.g. cirrhosis, hepatic encephalopathy"></label>' +
      '<label class="fld">Plan text<textarea id="mText" rows="12" placeholder="1. Ascites\n- Diagnostic paracentesis\n- Sodium restriction\n\nMonitoring:\n- Daily weights"></textarea></label>' +
      '<div class="src">A line ending in ":" or a numbered heading starts a section. Lines starting with - * &#8226; or [ ] become checkboxes; add "|| Why: reason" to a line for a rationale. Other lines become notes. Saved in this browser only: do not paste patient identifiers.</div>' +
      '<div class="actions"><button type="button" data-m="preview">Parse &amp; Preview</button><button type="button" class="act" data-m="save">Save Plan</button><button type="button" data-m="close">Cancel</button></div>' +
      '<div id="mMsg" class="meta" role="status"></div><div id="mPreview"></div>' +
      '<div class="actions backup"><span class="src">Backup of edits and pasted plans:</span><button type="button" data-m="export">Export JSON</button><button type="button" data-m="import">Import JSON</button><input type="file" id="mFile" accept=".json,application/json" hidden></div></div>';
    document.body.appendChild(m);
    $("#mFile").addEventListener("change", importFile);
    return m;
  }
  function say(t) { $("#mMsg").textContent = t; }
  function parsed() {
    var title = $("#mTitle").value.trim(), text = $("#mText").value;
    if (!title) { say("Enter a title."); $("#mTitle").focus(); return null; }
    if (!text.trim()) { say("Paste the plan text."); $("#mText").focus(); return null; }
    var d = CU.parse(text, title);
    if (!d.sections.length) { say("No sections or bullet points found. Start items with - and headings with a number or a trailing colon."); return null; }
    return d;
  }
  function countText(d) { return d.sections.length + " section(s), " + d.sections.reduce(function (a, s) { return a + s.items.length; }, 0) + " checkbox item(s). Check nothing was missed before saving."; }
  function previewHtml(d) {
    return note(d.note) + d.sections.map(function (s) {
      return '<details class="s" open><summary>' + esc(s.title) + (s.type === "test" ? ' <span class="tag">tests: also go to Tests to review</span>' : "") + "</summary>" + note(s.note) + para(s.notes) +
        '<ul class="pick">' + s.items.map(function (x) { var p = CU.split(x); return '<li class="order"><label><input type="checkbox" disabled> <span>' + esc(p.text) + "</span></label>" + (p.why ? '<span class="rat">\u2014 ' + esc(p.why) + "</span>" : "") + "</li>"; }).join("") + "</ul></details>";
    }).join("");
  }
  function preview(d) { say(countText(d)); $("#mPreview").innerHTML = previewHtml(d); }
  function modalAction(b) {
    var act = b.getAttribute("data-m"), m = modal();
    if (act === "close") { m.hidden = true; return; }
    if (act === "preview") { var p = parsed(); if (p) preview(p); else $("#mPreview").innerHTML = ""; return; }
    if (act === "save") {
      var d = parsed(); if (!d) return;
      d.updated = localToday();
      var id = CU.saveCustom("", d, $("#mKeys").value);
      if (!id) { say("Could not save: browser storage is full or blocked."); return; }
      m.hidden = true; $("#mTitle").value = $("#mKeys").value = $("#mText").value = ""; $("#mPreview").innerHTML = ""; say("");
      if (!edit) { $("#q").value = d.title; openState = {}; openState[id] = true; }
      render(); return;
    }
    if (act === "export") {
      download("dxplan-backup-" + localToday() + ".json", CU.exportJson()); say("Backup file downloaded."); return;
    }
    if (act === "import") $("#mFile").click();
  }
  function importFile() {
    var f = $("#mFile").files[0]; if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      $("#mFile").value = "";
      var data = CU.readImport(String(r.result)), no = data ? Object.keys(data.overrides).length : 0, nc = data ? data.custom.length : 0, nw = data ? Object.keys(data.rationale || {}).length : 0;
      if (!data || !(no + nc + nw)) { say("That file holds no Dx Plan backup."); return; }
      if (!confirm("Import " + nc + " pasted plan(s) and " + no + " edited guideline(s)? A plan already here with the same id is replaced.")) return;
      say(CU.applyImport(data) ? "Imported " + nc + " pasted plan(s) and " + no + " edited guideline(s)." : "Could not save: browser storage is full or blocked.");
      render();
    };
    r.readAsText(f);
  }

  /* ---------- Google Drive: save / load the plans (../../js/dx-plan-drive.js; sign-in helpers ../../js/gdrive-core.js) ---------- */
  var DR = window.DxPlanDrive, driveBusy = false, driveFiles = [], driveName = "", driveRetry = null;
  var RESET = '<button type="button" data-drive="cid">\ud83d\udd11 Client ID</button> <button type="button" data-drive="reset">\u27f2 Reset Drive auth</button>';
  function driveShow(html, warn) {
    var el = $("#drive"); el.hidden = !html; el.className = "drive" + (warn ? " warn" : "");
    el.innerHTML = html ? html + ' <button type="button" data-drive="close" aria-label="Close">\u2715</button>' : "";
  }
  function driveSay(msg, warn) { driveShow("<span>" + esc(msg) + "</span> " + RESET, warn); }
  function driveCidForm() {
    var cur = gdCid();
    driveShow('<label class="grow"><b>Google OAuth Client ID</b> (type: Web application). Kept only in this browser.<input type="text" id="driveCid" value="' + esc(cur) + '" placeholder="123456-abc.apps.googleusercontent.com"></label> <button type="button" class="act" data-drive="cidsave">Save</button>');
    $("#driveCid").focus();
  }
  function driveFail(e, what, retry) {
    if (e && e.needCid) { driveRetry = retry; driveCidForm(); return; }
    driveSay(what + ": " + (e && e.taken ? e.message : gdExplain(e)) + " Your plans are still saved in this browser.", true);
  }
  /* gdToken has to start straight from the tap, so nothing is awaited before it */
  function driveRun(busyText, what, retry, work) {
    if (driveBusy) return;
    var token = gdToken(true);
    driveBusy = true; driveShow("<span>" + esc(busyText) + "</span>");
    token.then(work).catch(function (e) { driveFail(e, what, retry); }).then(function () { driveBusy = false; });
  }
  function driveForm() {
    if (edit && edit.dirty) { driveSay("Save or cancel the plan you are editing first.", true); return; }
    gdLoad().catch(function () {});
    driveShow('<label class="grow">File name<input type="text" id="driveName" autocomplete="off" value="' + esc(driveName || DR.DEF) + '"></label> <button type="button" class="act" data-drive="save">Save</button>');
    $("#driveName").focus(); $("#driveName").select();
  }
  function driveSave() {
    var f = $("#driveName"); if (f) driveName = f.value;
    if (!saveWhy()) return;
    if (!base.length) { driveSay("The guidelines are still loading. Try again in a moment.", true); return; }
    var name = DR.fileName(driveName);
    driveRun("Saving to Google Drive\u2026", "Google Drive save failed", driveSave, function () {
      return DR.save(name, DR.snapshot(CU.merge(base))).then(function (r) {
        driveName = r.name;
        driveSay((r.created ? "Saved to Drive: " : "Updated in Drive: ") + GD_FOLDER_NAME + " / " + r.name + " (" + new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) + ")");
        render();
      });
    });
  }
  function drivePick() {
    if (edit && edit.dirty) { driveSay("Save or cancel the plan you are editing first.", true); return; }
    driveRun("Looking in the Drive folder\u2026", "Could not list the Drive folder", drivePick, function () {
      return DR.list().then(function (files) {
        driveFiles = files;
        if (!files.length) { driveSay("No Dx Plan files in " + GD_FOLDER_NAME + " yet."); return; }
        driveShow('<span class="grow">Choose a Dx Plan file to load:</span><span class="files">' + files.map(function (f, i) {
          return '<button type="button" data-drive="load" data-i="' + i + '">' + esc(f.name) + ' <span class="when">' + esc(new Date(f.modifiedTime).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })) + "</span></button>";
        }).join("") + "</span>");
      });
    });
  }
  function driveLoad(i) {
    var f = driveFiles[i]; if (!f) return;
    if (!confirm("Load \u201c" + f.name + "\u201d from Google Drive? A plan already here with the same id is replaced; your other plans are kept.")) return;
    driveRun("Loading from Google Drive\u2026", "Could not load that file", function () { driveLoad(i); }, function () {
      return DR.load(f.id).then(function (data) {
        if (!data) { driveSay("\u201c" + f.name + "\u201d holds no saved Dx Plans.", true); return; }
        if (!CU.applyImport(data)) { driveSay("Could not save: browser storage is full or blocked.", true); return; }
        driveName = f.name; edit = null; whyEdit = null; render();
        driveSay("Loaded " + f.name + ": " + data.custom.length + " pasted plan(s), " + Object.keys(data.overrides).length + " edited guideline(s).");
      });
    });
  }
  function driveAction(b) {
    var act = b.getAttribute("data-drive");
    if (act === "open-save") driveForm();
    else if (act === "save") driveSave();
    else if (act === "open-load") drivePick();
    else if (act === "load") driveLoad(+b.getAttribute("data-i"));
    else if (act === "close") driveShow("");
    else if (act === "cid") { driveRetry = null; driveCidForm(); }
    else if (act === "cidsave") {
      var v = $("#driveCid").value.trim(); if (!v) { $("#driveCid").focus(); return; }
      var kept = gdCidStore(v);
      gdTok = null; gdExp = 0; var next = driveRetry; driveRetry = null;
      if (next) next(); else driveSay(kept ? "Client ID saved." : "This browser would not store the Client ID; it is used until you reload.", !kept);
    } else if (act === "reset") {
      gdForget(); driveRetry = null;
      if (gdCid()) driveSay("Drive sign-in cleared; the Client ID is kept."); else driveCidForm();
    }
  }
  setTimeout(function () { if (navigator.onLine) gdLoad().catch(function () {}); }, 1500);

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
    var ops = items.map(function (item) { return { g: { id: g.id, name: g.name, aliases: g.aliases, keepText: !!g.doc }, kind: kind, item: item, why: CU.rationale(g.id, item), section: DP.sectionOf(g, item, kind), on: on, betaLactam: ctx.allergy.hits.length > 0, eGFR: ctx.renal.level === "warn" ? ctx.renal.value : null }; });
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

  window.addEventListener("storage", function (e) { if (e.key === CU.CKEY && !edit && !whyEdit) render(); });   // plans added by Load Bundle
  var aeHost = {
    list: function () { return list; }, patient: function () { return ctx && ctx.patient; }, query: function () { return $("#q").value; },
    current: function () { var g = byGuide((edit && edit.id) || lit); return g ? g.name : ""; },
    shows: function (id) { return lit === id || (edit && edit.id === id) || openState[id] === true || ctx.matches.some(function (m) { return m.id === id; }); },
    busy: function () { return !!(edit || whyEdit); }, openCard: function (id) { openState[id] = true; }, apply: apply, render: function () { render(); }
  };
  function render() {
    draw();
    if (window.AELink) window.AELink.render(aeHost);
    [].forEach.call(document.querySelectorAll("#cards details.g[open]"), mountImages);
  }
  /* ---------- attached images (../../js/image-attachments.js): one gallery per plan, drawn when its card is open ---------- */
  var IA = window.ImageAttachments, imgCard = "";   // the plan last clicked or focused gets a pasted picture
  function mountImages(cardEl) {
    var links = cardEl.querySelector("[data-links]");   // reference links (../../js/dx-ref-links.js), just above the images
    if (window.DxRefLinks && links && !links.firstChild) window.DxRefLinks.mount(links, links.getAttribute("data-links"));
    var host = cardEl.querySelector("[data-imgs]");
    if (IA && host && !host.fia) IA.mount(host, "dx:" + host.getAttribute("data-imgs"));
  }
  ["pointerdown", "focusin"].forEach(function (ev) {
    $("#cards").addEventListener(ev, function (e) { var c = e.target.closest && e.target.closest("details.g"); if (c) imgCard = c.getAttribute("data-k"); });
  });
  document.addEventListener("paste", function (e) {
    var files = IA && !edit ? IA.pastedImages(e) : [];
    if (!files.length || [].some.call(document.querySelectorAll(".overlay"), function (m) { return !m.hidden; })) return;
    var open = [].slice.call(document.querySelectorAll("#cards details.g[open]"));
    var target = open.filter(function (c) { return c.getAttribute("data-k") === imgCard; })[0] || (open.length === 1 ? open[0] : null);
    e.preventDefault();
    if (!target) { $("#notice").textContent = "Click inside an open plan first, then paste the picture."; return; }
    mountImages(target);
    var host = target.querySelector("[data-imgs]");
    if (host && host.fia) host.fia.add(files);
  });
  function draw() {
    var on = DP.active(), lvlOff = DP.level() === 1, q = $("#q").value.trim();
    list = base.length ? CU.merge(base) : CU.merge([]);
    ctx = context();
    var pid = ctx.patient ? ctx.patient.id : null;   // another patient: drop the last patient's search so their card is not ticked by mistake
    if (lastPid && pid !== lastPid && q) { $("#q").value = q = ""; openState = {}; }
    if (lastPid && pid !== lastPid) active = "";
    lastPid = pid;
    var rt = $("#route"); rt.hidden = !(on && ctx.patient); rt.textContent = rt.hidden ? "" : DP.routeLabel(ctx.patient, localToday());
    var t = $("#toggle");
    t.textContent = "Dx Plan: " + (on ? "ON" : "OFF"); t.setAttribute("aria-checked", String(on)); t.disabled = lvlOff;
    $("#notice").textContent = loadError || (lvlOff ? "The Assistant level is Off, so Dx Plan cards are hidden. Change the level to use it."
      : !on ? "Dx Plan Agent is off, so cards are hidden. Items already ticked stay in the notebook. Turning it on here sets the Assistant to Custom." : ctx.notes.join(" "));
    $("#who").textContent = on ? ctx.label : "";
    $("#clear").hidden = !q || !!edit;
    $("#q").disabled = !!edit;
    $("#nav").hidden = !on || !!edit;
    if ($("#nav").hidden) showNav(false);
    var head = document.querySelector(".meta.head");   // pop-out: the filter bar sticks under the patient strip
    if (head) $("#nav").style.top = head.offsetHeight + "px";
    var byId = {}; if (on) ctx.matches.forEach(function (m) { byId[m.id] = m; });
    // no search: every guideline, the ones matching this patient first and open, the rest closed
    var shown = !on ? [] : q ? DP.search(list, q) : list.filter(function (g) { return byId[g.id]; }).concat(list.filter(function (g) { return !byId[g.id]; }));
    lit = active || (q && shown.length ? shown[0].id : "");
    drawNav();
    $("#count").textContent = "Showing " + shown.length + " of " + list.length + " guidelines";
    if (edit && !byGuide(edit.id)) edit = null;   // removed in another window
    if (edit) {   // only the card being edited; it is redrawn only by editor actions, so typing is never interrupted
      var cards = $("#cards");
      if (!on) { cards.innerHTML = ""; edit.drawn = false; }
      else if (!edit.drawn) { var y = window.scrollY; cards.innerHTML = editor(byGuide(edit.id)); edit.drawn = true; window.scrollTo(0, y || 0); }
      else { var old = cards.querySelectorAll(".chk"), tmp = document.createElement("div"); tmp.innerHTML = banners(byGuide(edit.id)); [].forEach.call(tmp.children, function (n, i) { if (old[i]) old[i].replaceWith(n); }); }
      return;
    }
    var typing = $("#cards .whyText"), focused = typing && document.activeElement === typing, caret = focused ? typing.selectionStart : null;
    whySeen = {};
    var html = shown.map(function (g, i) { return card(g, byId[g.id], q ? i === 0 : !!byId[g.id]); }).join("");
    if (on && !q && shown.length && !Object.keys(byId).length) html = '<div class="empty">No active diagnosis matched a local guideline. All guidelines are listed below.</div>' + html;
    if (on && !shown.length && q.length >= 3) html = emptyState(q);
    else if (on && !shown.length && q) html = '<div class="empty">No local guideline matched \'' + esc(q) + "'.</div><button type=\"button\" class=\"act\" data-oe=\"\">Copy De-Identified Prompt for OpenEvidence</button>" + alsoIn(q);
    $("#cards").innerHTML = html;
    var input = $("#cards .whyText");
    if (input && (focused || whyEdit.fresh)) { input.focus(); if (caret != null) input.setSelectionRange(caret, caret); }
    if (whyEdit) whyEdit.fresh = false;
  }

  /* the selector: filter + system pills, Recent / Pinned, then collapsible system groups with full titles */
  function navItem(g, pinned) {
    var on = g.id === lit;
    return '<span class="navItem"><button type="button" class="pick1' + (on ? ' on" aria-current="true' : "") + '" data-g="' + esc(g.id) + '" data-jump="1" title="' + esc(g.name) + '">' + esc(g.name) + "</button>" +
      '<button type="button" class="pin" data-pin="' + esc(g.id) + '" aria-pressed="' + pinned + '" title="' + (pinned ? "Unpin " : "Pin ") + esc(g.name) + '" aria-label="' + (pinned ? "Unpin " : "Pin ") + esc(g.name) + '">' + (pinned ? "\u2605" : "\u2606") + "</button></span>";
  }
  function drawNav() {
    var q = $("#navQ").value.trim(), pins = NAV.pinned(), row = NAV.row(list), sets = NAV.groups(list, q, pill);
    var pills = [["all", "All"]].concat(NAV.SYSTEMS.filter(function (s) { return s[0] !== "other"; }));
    var html = '<div class="pills">' + pills.map(function (s) { return '<button type="button" data-pill="' + s[0] + '" aria-pressed="' + (pill === s[0]) + '">' + esc(s[1]) + "</button>"; }).join("") + "</div>" +
      (row.length ? '<div class="navSub">Recent / Pinned</div><div class="navGrid">' + row.map(function (r) { return navItem(r.g, r.pinned); }).join("") + "</div>" : "") +
      (sets.length ? sets.map(function (s) {
        var open = !!q || !navClosed[s.key];
        return '<details class="navGroup" data-nav="' + s.key + '"' + (open ? " open" : "") + "><summary>" + esc(s.label) + ' <span class="tag">' + s.items.length + '</span></summary><div class="navGrid">' +
          s.items.map(function (g) { return navItem(g, pins.indexOf(g.id) >= 0); }).join("") + "</div></details>";
      }).join("") : '<div class="empty">No diagnosis matches this filter.</div>');
    var body = $("#navBody");
    if (html !== navHtml) { var y = body.scrollTop; body.innerHTML = navHtml = html; body.scrollTop = y; }   // unchanged buttons keep keyboard focus
  }
  /* the diagnosis drawer: closed until the filter bar is used; it never takes height from the plan */
  function showNav(open) {
    var body = $("#navBody"), t = $("#navToggle"), label = (open ? "Hide" : "Show") + " diagnosis list";
    body.hidden = !open;
    t.setAttribute("aria-expanded", String(open)); t.title = label; t.setAttribute("aria-label", label); t.textContent = open ? "\u25b4" : "\u25be";
    if (open) body.style.maxHeight = Math.max(160, window.innerHeight - $("#nav").getBoundingClientRect().bottom - 8) + "px";
  }
  function jump(id) {
    if (edit || !byGuide(id)) return;
    active = id; openState[id] = true;
    NAV.touch(id);
    if ($("#q").value.trim()) $("#q").value = "";   // the picked guideline must be on screen, whatever was searched
    render();
    showNav(false); $("#navQ").value = ""; $("#navQ").blur(); drawNav();
    var c = [].filter.call(document.querySelectorAll("#cards details.g"), function (d) { return d.getAttribute("data-k") === id; })[0], nav = $("#nav");
    if (c) { c.open = true; c.style.scrollMarginTop = ((parseFloat(getComputedStyle(nav).top) || 0) + nav.offsetHeight + 4) + "px"; c.scrollIntoView({ block: "start" }); }
  }

  function copy(text) {
    var box = $("#previewBox"), area = $("#preview");
    box.hidden = false; area.value = text;
    box.scrollIntoView({ block: "nearest" });
    var done = function (ok) { $("#copied").textContent = ok ? "Copied. Review the text below before pasting." : "Could not copy. Select the text below and copy it."; };
    var fallback = function () { area.select(); var ok = false; try { ok = document.execCommand("copy"); } catch (e) {} done(ok); };
    try { navigator.clipboard.writeText(text).then(function () { done(true); }, fallback); } catch (e) { fallback(); }
  }

  /* Guideline / Toolkit Tab inside a card. Handled here so the press goes no further (no form submit, no card toggle). */
  $("#cards").addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("button[data-modtab], button[data-openmod]"); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    var box = b.closest("details.g"), tab = b.getAttribute("data-modtab");
    if (tab) {
      cardTab[box.getAttribute("data-k")] = tab === "tool";
      [].forEach.call(box.querySelectorAll("[data-modtab]"), function (x) { x.setAttribute("aria-selected", String(x === b)); });
      [].forEach.call(box.querySelectorAll("[data-modpane]"), function (x) { x.hidden = x.getAttribute("data-modpane") !== tab; });
      return;
    }
    var g = byGuide(b.getAttribute("data-openmod")); if (!g) return;
    var m = MT.map(g), msg = box.querySelector(".modMsg");
    MT.open({ slug: m.slug, domain: m.domain, tool: b.getAttribute("data-tool") }, function (t) { msg.textContent = t; });
  });
  /* [i] and its links: the press stops here, so it never reaches the checkbox or the card */
  $("#cards").addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("button[data-ev], .evBox a"); if (!t) return;
    e.stopPropagation();
    if (t.tagName === "BUTTON") { e.preventDefault(); toggleEvidence(t); }
  });
  $("#navQ").addEventListener("input", function () { showNav(true); drawNav(); });
  ["focus", "click"].forEach(function (ev) { $("#navQ").addEventListener(ev, function () { showNav(true); }); });
  $("#navToggle").addEventListener("click", function () { showNav($("#navBody").hidden); });
  /* capture: a press inside the list redraws it, so ask before the pressed button is replaced */
  document.addEventListener("click", function (e) { if (!$("#nav").contains(e.target)) showNav(false); }, true);
  $("#nav").addEventListener("focusout", function (e) { if (e.relatedTarget && !$("#nav").contains(e.relatedTarget)) showNav(false); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !$("#navBody").hidden) { e.preventDefault(); showNav(false); $("#navQ").blur(); } });   // preventDefault: Esc closes the list and does not also return to the notebook (return-pill.js)
  $("#toggle").addEventListener("click", function () { DP.setOn(!DP.isOn()); render(); });
  $("#q").addEventListener("input", function () { openState = {}; active = ""; render(); });
  $("#clear").addEventListener("click", function () { $("#q").value = ""; openState = {}; active = ""; render(); $("#q").focus(); });
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("button"); if (!b) return;
    if (b.getAttribute("data-drive")) { driveAction(b); return; }
    if (b.getAttribute("data-attact")) { attAction(b); return; }
    if (b.getAttribute("data-pill")) { pill = b.getAttribute("data-pill"); drawNav(); return; }
    if (b.getAttribute("data-pin")) {
      if (!NAV.togglePin(b.getAttribute("data-pin"))) $("#notice").textContent = "Recent / Pinned holds " + NAV.MAX + ". Unpin one first.";
      drawNav(); return;
    }
    if (b.getAttribute("data-jump")) { jump(b.getAttribute("data-g")); return; }
    if (b.getAttribute("data-add")) { modal().hidden = false; $("#mTitle").focus(); return; }
    if (b.getAttribute("data-why")) { whyAction(b); return; }
    if (b.getAttribute("data-m")) { modalAction(b); return; }
    if (b.getAttribute("data-gen")) { genAction(b); return; }
    if (b.getAttribute("data-edit")) { e.preventDefault(); startEdit(b.getAttribute("data-edit")); return; }   // the button sits in the card's <summary>
    if (b.getAttribute("data-ed")) { if (edit) editAction(b); return; }
    var chip = b.getAttribute("data-chip"), id = b.getAttribute("data-copy"), oe = b.getAttribute("data-oe");
    if (chip) { if (edit) return; $("#q").value = chip; openState = {}; render(); return; }
    var find = byGuide;
    var on = DP.active();
    var all = b.getAttribute("data-all");
    if (all !== null) { var g = byGuide(b.getAttribute("data-g")); var key = b.getAttribute("data-list"); apply(g, "test", g.doc ? (g.doc.sections.filter(function (s) { return s.id === key; })[0] || { items: [] }).items : DP.options(g, key), all === "1"); return; }
    if (id) { var gc = find(id); NAV.touch(id); drawNav(); var ae = window.AELink ? [].concat.apply([], ((gc.doc && gc.doc.sections) || []).map(function (s) { return window.AELink.lines(gc, s.id); })) : [];
      copy((gc.doc ? CU : DP).planText(gc, on ? { allergy: ctx.allergy, renal: ctx.renal } : null) + (ae.length ? "\n\nFrom Autoimmune Tool\n" + ae.join("\n") : "")); }
    else if (oe !== null) copy(DP.oePrompt({ term: oe ? find(oe).name : $("#q").value, meta: ctx.meta, age: on ? ctx.who.age : null, eGFR: on ? ctx.renal.value : null, betaLactam: on && ctx.allergy.hits.length > 0 }));
  });
  document.addEventListener("input", function (e) { if (e.target.classList && e.target.classList.contains("whyText")) { if (whyEdit) whyEdit.text = e.target.value; return; } if (e.target.closest && e.target.closest("#cards")) editInput(e.target); });
  document.addEventListener("keydown", function (e) {
    if (whyEdit && e.target.classList && e.target.classList.contains("whyText") && (e.key === "Enter" || e.key === "Escape")) {
      e.preventDefault(); if (e.key === "Escape") whyEdit = null; else if (!saveWhy()) return; render(); return;
    }
    if (e.key === "Enter" && edit && (e.target.id === "attName" || e.target.id === "attUrl")) { e.preventDefault(); addUrl(); return; }
    if (e.key === "Enter" && (e.target.id === "driveName" || e.target.id === "driveCid")) { e.preventDefault(); driveAction($("#drive .act")); return; }
    if (e.key === "Escape") [].forEach.call(document.querySelectorAll(".overlay"), function (m) { m.hidden = true; });
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing && edit && e.target.getAttribute && (e.target.getAttribute("data-new") || e.target.getAttribute("data-newwhy"))) { e.preventDefault(); var b = e.target.closest(".addRow").querySelector("[data-ed=add]"); if (b) editAction(b); }
  });
  window.addEventListener("beforeunload", function (e) { if (edit && edit.dirty) { e.preventDefault(); e.returnValue = ""; } });
  document.addEventListener("change", function (e) {
    var c = e.target; if (c.id === "attFile") { if (edit) pickFile(c); return; }
    if (!c.getAttribute || !c.getAttribute("data-item")) return;
    apply(byGuide(c.getAttribute("data-g")), c.getAttribute("data-kind"), [c.getAttribute("data-item")], c.checked);
  });
  document.addEventListener("toggle", function (e) {
    var at = function (n) { return e.target.getAttribute && e.target.getAttribute(n); };
    if (at("data-k")) openState[at("data-k")] = e.target.open;
    if (e.target.open && e.target.classList && e.target.classList.contains("g")) mountImages(e.target);
    else if (at("data-nav") && !$("#navQ").value.trim()) navClosed[at("data-nav")] = !e.target.open;
  }, true);

  /* the notebook's inline "Dx Plan" links leave the condition to show here */
  function takeQuery() {
    var q = params.get("q"); params.delete("q");
    var h = /^#q=(.*)$/.exec(location.hash);
    if (h) { try { q = decodeURIComponent(h[1]); } catch (e) {} history.replaceState(null, "", location.pathname + location.search); }
    try { if (!q) { q = localStorage.getItem(DP.QUERY_KEY); if (q) localStorage.removeItem(DP.QUERY_KEY); } } catch (e) {}
    if (q) { $("#q").value = q; openState = {}; active = ""; }
  }
  var timer = 0;
  window.addEventListener("hashchange", function () { if (/^#q=/.test(location.hash)) { takeQuery(); render(); } });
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

  $("#count").insertAdjacentHTML("afterend", '<button type="button" class="addBtn" data-add="1">+ Paste / Add Dx Plan</button>');
  takeQuery();
  render();
  fetch("../../data/guidelines.json?" + VER).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (d) { base = d; render(); }, function () { loadError = "Could not load the local guideline file."; render(); });
  loadChart();
})();
