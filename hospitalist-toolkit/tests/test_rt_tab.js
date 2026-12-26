// RT tab (between Basics and Physio): pasted RT note parsing, tab badge / alert dot, notes + handover output. node tests/test_rt_tab.js (from hospitalist-toolkit/)
const fs = require('fs'), vm = require('vm'), assert = require('assert'); let n = 0; const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; }, ok = (c, m) => { assert.ok(c, m); n++; };
const W = require('../js/ward-o2.js'); const html = fs.readFileSync(__dirname + '/../tools/round/index.html', 'utf8');

// 1. parser
const r = W.rtParse('RT note: on 28% Venturi, SpO2 90%. Target SpO2 88-92% for COPD. Plan to wean to nasal prongs as tolerated. Home oxygen assessment before discharge (ambulatory sats).');
eq([r.o2.mode, r.o2.venturi, r.target], ['venturi', '28', '88-92']);
ok(/wean to nasal prongs/i.test(r.status) && /Home oxygen assessment/.test(r.status) && !/[()]/.test(r.status), 'status plain');
const r2 = W.rtParse('Pt on 6 L/min nasal prongs. Keep sats 92-96%.'); eq([r2.o2.mode, r2.o2.lpm, r2.target], ['np', '6', '92-96']);
const r3 = W.rtParse('BiPAP IPAP 14 EPAP 6 FiO2 40% overnight. Titrate pressures per gas.'); eq([r3.o2.mode, r3.o2.ipap, r3.o2.epap, r3.o2.bfio2, r3.o2.fio2, r3.o2.bmode], ['bipap', '14', '6', '40', '', 'Nocturnal']);
eq(W.rtParse('HFNC 40 L/min FiO2 60%').o2.fio2, '60'); eq(W.rtParse('Plan to wean to nasal prongs 2 L').o2, null, 'a plan is not the current device');
eq(W.rtParse('Seen by RT, no concerns'), null); eq(W.rtParse(''), null);

// 2. badge
eq(['np', 'venturi', 'hfnc', 'bipap', 'ra', ''].map((m, i) => W.badge([{ mode: 'np', lpm: '6' }, { mode: 'venturi', venturi: '28' }, { mode: 'hfnc', flow: '40' }, { mode: 'bipap', ipap: '14', epap: '6' }, { mode: 'ra' }, {}][i])), ['6L NP', '28% Venturi', 'HFNC 40L', 'BiPAP', 'RA', '']);

// 3. page block, run against stubs
const a = html.indexOf('/* ---- Ward oxygenation + RT'), b = html.indexOf('/* ---- end RT tab ---- */');
ok(a > 0 && b > a, 'blocks present');
const P = { basics: { lines: [] }, admission: { raw: 'HPI: COPD flare.' }, noteDraft: { text: '' }, labs: [], notes: [] }; let saved = 0; const toasts = [], listeners = {};
const els = {};
const ctx = { VIEWS: {}, WardO2: W, window: { WardO2: W }, esc: (s) => String(s == null ? '' : s), sec: (t, bd) => t + bd, curP: () => P, save: () => saved++, toast: (m) => toasts.push(m), renderMain() {}, todayStr: () => '2026-12-09', fmt: (d) => d, confirmArm: () => true,
  document: { querySelector: () => null, getElementById: (i) => els[i] || null, addEventListener: (t, f) => { listeners[t] = f; }, activeElement: null }, htAppendTo: (p, t) => { p.noteDraft.text += '\n' + t; return true; }, navigator: {} };
vm.createContext(ctx); vm.runInContext(html.slice(a, b), ctx);

eq(ctx.rtTabLabel(P), 'RT', 'no device, no badge');
P.rt = { on: false, note: '', raw: 'On 28% Venturi. Target SpO2 88-92%. Wean to nasal prongs as tolerated. Home oxygen assessment before discharge.' };
ctx.rtRead();
eq([P.basics.o2.mode, P.basics.o2.venturi, P.basics.o2.target, P.basics.o2.targetSet, P.basics.o2.src, P.rt.on], ['venturi', '28', '88-92', true, 'rt', true]);
ok(/wean to nasal prongs/i.test(P.rt.note), 'status filled'); eq(P.rt.note, P.rt.noteAuto);
ok(/28% Venturi/.test(ctx.rtTabLabel(P)), 'tab badge'); ok(!/rtdot/.test(ctx.rtTabLabel(P)), 'RT following: no suggestion dot');
let lines = ctx.o2Lines(P); ok(/^Oxygen: Venturi mask 28%, target SpO2 88–92%\nRespiratory therapy: following, Wean to nasal prongs/.test(lines), lines); ok(!/[()]|Treat:/.test(lines));
ctx.o2ToDaily(); ok(P.noteDraft.text.includes('Oxygen: Venturi mask 28%'), 'daily note'); ctx.o2ToAdmission(); ok(P.admission.raw.includes('Respiratory therapy: following'), 'admission note');

// alert dot: RT not following, Venturi selected
P.rt.on = false; ok(/rtdot/.test(ctx.rtTabLabel(P)), 'dot when RT is not following'); P.rt.on = true;
// a hand-picked device is not overwritten by auto-reads, but the Read button takes over
ctx.o2Mode('np'); eq(P.basics.o2.src, 'manual'); ctx.o2Set('lpm', '3');
P.rt.raw = 'Now on 2 L nasal prongs.'; ctx.rtRead(true); eq([P.basics.o2.mode, P.basics.o2.lpm], ['np', '3'], 'auto read keeps a manual pick');
ctx.rtRead(); eq([P.basics.o2.mode, P.basics.o2.lpm, P.basics.o2.src], ['np', '2', 'rt'], 'explicit read applies');
// a hand-written status is kept
P.rt.note = 'my own plan'; P.rt.raw = 'Wean oxygen as tolerated.'; ctx.rtRead(); eq(P.rt.note, 'my own plan');
// typing a status marks RT as following
P.rt.on = false; ctx.rtNote('BiPAP titration'); eq([P.rt.on, P.rt.note], [true, 'BiPAP titration']);
// room air / nothing
ctx.o2Clear(); eq(ctx.rtTabLabel(P), 'RT'); ctx.rtClearNote(); eq([P.rt.raw, P.rt.parsed], ['', null]);

// 4. page wiring
ok(/const PT_TAB_ORDER=\['notes','problems','meds','abx','admission','basics','summary','pmhx','labs','imaging','rt','physio','slp','consults'/.test(html) && /const TAB_ROW2=\['rt','physio','slp','consults'/.test(html), 'tab order: row 1 clinical & notes, row 2 starts RT, Physio, Consults');
ok(/\['rt',rtTabLabel\(p\)\],\['physio',physioTabLabel\(p\)\]/.test(html), 'tab list');
ok(/VIEWS\.rt=function/.test(html) && /Paste Cerner RT Note/.test(html) && /RT status \/ weaning plan/.test(html));
ok(/WardO2\.format\(b\.o2\)/.test(html) && /service:'Respiratory Therapy'/.test(html), 'handover oxygen + consultants');
ok(fs.readFileSync(__dirname + '/../tools/copd/app.js', 'utf8').includes('o.src = "manual"'), 'COPD tool shares the record');
console.log('test_rt_tab: ' + n + ' checks passed');
