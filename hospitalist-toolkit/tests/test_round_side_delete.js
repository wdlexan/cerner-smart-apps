/* node tests/test_round_side_delete.js - Rounding notebook side list: per-row Delete button (two taps), list / active selection / persisted storage after delete.
   Runs the notebook's own renderSide() / sideDel() in a stub DOM (no browser). SYNTHETIC patients only. */
const fs = require("fs"), vm = require("vm"), path = require("path"), assert = require("assert");
const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "tools/round/index.html"), "utf8");
const scripts = [...html.matchAll(/<script(?![^>]*src)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const srcs = [...html.matchAll(/<script[^>]*src="\.\.\/\.\.\/(js\/[^"?]+)/g)].map(m => m[1]);
const stub = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => "" : (k === "length" ? 0 : (k === "then" ? undefined : stub())), apply: () => stub(), set: () => true, construct: () => stub() });
const el = () => { const o = { innerHTML: "" }; return new Proxy(o, { get: (t, k) => k in t ? t[k] : stub(), set: (t, k, v) => (t[k] = v, true) }); };
const els = {}, store = new Map(), timers = [];
const doc = new Proxy({}, { get: (t, k) => k === "getElementById" ? (id => (els[id] = els[id] || el())) : stub() });
const ctx = { console, setTimeout: (f) => timers.push(f), clearTimeout() {}, setInterval: () => 0, clearInterval() {}, MutationObserver: function () { return { observe() {} }; }, document: doc, navigator: stub(), location: { href: "", search: "", hash: "", pathname: "" }, history: stub(),
  localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  fetch: () => Promise.reject(new Error("x")), addEventListener() {}, Promise, JSON, Math, Date, RegExp, Array, Object, String, Number, Set, Map, Error, URL: function () { return stub(); }, parseFloat, parseInt, isNaN, encodeURIComponent, decodeURIComponent, Intl, Symbol, Blob: function () {}, FileReader: function () {}, Image: function () {}, XMLHttpRequest: function () {}, requestAnimationFrame: () => 0, confirm: () => true, alert() {}, prompt: () => "" };
ctx.window = ctx; ctx.self = ctx; ctx.parent = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
srcs.forEach(f => { try { vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), ctx, { filename: f }); } catch (e) {} });
vm.runInContext(scripts.join("\n;\n") + "\n;globalThis.__x={renderSide,sideDel,sideOrder,template,get S(){return S},KEY};", ctx, { filename: "round" });
const X = ctx.__x, toasts = [];
// the full render() needs a real DOM: keep the side list real, stub the rest
vm.runInContext("render=function(){renderSide();};safetyCheck=function(){};toast=function(m){globalThis.__toast(m);};", ctx); ctx.__toast = m => toasts.push(m);
const mk = (id, name, room, status) => Object.assign(X.template(), { id, name, room, status: status || "active" });
const reset = (cur) => { X.S.patients = [mk("b", "BETA, B", "7B-3"), mk("a", "ALPHA, A", "7B-12"), mk("c", "CHARLIE, C", "8N-1"), mk("d", "DELTA, D", "5E-2", "discharged")]; X.S.cur = cur; X.S.view = ""; store.clear(); X.renderSide(); };
const side = () => els.side.innerHTML, saved = () => JSON.parse(store.get(X.KEY) || "{}");
const ids = () => X.S.patients.map(p => p.id).sort().join("");
const tap = (id) => { timers.length = 0; X.sideDel(id); };

