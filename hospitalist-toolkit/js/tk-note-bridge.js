/* Hospitalist Toolkit - universal Admission + Daily Note connection layer (window.TKNoteBridge + module.exports for Node tests). Classic script, no dependencies.
   Every clinical module (any tools/<dir>/index.html except the utility tabs) gets it two ways (the guard makes the second a no-op): a <script> tag at the end of its page,
   and shell.js injects it into every tab frame on load, so a NEW module needs nothing but its own tag (see CLAUDE.md "New module checklist").

   TKNoteBridge.getContext()          -> { patient, admissionText, dailyNoteText, problems, pmhx, meds, labs, vitals, fhir, source }  read from localStorage 'rounding-notebook-v1' (the open patient).
                                         Data priority: `fhir` holds the shell's cached Cerner FHIR data once loaded (TKFhirData); getContextAsync() merges it over the notebook values
                                         (FHIR first, pasted admission text as the fallback). Values missing everywhere stay "[__]" (TKNoteBridge.BLANK), never null / undefined.
   TKNoteBridge.applyToDailyNote({ section, problem, bullets })
                                      -> appends plain, deduplicated "- " bullets under the matching "# Problem" heading of TODAY's note draft (creates the heading if absent),
                                         strips "Treat:" prefixes and (parenthetical glosses), saves to localStorage so the Rounding notebook updates live (storage event).
   "tk-context-ready" (window CustomEvent, detail { reason, context })   fired on load, on every notebook save in any frame, and after applyToDailyNote.
   TKNoteBridge.onContext(fn)         -> fn(ctx, reason) now and on every tk-context-ready.   TKNoteBridge.setPlan({ problem, plan: () => [bullets] })  a module's own plan provider
                                         (or define window.TK_PLAN = () => ({ problem, bullets })); without one the bar collects the <li>s of [data-tk-plan] or #plan.
   TKNoteBridge.findings(toolKey)     -> sentences of the admission / daily note that mention this module's topic (not negated), from js/module-deep-links.js TRIGGERS.
   The bar "Insert Plan into Daily Note" is mounted at the bottom of every clinical module page. Wording / thresholds are unverified decision support. */
