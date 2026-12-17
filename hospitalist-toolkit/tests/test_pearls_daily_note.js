// My Pearls "Copy into Daily Note": plain-text line, shell reply protocol, clipboard fallback. Run: node tests/test_pearls_daily_note.js
const fs = require("fs"), vm = require("vm"), path = require("path");
let bad = 0; const ok = (n, c, x) => { console.log((c ? "ok   " : "FAIL ") + n); if (!c) { bad++; if (x !== undefined) console.log("     ", JSON.stringify(x)); } };
const ui = fs.readFileSync(path.join(__dirname, "..", "js", "my-pearls-ui.js"), "utf8"), shell = fs.readFileSync(path.join(__dirname, "..", "shell.js"), "utf8"), MP = require("../js/my-pearls.js");
ok("button labels", /Copy into Daily Note<\/button>/.test(ui) && /Copy Visible into Daily Note<\/button>/.test(ui) && /Added to Daily Note \\u2713/.test(ui) && /No active Daily Note open \\u2014 copied to clipboard/.test(ui));
ok("pop-out page exists and loads the same UI", /my-pearls-ui\.js/.test(fs.readFileSync(path.join(__dirname, "..", "tools", "mypearls", "pearls-popout.html"), "utf8")));
const line = MP.toPlain({ targetLabel: "Heart failure", text: "## **Check** `K` first\n- then Mg" });
ok("plain text, no markdown", line === "[Heart failure] Check K first\nthen Mg" && !/[*#`]/.test(line), line);
ok("empty label omitted", MP.toPlain({ targetLabel: "", text: "Hold ACEi in AKI" }) === "Hold ACEi in AKI");
const a = shell.indexOf("const NB_KEY"), b = shell.indexOf('window.addEventListener("message", (e) => { if (e.origin === location.origin && e.data && e.data.type === "HT_APPEND_DAILY_NOTE"');
function run(S, msg) { const store = S ? { "rounding-notebook-v1": JSON.stringify(S) } : {}, clip = [], t = [];
  const ctx = { localStorage: { getItem: (k) => store[k] || null, setItem: (k, v) => (store[k] = v) }, navigator: { clipboard: { writeText: (x) => { clip.push(x); return Promise.resolve(); } } }, shellToast: (m) => t.push(m), location: { origin: "x" }, Promise, JSON, String, Date, document: { querySelector: () => null } };
  vm.runInNewContext(shell.slice(a, b) + "\nthis.f = appendDailyNote;", ctx); const st = ctx.f(msg); return { st, clip, t, S: store["rounding-notebook-v1"] && JSON.parse(store["rounding-notebook-v1"]) }; }
let r = run({ cur: "p1", patients: [{ id: "p1", noteDraft: { text: "S: ok\n" } }] }, { text: "[CHF] Weigh daily", reqId: "r1" });
ok("added + saved", r.st === "added" && /\[CHF\] Weigh daily/.test(r.S.patients[0].noteDraft.text), r);
r = run({ cur: "zz", patients: [] }, { text: "x", reqId: "r2" });
ok("no patient with reqId: status only, sender copies", r.st === "nopatient" && !r.clip.length && !r.t.length, r);
console.log(bad ? bad + " FAILED" : "all passed"); process.exit(bad ? 1 : 0);
