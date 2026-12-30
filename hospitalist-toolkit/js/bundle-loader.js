/* Bundle loader (classic script, no DOM: window.TKBundle + module.exports). One JSON file
     { schemaVersion: 1, exportedAt, patients, specialists, dxPlans, savedNotes, extras }
   fills the Rounding notebook, the consult specialist list, the custom Dx plans and Work Notes.
   Used by the notebook's "Load Bundle" button and by .claude/skills/load-bundle/validate-bundle.js. Needs js/dx-plan.js + js/dx-plan-custom.js.
   Messages never quote patient content, only positions ("patients[2]"). Nothing here touches the network. */
(function (root) {
  "use strict";
  var CU = root.DxPlanCustom || (typeof require === "function" ? (require("./dx-plan.js"), require("./dx-plan-custom.js")) : null);
  var NB_KEY = "rounding-notebook-v1", SP_KEY = "consult-contacts", WN_KEY = "hospitalist_toolkit_work_notes_v1";
  var CATS = ["Improvement / QI", "Question", "Workflow Concern", "Bug / Toolkit Idea"], STATUSES = ["Open", "In Progress", "Done"];
  var SECTIONS = ["patients", "specialists", "dxPlans", "savedNotes"];
  var BAD_KEY = /^(__proto__|constructor|prototype)$/;

  var str = function (v) { return typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : ""; };
  var isObj = function (v) { return !!v && typeof v === "object" && !Array.isArray(v); };
  var kind = function (v) { return Array.isArray(v) ? "array" : v === null ? "null" : typeof v; };
  var digits = function (v) { return str(v).replace(/\D/g, ""); };
  var slug = function (t) { return str(t).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "plan"; };
  var planId = function (g) { var s = slug(g.id || g.title || g.name); return /^custom-/.test(s) ? s : "custom-" + s; };
  function hash(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36); }

  function parse(text) {
    var d; try { d = JSON.parse(String(text).replace(/^\uFEFF/, "")); } catch (e) { throw new Error("The file is not valid JSON."); }
    if (!isObj(d)) throw new Error("A bundle is a JSON object.");
    if (d.app === "rounding-notebook" || (!d.schemaVersion && d.data)) throw new Error("This is a Rounding notebook file, not a bundle. Use Import backup or Load from Drive.");
    return d;
  }

  /* ---------- "order || Why: rationale" ---------- */
  var GOOD = /^[^|]+ \|\| Why: [^|]+$/;
  function fixWhy(item, title) {
    var s = String(item).replace(/^\s*(?:[-*\u2022]\s*)?\[\s?[xX]?\]\s*/, "").trim();
    var t = str(title);
    if (t && s.toLowerCase().indexOf(t.toLowerCase() + ":") === 0) s = s.slice(t.length + 1).trim();
    var m = /^(.*?)\s*(?:\|{1,2}\s*why\s*[:\-]|\|\|\s*why\b|\s[-\u2013\u2014]\s*why\s*:|\(\s*why\s*:)\s*(.*)$/i.exec(s);
    if (m && m[2]) { var why = m[2]; if (/\(\s*why\s*:/i.test(s)) why = why.replace(/\)\s*$/, ""); s = m[1].trim() + " || Why: " + why.trim(); }
    return s;
  }
  function whyProblem(item, title) {
    if (typeof item !== "string") return "";
    if (/^\s*(?:[-*\u2022]\s*)?\[\s?[xX]?\]/.test(item)) return "starts with a checkbox";
    if (str(title) && item.trim().toLowerCase().indexOf(str(title).toLowerCase() + ":") === 0) return "starts with the diagnosis title";
    if (GOOD.test(item.trim())) return "";
    if (!/why\s*[:\-]|\|/i.test(item)) return "has no || Why: rationale";
    return "does not use the exact \" || Why: \" separator once";
  }
  /* every item of every plan, as { arr, i, title, at } so --fix can rewrite in place */
  function planItems(plans) {
    var out = [];
    (Array.isArray(plans) ? plans : []).forEach(function (g, p) {
      if (!isObj(g)) return;
      var title = g.title || g.name;
      var secs = Array.isArray(g.sections) ? g.sections : [g];
      secs.forEach(function (s, j) {
        ["items", "safe"].forEach(function (k) {
          if (s && Array.isArray(s[k])) s[k].forEach(function (_, i) { out.push({ arr: s[k], i: i, title: title, at: "dxPlans[" + p + "]" + (s === g ? "" : ".sections[" + j + "]") + "." + k + "[" + i + "]" }); });
        });
      });
    });
    return out;
  }
  function docOf(g) {
    var secs = Array.isArray(g.sections) ? g.sections : [{ title: "Plan", type: "therapy", items: g.items }];
    return { title: str(g.title || g.name), note: str(g.note), sections: secs, attachments: g.attachments };
  }

  /* ---------- validation. o.template = the notebook's blank patient (template() in tools/round/index.html) ---------- */
  function typeCheck(value, shape, at, errors) {
    Object.keys(value).forEach(function (k) {
      if (BAD_KEY.test(k)) return errors.push(at + ": key \"" + k + "\" is not allowed");
      if (!(k in shape) || shape[k] === null || value[k] === null) return;
      var want = kind(shape[k]), got = kind(value[k]);
      if (want === "string" && got === "number") return;
      if (want !== got) return errors.push(at + "." + k + " should be " + want + ", not " + got);
      if (want === "object") typeCheck(value[k], shape[k], at + "." + k, errors);
    });
  }
  function check(b, o) {
    var errors = [], warnings = [], why = [], shape = (o && o.template) || {};
    if (!isObj(b)) return { errors: ["A bundle is a JSON object."], warnings: warnings, why: why, counts: counts({}), summary: summary({}) };
    if (b.schemaVersion !== 1) errors.push("schemaVersion must be 1");
    if (!str(b.exportedAt) || isNaN(Date.parse(b.exportedAt))) warnings.push("exportedAt is missing or not a date");
    SECTIONS.forEach(function (k) { if (b[k] != null && !Array.isArray(b[k])) errors.push(k + " should be a list"); });
    if (b.extras != null && !isObj(b.extras)) errors.push("extras should be an object");
    else if (b.extras && Object.keys(b.extras).length) warnings.push("extras is accepted but nothing in it is loaded (" + Object.keys(b.extras).length + " key(s))");
    var list = function (k) { return Array.isArray(b[k]) ? b[k] : []; };
    var seen = {}, refs = [];
    var once = function (key, at) { if (seen[key]) errors.push(at + " repeats " + seen[key]); else seen[key] = at; };
    list("patients").forEach(function (p, i) {
      var at = "patients[" + i + "]";
      if (!isObj(p)) return errors.push(at + " should be an object");
      if (!str(p.name)) errors.push(at + " is missing name");
      if (p.id != null && !(typeof p.id === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(p.id))) errors.push(at + ".id may only hold letters, digits, - and _");
      if (!digits(p.mrn) && !digits(p.phn) && !p.id) warnings.push(at + " has no id, mrn or phn, so reloading would add it again");
      if (!str(p.admitDate)) warnings.push(at + " is missing admitDate");
      typeCheck(p, shape, at, errors);
      if (p.id) once("id:" + p.id, at);
      if (digits(p.mrn)) once("mrn:" + digits(p.mrn), at);
      refs.push(p);
    });
    list("specialists").forEach(function (s, i) {
      var at = "specialists[" + i + "]";
      if (!isObj(s)) return errors.push(at + " should be an object");
      if (!str(s.name)) errors.push(at + " is missing name");
      if (!str(s.service)) warnings.push(at + " is missing service");
      if (!digits(s.cell) && !digits(s.pager)) warnings.push(at + " has no cell or pager");
    });
    list("dxPlans").forEach(function (g, i) {
      var at = "dxPlans[" + i + "]";
      if (!isObj(g)) return errors.push(at + " should be an object");
      if (!str(g.title || g.name)) return errors.push(at + " is missing title");
      once("plan:" + planId(g), at);
      (Array.isArray(g.sections) ? g.sections : []).forEach(function (s, j) {
        ["notes", "paragraph"].forEach(function (k) { if (s && s[k] != null && typeof s[k] !== "string") errors.push(at + ".sections[" + j + "]." + k + " should be string, not " + kind(s[k])); });
      });
      var d = CU.cleanDoc(docOf(g));
      if (!d || !d.sections.some(function (s) { return s.items.length; })) errors.push(at + " has no order lines");
      var dropped = [].concat(g.attachments || []).length - (d ? d.attachments.length : 0);
      if (d && dropped > 0) warnings.push(at + " has " + dropped + " attachment(s) that will be skipped (each needs an id, a name and an http(s) link)");
    });
    planItems(b.dxPlans).forEach(function (x) {
      var v = x.arr[x.i];
      if (!CU.split(v).text) return errors.push(x.at + " has no order text");
      var msg = whyProblem(v, x.title);
      if (msg) why.push({ at: x.at, problem: msg, fixable: typeof v === "string" && fixWhy(v, x.title) !== v });
    });
    list("savedNotes").forEach(function (n, i) {
      var at = "savedNotes[" + i + "]";
      if (!isObj(n)) return errors.push(at + " should be an object");
      if (!str(n.text)) errors.push(at + " is missing text");
      var linked = str(n.patientId) || digits(n.mrn);
      if (linked && !str(n.date)) errors.push(at + " is a patient note and is missing date");
      if (linked && o && o.existing !== undefined && !refs.concat(o.existing || []).some(function (p) { return matches(p, n.patientId, n.mrn); })) errors.push(at + " points to a patient that is not in the bundle or the notebook");
    });
    return { errors: errors, warnings: warnings, why: why, counts: counts(b), summary: summary(b) };
  }
  function counts(b) { var o = {}; SECTIONS.forEach(function (k) { o[k] = Array.isArray(b[k]) ? b[k].length : 0; }); return o; }
  function label(c) { return c.patients + " pts · " + c.specialists + " spec · " + c.dxPlans + " Dx · " + c.savedNotes + " saved"; }
  function summary(b) {
    var arr = function (k) { return Array.isArray(b[k]) ? b[k].filter(isObj) : []; }, groups = {};
    arr("specialists").forEach(function (s) { var k = str(s.service) || "No service"; groups[k] = (groups[k] || 0) + 1; });
    return { census: arr("patients").filter(function (p) { return !p.discharged && p.status !== "discharged"; }).length, specialistGroups: groups,
      dxPlanKeys: arr("dxPlans").map(planId), savedNotes: arr("savedNotes").length };
  }

  /* ---------- merging: what the bundle fills in wins; blanks never erase what is already here ---------- */
  function matches(p, id, mrn) { return !!((str(id) && p.id === str(id)) || (digits(mrn) && digits(p.mrn) === digits(mrn))); }
  function empty(v) { return v === "" || v == null || (Array.isArray(v) && !v.length) || (isObj(v) && !Object.keys(v).length); }
  function overlay(into, from) {
    Object.keys(from).forEach(function (k) {
      var v = from[k]; if (BAD_KEY.test(k) || empty(v)) return;
      if (isObj(v) && isObj(into[k])) overlay(into[k], v);
      else into[k] = typeof into[k] === "string" && typeof v === "number" ? String(v) : JSON.parse(JSON.stringify(v));
    });
    return into;
  }
  function mergePatients(state, b, o) {
    var next = JSON.parse(JSON.stringify(state)), added = 0, updated = 0;
    next.patients = next.patients || [];
    (b.patients || []).forEach(function (raw) {
      var inc = JSON.parse(JSON.stringify(raw));
      if (inc.admission) delete inc.admission.summaryHtml;   // drawn as HTML, so never taken from a file
      var at = next.patients.filter(function (p) { return matches(p, inc.id, inc.mrn) || (digits(inc.phn) && digits(p.phn) === digits(inc.phn)); })[0];
      if (at) { delete inc.id; overlay(at, inc); updated++; return; }
      var p = o.template();
      if (inc.id) p.id = inc.id;
      next.patients.push(overlay(p, inc)); added++;
    });
    (b.savedNotes || []).forEach(function (n) {
      if (!str(n.patientId) && !digits(n.mrn)) return;
      var p = next.patients.filter(function (x) { return matches(x, n.patientId, n.mrn); })[0];
      p.notes = p.notes || [];
      if (!p.notes.some(function (x) { return x.date === n.date && str(x.text) === str(n.text); })) p.notes.push({ date: str(n.date), text: str(n.text), course: str(n.course) });
    });
    return { state: next, added: added, updated: updated };
  }
  var cell = function (v) { return str(v).replace(/[|\t\r\n]+/g, " ").trim(); };
  function mergeSpecialists(text, list) {
    var lines = String(text || "").split(/\r?\n/).filter(function (l) { return l.trim(); });
    var parts = function (l) { return l.split(l.indexOf("|") >= 0 ? "|" : "\t").map(function (x) { return x.trim(); }); };
    (list || []).forEach(function (s) {
      var f = [cell(s.name), cell(s.service), cell(s.cell), cell(s.pager)], at = -1;
      lines.some(function (l, i) { if (!/^\s*#/.test(l) && parts(l)[0].toLowerCase() === f[0].toLowerCase()) { at = i; return true; } return false; });
      if (at >= 0) { var old = parts(lines[at]); f = f.map(function (v, i) { return v || old[i] || ""; }); }
      var line = f.slice(0, 3).concat(f[3] ? [f[3]] : []).join(" | ");
      if (at >= 0) lines[at] = line; else lines.push(line);
    });
    return lines.join("\n");
  }
  function mergeWorkNotes(have, list, when) {
    var out = (Array.isArray(have) ? have : []).slice(), ids = {};
    out.forEach(function (e) { ids[e.id] = 1; });
    (list || []).forEach(function (n) {
      if (str(n.patientId) || digits(n.mrn)) return;
      var id = str(n.id) || "b" + hash(str(n.text));
      if (ids[id]) return; ids[id] = 1;
      out.push({ id: id, created: /^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(str(n.created)) ? n.created : when, cat: CATS.indexOf(n.cat) >= 0 ? n.cat : CATS[0],
        status: STATUSES.indexOf(n.status) >= 0 ? n.status : "Open", text: str(n.text) });
    });
    return out;
  }
  function dxData(plans) {
    var rationale = {}, custom = (plans || []).map(function (g) {
      var id = planId(g), doc = docOf(g);
      doc.sections.forEach(function (s) { [].concat(s.items || [], s.safe || []).forEach(function (x) { var p = CU.split(x); if (p.text && p.why) (rationale[id] = rationale[id] || {})[p.text] = p.why; }); });
      var kw = [str(g.title || g.name)].concat(g.keywords || g.aliases || []).filter(Boolean);
      return { id: id, keywords: kw.filter(function (k, i) { return kw.indexOf(k) === i; }), doc: CU.cleanDoc(doc) };
    });
    return { overrides: {}, custom: custom, rationale: rationale };
  }

  /* ---------- one atomic load ----------
     o = { storage (localStorage), state (the notebook in memory), template, now }. Everything is checked and built first; then written.
     Any failure puts every store back exactly as it was and throws. */
  function load(b, o) {
    var store = o.storage, state = o.state || { patients: [] };
    var r = check(b, { template: o.template(), existing: state.patients || [] });
    if (r.errors.length) { var e = new Error("Nothing was loaded: " + r.errors.slice(0, 3).join("; ") + (r.errors.length > 3 ? " (+" + (r.errors.length - 3) + " more)" : "")); e.errors = r.errors; throw e; }
    var pts = mergePatients(state, b, o), now = o.now || new Date();
    var pad = function (n) { return (n < 10 ? "0" : "") + n; };
    var when = now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate()) + " " + pad(now.getHours()) + ":" + pad(now.getMinutes());
    var keys = [NB_KEY, SP_KEY, WN_KEY, CU.OKEY, CU.CKEY, CU.WKEY], before = {};
    keys.forEach(function (k) { before[k] = store.getItem(k); });
    try {
      pts.state.savedAt = now.getTime();
      store.setItem(NB_KEY + "-before-bundle", JSON.stringify(state));
      if (r.counts.patients || r.counts.savedNotes) store.setItem(NB_KEY, JSON.stringify(pts.state));
      if (r.counts.specialists) store.setItem(SP_KEY, mergeSpecialists(before[SP_KEY], b.specialists));
      if (r.counts.savedNotes) { var have = []; try { have = JSON.parse(before[WN_KEY] || "[]"); } catch (x) { throw new Error("The Work Notes on this device could not be read."); } store.setItem(WN_KEY, JSON.stringify(mergeWorkNotes(have, b.savedNotes, when))); }
      if (r.counts.dxPlans && !CU.applyImport(dxData(b.dxPlans))) throw new Error("The Dx plans could not be saved.");
    } catch (err) {
      keys.forEach(function (k) { try { if (before[k] === null) store.removeItem(k); else store.setItem(k, before[k]); } catch (x) {} });
      throw new Error("Nothing was loaded: " + (err && err.message || "browser storage is full or blocked"));
    }
    return { state: pts.state, added: pts.added, updated: pts.updated, counts: r.counts, label: label(r.counts), warnings: r.warnings.concat(r.why.map(function (w) { return w.at + " " + w.problem; })) };
  }

  var api = { NB_KEY: NB_KEY, SP_KEY: SP_KEY, WN_KEY: WN_KEY, parse: parse, check: check, load: load, label: label, summary: summary, planItems: planItems, fixWhy: fixWhy, whyProblem: whyProblem, matches: matches };
  root.TKBundle = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
