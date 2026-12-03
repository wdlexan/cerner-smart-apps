/* Preceptor Field Notes (private). Classic script, no DOM: window.FN + module.exports.
   Stored ONLY in localStorage 'tk_preceptor_field_notes_v1' (never in rounding-notebook-v1, so never in patient records,
   the patient list, handover text or chart-tab sync). Logic here; UI wiring is in tools/round/index.html.
   Prompts / wording are unverified decision support for the preceptor's own use; edit freely. */
(function (root) {
  'use strict';
  var KEY = 'tk_preceptor_field_notes_v1';
  var STAGES = ['Medical Student / Clerk', 'PGY1 (Months 1–6)', 'PGY1 (Months 7–12)', 'PGY2 (Months 13–18)', 'PGY2 (Months 19–24)'];
  var ROLES = ['FM Expert', 'Communicator', 'Collaborator', 'Health Advocate', 'Scholar', 'Leader/Manager', 'Professional'];
  var TYPES = ['Strength / Keep Doing', 'Next Step / Coaching', 'Stage Red Flag Check'];

  // Preset bank per CanMEDS-FM role: obs = clinical observations, next = one "Next step / coaching" prompt. Keys stay the stored role names (so saved notes and the One45 summary are unchanged); label is what the chip shows.
  var BANK = {
    "FM Expert": {
      "label": "Family Medicine Expert",
      "obs": [
        "History is hypothesis-driven: pertinent positives/negatives and a focused exam that fit the working diagnosis",
        "Builds a broad differential and ranks it, naming the can't-miss diagnoses",
        "Diagnostic stewardship: orders tests that change management and can say what each result would change",
        "Evidence-based management: first-line therapy chosen, doses adjusted for renal function and weight, monitoring and stop dates stated",
        "Dynamic reassessment: rechecks the patient, trends vitals/labs and revises the plan when the course differs from expected",
        "Procedures (e.g., paracentesis, thoracentesis, LP, lines): consent, indication, technique and safety checks done well",
        "Deprescribing: reviews the med list for harm/benefit and stops or tapers low-value drugs",
        "Handles uncertainty safely: states what would change the plan and the contingency"
      ],
      "next": "Next step: before each test or consult, state the pre-test probability and what result would change management"
    },
    "Communicator": {
      "label": "Communicator",
      "obs": [
        "Builds rapport quickly; open-ended questions, active listening, plain language",
        "Uses teach-back and checks understanding with patient and family",
        "Leads a goals-of-care conversation: explores values, prognosis and code status with empathy",
        "Oral presentation is concise, organized and commits to an assessment and plan",
        "PowerChart notes are clear, timely and problem-based; plan is actionable and not copy-forward",
        "Discharge summary is accurate and readable, with pending results, med changes and follow-up clearly flagged for the family physician",
        "Delivers difficult news or manages conflict calmly and respectfully",
        "Gives families regular updates and documents the conversations"
      ],
      "next": "Next step: open each family meeting with 'what is your understanding?' and close with a teach-back; trim presentations to under 3 minutes"
    },
    "Collaborator": {
      "label": "Collaborator",
      "obs": [
        "Engages nursing, pharmacy, PT/OT, SW and discharge planning early and respectfully",
        "Participates in the allied health huddle with a clear one-line update and a specific ask",
        "Consult questions are specific and urgent/non-urgent is stated; calls the consultant when needed",
        "Closes the loop on consultant recommendations and reconciles conflicting advice",
        "Clear, structured handover with if/then contingencies; receives handover critically",
        "Listens to and acts on nursing concerns about the patient's status",
        "Contributes to team culture: thanks, shares credit, asks for input",
        "Coordinates with community providers (family physician, home care) before discharge"
      ],
      "next": "Next step: bring one specific question to each allied health huddle and document who owns each action"
    },
    "Leader/Manager": {
      "label": "Leader",
      "obs": [
        "Triages the ward list: sees the sickest and the discharges first, and escalates early",
        "Organizes the day with a task list and a time plan; completes tasks reliably",
        "Plans discharge from day 1: anticipates barriers, expected date of discharge and flow",
        "Stewardship of resources: avoids low-value tests, consults and extra bed days",
        "Delegates and supervises clerks or juniors appropriately",
        "Takes ownership of a sign-out to the on-call team, with clear if/then guidance",
        "Manages interruptions and competing priorities without dropping tasks",
        "Contributes to a safer system: reports a near miss or suggests a process fix"
      ],
      "next": "Next step: write the day's priorities (sickest, discharges, pending results) before rounds and review them at midday"
    },
    "Health Advocate": {
      "label": "Health Advocate",
      "obs": [
        "Asks about housing, income, supports and access at admission (SDOH)",
        "Identifies barriers to adherence such as cost, literacy, language, transport and caregiver strain",
        "Navigates PharmaCare / Fair PharmaCare, Special Authority and coverage for discharge meds",
        "Links the discharge plan to community resources (home care, HaH, community pharmacy, PT/OT)",
        "Advocates for the patient with consultants, case managers or social work",
        "Considers equity, including Indigenous cultural safety and interpreter use",
        "Counsels on prevention at the bedside: vaccines, smoking, alcohol, falls, driving",
        "Supports patient autonomy, capacity assessment and substitute decision-maker involvement"
      ],
      "next": "Next step: document one SDOH finding per patient and one concrete action to address it before discharge"
    },
    "Scholar": {
      "label": "Scholar",
      "obs": [
        "Asks a focused clinical question and returns with an answer from a good source",
        "Appraises evidence critically and applies it to this patient, not just recites it",
        "Uses guidelines and point-of-care tools appropriately and knows their limits",
        "Teaches peers or juniors at the bedside or in a short teaching session",
        "Shares a take-home point (EBM) at rounds",
        "Reflects on cases, M&M or errors and identifies a learning goal",
        "Reads around the cases and shows progress on the previous learning plan",
        "Receives teaching well and asks for feedback"
      ],
      "next": "Next step: pick one question from each week's cases, find the best evidence, and present a 2-minute take-home to the team"
    },
    "Professional": {
      "label": "Professional",
      "obs": [
        "Reliable and punctual: on time, prepared and follows through",
        "Honest about limits and asks for help early (help-seeking) before harm occurs",
        "Accepts feedback graciously and acts on it",
        "Owns errors openly, discloses appropriately and helps fix the system issue",
        "Respects patient privacy, dignity and boundaries; accurate documentation",
        "Models respect for all team members regardless of role",
        "Self-aware about wellness, fatigue and workload; seeks support when needed",
        "Maintains professional behaviour under pressure, including with colleagues and families"
      ],
      "next": "Next step: name one thing you are unsure about at each day's start and ask for a check-in on it"
    }
  };
  var ROLE_LABEL = {}; ROLES.forEach(function (r) { ROLE_LABEL[r] = BANK[r].label; });
  // Stage red-flag checks (what to watch for at this stage)
  var RED = [
    ['Cannot give a coherent presentation yet', 'Unsafe or unrecognized abnormal vitals / labs'],
    ['Persistent unsafe dosing or missed renal adjustment', 'Does not escalate when the patient is deteriorating'],
    ['Still cannot prioritize or narrow the differential', 'Discharge planning not started until late'],
    ['Over-reliance on supervisor for routine decisions', 'Avoids goals-of-care conversations'],
    ['Not yet practice-ready: frequent safety catches', 'Poor resource stewardship (tests, consults, LOS)']
  ];

  function blank() { return { v: 1, savedAt: 0, mode: false, deid: true, entries: [] }; }
  function sanitize(o) {
    var d = blank();
    if (o && typeof o === 'object') {
      d.savedAt = +o.savedAt || 0; d.mode = !!o.mode; d.deid = o.deid !== false;
      d.entries = Array.isArray(o.entries) ? o.entries.filter(function (e) { return e && e.id && e.learner; }) : [];
    }
    return d;
  }
  // chipItems(roles, redFlag) -> [{text, role, coach}] for the selected roles (FM Expert when none), one group per role: observations first, then the coaching prompt
  function chipItems(roles, redFlag, stageIdx) {
    if (redFlag) return (RED[stageIdx] || []).map(function (t) { return { text: t, role: '', coach: false }; });
    var out = [];
    (roles && roles.length ? roles : [ROLES[0]]).forEach(function (r) {
      var b = BANK[r]; if (!b) return;
      b.obs.forEach(function (t) { out.push({ text: t, role: r, coach: false }); });
      out.push({ text: b.next, role: r, coach: true });
    });
    return out;
  }
  function chips(stageIdx, roles, redFlag) { return chipItems(roles, redFlag, stageIdx).map(function (c) { return c.text; }); }
  // append a preset to the draft ("; " separated, as before) unless it is already there; returns {text, added}
  function addChip(draft, chip) {
    var d = String(draft || '').trim(), c = String(chip || '').trim();
    if (!c) return { text: d, added: false };
    if (d.toLowerCase().indexOf(c.toLowerCase()) >= 0) return { text: d, added: false };
    return { text: d ? d.replace(/[;\s]+$/, '') + '; ' + c : c, added: true };
  }

  /* ---- de-identification ---- */
  function nameTokens(patients) {
    var out = [];
    (patients || []).forEach(function (p) {
      String(p.name || '').split(/[\s,()]+/).forEach(function (t) {
        if (t.length >= 3 && !/^(test|demo|made|up|the|and)$/i.test(t) && /^[A-Za-z'’-]+$/.test(t)) out.push({ t: t, lab: p.__lab || 'patient' });
      });
    });
    return out.sort(function (a, b) { return b.t.length - a.t.length; });
  }
  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  // patients: [{name,mrn,phn,room,phone,cell,dob,__lab}]; __lab = de-identified context label like "CHF admission"
  function deid(text, patients) {
    var s = String(text == null ? '' : text);
    (patients || []).forEach(function (p) {
      var lab = '[' + (p.__lab || 'patient') + ']';
      ['mrn', 'phn', 'phone', 'cell', 'dob', 'room'].forEach(function (k) {
        var v = String(p[k] || '').trim();
        if (v.length >= 3) s = s.replace(new RegExp('(^|[^A-Za-z0-9])' + esc(v) + '(?![A-Za-z0-9])', 'gi'), '$1' + lab);
      });
    });
    nameTokens(patients).forEach(function (n) { s = s.replace(new RegExp('(^|[^A-Za-z0-9])' + esc(n.t) + '(?![A-Za-z0-9])', 'gi'), '$1[' + n.lab + ']'); });
    s = s.replace(/\b\d{10}\b/g, '[ID removed]').replace(/\b\d{3}[\s.-]\d{3}[\s.-]\d{4}\b/g, '[phone removed]')
      .replace(/\b\d{4}[\s-]\d{3}[\s-]\d{3}\b/g, '[ID removed]').replace(/\b(?:MRN|PHN|HIN)[:#\s]*\d{5,}\b/gi, '[ID removed]')
      .replace(/\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g, '[email removed]');
    return s;
  }
  // Case context: primary diagnosis + complexity, never name / PHN / MRN / age-sex.
  function caseContext(p, patients) {
    if (!p) return '';
    var probs = ((p.admission && p.admission.problems) || []).filter(function (x) { return x && x.text && !/resolv/i.test(x.status || ''); });
    var dx = (probs[0] && probs[0].text) || p.reason || (p.admission && p.admission.oneLiner) || '';
    dx = String(dx).split(/\n|;/)[0].replace(/^\s*(\d+\s*(yo|y\/o|yr|year)[- ]?(old)?\s*)?(male|female|man|woman|[MF])\b[,\s-]*/i, '').replace(/^\s*(\d+\s*(yo|y\/o|yr|year)[- ]?(old)?)\s*/i, '').trim();
    dx = dx.replace(/^#?\s*\d*[.)]?\s*/, '').slice(0, 90);
    if (!dx) return '';
    var bits = [];
    if (probs.length > 2) bits.push(probs.length + ' active problems');
    var bar = ((p.discharge && p.discharge.barriers) || '').toString();
    if (/\bALC\b|alternate level/i.test(bar + ' ' + (p.reason || ''))) bits.push('ALC barriers');
    else if (bar.trim()) bits.push('SDOH/discharge barriers');
    return deid(dx, patients) + (bits.length ? ' — ' + bits.join(', ') : '');
  }
  // short label for replacing a patient's name, e.g. "CHF admission"
  function ctxLabel(p) {
    var dx = (caseContext(p, []) || '').split(' — ')[0];
    dx = dx.replace(/^(acute|chronic|new|known)\s+/i, '').split(/[,(]/)[0].trim();
    return dx ? (dx.length > 28 ? dx.slice(0, 28).trim() : dx) + ' admission' : 'patient';
  }

  /* ---- grouping & One45 summary ---- */
  function learners(d) { var m = {}; d.entries.forEach(function (e) { (m[e.learner] = m[e.learner] || []).push(e); }); return m; }
  function fmtDate(ts) { var x = new Date(ts); return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][x.getMonth()] + ' ' + x.getDate() + (x.getFullYear() !== new Date().getFullYear() ? ', ' + x.getFullYear() : ''); }
  function line(e, scrub) { var t = scrub(e.text); var tags = (e.roles || []).slice(1); return '- ' + fmtDate(e.ts) + ': ' + t + (e.ctx ? ' [' + scrub(e.ctx) + ']' : '') + (tags.length ? ' (also ' + tags.join(', ') + ')' : ''); }
  function groupByRole(arr, scrub) {
    var g = {}; arr.forEach(function (e) { var r = (e.roles && e.roles[0]) || 'Unassigned role'; (g[r] = g[r] || []).push(e); });
    var order = ROLES.concat(['Unassigned role']), out = [];
    order.forEach(function (r) { if (g[r]) { out.push(r); g[r].forEach(function (e) { out.push(line(e, scrub)); }); } });
    return out;
  }
  function summary(d, learner, patients) {
    var arr = (learners(d)[learner] || []).slice().sort(function (a, b) { return a.ts - b.ts; });
    if (!arr.length) return '';
    var scrub = d.deid ? function (t) { return deid(t, patients); } : function (t) { return t; };
    var str = arr.filter(function (e) { return e.type === TYPES[0]; });
    var nxt = arr.filter(function (e) { return e.type !== TYPES[0]; });
    var o = ['ONE45 EVALUATION SUMMARY — ' + learner, 'Latest stage: ' + arr[arr.length - 1].stage + ' | ' + arr.length + ' observation' + (arr.length > 1 ? 's' : '') + ' (' + fmtDate(arr[0].ts) + (arr.length > 1 ? ' – ' + fmtDate(arr[arr.length - 1].ts) : '') + ')', ''];
    o.push('STRENGTHS'); o = o.concat(str.length ? groupByRole(str, scrub) : ['- none logged']); o.push('');
    o.push('AREAS FOR GROWTH / NEXT STEPS'); o = o.concat(nxt.length ? groupByRole(nxt, scrub) : ['- none logged']); o.push('');
    o.push('STAGE BENCHMARK TRAJECTORY');
    STAGES.forEach(function (st) {
      var s = arr.filter(function (e) { return e.stage === st; }); if (!s.length) return;
      var c = function (t) { return s.filter(function (e) { return e.type === t; }).length; };
      o.push('- ' + st + ': ' + s.length + ' obs (' + fmtDate(s[0].ts) + (s.length > 1 ? ' – ' + fmtDate(s[s.length - 1].ts) : '') + '); ' + c(TYPES[0]) + ' strengths, ' + c(TYPES[1]) + ' next steps, ' + c(TYPES[2]) + ' red-flag checks');
      s.filter(function (e) { return e.type === TYPES[2]; }).forEach(function (e) { o.push('    Red flag (' + fmtDate(e.ts) + '): ' + scrub(e.text)); });
    });
    return o.join('\n');
  }

  var api = { KEY: KEY, STAGES: STAGES, ROLES: ROLES, TYPES: TYPES, blank: blank, sanitize: sanitize, chips: chips, chipItems: chipItems, addChip: addChip, BANK: BANK, ROLE_LABEL: ROLE_LABEL, deid: deid, caseContext: caseContext, ctxLabel: ctxLabel, learners: learners, summary: summary };
  root.FN = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
