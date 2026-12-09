// Vitals + oxygen delivery read from admission / HPI prose. Run: node tests/test_vitals_admission.js
const assert = require('assert'); const fs = require('fs');
const RW = require('../js/round-workflow.js'), SW = require('../js/sepsis-watch.js'), DW = require('../js/decline-watch.js'), BR = require('../js/tk-note-bridge.js'), WO = require('../js/ward-o2.js');
const R = RW.RW || RW; let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; }; const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };

// 1. every format in the request, in all four parsers
const cases = [
  ['In ED Temp 38.8 C, HR: 112 bpm, BP: 88/54 mmHg, RR: 28/min, SpO2 93% on 6 L/min nasal prongs.', { tmax: 38.8, hr: 112, sbp: 88, dbp: 54, rr: 28, spo2: 93 }],
  ['T 38.8, P 108, BP 128/74, RR 26, SpO2 90% on 28% Venturi mask', { tmax: 38.8, hr: 108, sbp: 128, dbp: 74, rr: 26, spo2: 90 }],
  ['T: 37.6°C HR=108 BP 128 / 74 RR: 26/min SpO2 96% on room air', { tmax: 37.6, hr: 108, sbp: 128, dbp: 74, rr: 26, spo2: 96 }],
  ['temperature of 38.4 C, heart rate of 118, blood pressure 92/60, respiratory rate 24, sat 91% on NRB 15 L/min', { tmax: 38.4, hr: 118, sbp: 92, dbp: 60, rr: 24, spo2: 91 }],
  ['T 39.1 P 120 BP 85/50 RR 30 SpO2 88% on HFNC 40 L/min FiO2 60%', { tmax: 39.1, hr: 120, sbp: 85, dbp: 50, rr: 30, spo2: 88 }],
];
cases.forEach(([t, w]) => {
  const v = R.vitalsFromText(t); Object.keys(w).forEach((k) => eq(v[k], w[k], 'RW ' + k + ' :: ' + t));
  const s = SW.parseVitals(t); eq([s.t, s.hr, s.sbp, s.dbp, s.rr, s.spo2], [w.tmax, w.hr, w.sbp, w.dbp, w.rr, w.spo2], 'SW :: ' + t);
  const d = DW.extractValues(t); eq([d.Temp && d.Temp[0], d.HR && d.HR[0], d.SBP && d.SBP[0], d.RR && d.RR[0], d.SpO2 && d.SpO2[0]], [w.tmax, w.hr, w.sbp, w.rr, w.spo2], 'DW :: ' + t);
  const b = BR.vitalsFromText(t); eq([b.temp, b.hr, b.sbp, b.dbp, b.rr, b.spo2], [String(w.tmax), String(w.hr), String(w.sbp), String(w.dbp), String(w.rr), String(w.spo2)], 'bridge :: ' + t);
});

// 2. a capital P is only a pulse next to a plain number; doses, percentages and words are not
eq(R.vitalsFromText('Plan: P 20 mg daily; pH 7.4; PO 5').hr, undefined, 'dose is not pulse');
eq(R.vitalsFromText('SpO2 94% P 88/min').hr, 88);
eq(DW.extractValues('prednisone P 40 mg').HR, undefined);

// 3. structured oxygen
const d = (t) => R.o2Detail(t);
eq(d('SpO2 93% on 6 L/min nasal prongs'), { mode: 'np', lpm: '6' });
eq(d('SpO2 90% on 28% Venturi mask'), { mode: 'venturi', venturi: '28' });
eq(d('on Venturi 35%'), { mode: 'venturi', venturi: '35' });
eq(d('SpO2 96% on room air'), { mode: 'ra' });
eq(d('sat 91% on NRB 15 L/min'), { mode: 'nrb', lpm: '15' });
eq(d('SpO2 88% on HFNC 40 L/min FiO2 60%'), { mode: 'hfnc', flow: '40', fio2: '60' });
const bp = d('on BiPAP IPAP 14 EPAP 6 FiO2 40% overnight'); eq([bp.mode, bp.ipap, bp.epap, bp.fio2, bp.bmode], ['bipap', '14', '6', '40', 'Nocturnal']);
eq(d('on BiPAP 14/6').ipap, '14');
eq(d('4 L O2 by NP'), { mode: 'np', lpm: '4' });
eq(d('2 L nasal prongs, later weaned to room air'), { mode: 'ra' }, 'the later mention wins');
eq(d('room air at rest, now 4 L NP'), { mode: 'np', lpm: '4' });
eq(d('weaned off HFNC'), null, 'weaned off is not a current device');
eq(d('no BiPAP needed'), null);
eq(d('consider NRB if worse'), null);
eq(d('plan: escalate to HFNC'), null);
eq(d('no new complaints'), null);
eq(R.vitalsFromText('SpO2 90% on 28% Venturi mask').o2.device, 'Venturi 28%');
eq(R.vitalsFromText('SpO2 93% on 6 L/min nasal prongs').o2.flow, 6);

// 4. alerts
const al = (v) => R.vitalAlerts(v).map((a) => a.id).sort();
eq(al({ tmax: 38.8, hr: 112, sbp: 88, rr: 28, spo2: 93 }), ['fever', 'hypotension', 'tachycardia', 'tachypnea']);
eq(al({ tmax: 37.2, hr: 80, sbp: 120, rr: 16, spo2: 96 }), []);
eq(al({ spo2: 88 }), ['hypoxia']);
eq(R.vitalAlerts({ sbp: 85 })[0].sev, 'red'); eq(R.vitalAlerts({ hr: 105 })[0].sev, 'amb');

// 5. parsed oxygen reaches the RT / ward oxygen triggers (same rules as the selector)
const trig = (text) => { const det = R.o2Detail(text), p = { basics: { o2: Object.assign(WO.blank(), det || {}) } }; return WO.triggers(p, { text: '', gas: null }).map((t) => t.id).join(','); };
ok(/rt|resp/i.test(trig('SpO2 93% on 6 L/min nasal prongs')) || trig('SpO2 93% on 6 L/min nasal prongs').length > 0, 'NP 6 L triggers');
eq(trig('SpO2 93% on 4 L/min nasal prongs'), '', 'NP 4 L does not');
ok(trig('SpO2 90% on 28% Venturi mask').length > 0, 'Venturi triggers');
ok(trig('sat 91% on NRB 15 L/min').length > 0, 'NRB triggers');
ok(trig('SpO2 88% on HFNC 40 L/min FiO2 60%').length > 0, 'HFNC triggers');
ok(trig('on BiPAP 14/6').length > 0, 'BiPAP triggers');
eq(trig('SpO2 96% on room air'), '', 'room air does not');

// 6. notebook wiring is present (page script cannot run in Node)
const pg = fs.readFileSync(__dirname + '/../tools/round/index.html', 'utf8');
['function o2AutoSync', "o.src='manual'", 'function vsAlertChips', 'swSyncRecord0', 'o2AutoSync(p)'].forEach((s) => ok(pg.includes(s), 'page has ' + s));
const cp = fs.readFileSync(__dirname + '/../tools/copd/app.js', 'utf8'); ok(cp.includes('o.src = "manual"'), 'COPD tool locks manual picks');
console.log('test_vitals_admission: ' + n + ' checks passed');
