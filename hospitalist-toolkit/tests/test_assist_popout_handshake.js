/* node tests/test_assist_popout_handshake.js - Warnings window: never blank, handshake (channel + window.opener + saved snapshot), error shown in the window, files in the offline bundle. SYNTHETIC data. */
const fs = require("fs"), path = require("path"), assert = require("assert"), AP = require("../js/assist-popout.js");
let n = 0; const ok = (m) => { n++; console.log("ok  " + m); };
const mkEl = (tag) => { let tc = ""; const e = { tag, className: "", children: [], get textContent() { return tc; }, set textContent(v) { tc = v; if (v === "") e.children = []; }, attrs: {}, handlers: {}, style: {}, scrollTop: 0, setAttribute(k, v) { e.attrs[k] = v; }, appendChild(c) { e.children.push(c); return c; }, addEventListener(t, f) { e.handlers[t] = f; } }; return e; };
const flat = (e) => [e].concat(...e.children.map(flat)), txt = (e) => flat(e).map((x) => x.textContent).join("|");
function page(opts) {
  opts = opts || {}; const ids = {}; ["st", "who", "mode", "list", "close"].forEach((i) => (ids[i] = mkEl("div")));
  const posted = [], opener = [], ls = {}, ev = {};
  class BC { constructor() { BC.i = this; } postMessage(m) { posted.push(m); } }
  const win = { document: { getElementById: (i) => ids[i], createElement: mkEl, title: "" }, BroadcastChannel: BC, opener: { postMessage: (m) => opener.push(m) }, localStorage: { getItem: (k) => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); } },
    addEventListener: (t, f) => { ev[t] = f; }, close() {}, setInterval: () => 1, clearInterval() {}, console: { error() {} }, CS: require("../js/collapse-state.js") };
  if (opts.snap) ls[AP.SNAP_KEY] = JSON.stringify(opts.snap);
  const api = AP.mountPage(win); return { ids, posted, opener, ev, api, BC };
}
const snap = { type: "snap", from: "main", on: true, level: 3, pid: "p1", name: "Test, Pat", room: "4A", empty: false, warnings: [{ key: "dw:x", kind: "Decline Watch", title: "Hypotension", sev: "high", detail: "d", action: "a", line: "- l" }], templates: [] };
{ const p = page(); assert.ok(/Warnings/.test(p.ids.who.textContent) && /Loading warnings/.test(p.ids.st.textContent), "header + fallback while waiting"); ok("opens with a header and a 'Loading warnings…' message, not blank"); }
{ const p = page(); assert.ok(p.posted.some((m) => m.type === "hello") && p.opener.some((m) => m.tkAssist === "hello")); ok("handshake: hello on the BroadcastChannel and through window.opener.postMessage"); }
{ const p = page({ snap }); assert.ok(/Test, Pat/.test(p.ids.who.textContent) && /Hypotension/.test(txt(p.ids.list))); ok("a snapshot saved before the window existed is shown at once"); }
{ const p = page(); p.ev.message({ data: snap }); assert.ok(/Hypotension/.test(txt(p.ids.list)) && /4A/.test(p.ids.who.textContent)); ok("a snapshot sent after the window mounted (postMessage) renders"); }
{ const p = page(); p.BC.i.onmessage({ data: snap }); assert.ok(/Hypotension/.test(txt(p.ids.list))); ok("a snapshot on the BroadcastChannel renders"); }
{ const p = page(); p.ev.storage({ key: AP.SNAP_KEY, newValue: JSON.stringify(snap) }); assert.ok(/Hypotension/.test(txt(p.ids.list))); ok("a snapshot written to localStorage (storage event) renders"); }
{ const p = page(); p.ev.message({ data: Object.assign({}, snap, { warnings: [null], templates: [] }) }); assert.ok(/error/i.test(p.ids.st.textContent) && flat(p.ids.list).some((e) => e.tag === "pre")); ok("a render error is shown inside the window (message + stack), not a blank page"); }
{ const p = page(); p.ev.message({ data: Object.assign({}, snap, { warnings: [], templates: [], empty: true }) }); assert.ok(/Nothing to flag/.test(p.ids.st.textContent)); ok("no warnings: clear 'Nothing to flag' message"); }
{ const st = {}; const mem = { getItem: (k) => st[k] || null, setItem: (k, v) => { st[k] = v; } }; const got = []; AP.publish(snap, { win: { closed: false, postMessage: (m) => got.push(m) } }, mem); assert.ok(got.length === 1 && AP.readSnap(mem).pid === "p1"); ok("publish(): saved snapshot + direct postMessage to the window"); }
{ const root = path.join(__dirname, ".."), pf = fs.readFileSync(path.join(root, "pocket-files.js"), "utf8"), html = fs.readFileSync(path.join(root, "tools/round/assist-popout.html"), "utf8");
  ["tools/round/assist-popout.html", "js/assist-popout.js", "js/collapse-state.js", "js/note-popout.js"].forEach((f) => { assert.ok(fs.existsSync(path.join(root, f)), f); assert.ok(pf.indexOf('"' + f + '"') >= 0, f + " in pocket-files.js"); });
  assert.ok(/Loading warnings/.test(html) && /collapse-state\.js/.test(html) && /new URL\('assist-popout\.html'/.test(fs.readFileSync(path.join(root, "tools/round/index.html"), "utf8"))); ok("target page exists, is in pocket-files.js, and has static fallback text"); }
console.log(n + " checks passed");
