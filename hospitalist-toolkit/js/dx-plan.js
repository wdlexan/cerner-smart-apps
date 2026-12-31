/* Dx Plan logic (classic script, no DOM: window.DxPlan + module.exports). Data lives in ../data/guidelines.json.
   Search, negation-aware diagnosis matching, allergy / eGFR checks, plain-text plan and de-identified OpenEvidence prompt.
   Nothing here touches the network. Unverified decision support. */
(function (root) {
  "use strict";
  var QUERY_KEY = "tk_dxplan_query";
  var BADGE = "Suggested Plan - Clinician Review Required";
  var CHIPS = ["CAP", "HAP", "AECOPD", "UTI", "Cellulitis", "ADHF", "AFib", "VTE"];

  /* ---------- ON / OFF: the Assistant "Dx Plan Agent" switch (js/assist-prefs.js): off in Off, on by default in Safety and Full, or unticked by hand (Custom) ---------- */
  var assist = root.TKAssist || (typeof require === "function" ? require("./assist-prefs.js") : null);
  function isOn() { return !!assist && assist.has("dxPlanAgent"); }
  function setOn(v) { if (assist) assist.setFeature("dxPlanAgent", !!v); }
  function testsOn() { return !!assist && assist.has("suggestedTests"); }   // workup / follow-up test checkboxes inside the cards
  function level() { try { var v = parseInt(root.localStorage.getItem("tk_assistant_level"), 10); return v === 1 || v === 3 ? v : 2; } catch (e) { return 2; } }
  function active() { return level() !== 1 && isOn(); }

  /* ---------- search ---------- */
  function norm(s) { return String(s == null ? "" : s).toLowerCase().replace(/[^a-z0-9%]+/g, " ").trim(); }
  /* title, keywords and aliases decide what a search finds; words in the body only feed the "Also mentioned in" note */
  function names(g) { return [g.id, g.name].concat(g.aliases || [], g.keywords || []).map(norm); }
  function score(g, q) {
    var all = names(g), h = " " + all.join(" "), toks = q.split(" ");
    if (!toks.every(function (t) { return h.indexOf(" " + t) >= 0; })) return 0;   // every word, matched at the start of a word
    var s = 1;
    if (all.indexOf(q) >= 0) s += 1000;
    else if (all.some(function (n) { return n.indexOf(q) === 0; })) s += 500;
    else if (all.some(function (n) { return (" " + n).indexOf(" " + q) >= 0; })) s += 250;
    return s + 20 * toks.length;
  }
  function branchText(g) { return (g.severity_branches || []).map(function (b) { return Object.keys(b).map(function (k) { return b[k]; }).join(" "); }).join(" "); }
  function bodyText(g) {
    var d = g.doc || (g.sections ? { sections: g.sections } : null);
    if (d) return [d.note].concat((d.sections || []).map(function (s) { return [s.title, s.note, s.notes || s.paragraph].concat(s.items, s.safe).join(" "); })).join(" ");
    return [branchText(g), (g.workup || []).join(" "), (g.monitoring || []).join(" "), (g.discharge_criteria || []).join(" ")].join(" ");
  }
  /* guidelines that only mention the words somewhere in their text */
  function mentions(list, query) {
    var toks = norm(query).split(" ").filter(Boolean);
    return !toks.length ? [] : (list || []).filter(function (g) { var h = " " + norm(bodyText(g)); return !score(g, toks.join(" ")) && toks.every(function (t) { return h.indexOf(" " + t) >= 0; }); });
  }
  function search(list, query) {
    var q = norm(query); if (!q) return (list || []).slice();
    return (list || []).map(function (g, i) { return { g: g, s: score(g, q), i: i }; }).filter(function (x) { return x.s > 0; })
      .sort(function (a, b) { return b.s - a.s || a.i - b.i; }).map(function (x) { return x.g; });
  }

  /* ---------- negation-aware matching of problem titles ---------- */
  var PRE_NEG = /(?:^|[^a-z])(?:no evidence of|no signs? of|negative for|neg for|ruled out|rule out|r\/o|without|resolved|no|not|denies|denied|absence of|history of|hx of|h\/o|prior|previous|remote|family history of|stable|risk of|at risk for)\s+[^.;:\n]*$/i;
  var POST_NEG = /^\s*(?:[,(\-–]\s*)?(?:(?:is|was|has been|now)\s+)?(?:ruled out|excluded|resolved|negative|unlikely|not (?:present|found|suspected|likely)|prophylaxis|ppx|precautions|prevention|screen(?:ing)?\b|risk\b|without (?:acute )?exacerbation|history\b)/i;
  var UPPER_ONLY = { he: 1, sbp: 1, hrs: 1, cap: 1, pe: 1, hap: 1, af: 1, vap: 1, arf: 1, gib: 1 };   // ordinary words or units in lower case
  function clauses(text) {
    return String(text || "").replace(/\bC\.\s*(?=diff)/gi, "C ").replace(/\b(resolved|ruled out|excluded|negative)\b\s*,/gi, "$1;")
      .split(/[.;\n:!]+|\b(?:but|however|although|except)\b/i).filter(function (c) { return c && c.trim(); });
  }
  function aliasRx(a) { return new RegExp("(^|[^A-Za-z0-9])(" + a.trim().split(/[\s\-]+/).map(function (w) { return w.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&"); }).join("[\\s\\-]+") + ")(?![A-Za-z0-9])", "gi"); }
  function hitsIn(clause, list, whole) {
    var found = [];
    list.forEach(function (g) {
      (g.aliases || []).concat([g.name]).filter(Boolean).forEach(function (a) {
        var re = aliasRx(a), m;
        while ((m = re.exec(clause))) {
          var s = m.index + m[1].length, e = s + m[2].length, k = a.toLowerCase();
          if (UPPER_ONLY[k] && m[2] !== m[2].toUpperCase() && norm(whole) !== k) continue;
          if (k === "sbp" && /^\s*(?:[<>=\u2264\u2265]|\d|(?:of|under|over|below|above)\b)/i.test(clause.slice(e))) continue;   // systolic blood pressure
          if (k === "ascites" && /malignant\s+$/i.test(clause.slice(0, s))) continue;
          if (k === "stroke" && /heat\s+$/i.test(clause.slice(0, s))) continue;
          if (PRE_NEG.test(clause.slice(0, s)) || POST_NEG.test(clause.slice(e))) continue;
          found.push({ id: g.id, s: s, e: e });
        }
      });
    });
    // "hospital acquired pneumonia" must not also count as plain "pneumonia": a match inside another guide's longer match is dropped
    return found.filter(function (f) { return !found.some(function (o) { return o.id !== f.id && o.s <= f.s && o.e >= f.e && o.e - o.s > f.e - f.s; }); });
  }
  /* problems: [{ text, source }] -> [{ id, problem, source }] in guideline order */
  function match(list, problems) {
    var out = {};
    (problems || []).forEach(function (p) {
      clauses(p.text).forEach(function (c) {
        hitsIn(c, list, p.text).forEach(function (h) {
          var o = out[h.id] || (out[h.id] = { id: h.id, problem: String(p.text).trim(), source: p.source });
          if (o.source !== p.source && o.source.indexOf(p.source) < 0) o.source += " + " + p.source;
        });
      });
    });
    return list.filter(function (g) { return out[g.id]; }).map(function (g) { return out[g.id]; });
  }

  /* ---------- problem lists ---------- */
  function ccText(c) { return (c && (c.text || (c.coding || []).map(function (x) { return x.display; }).filter(Boolean)[0])) || ""; }
  function statusCode(c) { return String((c && c.coding && c.coding[0] && c.coding[0].code) || (c && c.text) || (typeof c === "string" ? c : "")).toLowerCase(); }
  function conditionsToProblems(conds) {
    return (conds || []).filter(function (c) {
      if (!c || c.resourceType !== "Condition" || c.abatementDateTime) return false;
      var cs = statusCode(c.clinicalStatus), vs = statusCode(c.verificationStatus);
      return !(cs && !/^(active|recurrence|relapse)$/.test(cs)) && !/refuted|entered-in-error/.test(vs);
    }).map(function (c) { return { text: ccText(c.code), source: "chart" }; }).filter(function (p) { return p.text; });
  }
  function notebookProblems(p) {
    return ((p && p.admission && p.admission.problems) || []).filter(function (x) { return x && x.text && x.status !== "Resolved"; })
      .map(function (x) { return { text: x.text, source: "notebook" }; });
  }
  /* is the notebook patient the same person as the chart patient? */
  function samePatient(nb, chartId, chartPatient) {
    if (!nb) return false;
    if (String(chartId) === "pdfpt-nb-" + nb.id || (nb.fhirPatientId && String(nb.fhirPatientId) === String(chartId))) return true;
    var dig = function (x) { return String(x || "").replace(/\D/g, ""); };
    var mine = [nb.mrn, nb.phn].map(dig).filter(function (x) { return x.length >= 5; });
    return ((chartPatient && chartPatient.identifier) || []).some(function (i) { return mine.indexOf(dig(i.value)) >= 0; });
  }

  /* ---------- allergies ---------- */
  var BETA = /penicill|amoxi|ampicillin|piperacillin|cloxacillin|amox[\s\-]?clav|clavulin|tazocin|pip[\s\-]?tazo|beta[\s\-]?lactam|cephalosporin|\bcef[a-z]+|\bceph[a-z]+|carbapenem|meropenem|ertapenem|imipenem|\bpcn\b/i;
  var NKA = /^(?:no known(?: drug)? allerg\w*|nkda|nka|none(?: known)?|nil|no allerg\w*)\.?$/i;
  function fhirAllergies(res) {
    return (res || []).filter(function (a) {
      if (!a || a.resourceType !== "AllergyIntolerance") return false;
      return !/inactive|resolved/.test(statusCode(a.clinicalStatus)) && !/refuted|entered-in-error/.test(statusCode(a.verificationStatus));
    }).map(function (a) { return ccText(a.code); }).filter(Boolean);
  }
  /* notebook fallback: the Allergies field, else the "Allergies:" section of the pasted admission note */
  function notebookAllergies(p) {
    var t = String((p && p.basics && p.basics.allergies) || "").trim();
    if (!t) {
      var ls = String((p && p.admission && p.admission.raw) || "").split(/\r?\n/);
      for (var i = 0; i < ls.length && !t; i++) {
        var m = /^\s*(?:#+\s*)?(?:drug )?allerg(?:y|ies)\b\s*[:\-]?\s*(.*)$/i.exec(ls[i]); if (!m) continue;
        var got = [m[1].trim()];
        for (var j = i + 1; j < ls.length && ls[j].trim() && !/:\s*$|^\s*[A-Z][A-Za-z ]{2,30}:/.test(ls[j]); j++) got.push(ls[j].trim());
        t = got.filter(Boolean).join("; ");
      }
    }
    return t.split(/[;,\n]+/).map(function (x) { return x.replace(/^[\s\-•*]+/, "").trim(); }).filter(Boolean);
  }
  /* o: { chart: [names] | null (not readable), notebook: [names] } */
  function allergyCheck(o) {
    var all = [], src = [];
    if (o.chart && o.chart.length) { all = all.concat(o.chart); src.push("chart"); }
    if (o.notebook && o.notebook.length) { all = all.concat(o.notebook); src.push("notebook"); }
    var hits = all.filter(function (a) { return BETA.test(a) && !/\bno\b[^,;]*(?:penicill|beta)/i.test(a); });
    hits = hits.filter(function (a, i) { return hits.map(function (x) { return x.toLowerCase(); }).indexOf(a.toLowerCase()) === i; });
    var from = src.join(" + ");
    if (hits.length) return { level: "warn", hits: hits, text: "Beta-lactam allergy recorded: " + hits.map(clean).join(", ") + ". Confirm the reaction before using a penicillin, cephalosporin or carbapenem." };
    if (!all.length) return { level: "unknown", hits: [], text: "No allergy information found. Verify allergies before prescribing." };
    if (all.every(function (a) { return NKA.test(a); })) return { level: "ok", hits: [], text: "No known drug allergies recorded in the " + from + "." };
    return { level: "ok", hits: [], text: "No beta-lactam allergy found among the allergies in the " + from + "." };
  }

  /* ---------- eGFR ---------- */
  var EGFR_LOINC = ["33914-3", "48642-3", "48643-1", "62238-1", "69405-9", "98979-8", "50044-7", "88293-6", "88294-4"];
  var CR_LOINC = ["2160-0", "14682-9", "38483-4"];
  function obsKind(o) {
    var codes = ((o.code && o.code.coding) || []).map(function (c) { return c.code; }), n = ccText(o.code);
    if (codes.some(function (c) { return EGFR_LOINC.indexOf(c) >= 0; }) || /\be-?gfr\b|glomerular filtration/i.test(n)) return "egfr";
    if (codes.some(function (c) { return CR_LOINC.indexOf(c) >= 0; }) || (/^creatinine\b/i.test(n) && !/urine|clear|ratio|fluid/i.test(n))) return "cr";
    return "";
  }
  function ckdEpi(crUmol, age, sex) {
    if (!(crUmol > 0) || !(age >= 18) || !/^(m|f)/i.test(sex || "")) return null;
    var f = /^f/i.test(sex), s = crUmol / 88.4 / (f ? 0.7 : 0.9);
    return Math.round(142 * Math.pow(Math.min(s, 1), f ? -0.241 : -0.302) * Math.pow(Math.max(s, 1), -1.2) * Math.pow(0.9938, age) * (f ? 1.012 : 1));
  }
  function toUmol(v, u) { return /mg\s*\/\s*dl/i.test(u || "") ? v * 88.4 : v; }
  function latestFromRows(rows, who) {   // rows: [{kind, v, unit, when}] -> newest eGFR / creatinine result
    var sorted = rows.filter(function (r) { return r.kind && isFinite(r.v); }).sort(function (a, b) { return String(b.when).localeCompare(String(a.when)); });
    var e = sorted.filter(function (r) { return r.kind === "egfr"; })[0], c = sorted.filter(function (r) { return r.kind === "cr"; })[0];
    if (c && (!e || String(c.when).slice(0, 10) > String(e.when).slice(0, 10))) {   // a newer creatinine than the last eGFR
      var calc = ckdEpi(toUmol(c.v, c.unit), who && who.age, who && who.sex);
      if (calc != null) return { value: calc, how: "calculated from creatinine", when: c.when };
    }
    if (e) return { value: e.v, how: "eGFR", when: e.when };
    return c ? { value: null, creatinine: Math.round(toUmol(c.v, c.unit)), when: c.when } : null;
  }
  function fhirRows(obs) {
    return (obs || []).filter(function (o) { return o && o.resourceType === "Observation" && !/entered-in-error|cancelled/.test(o.status || "") && o.valueQuantity; })
      .map(function (o) { return { kind: obsKind(o), v: Number(o.valueQuantity.value), unit: o.valueQuantity.unit || "", when: o.effectiveDateTime || o.issued || "" }; });
  }
  function notebookRows(p) {
    var rows = ((p && p.labs) || []).map(function (l) {
      var n = String((l && l.name) || "");
      return { kind: /\be-?gfr\b|glomerular filtration/i.test(n) ? "egfr" : /^(?:creatinine|cr)\b/i.test(n) && !/urine|clear|ratio/i.test(n) ? "cr" : "", v: parseFloat(String(l && l.value).replace(/[<>\s]/g, "")), unit: (l && l.unit) || "", when: ((l && l.date) || "") + " " + ((l && l.time) || "") };
    });
    if (!rows.some(function (r) { return r.kind; })) {
      var t = String((p && p.admission && p.admission.raw) || ""), m;
      var re = /\begfr\b\s*[:=]?\s*(?:of|is|was)?\s*[<>]?\s*(\d{1,3})\b/gi; while ((m = re.exec(t))) rows.push({ kind: "egfr", v: +m[1], unit: "", when: "" });
      if (rows.length && rows.some(function (r) { return r.kind === "egfr"; })) { var low = Math.min.apply(null, rows.filter(function (r) { return r.kind === "egfr"; }).map(function (r) { return r.v; })); rows = [{ kind: "egfr", v: low, unit: "", when: "" }]; }   // lowest value in the note
    }
    return rows;
  }
  /* chart first, pasted notebook values only when the chart has none */
  function renal(o) {
    var who = o.who || {}, r = latestFromRows(fhirRows(o.observations), who), src = "chart";
    if (!r) { r = latestFromRows(notebookRows(o.notebook), who); src = "notebook"; }
    if (!r) return { level: "unknown", value: null, text: "eGFR not available. Check renal function before dosing." };
    var when = String(r.when || "").slice(0, 10), tail = " from " + src + (when.trim() ? ", " + when.trim() : "");
    if (r.value == null) return { level: "unknown", value: null, text: "Creatinine " + r.creatinine + " umol/L" + tail + "; eGFR not available. Check renal function before dosing." };
    return { level: r.value < 50 ? "warn" : "ok", value: r.value, text: "eGFR " + Math.round(r.value) + tail + (r.how === "eGFR" ? "" : ", " + r.how) + "." };
  }

  /* ---------- checkboxes -> Rounding notebook ----------
     Every ticked item is written into a plan: on Day 1 the matching problem's Plan on the Problem List, from Day 2 today's Daily note. Tests also go to p.pending (Tests to review).
     What a tick wrote is remembered in p.dxPlan [{source:"dx-plan", guidelineId, dxKey, target:"problem-list"|"daily-note", line, ...}], so unticking removes only that,
     and only while the line is still exactly as written and nothing has been done with it. */
  var DRUG = /\d\s*(?:mg|mcg|g|units)\b/i, GENERAL = "General plan";
  function planLabel(g) { return String((g.aliases && g.aliases[0]) || g.id).toUpperCase(); }
  function betaDrug(item) { return BETA.test(String(item).split(",")[0]); }   // the drug itself, not words such as "for beta-lactam allergy"
  function dayNo(d) { var a = String(d || "").split("-").map(Number); return a[0] && a[1] && a[2] ? Date.UTC(a[0], a[1] - 1, a[2]) / 864e5 : null; }
  /* Day 1: hospital day 1, or no daily note saved before today. -> { day1, day: hospital day or null, target } */
  function route(p, today) {
    var a = dayNo(p && p.admitDate), t = dayNo(today), day = a == null || t == null ? null : t - a + 1;
    var prior = ((p && p.notes) || []).some(function (n) { return n && n.date && n.date < today; });
    var day1 = (day != null && day <= 1) || !prior;
    return { day1: day1, day: day, target: day1 ? "problem-list" : "daily-note" };
  }
  function routeLabel(p, today) {
    var r = route(p, today);
    if (!r.day1) return "Routing to: Daily Note (Day " + (r.day == null ? "2+" : r.day) + ")";
    return "Routing to: Problem List Plan (Day 1" + (r.day > 1 ? ", no earlier daily note yet; hospital day " + r.day : "") + ")";
  }
  function problemsOf(p) { return (p && p.admission && p.admission.problems) || []; }
  function fits(g, text) { return match([g], [{ text: String(text || "").replace(/^\s*#+\s*/, "").replace(/:.*$/, ""), source: "x" }]).length > 0; }
  function findProblem(p, g) { return problemsOf(p).filter(function (x) { return x && x.status !== "Resolved" && fits(g, x.text); })[0] || null; }
  /* In a problem's plan each section is its own line, "Heading: item; item". Lines with no heading (older plans, typed text) are read as before. */
  var STD_HEADS = ["Workup", "Follow-up", "Therapy", "Therapy/Management", "Consults", "Monitoring"];
  function headName(t) { return keepText(t).replace(/\s*;\s*/g, ", ").replace(/[\s:]+$/, "").trim(); }
  function heads(p) { return STD_HEADS.concat(((p && p.dxPlan) || []).map(function (r) { return r.section; }).filter(Boolean)); }
  /* "Workup: CBC; CXR" -> { head: "Workup:", body: " CBC; CXR" } */
  function splitHead(line, hs) {
    var t = line.replace(/^\s+/, "").toLowerCase(), best = "";
    hs.forEach(function (h) { if (h.length > best.length && t.indexOf(h.toLowerCase() + ":") === 0) best = h; });
    var n = best ? line.length - t.length + best.length + 1 : 0;
    return { head: line.slice(0, n).trim(), body: line.slice(n) };
  }
  function segments(s, hs) {
    return String(s || "").split(/\n+/).reduce(function (a, l) { return a.concat(splitHead(l, hs || STD_HEADS).body.split(";")); }, []);
  }
  /* add one item to a plan: at the end of its section's line, or on a new line for a new section */
  function planAdd(plan, section, item, hs) {
    var lines = String(plan || "").replace(/[;\s]+$/, "").split("\n");
    if (lines.length === 1 && !lines[0]) lines = [];
    var last = lines.length - 1;
    if (section) {
      for (var i = last; i >= 0; i--) {
        var h = splitHead(lines[i], hs);
        if (h.head.toLowerCase() !== section.toLowerCase() + ":") continue;
        var body = lines[i].replace(/[;\s]+$/, "");
        lines[i] = body + (h.body.trim() ? "; " : " ") + item;
        return lines.join("\n");
      }
      lines.push(section + ": " + item);
    } else if (last < 0 || splitHead(lines[last], hs).head) lines.push(item);
    else lines[last] += "; " + item;
    return lines.join("\n");
  }
  /* take one item out, dropping a section line left empty -> the new plan, or null when the item is not there */
  function planRemove(plan, item, hs) {
    var lines = String(plan || "").split("\n");
    for (var i = 0; i < lines.length; i++) {
      var h = splitHead(lines[i], hs), parts = h.body.split(";").map(function (x) { return x.trim(); }), at = parts.indexOf(item);
      if (at < 0) continue;
      parts.splice(at, 1);
      var rest = parts.filter(Boolean).join("; ");
      if (rest) lines[i] = (h.head ? h.head + " " : "") + rest; else lines.splice(i, 1);
      return lines.join("\n").replace(/^[;\s]+/, "").replace(/[;\s]+$/, "");
    }
    return null;
  }
  /* which heading of guideline g a ticked line sits under */
  function sectionOf(g, item, kind) {
    var list = (g && ((g.doc && g.doc.sections) || g.sections)) || null;
    if (list) {
      var s = list.filter(function (x) { return [].concat(x.items || [], x.safe || []).indexOf(item) >= 0; })[0];
      if (s) return headName(s.title.replace(/\s*\(from merged copy\)\s*$/, ""));
    }
    if (kind === "test") return options(g, "follow_up_tests").indexOf(item) >= 0 ? "Follow-up" : "Workup";
    return kind === "monitor" ? "Monitoring" : "Therapy";
  }
  var bare = function (l) { return String(l).replace(/^\s*[-*\u2022]\s*/, "").trim(); };
  function draftLines(p) { return String((p && p.noteDraft && p.noteDraft.text) || "").split("\n"); }
  function records(p, g, key) { return ((p && p.dxPlan) || []).filter(function (r) { return r.guidelineId === g.id && r.dxKey === key; }); }
  /* is the written line still there, untouched? */
  function present(p, r) {
    if (r.target === "daily-note") return draftLines(p).some(function (l) { return bare(l) === r.line; });
    var hs = heads(p);
    return problemsOf(p).some(function (x) { return segments(x.plan, hs).some(function (s) { return s.trim() === r.line; }); });
  }
  function ownEntry(e, g, key, field) { return !!e && e.source === "dx-plan" && e.guidelineId === g.id && e.dxKey === key && norm(e[field]) === e.dxText; }
  function ownTask(p, g, key) { return ((p && p.tasks) || []).filter(function (e) { return ownEntry(e, g, key, "text"); })[0]; }   // ticks saved before plan routing
  var fresh = function (e) { return (!e.status || e.status === "Pending") && !e.result; };

  /* "own": ticked here and removable; "listed": already in the notebook some other way (locked); "": not there */
  function itemState(p, g, kind, item) {
    var key = norm(item), rec = records(p, g, key).filter(function (r) { return present(p, r); })[0];
    var t = kind === "test" ? linkedTest(p, g, key) : null, task = kind === "test" ? null : ownTask(p, g, key);
    if (t) return fresh(t) ? "own" : "listed";
    if (task) return task.done ? "listed" : "own";
    if (rec) return "own";
    var tasks = (p && p.tasks) || [];
    // a test another diagnosis ticked and nobody has reviewed yet stays tickable, so this diagnosis can be linked to the same item
    if (kind === "test") return ((p && p.pending) || []).some(function (e) { return testKey(e.test) === testKey(item) && !(e.source === "dx-plan" && fresh(e)); }) || tasks.some(function (e) { return norm(e.text) === key; }) ? "listed" : "";
    var full = norm(planLabel(g) + " plan " + item);
    var said = function (s) { var n = norm(bare(s)); return n === key || n.indexOf(key + " ") === 0 || n === full || n === norm(planLabel(g) + " " + item) || n.indexOf(norm(planLabel(g) + " " + item) + " ") === 0; };
    var saved = ((p && p.notes) || []).some(function (x) { return String((x && x.text) || "").split("\n").some(said); });
    var inTasks = tasks.some(function (e) { return said(e.text) || (e.source === "dx-plan" && e.guidelineId === g.id && e.dxKey === key); });
    return saved || inTasks || draftLines(p).some(said) || problemsOf(p).some(function (x) { return segments(x.plan, heads(p)).some(said); }) ? "listed" : "";
  }

  /* put one line into the chosen place -> the record to remember */
  function writeLine(p, g, item, extra, target, today, unlabelled, section) {
    var prob = findProblem(p, g), line = (prob || unlabelled ? "" : planLabel(g) + ": ") + item + extra, rec = { target: target, line: line, date: today };
    if (target === "problem-list") {
      p.admission = p.admission || {}; var list = p.admission.problems = p.admission.problems || [];
      if (!prob) {
        prob = list.filter(function (x) { return x && x.text === GENERAL && x.status !== "Resolved"; })[0];
        if (!prob) { prob = { text: GENERAL, status: "Active", plan: "", source: "dx-plan" }; list.push(prob); }
      }
      if (section) rec.section = section;
      prob.plan = planAdd(prob.plan, section, line, heads(p).concat(section || []));
      return rec;
    }
    var d = p.noteDraft = p.noteDraft || { date: today, text: "", course: "" };
    if (!String(d.text || "").trim()) { d.date = today; d.text = ""; }
    var lines = d.text ? d.text.split("\n") : [], head = prob ? "# " + prob.text + ":" : "# Plan:";
    var at = -1; lines.some(function (l, i) { if (/^\s*#/.test(l) && (prob ? fits(g, l) : /^\s*#+\s*plan\s*:?\s*$/i.test(l))) { at = i; return true; } return false; });
    if (at >= 0) { var j = at + 1; while (j < lines.length && lines[j].trim() && !/^\s*#/.test(lines[j])) j++; lines.splice(j, 0, "- " + line); }
    else { while (lines.length && !lines[lines.length - 1].trim()) lines.pop(); if (lines.length) lines.push(""); lines.push(head, "- " + line); rec.head = head; }
    d.text = lines.join("\n");
    return rec;
  }
  /* take back exactly what a record wrote */
  function eraseLine(p, r) {
    if (r.target === "daily-note") {
      var lines = draftLines(p), i = lines.map(bare).lastIndexOf(r.line); if (i < 0) return;
      lines.splice(i, 1);
      ((p.dxPlan) || []).forEach(function (o) {   // a heading added for a tick goes once nothing is left under it
        if (!o.head) return; var h = lines.indexOf(o.head); if (h < 0 || (lines[h + 1] && lines[h + 1].trim() && !/^\s*#/.test(lines[h + 1]))) return;
        lines.splice(h, 1); if (h > 0 && !String(lines[h - 1]).trim()) lines.splice(h - 1, 1);
      });
      p.noteDraft.text = lines.join("\n"); return;
    }
    var list = problemsOf(p);
    for (var k = 0; k < list.length; k++) {
      var next = planRemove(list[k].plan, r.line, heads(p));
      if (next == null) continue;
      list[k].plan = next;
      if (list[k].source === "dx-plan" && list[k].text === GENERAL && !list[k].plan && !(list[k].course || "").length) list.splice(k, 1);
      return;
    }
  }

  /* ---------- ticked drugs -> the Medication list (p.admission.meds, the list the Meds tab draws) ----------
     A therapy line that starts with a drug name and a dose becomes an inpatient med, in the same shape as one added by hand there. */
  var DOSE = "\\d[\\d./]*(?:\\s*(?:to|-)\\s*\\d[\\d.]*)?\\s*(?:mg PE\\/kg|(?:mg|mcg|g|units)\\/kg(?:\\/(?:h|day))?|mg|mcg|g|units|DS tablet)(?![A-Za-z])";
  var DRUGLINE = new RegExp("^([A-Z][A-Za-z\\- ]*?)\\s+(" + DOSE + ")\\s*(PO or IV|IV or PO|PO or SC|IV\\/PO|PO\\/IV|IV\\/IM|IV\\/SC|SC\\/IM|PO\\/NG|PR|PO\\/SC|SC\\/PO|SC\\/IV|PO\\/NG|IV|IM|PO|SC|nebulized)?\\s*(.*)$");
  function parseDrug(item) {
    var m = DRUGLINE.exec(String(item || "").split(",")[0].trim());   // words after the first comma are conditions, not the order
    return m && !/^per\b/i.test(m[4]) && !/\s\+\s/.test(m[4]) ? { name: m[1].trim(), dose: m[2], route: m[3] || "", freq: m[4].trim() } : null;
  }
  var isHome = function (x) { return /home|documented|prescri|outpatient/i.test((x && x.group) || ""); };
  function sameMed(a, b, anyDose) {
    var sq = function (d) { return String(d || "").toLowerCase().replace(/\s+/g, ""); };
    return (" " + norm(a.name) + " ").indexOf(" " + norm(b.name) + " ") >= 0 && (anyDose || sq(a.dose) === sq(b.dose));
  }
  function addMed(p, g, op, key, today) {
    var d = parseDrug(op.item); if (!d) return;
    p.admission = p.admission || {}; var meds = p.admission.meds = p.admission.meds || [];
    if (meds.some(function (x) { return !isHome(x) && sameMed(x, d, !!root.MedSync); })) return;   // with med-sync loaded, a new dose updates that entry instead
    var inpt = meds.filter(function (x) { return x.group && !isHome(x); })[0];
    var warn = [];   // said on the med line itself, so it is not lost outside the plan
    if (op.betaLactam && betaDrug(op.item)) warn.push("confirm allergy");
    if (typeof op.eGFR === "number" && op.eGFR < 50) warn.push("confirm renal dose");
    meds.push({ name: d.name, dose: d.dose, route: d.route, freq: [d.freq].concat(warn).filter(Boolean).join(", "), prn: false, group: inpt ? inpt.group : "Inpatient", cls: [], dc: "Continue",
      added: true, nameSet: true, startDate: today, listType: "inpatient", source: "dx-plan", guidelineId: g.id, dxKey: key, isNew: true });
  }
  function dropMed(p, g, key) {   // only the one a tick added, and only while nobody has edited or stopped it
    if (p.admission && p.admission.meds) p.admission.meds = p.admission.meds.filter(function (x) { return !(x.source === "dx-plan" && x.guidelineId === g.id && x.dxKey === key && !x.edited && (!x.dc || x.dc === "Continue")); });
  }

  /* ---------- one review item per test, linked to every diagnosis that ticked it (e.dxRefs: [{g, key, dx}]) ---------- */
  var SYN = { "chest x ray": "cxr", "chest xray": "cxr", ekg: "ecg" };
  function testKey(t) { var n = norm(t); return SYN[n] || n; }
  function dxTitle(p, g) { var x = findProblem(p, g); return (x && String(x.text).split("\n")[0].replace(/^\s*#+\s*/, "").replace(/:.*$/, "").trim()) || g.name || g.id; }
  function refsOf(e) { return e.dxRefs || (e.source === "dx-plan" && e.guidelineId ? [{ g: e.guidelineId, key: e.dxKey, dx: "" }] : []); }
  var sameRef = function (g, key) { return function (r) { return r.g === g.id && r.key === key; }; };
  function linkedTest(p, g, key) { return ((p && p.pending) || []).filter(function (e) { return e && refsOf(e).some(sameRef(g, key)); })[0]; }
  function unlinkTest(p, g, key) {
    var e = linkedTest(p, g, key); if (!e || !fresh(e)) return;
    var is = sameRef(g, key); e.dxRefs = refsOf(e).filter(function (r) { return !is(r); });
    if (e.dxRefs.length) { if (e.guidelineId === g.id && e.dxKey === key) { e.guidelineId = e.dxRefs[0].g; e.dxKey = e.dxRefs[0].key; } return; }
    if (e.source === "dx-plan" && norm(e.test) === e.dxText) p.pending.splice(p.pending.indexOf(e), 1);   // a renamed item is kept
  }
  function addTest(p, g, key, item, target, today) {
    p.pending = p.pending || [];
    var ref = { g: g.id, key: key, dx: dxTitle(p, g) }, e = p.pending.filter(function (x) { return x && x.status !== "Reviewed" && testKey(x.test) === testKey(item); })[0];
    if (e) { e.dxRefs = refsOf(e); if (!e.dxRefs.some(sameRef(g, key))) e.dxRefs.push(ref); return; }
    p.pending.push({ test: item, ordered: today, expected: "", status: "Pending", result: "", src: "dx", source: "dx-plan", guidelineId: g.id, target: target, dxKey: key, dxText: norm(item), dxRefs: [ref] });
  }

  function consults() { return root.CT || (typeof require === "function" ? require("./consult-threads.js") : null); }   // consult / referral ticks also go to the Consults tab
  /* op: { g, kind: "test" | "therapy" | "monitor", item, section (heading for the problem plan), on, betaLactam, eGFR (only when under 50) } -> "added" | "removed" | "blocked" | "" */
  function setItem(p, op, today) {
    if (!p) return "";
    var g = op.g, kind = op.kind, key = norm(op.item), state = itemState(p, g, kind, op.item), editing = !!(p.noteDraft && p.noteDraft.editId);
    var mine = records(p, g, key);
    if (!op.on) {
      if (state !== "own") return "";
      if (editing && mine.some(function (r) { return r.target === "daily-note"; })) return "blocked";
      mine.filter(function (r) { return present(p, r); }).forEach(function (r) { eraseLine(p, r); });
      unlinkTest(p, g, key);
      p.tasks = (p.tasks || []).filter(function (e) { return !(ownEntry(e, g, key, "text") && !e.done); });
      p.dxPlan = (p.dxPlan || []).filter(function (r) { return mine.indexOf(r) < 0; });
      dropMed(p, g, key);
      if (consults()) consults().dropDx(p, g.id, key);
      return "removed";
    }
    if (state) return "";
    var target = route(p, today).target;
    if (target === "daily-note" && editing) return "blocked";   // the draft is a saved note opened for editing, not today's note
    var item = g.keepText ? keepText(op.item).replace(/\s*;\s*/g, ", ") : clean(op.item), extra = "";   // ";" separates plan entries, so one line must not hold it
    if (kind === "therapy" && DRUG.test(op.item)) {
      if (op.betaLactam && betaDrug(op.item)) extra += ", beta-lactam allergy recorded, confirm the reaction";
      if (typeof op.eGFR === "number" && op.eGFR < 50) extra += ", eGFR " + Math.round(op.eGFR) + ", confirm renal dose";
    }
    var rec = writeLine(p, g, item, extra, target, today, kind === "monitor" || !!g.keepText, headName(op.section || ""));
    rec.source = "dx-plan"; rec.guidelineId = g.id; rec.dxKey = key; rec.kind = kind;
    p.dxPlan = (p.dxPlan || []).filter(function (r) { return mine.indexOf(r) < 0; }).concat(rec);
    if (kind === "therapy") addMed(p, g, op, key, today);
    if (kind !== "test" && consults()) consults().fromDx(p, { item: item, why: briefWhy(op.why), section: op.section, g: g.id, key: key, dx: g.name }, today);
    if (kind === "test") addTest(p, g, key, item, target, today);
    return "added";
  }

  /* ---------- the tickable lines of a card ----------
     key: "first_line_options" | "allergy_safe_options" (from a severity branch) or "workup_immediate" | "follow_up_tests" (from the guideline).
     If the structured list is missing or empty (for example an older cached guidelines.json), the older text field is used instead. */
  function parts(s) { return String(s || "").split(/[;\n]+/).map(function (x) { return x.trim(); }).filter(function (x) { return x && !/^not applicable\.?$/i.test(x); }); }
  function options(from, key) {
    var a = [].concat((from && from[key]) || []).map(function (x) { var t = x && typeof x === "object" ? x.text : x; return typeof t === "string" ? t.split(/\s*\|\|\s*why\s*:/i)[0] : t; }).filter(function (x) { return typeof x === "string" && x.trim(); });
    if (a.length) return a;
    if (key === "first_line_options") return parts(from && from.first_line);
    if (key === "workup_immediate") return [].concat((from && from.workup) || []);
    if (key === "allergy_safe_options") {   // only text that really is about beta-lactam allergy, not other alternatives (sulfonamide, HIT)
      var t = String((from && from.allergy_alternatives) || "");
      return /penicillin|beta[\s\-]?lactam|carbapenem|cephalosporin/i.test(t) ? parts(t) : [];
    }
    return [];
  }

  /* ---------- plain text ---------- */
  /* everything from "|| Why:" to the end of its line is on-screen help only */
  var WHY_TAIL = /[ \t]*\|\|[ \t]*why[ \t]*:.*$/gim;
  function noWhy(s) { return String(s == null ? "" : s).replace(WHY_TAIL, ""); }
  /* the short form kept on a consult entry: no evidence detail, link or consensus tag */
  function briefWhy(s) { return String(s || "").split(" \u2014 ")[0].replace(/https?:\/\/\S+/g, "").replace(/^\s*\[Guideline\/Consensus\]\s*/i, "").trim(); }
  /* does a why cite evidence (the [i] badge), or is it only guideline / consensus (the G/C badge)? A link means a study was added, even after the tag. */
  function hasTrial(why) {
    var t = String(why || "").trim();
    return !!t && (/https?:\/\//i.test(t) || (!/^\[Guideline\/Consensus\]/i.test(t) && !/No landmark trial attached/i.test(t)));
  }
  function clean(s) {
    return noWhy(s).replace(/\*+/g, "").replace(/(^|\n)\s*treat(?:ment)?\s*:\s*/gi, "$1").replace(/\s*\(([^()]*)\)/g, function (m, i) { return /\d/.test(i) ? ", " + i : ""; }).replace(/[()]/g, "").replace(/[ \t]{2,}/g, " ").trim();
  }
  /* for edited or pasted plans: the words in brackets are the user's own, so they are kept, without the brackets */
  function keepText(s) {
    return noWhy(s).replace(/\*+/g, "").replace(/(^|\n)\s*treat(?:ment)?\s*:\s*/gi, "$1").replace(/\s*\(([^()]*)\)/g, ", $1").replace(/[()]/g, "").replace(/^[\s,]+/, "").replace(/[ \t]{2,}/g, " ").trim();
  }
  /* a section's paragraph as copied text: line breaks kept, any "|| Why: ..." rationale dropped */
  function paraLines(t) { return String(t || "").split("\n").map(keepText).filter(Boolean); }
  function bullets(a) { return (a || []).map(function (x) { return "- " + clean(x); }); }
  function planText(g, checks) {
    if (g.sections) {   // a guideline laid out as titled sections
      var o = [clean(g.name) + " - " + BADGE, ""];
      if (checks) o.push("Safety checks", "- " + clean(checks.allergy.text), "- " + clean(checks.renal.text));
      else o.push("Allergies and renal function not checked. Verify before ordering.");
      if (checks && checks.renal.level === "warn") o.push("- Renal dosing: " + keepText(g.renal_notes));
      g.sections.forEach(function (s) {
        o.push("", keepText(s.title));
        o = o.concat(paraLines(s.notes || s.paragraph));
        o = o.concat((s.items || []).map(function (x) { return "- " + keepText(x); }));
        if (s.safe) o = o.concat("Options if beta-lactam allergy", s.safe.map(function (x) { return "- " + keepText(x); }));
      });
      return o.concat("", "Source: " + clean(g.source) + ". Reviewed " + g.last_reviewed + ".").join("\n");
    }
    var out = [clean(g.name) + " - " + BADGE, ""];
    if (checks) {
      out.push("Safety checks");
      out.push("- " + clean(checks.allergy.text), "- " + clean(checks.renal.text));
      if (checks.renal.level === "warn") out.push("- Renal dosing: " + clean(g.renal_notes));
      out.push("");
    } else out.push("Allergies and renal function not checked. Verify before ordering.", "");
    (g.severity_branches || []).forEach(function (b) {
      out = out.concat(clean(b.label), "- First line: " + clean(b.first_line), "- Allergy alternative: " + clean(b.allergy_alternatives), "- Duration: " + clean(b.duration), "");
    });
    out = out.concat("Workup", bullets(g.workup), "", "Follow-up and repeat tests", bullets(g.follow_up_tests), "", "Monitoring", bullets(g.monitoring), "", "Discharge readiness", bullets(g.discharge_criteria), "", "Source: " + clean(g.source) + ". Reviewed " + g.last_reviewed + ".");
    return out.join("\n");
  }
  /* De-identified question. Built only from the guideline name (or the typed search term, scrubbed) and coarse flags: no name, MRN, DOB or dates.
     o: { term, age, eGFR, betaLactam, meta (identifiers to strip from a typed term) } */
  function oePrompt(o) {
    var term = String(o.term || ""), oe = root.HTOE || (typeof require === "function" ? require("./oe-handoff.js") : null);
    if (oe && oe.scrubText) term = oe.scrubText(term, o.meta || {});
    term = term.replace(/\[REDACTED\]/g, "").replace(/\b\d{5,}\b/g, "").replace(/\*+/g, "").replace(/\s{2,}/g, " ").trim();
    var age = parseInt(o.age, 10), ctx = [];
    var who = isFinite(age) && age >= 18 ? "an adult inpatient in their " + Math.min(90, Math.floor(age / 10) * 10) + "s" : "an adult inpatient";
    if (typeof o.eGFR === "number" && isFinite(o.eGFR)) ctx.push("eGFR about " + Math.round(o.eGFR / 5) * 5);
    if (o.betaLactam) ctx.push("a recorded beta-lactam allergy");
    return "What is the current Canadian guideline-based inpatient management of " + (term || "[condition]") + " in " + who + (ctx.length ? " with " + ctx.join(" and ") : "") +
      "? Please cover first-line therapy by severity, allergy alternatives, duration, renal dosing, monitoring and discharge readiness.";
  }

  var api = { QUERY_KEY: QUERY_KEY, BADGE: BADGE, CHIPS: CHIPS, isOn: isOn, setOn: setOn, level: level, active: active, testsOn: testsOn, norm: norm, search: search, mentions: mentions, match: match,
    conditionsToProblems: conditionsToProblems, notebookProblems: notebookProblems, samePatient: samePatient, fhirAllergies: fhirAllergies, notebookAllergies: notebookAllergies,
    allergyCheck: allergyCheck, renal: renal, ckdEpi: ckdEpi, clean: clean, keepText: keepText, noWhy: noWhy, briefWhy: briefWhy, hasTrial: hasTrial, paraLines: paraLines, planLabel: planLabel, betaDrug: betaDrug, options: options, route: route, routeLabel: routeLabel, sectionOf: sectionOf, parseDrug: parseDrug, itemState: itemState, setItem: setItem, planText: planText, oePrompt: oePrompt };
  root.DxPlan = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
