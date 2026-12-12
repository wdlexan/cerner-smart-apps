// Node test for js/search-index.js (global search) and the pieces it indexes. Run from hospitalist-toolkit/: node tests/test_search_index.js
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const root = path.join(__dirname, "..");
const SI = require("../js/search-index.js");
const onc = require("../tools/onc/content.js");
const guidelines = require("../shared/guidelines-data.js");
const tpl = require("../js/diagnosis-templates.js");
// TOOLS / GROUPS / PINNED live in shell.js (browser script): read them with vm
const src = fs.readFileSync(path.join(root, "shell.js"), "utf8");
const grab = (name) => { const m = new RegExp("^const " + name + " = (\\[[\\s\\S]*?\\]);\\s*$", "m").exec(src); assert(m, name + " not found in shell.js"); return vm.runInNewContext("(" + m[1] + ")"); };
const TOOLS = grab("TOOLS"), GROUPS = grab("GROUPS");
const PINNED = vm.runInNewContext(/^const PINNED = (\[.*?\]);/m.exec(src)[1]);
// forms.js sets window.FORMS
const sandbox = { window: {} }; sandbox.window.window = sandbox.window; vm.runInNewContext(fs.readFileSync(path.join(root, "tools/forms/forms.js"), "utf8"), sandbox);
const forms = sandbox.window.FORMS;
const idx = SI.build({ tools: TOOLS, groups: GROUPS, pinned: PINNED, templates: tpl.DIAGNOSIS_TEMPLATES, onc, guidelines, forms });
const top = (q) => SI.search(idx, q, 12).map((r) => r.entry);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };

ok(idx.length > 250, "index is large: " + idx.length);
["quiz", "clinical quiz", "precepting", "questions", "vignette", "spaced repetition"].forEach((q) => ok(top(q).some((e) => e.tool === "quiz"), "Clinical Quiz found by: " + q));
["quiz", "bias", "pearl", "canmeds", "time-out", "which bias is this"].forEach((q) => { const r = top(q).find((e) => e.action === "quiz"); ok(r && r.tool === "round" && ["due", "bias", "bedside"].includes(r.arg), "quiz drawer entry found by: " + q); });
ok(top("which bias").some((e) => e.id === "quiz:bias") && top("time-out bias")[0].action === "quiz", "bias quiz entry surfaces for Time-Out wording");
ok(fs.readFileSync(path.join(root, "tools/round/index.html"), "utf8").indexOf("quiz:(j)=>") > 0, "round HT_JUMP_HANDLERS has a quiz handler");
ok(new Set(idx.map((e) => e.id)).size === idx.length, "entry ids unique");
TOOLS.forEach((t) => ok(idx.some((e) => e.id === "tool:" + t.key), "tab in index: " + t.key));
idx.forEach((e) => ok(e.title && e.pill && e.tool && TOOLS.some((t) => t.key === e.tool), "entry has title, pill and a real tool: " + e.id));
// templates -> Round, action template
tpl.DIAGNOSIS_TEMPLATES.forEach((t) => ok(idx.some((e) => e.action === "template" && e.arg === t.id && e.tool === "round" && e.pill === "Round · Template"), "template " + t.id));
// every oncology emergency + 12 cancers
onc.EMERG.forEach((x) => ok(idx.some((e) => e.tool === "onc" && e.tab === "emerg" && e.dk === "em-" + x.key), "onc emergency " + x.key));
ok(onc.CANCERS.length === 12, "12 cancers");
onc.CANCERS.forEach((c) => ok(idx.some((e) => e.tool === "onc" && e.tab === c.key && !e.dk), "cancer tab " + c.key));
// guideline headings, forms
guidelines.items.forEach((g) => ok(idx.some((e) => e.action === "guideline" && e.arg === g.id && e.pill === "Guideline"), "guideline " + g.id));
forms.forEach((f) => ok(idx.some((e) => e.action === "form" && e.arg === f.id), "form " + f.id));

// search behaviour
const first = (q) => top(q)[0];
ok(first("febrile neutropenia").dk === "em-fn", "febrile neutropenia -> FN card");
ok(first("MASCC").anchor === "MASCC risk index" || first("MASCC").dk === "em-fn", "MASCC");
ok(first("MSCC").dk === "em-mscc", "MSCC");
ok(first("TLS").dk === "em-tls" || top("TLS").some((e) => e.dk === "em-tls"), "TLS");
ok(top("hypercalcemia").some((e) => e.dk === "em-hcal"), "hypercalcemia");
ok(top("SVC").some((e) => e.dk === "em-svc"), "SVC");
ok(top("irAE").some((e) => e.dk === "em-irae"), "irAE");
ok(top("BODE").some((e) => e.tool === "copd"), "BODE -> COPD");
ok(top("BC home oxygen").some((e) => e.tool === "copd" && /home oxygen/i.test(e.title)), "BC home oxygen");
ok(top("gold staging")[0].tool === "copd", "GOLD staging");
ok(top("VBG").some((e) => e.tool === "copd"), "VBG");
ok(top("action plan").some((e) => e.tool === "copd"), "COPD action plan");
ok(top("chf template").some((e) => e.action === "template" && e.arg === "chf"), "CHF template");
ok(top("overnight handover")[0].action === "rview" && top("overnight handover")[0].arg === "ovn", "Overnight handover");
ok(top("teaching")[0].action === "tm", "Teaching / M&M");
ok(top("resident eval").some((e) => e.action === "fn"), "Resident Eval");
ok(top("pmhx")[0].arg === "pmhx", "PMHx tab");
ok(top("daily notes")[0].arg === "notes", "Daily notes tab");
ok(top("GI referral").some((e) => e.action === "rform" && e.arg === "gi"), "GI referral (round form)");
ok(top("mental health").some((e) => e.action === "rform" && e.arg === "mha"), "Mental health form");
ok(top("UMAC").some((e) => e.action === "rform" && e.arg === "umac"), "UMAC form");
ok(top("chads").some((e) => e.pill === "Calculator"), "calculator CHA2DS2-VASc via CHADS");
ok(top("CHA2DS2").some((e) => e.pill === "Calculator"), "CHA2DS2 plain digits");
ok(top("flowchart").some((e) => /Flowchart/.test(e.pill)), "guideline flowchart");
ok(top("lung").some((e) => e.tool === "onc" && e.tab === "lung"), "lung cancer tab");
ok(SI.search(idx, "").length === 0 && SI.search(idx, "zzzqqq").length === 0, "empty / no match");
const r = SI.search(idx, "mascc", 3)[0]; ok(typeof r.snippet === "string", "snippet is a string");
console.log("test_search_index.js: " + n + " checks passed (" + idx.length + " entries)");
