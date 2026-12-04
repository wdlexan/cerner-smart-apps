/* Diagnosis check <- Rounding notebook bridge. Classic script (no DOM), window.DXNB + module.exports. Needs window.DX (tools/dx/dx.js).
   resources(p, now, {vitals})   notebook patient -> FHIR-shaped resources (the shape DX.buildContext takes): admission date, active problems + reason, labs, vitals read from the
                                 admission note / daily notes (opts.vitals = RW.vitalsFromText), antibiotics + inpatient meds, notes, imaging.
   merge(fhir, nb)               FHIR first (Data Priority Rule): notebook items only fill what FHIR does not have (no encounter -> notebook admit date; same lab name+day -> FHIR wins; meds/problems by name).
   evaluate(p, now, opts)        lightweight check from notebook data alone -> summary(); fullSummary(result) is used by the Diagnosis check tab after its FHIR+notebook run.
   summary(result)               {n, cantMiss, prompts:[{section,title,short,summary,alt}], day}; n = prompts to review (0 = show nothing).
   line(summary)                 the 1-2 line "Diagnosis check" text for the Assessment / Plan; mergeNote(note, lines) puts it under A/P and replaces an earlier one.
   share/shared                  last full result per patient in sessionStorage (so Today / Patient list / notebook show the FHIR-based count when it is fresh and the notebook has not changed since).
   Rules and wording come from dx.js; nothing here diagnoses. */
