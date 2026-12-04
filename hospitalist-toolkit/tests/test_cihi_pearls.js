// node tests/test_cihi_pearls.js
global.localStorage = { _v: {}, getItem(k) { return k in this._v ? this._v[k] : null; }, setItem(k, v) { this._v[k] = String(v); } };
const C = require('../js/cihi-pearls.js'); const a = require('assert');
a.strictEqual(C.BENCH.excess, 34912); a.ok(C.enabled());
a.deepStrictEqual(C.match({ admission: { raw: 'Delirium overnight. Foley in situ.' } }).map(x => x.code), ['A05', 'B13']);
a.deepStrictEqual(C.match({ admission: { raw: 'no delirium, no falls' } }).map(x => x.code), []);
a.deepStrictEqual(C.match({}, [{ rule: { id: 'x', cihi_harm: 'A09' } }]).map(x => x.code), ['A09']);
a.ok(C.match({ tether: { foley: { on: true } } }).some(x => x.code === 'B13'));
a.ok(/~\$34\.9k/.test(C.pill(C.PEARLS[0])) && /user-select:none/.test(C.CSS));
a.ok(C.hint(['delirium']).includes('cihi-hint') && C.hint(['afib']) === '');
a.ok(C.mix(['a', 'b', 'c']).length === 3 + C.PEARLS.length);
C.setEnabled(false); a.strictEqual(C.badges({ admission: { raw: 'delirium' } }), ''); a.strictEqual(C.hint(['chf']), ''); a.strictEqual(C.mix(['a']).length, 1);
const R = require('../js/decline-rules.js'); a.strictEqual(R.DEFAULT_DECLINE_RULES.find(r => r.id === 'hyponatremia').cihi_harm, 'A09');
console.log('cihi pearls tests ok');
