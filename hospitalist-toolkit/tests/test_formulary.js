/* node tests/test_formulary.js - catalog matching with a MADE-UP fixture (statuses are not from the real Cerner catalog) */
const fs = require('fs'), html = fs.readFileSync(__dirname + '/../tools/round/index.html', 'utf8');
const F = require('../js/formulary.js');
const a = html.indexOf('const NOTMED='), b = html.indexOf('function refreshMedCompare');
const C = new Function(html.slice(a, b) + ';return {compareMeds,cmpDose,fbadge,medKeys};')();
let fail = 0; const ok = (n, c, x) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + n + (!c && x !== undefined ? '  ' + JSON.stringify(x) : '')); };
const H = (name, dose, freq, o) => Object.assign({ name, dose, freq, group: 'Home', route: '' }, o);
const I = (name, dose, freq, o) => Object.assign({ name, dose, freq, group: 'Inpatient', route: '' }, o);
ok('no catalog: no badge', C.fbadge(I('Avapro', '150 mg', 'daily')) === '');
const R = (brand, key, status) => ({ label: key, brand, rxDevice1: 'X', status, genericKey: key });
F.load({ rows: [
  R('Atacand', 'candesartan|8 mg|tab|', 'Formulary'), R('Sandoz Candesartan', 'candesartan|16 mg|tab|', 'Formulary'),
  R('Avapro', 'irbesartan|150 mg|tab|', 'Non-Formulary'), R('Eliquis', 'apixaban|5 mg|tab|', 'Formulary'), R('Eliquis', 'apixaban|2.5 mg|tab|', 'Formulary'),
  R('Azactam', 'aztreonam|1 g|vial|', 'SAP'), R('Dilaudid', 'hydromorphone|1 mg|tab|', 'Formulary'), R('', 'metoprolol|25 mg|tab|', 'Formulary'),
] });
const st = (name, mg, route) => F.lookup({ name, mg, route: route || 'PO' });
let r = C.compareMeds([H('candesartan', '4 mg', 'daily'), I('Atacand', '8 mg (0.5 tab)', 'daily')]);
ok('candesartan 4 mg vs Atacand 8 mg (0.5 tab): same drug and dose', r.same.length === 1 && !r.changed.length && !r.held.length && !r.newIn.length, r);
ok('...with a visible confirm-the-split note', r.equiv.length === 1 && r.equiv[0].confirm, r.equiv);
ok('...Formulary', st('Atacand', 4).status === 'Formulary' && /Formulary/.test(C.fbadge(I('Atacand', '8 mg (0.5 tab)', 'daily'))));
ok('"8 mg (0.5 tab)" vs 8 mg is not silently called the same', C.cmpDose(H('candesartan', '8 mg', 'daily'), I('Atacand', '8 mg (0.5 tab)', 'daily')).kind === 'verify');
['irbesartan', 'Avapro'].forEach(n => ok(n + ' 150 mg: Non-Formulary', st(n, 150).status === 'Non-Formulary'));
['apixaban', 'Eliquis'].forEach(n => ok(n + ' 5 mg: Formulary', st(n, 5).status === 'Formulary'));
ok('aztreonam 1 g vial: SAP', st('aztreonam 1 g vial', 1000, 'IV').status === 'SAP');
['HYDROmorphone', 'Dilaudid'].forEach(n => ok(n + ' 1 mg tab: Formulary', st(n, 1).status === 'Formulary'));
ok('Sandoz Candesartan resolves', F.resolve('Sandoz Candesartan') === 'candesartan');
ok('half tab of a stocked strength', st('metoprolol', 12.5).status === 'Formulary');
ok('strength not stocked: NF form', st('apixaban', 10.5).formOnly === true);
ok('unknown drug: nothing', st('zzzdrug', 5) === null);
r = C.compareMeds([H('Eliquis', '5 mg', 'BID'), I('apixaban', '2.5 mg', 'BID')]);
ok('apixaban 5 vs 2.5 mg: dose change, not a new drug', r.changed.length === 1 && r.changed[0].kind === 'lower' && !r.changed[0].alias && !r.newIn.length, r);
r = C.compareMeds([H('Atacand', '8 mg', 'daily'), I('candesartan', '8 mg', 'daily')]);
ok('brand vs generic at the same dose: not flagged', r.same.length === 1 && !r.changed.length, r);
console.log(fail ? fail + ' FAILED' : 'all passed'); process.exit(fail ? 1 : 0);
