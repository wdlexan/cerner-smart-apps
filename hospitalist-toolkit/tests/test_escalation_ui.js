// node tests/test_escalation_ui.js  (tiny DOM stub: catches runtime errors and false alarms in the UI layer)
const a = require('assert'), els = {};
const mk = (tag) => ({ tag, id: '', _h: '', style: {}, set innerHTML(v) { this._h = v; }, get innerHTML() { return this._h; }, appendChild() {}, select() {}, remove() { delete els[this.id]; }, addEventListener() {}, querySelector() { return { set innerHTML(v) { this._h = v; }, get innerHTML() { return this._h || ''; } }; } });
global.window = global; global.document = { head: mk('head'), body: { appendChild(e) { els[e.id] = e; } }, getElementById: id => els[id] || null, createElement: mk, addEventListener() {}, removeEventListener() {} };
global.ESC = require('../js/escalation-rules.js'); require('../js/escalation-ui.js');
const mkP = txt => ({ id: 'p1', age: '74', sex: 'M', admitDate: '2026-12-01', basics: { code: 'M2' }, notes: [], noteDraft: { text: txt }, labs: [], admission: { raw: '' } });
let P = mkP('Afebrile, BP 124/70, RR 18, SpO2 96% RA. No chest pain. Stable.'), copied = '';
ESCUI.attach({ patient: () => P, wardText: p => p.noteDraft.text, edText: p => p.admission.raw, fhir: null, labs: p => p.labs, dw: () => [{ rule: { severity: 'high', title: 'Borderline Hemodynamics' } }], today: () => '2026-12-04', toast() {}, save() {}, dx: () => 'CAP', code: p => p.basics.code });
a.strictEqual(ESCUI.pill(P), '');                                   // clean chart: nothing shown
P = mkP('BP 84/50 despite 2 L bolus, HFNC FiO2 60%, RR 34. Lactate 5.2.');
const html = ESCUI.pill(P); a.ok(/ICU \/ Outreach/.test(html) && /confirm GOC \/ code status/.test(html) && /SBP 84/.test(html));
ESCUI.open('ward'); a.ok(els.escOv); ESCUI.open('ed'); ESCUI.copy(); ESCUI.dismiss('icu', true); a.strictEqual(ESCUI.pill(P), '');
ESCUI.dismiss('icu', false); a.ok(ESCUI.pill(P)); ESCUI.tick('ccu-stemi', true); a.strictEqual(P.escScreen.ticks['ccu-stemi'], true);
a.ok(/SBAR Escalation Note/.test(ESCUI.sbarText(P)) && /CAP/.test(ESCUI.sbarText(P)) && /M2/.test(ESCUI.sbarText(P)));
ESCUI.close(); console.log('escalation ui tests ok');
