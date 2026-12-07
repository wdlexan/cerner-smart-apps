/* Resident Note Evaluator (private, preceptor use). Classic script, no DOM: window.NE + module.exports.
   Mode A: deterministic local rubric (no network, no AI). Mode B: de-identified coaching prompt builder.
   Pure functions only: nothing here reads or writes localStorage, the patient record or the Cerner chart. The UI wiring is the block
   `Resident Note Evaluator` in tools/round/index.html (inside the Preceptor Field Notes drawer); feedback it keeps goes to the separate
   field-notes store (FN, key tk_preceptor_field_notes_v1), never to rounding-notebook-v1.
   To switch the feature off, delete the <script src="../../js/note-evaluator.js"> tag: the drawer then skips the panel (neOK() is false).
   Keyword rules and thresholds are UNVERIFIED teaching aids, not clinical decision support. Edit the tables below freely. */
(function (root) {
  'use strict';

  var ROLE_LABEL = { 'FM Expert': 'Medical Expert', 'Communicator': 'Communicator', 'Collaborator': 'Collaborator', 'Health Advocate': 'Health Advocate',
    'Scholar': 'Scholar', 'Leader/Manager': 'Leader / Safety', 'Professional': 'Professional' };   // keys = FN.ROLES, so entries group correctly in the One45 summary

  /* B.V.S.H.B. daily-note components. EDIT HERE if your B.V.S.H.B. means something different: each row is one section the rubric looks for.
     (Working reading: Brief one-liner/hospital day, Vitals, Subjective/overnight, Hospital course = exam + data, Barriers/discharge.) */
  var BVSHB = [
    { L: 'B', name: 'Brief one-liner / hospital day', re: /\bhospital day\b|\bHD\s*#?\s*\d|\bday\s*#?\d+\b|\b\d{2}\s*(?:yo|y\/o|year)|\bone[- ]?liner\b|\bbackground\b|\bpresent(?:ed|s)? with\b|\badmitted (?:with|for|on)\b|\bPOD\s*\d/i },
    { L: 'V', name: 'Vitals', re: /\bvitals?\b|\bafebrile\b|\bTmax\b|\bBP\b|\bSBP\b|\bHR\b\s*[:=]?\s*\d|\bSpO2\b|\bsats?\b|\bRR\b\s*[:=]?\s*\d|\bon (?:RA|room air)\b|\bO2 (?:sat|flow)/i },
    { L: 'S', name: 'Subjective / overnight events', re: /\bsubjective\b|\bovernight\b|\binterval\b|\b(?:pt|patient)\s+(?:reports?|states?|denies|feels?|c\/o|complains|slept|ate)\b|\bdenies\b|\bfeels?\s+(?:better|worse|well|the same|unwell)\b|\bno (?:new )?complaints\b|\bS:\s/i },
    { L: 'H', name: 'Hospital course: exam & data', re: /\bexam\b|\bon exam\b|\bphysical\b|\bobjective\b|\bO:\s|\blabs?\b|\bimaging\b|\bCXR\b|\bJVP\b|\bcrackles\b|\bCTAB\b|\bRRR\b|\babdomen\b|\bsoft\b|\bedema\b|\bGCS\b|\bculture/i },
    { L: 'B', name: 'Barriers / discharge plan', re: /\bbarriers?\b|\bdischarge\b|\bdispo(?:sition)?\b|\bEDD\b|\bALC\b|\bawaiting\b|\bplacement\b|\bhome care\b|\bready for\b|\bgoing home\b|\bPT\/OT\b/i }
  ];

  /* abnormal-lab families: key, name pattern (lab name), mention pattern (how a note refers to it), label */
  var LABS = [
    { key: 'cr', name: /^creatinine\b(?!.*(?:urine|random|clearance|ratio))/i, say: /\bcreat\w*|\bCr\b|\bAKI\b|\bAKD\b|kidney|renal|\beGFR\b|\bGFR\b|\bCKD\b/i, label: 'Creatinine' },
    { key: 'egfr', name: /^(?:e?gfr)\b/i, say: /\bcreat\w*|\bCr\b|\bAKI\b|kidney|renal|\beGFR\b|\bGFR\b|\bCKD\b/i, label: 'eGFR' },
    { key: 'hb', name: /^(?:hemoglobin|haemoglobin|hgb|hb)\b/i, say: /\bHb\b|\bHgb\b|h(?:a)?emoglobin|an(?:a)?emi\w*|transfus\w*|\bGI bleed|\bbleed\w*|\bRBC\b|\biron\b/i, label: 'Hemoglobin' },
    { key: 'wbc', name: /^(?:wbc|white blood|leuk\w+|white cell)/i, say: /\bWBC\b|leuk\w+|white (?:cell|count|blood)|neutro\w*|infect\w*|sepsis|pneumonia|\bantibiotic|\bCAP\b|\bUTI\b/i, label: 'WBC' },
    { key: 'neut', name: /^neutrophil/i, say: /neutro\w*|\bANC\b|\bWBC\b|infect\w*|sepsis/i, label: 'Neutrophils' },
    { key: 'lact', name: /^(?:lactate|lactic acid)\b/i, say: /lactate|lactic|sepsis|shock|hypoperfus\w*|\bfluids?\b|\bresus\w*/i, label: 'Lactate' },
    { key: 'na', name: /^sodium\b(?!.*(?:urine|random))/i, say: /\bNa\b|sodium|hyponat\w*|hypernat\w*|\bSIADH\b|free water/i, label: 'Sodium' },
    { key: 'k', name: /^potassium\b(?!.*(?:urine|random))/i, say: /\bK\b|\bK\+|potassium|hyperkal\w*|hypokal\w*/i, label: 'Potassium' },
    { key: 'mg', name: /^magnesium\b/i, say: /\bMg\b|magnesium|hypomag\w*|hypermag\w*|lytes|electrolytes/i, label: 'Magnesium' },
    { key: 'phos', name: /^phosph\w+/i, say: /\bPO4\b|\bphos\w*|hypophos\w*|hyperphos\w*|lytes|electrolytes/i, label: 'Phosphate' },
    { key: 'ca', name: /^calcium\b|^ca\b/i, say: /\bCa\b|calcium|hypocalc\w*|hypercalc\w*/i, label: 'Calcium' },
    { key: 'glu', name: /^(?:glucose|glu)\b/i, say: /glucose|\bglu\b|hyperglyc\w*|hypoglyc\w*|\bDM2?\b|diabet\w*|insulin|\bA1c\b|\bBG\b|\bSSI\b|\bDKA\b/i, label: 'Glucose' },
    { key: 'inr', name: /^(?:inr|international normalized)/i, say: /\bINR\b|coag\w*|warfarin|anticoag\w*|\bvitamin K\b/i, label: 'INR' },
    { key: 'plt', name: /^platelets?\b/i, say: /\bplt\b|platelet\w*|thrombocytop\w*|\bHIT\b|\bITP\b|bleed\w*/i, label: 'Platelets' },
    { key: 'trop', name: /^troponin/i, say: /tropon\w*|\btrop\b|\bACS\b|\bNSTEMI\b|\bMI\b|myocard\w*|ischemi\w*/i, label: 'Troponin' },
    { key: 'bnp', name: /^(?:nt-?pro-?bnp|bnp)/i, say: /\bBNP\b|\bproBNP\b|\bCHF\b|\bHF\b|heart failure|volume|overload|diure\w*/i, label: 'BNP' },
    { key: 'crp', name: /^c[- ]?reactive|^crp\b/i, say: /\bCRP\b|c[- ]reactive|inflamm\w*|infect\w*|sepsis/i, label: 'CRP' },
    { key: 'lft', name: /^(?:alt|ast|alp|alkaline|bilirubin|ggt)/i, say: /\bLFTs?\b|\bALT\b|\bAST\b|\bALP\b|bilirubin|liver|hepat\w*|transamin\w*|cholesta\w*|jaundice/i, label: 'Liver enzymes / bilirubin' },
    { key: 'alb', name: /^albumin\b/i, say: /albumin|nutrition|malnutri\w*|\bdietit\w*/i, label: 'Albumin' },
    { key: 'hco3', name: /^(?:bicarb\w*|hco3|carbon dioxide)/i, say: /bicarb\w*|\bHCO3|acidosis|alkalosis|acid[- ]base|\bVBG\b|\bABG\b|anion gap/i, label: 'Bicarbonate' },
    { key: 'bun', name: /^(?:urea|bun)\b/i, say: /\burea\b|\bBUN\b|\bAKI\b|renal|kidney|dehydrat\w*|\bGI bleed/i, label: 'Urea' }
  ];

  function lower(s) { return String(s == null ? '' : s).toLowerCase(); }
  function words(s) { return lower(s).replace(/[^a-z0-9%.\s]/g, ' ').split(/\s+/).filter(Boolean); }
  function shingles(ws, n) { var o = {}, c = 0; for (var i = 0; i + n <= ws.length; i++) { var k = ws.slice(i, i + n).join(' '); if (!o[k]) { o[k] = 1; c++; } } return { set: o, n: c }; }
  function overlap(a, b, n) {   // share of a's n-word shingles that also occur in b
    var A = shingles(words(a), n || 4), B = shingles(words(b), n || 4); if (!A.n) return 0;
    var hit = 0; for (var k in A.set) if (B.set[k]) hit++; return hit / A.n;
  }
  function num(v) { var m = String(v == null ? '' : v).match(/-?\d+(?:\.\d+)?/); return m ? parseFloat(m[0]) : null; }
  function dnum(s) { var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5) : null; }

  /* ---------- gathering (read only) ---------- */
  // latest result per test that is abnormal (own flag) and within 3 days of the newest lab; plus Hb falls. labs: [{name,value,unit,flag,date,time}]
  function abnormalLabs(labs) {
    var by = {}, newest = '';
    (labs || []).forEach(function (l) {
      if (!l || !l.name) return; var k = lower(l.name).trim(); (by[k] = by[k] || []).push(l);
      var t = (l.date || '') + (l.time || ''); if (t > newest) newest = t;
    });
    var nd = dnum(newest), out = [];
    Object.keys(by).forEach(function (k) {
      var arr = by[k].slice().sort(function (a, b) { return ((a.date || '') + (a.time || '')) < ((b.date || '') + (b.time || '')) ? -1 : 1; });
      var last = arr[arr.length - 1], prev = arr.length > 1 ? arr[arr.length - 2] : null, fam = null;
      LABS.forEach(function (f) { if (!fam && f.name.test(String(last.name).trim())) fam = f; });
      var flag = String(last.flag || '').trim(), abn = !!flag && !/^(n|normal|ok)$/i.test(flag), drop = false;
      if (fam && fam.key === 'hb' && prev) {
        var a = num(last.value), b = num(prev.value);
        if (a != null && b != null) { var d = b - a; if ((b > 30 && d >= 10) || (b <= 30 && d >= 1)) drop = true; }
      }
      if (!abn && !drop) return;
      var ld = dnum(last.date); if (nd != null && ld != null && nd - ld > 3) return;   // stale
      out.push({ name: String(last.name).trim(), key: fam ? fam.key : '', label: fam ? fam.label : String(last.name).trim(), value: last.value, unit: last.unit || '',
        flag: abn ? flag : '', date: last.date || '', time: last.time || '', drop: drop, prev: prev ? prev.value : '', say: fam ? fam.say : new RegExp('\\b' + String(last.name).trim().split(/\s+/)[0].replace(/[^A-Za-z0-9]/g, '') + '\\b', 'i') });
    });
    return out;
  }
  function pickLatestNote(p, beforeDate) {
    var arr = (p.notes || []).filter(function (n) { return n && String(n.text || '').trim() && (!beforeDate || (n.date || '') < beforeDate); })
      .sort(function (a, b) { return (a.date || '') < (b.date || '') ? 1 : -1; });
    return arr[0] || null;
  }
  // collect(p, {type, labs, vitals}) -> {type, text, prior, source, problems, labs (abnormal), vitals, admitDate, today}. Never mutates p.
  function collect(p, o) {
    o = o || {}; p = p || {}; var type = o.type === 'daily' ? 'daily' : 'admission';
    var adm = (p.admission && p.admission.raw) || '', text = '', prior = '', source = '';
    if (type === 'admission') { text = adm; source = adm ? 'Admission note' : ''; }
    else {
      var d = p.noteDraft || {}, draft = String(d.text || '').trim();
      if (draft) { text = d.text; source = "Today's draft note"; var pn = pickLatestNote(p, d.date || ''); prior = pn ? pn.text : ''; }
      else { var ln = pickLatestNote(p); if (ln) { text = ln.text; source = 'Latest saved note (' + (ln.date || '?') + ')'; var pn2 = pickLatestNote(p, ln.date || ''); prior = pn2 ? pn2.text : ''; } }
    }
    var probs = ((p.admission && p.admission.problems) || []).filter(function (x) { return x && x.text && !/resolv/i.test(x.status || ''); }).map(function (x) { return String(x.text); });
    return { type: type, text: text, prior: prior, source: source, problems: probs, labs: abnormalLabs(o.labs || p.labs || []), vitals: o.vitals || {},
      admitDate: p.admitDate || '', today: o.today || '' };
  }

  /* ---------- Mode A: rubric ---------- */
  function section(text, startRe, stopRe) {
    var m = startRe.exec(text); if (!m) return '';
    var rest = text.slice(m.index + m[0].length), s = stopRe ? stopRe.exec(rest) : null;
    return s ? rest.slice(0, s.index) : rest;
  }
  var AP_START = /^[ \t]*(?:#+\s*)?(?:assessment\s*(?:(?:and|&|\/)\s*plan)?|a\s*[&\/]\s*p|impression(?:\s*(?:and|&)\s*plan)?|problem list|plan)\s*[:\-]?[ \t]*$|^[ \t]*(?:#+\s*)?(?:assessment\s*(?:(?:and|&|\/)\s*plan)?|a\s*[&\/]\s*p|impression)\s*[:\-]/im;
  var HPI_START = /(?:^|\n)[ \t]*(?:#+\s*)?(?:HPI|history of (?:the )?present illness|chief complaint|CC|presenting complaint|reason for admission)\s*[:\-]?/i;
  var HPI_STOP = /\n[ \t]*(?:#+\s*)?(?:PMHx?|PMH|past medical|medications|home meds|allerg|social|family history|FHx|ROS|review of systems|exam|physical|assessment|impression|investigations|labs)\b/i;
  function apText(text) { var m = AP_START.exec(text); return m ? text.slice(m.index) : ''; }
  function count(re, s) { var m = String(s).match(re); return m ? m.length : 0; }
  function missingJoin(a) { return a.length === 1 ? a[0] : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }

  var NEPHRO = /\bNSAIDs?\b|ibuprofen|naproxen|ketorolac|celecoxib|\bACE-?I\b|\bARBs?\b|ramipril|lisinopril|perindopril|enalapril|losartan|candesartan|valsartan|irbesartan|sacubitril|spironolactone|eplerenone|furosemide|\bdiuretics?\b|hydrochlorothiazide|\bHCTZ\b|chlorthalidone|metformin|\bSGLT2\w*|empagliflozin|dapagliflozin|canagliflozin|amlodipine|nifedipine|diltiazem|metoprolol|bisoprolol|carvedilol|atenolol|doxazosin|hydralazine|antihypertensives?|vancomycin|gentamicin|tobramycin|contrast|lithium/i;
  var HOLD = /\bhold(?:ing)?\b|\bheld\b|\bwithhold\w*|\bstop(?:ped|ping)?\b|\bdiscontinu\w*|\bd\/c(?:'?d)?\b|\bavoid\w*|\bsuspend\w*|\bon hold\b|\bdo not (?:give|resume)\b|\bnot resum\w*|\bresume (?:when|once|after)\b/i;

  function aki(text, ctx) {
    var why = [];
    if (/\bAKI\b|acute kidney injury|acute renal failure|creatinine (?:up|rise|rising|elevated|increased)|worsening (?:renal|kidney)/i.test(text)) why.push('AKI');
    (ctx.labs || []).forEach(function (l) { if ((l.key === 'cr' || l.key === 'egfr') && l.flag) why.push('abnormal ' + l.label); });
    if (/hypotens\w*|\bSBP\s*[<≤]\s*(?:9\d|[1-8]\d)\b|low BP|\bshock\b/i.test(text)) why.push('hypotension');
    var sbp = num(ctx.vitals && ctx.vitals.sbp); if (sbp != null && sbp < 100) why.push('SBP ' + sbp);
    return why.filter(function (v, i, a) { return a.indexOf(v) === i; });
  }

  function evalAdmission(text, ctx) {
    var S = [], C = [], t = String(text || ''), n = 0;
    function s(role, x) { S.push({ id: 's' + (n++), role: role, kind: 'strength', text: x }); }
    function c(role, x, safety) { C.push({ id: 'c' + (n++), role: role, kind: 'coach', text: x, safety: !!safety }); }

    // 1 CC / HPI timeline
    var hpi = section(t, HPI_START, HPI_STOP) || '';
    var hasCC = /chief complaint|\bC\/?C\s*:|presenting complaint|reason for (?:admission|presentation)|presents? with|presented with|\bHPI\b|history of (?:the )?present illness/i.test(t);
    var tm = count(/\b\d+\s*(?:hours?|hrs?|days?|weeks?|wks?|months?)\b|\b\d+\s*[dhw]\b(?=[\s,.;])|\bsince\b|\bonset\b|\bbegan\b|\bstarted\b|\byesterday\b|\bthis (?:morning|week)\b|\blast night\b|\bprogressive(?:ly)?\b|\bworsen\w*|\bsubsequently\b|\bon arrival\b|\bin (?:the )?(?:ED|emergency)\b|\bago\b/gi, hpi || t);
    if (hasCC && tm >= 3) s('Communicator', 'Chief complaint / HPI gives a clear timeline (onset, progression, ED course), so the next reader can follow the story.');
    else if (hasCC) c('Communicator', 'HPI is present but the timeline is thin: add onset, tempo (hours/days), what changed, treatments tried and what happened in the ED.');
    else c('Communicator', 'No identifiable Chief Complaint / HPI: lead with a one-line reason for admission, then a dated timeline.');

    // 2 PMHx
    if (/\bPMHx?\b|\bPMH\b|past medical history|medical history|comorbidit/i.test(t)) s('FM Expert', 'Past medical history is documented, which frames baseline risk for this admission.');
    else c('FM Expert', 'Add a PMHx section (including relevant surgeries) so the comorbidities that shape risk and drug choices are visible.');

    // 3 home meds / allergies
    var meds = /home med|pre-?admission med|outpatient med|\bBPMH\b|best possible medication|\bmedications?\s*:|\bmeds?\s*:/i.test(t), alg = /allerg|\bNKDA\b|\bNKA\b|no known (?:drug )?(?:allergies|reactions)/i.test(t);
    if (meds && alg) s('FM Expert', 'Home medications and allergies are both documented, which is the base for safe prescribing and reconciliation.');
    else { var m = []; if (!meds) m.push('home medications (with doses)'); if (!alg) m.push('allergies / intolerances (or NKDA)'); c('FM Expert', 'Document ' + missingJoin(m) + ' before writing orders; this is the main medication-safety step on admission.', true); }

    // 4 social / functional baseline
    var mob = /\bmobility\b|\bwalker\b|\bcane\b|\bwheelchair\b|\bindependent(?:ly)?\b|\bambulat\w*|\btransfers?\b|\bgait\b|\b[12]\s*PA\b|\bADLs?\b|\bIADLs?\b|\bbaseline function|\bfunctional (?:status|baseline)/i.test(t),
      liv = /\blives? (?:alone|with|in)\b|\bliving (?:situation|arrangement|alone)\b|\bapartment\b|\bhouse\b|\bassisted living\b|\b(?:LTC|long[- ]term care|nursing home|retirement (?:home|residence))\b|\bstairs?\b|\bhome (?:setup|situation)\b/i.test(t),
      sup = /\b(?:daughter|son|spouse|wife|husband|partner|sister|brother|neighbou?r|friend)\b|\bhome ?care\b|\bcaregivers?\b|\bsupports?\b|\bNOK\b|\bSDM\b|\bmeals on wheels\b|\bcommunity (?:nurse|services)/i.test(t);
    if (mob && liv && sup) s('Health Advocate', 'Social / functional baseline covers mobility, living arrangement and supports, which drives discharge planning from day 1.');
    else { var m2 = []; if (!mob) m2.push('mobility / ADL baseline (aids, transfers)'); if (!liv) m2.push('living arrangement (alone / with whom, stairs)'); if (!sup) m2.push('supports (family, home care, SDM)'); c('Health Advocate', 'Social / functional baseline is incomplete. Add ' + missingJoin(m2) + '; it sets the realistic discharge destination.'); }

    // 5 code status / GOC
    if (/code status|full code|\bDNR\b|no CPR|\bMOST\b|\bR[123]\b|goals? of care|\bGOC\b|resuscitation|\bCPR\b/i.test(t)) s('Communicator', 'Code status / goals of care are documented. Patients and families benefit when this is addressed early.');
    else c('Communicator', 'No code status / MOST level or goals-of-care discussion is documented. Record the level, who you discussed it with (patient or SDM) and the date.', true);

    // 6 A&P structure and reasoning
    var ap = apText(t);
    if (!ap) c('FM Expert', 'No identifiable Assessment & Plan heading. Add one, organised by problem (numbered or "# Problem"), each with its own plan.');
    else {
      var plines = ap.split(/\n/).filter(function (l) { return /^\s*(?:#\s*\S|\d{1,2}[.)]\s+\S|problem\s*#?\d*\s*[:\-])/i.test(l); }).length;
      if (plines >= 2) s('Leader/Manager', 'Assessment & Plan is problem-based (' + plines + ' problems), which makes the plan easy to action and hand over.');
      else c('Leader/Manager', 'Plan reads as one block. Split it into numbered problems, each with an assessment line and its own actions.');
      var assess = ap.split(/\n[ \t]*(?:#+\s*)?plan\s*[:\-]/i)[0], aw = words(assess).length;
      var markers = count(/\blikely\b|\bprobably\b|\bsuspect\w*|\bconsistent with\b|\bdifferential\b|\bddx\b|\brule out\b|\br\/o\b|\bsecondary to\b|\bdue to\b|\bin the setting of\b|\bfavou?r\w*\b|\bless likely\b|\bcannot (?:be )?exclude\w*\b|\bconcern(?:ed)? for\b|\bvs\.?\b|\bversus\b|\bexplained by\b|\bprecipitat\w+/gi, assess);
      var ov = hpi && aw >= 12 ? overlap(assess, hpi, 4) : 0;
      if (markers >= 2 && ov < 0.5) s('FM Expert', 'Assessment synthesises the story (working diagnosis plus reasoning or alternatives) instead of restating the HPI.');
      else if (ov >= 0.5) c('FM Expert', 'The Assessment largely repeats the HPI wording (' + Math.round(ov * 100) + '% overlap). Replace it with synthesis: one-line summary, leading diagnosis, 1–2 alternatives and why.');
      else c('FM Expert', 'Assessment has little visible reasoning. For each problem state the leading diagnosis, what else it could be (a differential) and what finding would change your mind.');
    }

    // 7 inpatient safety items
    var vte = /\bVTE\b|\bDVT\b|thromboprophyl\w*|prophylaxis|heparin|enoxaparin|dalteparin|tinzaparin|\bLovenox\b|\bFragmin\b|\bSCDs?\b|compression (?:stockings|device)|apixaban|rivaroxaban|dabigatran|warfarin|therapeutic (?:anti)?coag\w*/i.test(t),
      bow = /\bbowel\b|\bsenna\b|lactulose|\bPEG\b|polyethylene|docusate|laxative|\bBMs?\b|constipat\w*|\bLBM\b/i.test(t),
      diet = /\bdiet\b|\bNPO\b|\bnil per os\b|regular diet|\bfluids?\b|\bIVF\b|\bsaline\b|maintenance|\btexture\b|\bthickened\b|\bhydrat\w*|\bnutrition\b|\bNS at\b|\bRL at\b/i.test(t);
    var have = [], miss = [];
    (vte ? have : miss).push('VTE prophylaxis'); (bow ? have : miss).push('bowel routine'); (diet ? have : miss).push('diet / fluids');
    if (have.length === 3) s('Leader/Manager', 'Inpatient safety basics are all addressed: VTE prophylaxis, bowel routine and diet / fluids.');
    else {
      if (have.length) s('Leader/Manager', 'Addressed: ' + missingJoin(have) + '.');
      if (!vte) c('Leader/Manager', 'VTE prophylaxis is not mentioned. State the agent and dose, or the reason it is withheld (bleeding, already anticoagulated).', true);
      if (!bow) c('Leader/Manager', 'No bowel routine documented. Add one (e.g. senna / PEG) if the patient is on opioids or has limited mobility.', true);
      if (!diet) c('Leader/Manager', 'Diet and fluids are not stated. Specify the diet or NPO status, and whether IV fluids are running or being held.', true);
    }
    var why = aki(t, ctx);
    if (why.length) {
      var nephro = NEPHRO.test(t), held = false;
      if (nephro) t.split(/\n|;/).forEach(function (l) { if (NEPHRO.test(l) && HOLD.test(l)) held = true; });
      if (held) s('Leader/Manager', 'With ' + missingJoin(why) + ' in play, you documented holding the at-risk drugs (nephrotoxins / antihypertensives).');
      else c('Leader/Manager', 'Note shows ' + missingJoin(why) + ' but does not say which nephrotoxins or antihypertensives (NSAIDs, ACEi / ARB, diuretics, metformin, SGLT2i) are held. Add an explicit hold / resume plan.', true);
    }
    return { strengths: S, coaching: C, notes: [], stats: { words: words(t).length, apFound: !!ap } };
  }

  function evalDaily(text, ctx) {
    var S = [], C = [], N = [], t = String(text || ''), n = 0;
    function s(role, x) { S.push({ id: 's' + (n++), role: role, kind: 'strength', text: x }); }
    function c(role, x, safety) { C.push({ id: 'c' + (n++), role: role, kind: 'coach', text: x, safety: !!safety }); }

    // B.V.S.H.B. structure
    var hit = BVSHB.map(function (r) { return r.re.test(t); }), got = hit.filter(Boolean).length, miss = [];
    BVSHB.forEach(function (r, i) { if (!hit[i]) miss.push(r.L + ' = ' + r.name); });
    if (got === BVSHB.length) s('Communicator', 'Note follows the B.V.S.H.B. structure: all ' + BVSHB.length + ' components are present.');
    else if (got >= BVSHB.length - 1) { s('Communicator', 'Note follows most of the B.V.S.H.B. structure (' + got + ' of ' + BVSHB.length + ').'); c('Communicator', 'B.V.S.H.B. is missing: ' + miss.join('; ') + '.'); }
    else c('Communicator', 'Only ' + got + ' of ' + BVSHB.length + ' B.V.S.H.B. components found. Missing: ' + miss.join('; ') + '.');

    // copy-forward
    var dup = null;
    if (ctx.prior && words(t).length >= 25) {
      dup = overlap(t, ctx.prior, 5);
      var nums = function (x) { var o = {}; (String(x).match(/\d+(?:\.\d+)?/g) || []).forEach(function (v) { o[v] = 1; }); return o; }, a = nums(t), b = nums(ctx.prior), fresh = 0;
      Object.keys(a).forEach(function (k) { if (!b[k]) fresh++; });
      if (dup > 0.65) c('Professional', 'About ' + Math.round(dup * 100) + '% of this note is copied from the previous note' + (fresh < 3 ? ' with almost no new values' : ' (only ' + fresh + ' new numbers)') + '. Replace the carried-forward text with today\'s subjective, vitals, exam, results and a plan that has changed.', true);
      else if (dup <= 0.4) s('Professional', 'Note is mostly fresh text (about ' + Math.round(dup * 100) + '% carried forward), so it reflects today\'s patient.');
      else N.push('Copy-forward check: about ' + Math.round(dup * 100) + '% overlaps with the previous note, which is under the 65% flag level.');
    } else N.push('Copy-forward check skipped: no earlier daily note to compare with.');

    // abnormal labs / vitals cross-reference against A&P
    var ap = apText(t), basis = ap || t, whole = !ap;
    var seen = [], missed = [];
    (ctx.labs || []).forEach(function (l) {
      var re = l.say, said = re.test(basis);
      var desc = l.label + ' ' + l.value + (l.unit ? ' ' + l.unit : '') + (l.flag ? ' (' + l.flag + ')' : '') + (l.drop ? ' (falling from ' + l.prev + ')' : '');
      (said ? seen : missed).push(desc);
    });
    if (seen.length) s('FM Expert', 'Abnormal results are acknowledged in the ' + (whole ? 'note' : 'Assessment / Plan') + ': ' + missingJoin(seen) + '.');
    if (missed.length) c('Leader/Manager', 'Abnormal result' + (missed.length > 1 ? 's' : '') + ' not addressed in the ' + (whole ? 'note (no Assessment / Plan heading found)' : 'Assessment / Plan') + ': ' + missingJoin(missed) + '. Say whether each is expected, its trend, the cause and the plan (repeat, treat or observe).', true);
    if (!(ctx.labs || []).length) N.push('No abnormal labs were available from the chart state, so the lab cross-check was not run.');
    var v = ctx.vitals || {}, vm = [], vs = [];
    function vit(ok, say, d) { if (ok) (say.test(basis) ? vs : vm).push(d); }
    var tmax = num(v.tmax), sbp = num(v.sbp), hr = num(v.hr), rr = num(v.rr), sp = num(v.spo2);
    vit(tmax != null && tmax >= 38, /fever|febrile|\bTmax\b|\bT\s*3[89]|infect\w*|sepsis|antibiotic/i, 'Tmax ' + tmax);
    vit(sbp != null && sbp < 100, /hypotens\w*|\bSBP\b|\bBP\b|low BP|fluid|hold(?:ing)? (?:antihyp|BP)/i, 'SBP ' + sbp);
    vit(hr != null && (hr > 110 || hr < 50), /tachy\w*|brady\w*|\bHR\b|rate|rhythm|\bAF\b|telemetry/i, 'HR ' + hr);
    vit(rr != null && rr > 24, /tachypn\w*|\bRR\b|resp\w*|work of breathing|dyspn\w*/i, 'RR ' + rr);
    vit(sp != null && sp < 92, /hypox\w*|\bSpO2\b|\bsats?\b|\bO2\b|oxygen|nasal prongs|\bNP\b/i, 'SpO2 ' + sp);
    if (vm.length) c('FM Expert', 'Abnormal vital sign' + (vm.length > 1 ? 's' : '') + ' (' + vm.join(', ') + ') not addressed in the plan. Comment on the cause and what you will do.', true);
    else if (vs.length) s('FM Expert', 'Abnormal vitals (' + vs.join(', ') + ') are acknowledged in the note.');

    // discharge readiness / barriers
    if (/\bEDD\b|expected (?:date of )?discharge|discharge (?:plan|ready|date|criteria|home|to)\b|\bdispo\w*|\bbarriers?\b|\bALC\b|awaiting|placement|ready for discharge|medically (?:stable|ready)|going home/i.test(t))
      s('Leader/Manager', 'Discharge readiness or barriers are addressed, so the team can plan beds and supports ahead.');
    else c('Leader/Manager', 'No discharge readiness statement. Add the expected discharge date or destination and what still has to happen (barriers, pending tests, supports, PT/OT).');

    // family communication
    if (/\b(?:family|daughter|son|wife|husband|spouse|partner|sister|brother|SDM|NOK|next of kin|substitute decision)\b[^\n]{0,80}\b(?:updated|spoke|discussed|called|informed|met|meeting|meet|aware|present|agree\w*|contact\w*)\b|\b(?:updated|spoke with|discussed with|called|informed|met with|meeting with)\b[^\n]{0,40}\b(?:family|daughter|son|wife|husband|spouse|partner|SDM|NOK)\b/i.test(t))
      s('Communicator', 'Family / SDM communication is documented in the note.');
    else c('Communicator', 'No family or SDM update documented. Record who was updated (or why not), what was discussed and any questions or decisions.');
    return { strengths: S, coaching: C, notes: N, stats: { words: words(t).length, dupPct: dup == null ? null : Math.round(dup * 100), bvshb: hit, apFound: !!ap } };
  }

  function evaluate(type, text, ctx) {
    ctx = ctx || {}; ctx.labs = ctx.labs || []; ctx.vitals = ctx.vitals || {};
    if (!String(text || '').trim()) return { error: 'Paste or pull a note first.', strengths: [], coaching: [], notes: [], stats: {} };
    var r = type === 'daily' ? evalDaily(text, ctx) : evalAdmission(text, ctx); r.type = type === 'daily' ? 'daily' : 'admission'; return r;
  }

  /* feedback -> field-note entries (the caller adds id / ts). One Strength entry and one Next Step entry per CanMEDS-FM role. */
  function toEntries(result, o) {
    o = o || {}; var picked = {}; (o.coachIds || []).forEach(function (i) { picked[i] = 1; });
    var types = o.types || ['Strength / Keep Doing', 'Next Step / Coaching'], by = {}, out = [];
    (result.strengths || []).forEach(function (x) { (by[x.role] = by[x.role] || { s: [], c: [] }).s.push(x.text); });
    (result.coaching || []).forEach(function (x) { if (picked[x.id]) (by[x.role] = by[x.role] || { s: [], c: [] }).c.push(x.text); });
    var label = (result.type === 'daily' ? 'Daily progress note review' : 'Admission note review') + (o.ctx ? ' — ' + o.ctx : '');
    Object.keys(by).forEach(function (r) {
      if (by[r].s.length) out.push({ learner: o.learner, stage: o.stage, roles: [r], type: types[0], text: by[r].s.join(' '), ctx: label });
      if (by[r].c.length) out.push({ learner: o.learner, stage: o.stage, roles: [r], type: types[1], text: by[r].c.join(' '), ctx: label });
    });
    return out;
  }

  /* ---------- Mode B: de-identification + prompt ---------- */
  var MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  var MON_RE = '(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
  function escRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function utcDay(y, m, d) { return Math.round(Date.UTC(y, m, d) / 864e5); }
  function dayLabel(n, anchor) { var k = n - anchor + 1; return 'Day ' + k; }
  // find the first date in a text (for an anchor when the admit date is unknown)
  function firstDate(text, yearHint) {
    var best = null, m, re = /\b(\d{4})-(\d{2})-(\d{2})\b/g;
    while ((m = re.exec(text))) { var d = utcDay(+m[1], +m[2] - 1, +m[3]); if (best == null || d < best) best = d; }
    re = new RegExp('\\b' + MON_RE + '\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s*(\\d{4}))?\\b', 'gi');
    while ((m = re.exec(text))) { var yr = m[3] ? +m[3] : yearHint; if (yr) { var d2 = utcDay(yr, MON[m[1].slice(0, 3).toLowerCase()], +m[2]); if (best == null || d2 < best) best = d2; } }
    return best;
  }
  // identifiers: [{name,mrn,phn,dob,room,phone,cell,address,email}]. opts: {anchor:'YYYY-MM-DD' admit date (Day 1), today}
  function deidentify(text, ids, opts) {
    opts = opts || {}; var s = String(text == null ? '' : text), log = { names: 0, ids: 0, dates: 0, rooms: 0, contacts: 0 };
    function sub(re, rep, key) { s = s.replace(re, function () { log[key]++; return typeof rep === 'function' ? rep.apply(null, arguments) : rep; }); }
    var toks = [];
    (ids || []).forEach(function (p) {
      ['mrn', 'phn', 'phone', 'cell', 'email'].forEach(function (k) { var v = String(p[k] || '').trim(); if (v.length >= 3) sub(new RegExp('(^|[^A-Za-z0-9])' + escRe(v) + '(?![A-Za-z0-9])', 'gi'), '$1[ID removed]', 'ids'); });
      var dob = String(p.dob || '').trim(); if (dob.length >= 6) sub(new RegExp(escRe(dob), 'gi'), '[DOB removed]', 'ids');
      var rm = String(p.room || '').trim(); if (rm.length >= 2) sub(new RegExp('(^|[^A-Za-z0-9])' + escRe(rm) + '(?![A-Za-z0-9])', 'gi'), '$1[room/bed removed]', 'rooms');
      var ad = String(p.address || '').trim(); if (ad.length >= 6) sub(new RegExp(escRe(ad), 'gi'), '[address removed]', 'ids');
      String(p.name || '').split(/[\s,()]+/).forEach(function (t) { if (t.length >= 3 && /^[A-Za-z'’-]+$/.test(t) && !/^(test|demo|made|the|and|mr|mrs|mrs|ms|miss|dr)$/i.test(t)) toks.push(t); });
    });
    toks.sort(function (a, b) { return b.length - a.length; }).forEach(function (t) { sub(new RegExp('(^|[^A-Za-z0-9])' + escRe(t) + '(?![A-Za-z0-9])', 'gi'), '$1[patient]', 'names'); });
    sub(/\b(Mr|Mrs|Ms|Mx|Miss)\.?\s+[A-Z][A-Za-z'’-]+(?:\s+[A-Z][A-Za-z'’-]+)?/g, '[patient]', 'names');
    sub(/((?:patient|pt)?\s*name|patient|re)\s*[:\-]\s*[A-Z][A-Za-z'’-]+(?:[ ,]+[A-Z][A-Za-z'’-]+){0,2}/gi, '$1: [patient]', 'names');
    sub(/\b(DOB|D\.O\.B\.?|date of birth|born(?: on)?)\s*[:\-]?\s*[^\n;,]{0,24}/gi, '$1: [DOB removed]', 'ids');
    sub(/\b(?:MRN|PHN|HIN|FIN|MSP|encounter|acct|account)\s*(?:no\.?|number|#)?\s*[:#\-]?\s*[A-Za-z]?\d[\d\s-]{4,}\b/gi, '[ID removed]', 'ids');
    sub(/\b9\d{3}[\s-]?\d{3}[\s-]?\d{3}\b|\b\d{10}\b/g, '[ID removed]', 'ids');
    sub(/\b(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/g, '[phone removed]', 'contacts');
    sub(/\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g, '[email removed]', 'contacts');
    sub(/\b(?:room|rm|bed|bay|unit|ward)\s*[:#]?\s*[A-Za-z]{0,2}\d{1,4}[A-Za-z]?(?:\s*[-\/]\s*\d{1,2}[A-Za-z]?)?\b/gi, '[room/bed removed]', 'rooms');
    sub(/\b\d{1,2}\s?[NSEW]\s*[-–\/]?\s*\d{1,4}[A-Za-z]?\b/g, '[room/bed removed]', 'rooms');
    // dates -> relative days
    var anchor = dnum(opts.anchor), yr = /^\d{4}/.test(opts.anchor || '') ? +String(opts.anchor).slice(0, 4) : (/^\d{4}/.test(opts.today || '') ? +String(opts.today).slice(0, 4) : new Date().getFullYear());
    if (anchor == null) anchor = firstDate(s, yr);
    function rel(d) { return anchor == null ? '[date removed]' : dayLabel(d, anchor); }
    sub(/\b(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})\b/g, function (m, a, b, c) { return rel(utcDay(+a, +b - 1, +c)); }, 'dates');
    sub(new RegExp('\\b' + MON_RE + '\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s*(\\d{4}))?\\b', 'gi'), function (m, mo, d, y) { return rel(utcDay(y ? +y : yr, MON[mo.slice(0, 3).toLowerCase()], +d)); }, 'dates');
    sub(new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+' + MON_RE + '\\.?(?:,?\\s*(\\d{4}))?\\b', 'gi'), function (m, d, mo, y) { return rel(utcDay(y ? +y : yr, MON[mo.slice(0, 3).toLowerCase()], +d)); }, 'dates');
    sub(/\b\d{1,2}[\/.]\d{1,2}[\/.](?:\d{2}|\d{4})\b/g, '[date removed]', 'dates');   // d/m vs m/d is ambiguous: drop it rather than guess a day number
    return { text: s, log: log };
  }
  // text still carrying something identifier-like after scrubbing (for a "check before pasting" warning)
  function residualRisks(text) {
    var w = [], s = String(text || '');
    if (/\b\d{7,}\b/.test(s)) w.push('a long number (possible MRN / PHN / phone)');
    if (/\b\d{1,2}[\/.]\d{1,2}[\/.]\d{2,4}\b|\b\d{4}-\d{2}-\d{2}\b/.test(s)) w.push('a calendar date');
    if (/[\w.+-]+@[\w-]+\.[\w.-]+/.test(s)) w.push('an email address');
    if (/\b(?:Mr|Mrs|Ms|Dr)\.?\s+[A-Z][a-z]+/.test(s)) w.push('a title + surname (e.g. a clinician or family member name)');
    return w;
  }
  // lab / vitals summary using relative days; identifiers never enter
  function labSummary(labs, vitals, anchor) {
    var a = dnum(anchor), lines = [];
    (labs || []).forEach(function (l) {
      var d = dnum(l.date), when = d != null && a != null ? 'Day ' + (d - a + 1) : '';
      lines.push('- ' + (when ? when + ': ' : '') + l.label + ' ' + l.value + (l.unit ? ' ' + l.unit : '') + (l.flag ? ' (' + l.flag + ')' : '') + (l.drop ? ' [falling from ' + l.prev + ']' : ''));
    });
    var v = vitals || {}, vb = [];
    if (num(v.tmax) != null) vb.push('Tmax ' + v.tmax); if (num(v.sbp) != null) vb.push('SBP ' + v.sbp); if (num(v.hr) != null) vb.push('HR ' + v.hr); if (num(v.rr) != null) vb.push('RR ' + v.rr); if (num(v.spo2) != null) vb.push('SpO2 ' + v.spo2);
    if (vb.length) lines.push('- Latest vitals: ' + vb.join(', '));
    return lines.join('\n');
  }
  function buildPrompt(type, scrubbedNote, scrubbedLabs, o) {
    o = o || {}; var daily = type === 'daily';
    return [
      'You are an experienced hospitalist preceptor coaching a family medicine learner using the CanMEDS-FM framework (Medical Expert, Communicator, Collaborator, Leader, Health Advocate, Scholar, Professional).',
      'Review the learner\'s ' + (daily ? 'daily progress note (B.V.S.H.B. structure)' : 'admission note') + ' below.' + (o.stage ? ' Learner stage: ' + o.stage + '.' : ''),
      'All patient identifiers were removed. Dates appear as relative hospital days (Day 1 = admission). Do not try to identify the patient, and do not ask for identifiers.',
      '',
      '=== LEARNER NOTE (de-identified) ===', scrubbedNote.trim(), '=== END NOTE ===',
      '',
      '=== ABNORMAL LABS / VITALS FROM THE CHART (de-identified) ===', (scrubbedLabs || '').trim() || '(none supplied)', '=== END LABS ===',
      '',
      'Please give me:',
      '1. Two to three specific STRENGTHS that validate good clinical reasoning or documentation. Quote the learner\'s own phrasing where useful and name the CanMEDS-FM role each shows.',
      '2. Two concrete IMPROVEMENTS for documentation or patient safety (for example an abnormal result not addressed, copy-forward text, a missing safety item, or an assessment that restates the history). Say what to write instead.',
      '3. A one-minute VERBAL FEEDBACK SCRIPT I can use at the bedside or on rounds: begin with a strength, give one improvement with a concrete example, then ask the learner one reflective question.',
      '',
      'Keep a supportive, specific, non-judgemental tone. Do not invent findings that are not in the note or labs. Flag anything you could not assess.'
    ].join('\n');
  }

  var api = { ROLE_LABEL: ROLE_LABEL, BVSHB: BVSHB, LABS: LABS, collect: collect, abnormalLabs: abnormalLabs, evaluate: evaluate, toEntries: toEntries,
    deidentify: deidentify, residualRisks: residualRisks, labSummary: labSummary, buildPrompt: buildPrompt, overlap: overlap };
  root.NE = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
