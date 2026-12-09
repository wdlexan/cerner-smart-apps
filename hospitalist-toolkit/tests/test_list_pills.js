// Patient list O2 / VS pills. node tests/test_list_pills.js (from hospitalist-toolkit/)
const fs = require('fs'), vm = require('vm'), assert = require('assert'); let n = 0; const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; }, ok = (c, m) => { assert.ok(c, m); n++; };
const W = require('../js/ward-o2.js'), html = fs.readFileSync(__dirname + '/../tools/round/index.html', 'utf8');
const a = html.indexOf('/* ---- Patient list O2 / VS pills'), b = html.indexOf('/* ---- end Patient list O2 / VS pills ---- */'); ok(a > 0 && b > a);
let LV = null; const ctx = { WardO2: W, window: { WardO2: W }, esc: (s) => String(s == null ? '' : s), vsLatest: () => LV, vsItems: (v) => [['T ' + v.tmax + '°C'], ['HR ' + v.hr], ['BP ' + v.sbp + '/' + v.dbp], ['RR ' + v.rr], ['SpO2 ' + v.spo2 + '%']] };
vm.createContext(ctx); vm.runInContext(html.slice(a, b), ctx);
const P = (o2) => ({ basics: { o2 } }); const cls = (h) => (/lpill (\w+)/.exec(h) || [])[1], txt = (h) => (/>([^<]+)</.exec(h) || [])[1];
// O2
eq(ctx.listO2Pill(P({ mode: 'ra' })), '', 'room air hidden'); eq(ctx.listO2Pill(P({})), '', 'nothing hidden');
let h = ctx.listO2Pill(P({ mode: 'np', lpm: '2' })); eq([txt(h), cls(h)], ['2L NP', 'blue']);
h = ctx.listO2Pill(P({ mode: 'np', lpm: '5' })); eq(cls(h), 'blue'); h = ctx.listO2Pill(P({ mode: 'np', lpm: '6' })); eq([txt(h), cls(h)], ['6L NP', 'amb']);
h = ctx.listO2Pill(P({ mode: 'venturi', venturi: '28' })); eq([txt(h), cls(h)], ['28% Vent', 'amb']);
h = ctx.listO2Pill(P({ mode: 'nrb', lpm: '15' })); eq([txt(h), cls(h)], ['NRB', 'red']); h = ctx.listO2Pill(P({ mode: 'hfnc', flow: '40', fio2: '60' })); eq([txt(h), cls(h)], ['HFNC', 'red']);
h = ctx.listO2Pill(P({ mode: 'bipap', ipap: '14', epap: '6' })); eq([txt(h), cls(h)], ['BiPAP', 'red']);
LV = { v: { o2: { on: true, flow: 4, device: 'NP', detail: { mode: 'np', lpm: '4' } } } }; eq(txt(ctx.listO2Pill(P({}))), '4L NP', 'falls back to the vitals text when no device is chosen');
LV = { v: { o2: { on: false } } }; eq(ctx.listO2Pill(P({})), '');
// VS: exception only
const vs = (v, o2) => { LV = { v, label: 'admission note' }; return ctx.listVsPills(P(o2 || {})); };
const norm = { tmax: 37, hr: 80, sbp: 120, dbp: 70, rr: 18, spo2: 96 };
eq(vs(norm).html, '', 'normal vitals print nothing'); eq(vs(norm).tip.startsWith('Latest vitals: T 37'), true, 'tooltip still has the full vitals');
const t = (v, o2) => vs(Object.assign({}, norm, v), o2).html;
ok(/amb">T 38/.test(t({ tmax: 38 })) && /red">T 39/.test(t({ tmax: 39.2 })) && /amb">T 35.9/.test(t({ tmax: 35.9 })) && t({ tmax: 37.9 }) === '');
ok(/amb">HR 101/.test(t({ hr: 101 })) && /red">HR 135/.test(t({ hr: 135 })) && /amb">HR 49/.test(t({ hr: 49 })) && t({ hr: 100 }) === '' && t({ hr: 50 }) === '');
ok(/amb">SBP 94/.test(t({ sbp: 94 })) && /red">SBP 85/.test(t({ sbp: 85 })) && /amb">SBP 185/.test(t({ sbp: 185 })) && t({ sbp: 95 }) === '' && t({ sbp: 180 }) === '');
ok(/amb">RR 24/.test(t({ rr: 24 })) && /red">RR 30/.test(t({ rr: 30 })) && t({ rr: 22 }) === '');
ok(/amb">SpO2 89%/.test(t({ spo2: 89 })) && t({ spo2: 90 }) === '', 'default threshold 90');
eq(t({ spo2: 90 }, { target: '92-96' }) !== '', true, 'below a 92-96 target');
eq(t({ spo2: 89 }, { target: '88-92' }) !== '', true, 'under 90 is still flagged'); eq(t({ spo2: 92 }, { target: '88-92' }), '');
ok(/red">SpO2 84%/.test(t({ spo2: 84 })));
LV = null; eq(JSON.stringify(ctx.listVsPills(P({}))), '{"html":"","tip":""}');
// combined wrapper: hover on the badges, hidden when nothing to show
LV = { v: Object.assign({}, norm, { tmax: 38.6 }), label: 'today’s note' }; const st = ctx.listStatPills(Object.assign(P({ mode: 'np', lpm: '6' }), { status: 'active' }));
ok(/class="lstat" title="Latest vitals: T 38.6/.test(st) && /6L NP/.test(st) && /T 38.6/.test(st) && /today’s note/.test(st));
LV = { v: norm }; eq(ctx.listStatPills(Object.assign(P({ mode: 'ra' }), { status: 'active' })), '', 'clean row on room air with normal vitals');
eq(ctx.listStatPills({ status: 'discharged', basics: { o2: { mode: 'hfnc' } } }), '');
ok(/\+listStatPills\(p\)\|\|'<span class="mut">—<\/span>'/.test(html), 'wired into the IV cell');
console.log('test_list_pills: ' + n + ' checks passed');
