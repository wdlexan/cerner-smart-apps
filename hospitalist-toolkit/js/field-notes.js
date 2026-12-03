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

  // One-line starter chips: PROMPTS[stage index][role] -> array
  var P = [
    { 'FM Expert': ['Organized H&P with a reasonable differential; building a problem list', 'Presents concisely and commits to a leading diagnosis', 'Works on linking exam findings to the differential', 'Gets the basics of the plan right; working on doses and monitoring'],
      'Communicator': ['Clear, respectful rapport with patient and family'], 'Collaborator': ['Asks nursing and allied health for input'], 'Health Advocate': ['Notices a social barrier to care'],
      'Scholar': ['Looks up an answer and brings it back to the team'], 'Leader/Manager': ['Reliably completes assigned tasks and follows up'], 'Professional': ['Punctual, prepared, receptive to feedback'] },
    { 'FM Expert': ['Structured H&P and broad differential; working on drug dosing specificity', 'Safe, complete admission orders; needs prompting on renal dose adjustment', 'Prioritizes problems but plan often lacks contingencies', 'Good first-line management of common inpatient problems'],
      'Communicator': ['Gives clear plain-language updates; working on teach-back'], 'Collaborator': ['Early, respectful engagement with nursing and pharmacy'], 'Health Advocate': ['Asks about housing, supports and access at admission'],
      'Scholar': ['Asks focused questions and finds evidence for them'], 'Leader/Manager': ['Manages a 4–6 patient list; needs help triaging'], 'Professional': ['Accepts feedback and acts on it; recognizes own limits'] },
    { 'FM Expert': ['Focused pertinent positives/negatives; incorporated SDOH and early discharge planning', 'Plans include monitoring, contingencies and stop dates', 'Narrowing the differential efficiently; fewer low-yield tests', 'Anticipates common complications for the primary diagnosis'],
      'Communicator': ['Leads a goals-of-care conversation with supervision'], 'Collaborator': ['Runs a concise huddle with nursing and allied health'], 'Health Advocate': ['Links discharge plan to community resources'],
      'Scholar': ['Applies guidelines to the individual patient, not just recites them'], 'Leader/Manager': ['Handles a full list; sign-out is organized and if/then'], 'Professional': ['Owns an error openly and fixes the system issue'] },
    { 'FM Expert': ['Navigated clinical ambiguity independently; clear family goals-of-care communication', 'Safe with uncertainty: states what would change the plan', 'Good judgment on when to investigate vs. watch', 'Selective, high-value consults with a clear question'],
      'Communicator': ['Clear, empathic family meeting; sets expectations realistically'], 'Collaborator': ['Coordinates consultants and community teams; closes the loop'], 'Health Advocate': ['Advocates for equitable access and appropriate discharge supports'],
      'Scholar': ['Teaches juniors at the bedside with evidence'], 'Leader/Manager': ['Prioritizes the day; delegates and supervises clerks well'], 'Professional': ['Reliable, honest about limits, role-models respect'] },
    { 'FM Expert': ['Managed full ward caseload at near-independent level with strong resource stewardship', 'Practice-ready: efficient, safe and appropriately cautious', 'Needs the preceptor only for rare or high-stakes decisions', 'Strong transitions of care to the community'],
      'Communicator': ['Handles conflict and difficult news with skill'], 'Collaborator': ['Leads the interprofessional team effectively'], 'Health Advocate': ['Considers system barriers and leads change for this patient group'],
      'Scholar': ['Critically appraises and adapts practice; teaches the team'], 'Leader/Manager': ['Runs the service day, flow and discharges efficiently'], 'Professional': ['Models practice-ready professionalism and wellness'] }
  ];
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
  function chips(stageIdx, roles, redFlag) {
    if (redFlag) return (RED[stageIdx] || []).slice();
    var st = P[stageIdx] || P[1], out = [];
    (roles && roles.length ? roles : ['FM Expert']).forEach(function (r) { (st[r] || []).forEach(function (c) { if (out.indexOf(c) < 0 && out.length < 6) out.push(c); }); });
    return out;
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

  var api = { KEY: KEY, STAGES: STAGES, ROLES: ROLES, TYPES: TYPES, blank: blank, sanitize: sanitize, chips: chips, deid: deid, caseContext: caseContext, ctxLabel: ctxLabel, learners: learners, summary: summary };
  root.FN = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
