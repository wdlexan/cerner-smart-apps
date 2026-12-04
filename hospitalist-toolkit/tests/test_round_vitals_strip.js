// node tests/test_round_vitals_strip.js  (extracts the "Latest Vitals strip" block from tools/round/index.html and runs it against stubs)
const fs = require('fs'), vm = require('vm'), a = require('assert');
const html = fs.readFileSync(__dirname + '/../tools/round/index.html', 'utf8');
const src = html.slice(html.indexOf('/* ---- Latest Vitals strip'), html.indexOf('/* ---- end Latest Vitals strip ---- */'));
const RW = require('../js/round-workflow.js');
let P;
const ctx = { RW, window: { RW }, document: { addEventListener() {} }, esc: s => String(s), fmt: s => 'Dec 4', todayStr: () => '2026-12-04', curP: () => P, tplFhirData: () => Promise.resolve(null), toast() {}, B: () => '', sec: (t, b) => b, setTab() {}, save() {}, renderMain() {}, VIEWS: { physio: () => '' }, setTimeout: () => 0, Date, Math, JSON, Object, isFinite, parseFloat, String, Number, Array };
vm.createContext(ctx); vm.runInContext(src, ctx);
const run = c => vm.runInContext(c, ctx);
const mk = o => Object.assign({ id: 'p', notes: [], noteDraft: { text: '' }, admission: { raw: '' }, physio: {} }, o);
// empty state
P = mk({}); let h = run('vsStrip(curP(),true)'); a.ok(/No vitals recorded yet — click to enter in Physio/.test(h) && /setTab\('physio'\)/.test(h) && !/Insert Vitals/.test(h));
// Physio vitals, abnormal highlighting + MAP + O2
P = mk({ physio: { vitals: { t: '36.4', hr: '108', sbp: '84', dbp: '48', rr: '22', spo2: '94', o2: 'RA', at: Date.parse('2026-12-04T09:00:00') } } });
h = run('vsStrip(curP(),true)');
a.ok(/vsb ">T 36.4°C/.test(h) && /vsb am">HR 108/.test(h) && /vsb rd">BP 84\/48 \(MAP 60\)/.test(h) && /vsb am">RR 22/.test(h) && /vsb ">SpO2 94% on RA/.test(h) && /Insert Vitals/.test(h) && /Physio/.test(h));
a.strictEqual(run('vsLine(vsLatest(curP()))'), 'Vitals (Dec 4): T 36.4°C, HR 108, BP 84/48 (MAP 60), RR 22, SpO2 94% on RA');
// normal vitals: no highlight
P = mk({ physio: { vitals: { t: '36.8', hr: '78', sbp: '124', dbp: '70', rr: '16', spo2: '96', o2: '2L NC', at: 1 } } });
h = run('vsStrip(curP(),true)'); a.ok(!/vsb (am|rd)/.test(h) && /SpO2 96% on 2L NP/.test(h));
// thresholds
const flag = (k, v, extra) => { P = mk({ physio: { vitals: Object.assign({ t: '36.8', hr: '78', sbp: '124', dbp: '70', rr: '16', spo2: '96', at: 1 }, { [k]: v }, extra || {}) } }); return /vsb (am|rd)/.test(run('vsStrip(curP(),true)')); };
a.ok(flag('t', '38') && flag('t', '35.9') && !flag('t', '37.9') && flag('hr', '101') && flag('hr', '49') && !flag('hr', '100') && flag('sbp', '94') && !flag('sbp', '95') && flag('rr', '22') && !flag('rr', '21') && flag('spo2', '91') && !flag('spo2', '92'));
a.ok(flag('sbp', '110', { dbp: '40' }));   // MAP 63 < 65
// text fallback (no Physio / chart): today's draft, then admission note
P = mk({ noteDraft: { text: 'Vitals: T 38.4, HR 112, BP 100/60, RR 24, SpO2 91% on 2 L NP' } });
h = run('vsStrip(curP(),true)'); a.ok(/vsb am">T 38.4/.test(h) && /SpO2 91% on 2L NP/.test(h) && /today’s note/.test(h));
// chart (FHIR) wins when newer than Physio vitals
const now = Date.now(); ctx.VS_FC = undefined; run('VS_FC.p={at:Date.now(),obs:[{code:{coding:[{code:"8867-4"}]},valueQuantity:{value:130},effectiveDateTime:new Date(Date.now()-3600e3).toISOString()}]}');
P = mk({ physio: { vitals: { hr: '70', sbp: '120', dbp: '70', at: now - 5 * 3600e3 } } }); h = run('vsStrip(curP(),true)'); a.ok(/HR 130/.test(h) && /BP 120\/70/.test(h) && /chart/.test(h));
console.log('round vitals strip tests ok');
