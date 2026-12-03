// Node test for the shell side of "+ Daily Note" (shell.js appendDailyNote). Run from hospitalist-toolkit/: node tests/test_daily_note_append.js
const fs = require("fs"), vm = require("vm"), assert = require("assert"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "..", "shell.js"), "utf8");
const a = src.indexOf("const NB_KEY"), b = src.indexOf('window.addEventListener("message", (e) => { if (e.origin === location.origin && e.data && e.data.type === "HT_APPEND_DAILY_NOTE"');
assert(a > 0 && b > a, "block found");
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
function run(initial, msg, frame) {
  const store = initial == null ? {} : { "rounding-notebook-v1": JSON.stringify(initial) }, toasts = [], clip = [], posted = [];
  const ctx = { localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => (store[k] = v) }, navigator: { clipboard: { writeText: (t) => { clip.push(t); return Promise.resolve(); } } },
    shellToast: (m) => toasts.push(m), location: { origin: "https://x" }, Promise, JSON, String, Date,
    document: { querySelector: () => (frame ? { contentWindow: { postMessage: (m) => posted.push(m) } } : null) } };
  vm.runInNewContext(src.slice(a, b) + "\nthis.appendDailyNote = appendDailyNote;", ctx); ctx.appendDailyNote(msg);
  return { store, toasts, clip, posted, S: store["rounding-notebook-v1"] && JSON.parse(store["rounding-notebook-v1"]) };
}
const base = () => ({ cur: "p1", patients: [{ id: "p1", name: "X", noteDraft: { date: "2026-12-03", text: "S: better\n", course: "" } }, { id: "p2", noteDraft: { text: "other" } }] });
(async () => {
const tick = () => new Promise((res) => setTimeout(res, 5));
let r = run(base(), { text: "TLS – key actions:\n- rasburicase", source: "onc" }, true);
ok(r.S.patients[0].noteDraft.text === "S: better\n\nTLS – key actions:\n- rasburicase\n", "appended after a blank line: " + JSON.stringify(r.S.patients[0].noteDraft.text));
ok(r.S.patients[1].noteDraft.text === "other", "other patient untouched");
ok(r.toasts[0] === "Added to Daily Note" && r.posted.length === 1 && r.posted[0].type === "HT_DAILY_NOTE_APPENDED" && r.posted[0].pid === "p1", "toast + relay to notebook frame");
r = run(r.S, { text: "TLS – key actions:\n- rasburicase" }, true);
ok(r.toasts[0] === "Already in Daily Note" && r.posted.length === 0, "same snippet not added twice");
const e = base(); e.patients[0].noteDraft = undefined; r = run(e, { text: "MASCC risk index: 11 / 26" }, false);
ok(r.S.patients[0].noteDraft.text === "MASCC risk index: 11 / 26\n", "creates the note draft when missing; works with no notebook frame");
r = run({ cur: "zz", patients: [] }, { text: "HAS-BLED: 3" }, true);
await tick();
ok(r.clip[0] === "HAS-BLED: 3" && /clipboard/.test(r.toasts[0]) && r.posted.length === 0, "no patient: clipboard fallback");
r = run(null, { text: "x" }, false); await tick(); ok(/clipboard/.test(r.toasts[0]), "no notebook data at all");
r = run(base(), { text: "   " }, true); ok(r.toasts.length === 0, "empty ignored");
console.log("test_daily_note_append.js: " + n + " checks passed");
})();
