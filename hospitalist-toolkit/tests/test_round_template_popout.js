// node tests/test_round_template_popout.js - template pop-out "Insert into Note": patient check, edited text, note editor closed
const assert = require("assert"), fs = require("fs"), path = require("path");
const html = fs.readFileSync(path.join(__dirname, "../tools/round/index.html"), "utf8");
const src = html.slice(html.indexOf("async function tplPopInsert("), html.indexOf("window.addEventListener('message',e=>{if(e.origin!==location.origin||!e.data||e.data.type!=='HT_TPL_INSERT'"));
let p = { id: "a", noteDraft: { text: "typed" } }, saved = 0, editor = null;
const tpl = { id: "cap", title: "CAP", keywords: ["cap"], body: "- stock [__]" }, sent = [];
const run = new Function("curP", "tplAll", "document", "tplInsert", "tplBodyFor", "tplPlace", "todayStr", "save", "toast", "tplLabel", "tplFillNote", "window", src + "; return tplPopInsert;")(
  () => p, () => [tpl], { querySelector: () => editor }, async (id, t) => { sent.push(t); return true; }, async (t) => ({ body: t.body }),
  (v, t) => ({ pos: v.length, end: v.length, ins: "\n" + t.body }), () => "2026-01-01", () => saved++, () => {}, (t) => t.title, () => "", {});
(async () => {
  assert.strictEqual((await run({ pid: "b", id: "cap", body: "x" })).ok, false);
  assert.strictEqual((await run({ pid: "a", id: "cap", body: "  " })).ok, false);
  assert(p.noteDraft.text === "typed" && !saved, "nothing written for another patient or empty text");
  assert((await run({ pid: "a", id: "cap", body: "- edited" })).ok);
  assert(p.noteDraft.text === "typed\n- edited" && saved === 1, "editor closed: added to the draft");
  editor = {};
  assert((await run({ pid: "a", id: "cap", body: "- stock [__]" })).ok);
  assert(sent[0] === tpl, "open editor uses tplInsert; unedited text keeps the stock template");
  console.log("ok: template pop-out insert");
})().catch((e) => { console.error(e); process.exit(1); });
