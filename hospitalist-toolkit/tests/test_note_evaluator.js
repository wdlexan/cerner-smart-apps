// node tests/test_note_evaluator.js  (run from hospitalist-toolkit/)
const NE = require('../js/note-evaluator.js');
let pass = 0, fail = 0;
const ok = (n, c) => { if (c) pass++; else { fail++; console.log('FAIL: ' + n); } };
const has = (arr, re) => arr.some(x => re.test(x.text));

/* ---- Admission: good note ---- */
const good = `Chief complaint: shortness of breath x 3 days
HPI: 82F presented with 3 days of progressive dyspnea and orthopnea, started after missing furosemide for 2 days. Worsened yesterday, then on arrival to ED SpO2 86% RA. Improved with IV furosemide in the ED.
PMHx: CHF (EF 35%), HTN, CKD3, T2DM
Home meds: furosemide 40 mg daily, ramipril 5 mg daily, metformin 500 mg BID
Allergies: NKDA
Social: lives alone in an apartment with 2 stairs, daughter visits daily, independent with walker, home care twice a week.
Code status: MOST R2, discussed with patient.
Assessment: Likely acute decompensated HF secondary to missed diuretic in the setting of CKD; less likely pneumonia (afebrile, clear CXR). AKI possible with creatinine rise.
Plan:
1. ADHF - IV furosemide 40 mg BID, daily weights
2. AKI - hold ramipril and metformin, repeat creatinine in AM
3. T2DM - SSI
VTE prophylaxis: enoxaparin 40 mg daily. Bowel: senna prn. Diet: 2 g sodium, fluid restriction 1.5 L.`;
let r = NE.evaluate('admission', good, { labs: [], vitals: {} });
ok('good: has strengths', r.strengths.length >= 6);
ok('good: no coaching', r.coaching.length === 0);
ok('good: holds nephrotoxins credited', has(r.strengths, /holding the at-risk drugs/));
ok('good: problem-based', has(r.strengths, /problem-based/));
ok('good: roles use FN keys', r.strengths.every(x => Object.keys(NE.ROLE_LABEL).includes(x.role)));

/* ---- Admission: weak note, AKI present, nothing held, assessment repeats HPI ---- */
const weak = `HPI: 82F presented with shortness of breath and leg swelling worse over the past few days and she was seen in the ED.
PMH: CHF
Assessment and plan:
82F presented with shortness of breath and leg swelling worse over the past few days and she was seen in the ED. AKI with creatinine rise. Continue home ramipril and furosemide.`;
r = NE.evaluate('admission', weak, { labs: [{ key: 'cr', flag: 'High', label: 'Creatinine' }], vitals: {} });
ok('weak: flags missing code status', has(r.coaching, /code status/i));
ok('weak: flags missing home meds', has(r.coaching, /home medications/));
ok('weak: flags VTE', has(r.coaching, /VTE prophylaxis is not mentioned/));
ok('weak: flags bowel', has(r.coaching, /bowel routine/));
ok('weak: flags diet', has(r.coaching, /Diet and fluids/));
ok('weak: flags AKI hold', has(r.coaching, /hold \/ resume plan/));
ok('weak: flags social', has(r.coaching, /Social \/ functional baseline is incomplete/));
ok('weak: assessment repeats HPI or lacks reasoning', has(r.coaching, /repeats the HPI|little visible reasoning/));
ok('weak: safety flagged', r.coaching.some(x => x.safety));
ok('empty note errors', !!NE.evaluate('admission', '  ', {}).error);

