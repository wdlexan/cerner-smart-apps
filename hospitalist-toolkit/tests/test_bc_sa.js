// node tests/test_bc_sa.js
const assert = require('assert'), fs = require('fs'), path = require('path');
const SA = require('../js/bc-sa.js');
const data = SA.validate(JSON.parse(fs.readFileSync(path.join(__dirname, '../data/bc_pharmacare_sa.json'), 'utf8')));
SA.load(data, 'test');
const g = (s, r) => { const e = SA.lookupBCSpecialAuthority(s, r); return e && e.generic; };
const flags = (s, r) => (SA.badge(s, r).match(/>(SA Req|SA Auto\*|RDP)( · HLTH [0-9/]+)?( \?)?</g) || []).join('').replace(/ · HLTH [0-9/]+/g, '');
let n = 0; const eq = (a, b, m) => { assert.strictEqual(a, b, m); n++; };
eq(g('apixaban 5 mg PO BID'), 'apixaban'); eq(g('Eliquis (apixaban) 2.5mg bid'), 'apixaban'); eq(flags('apixaban 5 mg'), '', 'regular benefit: no badge');
eq(g('Forxiga 10 mg daily'), 'dapagliflozin'); eq(g('dapagliflozin propanediol 10 mg'), 'dapagliflozin');
eq(g('Symbicort 200 2 puffs inh BID'), 'budesonide-formoterol'); eq(g('budesonide/formoterol'), 'budesonide-formoterol');
eq(g('Breztri Aerosphere'), 'budesonide-glycopyrronium-formoterol'); eq(g('Tudorza Genuair 400 mcg'), 'aclidinium');
eq(g('pantoprazole 40 mg IV daily'), 'pantoprazole'); eq(g('pantoprazole sodium 40mg'), 'pantoprazole'); eq(g('pantoprazole magnesium 40 mg'), 'pantoprazole magnesium');
eq(g('famotidine 20 mg'), 'famotidine'); eq(g('donepezil HCl 5 mg qhs'), 'donepezil'); eq(g('Celebrex 100mg'), 'celecoxib');
eq(g('candesartan cilexetil 8 mg'), 'candesartan'); eq(g('carvedilol 3.125 mg BID'), 'carvedilol'); eq(g('bupropion XL 150 mg'), 'bupropion');
eq(g('aripiprazole 5 mg'), 'aripiprazole'); eq(g('aripiprazole 400 mg IM monthly'), 'aripiprazole injection'); eq(g('Abilify Maintena 300 mg'), 'aripiprazole injection');
eq(g('budesonide 3 mg capsule'), 'budesonide'); eq(g('budesonide 0.5 mg neb BID'), 'budesonide nebules'); eq(g('budesonide 200 mcg inhaled'), null); eq(g('budesonide', 'inhaled'), null); eq(g('budesonide enema'), null);
eq(g('metoprolol 25 mg'), null); eq(g(''), null); eq(g('apixaban-something'), null);
eq(flags('carvedilol'), '>SA Auto*<'); eq(flags('Breztri'), '>SA Req<'); eq(flags('pantoprazole'), '>SA Req<>RDP<'); eq(flags('rabeprazole'), '>SA Auto*<>RDP<');
for (const e of data.drugs) { assert(e.verified && e.indications.length && /^https:\/\/www2?\.gov\.bc\.ca\//.test(e.criteria_url), e.generic); assert(!(e.auto_adjudicate && !e.sa_required), e.generic); n++; }
assert.throws(() => SA.validate({ drugs: [] })); n++;
assert.throws(() => SA.validate({ drugs: [{ generic: 'x', aliases: [], sa_required: true, auto_adjudicate: false, indications: [], criteria_url: 'javascript:alert(1)' }] })); n++;
assert(!/<img/.test(SA.badge('apixaban', '"><img src=x>'))); n++;
for (const s of ['Entresto', 'Entresto™ 24/26 mg tablet', 'ENTRESTO® 97 mg/103 mg po BID', 'sacubitril/valsartan 49 mg/51 mg', 'sacubitril + valsartan', 'Sacubitril-Valsartan tablets',
  'sacubitril 24 mg / valsartan 26 mg', 'valsartan/sacubitril', '24 mg/26 mg sacubitril-valsartan', 'ARNI', '9901-0289', 'continue Entresto for HFrEF']) eq(g(s), 'sacubitril-valsartan', s);
eq(g('valsartan 80 mg'), null); eq(g('metoprolol 25 mg for afib'), null);
eq(flags('apixaban'), ''); assert(/SA Req · HLTH 5484/.test(SA.badge('Entresto'))); n++;
eq(SA.formFor(SA.lookupBCSpecialAuthority('Entresto')).url, 'https://www2.gov.bc.ca/assets/gov/health/forms/5484fil.pdf');
eq(SA.formFor(SA.lookupBCSpecialAuthority('celecoxib')).code, 'HLTH 5328');
assert.throws(() => SA.validate({ drugs: [{ generic: 'x', aliases: [], sa_required: true, auto_adjudicate: false, indications: [], form_url: 'https://example.com/x.pdf' }] })); n++;
for (const [s, gen, code] of [['dabigatran 150 mg BID', 'dabigatran', '5391'], ['Brilinta 90 mg', 'ticagrelor', '5395'], ['pantoprazole 40 mg', 'pantoprazole', '5350'],
  ['enoxaparin 40 mg SC daily', 'enoxaparin', '5338'], ['Fragmin', 'dalteparin', '5338'], ['Breztri', 'budesonide-glycopyrronium-formoterol', '5362'], ['rifaximin 550 mg', 'rifaximin', '5483'],
  ['Venofer', 'iron sucrose', '5818'], ['Monoferric', 'iron isomaltoside', '5818']]) { eq(g(s), gen, s); eq(SA.lookupBCSpecialAuthority(s).form_code, 'HLTH ' + code, s); }
eq(g('ferrous fumarate 300 mg'), null); eq(g('iron 300 mg po'), null);
eq(SA.lookupBCSpecialAuthority('tinzaparin').alt_forms[0].form_code, 'HLTH 5469'); assert(/HLTH 5338\/5469/.test(SA.badge('enoxaparin'))); n++;
const idx = require('../data/bc_sa_forms_index.json').forms;
for (const e of data.drugs) for (const f of [e].concat(e.alt_forms || [])) if (f.form_code) eq(f.form_url, idx[f.form_code].form_url, e.generic);
for (const s of ['Semaglutide', 'Ozempic', 'Ozempic 0.5 mg SC weekly', 'semaglutide 1 mg subcut qweek', 'Ozempic pen', 'semaglutide injection subcutaneous weekly', 'continue Ozempic weekly', '9901-0360', '02471477']) {
  eq(g(s), 'semaglutide', s); assert(/SA Req · HLTH 5826/.test(SA.badge(s)), s); eq(SA.formFor(SA.lookupBCSpecialAuthority(s)).url, 'https://www2.gov.bc.ca/assets/gov/health/forms/5826fil.pdf'); }
for (const s of ['Rybelsus 7 mg', 'semaglutide 7 mg tablet po daily', 'Wegovy 2.4 mg SC weekly', 'Wegovy (semaglutide)']) eq(g(s), null, s);
eq(g('semaglutide', 'PO'), null); eq(g('Ozempic', 'SC'), 'semaglutide');
for (const [s, code] of [['Ivabradine 5 mg PO BID', '5488'], ['Lancora 5 mg', '5488'], ['ivabradine hydrochloride 7.5 mg', '5488'], ['ivabradine HCl', '5488'],
  ['dabigatran', '5391'], ['ticagrelor', '5395'], ['icosapent ethyl 2 g BID', '5825'], ['Vascepa', '5825'], ['candesartan', '5492'], ['Atacand 8 mg', '5492'], ['enoxaparin', '5338'], ['dalteparin', '5338'],
  ['tinzaparin', '5338'], ['rifaximin', '5483'], ['iron sucrose', '5818'], ['iron isomaltoside', '5818'], ['ferric carboxymaltose', '5818']]) {
  const e = SA.lookupBCSpecialAuthority(s); assert(e && e.sa_required, s); eq(SA.formFor(e).url, 'https://www2.gov.bc.ca/assets/gov/health/forms/' + code + 'fil.pdf', s); assert(SA.badge(s).includes('data-bcsa'), s); }
console.log('bc-sa: ' + n + ' checks passed');
