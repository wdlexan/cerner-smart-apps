/* One-Click CanMEDS-FM Entrustment & EPA Mapper (private, preceptor use). Classic script, no DOM: window.EM + module.exports.
   Deterministic note-gap scanner: given the open patient's note text, labs, vitals and medication names it returns documentation / safety gaps
   mapped to CanMEDS-FM roles and CFPC priority topics / EPAs. Pure functions only: nothing here reads or writes localStorage, the patient record
   or the Cerner chart, and every generated sentence is built from lab names/values, drug class names and fixed teaching text, never from the
   note text itself (so no name, MRN, PHN, DOB or room can enter a generated field note).
   UI wiring is the block `CanMEDS-FM Entrustment & EPA Mapper` in tools/round/index.html (inside the Preceptor Field Notes drawer); anything kept goes ONLY
   to the field-note store (FN, key tk_preceptor_field_notes_v1), never to rounding-notebook-v1, patient exports or OneDrive.
   To switch it off, delete the <script src="../../js/entrustment-mapper.js"> tag (emOK() turns false and the panel disappears).
   Thresholds and keyword lists are UNVERIFIED teaching aids, not clinical decision support. Edit the tables below freely. */
(function (root) {
  'use strict';

  var MED = 'FM Expert', LEAD = 'Leader/Manager';          // keys = FN.ROLES, so entries group correctly in the One45 summary
  var ROLE_LABEL = { 'FM Expert': 'Medical Expert', 'Leader/Manager': 'Leader' };

  /* ---- editable thresholds (SI units: Na/K mmol/L, Cr umol/L, Hgb g/L, WBC and lactate as reported) ---- */
  var T = { naLo: 132, naHi: 148, kLo: 3.4, kHi: 5.2, crAbs: 130, crRise: 1.25, hgb: 95, wbcHi: 14, wbcLo: 3.5, lactate: 2.0,
    sbp: 100, hrHi: 110, hrLo: 50, rr: 24, spo2: 90, tmax: 38.3 };

  /* ---- keyword tables ---- */
  var VTE_RE = /\b(?:VTE|DVT|thrombo-?prophyla\w*|(?:VTE|DVT|clot)\s*(?:ppx|prophylaxis|prevention)|anticoag\w*|enoxaparin|lovenox|dalteparin|fragmin|tinzaparin|innohep|heparin|UFH|LMWH|fondaparinux|arixtra|apixaban|eliquis|rivaroxaban|xarelto|dabigatran|edoxaban|SCDs?|sequential compression|pneumatic compression|compression (?:stockings|devices?)|ambulat\w*|early mobili[sz]\w*|bleeding (?:risk|contraindication)|contraindicat\w*)\b/i;
  var VTE_MEDS_RE = /enoxaparin|lovenox|dalteparin|fragmin|tinzaparin|innohep|heparin|fondaparinux|arixtra|apixaban|eliquis|rivaroxaban|xarelto|dabigatran|pradaxa|edoxaban/i;
  var HOLD_RE = /\b(?:hold|held|holding|stop(?:ped|ping)?|discontinu\w*|d\/c(?:'?d)?|withh\w*|suspend\w*|dose[- ]?(?:reduc\w*|adjust\w*|chang\w*)|reduced dose|renally[- ]dos\w*|renal dos\w*|sick[- ]?day|avoid\w*)\b/i;
  var MEDCLS = [
    { cls: 'ACE inhibitor', re: /\b(?:lisinopril|ramipril|perindopril|enalapril|captopril|quinapril|fosinopril|benazepril|trandolapril|cilazapril|ACE-?i)\b/i, say: /\bACE-?i\w*|ACE inhibitor/i },
    { cls: 'ARB', re: /\b(?:\w{3,}sartan|ARBs?)\b/i, say: /\bARBs?\b/i },
    { cls: 'ARNI', re: /\b(?:sacubitril|entresto|ARNI)\b/i, say: /\bARNI\b/i },
    { cls: 'MRA', re: /\b(?:spironolactone|eplerenone|finerenone|aldactone|MRA)\b/i, say: /\bMRA\b|mineralocorticoid/i },
    { cls: 'NSAID', re: /\b(?:ibuprofen|naproxen|diclofenac|ketorolac|celecoxib|indomethacin|meloxicam|etodolac|advil|motrin|aleve|toradol|NSAIDs?)\b/i, say: /\bNSAIDs?\b/i },
    { cls: 'SGLT2 inhibitor', re: /\b(?:empagliflozin|dapagliflozin|canagliflozin|ertugliflozin|jardiance|forxiga|farxiga|invokana|SGLT-?2i?)\b/i, say: /\bSGLT-?2\w*/i },
    { cls: 'metformin', re: /\b(?:metformin|glucophage|janumet)\b/i, say: /\bmetformin\b/i },
    { cls: 'DOAC', re: /\b(?:apixaban|eliquis|rivaroxaban|xarelto|dabigatran|pradaxa|edoxaban|lixiana|savaysa|DOACs?)\b/i, say: /\bDOACs?\b|anticoag\w*/i },
    { cls: 'full-dose LMWH', re: /\b(?:enoxaparin|lovenox|dalteparin|fragmin|tinzaparin|innohep)\b/i, say: /\bLMWH\b|low[- ]molecular/i, lmwh: true }
  ];
  var NOT_ACTIVE_RE = /\b(?:held|hold|holding|stopped|discontinued|d\/c'?d|not taking|ceased|on hold)\b/i;
  /* abnormal-lab families: how the note would "mention or explain" each one */
  var SAY = {
    na: /\bNa\b|sodium|hyponat\w*|hypernat\w*|\bSIADH\b|free water|\blytes?\b|electrolytes/i,
    k: /\bK\b|\bK\+|potassium|hyperkal\w*|hypokal\w*|\blytes?\b|electrolytes/i,
    cr: /\bcreat\w*|\bCr\b|\bAKI\b|\bAKD\b|kidney|renal|\beGFR\b|\bGFR\b|\bCKD\b|nephro\w*/i,
    hgb: /\bHb\b|\bHgb\b|h(?:a)?emoglobin|an(?:a)?emi\w*|transfus\w*|\bbleed\w*|\bRBC\b|\biron\b/i,
    wbc: /\bWBC\b|leuk\w+|white (?:cell|count|blood)|neutro\w*|infect\w*|sepsis|pneumonia|\bantibiotic\w*|\bCAP\b|\bUTI\b|cellulitis/i,
    lact: /lactate|lactic|sepsis|shock|hypoperfus\w*|\bfluids?\b|\bresus\w*/i,
    trop: /tropon\w*|\btrop\b|\bACS\b|\bNSTEMI\b|\bSTEMI\b|\bMI\b|myocard\w*|ischemi\w*|demand|type 2/i
  };
  var VSAY = {
    sbp: /\bBP\b|\bSBP\b|hypotens\w*|\bMAP\b|pressor\w*|hemodynamic\w*|orthostat\w*/i,
    hr: /\bHR\b|tachy\w*|brady\w*|heart rate|\bAF\b|\bAFib\b|\bRVR\b|rate control|\bpulse\b/i,
    rr: /\bRR\b|resp\w* rate|tachypn\w*|work of breathing|\bWOB\b/i,
    spo2: /\bSpO2\b|\bsats?\b|hypox\w*|\bO2\b|oxygen|room air|\bRA\b|\bNP\b|nasal prongs/i,
    tmax: /\btemp\w*|\bfever\w*|\bfebrile\b|\bTmax\b/i
  };
  var STABLE_RE = /\b(?:vitals?\s+(?:are\s+|were\s+|remain\w*\s+)?(?:stable|wnl|normal|unremarkable)|stable vitals|hemodynamically stable|vitally stable|\bVSS\b|afebrile|normotensive)\b/i;

  /* ---- helpers ---- */
  function num(v) { var m = String(v == null ? '' : v).match(/-?\d+(?:\.\d+)?/); return m ? parseFloat(m[0]) : null; }
  function key(l) { return String(l.date || '') + String(l.time || ''); }
  function latestByTest(labs) {
    var by = {}; (labs || []).forEach(function (l) { if (l && l.name) (by[String(l.name).trim().toLowerCase()] = by[String(l.name).trim().toLowerCase()] || []).push(l); });
    return by;
  }
  function series(by, nameRe) {        // chronological numeric series for the first lab whose name matches
    var out = null;
    Object.keys(by).forEach(function (k) {
      if (out || !nameRe.test(k)) return;
      out = by[k].slice().sort(function (a, b) { return key(a) < key(b) ? -1 : 1; }).map(function (l) { return { v: num(l.value), flag: String(l.flag || '').trim(), unit: l.unit || '' }; }).filter(function (x) { return x.v != null; });
    });
    return out && out.length ? out : null;
  }
  function apSection(text) {           // Assessment & Plan part of a note: from the first A/P-style heading or "# Problem:" line to the end
    var s = String(text || ''), m = /(?:^|\n)[ \t]*(?:#+[ \t]*\S|(?:assessment|a\/p|a&p|impression|plan|problem list)\b)/i.exec(s);
    return m ? { text: s.slice(m.index), found: true } : { text: s, found: false };
  }
  function fmt(v) { return (Math.round(v * 10) / 10).toString(); }
  function joinList(a) { return a.length <= 2 ? a.join(' and ') : a.slice(0, -1).join(', ') + ', and ' + a[a.length - 1]; }

  /* ---- lab evaluation: returns [{key,label,text,flagged}] for the latest value of each tested family ---- */
  function evalLabs(labs) {
    var by = latestByTest(labs), out = [], s;
    function add(k, label, v, unit, dir, extra) { out.push({ key: k, label: label, text: label + ' ' + fmt(v) + (unit ? ' ' + unit : '') + (dir ? ' (' + dir + ')' : '') + (extra ? ', ' + extra : ''), value: v }); }
    if ((s = series(by, /^sodium\b(?!.*(?:urine|random))/))) { var na = s[s.length - 1].v; if (na < T.naLo) add('na', 'Na', na, 'mmol/L', 'low'); else if (na > T.naHi) add('na', 'Na', na, 'mmol/L', 'high'); }
    if ((s = series(by, /^potassium\b(?!.*(?:urine|random))/))) { var k = s[s.length - 1].v; if (k < T.kLo) add('k', 'K', k, 'mmol/L', 'low'); else if (k > T.kHi) add('k', 'K', k, 'mmol/L', 'high'); }
    if ((s = series(by, /^creatinine\b(?!.*(?:urine|random|clearance|ratio))/))) {
      var scale = function (x) { return x < 20 ? x * 88.4 : x; };            // mg/dL -> umol/L
      var vals = s.map(function (x) { return scale(x.v); }), cr = vals[vals.length - 1], base = vals.length > 1 ? Math.min.apply(null, vals.slice(0, -1)) : null;
      var rise = base ? cr / base : null;
      if (cr > T.crAbs || (rise && rise > T.crRise)) add('cr', 'Cr', cr, 'umol/L', 'elevated', rise && rise > T.crRise ? '+' + Math.round((rise - 1) * 100) + '% from the lowest earlier value' : '');
    }
    if ((s = series(by, /^(?:hemoglobin|haemoglobin|hgb|hb)\b/))) { var hb = s[s.length - 1].v; if (hb < 25) hb *= 10; if (hb < T.hgb) add('hgb', 'Hgb', hb, 'g/L', 'low'); }
    if ((s = series(by, /^(?:wbc|white blood|leuk\w+|white cell)/))) { var w = s[s.length - 1].v; if (w > T.wbcHi) add('wbc', 'WBC', w, '10^9/L', 'high'); else if (w < T.wbcLo) add('wbc', 'WBC', w, '10^9/L', 'low'); }
    if ((s = series(by, /^(?:lactate|lactic acid)\b/))) { var la = s[s.length - 1].v; if (la > T.lactate) add('lact', 'Lactate', la, 'mmol/L', 'high'); }
    if ((s = series(by, /^(?:hs-?)?troponin|^trop\b/))) { var tr = s[s.length - 1]; if (/^(?:h|hh|high|a|abn|abnormal|c|crit|critical|\*|↑)/i.test(tr.flag)) add('trop', 'Troponin', tr.v, tr.unit, 'elevated'); }
    return out;
  }

  /* ---- active medication lines -> high-risk classes ---- */
  function medHits(meds) {
    var seen = {}, out = [];
    (meds || []).forEach(function (raw) {
      String(raw || '').split(/\n|;\s+(?=[A-Za-z])/).forEach(function (line) {
        line = line.trim(); if (!line || NOT_ACTIVE_RE.test(line)) return;
        MEDCLS.forEach(function (c) {
          var m = c.re.exec(line); if (!m) return;
          if (c.lmwh) {                      // prophylactic-dose LMWH is not a renal-hold trigger; therapeutic or unknown dose is
            var proph = /\b(?:30|40)\s*mg\b|\b(?:2500|5000)\s*(?:units?|u|iu)\b/i.test(line), therap = /\b1\s*mg\/kg|\b(?:60|70|80|90|100|110|120|130|140|150)\s*mg\b|\b(?:7500|10000|12500|15000|18000)\b|\bbid\b|\bq12h\b|\btwice\b/i.test(line), anyDose = /\d/.test(line);
            if (proph && !therap) return; if (!therap && anyDose) return;
          }
          var name = m[0].toLowerCase(), id = c.cls + '|' + name; if (seen[id]) return; seen[id] = 1; out.push({ cls: c.cls, name: name, c: c });
        });
      });
    });
    return out;
  }
  function hasHoldNear(note, hit) {
    var re = new RegExp('(?:' + hit.c.re.source + ')|(?:' + hit.c.say.source + ')', 'gi'), m, s = String(note || '');
    while ((m = re.exec(s))) { if (HOLD_RE.test(s.slice(Math.max(0, m.index - 70), m.index + m[0].length + 70))) return true; if (m.index === re.lastIndex) re.lastIndex++; }
    return /\b(?:nephrotoxin\w*|sick[- ]?day|renal hold)\b/i.test(s) && HOLD_RE.test(s);
  }

  /* ---- the scan ---- */
  // input: {text, labs:[{name,value,unit,flag,date,time}], vitals:{sbp,hr,rr,spo2,tmax,afebrile}, meds:[strings]}
  function scan(input) {
    input = input || {}; var note = String(input.text || '');
    if (!note.trim()) return { error: 'No note to scan. Pull the active patient\'s note or paste one first.', findings: [], notes: [] };
    var ap = apSection(note), findings = [], notes = [];
    if (!ap.found) notes.push('No Assessment / Plan heading or "# Problem:" line found, so the whole note was searched for lab mentions.');
    var labs = evalLabs(input.labs), meds = medHits(input.meds), v = input.vitals || {}, medLines = (input.meds || []).join('\n');

    // 1. VTE prophylaxis
    if (!VTE_RE.test(note)) {
      var onList = VTE_MEDS_RE.test(medLines);
      findings.push({ id: 'vte', roles: [MED, LEAD], topic: 'Hospitalized Patient / Deep Vein Thrombosis / Patient Safety', safety: true,
        prompt: 'Identified active inpatient admission without documented VTE prophylaxis or bleeding contraindication.',
        next: 'Make VTE prophylaxis (pharmacologic vs. mechanical/contraindication) a mandatory line item at the bottom of every admission and daily B.V.S.H.B. plan.',
        trigger: 'No VTE / anticoagulant / SCD / ambulation / contraindication wording in the note' + (onList ? ' (an anticoagulant IS on the active medication list; it is just not documented in the note)' : '') });
    }

    // 2. Unaddressed abnormal labs
    var miss = labs.filter(function (l) { return !SAY[l.key].test(ap.text); });
    if (miss.length) {
      findings.push({ id: 'labs', roles: [MED], topic: 'Laboratory Investigations / Clinical Decision-Making', safety: true,
        prompt: 'Abnormal lab values (' + miss.map(function (l) { return l.text; }).join('; ') + ') were present on the chart but not synthesized or addressed in the daily Assessment & Plan.',
        next: 'Explicitly account for every out-of-range lab in the problem list—even if only to document that it is chronic/stable and requires no intervention.',
        trigger: miss.length + ' flagged lab' + (miss.length > 1 ? 's' : '') + ' with no mention in the A/P' });
    }

    // 3. Medication hold / nephrotoxin / renal dosing
    var trig = [], cr = labs.filter(function (l) { return l.key === 'cr'; })[0], kk = labs.filter(function (l) { return l.key === 'k' && /high/.test(l.text); })[0];
    if (cr) trig.push('Cr ' + fmt(cr.value) + ' umol/L'); else if (/\bAKI\b|acute kidney injury/i.test(note)) trig.push('AKI documented');
    if (v.sbp != null && v.sbp < T.sbp) trig.push('SBP ' + v.sbp); if (kk) trig.push('K ' + fmt(kk.value));
    if (trig.length && meds.length) {
      var unheld = meds.filter(function (h) { return !hasHoldNear(note, h); });
      if (unheld.length) {
        var names = unheld.map(function (h) { return h.cls + (h.cls.toLowerCase().indexOf(h.name) >= 0 || /^acei|^arbs?$|^arni$|^mra$|^nsaids?$|^doacs?$|^sglt/i.test(h.name) ? '' : ' (' + h.name + ')'); });
        findings.push({ id: 'meds', roles: [MED], topic: 'Prescribing / Drug Interactions & Adverse Effects / Renal Failure', safety: true,
          prompt: 'High-risk medications (' + joinList(names) + ') remained active without a documented hold or renal dose review despite acute hemodynamic/renal/electrolyte changes.',
          next: "Run a 'sick-day / renal hold' pass on the MAR daily whenever Cr, K+, or BP shifts.",
          trigger: 'Present: ' + trig.join(', ') + ' with active ' + joinList(unheld.map(function (h) { return h.name; })) + ' and no hold / dose-adjust wording near it' });
      }
    }

    // 4. Hemodynamic / vital-sign discrepancy. PROVISIONAL: the request was cut off after "SBP < 100,"; thresholds in T are my reading of it.
    var ab = [];
    function vit(k, bad, text) { if (bad) ab.push({ k: k, text: text }); }
    vit('sbp', v.sbp != null && v.sbp < T.sbp, 'SBP ' + v.sbp);
    vit('hr', v.hr != null && (v.hr > T.hrHi || v.hr < T.hrLo), 'HR ' + v.hr);
    vit('rr', v.rr != null && v.rr > T.rr, 'RR ' + v.rr);
    vit('spo2', v.spo2 != null && v.spo2 < T.spo2, 'SpO2 ' + v.spo2 + '%');
    vit('tmax', v.tmax != null && v.tmax >= T.tmax, 'Tmax ' + fmt(v.tmax));
    if (ab.length) {
      var stable = STABLE_RE.test(note), contradicted = ab.filter(function (a) { return stable && (a.k !== 'tmax' || /afebrile/i.test(note)); }), unmentioned = ab.filter(function (a) { return !VSAY[a.k].test(note); });
      var flagged = ab.filter(function (a) { return contradicted.indexOf(a) >= 0 || unmentioned.indexOf(a) >= 0; });
      if (flagged.length) {
        findings.push({ id: 'vitals', roles: [MED, LEAD], topic: 'Clinical Assessment / Hemodynamic Instability & Early Recognition of Deterioration', safety: true, provisional: true,
          prompt: 'Abnormal or borderline vital signs (' + flagged.map(function (a) { return a.text; }).join(', ') + ') were present on the chart but the note ' + (contradicted.length ? 'describes vitals as stable/afebrile' : 'does not address them') + '.',
          next: 'Write the most abnormal vital sign of the last 24 h, your interpretation, and your response in the Vitals line of every B.V.S.H.B. note.',
          trigger: contradicted.length ? 'Note says stable / afebrile but the chart shows ' + joinList(contradicted.map(function (a) { return a.text; })) : 'Abnormal vitals not mentioned anywhere in the note' });
      }
    }
    if (!findings.length) notes.push('No gaps found by these four rules. That does not mean the note is complete.');
    return { findings: findings, notes: notes, labsChecked: labs.length, medsChecked: meds.length, apFound: ap.found };
  }

  // one private field-note entry per selected finding; scrub = de-identification function applied to every generated string
  function toEntries(findings, o) {
    o = o || {}; var scrub = o.scrub || function (t) { return t; }, picked = o.ids ? o.ids : null, types = o.types || ['Strength / Keep Doing', 'Next Step / Coaching'];
    return (findings || []).filter(function (f) { return !picked || picked.indexOf(f.id) >= 0; }).map(function (f) {
      return { learner: o.learner, stage: o.stage, roles: f.roles.slice(), type: types[1], src: 'em', epa: f.topic,
        text: scrub(f.prompt + ' Next step: ' + f.next + ' (CFPC priority topic / EPA: ' + f.topic + ')'), ctx: o.ctx ? scrub(o.ctx) : 'Entrustment & EPA mapper' };
    });
  }
  function fhirMedName(r) {            // FHIR MedicationRequest / MedicationStatement -> display name (active / intended only)
    if (!r || typeof r !== 'object') return ''; var st = String(r.status || '').toLowerCase(); if (st && st !== 'active' && st !== 'intended') return '';
    var cc = r.medicationCodeableConcept, name = cc ? (cc.text || ((cc.coding || []).map(function (c) { return c.display; }).filter(Boolean)[0]) || '') : '';
    if (!name && r.medicationReference) { var ref = r.medicationReference; name = ref.display || ''; if (!name && /^#/.test(ref.reference || '')) { var c = (r.contained || []).filter(function (x) { return x.id === ref.reference.slice(1); })[0]; if (c && c.code) name = c.code.text || ((c.code.coding || []).map(function (k) { return k.display; }).filter(Boolean)[0]) || ''; } }
    var d = r.dosageInstruction && r.dosageInstruction[0]; return name ? name + (d && d.text ? ' ' + d.text : '') : '';
  }

  var api = { T: T, ROLE_LABEL: ROLE_LABEL, scan: scan, toEntries: toEntries, evalLabs: evalLabs, medHits: medHits, apSection: apSection, fhirMedName: fhirMedName };
  root.EM = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
