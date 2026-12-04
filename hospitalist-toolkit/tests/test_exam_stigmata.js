// Stigmata data integrity + how marked findings reach the exam note (app.js noteLines, run with a stub DOM).
const fs = require("fs"), vm = require("vm"), assert = require("assert"), path = require("path");
const dir = path.join(__dirname, "../tools/exam");
const { DEFAULT_STIGMATA: D } = require(path.join(dir, "stigmata-data.js"));
const REG = ["HEENT / Face", "Hands / Nails", "Skin", "Chest / CV", "Abdomen", "MSK / Neuro"];
assert(new Set(D.map(i => i.id)).size === D.length, "unique ids");
D.forEach(i => { ["id", "syndrome", "region", "targetSystem", "name", "pearl", "noteText", "negativeText"].forEach(k => assert(i[k], i.id + " missing " + k)); assert(REG.includes(i.region), i.id + " region"); });
const checks = { "#optFlag": { checked: false }, "#optPara": { checked: false } };
const sandbox = { window: { addEventListener() {} }, document: { querySelector: s => checks[s] || { checked: false }, addEventListener() {} }, module: undefined, console };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(dir, "stigmata-data.js"), "utf8"), sandbox);
vm.runInContext(fs.readFileSync(path.join(dir, "app.js"), "utf8") + "\n" + fs.readFileSync(path.join(dir, "stigmata-ui.js"), "utf8") + "\n;this.api={state,noteLines,stigSysId,stigItems,SYSTEMS};", sandbox);
const { state, noteLines, stigSysId, stigItems, SYSTEMS } = sandbox.api;
const ids = SYSTEMS.map(s => s.id);
stigItems().forEach(i => assert(ids.includes(stigSysId(i)), i.id + " targetSystem " + i.targetSystem + " does not map to an exam section"));
state.stig["cirrhosis-caput-medusae"] = "p"; state.stig["cirrhosis-ascites"] = "n"; state.stig["cirrhosis-spider-angiomata"] = "n";
let t = noteLines(false).lines.join("\n");
assert(/Abdomen:.*Caput medusae present\. No ascites/.test(t), t);
assert(/Skin \/ wounds:.*No spider angiomata/.test(t), t);
assert(!/No caput/.test(t));
t = noteLines(true).lines.join("\n");
assert(/Caput medusae present/.test(t) && !/No ascites/.test(t), t);
state.shown.delete("abdo"); // hidden section still carries its marked findings
assert(/Abdomen:.*Caput medusae present/.test(noteLines(false).lines.join("\n")));
console.log("exam stigmata: ok (" + D.length + " findings)");
