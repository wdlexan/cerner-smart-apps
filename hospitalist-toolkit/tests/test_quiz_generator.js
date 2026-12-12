const assert = require("assert"), fs = require("fs"), path = require("path");
const store = {}; global.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
const QG = require("../js/quiz-generator.js"), T = require("../js/clinical-pearls.js");
const core = require("../../data/quiz_core_bank.json"), daily = require("../../data/daily_pearls.json");
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
// core bank: the 8 Time-Out biases match diagnostic-timeout.js
const DTO = require("../js/diagnostic-timeout.js");
ok(core.biases.length === 8 && core.biases.map((b) => b.name).join() === DTO.BIASES.map((b) => b.name).join(), "8 biases, same names / order as the Time-Out");
core.biases.forEach((b) => ok(b.options.length === 4 && b.options[b.correctIndex] === b.name && b.sourceType === "cognitive_bias", "bias question " + b.id));
// bank: every question has 4 distinct options and a valid answer
T._reset(); const bank = QG.buildBank({ pearls: T.getAllPearls(), daily, core });
ok(bank.filter((q) => q.type === "pearl").length === T.getAllPearls().length && bank.filter((q) => q.type === "bias").length === 8 && bank.filter((q) => q.type === "daily").length === daily.length, "bank counts");
bank.forEach((q) => ok(q.options.length === 4 && new Set(q.options).size === 4 && q.correctIndex >= 0 && q.correctIndex < 4 && q.stem, "valid question " + q.id));
ok(JSON.stringify(QG.buildBank({ pearls: T.getAllPearls(), daily, core })) === JSON.stringify(bank), "generation is deterministic");
const d = bank.find((q) => q.type === "daily"); ok(d.tag === "Daily Draft" && d.sourceType === "daily_update" && d.draft, "daily items tagged Daily Draft / daily_update");
// pearl with its own quiz object is used as written; a malformed one is ignored
const custom = { id: "c1", title: "T", category: "X", triggerGroups: [["aaa"], ["bbb"]], pearl: "p", action: "a", quiz: { stem: "S?", options: ["1", "2", "3", "4"], correctIndex: 3, rationale: "R", sourceType: "custom" } };
const cq = QG.forPearl(custom, [custom]); ok(cq.stem === "S?" && cq.correctIndex === 3 && cq.generated === false && cq.sourceType === "custom", "explicit quiz kept");
ok(QG.forPearl(Object.assign({}, custom, { quiz: { stem: "S", options: ["1", "2"], correctIndex: 0 } }), [custom]).generated === true, "malformed quiz falls back to a generated vignette");
ok(QG.forPearl(custom, [custom]).options.length === 4, "a lone pearl still gets 4 options");
const sv = T.savePearl({ title: "Q", triggers: "x1 + y1", pearl: "p", action: "a", quiz: custom.quiz }); ok(sv.ok && T.getAllPearls().find((p) => p.id === sv.pearl.id).quiz.correctIndex === 3, "TKClinicalPearls keeps the quiz object");
// spaced repetition + localStorage tk_quiz_progress_v1
const prog = QG.loadProgress(); const id = bank[0].id;
ok(QG.isDue(prog, id, "2026-12-12"), "unseen is due");
QG.record(prog, id, true, "2026-12-12"); QG.saveProgress(prog);
ok(JSON.parse(store.tk_quiz_progress_v1).items[id].due === "2026-12-13", "first right answer -> due tomorrow, saved under tk_quiz_progress_v1");
QG.record(prog, id, true, "2026-12-13"); ok(prog.items[id].due === "2026-12-16", "second right -> 3 days");
QG.record(prog, id, false, "2026-12-16"); ok(prog.items[id].box === 1 && prog.items[id].due === "2026-12-17", "wrong answer resets to box 1");
ok(!QG.filterBank(bank, prog, "due", "2026-12-12").some((q) => q.id === id) && QG.filterBank(bank, prog, "all").length === bank.length, "Due Now hides scheduled items, All shows everything");
ok(QG.filterBank(bank, prog, "bias").length === 8 && QG.filterBank(bank, prog, "daily").every((q) => q.type === "daily") && QG.filterBank(bank, prog, "pearl").every((q) => q.type === "pearl"), "type filters");
// fallback when the core file is missing: biases come from DTO.BIASES
ok(QG.buildBank({ pearls: [], daily: [], core: null, dtoBiases: DTO.BIASES }).filter((q) => q.type === "bias").length === 8, "bias fallback");
// no patient data or auto-open in the source
const src = fs.readFileSync(path.join(__dirname, "../js/quiz-generator.js"), "utf8");
ok(!/\bFHIR\b.*\.(read|search)\(|fhirclient|\.patient\b/.test(src.replace(/\/\*[\s\S]*?\*\//, "")), "no FHIR / patient reads");
const zQ = +/#qzDr\{[^}]*z-index:(\d+)/.exec(src)[1], zT = +/#dtoModal\{[^}]*z-index:(\d+)/.exec(fs.readFileSync(path.join(__dirname, "../tools/round/index.html"), "utf8"))[1];
ok(zQ > zT, "quiz drawer layers above the Time-Out modal");
console.log("test_quiz_generator.js: " + n + " checks passed");
