const assert = require('assert');
const HN = require('../js/hah-admit-note.js');
const summary = [
  'Reason for admission: urinary tract infection',
  'HPI: John Smith is a 78 year old male with shortness of breath, vomiting and diarrhea. DOB: 1948-03-02. In the ED his heart rate was 110 and platelets of 110 × 10⁹/L.',
  'PMHx: metastatic prostate cancer; CKD',
  'Medications (2): ramipril, metformin',
  'Allergies: penicillin',
  'Abnormal results: Sodium 128 mmol/L L (Dec 25) (full table on Labs tab)',
  'Code status: Full code',
  'Impression / plan:',
  '- Urinary tract infection — piperacillin-tazobactam 3.375 g IV every 6 hours; follow up urine cultures and blood cultures',
  '- AKI — lactated Ringer\'s 1 L; repeat creatinine 180 umol/L',
  'Imaging:',
  '- CXR (2026-12-22): no consolidation',
].join('\n');
const r = HN.build({
  summary, raw: '', age: '78', sex: 'M', names: ['Smith, John'], dob: '1948-03-02', admitDate: '2026-12-22',
  labs: [{ name: 'Hemoglobin', value: '107', date: '2026-12-25' }, { name: 'Platelets', value: '110', date: '2026-12-22' }, { name: 'Sodium', value: '128', date: '2026-12-25' }],
  abx: [{ drug: 'piperacillin-tazobactam', start: '2026-12-22' }],
});
const t = r.text;
['history of present illness', 'Course in ER', 'Course in hospital', 'Issues/plan:'].forEach(h => { assert(t.split('\n').includes(h), h); assert(r.bold.includes(h), 'bold ' + h); });
['78 YO M', 'SOB, V and D', 'HR was 110', 'plts 110', 'hg 107 (Dec 25)', 'Na 128 (Dec 25)', 'met prostate cancer', 'CXR (Dec 22) showed no consolidation',
  'Pip/Tax 3.375 g IV q6h (Start: Dec 22)', 'F/U UC and BC', 'LR 1 L', 'cr 180.', 'The reason for admission is uti.'].forEach(s => assert(t.includes(s), s + '\n' + t));
[/John|Smith/, /1948|DOB/, /2026/, /mmol\/L|umol\/L|10⁹/].forEach(re => assert(!re.test(t), String(re) + '\n' + t));
assert(r.bold.includes('uti') && r.bold.includes('AKI'), r.bold.join('|'));
assert(t.split('Course in ER')[1].includes('In the ED'), 'ED sentence moves to Course in ER');
assert(!/penicillin \(Start/.test(t));
/* dates and doses */
assert.strictEqual(HN.dates('seen December 3, 2026 and (Dec 4)'), 'seen (Dec 3) and (Dec 4)');
assert.strictEqual(HN.abbreviate('magnesium sulfate 2 g IV'), 'magnesium sulfate 2 g IV');
assert(HN.abbreviate('potassium chloride 40 mmol').includes('potassium chloride 40 mmol'));
/* nothing given: placeholders, no null / undefined; antibiotic without a date */
const e = HN.build({ summary: 'Impression / plan:\n- CAP — ceftriaxone 1 g IV daily' }).text;
assert(e.includes('Ceftriaxone 1 g IV daily (Start: [__])'), e);
assert(e.includes('- [__]') && !/undefined|null|NaN/.test(e), e);
/* course written in the pasted note */
assert(HN.build({ summary: 'HPI: Cough.', raw: 'ED Course:\nGiven fluids.\n\nHospital course: Now afebrile.\nAssessment:\nCAP' }).text.includes('- Now afebrile.'));
/* parser bugs: repeated allergy text, signature lines, PMHx running into labs, doubled quotes, completed antibiotics */
const bug = HN.build({
  summary: ["HPI: Completed a course of cefixime as an outpatient. ''Feeling weak''.", 'PMHx: CAD (coronary artery disease); HTN; WBC 6.1', 'Medications (1): cefixime',
    'Allergies: No Known Allergies No Known Allergies', 'Impression / plan:', '- UTI — ceftriaxone 1 g IV daily; Family Medicine R2; This document is being forwarded to Dr. X'].join('\n'),
  raw: 'Completed a course of cefixime as an outpatient.',
}).text;
assert.strictEqual(bug.match(/No Known Allergies/g).length, 1, bug);
assert(!/forwarded|Family Medicine|''|Dr\. X/.test(bug), bug);
assert(bug.includes('CAD (coronary artery disease); HTN.') && bug.includes('- Laboratory results show WBC 6.1.'), bug);
assert(!/cefixime[^.\n]*\(Start/i.test(bug), bug);
assert(bug.includes('Ceftriaxone 1 g IV daily (Start: [__])'), 'an active antibiotic still gets the placeholder\n' + bug);
/* Gemini prompt: all the rules, then the whole raw note without identifiers */
const long = 'HPI: John Smith, DOB: 1948-03-02, MRN 1234567, PHN 9123 456 789, phone (250) 555-0199, has cough. ' + 'More history. '.repeat(200) + 'LAST LINE';
const g = HN.geminiPrompt({ note: long, summary: 'SHORT SUMMARY', names: ['Smith, John'] });
HN.headings.forEach(h => assert(g.includes('  - ' + h), h));
['Omit the patient', 'omit units', 'Pip/Tax 3.375 g IV q6h (Start: Dec 22)', 'leuks (leukocyte esterase)', 'F/U (follow up)', 'has cough.', 'LAST LINE', 'merge duplicated'].forEach(s => assert(g.includes(s), s));
assert(!/John|Smith|1948|1234567|9123|555-0199|SHORT SUMMARY|…/.test(g), g);
console.log('HaH admission note tests passed');
