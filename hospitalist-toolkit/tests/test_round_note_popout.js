/* node tests/test_round_note_popout.js - Daily Note pop-out: half-width window size, one window per patient, two-way note sync (notebook <-> pop-out), storage fallback.
   Pure logic from js/note-popout.js, plus the notebook's own notePopOut()/noteChMsg()/save() hook (tools/round/index.html) and the pop-out page code (mountPage) joined by a fake BroadcastChannel. SYNTHETIC patients only. */
const fs = require("fs"), vm = require("vm"), path = require("path"), assert = require("assert");
const root = path.join(__dirname, "..");
const NP = require("../js/note-popout.js"), SOAPmod = require("../js/soap-scaffold.js");
let n = 0; const ok = (name) => { n++; console.log("ok  " + name); };

/* ---------- 1. window size / position ---------- */
const scr = (aw, ah, extra) => Object.assign({ screen: { availWidth: aw, availHeight: ah, availLeft: 0, availTop: 0 } }, extra || {});
assert.deepStrictEqual(NP.size(scr(1920, 1080), "right"), { width: 960, height: 994, left: 960, top: 43 });
assert.deepStrictEqual(NP.size(scr(1920, 1080), "left"), { width: 960, height: 994, left: 0, top: 43 });
[[1920, 1080], [2560, 1400], [1366, 768], [1001, 777]].forEach(([w, h]) => { const s = NP.size(scr(w, h), "left"); assert.strictEqual(s.width, Math.max(480, Math.round(w / 2))); assert.strictEqual(s.height, Math.round(h * 0.92)); });
assert.strictEqual(NP.size(scr(800, 600), "right").width, 480, "never narrower than 480");
assert.deepStrictEqual(NP.size({ innerWidth: 1000, innerHeight: 700 }, "left"), { width: 500, height: 644, left: 0, top: 28 }, "falls back to innerWidth / innerHeight without window.screen");
assert.strictEqual(NP.size({ screen: { availWidth: 0, availHeight: 0 }, innerWidth: 1200, innerHeight: 500 }, "left").width, 600);
assert.deepStrictEqual(NP.size({ screen: { availWidth: 1600, availHeight: 900, availLeft: -1600, availTop: 0 } }, "right"), { width: 800, height: 828, left: -800, top: 36 }, "second monitor to the left (negative availLeft)");
assert.strictEqual(NP.features(NP.size(scr(1920, 1080), "right")), "popup=yes,width=960,height=994,left=960,top=43,resizable=yes,scrollbars=yes");
assert.ok(!/noopener/.test(NP.features(NP.size(scr(1920, 1080), "right"))), "no noopener: the pop-out keeps window.opener");
assert.strictEqual(NP.pickSide(scr(1920, 1080, { screenX: 0, outerWidth: 1920 })), "right", "maximised notebook -> pop-out on the right");
assert.strictEqual(NP.pickSide(scr(1920, 1080, { screenX: 0, outerWidth: 960 })), "right", "notebook on the left half -> right");
assert.strictEqual(NP.pickSide(scr(1920, 1080, { screenX: 960, outerWidth: 960 })), "left", "notebook on the right half -> left");
ok("window size, position and features");

/* ---------- 2. launch: one window per patient ---------- */
{
  const mkWin = (href) => ({ closed: false, focused: 0, location: { href: href || "about:blank" }, focus() { this.focused++; } });
  const opens = [], metrics = scr(1600, 900, { screenX: 0, outerWidth: 1600 }); let next = null;
  const open = (u, name, f) => { opens.push([u, name, f]); return next; };
  const reg = {}, url = "http://x/tools/round/note-popout.html?pid=p1";
  next = mkWin(); let r = NP.launch({ open, metrics, pid: "p1", url, reg });
  assert.strictEqual(r.action, "opened"); assert.strictEqual(opens.length, 1); assert.strictEqual(opens[0][1], "tkNote_p1"); assert.strictEqual(opens[0][2], "popup=yes,width=800,height=828,left=800,top=36,resizable=yes,scrollbars=yes");
  assert.strictEqual(next.location.href, url, "blank window is pointed at the page");
  r = NP.launch({ open, metrics, pid: "p1", url, reg }); assert.strictEqual(r.action, "focused"); assert.strictEqual(opens.length, 1, "second click does not open another window"); assert.strictEqual(next.focused, 1);
  next.closed = true; const w2 = mkWin(); next = w2; r = NP.launch({ open, metrics, pid: "p1", url, reg }); assert.strictEqual(r.action, "opened"); assert.strictEqual(opens.length, 2, "reopens after it was closed");
  const reg2 = {}, existing = mkWin(url); next = existing; r = NP.launch({ open, metrics, pid: "p1", url, reg: reg2 });   // notebook page was reloaded: registry empty, window still open
  assert.strictEqual(r.action, "focused"); assert.strictEqual(existing.location.href, url); assert.strictEqual(existing.focused, 1, "existing named window is focused, not navigated");
  next = mkWin(); NP.launch({ open, metrics, pid: "p2", url, reg }); assert.strictEqual(opens[opens.length - 1][1], "tkNote_p2", "a different patient gets its own window");
  next = null; assert.strictEqual(NP.launch({ open, metrics, pid: "p9", url, reg }).action, "blocked");
  assert.strictEqual(NP.winName("a b/c"), "tkNote_a_b_c");
  ok("launch: opens once per patient, focuses the existing window, reports a blocked pop-up");
}

