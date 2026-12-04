// Acuity x Discharge Readiness matrix logic. Run: node tests/test_acuity_matrix.js
const assert = require("assert"), fs = require("fs"), path = require("path"), AM = require("../js/acuity-matrix.js");
const base = { stability: "Stable", dwHigh: 0, dwWatch: 0, critUnreviewed: 0, ivActive: false, problemFlag: false, readyMarked: false, edd: "", today: "2026-12-04", barriers: { count: 0, placement: false, med: 0 }, physioRed: false };
const I = (o) => Object.assign({}, base, o), A = (o) => AM.acuityAuto(I(o)), R = (o) => AM.readyAuto(I(o));
assert.strictEqual(A({}), "low"); assert.strictEqual(A({ stability: "Unstable" }), "high"); assert.strictEqual(A({ dwHigh: 1 }), "high"); assert.strictEqual(A({ critUnreviewed: 1 }), "high");
assert.strictEqual(A({ stability: "Watcher" }), "moderate"); assert.strictEqual(A({ dwWatch: 1 }), "moderate"); assert.strictEqual(A({ ivActive: true }), "moderate"); assert.strictEqual(A({ problemFlag: true }), "moderate");
assert.strictEqual(A({ stability: "D/C Ready" }), "low");
// readiness
assert.strictEqual(R({ readyMarked: true }), "ready"); assert.strictEqual(R({ edd: "2026-12-04" }), "ready"); assert.strictEqual(R({ stability: "D/C Ready" }), "ready");
assert.strictEqual(R({ readyMarked: true, physioRed: true }), "soon"); assert.strictEqual(R({ readyMarked: true, barriers: { count: 1 } }), "soon");
assert.strictEqual(R({ edd: "2026-12-06" }), "soon"); assert.strictEqual(R({ barriers: { count: 2 } }), "soon");
assert.strictEqual(R({ barriers: { count: 3 } }), "blocked"); assert.strictEqual(R({ barriers: { count: 1, placement: true } }), "blocked"); assert.strictEqual(R({ barriers: { count: 1, med: 1 } }), "blocked");
assert.strictEqual(R({ readyMarked: true, stability: "Unstable" }), "blocked");
// override + drop
const c = AM.classify(I({ stability: "Unstable", override: { ready: "ready" } }));
assert.deepStrictEqual([c.acuity, c.ready, c.auto.ready, c.manual.ready, c.manual.acuity], ["high", "ready", "blocked", true, false]);
assert.deepStrictEqual(AM.applyDrop({ acuity: "high", ready: "blocked" }, { acuity: "low", ready: "blocked" }), { acuity: "low" });
assert.strictEqual(AM.applyDrop({ acuity: "high", ready: "blocked" }, { acuity: "high", ready: "blocked" }), null);
// build / html / counts
const rows = [{ id: "a", room: "12", name: "Smith, John", tag: "Sepsis", info: I({ readyMarked: true }) }, { id: "b", room: "3", name: "Doe, Jane", tag: "", info: I({ stability: "Unstable" }) },
  { id: "c", room: "4", name: "Roe, Rick", tag: "IV abx", info: I({ ivActive: true, barriers: { count: 1 } }) }];
const m = AM.build(rows); assert.strictEqual(m.ready, 1); assert.strictEqual(m.high, 1); assert.strictEqual(m.cells["low|ready"].length, 1); assert.strictEqual(m.cells["moderate|soon"][0].hah, true); assert.strictEqual(m.cells["high|blocked"][0].hah, false);
assert.strictEqual(AM.countText(m), "1 Ready Today | 1 High Acuity"); assert.strictEqual(AM.initials("Smith, John"), "JS");
const h = AM.html(rows); assert((h.match(/class="amcell"/g) || []).length === 9 && /draggable="true"/.test(h) && /HaH/.test(h) && /Ready Today/.test(h) && /Complex-Blocked/.test(h));
const html = fs.readFileSync(path.join(__dirname, "../tools/round/index.html"), "utf8");
assert(/js\/acuity-matrix\.js/.test(html) && /id="vtMatrix"/.test(html) && /S\.view==='matrix'\)\{M\.innerHTML=amView/.test(html));
console.log("ok  acuity matrix");
