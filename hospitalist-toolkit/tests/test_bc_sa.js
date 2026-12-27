// node tests/test_bc_sa.js
const assert = require('assert'), fs = require('fs'), path = require('path');
const SA = require('../js/bc-sa.js');
const data = SA.validate(JSON.parse(fs.readFileSync(path.join(__dirname, '../data/bc_pharmacare_sa.json'), 'utf8')));
SA.load(data, 'test');
const g = (s, r) => { const e = SA.lookupBCSpecialAuthority(s, r); return e && e.generic; };
const flags = (s, r) => (SA.badge(s, r).match(/>(SA Req|SA Auto\*|RDP)( \?)?</g) || []).join('');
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
eq(SA.formFor(SA.lookupBCSpecialAuthority('rabeprazole')).code, 'HLTH 5328');
assert.throws(() => SA.validate({ drugs: [{ generic: 'x', aliases: [], sa_required: true, auto_adjudicate: false, indications: [], form_url: 'https://example.com/x.pdf' }] })); n++;
console.log('bc-sa: ' + n + ' checks passed');