/* ---------- 3. labels ---------- */
assert.strictEqual(NP.dayLabel("2026-12-09", "2026-12-11"), "Hospital day 3"); assert.strictEqual(NP.dayLabel("2026-12-11", "2026-12-11"), "Hospital day 1"); assert.strictEqual(NP.dayLabel("", "2026-12-11"), "");
assert.strictEqual(NP.contextLine("2026-12-11", "2026-12-11"), "Dec 11, 2026 | Hospital day 1"); assert.strictEqual(NP.contextLine("2026-12-11", ""), "Dec 11, 2026");
ok("date | hospital day line");

/* ---------- 4. notebook-side handling + stored notebook ---------- */
const mkS = () => ({ patients: [{ id: "p1", name: "TEST, A", room: "7B-1", admitDate: "2026-12-09", status: "active", noteDraft: { date: "2026-12-11", text: "old", course: "c0" } }, { id: "p2", name: "OTHER", room: "7B-2", status: "active", noteDraft: { date: "2026-12-11", text: "keep me", course: "" } }], cur: "p2" });
{
  const S = mkS(); let r = NP.mainHandle(S, { type: "edit", pid: "p1", from: "popA", seq: 3, text: "new text", course: "c1" });
  assert.ok(r.changed && S.patients[0].noteDraft.text === "new text" && S.patients[0].noteDraft.course === "c1" && S.patients[1].noteDraft.text === "keep me"); assert.deepStrictEqual(r.reply, { type: "ack", pid: "p1", seq: 3, ok: true });
  r = NP.mainHandle(S, { type: "edit", pid: "p1", from: "popA", seq: 4, text: "new text" }); assert.strictEqual(r.changed, false, "same text: no change"); assert.strictEqual(S.patients[0].noteDraft.course, "c1", "missing field is left alone");
  r = NP.mainHandle(S, { type: "hello", pid: "p1", from: "popA", seq: 0 }); assert.strictEqual(r.reply.type, "state"); assert.strictEqual(r.reply.text, "new text"); assert.strictEqual(r.reply.admitDate, "2026-12-09");
  r = NP.mainHandle(S, { type: "edit", pid: "nope", from: "popA", seq: 1, text: "x" }); assert.deepStrictEqual(r.reply, { type: "ack", pid: "nope", seq: 1, ok: false, reason: "gone" }); assert.strictEqual(r.changed, false);
  assert.ok(NP.mainHandle(S, { type: "bye", pid: "p1", from: "popA" }).bye); assert.strictEqual(NP.mainHandle(S, { type: "edit", pid: "p1", from: "main", text: "echo" }).reply, null, "own messages ignored");
  const mem = new Map([[NP.STORE_KEY, JSON.stringify(mkS())]]), st = { getItem: k => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => mem.set(k, v) };
  assert.ok(NP.writeStore(st, NP.STORE_KEY, "p1", { text: "stored", course: "cc" })); const back = JSON.parse(mem.get(NP.STORE_KEY));
  assert.strictEqual(back.patients[0].noteDraft.text, "stored"); assert.strictEqual(back.patients[0].noteDraft.date, "2026-12-11", "date untouched"); assert.deepStrictEqual(back.patients[1], mkS().patients[1], "other patients untouched"); assert.strictEqual(back.cur, "p2");
  assert.strictEqual(NP.writeStore(st, NP.STORE_KEY, "zzz", { text: "x" }), false); assert.strictEqual(NP.writeStore({ getItem: () => null, setItem() {} }, NP.STORE_KEY, "p1", { text: "x" }), false);
  ok("notebook handling and minimal stored-notebook write");
}