/* ---- Daily: copy-forward ---- */
const y = `Hospital day 3. 82F with ADHF.
Vitals: T 36.8 BP 118/70 HR 78 SpO2 94% RA
Subjective: feels better overnight, denies chest pain. 
Exam: JVP 3 cm, bibasilar crackles, mild edema.
Labs: Cr 150, Hb 110, K 4.1
Assessment/Plan:
1. ADHF - continue IV furosemide 40 mg BID, daily weights, strict I&O
2. CKD - monitor creatinine
Barriers: awaiting home care assessment, EDD Friday.
Daughter updated by phone.`;
let a = NE.evaluate('daily', y, { prior: y, labs: [], vitals: {} });
ok('copy-forward flagged (identical)', has(a.coaching, /copied from the previous note/));
const fresh = `Hospital day 4. 82F with ADHF, improving.
Vitals: T 36.6 BP 122/74 HR 70 SpO2 95% RA
Subjective: walked to the hall with PT, no orthopnea last night.
Exam: JVP flat, clear chest, trace edema.
Labs: Cr 138 (from 150), K 4.4.
Assessment/Plan:
1. ADHF - improving, transition to PO furosemide 40 mg daily, weight down 2.1 kg
2. CKD - Cr trending down, avoid NSAIDs
Barriers: home care starts Monday, EDD Saturday, family meeting with son today.`;
a = NE.evaluate('daily', fresh, { prior: y, labs: [], vitals: {} });
ok('fresh note not flagged', !has(a.coaching, /copied from the previous note/));
ok('fresh note strength fresh text', has(a.strengths, /mostly fresh text/));
ok('B.V.S.H.B all present', has(a.strengths, /all 5 components/));
ok('family communication credited', has(a.strengths, /Family \/ SDM communication/));
ok('discharge credited', has(a.strengths, /Discharge readiness/));
ok('no prior note -> info note, no crash', NE.evaluate('daily', fresh, { labs: [], vitals: {} }).notes.some(n => /skipped/.test(n)));

/* ---- Daily: abnormal labs cross-reference ---- */
const labs = [
  { name: 'Creatinine', value: '187', unit: 'umol/L', flag: 'High', date: '2026-12-05', time: '06:00' },
  { name: 'Creatinine', value: '120', unit: 'umol/L', flag: 'High', date: '2026-12-04', time: '06:00' },
  { name: 'Hemoglobin', value: '88', unit: 'g/L', flag: 'Low', date: '2026-12-05', time: '06:00' },
  { name: 'Hemoglobin', value: '104', unit: 'g/L', flag: '', date: '2026-12-04', time: '06:00' },
  { name: 'Sodium', value: '139', unit: 'mmol/L', flag: '', date: '2026-12-05', time: '06:00' },
  { name: 'Lactate', value: '3.1', unit: 'mmol/L', flag: 'High', date: '2026-12-05', time: '06:00' },
  { name: 'Potassium', value: '6.0', unit: 'mmol/L', flag: 'High', date: '2026-11-20', time: '06:00' }
];
const ab = NE.abnormalLabs(labs);
ok('abnormal: Cr, Hb, lactate found', ['cr', 'hb', 'lact'].every(k => ab.some(l => l.key === k)));
ok('abnormal: normal Na excluded', !ab.some(l => l.key === 'na'));
ok('abnormal: stale K excluded', !ab.some(l => l.key === 'k'));
ok('abnormal: Hb drop detected', ab.find(l => l.key === 'hb').drop === true);
const omit = fresh.replace(/Cr[^\n]*/g, 'labs reviewed').replace(/CKD - Cr trending down, avoid NSAIDs/, 'CKD - stable');
a = NE.evaluate('daily', omit, { prior: y, labs: ab, vitals: {} });
ok('omitted Hb flagged as safety', a.coaching.some(x => x.safety && /Hemoglobin 88/.test(x.text)));
ok('omitted lactate flagged', a.coaching.some(x => /Lactate/.test(x.text)));
const mention = fresh + '\nHb dropped to 88, will recheck and type and screen. Creatinine 187 up, AKI - hold ARB. Lactate 3.1, concern for sepsis, fluids.';
a = NE.evaluate('daily', mention, { prior: y, labs: ab, vitals: {} });
ok('mentioned labs credited, none missed', a.strengths.some(x => /Abnormal results are acknowledged/.test(x.text)) && !a.coaching.some(x => /not addressed/.test(x.text)));
a = NE.evaluate('daily', fresh, { prior: y, labs: [], vitals: { sbp: 88, spo2: 89 } });
ok('abnormal vitals unaddressed', a.coaching.some(x => /Abnormal vital sign/.test(x.text)));