(function (root) {
  "use strict";
  var DAY = 864e5, CACHE = "tk_dx_last_v1", FRESH_MS = 30 * 60 * 1000;
  var lc = function (s) { return String(s == null ? "" : s).toLowerCase(); };
  function at(d, t) { var a = String(d || "").split("-").map(Number); if (!a[0] || !a[1] || !a[2]) return null; var h = String(t || "06:00").split(":").map(Number); return new Date(a[0], a[1] - 1, a[2], isFinite(h[0]) ? h[0] : 6, isFinite(h[1]) ? h[1] : 0).getTime(); }
  function numOf(v) { var m = String(v == null ? "" : v).match(/^\s*[<>]?\s*(-?\d+(?:\.\d+)?)/); return m ? parseFloat(m[1]) : null; }
  var iso = function (t) { return new Date(t).toISOString(); };
  var isHome = function (g) { return /home|prescri|documented|outpatient/i.test(g || ""); };
  var ALIAS = [[/^(?:creat|cr)\b.*/i, "Creatinine"], [/^(?:hb|hgb)\b.*/i, "Hemoglobin"], [/^lactate.*|^lactic.*/i, "Lactate"], [/^wbc.*|^white.*/i, "WBC"], [/^sodium.*|^na\b.*/i, "Sodium"], [/^potassium.*|^k\b.*/i, "Potassium"]];
  var labText = function (n) { n = String(n || "").trim(); for (var i = 0; i < ALIAS.length; i++) if (ALIAS[i][0].test(n)) return ALIAS[i][1]; return n; };
  var LOINC = { tmax: ["8310-5", "Body temperature"], hr: ["8867-4", "Heart rate"], rr: ["9279-1", "Respiratory rate"], sbp: ["8480-6", "Systolic blood pressure"], spo2: ["59408-5", "Oxygen saturation"], flow: ["3151-8", "Oxygen flow rate"] };

  function resources(p, now, opts) {
    opts = opts || {}; now = now != null ? now : Date.now(); p = p || {};
    var a = p.admission || {}, out = { patient: { resourceType: "Patient", id: "nb-" + (p.id || "x"), gender: /^f/i.test(p.sex || "") ? "female" : /^m/i.test(p.sex || "") ? "male" : undefined, birthDate: p.dob || (p.age ? (new Date(now).getFullYear() - +p.age) + "-01-01" : undefined) },
      encounters: [], medRequests: [], medAdmins: null, observations: [], reports: [], orders: [], procedures: [], pastReports: [], conditions: [], notes: [], failed: [], pending: [], reasons: {} };
    var admit = at(p.admitDate, "00:00");
    if (admit != null && admit <= now) out.encounters.push({ resourceType: "Encounter", id: "nb-enc", status: "in-progress", period: { start: iso(admit) } });
    var cid = 0, cond = function (text) { if (text && !out.conditions.some(function (c) { return lc(c.code.text) === lc(text); })) out.conditions.push({ resourceType: "Condition", id: "nb-c" + (++cid), code: { text: String(text).split(/\n/)[0].slice(0, 160) }, clinicalStatus: { coding: [{ code: "active" }] }, category: [{ coding: [{ code: "encounter-diagnosis" }] }], recordedDate: admit != null ? iso(admit) : undefined }); };
    (a.problems || []).filter(function (x) { return x && x.text && !/resolved/i.test(x.status || ""); }).forEach(function (x) { cond(x.text); });
    if (p.reason) cond(p.reason);
    var oid = 0;
    (p.labs || []).forEach(function (l) {
      var t = at(l.date, l.time), v = numOf(l.value); if (t == null || t > now || !l.name || l.value === "" || l.value == null) return;
      var o = { resourceType: "Observation", id: "nb-o" + (++oid), status: "final", category: [{ coding: [{ code: "laboratory" }] }], code: { text: labText(l.name) }, effectiveDateTime: iso(t) };
      if (v != null) o.valueQuantity = { value: v, unit: l.unit || "" }; else o.valueString = String(l.value);
      if (/high|low|crit/i.test(l.flag || "")) o.interpretation = [{ coding: [{ code: /crit/i.test(l.flag) ? (/low/i.test(l.flag) ? "LL" : "HH") : /low/i.test(l.flag) ? "L" : "H" }] }];
      out.observations.push(o);
    });
    var texts = [], note = function (title, d, text) { if (!String(text || "").trim()) return; var t = at(d, "08:00"); if (t == null) t = admit != null ? admit : now; if (t > now) t = now; texts.push({ time: t, title: title, text: String(text) }); };
    note("Admission note", p.admitDate, a.raw); (p.notes || []).forEach(function (n) { note("Daily note", n.date, (n.text || "") + (n.course ? "\n" + n.course : "")); });
    var dd = p.noteDraft || {}; note("Today's note (draft)", dd.date || new Date(now).toISOString().slice(0, 10), dd.text);
    out.notes = texts.sort(function (x, y) { return x.time - y.time; });
    var vit = opts.vitals || (root.RW && root.RW.vitalsFromText);
    if (vit) texts.forEach(function (n) {   // vital signs written in the notes (same reader the notebook uses elsewhere)
      var v = {}; try { v = vit(n.text) || {}; } catch (e) {}
      var add = function (k, val, unit) { if (val == null) return; out.observations.push({ resourceType: "Observation", id: "nb-o" + (++oid), status: "final", category: [{ coding: [{ code: "vital-signs" }] }], code: { coding: [{ system: "http://loinc.org", code: LOINC[k][0], display: LOINC[k][1] }], text: LOINC[k][1] }, effectiveDateTime: iso(n.time), valueQuantity: { value: val, unit: unit } }); };
      add("tmax", v.tmax, "Cel"); add("hr", v.hr, "/min"); add("rr", v.rr, "/min"); add("sbp", v.sbp, "mm[Hg]"); add("spo2", v.spo2, "%");
      if (v.o2) add("flow", v.o2.on ? (v.o2.flow != null ? v.o2.flow : 1) : 0, "L/min");
    });
    var mid = 0, med = function (name, t, sig) { if (!name) return; var nm = lc(name); if (out.medRequests.some(function (m) { return lc(m.medicationCodeableConcept.text) === nm; })) return;
      out.medRequests.push({ resourceType: "MedicationRequest", id: "nb-m" + (++mid), status: "active", intent: "order", medicationCodeableConcept: { text: name }, authoredOn: t != null ? iso(t) : undefined, dosageInstruction: sig ? [{ text: sig }] : [] }); };
    (p.abx || []).forEach(function (x) { if (!x || !x.drug || x.stopped) return; var s = at(x.start, "08:00"); med(x.drug, s != null && s <= now ? s : admit, [x.route, x.indication].filter(Boolean).join(" ")); });
    (a.meds || []).filter(function (m) { return m && m.name && !isHome(m.group) && !/discontinued/i.test(m.group || ""); }).forEach(function (m) { med(m.name, admit, [m.dose, m.route, m.freq].filter(Boolean).join(" ")); });
    var rid = 0; (p.imaging || []).forEach(function (x) { var t = at(x.date, "12:00"); if (t == null || t > now || !(x.exam || x.mod)) return;
      out.reports.push({ resourceType: "DiagnosticReport", id: "nb-r" + (++rid), status: "final", category: [{ coding: [{ code: "RAD" }] }], code: { text: x.exam || x.mod }, effectiveDateTime: iso(t), conclusion: [x.impression, x.text].filter(Boolean).join(" ") }); });
    return out;
  }
  /* FHIR first; notebook fills gaps only */
  function merge(fhir, nb) {
    fhir = fhir || {}; nb = nb || {};
    var arr = function (x) { return Array.isArray(x) ? x : []; }, out = Object.assign({}, fhir);
    var enc = arr(fhir.encounters).filter(function (e) { return e && e.resourceType === "Encounter"; });
    out.encounters = enc.length ? arr(fhir.encounters) : arr(nb.encounters);
    var ct = function (c) { return lc(c && c.code && (c.code.text || ((c.code.coding || [])[0] || {}).display)); };
    var seen = {}; arr(fhir.conditions).forEach(function (c) { seen[ct(c)] = 1; });
    out.conditions = arr(fhir.conditions).concat(arr(nb.conditions).filter(function (c) { return !seen[ct(c)]; }));
    var mt = function (m) { return lc(m && m.medicationCodeableConcept && m.medicationCodeableConcept.text); }, ms = {}; arr(fhir.medRequests).forEach(function (m) { ms[mt(m)] = 1; });
    out.medRequests = arr(fhir.medRequests).concat(arr(nb.medRequests).filter(function (m) { return !ms[mt(m)]; }));
    var ok = function (o) { var c = o && o.code || {}, n = lc(c.text || ((c.coding || [])[0] || {}).display || ""), d = String(o.effectiveDateTime || "").slice(0, 10); return n + "|" + d; }, os = {}; arr(fhir.observations).forEach(function (o) { os[ok(o)] = 1; });
    out.observations = arr(fhir.observations).concat(arr(nb.observations).filter(function (o) { return !os[ok(o)]; }));
    var rk = function (r) { return lc(r && r.code && r.code.text) + "|" + String(r && r.effectiveDateTime || "").slice(0, 10); }, rs = {}; arr(fhir.reports).concat(arr(fhir.pastReports)).forEach(function (r) { rs[rk(r)] = 1; });
    out.reports = arr(fhir.reports).concat(arr(nb.reports).filter(function (r) { return !rs[rk(r)]; }));
    out.notes = fhir.notes == null ? arr(nb.notes) : arr(fhir.notes).concat(arr(nb.notes).filter(function (n) { return !arr(fhir.notes).some(function (f) { return f.time === n.time && f.title === n.title; }); }));
    if (!fhir.patient || !fhir.patient.birthDate) out.patient = Object.assign({}, nb.patient, fhir.patient || {}, fhir.patient && fhir.patient.birthDate ? {} : { birthDate: (nb.patient || {}).birthDate });
    return out;
  }
  function brief(i) {   // short label for a banner / pill list
    var t = String(i.title || "").trim(), s = String(i.summary || "").trim();
    if (/^not improving$/i.test(t)) { var m = s.match(/Hospital day (\d+)/i); return m ? "Day " + m[1] + " not improving" : "Not improving"; }
    return t.replace(/\.$/, "");
  }
  function summary(res) {
    var prompts = [], cant = false;
    ((res && res.sections) || []).forEach(function (s) { (s.items || []).forEach(function (i) { if (i.status !== "review") return; if (s.id === "bundles") cant = true;
      prompts.push({ section: s.id, title: i.title, short: brief(i), summary: i.summary || "", alt: i.alt || i.next || "" }); }); });
    var c = res && res.ctx; return { n: prompts.length, cantMiss: cant, prompts: prompts, day: c && c.hospitalDay != null ? c.hospitalDay : null };
  }
  function evaluate(p, now, opts) {
    if (!root.DX) return { n: 0, cantMiss: false, prompts: [], day: null, error: "dx.js not loaded" };
    try { now = now != null ? now : Date.now(); var res = root.DX.evaluate(root.DX.buildContext(resources(p, now, opts), { now: now })); var s = summary(res); s.source = "notebook"; return s; }
    catch (e) { return { n: 0, cantMiss: false, prompts: [], day: null, error: String(e && e.message || e) }; }
  }
  /* one or two lines for the Assessment / Plan */
  function line(s) {
    s = s || { n: 0, prompts: [] }; var day = s.day != null ? " (Day " + s.day + ")" : "";
    if (!s.n) return ["Diagnosis check" + day + ": no prompts to review."];
    var cm = s.prompts.filter(function (x) { return x.section === "bundles"; }).map(function (x) { return x.short; }), rest = s.prompts.filter(function (x) { return x.section !== "bundles"; }).map(function (x) { return x.short; });
    var l = ["Diagnosis check" + day + ": " + s.n + " prompt" + (s.n > 1 ? "s" : "") + " reviewed" + (rest.length ? " — " + rest.join("; ") : "") + "."];
    if (cm.length) l.push("Diagnosis check, can't-miss: " + cm.join("; ") + ".");
    return l;
  }
  var DXL = /^\s*Diagnosis check\b/i, AP = /^(A\/P|A&P|Assessment(?:\s*(?:and|&|\/)\s*Plan)?|Plan)\s*:?\s*$/i;
  function mergeNote(note, lines) {
    lines = [].concat(lines || []).filter(Boolean); note = String(note || ""); if (!lines.length) return note;
    var L = note.split("\n"), first = -1, i;
    for (i = 0; i < L.length; i++) if (DXL.test(L[i])) { if (first < 0) first = i; }
    if (first >= 0) { L = L.filter(function (x) { return !DXL.test(x); }); L.splice.apply(L, [first, 0].concat(lines)); return L.join("\n"); }
    for (i = 0; i < L.length; i++) if (AP.test(L[i]) && !/^\s/.test(L[i])) { L.splice.apply(L, [i + 1, 0].concat(lines)); return L.join("\n"); }
    for (i = 0; i < L.length; i++) if (/^#\s*\S/.test(L[i])) { L.splice.apply(L, [i, 0, "A/P:"].concat(lines, [""])); return L.join("\n"); }
    var b = note.replace(/\s+$/, ""); return (b ? b + "\n\n" : "") + "A/P:\n" + lines.join("\n") + "\n";
  }
  /* fingerprint of what the notebook gave the check, so a cached full result is only trusted while the notebook is unchanged */
  function sig(p) { p = p || {}; var a = p.admission || {}, s = JSON.stringify([p.id, p.admitDate || "", p.reason || "", (p.labs || []).length, (p.labs || []).map(function (l) { return l.value; }).join(","), (a.meds || []).length, (a.problems || []).map(function (x) { return x && x.text; }), (p.abx || []).length, (p.notes || []).length, String(a.raw || "").length]);
    var h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
  function share(pid, summ, p) { try { var o = JSON.parse(sessionStorage.getItem(CACHE) || "{}"); o[pid] = { at: Date.now(), n: summ.n, cantMiss: summ.cantMiss, prompts: summ.prompts, day: summ.day, nb: p ? sig(p) : "" }; sessionStorage.setItem(CACHE, JSON.stringify(o)); } catch (e) {} }
  function shared(pid, p) { try { var o = (JSON.parse(sessionStorage.getItem(CACHE) || "{}") || {})[pid]; if (!o || Date.now() - o.at > FRESH_MS) return null; if (p && o.nb && o.nb !== sig(p)) return null; return Object.assign({ source: "full" }, o); } catch (e) { return null; } }
  /* best available answer for a notebook patient: fresh full (FHIR + notebook) result, else notebook-only */
  function best(p, now, opts) { var f = p && p.id ? shared("pdfpt-nb-" + p.id, p) : null; return f || evaluate(p, now, opts); }
  /* find the notebook patient that belongs to a FHIR patient (own copy "pdfpt-nb-<id>", else MRN / PHN match) */
  function matchPatient(list, fhirPatient) {
    list = list || []; if (!fhirPatient) return null; var id = String(fhirPatient.id || ""); var m = id.match(/^pdfpt-nb-(.+)$/);
    if (m) return list.find(function (x) { return x.id === m[1]; }) || null;
    var ids = (fhirPatient.identifier || []).map(function (i) { return String(i.value || "").replace(/\W/g, "").toLowerCase(); }).filter(Boolean);
    return list.find(function (x) { return [x.mrn, x.phn].some(function (v) { v = String(v || "").replace(/\W/g, "").toLowerCase(); return v && ids.indexOf(v) >= 0; }); }) || null;
  }
  /* compact exception-only pill: "" when nothing to review (so nothing is shown), amber "⚠️ Dx: N", red "🚨 Can't-miss"; the caller adds the click handler to [data-dxpill] */
  function pill(s, extra) {
    if (!s || !s.n) return "";
    var red = !!s.cantMiss, tip = s.prompts.map(function (x) { return x.short; }).join(" · ").replace(/"/g, "&quot;");
    return '<button type="button" data-dxpill ' + (extra || "") + ' title="Diagnosis check: ' + tip + ' (click to open)" style="font:inherit;font-size:11.5px;font-weight:700;line-height:1.3;padding:1px 9px;border-radius:12px;cursor:pointer;white-space:nowrap;margin-left:6px;border:1px solid ' + (red ? "#c0392b;background:#fdeaea;color:#8a1c1c" : "#c98a00;background:#fff4d6;color:#7a4f00") + '">' + (red ? "🚨 Can't-miss" : "⚠️ Dx: " + s.n) + "</button>";
  }
  var api = { pill: pill, resources: resources, merge: merge, evaluate: evaluate, summary: summary, line: line, mergeNote: mergeNote, sig: sig, share: share, shared: shared, best: best, matchPatient: matchPatient, brief: brief };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; }
  root.DXNB = api;
})(typeof window !== "undefined" ? window : globalThis);