/* ---------- 5. pop-out sync controller, fake timers: ack clears the timer, silence falls back to storage ---------- */
const mkTimers = () => { let t = 0, id = 0, q = []; return { set: (f, ms) => { q.push({ id: ++id, at: t + ms, f }); return id; }, clear: (i) => { q = q.filter(x => x.id !== i); }, tick: (ms) => { t += ms; let r; while ((r = q.filter(x => x.at <= t).sort((a, b) => a.at - b.at)[0])) { q = q.filter(x => x !== r); r.f(); } }, get n() { return q.length; } }; };
{
  const mem = new Map([[NP.STORE_KEY, JSON.stringify(mkS())]]), st = { getItem: k => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => mem.set(k, v) }, T = mkTimers(), sent = [], stat = [];
  const sy = NP.createSync({ id: "popA", pid: "p1", storage: st, post: m => sent.push(m), setTimeout: T.set, clearTimeout: T.clear, text: "old", course: "c0" }); sy.onStatus(s => stat.push(s));
  sy.edit({ text: "abc" }); assert.strictEqual(sent.length, 1); assert.deepStrictEqual([sent[0].type, sent[0].seq, sent[0].text, sent[0].from], ["edit", 1, "abc", "popA"]); assert.strictEqual(sy.pendingCount, 1);
  sy.onMessage({ type: "ack", pid: "p1", to: "popA", from: "main", seq: 1, ok: true }); assert.strictEqual(sy.pendingCount, 0); assert.strictEqual(T.n, 0, "ack cancels the fallback timer"); assert.strictEqual(sy.status, "synced");
  T.tick(5000); assert.strictEqual(JSON.parse(mem.get(NP.STORE_KEY)).patients[0].noteDraft.text, "old", "acknowledged edit is not written to storage by the pop-out");
  sy.onMessage({ type: "ack", pid: "p1", to: "someoneElse", from: "main", seq: 9, ok: true }); sy.edit({ text: "abcd" }); sy.onMessage({ type: "ack", pid: "p1", to: "popB", from: "main", seq: 2, ok: true }); assert.strictEqual(sy.pendingCount, 1, "acks for other windows are ignored");
  T.tick(NP.ACK_MS); assert.strictEqual(JSON.parse(mem.get(NP.STORE_KEY)).patients[0].noteDraft.text, "abcd", "no answer: the pop-out saves into the stored notebook"); assert.strictEqual(sy.status, "local"); assert.strictEqual(sy.pendingCount, 0);
  sy.edit({ text: "abcde" }); assert.strictEqual(sy.flush(), true); assert.strictEqual(JSON.parse(mem.get(NP.STORE_KEY)).patients[0].noteDraft.text, "abcde", "closing with an unacknowledged edit saves it at once"); assert.strictEqual(sy.flush(), false, "nothing pending: nothing written");
  const got = []; sy.onRemote(s => got.push(s.text)); sy.onMessage({ type: "edit", pid: "p1", from: "main", text: "from notebook", course: "c9", date: "2026-12-11" }); assert.deepStrictEqual(got, ["from notebook"]); assert.strictEqual(sy.state.course, "c9");
  sy.onMessage({ type: "edit", pid: "p2", from: "main", text: "other patient" }); assert.deepStrictEqual(got, ["from notebook"], "other patients ignored");
  sy.onMessage({ type: "ack", pid: "p1", to: "popA", from: "main", seq: 99, ok: false, reason: "gone" }); assert.strictEqual(sy.status, "gone");
  const noCh = NP.createSync({ id: "popC", pid: "p1", storage: st, post: null, setTimeout: T.set, clearTimeout: T.clear }); noCh.edit({ text: "direct" }); assert.strictEqual(JSON.parse(mem.get(NP.STORE_KEY)).patients[0].noteDraft.text, "direct", "no BroadcastChannel: straight to storage");
  ok("sync controller: ack, silent-notebook fallback, flush on close, remote edits");
}