/* ---- entries ---- */
r = NE.evaluate('admission', weak, { labs: [], vitals: {} });
const en = NE.toEntries(r, { learner: 'Dr. A', stage: 'PGY1 (Months 1–6)', coachIds: r.coaching.slice(0, 2).map(x => x.id), ctx: 'CHF admission' });
ok('entries: learner + types', en.length > 0 && en.every(e => e.learner === 'Dr. A' && /Strength|Next Step/.test(e.type) && e.roles.length === 1));
ok('entries: only picked coaching', en.filter(e => /Next Step/.test(e.type)).length <= 2);

/* ---- de-identification ---- */
const ids = [{ name: 'SMITH, Margaret Anne', mrn: '7788123', phn: '9876 543 210', dob: '1944-03-02', room: '8N-12', phone: '250-555-0101' }];
const raw = `Patient: Margaret Smith, MRN 7788123, PHN 9876 543 210, DOB 1944-03-02. Bed 8N-12. Admitted 2026-12-01 with CHF.
Seen Dec 3, 2026 by Dr. Lee; daughter called 250-555-0101 (jane@example.com). Cr 187 on 12/04/2026. Follow-up on 5 Dec.`;
const d = NE.deidentify(raw, ids, { anchor: '2026-12-01' });
ok('deid: name gone', !/Smith|Margaret/i.test(d.text));
ok('deid: mrn/phn gone', !/7788123|9876|543 210/.test(d.text));
ok('deid: dob gone', !/1944|03-02/.test(d.text));
ok('deid: room gone', !/8N-12/.test(d.text));
ok('deid: phone/email gone', !/555-0101|example\.com/.test(d.text));
ok('deid: dates -> Day N', /Day 1\b/.test(d.text) && /Day 3\b/.test(d.text) && /Day 5\b/.test(d.text));
ok('deid: ambiguous numeric date dropped', !/12\/04\/2026/.test(d.text) && /\[date removed\]/.test(d.text));
ok('deid: no leftover risks except title', NE.residualRisks(d.text).every(w => /title/.test(w)));
const d2 = NE.deidentify('Seen 2026-12-02 and 2026-12-04.', [], {});
ok('deid: anchor from earliest date when no admit date', /Day 1\b/.test(d2.text) && /Day 3\b/.test(d2.text));
const prompt = NE.buildPrompt('daily', d.text, NE.labSummary(ab, { sbp: 90 }, '2026-12-01'), { stage: 'PGY1' });
ok('prompt: three asks', /STRENGTHS/.test(prompt) && /IMPROVEMENTS/.test(prompt) && /VERBAL FEEDBACK SCRIPT/.test(prompt) && /CanMEDS-FM/.test(prompt));
ok('prompt: lab summary relative days, no raw dates', /Day 5: Creatinine 187/.test(prompt) && !/2026-12/.test(prompt));

/* ---- read-only: collect does not mutate ---- */
const pt = { admitDate: '2026-12-01', admission: { raw: good, problems: [{ text: 'ADHF', status: 'Active' }] }, notes: [{ date: '2026-12-02', text: y }], noteDraft: { date: '2026-12-03', text: fresh }, labs };
const snap = JSON.stringify(pt); const col = NE.collect(pt, { type: 'daily' });
ok('collect: draft + prior', col.text === fresh && col.prior === y && col.source === "Today's draft note");
ok('collect: patient untouched', JSON.stringify(pt) === snap);
ok('collect admission', NE.collect(pt, { type: 'admission' }).text === good);

console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
