/* node tests/test_round_undo_delete.js - Undo toast and Recently Deleted: delete, undo, restore, cap, purge, persistence.
   Stub DOM, no browser. SYNTHETIC patients only. */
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
vm.runInContext(scripts.join("\n;\n") + "\n;globalThis.__x={renderSide,sideDel,delPatient,template,blank,load,save,rdRestore,rdPurge,rdClear,rdOpen,get S(){return S},KEY};", ctx, { filename: "round" });
const X = ctx.__x, toasts = [];
vm.runInContext("render=function(){renderSide();};safetyCheck=function(){};toast=function(m){globalThis.__toast(m);};", ctx); ctx.__toast = m => toasts.push(m);
const mk = (id, name, room) => Object.assign(X.template(), { id, name, room, status: "active" });
const reset = () => { X.S.patients = [mk("a", "ALPHA, A", "1"), mk("b", "BETA, <B>", "2"), mk("c", "CHARLIE, C", "3")]; X.S.recentlyDeletedPatients = []; X.S.cur = "a"; X.S.view = ""; store.clear(); X.renderSide(); };
const del = id => { X.sideDel(id); X.sideDel(id); };
const ids = () => X.S.patients.map(p => p.id).join(""), saved = () => JSON.parse(store.get(X.KEY)), rd = () => X.S.recentlyDeletedPatients;
const key = i => rd()[i].patient.id + "|" + rd()[i].deletedAt;
const undoKey = () => /data-k="([^"]+)"/.exec(els.undoToast.innerHTML)[1];

assert.deepStrictEqual(X.blank().recentlyDeletedPatients.length, 0);
reset(); assert.ok(!/Recently Deleted/.test(els.side.innerHTML), "button hidden when empty");
// delete keeps a full copy with index and timestamp, persisted
X.S.patients[1].labs = [{ name: "K", value: "3.1" }]; X.S.patients[1].noteDraft = { text: "# AKI: fluids" };
del("b"); assert.strictEqual(ids(), "ac"); assert.strictEqual(rd().length, 1); assert.strictEqual(rd()[0].index, 1);
assert.ok(!isNaN(Date.parse(rd()[0].deletedAt))); assert.strictEqual(saved().recentlyDeletedPatients[0].patient.id, "b");
assert.ok(/Recently Deleted \(1\)/.test(els.side.innerHTML)); assert.ok(/BETA, &lt;B&gt;/.test(els.undoToast.innerHTML), "name escaped");
// undo restores at the original index, selected, with its data
assert.strictEqual(X.rdRestore(undoKey()), true); assert.strictEqual(ids(), "abc"); assert.strictEqual(X.S.cur, "b"); assert.strictEqual(rd().length, 0);
assert.strictEqual(X.S.patients[1].labs[0].value, "3.1"); assert.strictEqual(X.S.patients[1].noteDraft.text, "# AKI: fluids"); assert.strictEqual(saved().patients.length, 3);
// list shrank: goes to the end; older entries are still restorable, newest first
reset(); del("c"); del("a"); assert.deepStrictEqual(rd().map(e => e.patient.id).join(""), "ac"); X.rdRestore(key(1)); assert.strictEqual(ids(), "bc");
// Delete button on the patient view (two presses) goes through the same path
reset(); X.delPatient(); assert.strictEqual(ids(), "abc"); X.delPatient(); assert.strictEqual(ids(), "bc"); assert.strictEqual(rd()[0].patient.id, "a");
// cap of 20
reset(); for (let i = 0; i < 25; i++) { X.S.patients.push(mk("p" + i, "P" + i, "9")); del("p" + i); }
assert.strictEqual(rd().length, 20); assert.strictEqual(rd()[0].patient.id, "p24"); assert.strictEqual(rd()[19].patient.id, "p5");
// survives a reload; an old notebook without the array is fine
X.load(); assert.strictEqual(rd().length, 20);
store.set(X.KEY, JSON.stringify({ patients: [] })); X.load(); assert.strictEqual(X.S.recentlyDeletedPatients.length, 0);
// delete permanently and clear all take two taps
reset(); del("a"); del("b"); const k = key(0); X.rdPurge(k); assert.strictEqual(rd().length, 2); X.rdPurge(k); assert.deepStrictEqual(rd().map(e => e.patient.id).join(""), "a");
X.rdClear(); assert.strictEqual(rd().length, 1); X.rdClear(); assert.strictEqual(rd().length, 0); assert.strictEqual(saved().recentlyDeletedPatients.length, 0);
// a stale Undo does nothing
assert.strictEqual(X.rdRestore(k), false); assert.strictEqual(ids(), "c");
console.log("test_round_undo_delete: all passed");
