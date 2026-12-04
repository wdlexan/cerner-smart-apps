// node tests/test_escalation.js
const E = require('../js/escalation-rules.js'), a = require('assert');
const ids = t => E.evaluate({ text: t }).hits.map(h => h.id);
// stable ward chart: no triggers
const stable = 'Day 3 CAP. Afebrile, BP 124/70, HR 82, RR 18, SpO2 96% on room air. Lactate 1.1. GCS 15. No chest pain. Denies suicidal ideation. No melena. Home BiPAP at night for OSA. History of VT, NSVT noted on telemetry in 2019. Off pressors since ED. Abdomen soft, no peritonitis.';
a.deepStrictEqual(ids(stable), []);
a.deepStrictEqual(E.evaluate({ text: 'SpO2 96% RA. Family meeting held. ' }).paths, []);
// more stable-chart traps
['Hx suicide attempt 2015, no current SI.','Weaned off HFNC to 2 L NC overnight.','CT abdomen: no perforation or free air. Mobitz I (Wenckebach) on tele, stable.','Pulmonary edema improving on furosemide, RR 20, FiO2 21%, lactate 0.9, pH 7.41.','Melena resolved, Hb stable 98, BP 122/70.','Previous GCS 14, today GCS 15.','Rule out STEMI: troponin negative, ECG without ST elevation.','On norepinephrine in ED, weaned off pressors on arrival to ward.'].forEach(x => a.deepStrictEqual(ids(x), [], x));
// ICU
a.deepStrictEqual(ids('BP 84/50 despite 2 L bolus; started norepinephrine; on HFNC FiO2 60%, RR 34. pH 7.18 lactate 5.2. GCS 15 → 7.').sort(), ['icu-acid', 'icu-airway', 'icu-hypo', 'icu-o2', 'icu-press']);
a.strictEqual(E.evaluate({ text: 'BP 84/50' }).hits[0].check, true); a.strictEqual(E.evaluate({ text: 'SBP 84 refractory to fluids' }).hits[0].check, false);
a.deepStrictEqual(ids('GCS 12 then GCS 9'), ['icu-airway']);  // drop of 3
a.deepStrictEqual(ids('Status epilepticus, lorazepam given'), ['icu-sz']);
// chart values win over text
a.deepStrictEqual(E.evaluate({ text: 'SBP 120', values: { SBP: 82 } }).hits.map(h => h.id), ['icu-hypo']);
// CCU
a.deepStrictEqual(ids('ECG: new ST elevation V2-V4, STEMI; Mobitz II; sustained VT; cardiogenic shock').sort(), ['ccu-block', 'ccu-cs', 'ccu-stemi', 'ccu-vt']);
a.deepStrictEqual(ids('No ST elevation. NSVT 5 beats.'), []);
// Surgery
a.deepStrictEqual(ids('CT shows free air, perforation; necrotizing fasciitis; acute limb ischemia; compartment syndrome').sort(), ['surg-abd', 'surg-comp', 'surg-limb', 'surg-nsti']);
a.deepStrictEqual(ids('Melena overnight, hemodynamically unstable, SBP 78'), ['icu-hypo', 'surg-gib']);
a.deepStrictEqual(ids('Melena, Hb stable, BP 130/80'), []);
// Psych
a.deepStrictEqual(ids('Active suicidal ideation with plan after medical clearance'), ['psych-acute']);
a.deepStrictEqual(ids('Denies suicidal ideation. Passive suicidal thoughts remote.'), []);
// chart obs
const now = Date.parse('2026-12-04T12:00:00Z');
const v = E.valuesFromObs([{ code: { coding: [{ code: '8480-6' }] }, valueQuantity: { value: 85 }, effectiveDateTime: '2026-12-04T10:00:00Z' }, { code: { coding: [{ code: '9269-2' }] }, valueQuantity: { value: 14 }, effectiveDateTime: '2026-12-03T22:00:00Z' }, { code: { coding: [{ code: '9269-2' }] }, valueQuantity: { value: 8 }, effectiveDateTime: '2026-12-04T09:00:00Z' }, { code: { coding: [{ code: '8480-6' }] }, valueQuantity: { value: 60 }, effectiveDateTime: '2026-11-20T10:00:00Z' }], now);
a.deepStrictEqual(v, { SBP: 85, GCS: 8, GCSdrop: 6 });
a.deepStrictEqual(E.valuesFromLabs([{ name: 'Lactate', value: '5.1', date: '2026-12-04', time: '08:00' }, { name: 'Lactate', value: '9', date: '2026-11-01' }], now), { Lactate: 5.1 });
// SBAR + severe decline
const r = E.evaluate({ text: 'BP 84/50 despite fluid bolus, HFNC FiO2 60%' });
const s = E.sbar({ res: r, age: '74', sex: 'M', dx: 'Pneumonia', code: 'M2', day: 3, tried: E.interventions('2 L bolus, HFNC') });
a.ok(/74M/.test(s) && /ICU \/ Outreach/.test(s) && /Pneumonia/.test(s) && /M2/.test(s) && /SBP 84/.test(s) && /IV fluid bolus/.test(s));
a.ok(/\[__\]/.test(E.sbar({ res: r })) && !/undefined|null/.test(E.sbar({ res: r })));
a.deepStrictEqual(E.severeDecline([{ rule: { severity: 'high', title: 'X' } }, { rule: { severity: 'watch', title: 'Y' } }]), ['X']);
console.log('escalation tests ok');
