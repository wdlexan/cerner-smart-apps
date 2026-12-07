/* node tests/test_round_test_checkoff_note.js - ticking a Suggested test / Tests-to-review row echoes one line into today's Daily note draft */
const fs = require("fs"), assert = require("assert");
const s = fs.readFileSync(__dirname + "/../tools/round/index.html", "utf8");
const a = s.indexOf("function dnTestLine("), b = s.indexOf("/* ---- end Daily-note echo of test check-offs ---- */");
assert(a > 0 && b > a, "helper block present");
let TA = null, CUR = null;   // fake live textarea / current patient
const make = new Function("document", "curP", "todayStr", s.slice(a, b) + "; return {dnTestSync,dnTestLine};");
const { dnTestSync } = make({ querySelector: () => TA }, () => CUR, () => "2026-12-06");
let n = 0; const t = (name, fn) => { fn(); n++; console.log("ok -", name); };
const mk = text => ({ id: "p1", noteDraft: { date: "2026-12-06", text, course: "" } });
const reload = p => JSON.parse(JSON.stringify(p));   // what localStorage keeps

t("hooks are wired (tsTick, tsBulk, tkTick)", () => {
  assert(/function tsTick\([^)]*\)\{[^\n]*dnTestSync\(p,'ordered',it\.name,r==='added'\)/.test(s));
  assert(/const x=tsApply\(p,it,on\);if\(x==='added'\|\|x==='removed'\)dnTestSync\(p,'ordered'/.test(s));
  assert(/dnTestSync\(p,'reviewed',x\.test,on\);save\(\);renderMain\(\);/.test(s)); });
t("tick appends under existing note; survives reload; no duplicate on re-tick / re-render", () => {
  const p = mk("# Pneumonia: continue abx\nT 37.1, HR 80\n"); CUR = null; TA = null;
  assert.strictEqual(dnTestSync(p, "ordered", "TTE", true), "added");
  assert.strictEqual(dnTestSync(p, "ordered", "TTE", true), "");
  assert.strictEqual(dnTestSync(p, "ordered", "Blood cultures x 2 sets", true), "added");
  const q = reload(p);
  assert.strictEqual(q.noteDraft.text, "# Pneumonia: continue abx\nT 37.1, HR 80\n\n- Test ordered: TTE, Blood cultures x 2 sets\n");
  assert.strictEqual(dnTestSync(q, "ordered", "TTE", true), ""); });
t("empty draft", () => { const p = mk(""); dnTestSync(p, "ordered", "Repeat electrolytes q6h", true); assert.strictEqual(p.noteDraft.text, "- Test ordered: Repeat electrolytes q6h\n"); });
t("rapid toggling ends clean (tick, untick, tick, untick)", () => {
  const p = mk("Plan: monitor.\n"); for (let i = 0; i < 4; i++) dnTestSync(p, "ordered", "TTE", i % 2 === 0);
  assert.strictEqual(p.noteDraft.text, "Plan: monitor.\n"); });
t("untick removes only the exact auto line; keeps neighbours and typed text", () => {
  const p = mk("Plan: monitor.\n"); dnTestSync(p, "ordered", "TTE", true); dnTestSync(p, "ordered", "ECG", true);
  p.noteDraft.text += "Typed after: call cardiology.\n";
  assert.strictEqual(dnTestSync(p, "ordered", "TTE", false), "removed");
  assert.strictEqual(p.noteDraft.text, "Plan: monitor.\n\n- Test ordered: ECG\nTyped after: call cardiology.\n"); });
t("edited auto line or already-saved note is never touched on untick", () => {
  const p = mk("x\n"); dnTestSync(p, "ordered", "TTE", true); p.noteDraft.text = p.noteDraft.text.replace("TTE", "TTE (booked Mon)");
  const before = p.noteDraft.text; assert.strictEqual(dnTestSync(p, "ordered", "TTE", false), ""); assert.strictEqual(p.noteDraft.text, before);
  const fresh = mk(""); assert.strictEqual(dnTestSync(fresh, "ordered", "TTE", false), ""); assert.strictEqual(fresh.noteDraft.text, ""); });
t("reviewed lines group with ordered lines, are separate, and dedupe", () => {
  const p = mk("Note.\n"); dnTestSync(p, "ordered", "TTE", true); dnTestSync(p, "reviewed", "TTE", true); dnTestSync(p, "reviewed", "TTE", true);
  assert.strictEqual(p.noteDraft.text, "Note.\n\n- Test ordered: TTE\n- Test reviewed: TTE\n"); });
t("live editor box is updated and wins over the stored draft", () => {
  const p = mk("stale"); CUR = p; TA = { isConnected: true, value: "Typed live, unsaved.", scrollTop: 0, scrollHeight: 99 };
  dnTestSync(p, "ordered", "ECG", true);
  assert.strictEqual(TA.value, "Typed live, unsaved.\n\n- Test ordered: ECG\n"); assert.strictEqual(p.noteDraft.text, TA.value); assert.strictEqual(TA.scrollTop, 99);
  dnTestSync(p, "ordered", "ECG", false); assert.strictEqual(TA.value, "Typed live, unsaved.\n"); TA = null; CUR = null; });
t("blank or odd test names are ignored / whitespace collapsed", () => {
  const p = mk("a\n"); assert.strictEqual(dnTestSync(p, "ordered", "  ", true), ""); dnTestSync(p, "ordered", "Repeat   K+\n in 1–2 h", true);
  assert(p.noteDraft.text.endsWith("- Test ordered: Repeat K+ in 1–2 h\n")); });
t("3 ticks -> ONE merged line; unticks remove just that name; empty line disappears; survives reload", () => {
  const p = mk("Plan.\n"); ["Repeat Cr / K+", "Repeat lactate in 2 h", "Blood cultures ×2 (prior to abx)"].forEach(x => dnTestSync(p, "ordered", x, true));
  const one = x => x.noteDraft.text.split("\n").filter(l => /Test ordered:/.test(l));
  assert.deepStrictEqual(one(reload(p)), ["- Test ordered: Repeat Cr / K+, Repeat lactate in 2 h, Blood cultures ×2 (prior to abx)"]);
  assert.strictEqual(dnTestSync(p, "ordered", "Repeat lactate in 2 h", false), "removed");
  assert.deepStrictEqual(one(p), ["- Test ordered: Repeat Cr / K+, Blood cultures ×2 (prior to abx)"]);
  dnTestSync(p, "ordered", "Repeat Cr / K+", false); dnTestSync(p, "ordered", "Blood cultures ×2 (prior to abx)", false);
  assert.strictEqual(p.noteDraft.text, "Plan.\n"); });
t("pre-existing separate lines are merged into one (position of the first), typed text kept", () => {
  const p = mk("A\n\n- Test ordered: TTE\n- Test ordered: ECG\nTyped.\n- Test ordered: Repeat Cr / K+\n");
  assert.strictEqual(dnTestSync(p, "ordered", "Blood cultures x 2", true), "added");
  assert.strictEqual(p.noteDraft.text, "A\n\n- Test ordered: TTE, ECG, Repeat Cr / K+, Blood cultures x 2\nTyped.\n");
  const q = mk("A\n- Test ordered: TTE\n- Test ordered: ECG\n"); assert.strictEqual(dnTestSync(q, "ordered", "TTE", true), "");
  assert.strictEqual(q.noteDraft.text, "A\n- Test ordered: TTE, ECG\n"); });
t("test names that contain commas are removed whole", () => {
  const p = mk(""); dnTestSync(p, "ordered", "CT head, non-contrast", true); dnTestSync(p, "ordered", "ECG", true);
  assert.strictEqual(p.noteDraft.text, "- Test ordered: CT head, non-contrast, ECG\n");
  dnTestSync(p, "ordered", "CT head, non-contrast", false); assert.strictEqual(p.noteDraft.text, "- Test ordered: ECG\n"); });
console.log(n + " groups passed");