/* ---------- 6. end to end: the notebook page script <-> the pop-out page, over a fake BroadcastChannel ---------- */
const html = fs.readFileSync(path.join(root, "tools/round/index.html"), "utf8");
const scripts = [...html.matchAll(/<script(?![^>]*src)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const srcs = [...html.matchAll(/<script[^>]*src="\.\.\/\.\.\/(js\/[^"?]+)/g)].map(m => m[1]);
const stub = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => "" : (k === "length" ? 0 : (k === "then" ? undefined : stub())), apply: () => stub(), set: () => true, construct: () => stub() });
const store = new Map(), localStorage = { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
const members = [], queue = [];
class FakeBC { constructor(name) { this.name = name; this.onmessage = null; members.push(this); } postMessage(m) { const c = JSON.parse(JSON.stringify(m)); members.forEach(o => { if (o !== this && o.name === this.name) queue.push(() => o.onmessage && o.onmessage({ data: c })); }); } }
const pump = () => { let g = 0; while (queue.length && g++ < 1000) queue.shift()(); };
const mainTA = { value: "", selectionStart: 0, selectionEnd: 0, setSelectionRange() {}, events: [], dispatchEvent(e) { this.events.push(e && e.type); } }, mainCourse = { value: "", selectionStart: 0, selectionEnd: 0, setSelectionRange() {}, dispatchEvent() {} };
const els = {}, el = () => { const o = { innerHTML: "" }; return new Proxy(o, { get: (t, k) => k in t ? t[k] : stub(), set: (t, k, v) => (t[k] = v, true) }); };
const doc = new Proxy({}, { get: (t, k) => k === "getElementById" ? (id => (els[id] = els[id] || el())) : k === "querySelector" ? (sel => sel === '[data-b="noteDraft.text"]' ? mainTA : sel === '[data-b="noteDraft.course"]' ? mainCourse : null) : stub() });
const opened = []; let popWin = null;
const ctx = { console, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, document: doc, navigator: stub(), location: { href: "http://h/hospitalist-toolkit/tools/round/index.html", search: "?v=20261211j", hash: "", pathname: "/hospitalist-toolkit/tools/round/index.html" }, history: stub(),
  localStorage, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, fetch: () => Promise.reject(new Error("x")), addEventListener() {}, Promise, JSON, Math, Date, RegExp, Array, Object, String, Number, Set, Map, Error, URL, URLSearchParams, parseFloat, parseInt, isNaN,
  encodeURIComponent, decodeURIComponent, Intl, Symbol, Blob: function () {}, FileReader: function () {}, Image: function () {}, XMLHttpRequest: function () {}, requestAnimationFrame: () => 0, confirm: () => true, alert() {}, prompt: () => "", Event: function (t) { this.type = t; },
  BroadcastChannel: FakeBC, screen: { availWidth: 1600, availHeight: 900, availLeft: 0, availTop: 0 }, screenX: 0, outerWidth: 1600, innerWidth: 1500, innerHeight: 800,
  open: (u, name, f) => { opened.push([u, name, f]); if (popWin && !popWin.closed) return popWin; popWin = { closed: false, focused: 0, location: { href: u || "about:blank" }, focus() { this.focused++; } }; return popWin; } };
ctx.window = ctx; ctx.self = ctx; ctx.parent = ctx; ctx.top = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
srcs.forEach(f => { try { vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), ctx, { filename: f }); } catch (e) {} });
vm.runInContext(scripts.join("\n;\n") + "\n;globalThis.__x={notePopOut,noteChMsg,notePopSync,template,save,get S(){return S},KEY,NOTE_PRES,NOTE_POPS};", ctx, { filename: "round" });
const X = ctx.__x, toasts = []; vm.runInContext("toast=function(m){globalThis.__toast(m);};", ctx); ctx.__toast = m => toasts.push(m);
assert.ok(ctx.NotePop && ctx.NotePop.mountPage, "notebook loads js/note-popout.js");
const t1 = Object.assign(X.template(), { id: "p1", name: "TEST, A", room: "7B-1", admitDate: "2026-12-09", status: "active" }); t1.noteDraft = { date: "2026-12-11", text: "# AKI:\n  S: \n  O: \n  A: \n  P: \n- fluids", course: "AKI day 2" };
X.S.patients = [t1]; X.S.cur = "p1"; X.save();

