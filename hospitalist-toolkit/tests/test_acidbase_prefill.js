// Acid-Base tab pre-fill (tools/acidbase/app.js): the block that reads ?ph=&pco2=... or localStorage tk_active_acid_base_inputs. Run: node tests/test_acidbase_prefill.js
const fs = require('fs'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(__dirname + '/../tools/acidbase/app.js', 'utf8');
const block = src.slice(src.indexOf('const PREFILL'), src.indexOf('window.addEventListener("storage"'));
assert(block.includes('function applyInputs') && block.includes('function takeStoredInputs'), 'pre-fill block found');
function run(storeVal, urlQuery) {
  const boxes = {}, store = storeVal ? { tk_active_acid_base_inputs: JSON.stringify(storeVal) } : {}; let drew = 0;
  const ctx = { state: {}, $: (id) => (boxes[id] = boxes[id] || { value: '' }), draw: () => { drew++; }, isFinite, parseFloat, Date, JSON,
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } } };
  vm.createContext(ctx); vm.runInContext(block + '\nthis.apply = applyInputs; this.take = takeStoredInputs;', ctx);
  return { ctx, boxes, store, drew: () => drew };
}
let n = 0; const ok = (c, m) => { assert(c, m); console.log('ok   ' + m); n++; };
let t = run(null);
ok(t.ctx.apply({ ph: '7.21', pco2: '28', hco3: '12', na: '138', cl: '100', k: '4.1', albumin: '30', lactate: '5.1', glucose: '24' }) === true, 'URL values fill the boxes');
ok(t.boxes['m-pH'].value === '7.21' && t.boxes['m-pCO2'].value === '28' && t.boxes['m-HCO3'].value === '12' && t.boxes['m-Na'].value === '138' && t.boxes['m-Cl'].value === '100' &&
   t.boxes['m-K'].value === '4.1' && t.boxes['m-albumin'].value === '30' && t.boxes['m-lactate'].value === '5.1' && t.boxes['m-glucose'].value === '24', 'all nine values land in the right boxes');
ok(t.drew() === 1, 'the calculation runs (draw called once)');
ok(t.ctx.state.prefill.pH === 7.21, 'pre-filled values remembered so they are not re-broadcast as a manual result');
t = run({ ts: Date.now(), values: { ph: 7.3, hco3: 15 } });
ok(JSON.stringify(t.ctx.take()) === '{"ph":7.3,"hco3":15}' && !('tk_active_acid_base_inputs' in t.store), 'localStorage values are used once, then removed');
t = run({ ts: Date.now() - 11 * 60e3, values: { ph: 7.3 } });
ok(t.ctx.take() === null, 'stored values older than 10 minutes are ignored');
t = run(null); ok(t.ctx.apply({ ph: 'x' }) === false && t.drew() === 0, 'nothing numeric -> nothing filled, no calculation');
console.log('all passed (' + n + ')');
