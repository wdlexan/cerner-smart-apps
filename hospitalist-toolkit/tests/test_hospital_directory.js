const HD = require('../js/hospital-directory.js');
let f = 0; const ok = (n, c) => { if (!c) { f++; console.log('FAIL', n); } else console.log('ok  ', n); };
const S = {}; ok('first load seeds', HD.ensure(S) && S.hospitalDirectory.length === HD.SEED.length && S.directoryMeta.lastUpdated === '2026-07-23' && S.directoryMeta.autoAttendant === '250-519-5300');
ok('46 seed entries unique ids', HD.SEED.length >= 40 && new Set(HD.SEED.map(e => e.id)).size === HD.SEED.length);
const d = S.hospitalDirectory, m = l => { const e = HD.matchWardDirectoryEntry(l, d); return e && e.id; };
const cases = { '4A-212': 'vgh-4a-south', '4A 212': 'vgh-4a-south', '4A': 'vgh-4a-south', '4AS-12': 'vgh-4a-south', 'VGH 4A 212': 'vgh-4a-south', '4a south 12': 'vgh-4a-south', '4B-3': 'vgh-4b-south',
  '5 North 12': 'vgh-5-north', '5N-4': 'vgh-5-north', '6C 14': 'vgh-6c-north', '7D North': 'vgh-7d-north', 'RCU 3': 'vgh-7d-north', 'ICU 3': 'vgh-icu-adult', 'ICU-3': 'vgh-icu-adult', 'NICU': 'vgh-nicu', 'ED 5': 'vgh-ed', 'ER': 'vgh-ed', 'L&D 2': 'vgh-ld', 'Emergency': 'vgh-ed', '4a212': 'vgh-4a-south', 'ICU bed 3': 'vgh-icu-adult' };
for (const k in cases) ok('match ' + k, m(k) === cases[k]);
ok('no match for HAH16 A', m('HAH16 A') === null); ok('no match blank', m('') === null); ok('no match 9Z-1', m('9Z-1') === null);
ok('only wards matched (lab is not a ward)', m('lab') === null);
// user edits are not overwritten by seed merge
d.find(e => e.id === 'vgh-4a-south').ext = '99999'; d.pop(); const r = HD.mergeSeed(d);
ok('merge re-adds missing, keeps edits', r.added === 1 && d.find(e => e.id === 'vgh-4a-south').ext === '99999');
ok('tel href', HD.telHref(d.find(e => e.id === 'vgh-4a-south')) === 'tel:2505195300,,99999' && HD.telHref(d.find(e => e.id === 'vgh-us-routine')) === 'tel:2505193475');
ok('search ext', HD.filter(d, '14433').length === 1); ok('search alias+cat', HD.filter(d, 'hah', 'consult').length === 1); ok('search notes', HD.filter(d, 'holter').some(e => e.id === 'vgh-eds'));
const b = HD.parseBulk('Test Clinic | consult | 12345 | tc; clinic | note here'); ok('bulk lines', b.length === 1 && b[0].aliases.join() === 'tc,clinic' && b[0].ext === '12345');
const n0 = d.length; HD.importEntries(d, b); HD.importEntries(d, b); ok('bulk import dedupes by name', d.length === n0 + 1);
['S4B-VGH S413 P','S4B-VGH S414 A','S4B-VGH S414 B','S4B-VGH S414 C','S4B-VGH S414 D','S4B-VGH S415 A'].forEach(l => { const e = HD.matchWardDirectoryEntry(l, d); ok('cerner ' + l + ' -> 4B South tel', e && e.id === 'vgh-4b-south' && e.ext === '14433' && /14433$/.test(HD.telHref(e))); });
ok('N4C = 4C North', m('N4C-VGH N401 A') === 'vgh-4c-north'); ok('S4A = 4A South', m('S4A-VGH S411 B') === 'vgh-4a-south');
ok('N4A not in directory: no link', m('N4A-VGH N401 A') === null); ok('alias map', (HD.WARD_CODE_ALIASES.s9z = '4b south', m('S9Z-VGH S1 A') === 'vgh-4b-south')); delete HD.WARD_CODE_ALIASES.s9z;
ok('N527 A -> 5 North ext 14035', (() => { const e = HD.matchWardDirectoryEntry('N527 A', d); return e && e.id === 'vgh-5-north' && e.ext === '14035'; })());
ok('lower-case / spaced N5 27 b', m('n5 27 b') === 'vgh-5-north'); ok('N6C14 A -> 6C North', m('N6C14 A') === 'vgh-6c-north');
ok('bed letter stripped by normLocation', HD.normLocation(' n527  a ') === 'N527');
ok('HAH28 A unmapped (no HAH ward configured): no pill', m('HAH28 A') === null);
const dh = d.concat([{ id: 'w-hah', name: 'HAH Unit', category: 'ward', aliases: ['HAH'], ext: '111', phone: '' }]); ok('HAH* maps when a HAH ward is configured', HD.matchWardDirectoryEntry('HAH28 A', dh).id === 'w-hah');
ok('manual override wins / none suppresses', HD.matchWardDirectoryEntry('N527 A', d, { override: 'vgh-4b-south' }).id === 'vgh-4b-south' && HD.matchWardDirectoryEntry('N527 A', d, { override: 'none' }) === null);
process.exit(f ? 1 : 0);
