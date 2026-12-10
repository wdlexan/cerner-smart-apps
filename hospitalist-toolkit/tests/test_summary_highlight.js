// node tests/test_summary_highlight.js
const SH = require('../js/summary-highlight.js'); const a = require('assert');
const hit = t => SH.find(t).map(x => t.slice(x.s, x.e) + ':' + x.cls);
a.deepStrictEqual(hit('Denies fever. Febrile today, T 38.6.'), ['Febrile:abn', 'T 38.6:abn']);
a.deepStrictEqual(hit('no hypotension, SBP 88, BP 120/70'), ['SBP 88:abn']);
a.deepStrictEqual(hit('HR 112, SpO2 89%, lactate 2.4, lactate 1.1, HR 80'), ['HR 112:abn', 'SpO2 89%:abn', 'lactate 2.4:abn']);
a.deepStrictEqual(hit('Kidney transplant on tacrolimus and prednisone; afebrile'), ['transplant:hx', 'tacrolimus:hx', 'prednisone:hx']);
a.deepStrictEqual(hit('Pending CT, r/o PE, awaiting cultures, concerning for sepsis'), ['Pending:concern', 'r/o:concern', 'awaiting:concern', 'concerning for:concern']);
a.deepStrictEqual(hit('Howell-Jolly bodies, AKI, crackles'), ['Howell-Jolly bodies:abn', 'AKI:abn', 'crackles:abn']);
const h = SH.toHtml('Fever <and> pending'); a.ok(!/<mark[^>]*><mark/.test(h) && h.includes('&lt;and&gt;'));
a.strictEqual(SH.plainOf(h), 'Fever <and> pending');
console.log('ok');