(function (root) {
  "use strict";
  if (root.TKNoteBridge && root.TKNoteBridge.__v) return;
  var KEY = "rounding-notebook-v1", BLANK = "[__]", VERSION = "1";
  var UTILITY_DIRS = ["today", "plist", "round", "notes", "ai", "forms", "labs", "critical", "exam", "calc", "quiz", "mypearls", "bedflow", "transition", "handouts", "dxplan", "incidental"];   // dir names of tools that do not follow one clinical topic (shell keys: crit = critical/)
  var DIR_KEY = { critical: "crit", infections: "inf", bispecific: "bsab", transplant: "ktx", diabetes: "dm", serology: "sero" };
  var doc = root.document, SELF_SRC = "";
  try { var cs = doc && doc.currentScript; SELF_SRC = cs && cs.src ? cs.src : ""; } catch (e) {}

  var sq = function (s) { return String(s == null ? "" : s).replace(/\s+/g, " ").trim(); };
  var norm = function (s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, ""); };
  function today() { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }

  /* ---- bullet cleaning: plain text only ---- */
  function cleanBullet(s) {
    s = sq(s).replace(/^[-•*–·]+\s*/, "");
    s = s.replace(/^treat(?:ment)?s?\s*[:\-–]\s*/i, "");                    // "Treat: x" / "Treatment - x"
    for (var i = 0; i < 6 && /\([^()]*\)/.test(s); i++) s = s.replace(/\s*\(([^()]*)\)/g, function (m, inner) { inner = sq(inner); return inner && /\d/.test(inner) ? ", " + inner : ""; });   // glosses go; "(5 days)" -> ", 5 days" so doses survive (same rule as js/nb-bridge.js)
    s = s.replace(/[()]/g, "").replace(/\s+([,.;:])/g, "$1").replace(/,(\s*,)+/g, ",").replace(/^[\s,;:]+/, "").replace(/\s{2,}/g, " ").trim();
    return s;
  }
  function dedupe(list) { var seen = {}, out = []; list.forEach(function (b) { var k = norm(b); if (k && !seen[k]) { seen[k] = 1; out.push(b); } }); return out; }

  /* ---- today's note text: add bullets under the matching "# Problem" heading ---- */
  function headName(line) { var m = /^\s*#+\s*(.*)$/.exec(line); return m ? sq(m[1].split(":")[0].replace(/\([^)]*\)/g, "")) : null; }
  function sameProblem(h, want) {
    var a = norm(h), b = norm(want); if (!a || !b) return false;
    if (a === b) return true;
    if ((a.indexOf(b) === 0 || b.indexOf(a) === 0) && Math.min(a.length, b.length) >= 3) return true;
    var toks = String(want).toLowerCase().split(/[^a-z0-9]+/).filter(function (t) { return t.length >= 3; });
    return toks.length > 0 && toks.every(function (t) { return String(h).toLowerCase().indexOf(t) >= 0; });
  }
  function applyToText(text, o) {
    o = o || {};
    var lines = String(text || "").replace(/\r\n?/g, "\n").split("\n"), have = {};
    lines.forEach(function (l) { var k = norm(cleanBullet(l)); if (k) have[k] = 1; });
    var want = dedupe((o.bullets || []).map(cleanBullet).filter(Boolean)), add = [], skipped = [];
    want.forEach(function (b) { (have[norm(b)] ? skipped : add).push(b); });
    if (!add.length) return { text: String(text || ""), added: [], skipped: skipped };
    var name = sq(String(o.problem || o.section || "Plan").replace(/\([^)]*\)/g, "")) || "Plan", at = -1, i;
    for (i = 0; i < lines.length; i++) { var h = headName(lines[i]); if (h != null && sameProblem(h, name)) { at = i; break; } }
    if (at >= 0) {
      var j = at + 1, indent = "";
      while (j < lines.length && lines[j].trim() && !/^\s*#/.test(lines[j])) { var pm = /^(\s*)P\s*:/.exec(lines[j]); if (pm) indent = pm[1] + "  "; j++; }   // SOAP scaffold: bullets nest under P:
      lines.splice.apply(lines, [j, 0].concat(add.map(function (b) { return indent + "- " + b; })));
    } else {
      while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
      if (lines.length) lines.push("");
      lines.push("# " + name + ":"); add.forEach(function (b) { lines.push("- " + b); });
    }
    return { text: lines.join("\n"), added: add, skipped: skipped };
  }

  /* ---- reading the notebook ---- */
  function readS() { try { return JSON.parse(root.localStorage.getItem(KEY) || "null"); } catch (e) { return null; } }
  function activePatient(S) { return (S && S.cur && (S.patients || []).filter(function (x) { return x.id === S.cur; })[0]) || null; }
  var STOPPED = /stop|discontinu|hold/i;
  function medLine(m) { return sq([m.name, m.dose, m.route, m.freq].filter(Boolean).join(" ")); }
  /* Strict PMHx extractor (same rules as the Rounding notebook's pmhxFromNote): starts only at a PMHx / PMH / Past Medical History heading line (a list on the same line is allowed after a colon),
     stops at the next section heading (known name, ALL-CAPS heading with a colon, or a heading right after a blank line), then drops dosing, lab-analyte and numbered A&P / [POA lines. */
  var PM_STOP = /^(?:(?:home |admission |current |outpatient |pre-?admission )?(?:medications?|meds)(?:\s*(?:on|at|prior to|before)\s*(?:admission|presentation|arrival))?(?:\s*(?:&|and|\/)\s*allergies)?|allerg(?:y|ies)|(?:admission |initial )?(?:labs?|laboratory(?: data| results)?|investigations?|diagnostics?|imaging|microbiology|results)(?:\s*(?:on|at)\s*(?:admission|presentation|arrival))?|(?:vitals?|vital signs|exam(?:ination)?|physical exam(?:ination)?)(?:\s*(?:on|at)\s*(?:admission|presentation|arrival))?|assessment(?:\s*(?:and|&|\/)\s*(?:plan|impression))?|impression(?:\s*(?:and|&)\s*plan)?|a\/p|a&p|plan|social(?: history| hx)?|shx|sh|family(?: history| hx)?|fhx|fh|hpi|ros|review of systems|surgical history|past surgical history|psh|pshx|code status|goals of care|functional status)$/i;
  var PM_CAT = /^(?:cardiac|cardiovascular|cv|oncology|onc|cancer|respiratory|pulmonary|resp|neuro(?:logic(?:al)?)?|psych(?:iatric)?|gi|gastrointestinal|gu|renal|endocrine|heme(?:atology)?|id|infectious|msk|musculoskeletal|rheum(?:atology)?|vascular|other|medical)$/i;
  var PM_MED = /\b(?:mg|mcg|g|mL|units|PO|SC|inhaled|BID|TID|QID|PRN|daily|weekly)\b/i, PM_IV = /(?<!\b(?:gold|stage|grade|class|group|type|nyha|ckd|level) )\bIV\b/i;
  var PM_LAB = /\b(?:WBC|Hgb|Plt|Na|K|Cl|HCO3|Cr|Urea|Lactate|VBG|ABG|pH|pCO2|BNP|Troponin)\b/i;
  function pmIsHdr(t, afterBlank) {
    var h = String(t || "").replace(/^[*_\s]+/, "").replace(/[*_\s]*[:\-–—]*\s*$/, "").replace(/\s*\([^)]*\)\s*$/, "");
    if (PM_STOP.test(h)) return true;
    if (/^[A-Z][A-Z\s\/&-]{2,}:\s*$/.test(t) && !PM_CAT.test(h)) return true;
    if (afterBlank && /^[A-Z][A-Z\s\/&-]{5,}:?\s*$/.test(t) && /\s/.test(h) && !PM_CAT.test(h)) return true;
    return !!(afterBlank && /^[A-Z][A-Za-z\s\/&-]{2,40}:\s*$/.test(t) && !PM_CAT.test(h));
  }
  function pmOk(x) { return !(PM_MED.test(x) || PM_IV.test(x) || PM_LAB.test(x) || /^\s*\d+[.)]\s+\D/.test(x) || /\[\s*POA/i.test(x)); }
  function pmhxFromText(raw) {
    var ls = String(raw || "").split(/\r?\n/), hre = /^\s*(?:#{1,6}\s*)?(?:\*\*|__)?\s*(?:problem list\s*\/\s*)?(?:past medical history|pmhx?|pmh)\s*(?:\*\*|__)?\s*([:\-–—])?\s*(?:\*\*|__)?\s*(.*)$/i;
    for (var k = 0; k < ls.length; k++) {
      var m = hre.exec(ls[k]); if (!m || (m[2] && !m[1])) continue;
      var parts = []; if (m[2] && m[2].trim()) parts.push(m[2].trim());
      for (var j = k + 1; j < ls.length; j++) {
        var t = ls[j].trim();
        if (!t) { var n = j + 1; while (n < ls.length && !ls[n].trim()) n++; if (n < ls.length && pmIsHdr(ls[n].trim(), true)) break; continue; }
        if (/^#{1,6}\s/.test(t) || pmIsHdr(t, j > k + 1 && !ls[j - 1].trim())) break;
        var hm = /^[*_\s]*([A-Za-z][A-Za-z \/&]{1,40}?)[*_\s]*(?::|\s[-–—]\s)\s*(.*)$/.exec(t);
        if (hm) { if (PM_STOP.test(hm[1].trim())) break; if (PM_CAT.test(hm[1].trim()) || !hm[2]) { if (hm[2]) parts.push(hm[2]); continue; } }
        parts.push(t);
      }
      var items = [];
      parts.forEach(function (x) {
        if (/^\s*\d+[.)]\s+.*(?:\[\s*POA|\b(?:continue|start|hold|monitor|consider|recheck|restart|titrate|repeat|trend|wean|consult|follow[- ]?up|exacerbation)\b)/i.test(x)) return;
        x.split(/;|,(?![^()]*\))/).forEach(function (y) { y = sq(y.replace(/^(?:\s|[-•*·▪#]|\d{1,2}[.)](?!\d)\s*)+/, "")).replace(/[\s.;,:]+$/, ""); if (y.length > 1 && !PM_STOP.test(y) && pmOk(y)) items.push(y); });
      });
      if (items.length) return items;
    }
    return [];
  }
  function lastMatch(re, s) { var g = new RegExp(re.source, re.flags.indexOf("g") >= 0 ? re.flags : re.flags + "g"), m, last = null; while ((m = g.exec(s))) { last = m; if (!m[0]) g.lastIndex++; } return last; }
  function vitalsFromText(text) {
    var t = String(text || ""), v = { temp: BLANK, hr: BLANK, sbp: BLANK, dbp: BLANK, rr: BLANK, spo2: BLANK, o2: BLANK }, m;
    if ((m = lastMatch(/\b(?:T(?:max|emp(?:erature)?)?|temp(?:erature)?)\s*[:=]?(?:\s*(?:of|is|was|at|~))?\s*((?:3[4-9]|4[0-2])(?:\.\d)?)\b/, t))) v.temp = m[1];
    if ((m = lastMatch(/\b(?:HR|heart rate|pulse(?: rate)?)\s*[:=]?(?:\s*(?:of|is|was|at|~))?\s*(\d{2,3})\b/i, t) || lastMatch(/(?<![A-Za-z0-9])P\s*[:=]?\s*(\d{2,3})\b(?![.\d]*\s*(?:%|mg|mmol|mmHg|\/(?!\s*min)))/, t))) v.hr = m[1];
    if ((m = lastMatch(/\b(?:BP|blood pressure)\s*[:=]?(?:\s*(?:of|is|was|at|~))?\s*(\d{2,3})\s*\/\s*(\d{2,3})\b/i, t))) { v.sbp = m[1]; v.dbp = m[2]; }
    if ((m = lastMatch(/\b(?:RR|resp(?:iratory)? rate)\s*[:=]?(?:\s*(?:of|is|was|at|~))?\s*(\d{1,2})\b/i, t))) v.rr = m[1];
    if ((m = lastMatch(/\b(?:SpO2|O2 sats?|sats?)\s*[:=]?\s*(\d{2,3})\s*%?/i, t))) v.spo2 = m[1];
    if ((m = lastMatch(/\bon\s+(RA|room air|\d{2}\s*%\s*(?:venturi|venti\w*)(?:\s*mask)?|(?:HFNC|high[- ]flow|BiPAP|CPAP|NRB|non-rebreather|venturi)[^.\n;,]{0,30}|\d+(?:\.\d+)?\s*L(?:\/min)?(?:\s*(?:NP|nasal prongs|nasal cannula|HFNC|mask))?)/i, t))) v.o2 = sq(m[1]);
    return v;
  }
  function buildContext(S, fhir) {
    var p = activePatient(S);
    if (!p) return { hasPatient: false, patient: null, admissionText: "", dailyNoteText: "", dailyNoteDate: "", problems: [], pmhx: [], meds: [], labs: [], vitals: vitalsFromText(""), fhir: null, source: "none" };
    var a = p.admission || {}, d = p.noteDraft || {}, adm = String(a.raw || ""), daily = String(d.text || ""), date = d.date || "";
    if (!daily.trim()) { var last = (p.notes || []).slice().sort(function (x, y) { return String(y.date).localeCompare(String(x.date)); })[0]; if (last) { daily = String(last.text || ""); date = last.date || ""; } }   // no draft yet today: the latest saved note
    var meds = (a.meds || []).filter(function (m) { return m && m.name && !STOPPED.test((m.dc || "") + " " + (m.group || "")); }).map(medLine);
    String(a.medsRaw || "").split("\n").map(sq).filter(Boolean).forEach(function (l) { if (meds.map(norm).indexOf(norm(l)) < 0) meds.push(l); });   // merge the pasted home-med list so un-reconciled meds are never missed
    var ctx = {
      hasPatient: true,
      patient: { id: p.id, name: p.name || "", age: p.age || "", sex: p.sex || "", mrn: p.mrn || "", phn: p.phn || "", dob: p.dob || "", admitDate: p.admitDate || "", reason: p.reason || "" },
      admissionText: adm, dailyNoteText: daily, dailyNoteDate: date,
      problems: (a.problems || []).filter(function (x) { return x && x.text && x.status !== "Resolved"; }).map(function (x) { return { text: x.text, plan: x.plan || "", status: x.status || "" }; }),
      pmhx: Array.isArray(p.pmhxList) ? p.pmhxList.map(sq).filter(Boolean) : pmhxFromText(adm),
      meds: meds,
      labs: (p.labs || []).filter(function (l) { return l && l.name; }).map(function (l) { return { name: l.name, value: l.value, unit: l.unit || "", date: l.date || "", source: "notebook" }; }),
      vitals: vitalsFromText(adm + "\n" + daily), fhir: null, source: "notebook"
    };
    return fhir ? mergeFhir(ctx, fhir) : ctx;
  }

  /* ---- FHIR first: the shell's cached resources (TKFhirData in notebook-open.js) win over the pasted text ---- */
  var VITAL_CODES = { temp: [/8310-5|body temperature|^temp/i], hr: [/8867-4|heart rate|^pulse/i], sbp: [/8480-6|systolic/i], dbp: [/8462-4|diastolic/i], rr: [/9279-1|respiratory rate/i], spo2: [/59408-5|2708-6|oxygen saturation|spo2/i] };
  function obsName(o) { var c = o && o.code || {}; return sq(c.text || (c.coding && c.coding[0] && (c.coding[0].display || c.coding[0].code)) || ""); }
  function obsCode(o) { var c = o && o.code || {}; return (c.coding || []).map(function (x) { return x.code; }).join(" ") + " " + obsName(o); }
  function obsWhen(o) { return String(o.effectiveDateTime || (o.effectivePeriod && o.effectivePeriod.start) || o.issued || ""); }
  function obsVal(o) { return o.valueQuantity && o.valueQuantity.value != null ? o.valueQuantity.value : null; }
  function medName(m) { var c = m.medicationCodeableConcept || {}; return sq(c.text || (c.coding && c.coding[0] && c.coding[0].display) || (m.medicationReference && m.medicationReference.display) || ""); }
  function mergeFhir(ctx, f) {
    var out = JSON.parse(JSON.stringify(ctx)); out.fhir = { source: f.source || "fhir", observations: (f.observations || []).length, meds: (f.meds || []).length };
    var obs = (f.observations || []).slice().sort(function (a, b) { return obsWhen(b).localeCompare(obsWhen(a)); }), seen = {};   // newest first
    Object.keys(VITAL_CODES).forEach(function (k) { var o = obs.filter(function (x) { return obsVal(x) != null && VITAL_CODES[k].some(function (re) { return re.test(obsCode(x)); }); })[0]; if (o) { out.vitals[k] = String(obsVal(o)); out.fhir[k] = true; } });
    obs.forEach(function (o) {
      var n = obsName(o), k = norm(n), v = obsVal(o); if (!k || v == null || seen[k]) return; seen[k] = 1;
      if (Object.keys(VITAL_CODES).some(function (vk) { return VITAL_CODES[vk].some(function (re) { return re.test(obsCode(o)); }); })) return;   // vitals handled above
      var i = out.labs.map(function (l) { return norm(l.name); }).indexOf(k), row = { name: n, value: v, unit: (o.valueQuantity && o.valueQuantity.unit) || "", date: obsWhen(o).slice(0, 10), source: "fhir" };
      if (i >= 0) out.labs[i] = row; else out.labs.push(row);
    });
    (f.meds || []).forEach(function (m) { var n = medName(m); if (n && out.meds.map(norm).indexOf(norm(n)) < 0) out.meds.push(n); });
    return out;
  }
  var fhirCache = null, fhirFor = "", fhirBusy = null;
  function fhirFn() { try { if (typeof root.TKFhirData === "function") return root.TKFhirData; var w = root.parent; if (w && w !== root && typeof w.TKFhirData === "function") return w.TKFhirData.bind(w); } catch (e) {} return null; }
  function loadFhir() {
    var S = readS(), p = activePatient(S), fn = fhirFn(); if (!p || !fn) return Promise.resolve(null);
    if (fhirFor === p.id && fhirCache) return Promise.resolve(fhirCache);
    if (fhirBusy) return fhirBusy;
    fhirBusy = Promise.resolve().then(function () { return fn({ id: p.id, mrn: p.mrn, phn: p.phn }); }).then(function (r) {
      fhirBusy = null; if (r && ((r.observations || []).length || (r.meds || []).length)) { fhirCache = r; fhirFor = p.id; broadcast("fhir"); return r; } return null;
    }, function () { fhirBusy = null; return null; });
    return fhirBusy;
  }
  function getContext() { var S = readS(), p = activePatient(S); return buildContext(S, p && fhirFor === p.id ? fhirCache : null); }
  function getContextAsync() { return loadFhir().then(function () { return getContext(); }); }

  /* ---- events ---- */
  var listeners = [], bcT = null;
  function broadcast(reason) {
    var ctx = getContext(); render(ctx);
    try { if (typeof root.CustomEvent === "function") root.dispatchEvent(new root.CustomEvent("tk-context-ready", { detail: { reason: reason, context: ctx } })); } catch (e) {}
    listeners.forEach(function (fn) { try { fn(ctx, reason); } catch (e) {} });
  }
  function onContext(fn) { if (typeof fn !== "function") return; listeners.push(fn); try { fn(getContext(), "init"); } catch (e) {} }
  function later(reason) { clearTimeout(bcT); bcT = setTimeout(function () { broadcast(reason); }, 250); }

  /* ---- writing back ---- */
  function applyToDailyNote(o) {
    o = o || {}; var S = readS(), p = activePatient(S);
    var bullets = dedupe((o.bullets || []).map(cleanBullet).filter(Boolean));
    if (!bullets.length) return { ok: false, reason: "empty", added: [], skipped: [] };
    if (!p) { try { root.navigator.clipboard.writeText(bullets.map(function (b) { return "- " + b; }).join("\n")); } catch (e) {} return { ok: false, reason: "no-patient", added: [], skipped: [], copied: true }; }
    var NB = root.NBBridge, rxs = sq(String(o.problem || o.section || "Plan")).replace(/\([^)]*\)/g, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
    if (NB && typeof NB.apply === "function") {   // preferred: js/nb-bridge.js sends it to the open notebook frame (window.nbPlanApply) so its screen and saved list stay in step
      var nr = NB.apply({ heading: sq(o.problem || o.section || "Plan").replace(/\([^)]*\)/g, "").trim() || "Plan", rx: new RegExp(rxs, "i"), bullets: bullets });
      if (nr && nr.ok) { broadcast("note-updated"); return { ok: true, reason: nr.added.length ? "added" : "duplicate", added: nr.added, skipped: nr.skipped, pid: p.id }; }
      if (nr && nr.reason && !/No Rounding Notebook patient/.test(nr.reason)) return { ok: false, reason: nr.reason, added: [], skipped: [] };
    }
    var d = p.noteDraft = p.noteDraft || { date: today(), text: "", course: "" };
    if (!d.editId && !String(d.text || "").trim()) d.date = today();
    var r = applyToText(d.text, { section: o.section, problem: o.problem, bullets: bullets });
    if (!r.added.length) return { ok: true, reason: "duplicate", added: [], skipped: r.skipped, pid: p.id };
    d.text = r.text; S.savedAt = Date.now();
    try { root.localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { return { ok: false, reason: "storage-full", added: [], skipped: [] }; }
    try { if (root.parent && root.parent !== root) root.parent.postMessage({ type: "HT_NOTE_BRIDGE_UPDATED", pid: p.id, added: r.added.length }, root.location.origin); } catch (e) {}
    broadcast("note-updated");   // the notebook frame / tab gets the browser's "storage" event; this document does not, so tell our own listeners
    return { ok: true, reason: "added", added: r.added, skipped: r.skipped, pid: p.id };
  }

  /* ---- topic findings (js/module-deep-links.js TRIGGERS) ---- */
  function pathInfo() { var path = String(root.location && root.location.pathname || ""), m = /\/tools\/([^\/]+)\//.exec(path); if (m) return { dir: m[1], key: DIR_KEY[m[1]] || m[1] }; if (/\/echo\//.test(path)) return { dir: "echo", key: "echo" }; return { dir: "", key: "" }; }
  function links() { return root.HTModuleLinks || null; }
  function findings(key, limit) {
    var ML = links(); if (!ML || !key) return [];
    var ls = ML.MODULE_DEEP_LINKS.filter(function (l) { return l.tool === key && l.action !== "guideline"; }); if (!ls.length) return [];
    var c = getContext(), out = [], seen = {};
    (c.admissionText + "\n" + c.dailyNoteText).split(/\n|(?<=[.!?])\s+/).forEach(function (s) {
      s = sq(s); if (!s || s.length < 4 || seen[norm(s)] || out.length >= (limit || 3)) return;
      if (ML.scan(s, ls).length) { seen[norm(s)] = 1; out.push(s.length > 160 ? s.slice(0, 157) + "..." : s); }
    });
    return out;
  }

  /* ---- the "Insert Plan into Daily Note" bar ---- */
  var provider = null, bar = null;
  function setPlan(pv) { provider = pv || null; render(); }
  function planText(el) {
    if (!el) return [];
    if (/^(textarea|input)$/i.test(el.tagName)) return String(el.value || "").split("\n");
    var lis = el.querySelectorAll("li"), out = [];
    if (lis.length) { Array.prototype.forEach.call(lis, function (li) { var c = li.cloneNode(true); Array.prototype.forEach.call(c.querySelectorAll("button, script, style, #tkNoteBar"), function (x) { x.remove(); }); out.push(c.textContent); }); return out; }
    return String(el.innerText || el.textContent || "").split("\n");
  }
  /* a tool's note draft (#note textarea from notedraft.js): the lines under a "Plan" / "Recommendations" heading, else its "- " bullets; unfilled [__] lines are skipped */
  function planFromNote(text) {
    var ls = String(text || "").replace(/\r\n?/g, "\n").split("\n"), out = [], on = false, i;
    var blank = function (l) { return /\[\s*_*\s*\]/.test(l); };
    for (i = 0; i < ls.length; i++) {
      var l = ls[i];
      if (/^\s*(?:#+\s*)?(?:plan|a\/p|assessment\s*(?:and|&|\/)\s*plan|recommendations?)\s*:?\s*(.*)$/i.test(l)) { on = true; var rest = /^\s*(?:#+\s*)?(?:plan|a\/p|assessment\s*(?:and|&|\/)\s*plan|recommendations?)\s*:?\s*(.*)$/i.exec(l)[1]; if (rest && !blank(rest)) out.push(rest); continue; }
      if (on) { if (!l.trim()) { if (out.length) break; continue; } if (/^[A-Z][A-Za-z \/&-]{2,30}:\s*$/.test(l.trim())) break; if (!blank(l)) out.push(l); }
    }
    if (!out.length) out = ls.filter(function (l) { return /^\s*[-\u2022*]\s+\S/.test(l) && !blank(l); });
    return out;
  }
  function guessProblem(ctx, label) {
    var ML = links(), key = pathInfo().key, kws = [];
    if (ML) ML.MODULE_DEEP_LINKS.forEach(function (l) { if (l.tool === key && l.action !== "guideline") kws = kws.concat(l.kw); });
    var hitP = ctx.problems.filter(function (p) { return ML && kws.length && ML.scan(p.text, [{ kw: kws }]).length; })[0];
    return hitP ? sq(hitP.text.split(":")[0].replace(/\([^)]*\)/g, "")) : label;
  }
  function collectPlan() {
    var ctx = getContext(), label = sq(String(doc.title || "").split(/[|–—\-]/)[0]) || "Plan", out = null;
    try {
      var r = provider && provider.plan ? provider.plan() : (typeof root.TK_PLAN === "function" ? root.TK_PLAN() : null);
      if (r) out = Array.isArray(r) ? { bullets: r } : r;
      if (provider && provider.problem && out && !out.problem) out.problem = provider.problem;
    } catch (e) { out = null; }
    if (!out) {
      var el = doc.querySelector("[data-tk-plan]") || doc.querySelector("#plan"), b0 = planText(el);
      if (!b0.length) { var nt = doc.querySelector("#note textarea") || doc.querySelector("textarea#note") || doc.querySelector("#note"); b0 = planFromNote(nt && (nt.value != null && nt.tagName === "TEXTAREA" ? nt.value : nt.innerText || nt.textContent)); }   // note draft of the tool
      out = { bullets: b0, problem: el && el.getAttribute && el.getAttribute("data-tk-problem") || "" };
    }
    var b = dedupe((out.bullets || []).map(cleanBullet).filter(function (x) { return x && x.length > 2 && x.length <= 240; })).slice(0, 12);
    return { problem: out.problem || guessProblem(ctx, label), bullets: b };
  }
  function css() {
    if (!doc || doc.getElementById("tkNoteBarCss")) return;
    var s = doc.createElement("style"); s.id = "tkNoteBarCss";
    s.textContent = "#tkNoteBar[hidden]{display:none}#tkNoteBar{position:sticky;bottom:0;z-index:40;display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;margin:14px 0 0;padding:6px 10px;background:#f3f8fe;border-top:1px solid #9cc3ec;font:12.5px/1.4 system-ui,sans-serif;color:#243b53}" +
      "#tkNoteBar button{font:600 12.5px system-ui,sans-serif;color:#fff;background:#0b6bcb;border:0;border-radius:6px;padding:5px 12px;cursor:pointer}#tkNoteBar button:hover{background:#0958a8}" +
      "#tkNoteBar .tkctx{color:#52667a}#tkNoteBar .tkfind{flex-basis:100%;color:#334e68}#tkNoteBar .tkmsg{font-weight:600;color:#1a7f37}#tkNoteBar .tkmsg.warn{color:#b45309}@media print{#tkNoteBar{display:none!important}}";
    (doc.head || doc.documentElement).appendChild(s);
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function render(ctx) {
    if (!bar) return; ctx = ctx || getContext();
    var own = !!doc.querySelector(".nb-ins"); bar.hidden = own; if (own) return;   // tab already has its own "Insert Plan" button (js/nb-wire.js, smear): no second bar
    var st = bar.querySelector(".tkctx"), fd = bar.querySelector(".tkfind");
    st.textContent = ctx.hasPatient ? "Notebook: " + (ctx.patient.name || "patient") + " · admission note " + (ctx.admissionText.trim() ? "✓" : BLANK) + " · today's note " + (ctx.dailyNoteText.trim() ? "✓" : BLANK) + (ctx.fhir ? " · chart data ✓" : "")
      : "No patient open in the Rounding notebook (plan will be copied)";
    var f = findings(pathInfo().key, 3);
    fd.innerHTML = f.length ? "<b>In the notes:</b> " + f.map(esc).join(" &nbsp;|&nbsp; ") : ""; fd.hidden = !f.length;
  }
  function msg(text, warn) { if (!bar) return; var m = bar.querySelector(".tkmsg"); m.textContent = text; m.className = "tkmsg" + (warn ? " warn" : ""); clearTimeout(m._t); m._t = setTimeout(function () { m.textContent = ""; }, 4000); }
  function insertClick() {
    var pl = collectPlan();
    if (!pl.bullets.length) { msg("No plan on screen yet — fill in the tool first.", true); return; }
    var r = applyToDailyNote({ problem: pl.problem, bullets: pl.bullets });
    if (r.reason === "added") msg("Added " + r.added.length + " line" + (r.added.length > 1 ? "s" : "") + " under “" + pl.problem + "” in today's note" + (r.skipped.length ? " (" + r.skipped.length + " already there)" : ""));
    else if (r.reason === "duplicate") msg("Already in today's note.");
    else if (r.reason === "no-patient") msg("No patient open in the notebook — copied to clipboard.", true);
    else msg("Could not save: " + r.reason, true);
  }
  function mount() {
    if (!doc || !doc.body || bar || doc.getElementById("tkNoteBar")) return;
    var pi = pathInfo(); if (!pi.dir || UTILITY_DIRS.indexOf(pi.dir) >= 0) return;
    css(); bar = doc.createElement("div"); bar.id = "tkNoteBar"; bar.className = "no-print";
    bar.innerHTML = '<button type="button" id="tkNoteIns" title="Adds this tool\'s plan as plain bullets under its problem in today\'s Daily note (no duplicates)">Insert Plan into Daily Note</button><span class="tkctx"></span><span class="tkmsg" role="status"></span><div class="tkfind" hidden></div>';
    doc.body.appendChild(bar); bar.querySelector("#tkNoteIns").addEventListener("click", insertClick); render();
  }
  function loadLinks() {
    if (!doc || !SELF_SRC) return;
    var add = function (f, cb) { var s = doc.createElement("script"); s.src = SELF_SRC.replace(/tk-note-bridge\.js.*$/, f); if (cb) s.onload = cb; (doc.head || doc.documentElement).appendChild(s); };
    if (!links()) add("module-deep-links.js", function () { render(); });
    if (!root.NBBridge) add("nb-bridge.js");   // the notebook-frame write path (nbPlanApply); without it the bridge writes localStorage itself
  }
  function init() {
    var pi = pathInfo(); if (UTILITY_DIRS.indexOf(pi.dir) >= 0) return;
    loadLinks(); mount(); broadcast("load"); loadFhir(); setTimeout(function () { render(); }, 1200);
  }
  function isUtilityKey(key) { var dir = Object.keys(DIR_KEY).filter(function (d) { return DIR_KEY[d] === key; })[0] || key; return UTILITY_DIRS.indexOf(dir) >= 0; }

  var api = { __v: VERSION, pmhxFromText: pmhxFromText, KEY: KEY, BLANK: BLANK, UTILITY_DIRS: UTILITY_DIRS, DIR_KEY: DIR_KEY, getContext: getContext, getContextAsync: getContextAsync, applyToDailyNote: applyToDailyNote, onContext: onContext, setPlan: setPlan,
    findings: findings, cleanBullet: cleanBullet, applyToText: applyToText, buildContext: buildContext, mergeFhir: mergeFhir, vitalsFromText: vitalsFromText, isUtilityKey: isUtilityKey, collectPlan: collectPlan, planFromNote: planFromNote };
  root.TKNoteBridge = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (doc && root.addEventListener) {
    root.addEventListener("storage", function (e) { if (e.key === KEY || e.key === null) later("storage"); });
    if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", init); else init();
  }
})(typeof window !== "undefined" ? window : globalThis);