// open
X.notePopOut(); assert.strictEqual(opened.length, 1); assert.ok(/note-popout\.html\?pid=p1&v=20261211j$/.test(opened[0][0]), opened[0][0]); assert.strictEqual(opened[0][1], "hospitalist_daily_note_popout");
assert.strictEqual(opened[0][2], "popup=yes,width=672,height=660,left=896,top=208,resizable=yes,scrollbars=yes", "42% x 65% of the 1600x900 screen, bottom-right with a 32px margin"); assert.ok(!/noopener/.test(opened[0][2]));
X.notePopOut(); assert.strictEqual(popWin.focused, 1); assert.strictEqual(opened.length, 1, "second Pop out focuses the existing window");
// the pop-out page, mounted on the same storage and channel
const T = mkTimers(), pe = {}, mk = () => ({ value: "", textContent: "", disabled: false, classList: { add() {} }, selectionStart: 0, selectionEnd: 0, setSelectionRange() {}, select() {}, h: {}, addEventListener(t, f) { (this.h[t] = this.h[t] || []).push(f); }, fire(t) { (this.h[t] || []).forEach(f => f({})); } });
["who", "ctx", "st", "note", "course", "copy", "save", "close"].forEach(i => pe[i] = mk()); let copied = null, winClosed = false; const winH = {};
const pwin = { document: { getElementById: i => pe[i], title: "", addEventListener() {}, visibilityState: "visible" }, location: { search: new URL(popWin.location.href).search }, URLSearchParams, localStorage, BroadcastChannel: FakeBC, setTimeout: T.set, clearTimeout: T.clear,
  addEventListener: (t, f) => { winH[t] = f; }, navigator: { clipboard: { writeText: v => { copied = v; return Promise.resolve(); } } }, SOAP: SOAPmod, close() { winClosed = true; } };
