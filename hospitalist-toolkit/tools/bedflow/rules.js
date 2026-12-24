/* Discharge Blocker & Bed-Flow Agent - logic only (window.BedFlow + module.exports for Node tests). No DOM, no network.
   Census text / CSV / FHIR R4 -> patients -> primary blocker, days stuck, HaH screen, action drafts, escalations, bed-day log.
   Keyword rules and thresholds are UNVERIFIED decision support. Nothing here sends or orders anything. */
(function (root) {
  "use strict";
  const DAY = 864e5, HOUR = 36e5, BLANK = "[__]";
  const CATS = {
    dx: "Diagnostics pending", tx: "Active inpatient therapy", consult: "Consult pending",
    logistics: "Discharge logistics / equipment", ready: "No active blocker (ready / ALC)",
  };
  const CAT_ORDER = ["dx", "consult", "tx", "logistics"]; // which match is primary when several apply
  const RECIPIENTS = ["Charge Nurse", "Unit Flow Coordinator", "Service Lead", "Department Head"];
  const DEFAULT_CONFIG = {
    stable: true, triggers: true, blocker: true, home: true,
    hrMin: 50, hrMax: 110, sbpMin: 100, rrMax: 24, spo2Min: 90, o2Max: 2, tempMax: 38.4,
  };

  /* ---------- dates ---------- */
  const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
  const startOfDay = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const dayDiff = (a, b) => Math.max(0, Math.round((startOfDay(b) - startOfDay(a)) / DAY));
  const fmtDate = (t) => (t == null ? BLANK : new Date(t).toLocaleDateString("en-CA", { month: "short", day: "numeric" }));
  const fmtTime = (t) => new Date(t).toLocaleTimeString("en-CA", { hour: "2-digit", minute: "2-digit", hour12: false });
  // "2026-12-22", "Dec 22", "12/22" (month/day). A date in the future without a year is taken as last year, unless future is allowed (stop dates).
  function parseDate(s, now, future) {
    s = String(s || "").trim();
    let m, y, mo, d, explicit = false;
    if ((m = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s))) { y = +m[1]; mo = +m[2] - 1; d = +m[3]; explicit = true; }
    else if ((m = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*(\d{1,2})\b/i.exec(s))) { mo = MONTHS.indexOf(m[1].toLowerCase()); d = +m[2]; }
    else if ((m = /\b(\d{1,2})\/(\d{1,2})\b/.exec(s))) { mo = +m[1] - 1; d = +m[2]; }
    else return null;
    if (mo < 0 || mo > 11 || d < 1 || d > 31) return null;
    const n = new Date(now);
    if (!explicit) {
      y = n.getFullYear();
      const t = new Date(y, mo, d, 8).getTime();
      if (!future && t > now + DAY) y--;
      if (future && t < now - 180 * DAY) y++;
    }
    return new Date(y, mo, d, 8).getTime(); // date only: assume 08:00
  }

  /* ---------- term matching ---------- */
  const T = (cat, re) => ({ cat, re });
  const TERMS = [
    T("dx", /\b(?:echo(?:cardiogram)?|TTE|TEE|CTPA|CT|MRI|MRCP|ultrasound|x-?ray|CXR|lumbar puncture|LP|biopsy|bx|endoscopy|EGD|colonoscopy|ERCP|bronch(?:oscopy)?|angiogram|cath|holter|stress test|EEG|cultures?|pathology|PET|V\/Q|doppler|thoracentesis|paracentesis|imaging|swallow study|VFSS)\b|\bU\/S\b/gi),
    T("consult", /\b(?:gastroenterology|gastro|cards|cardiology|neurology|neurosurgery|nephrology|respirology|infectious diseases?|ID consult|hematology|heme|oncology|general surgery|gen surg|surgical consult|surgery consult|ortho(?:pedics)?|psych(?:iatry)?|geriatrics?|palliative|endocrine|rheum(?:atology)?|urology|physio(?:therapy)?|speech|dietitian|dietician|social work(?:er)?|consults?)\b/gi),
    T("consult", /\b(?:PT\/OT|PT|OT|SLP|GI|SW)\b/g), // abbreviations: exact case only
    T("tx", /\bIV\s+(?:abx|antibiotics?|ceftriaxone|furosemide|lasix|bumetanide|diure\w*|fluids?|iron|steroids?|insulin|heparin|medications?|therapy)\b|\b(?:abx|antibiotics?|ceftriaxone|pip[- ]?tazo|piperacillin\w*|vanco(?:mycin)?|meropenem|ertapenem|cefazolin|cloxacillin|diuresis|diuresing|diuretics?|insulin (?:drip|infusion)|heparin (?:drip|infusion)|wean(?:ing)? (?:O2|oxygen)|(?:O2|oxygen) (?:wean\w*|titrat\w*)|titrat\w+ (?:O2|oxygen)|on \d+(?:\.\d)?\s?L(?: (?:O2|NP))?|serial (?:labs|lytes|creatinine|troponins?|Hb)|TPN|PCA|CIWA)\b/gi),
    T("logistics", /\b(?:home O2|home oxygen|walker|[24]WW|wheelchair|commode|hospital bed|equipment|mobility aid|LTC|long[- ]term care|placement|assisted living|rehab bed|transfer to rehab|family meeting|home support|home care|transport(?:ation)?|ride home|housing|shelter|special authority|blister ?pack|convalescent|hospice|guardian(?:ship)?)\b/gi),
  ];
  const DONE_AFTER = /^\s*(?:consult(?:ation)?|assessment|referral|results?|report|head|chest|abdo(?:men)?|course)?\s*(?:is |are |has been |have been |was |were |now )?(?:done|completed?|resulted|reviewed|seen|signed off|cleared|delivered|received|arranged|in place|normal|negative|unremarkable|stopped|discontinued|finished|not (?:needed|required|indicated))\b/i;
  const DONE_BEFORE = /(?:\b(?:no|no need for|not for|without|off|completed|done with|seen by|cleared by|declined|stopped|finished|s\/p|post|after|hx of|history of|PO|oral)\s+)$/i;
  const READY = /\b(?:medically (?:ready|stable for (?:discharge|d\/c)|cleared for discharge|discharged)|MRFD|MSFD|ready for (?:discharge|d\/c|home)|d\/c ready|ALC)\b/i;
  const VITAL_SEG = /\b(?:T(?:emp)?|HR|BP|RR|SpO2|sats?)\s*[:=]?\s*\d{2,3}(?:\.\d)?(?:\s*\/\s*\d{2,3})?\s*%?(?:\s*(?:on\s+)?(?:RA\b|room air|\d+(?:\.\d)?\s*L(?:\/min)?(?:\s*NP)?))?/gi;

  function findTerms(text) {
    const clean = String(text || "").replace(VITAL_SEG, " ");
    const logi = [];
    const out = [];
    clean.split(/[;\n|]+|\.\s+|,(?!\d)|\s+[—–-]\s+/).forEach((clause) => {
      const c = clause.trim();
      if (!c) return;
      TERMS.forEach(({ cat, re }) => {
        re.lastIndex = 0;
        let m;
        while ((m = re.exec(c))) {
          const before = c.slice(0, m.index), after = c.slice(m.index + m[0].length);
          if (DONE_BEFORE.test(before) || DONE_AFTER.test(after)) continue;
          if (cat === "logistics") logi.push(m[0].toLowerCase());
          else if (cat === "tx" && /home\s*$/i.test(before)) continue; // "home O2" is equipment, not inpatient therapy
          out.push({ cat, term: m[0], clause: c });
        }
      });
    });
    return out;
  }

  function classify(text) {
    const found = findTerms(text);
    const ready = READY.test(text || "");
    const cats = CAT_ORDER.filter((c) => found.some((f) => f.cat === c));
    let primary, uncertain = false;
    if (ready) primary = cats.includes("logistics") ? "logistics" : "ready";
    else if (cats.length) primary = cats[0];
    else { primary = "ready"; uncertain = true; }
    const mine = found.filter((f) => f.cat === primary);
    const uniq = (a) => a.filter((x, i) => a.indexOf(x) === i);
    return {
      category: primary, uncertain,
      secondary: cats.filter((c) => c !== primary),
      detail: uniq(mine.map((f) => f.term)).join(", "),
      evidence: uniq((ready ? [(READY.exec(text) || [""])[0]] : []).concat(found.map((f) => f.clause))),
    };
  }

  /* ---------- census text ---------- */
  function vitalsFrom(text) {
    const t = String(text || ""), v = {};
    let m;
    if ((m = /\bT(?:emp|max)?\s*[:=]?\s*((?:3[4-9]|4[0-2])(?:\.\d)?)\b/.exec(t))) v.temp = +m[1];
    if ((m = /\bHR\s*[:=]?\s*(\d{2,3})\b/i.exec(t))) v.hr = +m[1];
    if ((m = /\bBP\s*[:=]?\s*(\d{2,3})\s*\/\s*\d{2,3}/i.exec(t))) v.sbp = +m[1];
    if ((m = /\bRR\s*[:=]?\s*(\d{1,2})\b/i.exec(t))) v.rr = +m[1];
    if ((m = /\b(?:SpO2|sats?)\s*[:=]?\s*(\d{2,3})\s*%?/i.exec(t))) v.spo2 = +m[1];
    if (/\b(?:on )?(?:RA\b|room air)/i.test(t)) v.o2 = 0;
    else if ((m = /\b(\d+(?:\.\d)?)\s*L(?:\/min)?\b(?!\s*(?:fluid|bolus|restrict|NS\b|RL\b|neg|pos))/i.exec(t))) v.o2 = +m[1];
    return v;
  }
  function homeFrom(text) {
    if (/\b(?:homeless|no fixed address|NFA|unsafe (?:at )?home|home unsafe|no safe home)\b/i.test(text)) return "excluded";
    if (/\b(?:safe home confirmed|home (?:safety )?confirmed|caregiver confirmed)\b/i.test(text)) return "confirmed";
    return "unknown";
  }
  function sinceFrom(text, now) {
    let m = /\b(?:since|waiting since|requested|ordered|pending since)\s+((?:\d{4}-\d{1,2}-\d{1,2})|(?:[A-Za-z]{3,9}\.?\s*\d{1,2})|(?:\d{1,2}\/\d{1,2}))/i.exec(text);
    if (m) { const t = parseDate(m[1], now); if (t != null) return t; }
    if ((m = /(?:\b[x×]\s*|\bwaiting\s+|\bstalled\s+)(\d{1,3})\s*(?:d|days?)\b/i.exec(text)) || (m = /\b(\d{1,3})\s*days?\s+(?:waiting|stalled)\b/i.exec(text))) return startOfDay(now) - +m[1] * DAY + 8 * HOUR;
    return null;
  }
  // a documented course that has not ended yet -> the therapy is on track, not stalled
  function courseFrom(text, now) {
    let m = /\bday\s*(\d{1,2})\s*(?:of|\/)\s*(\d{1,2})\b/i.exec(text);
    if (m) return { day: +m[1], of: +m[2], end: startOfDay(now) + Math.max(0, +m[2] - +m[1]) * DAY + 20 * HOUR, over: +m[1] > +m[2] };
    m = /\b(?:stop|end)(?:\s*date)?\s*[:=]?\s*((?:\d{4}-\d{1,2}-\d{1,2})|(?:[A-Za-z]{3,9}\.?\s*\d{1,2})|(?:\d{1,2}\/\d{1,2}))/i.exec(text);
    if (m) { const t = parseDate(m[1], now, true); if (t != null) return { end: t + 12 * HOUR, over: startOfDay(t) < startOfDay(now) }; }
    return null;
  }

  function csvRow(line, sep) {
    const out = []; let cur = "", q = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
      else if (c === '"' && !cur.trim()) { q = true; cur = ""; }
      else if (c === sep) { out.push(cur.trim()); cur = ""; }
      else cur += c;
    }
    out.push(cur.trim());
    return out;
  }
  const HEADERS = {
    bed: /^(?:bed|room|rm|location)$/i, label: /^(?:patient|name|initials|pt)$/i, age: /^age$/i, sex: /^(?:sex|gender)$/i,
    admit: /^(?:admit(?:ted)?(?:[ _]date)?|admission[ _]date)$/i, dx: /^(?:dx|diagnosis|problem|reason)$/i,
    blocker: /^(?:blockers?|plan|issues?|pending|barriers?|status)$/i, since: /^(?:since|blocker[ _]since)$/i,
    days: /^(?:days[ _]?stuck|days[ _]blocked)$/i, vitals: /^vitals?$/i, home: /^(?:home|home[ _]environment|social)$/i,
  };
  function makePatient(f, now) {
    const all = [f.blocker, f.dx, f.vitals, f.home, f.since, f.raw].filter(Boolean).join("; ");
    const blockerText = f.blocker != null ? f.blocker : f.raw || "";
    let since = f.since ? parseDate(f.since, now) : null;
    if (since == null && f.days !== undefined && f.days !== "" && !isNaN(+f.days)) since = startOfDay(now) - +f.days * DAY + 8 * HOUR;
    if (since == null) since = sinceFrom(blockerText, now);
    const c = classify(blockerText);
    return {
      bed: f.bed || "", label: f.label || "", age: f.age || "", sex: (f.sex || "").toUpperCase().slice(0, 1), dx: f.dx || "",
      admit: f.admit ? parseDate(f.admit, now) : null, text: blockerText, allText: all, source: f.source || "census text",
      since, sinceKnown: since != null, vitals: vitalsFrom(f.vitals || f.raw || all), home: homeFrom(all), course: courseFrom(blockerText, now),
      category: c.category, uncertain: c.uncertain, secondary: c.secondary, detail: c.detail, evidence: c.evidence, pending: [],
    };
  }
  function parseCensus(text, now) {
    now = now || Date.now();
    const lines = String(text || "").replace(/\r\n?/g, "\n").split("\n");
    const rows = [];
    lines.forEach((l) => { // indented / bulleted lines belong to the patient above
      if (!l.trim()) return;
      if (rows.length && /^(?:\s+|\s*[-•*]\s)/.test(l)) rows[rows.length - 1] += "; " + l.replace(/^\s*[-•*]?\s*/, "");
      else rows.push(l.trim());
    });
    if (!rows.length) return [];
    const sep = [",", "\t", "|"].find((s) => { const h = csvRow(rows[0], s); return h.length > 1 && h.some((x) => HEADERS.blocker.test(x)) && h.some((x) => HEADERS.bed.test(x) || HEADERS.label.test(x)); });
    if (sep) {
      const cols = csvRow(rows[0], sep).map((h) => Object.keys(HEADERS).find((k) => HEADERS[k].test(h)));
      return rows.slice(1).map((r) => {
        const f = { blocker: "" };
        csvRow(r, sep).forEach((v, i) => { const k = cols[i]; if (k) f[k] = v; });
        const as = /^(\d{1,3})\s*([MF])$/i.exec(f.age || ""); if (as) { f.age = as[1]; f.sex = f.sex || as[2]; }
        return makePatient(f, now);
      }).filter((p) => p.bed || p.label);
    }
    return rows.map((r) => {
      const f = { raw: r };
      let rest = r, m;
      if ((m = /^\s*(?:bed|rm|room)?\s*#?\s*([A-Z]?\d{1,4}[A-Z]?(?:-\d{1,2})?)\b[\s:|,.)-]*/i.exec(rest))) { f.bed = m[1]; rest = rest.slice(m[0].length); }
      if ((m = /^((?:[A-Z]\.\s?){2,3}|[A-Z]{2,3}(?=\s*[|,]|\s+\d{2,3}\s*(?:yo\s*)?[MF]\b)|[A-Z][a-z'-]+,\s?[A-Z][a-z'.-]*)[\s:|,)-]*/.exec(rest))) { f.label = m[1].trim(); rest = rest.slice(m[0].length); }
      if ((m = /\b(\d{2,3})\s*(?:yo|y\/o|yr)?\s*([MF])\b/.exec(rest))) { f.age = m[1]; f.sex = m[2]; rest = rest.replace(m[0], " "); }
      f.raw = rest.trim();
      return makePatient(f, now);
    }).filter((p) => p.bed || p.label);
  }

  /* ---------- FHIR R4 ---------- */
  const ccText = (c) => (c && (c.text || (c.coding || []).map((x) => x.display || x.code).find(Boolean))) || "";
  const time = (s) => { const t = s ? new Date(s).getTime() : NaN; return isNaN(t) ? null : t; };
  const ref = (r) => String((r && r.reference) || "").replace(/^.*?(?=Patient\/)/, "").replace(/^Patient\//, "").replace(/^urn:uuid:/, "");
  const CONSULT_RE = /consult|referral|physio|physical therap|occupational|speech|swallow|social work|dietit|\bPT\b|\bOT\b|\bSLP\b/i;
  const DX_RE = /echo|\bCT\b|\bMR[IA]?\b|ultrasound|x-?ray|radiograph|imaging|biopsy|puncture|scopy|EEG|holter|culture|patholog|angio|doppler|nuclear|PET/i;
  const EQUIP_RE = /walker|wheelchair|commode|home oxygen|home O2|equipment|home support|home care|placement|long[- ]term care|family meeting/i;
  const ABX_DIURETIC = /cef|cillin|penem|vanco|mycin|floxacin|metronidazole|piperacillin|tazobactam|azithro|furosemide|bumetanide|insulin|heparin/i;

  function resourcesOf(input) {
    const out = [];
    (function walk(x) {
      if (!x) return;
      if (Array.isArray(x)) return x.forEach(walk);
      if (x.resourceType === "Bundle") return (x.entry || []).forEach((e) => { if (e.resource) { if (!e.resource.id && e.fullUrl) e.resource.id = e.fullUrl.replace(/^urn:uuid:/, ""); walk(e.resource); } });
      if (x.resourceType) out.push(x);
    })(input);
    return out;
  }
  function vitalsFromObs(list) {
    const vit = {}, seen = {};
      (list || []).map((o) => ({ o, t: time(o.effectiveDateTime || o.issued) || 0 })).sort((a, b) => b.t - a.t).forEach(({ o }) => {
        const codes = ((o.code && o.code.coding) || []).map((c) => c.code).join(" ") + " " + ccText(o.code);
        const set = (k, re, q) => { if (!seen[k] && q && typeof q.value === "number" && re.test(codes)) { vit[k] = q.value; seen[k] = 1; } };
        set("temp", /8310-5|temperature/i, o.valueQuantity); set("hr", /8867-4|heart rate/i, o.valueQuantity); set("rr", /9279-1|respiratory rate/i, o.valueQuantity);
        set("spo2", /59408-5|2708-6|oxygen saturation|spo2/i, o.valueQuantity); set("sbp", /8480-6|systolic/i, o.valueQuantity); set("o2", /3151-8|oxygen flow/i, o.valueQuantity);
        (o.component || []).forEach((c) => { if (!seen.sbp && c.valueQuantity && /8480-6|systolic/i.test(((c.code && c.code.coding) || []).map((x) => x.code).join(" ") + ccText(c.code))) { vit.sbp = c.valueQuantity.value; seen.sbp = 1; } });
      });
    return vit;
  }
  function fromFhir(input, now) {
    now = now || Date.now();
    const all = resourcesOf(input).filter((r) => r.resourceType !== "OperationOutcome" && !/entered-in-error/.test(r.status || ""));
    const pats = all.filter((r) => r.resourceType === "Patient");
    return pats.map((pt) => {
      const mine = all.filter((r) => r !== pt && ref(r.subject || r.patient) === pt.id);
      const of = (t) => mine.filter((r) => r.resourceType === t);
      const nm = (pt.name && pt.name[0]) || {};
      const initials = ((nm.given && nm.given[0]) || "").charAt(0) + (nm.family || "").charAt(0);
      const enc = of("Encounter").filter((e) => !/cancelled|finished/.test(e.status || "")).sort((a, b) => (time(b.period && b.period.start) || 0) - (time(a.period && a.period.start) || 0))[0];
      const loc = enc && (enc.location || []).map((l) => l.location && l.location.display).filter(Boolean).pop();
      const items = []; // { cat, term, since, evidence }
      const openSR = of("ServiceRequest").filter((s) => /^(active|draft|on-hold)$/.test(s.status || "active"));
      openSR.forEach((s) => {
        const name = ccText(s.code) || "request", kind = name + " " + (s.category || []).map(ccText).join(" ");
        const cat = EQUIP_RE.test(kind) ? "logistics" : CONSULT_RE.test(kind) ? "consult" : DX_RE.test(kind) ? "dx" : null;
        if (cat) items.push({ cat, term: name, since: time(s.authoredOn), evidence: "ServiceRequest: " + name + " (" + (s.status || "active") + ", " + fmtDate(time(s.authoredOn)) + ")" });
      });
      const pending = [];
      of("DiagnosticReport").filter((d) => /^(registered|partial|preliminary)$/.test(d.status || "")).forEach((d) => {
        const name = ccText(d.code) || "report", t = time(d.effectiveDateTime || d.issued);
        pending.push(name + " (" + d.status + ", " + fmtDate(t) + ")");
        items.push({ cat: "dx", term: name, since: t, evidence: "DiagnosticReport: " + name + " is " + d.status });
      });
      let course = null;
      const meds = of("MedicationRequest").concat(of("MedicationStatement")).filter((m) => (m.status || "active") === "active");
      meds.forEach((m) => {
        const name = ccText(m.medicationCodeableConcept) || (m.medicationReference && m.medicationReference.display) || "";
        const dose = (m.dosageInstruction || m.dosage || [])[0] || {};
        const route = ccText(dose.route) + " " + (dose.text || "") + " " + name;
        if (!name || !/\bIV\b|intravenous/i.test(route) || !ABX_DIURETIC.test(name)) return;
        items.push({ cat: "tx", term: "IV " + name.replace(/\s*\b(?:IV|intravenous)\b\s*/i, " ").trim(), since: time(m.authoredOn || m.effectiveDateTime), evidence: m.resourceType + ": " + name + " (IV, active)" });
        const end = time((m.dispenseRequest && m.dispenseRequest.validityPeriod && m.dispenseRequest.validityPeriod.end) || (dose.timing && dose.timing.repeat && dose.timing.repeat.boundsPeriod && dose.timing.repeat.boundsPeriod.end));
        if (end != null && (!course || end > course.end)) course = { end, over: startOfDay(end) < startOfDay(now) };
      });
      const conds = of("Condition").filter((c) => !/resolved|inactive|remission/.test(ccText(c.clinicalStatus))).map((c) => ccText(c.code)).filter(Boolean);
      const vit = vitalsFromObs(of("Observation"));
      const cats = CAT_ORDER.filter((c) => items.some((i) => i.cat === c));
      const primary = cats[0] || "ready";
      const mineItems = items.filter((i) => i.cat === primary);
      const starts = mineItems.map((i) => i.since).filter((t) => t != null);
      const age = pt.birthDate ? Math.floor((now - time(pt.birthDate)) / (365.25 * DAY)) : "";
      const text = items.map((i) => i.term).join("; ");
      return {
        bed: loc || "", label: initials.toUpperCase() || pt.id, age: age === "" ? "" : String(age), sex: (pt.gender || "").charAt(0).toUpperCase(),
        dx: conds.join(", "), admit: enc ? time(enc.period && enc.period.start) : null, text, allText: text + "; " + conds.join("; "), source: "FHIR R4",
        since: starts.length ? Math.min(...starts) : null, sinceKnown: starts.length > 0, vitals: vit, home: "unknown", course: primary === "tx" ? course : null,
        category: primary, uncertain: !cats.length, secondary: cats.slice(1), detail: mineItems.map((i) => i.term).filter((x, i, a) => a.indexOf(x) === i).join(", "),
        evidence: items.map((i) => i.evidence), pending,
      };
    });
  }

  /* ---------- the toolkit's Rounding notebook (localStorage 'rounding-notebook-v1') ---------- */
  const MAYBE = /\b(?:if|consider|outpatient|as an outpatient|follow[- ]?up|f\/u|after discharge)\b|\[_+\]/i; // not holding the patient in hospital
  // vitalsByPatient: { <notebook id>: FHIR Observations } for patients matched to a chart (chart first, then note text)
  function fromNotebook(nb, now, vitalsByPatient) {
    now = now || Date.now();
    const out = [];
    ((nb && nb.patients) || []).forEach((n) => {
      if (!n || n.status === "discharged" || n.discharged || n.potential) return;
      if (!n.name && !n.room) return;
      const onHah = /hah/i.test(n.room || ""); // same test the notebook uses
      const adm = n.admission || {}, draftNote = n.noteDraft || {};
      const last = (n.notes || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)))[0] || {};
      const note = String(draftNote.text || "").trim() ? draftNote : last;
      const problems = (adm.problems || []).filter((x) => x && x.text && x.status !== "Resolved");
      const items = [];
      const day = (s) => (s ? parseDate(s, now) : null);
      const add = (cat, term, since, evidence) => items.push({ cat, term: String(term).trim(), since, evidence });
      const pending = (n.pending || []).filter((t) => t && t.test && t.status !== "Reviewed" && t.src !== "crit");
      pending.filter((t) => t.status !== "Resulted – needs review").forEach((t) => add("dx", t.test, day(t.ordered), "Tests to review: " + t.test + " (" + (t.status || "pending") + ")"));
      (n.consults || []).filter((c) => c && c.service && /request|await|pending/i.test(c.status || "")).forEach((c) => add("consult", c.service, day(c.date || c.added), "Consults: " + c.service + " (" + c.status + ")"));
      (n.tasks || []).filter((t) => t && t.text && !t.done).forEach((t) => {
        if (MAYBE.test(t.text)) return;
        const found = findTerms(t.text), cat = t.cat === "Consult" ? "consult" : found.length ? CAT_ORDER.find((c) => found.some((x) => x.cat === c)) : null;
        if (cat) add(cat, cat === "consult" && t.cat === "Consult" ? t.text.split(" — ")[0].replace(/\s+consult$/i, "") : found.find((x) => x.cat === cat).term, null, "To-do: " + t.text);
      });
      problems.forEach((x) => String(x.plan || "").split(/\n|;/).forEach((line) => {
        if (!line.trim() || MAYBE.test(line)) return;
        findTerms(line).forEach((f) => add(f.cat, f.term, null, "Plan for " + x.text + ": " + line.trim()));
      }));
      let course = null;
      (n.abx || []).filter((a) => a && a.drug && a.route === "IV").forEach((a) => {
        const start = day(a.start), end = start != null && +a.days ? start + (+a.days - 1) * DAY + 12 * HOUR : null;
        if (end != null && startOfDay(end) < startOfDay(now) && !items.some((i) => i.cat === "tx")) return; // finished course
        add("tx", "IV " + a.drug, start, "Antibiotics: IV " + a.drug + (+a.days ? " for " + a.days + " days from " + a.start : ""));
        if (end != null && (!course || end > course.end)) course = { end, over: startOfDay(end) < startOfDay(now) };
      });
      const noteText = String(note.text || "");
      const readyText = [noteText, (n.discharge || {}).dispo].concat(problems.map((x) => x.plan)).filter(Boolean).join("\n");
      const readyHit = READY.exec(readyText);
      const isReady = !!readyHit && !/\b(?:not|not yet|once|when|until)\s+$/i.test(readyText.slice(0, readyHit.index));
      const cats = CAT_ORDER.filter((c) => items.some((i) => i.cat === c));
      const primary = isReady ? (cats.includes("logistics") ? "logistics" : "ready") : cats[0] || "ready";
      const mine = items.filter((i) => i.cat === primary);
      const uniq = (a) => a.filter((x, k) => x && a.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === k);
      const starts = mine.map((i) => i.since).filter((t) => t != null);
      // vitals: chart, else today's note; admission-note vitals only on the day of admission (older ones say nothing about today)
      const admitToday = n.admitDate && day(n.admitDate) != null && startOfDay(day(n.admitDate)) >= startOfDay(now);
      const fromNote = vitalsFrom(noteText), chart = vitalsFromObs(vitalsByPatient && vitalsByPatient[n.id]);
      const fromText = Object.keys(fromNote).length ? fromNote : admitToday ? vitalsFrom(adm.raw) : {};
      const vitals = Object.assign({}, fromText, chart);
      const allText = problems.map((x) => x.text + "; " + (x.plan || "")).concat(noteText).join("\n");
      const evidence = uniq((readyHit && isReady ? ["Note says: " + readyHit[0]] : []).concat(items.map((i) => i.evidence)));
      evidence.push(Object.keys(chart).length ? "Vitals: chart" : Object.keys(fromText).length ? "Vitals: " + (fromText === fromNote ? "latest daily note" : "admission note") : "Vitals: none current");
      out.push({
        nbid: n.id, onHah, bed: n.room || "", label: n.name || "", age: String(n.age || ""), sex: String(n.sex || "").toUpperCase().slice(0, 1),
        dx: n.reason || problems.map((x) => x.text).join(", "), admit: day(n.admitDate), text: items.map((i) => i.term).join("; "), allText,
        source: "Rounding notebook", since: starts.length ? Math.min(...starts) : null, sinceKnown: starts.length > 0, vitals,
        home: homeFrom([(n.baseline || {}).summary, (n.baseline || {}).raw, noteText].join(" ")), course: primary === "tx" ? course : null,
        category: primary, uncertain: !cats.length && !isReady, secondary: cats.filter((c) => c !== primary),
        detail: uniq(mine.map((i) => i.term)).join(", "), evidence, pending: pending.map((t) => t.test),
      });
    });
    return out;
  }

  /* ---------- days stuck / severity ---------- */
  const keyOf = (p) => (p.nbid ? "nb:" + p.nbid : (String(p.bed || "") + "|" + String(p.label || "")).toLowerCase().replace(/[^a-z0-9|]/g, ""));
  const daysStuck = (p, now) => (p.since == null ? 0 : dayDiff(p.since, now || Date.now()));
  const onTrack = (p, now) => p.category === "tx" && !!p.course && !p.course.over && p.course.end >= startOfDay(now || Date.now());
  function severity(p, now) {
    if (p.uncertain) return { level: "green", text: "Confirm blocker" };
    if (onTrack(p, now)) return { level: "green", text: "On track (planned course)" };
    const d = daysStuck(p, now);
    return d >= 2 ? { level: "red", text: d + " days stalled" } : d === 1 ? { level: "amber", text: "1 day stalled" } : { level: "green", text: "On track" };
  }
  const bedDaysLost = (p, now) => (p.uncertain || onTrack(p, now) ? 0 : daysStuck(p, now));

  /* ---------- Hospital at Home screen ---------- */
  const TRIGGER_RE = /\b(?:ICU|CCU|step[- ]?down|HDU|vasopressors?|norepinephrine|levophed|BiPAP|HFNC|high[- ]flow|airvo|intubat\w*|active (?:GI )?bleed\w*|unstable|chest pain|new (?:AF|arrhythmia)|CIWA|delirium|suicid\w*|1:1|sitter|restraints?|insulin (?:drip|infusion)|heparin (?:drip|infusion))\b/gi;
  function triggersIn(text) {
    const out = [], re = new RegExp(TRIGGER_RE.source, "gi");
    let m;
    while ((m = re.exec(text || ""))) {
      if (/\b(?:no|not|without|off|denies|resolved|weaned (?:off|from)|out of|left)\s+(?:\w+\s+){0,1}$/i.test(text.slice(0, m.index))) continue;
      if (/^\s*(?:resolved|cleared|discontinued|stopped|ruled out)\b/i.test(text.slice(m.index + m[0].length))) continue;
      if (!out.includes(m[0])) out.push(m[0]);
    }
    return out;
  }
  function hahScreen(p, cfg, now) {
    cfg = Object.assign({}, DEFAULT_CONFIG, cfg || {});
    const checks = [], add = (key, label, state, note) => checks.push({ key, label, state, note });
    if (p.onHah) return { status: "no", checks, rationale: "Already on Hospital at Home" };
    const v = p.vitals || {};
    if (cfg.stable) {
      const bad = [], miss = [];
      const chk = (k, name, ok) => { if (v[k] == null) miss.push(name); else if (!ok(v[k])) bad.push(name + " " + v[k]); };
      chk("hr", "HR", (x) => x >= cfg.hrMin && x <= cfg.hrMax); chk("sbp", "SBP", (x) => x >= cfg.sbpMin); chk("rr", "RR", (x) => x <= cfg.rrMax);
      chk("spo2", "SpO2", (x) => x >= cfg.spo2Min); chk("temp", "Temp", (x) => x <= cfg.tempMax);
      if (v.o2 != null && v.o2 > cfg.o2Max) bad.push("O2 " + v.o2 + " L");
      add("stable", "Hemodynamically stable", bad.length ? "fail" : miss.length ? "unknown" : "pass", bad.length ? bad.join(", ") : miss.length ? "not recorded: " + miss.join(", ") : "vitals within limits");
    }
    if (cfg.triggers) { const t = triggersIn(p.allText || p.text); add("triggers", "No ICU / step-down triggers", t.length ? "fail" : "pass", t.length ? "found: " + t.join(", ") : "none found in the text read"); }
    if (cfg.blocker) {
      const atHome = p.category === "tx" && /abx|antibiotic|cef|cillin|penem|vanco|piptazo|pip|diures|furosemide|lasix|bumetanide|serial/i.test(p.detail + " " + p.text);
      add("blocker", "Blocker manageable at home", atHome ? "pass" : "fail", atHome ? p.detail || "IV therapy / serial labs" : CATS[p.category].toLowerCase());
    }
    if (cfg.home) add("home", "Safe home / caregiver", p.home === "confirmed" ? "pass" : p.home === "excluded" ? "fail" : "unknown", p.home === "confirmed" ? "confirmed" : p.home === "excluded" ? "excluded" : "not yet confirmed");
    const failed = checks.filter((c) => c.state === "fail"), unknown = checks.filter((c) => c.state === "unknown");
    // home "unknown" still shows the candidate badge (to be confirmed); missing vitals do not
    const status = failed.length || !checks.length ? "no" : unknown.some((c) => c.key !== "home") ? "check" : "candidate";
    const rationale = status === "no" ? (failed[0] ? failed[0].label + " not met: " + failed[0].note : "No criteria enabled")
      : (p.category === "tx" ? (p.detail || "IV therapy") + " could continue at home" : "Passes the enabled checks") + (unknown.length ? "; confirm " + unknown.map((c) => c.label.toLowerCase()).join(" and ") : "; all enabled checks pass");
    return { status, checks, rationale };
  }

  /* ---------- drafts ---------- */
  const who = (p) => (p.label || BLANK) + " (bed " + (p.bed || BLANK) + "), " + (p.age || BLANK) + (p.sex || "");
  const vitalLine = (v) => [["T", v.temp], ["HR", v.hr], ["SBP", v.sbp], ["RR", v.rr], ["SpO2", v.spo2 == null ? null : v.spo2 + "%"], ["O2", v.o2 == null ? null : v.o2 === 0 ? "RA" : v.o2 + " L"]].map(([k, x]) => k + " " + (x == null ? BLANK : x)).join(", ");
  const DRAFT_TYPES = [["message", "Consult / follow-up message (SBAR)"], ["referral", "Referral draft"], ["order", "Order suggestion (not an order)"], ["note", "Discharge summary / family physician stub"]];
  const defaultDraft = (p) => ({ dx: "message", consult: "message", tx: "order", logistics: "referral", ready: "note" })[p.category];
  function draft(p, type, now, referral) {
    now = now || Date.now();
    const d = daysStuck(p, now), what = p.detail || BLANK, dx = p.dx || BLANK;
    const stuck = p.sinceKnown ? d + " day" + (d === 1 ? "" : "s") + " (since " + fmtDate(p.since) + ")" : BLANK;
    const why = [
      "Category: " + CATS[p.category] + (p.uncertain ? " (nothing matched: please confirm)" : ""),
      "Source: " + p.source + (p.evidence.length ? " - " + p.evidence.join("; ") : ""),
      "Time on blocker: " + stuck,
    ];
    let text;
    if (type === "message") {
      const ask = p.category === "consult" ? "Please see today if possible and advise what you need before discharge."
        : p.category === "dx" ? "Can " + what + " be done / reported today? It is holding discharge."
        : p.category === "logistics" ? "Can you confirm the plan and earliest date for " + what + "?"
        : "Please advise what is needed to move this patient to discharge today.";
      text = "To: " + BLANK + "\nFrom: " + BLANK + " (hospitalist), callback " + BLANK +
        "\n\nS: " + who(p) + ". Waiting on " + what + " - " + CATS[p.category].toLowerCase() + ", " + stuck + "." +
        "\nB: Admitted " + fmtDate(p.admit) + " with " + dx + "." +
        "\nA: " + vitalLine(p.vitals) + "." +
        "\nR: " + ask + "\nThank you.";
    } else if (type === "referral") {
      const kind = referral || (p.category === "logistics" ? (/walker|WW|wheelchair|commode|bed|equipment|aid|O2|oxygen/i.test(p.detail) ? "Equipment" : "Home Support") : p.category === "consult" ? "PT/OT" : "Hospital at Home");
      text = "REFERRAL - " + kind + "\nPatient: " + who(p) + "\nAdmitted: " + fmtDate(p.admit) + "\nDiagnosis: " + dx +
        "\nReason for referral: " + (kind === "Hospital at Home" ? "Possible home management of " + what : what) +
        "\nCurrent vitals: " + vitalLine(p.vitals) +
        "\nMobility / function: " + BLANK + "\nHome and caregiver: " + (p.home === "confirmed" ? "safe home confirmed; details " + BLANK : BLANK) +
        "\nPatient / SDM consent: " + BLANK + "\nRequested by date: " + BLANK + "\nReferring clinician: " + BLANK;
    } else if (type === "order") {
      const lines = [];
      if (p.category === "tx") {
        if (/abx|antibiotic|cef|cillin|penem|vanco|pip/i.test(p.detail + p.text)) lines.push("IV-to-PO step-down check: afebrile, improving, tolerating oral intake, oral option available? Proposed oral agent " + BLANK);
        if (/diures|furosemide|lasix|bumetanide/i.test(p.detail + p.text)) lines.push("Diuretic step-down check: weight " + BLANK + " vs dry weight " + BLANK + "; oral dose " + BLANK);
        if (/O2|oxygen|\d\s?L/i.test(p.detail + p.text)) lines.push("Oxygen wean: target SpO2 " + BLANK + "; reassess for home O2 need");
        lines.push("Stop date: " + (p.course ? "planned end " + fmtDate(p.course.end) + (p.course.over ? " - PAST, review today" : "") : "set one " + BLANK));
      }
      if (p.category === "dx") lines.push("Confirm order for " + what + " is in, with priority and \"needed for discharge today\"", "Decide: could " + what + " be done as an outpatient? " + BLANK);
      if (p.category === "consult") lines.push("Confirm consult order for " + what + " is in and the service has been paged");
      if (p.category === "logistics") lines.push("Confirm orders / forms for " + what + " (e.g. home O2 testing, equipment prescription)");
      lines.push("Discharge prescriptions: reconcile and prepare in advance", "Expected discharge date: " + BLANK);
      text = "ORDER SUGGESTIONS for " + who(p) + " - review each; nothing has been ordered\n" + lines.map((l) => "[ ] " + l).join("\n");
    } else {
      const pend = p.pending.length ? p.pending : p.category === "dx" ? [what + " - ordered / awaited"] : [];
      text = "DISCHARGE SUMMARY / FAMILY PHYSICIAN NOTE (stub)\nPatient: " + who(p) + "\nAdmitted: " + fmtDate(p.admit) + "   Discharged: " + BLANK +
        "\nDiagnosis: " + dx + "\nHospital course: " + BLANK + "\nMedication changes: " + BLANK +
        "\n\nPending results at discharge:\n" + (pend.length ? pend.map((x) => "- " + x + " - follow-up by " + BLANK).join("\n") : "- " + BLANK) +
        "\n\nFollow-up directives for family physician:\n- Review within " + BLANK + " days\n- Recheck " + BLANK + "\n- Outstanding: " + (p.category === "ready" ? BLANK : what) + "\n\nMost responsible physician: " + BLANK;
    }
    return { type, text, why };
  }

  function escalation(p, actions, recipient, now) {
    now = now || Date.now();
    const d = daysStuck(p, now);
    const lines = actions.map((a) => "- " + a.title + ": actioned " + fmtDate(a.actionedAt) + " " + fmtTime(a.actionedAt) + " (" + Math.floor((now - a.actionedAt) / HOUR) + " h ago), not resolved");
    return "To: " + recipient + "\nRe: discharge delay - " + who(p) +
      "\n\nBlocker: " + CATS[p.category] + " - " + (p.detail || BLANK) +
      "\nDelayed: " + (p.sinceKnown ? d + " day" + (d === 1 ? "" : "s") + " / " + Math.max(0, Math.floor((now - p.since) / HOUR)) + " hours (since " + fmtDate(p.since) + " " + fmtTime(p.since) + ")" : "start not recorded " + BLANK) +
      "\n" + lines.join("\n") +
      "\n\nRequest: please help get this cleared today, or tell me who can. Impact: " + (p.onHah ? "Hospital at Home" : "acute") + " bed occupied.\nFrom: " + BLANK + ", callback " + BLANK;
  }

  /* ---------- census merge and bed-day log ---------- */
  function logEntry(p, outcome, freed, now) {
    return { at: now, key: keyOf(p), bed: p.bed, label: p.label, category: p.category, detail: p.detail, lost: bedDaysLost(p, now), freed: Math.max(0, +freed || 0), outcome };
  }
  /* Merge a new census into the stored state: same blocker keeps its start date and the clinician's choices; a changed blocker logs the delay of the old one. */
  function merge(state, incoming, now) {
    now = now || Date.now();
    const byKey = {};
    state.patients.forEach((p) => (byKey[p.key] = p));
    const seen = {};
    incoming.forEach((n) => {
      const key = keyOf(n), old = byKey[key];
      seen[key] = 1;
      const p = Object.assign({ id: old ? old.id : "bf" + now.toString(36) + Math.random().toString(36).slice(2, 6), key }, n);
      if (old) {
        if (n.home === "unknown") p.home = old.home;
        p.hahDismissed = old.hahDismissed;
        if (old.manual) { p.manual = true; p.category = old.category; p.uncertain = false; p.detail = old.detail; }
        const same = old.category === p.category && !old.cleared;
        if (same && old.since != null && (p.since == null || !n.sinceKnown || old.since < p.since)) { p.since = old.since; p.sinceKnown = old.sinceKnown; }
        if (!same && !old.cleared) {
          if (bedDaysLost(old, now) > 0) state.log.push(logEntry(old, "Blocker changed on new census", 0, now));
          state.actions.forEach((a) => { if (a.pid === old.id && !a.resolvedAt) { a.resolvedAt = now; a.outcome = "Blocker changed"; } });
        }
      }
      if (p.since == null) p.since = now; // first seen today; the clinician can correct it
      // a notebook re-import repeats old entries: an unchanged blocker you already resolved stays resolved
      p.cleared = !!(old && old.cleared && n.nbid && old.category === p.category && old.detail === p.detail); p.offCensus = false;
      if (old) state.patients[state.patients.indexOf(old)] = p; else state.patients.push(p);
      byKey[key] = p;
    });
    state.patients.forEach((p) => { if (!seen[p.key]) p.offCensus = true; });
    return state;
  }
  function resolve(state, pid, outcome, freed, now) {
    now = now || Date.now();
    const p = state.patients.find((x) => x.id === pid);
    if (!p || p.cleared) return state;
    state.log.push(logEntry(p, outcome, freed, now));
    state.actions.forEach((a) => { if (a.pid === pid && !a.resolvedAt) { a.resolvedAt = now; a.outcome = outcome; } });
    p.cleared = true; p.clearedOutcome = outcome;
    return state;
  }
  function analytics(state, now) {
    now = now || Date.now();
    const rows = Object.keys(CATS).map((c) => ({ category: c, label: CATS[c], lost: 0, freed: 0, open: 0, count: 0 }));
    const by = {}; rows.forEach((r) => (by[r.category] = r));
    state.log.forEach((e) => { const r = by[e.category]; if (r) { r.lost += e.lost; r.freed += e.freed; r.count++; } });
    state.patients.filter((p) => !p.cleared && !p.offCensus).forEach((p) => (by[p.category].open += bedDaysLost(p, now)));
    const sum = (k) => rows.reduce((s, r) => s + r[k], 0);
    return { rows, lost: sum("lost"), freed: sum("freed"), open: sum("open") };
  }
  const csvCell = (x) => { let s = String(x == null ? "" : x); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const logCsv = (log) => [["date", "bed", "patient", "category", "detail", "bed_days_lost", "bed_days_freed", "outcome"]]
    .concat(log.map((e) => [new Date(e.at).toISOString().slice(0, 10), e.bed, e.label, CATS[e.category], e.detail, e.lost, e.freed, e.outcome]))
    .map((r) => r.map(csvCell).join(",")).join("\n");

  const api = { DAY, HOUR, BLANK, CATS, CAT_ORDER, RECIPIENTS, DEFAULT_CONFIG, DRAFT_TYPES, parseDate, classify, parseCensus, fromNotebook, fromFhir, resourcesOf, vitalsFrom, triggersIn,
    keyOf, daysStuck, onTrack, severity, bedDaysLost, hahScreen, draft, defaultDraft, escalation, merge, resolve, analytics, logCsv, fmtDate, fmtTime };
  root.BedFlow = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
