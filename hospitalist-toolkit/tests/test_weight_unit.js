// node tests/test_weight_unit.js
const W = require('../js/weight-unit.js'), a = require('assert');
a.strictEqual(W.parse('Wt: 82 kg'), 82); a.strictEqual(W.parse('Weight 180 lbs'), 81.6); a.strictEqual(W.parse('180 lb'), 81.6);
a.strictEqual(W.parse('wt 176lbs'), 79.8); a.strictEqual(W.parse('weight is 176 pounds'), 79.8); a.strictEqual(W.parse('Weight: 80.5kg'), 80.5);
a.strictEqual(W.parse('SBP 120'), null); a.strictEqual(W.parse('Weight 176', 'lbs'), 79.8);
a.strictEqual(W.toKg(176), 79.8); a.strictEqual(W.toLbs(79.8), 175.9);
// Cockcroft-Gault on the converted kg: 70 y male, Cr 100 umol/L, 176 lb -> 79.8 kg
const crcl = (age, kg, cr) => (140 - age) * kg * 1.23 / cr; a.ok(Math.abs(crcl(70, W.toKg(176), 100) - crcl(70, 79.8, 100)) < 1e-9);
console.log('weight unit tests ok');
