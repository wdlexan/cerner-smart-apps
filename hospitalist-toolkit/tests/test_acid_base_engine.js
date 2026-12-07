// Shared acid-base engine (js/acid-base-engine.js) + its use by Suggested tests / treatments. Run: node tests/test_acid_base_engine.js
const assert = require('assert');
const AB = require('../js/acid-base-engine.js'), TS = require('../js/test-suggest.js'), TX = require('../js/treatment-suggest.js');
let n = 0; const ok = (c, m) => { assert(c, m); console.log('ok   ' + m); n++; };
const L = (name, value, unit) => ({ name, value, unit, date: '2026-12-07', time: '0800' });

let r = AB.analyzeAcidBase({ Na: 138, Cl: 95, HCO3: 10, pH: 7.12, pCO2: 24, Albumin: 30, eGFR: 25 });
ok(r.anionGap === 33 && r.correctedAnionGap === 35.5, 'AG 33, albumin-corrected 35.5 (+0.25 x (40-30))');
ok(r.deltaAG === 23.5 && r.deltaHCO3 === 14 && r.deltaRatio === 1.68, 'deltaAG 23.5, deltaHCO3 14, delta ratio 1.68');
ok(r.expectedPCO2 === 23 && /Appropriate/.test(r.compensation), "Winter's expected pCO2 23, compensation appropriate");
ok(['HAGMA', 'Mixed HAGMA + Metabolic Alkalosis', 'Severe Acidemia'].every(d => r.disorders.includes(d)), 'HAGMA + mixed + severe acidemia flagged');
ok(r.suggestedTreatments.some(t => /^Consider isotonic sodium bicarbonate/.test(t.action)), 'bicarbonate suggested (severe acidemia + eGFR < 30)');

r = AB.analyzeAcidBase({ Na: 140, Cl: 112, HCO3: 16, pH: 7.30 });
ok(r.disorders.join() === 'NAGMA', 'NAGMA only: HCO3 16, AG 12');
r = AB.analyzeAcidBase({ Na: 140, Cl: 100, HCO3: 24, albumin: 20 });
ok(r.correctedAnionGap === 21 && r.disorders.includes('HAGMA'), 'normal HCO3 but albumin-corrected AG 21 -> HAGMA (hypoalbuminaemia unmasks it)');
r = AB.analyzeAcidBase({ pH: 7.28, pCO2: 60, HCO3: 26 });
ok(r.disorders.join() === 'Acute Respiratory Acidosis', 'pCO2 60, HCO3 26 -> acute respiratory acidosis');
r = AB.analyzeAcidBase({ pH: 7.33, pCO2: 60, HCO3: 32 });
ok(r.disorders.includes('Chronic Respiratory Acidosis') && r.disorders.includes('Metabolic Alkalosis'), 'pCO2 60, HCO3 32 -> chronic respiratory acidosis (+ metabolic alkalosis)');
r = AB.analyzeAcidBase({ Na: 140, Cl: 100, HCO3: 20, Osm: 330, Glucose: 5, Urea: 5 });
ok(r.osmolarGap === 40 && r.suggestedWorkup.some(w => w.key === 'abOsmGap'), 'osmolar gap 40 -> toxic alcohol work-up');
r = AB.analyzeAcidBase({ Na: 140, Cl: 104, HCO3: 25 });
ok(!r.disorders.length && !r.suggestedWorkup.length && !r.suggestedTreatments.length, 'normal values -> nothing suggested');
r = AB.analyzeAcidBase({ Na: 130 });
ok(r.anionGap === null && !r.disorders.length, 'needs Na + Cl + HCO3 for the gap');

// notebook lab list (unit conversion, newest value wins) and group name
const labs = [L('Sodium', 138), L('Chloride', 95), L('Bicarbonate', 10), L('Albumin', 3.0, 'g/dL'), L('pH', 7.12)];
let w = TS.suggest({ text: 'DKA', labs }).filter(i => i.group === 'ACID-BASE & ELECTROLYTES');
ok(w.length === 2 && w[0].why[0] === 'HAGMA: AG 35.5' && w[1].why[0] === 'Acid-base monitoring', 'TS.suggest: both HAGMA items, group ACID-BASE & ELECTROLYTES, albumin g/dL converted');
let t = TX.suggest({ text: 'DKA', labs }).filter(i => i.group === 'ACID-BASE & ELECTROLYTES');
ok(t.length >= 2 && TX.noteLine(t[0]) === '- Treat underlying cause of HAGMA (IV fluids/dextrose for starvation/alcoholic ketosis, sepsis/perfusion resuscitation, or DKA insulin protocol)', 'TX.suggest: HAGMA treatment, note line has no "Treat:" prefix / rationale');

// manual result from the Acid-Base tab: fresh = used, stale = ignored, merged badge says where it came from
const man = AB.makePayload({ Na: 140, Cl: 100, HCO3: 20, Osm: 330, Glucose: 5, Urea: 5 });
const names = TS.suggest({ text: '', labs: [], abManual: man }).map(i => i.key);
ok(names.includes('abOsmGap') && names.includes('abHagmaWork'), 'manual result adds osmolar-gap + HAGMA work-up');
ok(TS.suggest({ text: '', labs: [], abManual: Object.assign({}, man, { ts: Date.now() - 3 * 3600e3 }) }).length === 0, 'manual result older than 2 h is ignored');
ok(TX.suggest({ text: '', labs: [], abManual: man }).some(i => /^Contact Poison Control/.test(i.action)), 'manual result adds the toxicology treatment line');
// localStorage round trip
const mem = {}; globalThis.localStorage = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
AB.saveManual(man); ok(AB.loadManual() && AB.loadManual().values.Osm === 330, 'saveManual / loadManual round trip (tk_active_acid_base_result)');
AB.clearManual(); ok(AB.loadManual() === null, 'clearManual removes it');
console.log('all passed (' + n + ')');