reset("a");
// 1. every row has a Delete button on the right of the row, labelled with the patient name, that does not bubble to selectP
const rows = side().split('<div class="pitem').slice(1);
assert.strictEqual(rows.length, 4, "3 active rows + 1 discharged row");
rows.pop();   // discharged patients sit in "Discharged / Recent", which has no delete button
rows.forEach(r => {
  assert.ok(/class="nmrow">.*<button type="button" class="pdel no-print"[^>]*>🗑<\/button><\/div>/s.test(r), "delete button is the last item of the name row");
  assert.ok(/aria-label="Delete [A-Z]+, [A-Z]"/.test(r) && /title="Delete [A-Z]+, [A-Z]"/.test(r), "aria-label and title name the patient");
  assert.ok(/class="pdel[^>]*onclick="event\.stopPropagation\(\);sideDel\('[a-d]'\)"/.test(r), "stopPropagation before sideDel");
});
assert.ok(rows.every(r => /onclick="selectP\('[a-d]'\)"/.test(r)), "row still selects the patient on click");
assert.ok(rows[0].indexOf("hd-mic") < rows[0].indexOf("pdel"), "Delete sits after the Heidi button (right side)");
// 2. first tap only arms (no deletion, nothing written), button turns into Confirm?
tap("c"); assert.strictEqual(ids(), "abcd"); assert.ok(/class="pdel no-print arm"[^>]*>Confirm\?<\/button>/.test(side())); assert.strictEqual((side().match(/Confirm\?/g) || []).length, 1);
assert.ok(/Tap again to delete CHARLIE, C/.test(side())); assert.ok(!store.has(X.KEY), "nothing persisted by the first tap");
// arming another row moves the confirmation; the first one is back to the trash icon
tap("b"); assert.strictEqual(ids(), "abcd"); assert.ok(/aria-label="Confirm delete BETA, B"/.test(side()) && /aria-label="Delete CHARLIE, C"/.test(side()));
// the arm expires on its own
timers.forEach(f => f()); assert.ok(!/Confirm\?/.test(side()), "arm resets after the timeout"); assert.strictEqual(ids(), "abcd");
// 3. second tap deletes a NON-active patient: list, storage updated, active patient untouched
tap("c"); X.sideDel("c"); assert.strictEqual(ids(), "abd"); assert.strictEqual(X.S.cur, "a", "active patient unchanged");
assert.ok(!/CHARLIE/.test(side()) && /ALPHA/.test(side())); assert.deepStrictEqual(saved().patients.map(p => p.id).sort(), ["a", "b", "d"]); assert.strictEqual(saved().cur, "a");
assert.ok(/Deleted CHARLIE, C/.test(els.undoToast.innerHTML) && />Undo</.test(els.undoToast.innerHTML));
// 4. deleting the ACTIVE patient opens the next row in the list order (7B-3 b, 7B-12 a, 8N-1 c, then discharged d)
reset("a"); tap("a"); X.sideDel("a"); assert.strictEqual(ids(), "bcd"); assert.strictEqual(X.S.cur, "c", "next row (8N-1) becomes active"); assert.strictEqual(saved().cur, "c");
// last active row -> next is the discharged one; last row overall -> previous
reset("c"); tap("c"); X.sideDel("c"); assert.strictEqual(X.S.cur, "d");
reset("d"); tap("d"); X.sideDel("d"); assert.strictEqual(X.S.cur, "c", "last row deleted -> previous row");
// 5. view is kept for global views, reset for a patient view
reset("a"); X.S.view = "list"; tap("a"); X.sideDel("a"); assert.strictEqual(X.S.view, "list");
reset("a"); X.S.view = "somepatientview"; tap("a"); X.sideDel("a"); assert.strictEqual(X.S.view, "");
// 6. delete everything: active pane clears cleanly, storage has no patients
reset("b"); ["a", "b", "c", "d"].forEach(i => { tap(i); X.sideDel(i); });
assert.strictEqual(X.S.patients.length, 0); assert.strictEqual(X.S.cur, null); assert.deepStrictEqual(saved().patients, []); assert.strictEqual(saved().cur, null);
assert.ok(/No patients yet\./.test(side()) && !/pdel/.test(side()), "empty list renders cleanly");
// 7. unknown id is ignored
reset("a"); X.sideDel("zzz"); assert.strictEqual(ids(), "abcd");
console.log("test_round_side_delete: all passed");
