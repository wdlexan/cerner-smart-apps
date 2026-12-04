// node tests/test_acls_flowsheets.js
const F = require('../tools/acls/flowsheets.js'), a = require('assert');
a.deepStrictEqual(F.SHEETS.map(s => s.id), ['arrest', 'brady', 'tachy', 'post', 'triage']);
const t = id => F.sheetHtml(F.SHEETS.find(s => s.id === id));
a.ok(/Epinephrine 1 mg/.test(t('arrest')) && /Amiodarone 300 mg/.test(t('arrest')) && /Lidocaine/.test(t('arrest')) && /Tension pneumothorax/.test(t('arrest')));
a.ok(/Atropine 1 mg/.test(t('brady')) && /maximum 3 mg/.test(t('brady')) && /Transcutaneous pacing/.test(t('brady')) && /Dopamine/.test(t('brady')));
a.ok(/Adenosine 6 mg/.test(t('tachy')) && /Procainamide/.test(t('tachy')) && /synchronized cardioversion/i.test(t('tachy')));
a.ok(/92–98%/.test(t('post')) && /MAP ≥ 65/.test(t('post')) && /TTM|temperature management/.test(t('post')));
a.ok(/ASA/.test(t('triage')) && /BE-FAST/.test(t('triage')));
console.log('acls flowsheets tests ok');