const page = NP.mountPage(pwin); pump();
assert.strictEqual(pe.who.textContent, "7B-1 · TEST, A"); assert.strictEqual(pe.ctx.textContent, "Dec 11, 2026 | Hospital day 3"); assert.strictEqual(pe.note.value, t1.noteDraft.text); assert.strictEqual(pe.course.value, "AKI day 2");
assert.strictEqual(pe.st.textContent, "Saved · in sync with the notebook", "hello answered by the notebook");
// pop-out -> notebook
pe.note.value = t1.noteDraft.text + "\n- recheck Cr in AM"; pe.note.fire("input"); T.tick(120); pump();
assert.strictEqual(X.S.patients[0].noteDraft.text, "# AKI:\n  S: \n  O: \n  A: \n  P: \n- fluids\n- recheck Cr in AM", "notebook state updated"); assert.strictEqual(JSON.parse(store.get(X.KEY)).patients[0].noteDraft.text, X.S.patients[0].noteDraft.text, "and saved");
assert.strictEqual(mainTA.value, X.S.patients[0].noteDraft.text, "visible editor in the notebook shows it"); assert.ok(mainTA.events.includes("input"), "usual input handlers run");
assert.strictEqual(page.sync.pendingCount, 0); assert.strictEqual(T.n, 0); assert.strictEqual(pe.st.textContent, "Saved · in sync with the notebook");
pe.course.value = "AKI day 2, improving"; pe.course.fire("input"); T.tick(120); pump(); assert.strictEqual(X.S.patients[0].noteDraft.course, "AKI day 2, improving");
// notebook -> pop-out (typing, or any code path that ends in save())
X.S.patients[0].noteDraft.text += "\n- from the notebook window"; X.save(); pump();
assert.strictEqual(pe.note.value, X.S.patients[0].noteDraft.text, "notebook edit reaches the pop-out"); assert.strictEqual(page.sync.pendingCount, 0);
const nSent = members.length; X.save(); pump(); assert.strictEqual(pe.note.value, X.S.patients[0].noteDraft.text, "unchanged save: nothing new sent");
X.S.patients[0].noteDraft.date = "2026-12-12"; X.save(); pump(); assert.strictEqual(pe.ctx.textContent, "Dec 12, 2026 | Hospital day 4", "date change shows in the header");
// switching patients in the notebook never loses or redirects the pop-out
const t2 = Object.assign(X.template(), { id: "p2", name: "OTHER", room: "7B-2", status: "active" }); X.S.patients.push(t2); X.S.cur = "p2"; X.save();
pe.note.value = "typed after the notebook switched patients"; pe.note.fire("input"); T.tick(120); pump();
assert.strictEqual(X.S.patients[0].noteDraft.text, "typed after the notebook switched patients"); assert.strictEqual(t2.noteDraft.text || "", "", "other patient untouched");
// copy / save actions: plain text
pe.note.value = "# AKI:\n  S: \n  O: \n  A: \n  P: \n- b\n\n"; pe.copy.fire("click"); assert.strictEqual(copied, "# AKI:\n- b", "copy leaves out empty S/O/A/P lines, no Markdown added");
pe.note.value = "# AKI:\n  A: my own assessment\n"; pe.copy.fire("click"); assert.strictEqual(copied, "# AKI:\n  A: my own assessment", "typed A: kept");
pe.note.value = "final words"; pe.note.fire("input"); pe.save.fire("click"); assert.strictEqual(pe.st.textContent, "Saving…"); assert.strictEqual(page.sync.pendingCount, 1); pump(); assert.strictEqual(X.S.patients[0].noteDraft.text, "final words", "Save now sends the pending edit immediately"); assert.strictEqual(pe.st.textContent, "Saved · in sync with the notebook", "and the notebook's acknowledgement is shown");
assert.ok(JSON.parse(store.get(X.KEY)).patients[0].noteDraft.text === "final words" && T.n === 0, "saved by the notebook window, no storage fallback needed");
pe.save.fire("click"); assert.strictEqual(pe.st.textContent, "Saved", "nothing pending: just confirms"); pump(); assert.strictEqual(pe.st.textContent, "Saved · in sync with the notebook");
// closing the pop-out while the notebook window is gone: edit is not lost
pe.note.value = "written while the notebook window was closed"; pe.note.fire("input"); winH.pagehide();   // flush with no ack yet
assert.strictEqual(JSON.parse(store.get(X.KEY)).patients[0].noteDraft.text, "written while the notebook window was closed", "unacknowledged edit saved to storage on close");
pump(); assert.ok(!X.NOTE_PRES.p1, "bye removes the presence"); X.NOTE_PRES.p1 = 1;
// patient removed in the notebook
X.S.patients = X.S.patients.filter(p => p.id !== "p1"); pe.note.value = "x"; pe.note.fire("input"); T.tick(120); pump(); assert.strictEqual(page.sync.status, "gone"); assert.ok(/no longer in the notebook/.test(pe.st.textContent));
// page for an unknown patient
const pe2 = {}; ["who", "ctx", "st", "note", "course", "copy", "save", "close"].forEach(i => pe2[i] = mk()); assert.strictEqual(NP.mountPage(Object.assign({}, pwin, { document: { getElementById: i => pe2[i], addEventListener() {} }, location: { search: "?pid=zzz" } })), null); assert.ok(/not in the Rounding notebook/.test(pe2.st.textContent) && pe2.note.disabled);
ok("end to end: open, sync both ways, patient switch, copy / save, close, removed patient");

/* ---------- 7. wiring ---------- */
const i1 = html.indexOf('id="noteDate"'), btn = html.indexOf('id="notePopBtn"'), dateLbl = html.indexOf("Date ${B('noteDraft.date'");
assert.ok(dateLbl > 0 && btn > dateLbl && btn - dateLbl < 400, "Pop out button sits right after the Date field in the Daily note header"); assert.ok(/aria-label="Pop out the Daily Note[^"]*"/.test(html) && /id="notePopBtn"[^>]*title="[^"]+"/.test(html));
assert.ok(/<script src="\.\.\/\.\.\/js\/note-popout\.js\?v=\w+"><\/script>/.test(html), "script tag");
const blk = html.slice(html.indexOf("function notePopOut(auto)"), html.indexOf("function noteChInit()")); assert.ok(blk.includes("NotePop.launchShared(") && !/noopener/.test(blk), "launched through NotePop.launch, no noopener");
const page_ = fs.readFileSync(path.join(root, "tools/round/note-popout.html"), "utf8"); assert.ok(/note-popout\.js/.test(page_) && /soap-scaffold\.js/.test(page_) && /mountPage\(window\)/.test(page_) && /id="note"/.test(page_) && /id="course"/.test(page_));
ok("button, script tag and pop-out page wired");
console.log("test_round_note_popout: all " + n + " groups passed");
