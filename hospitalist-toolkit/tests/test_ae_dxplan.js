// node tests/test_ae_dxplan.js - Autoimmune tool <-> Dx Plan bridge: matching, URL, zero-PHI message, checklist mapping
const assert = require("assert"), fs = require("fs"), path = require("path");
const AE = require("../js/ae-dxplan.js"), CU = require("../js/dx-plan-custom.js");
assert(["Autoimmune Encephalitis", "limbic encephalitis", "Autoimmune / Limbic Encephalitis", "anti-NMDA receptor", "autoimmune encephal"].every(AE.matches));
assert(!["hepatic encephalopathy", "encephalitis", "pneumonia", ""].some(AE.matches));
assert.strictEqual(AE.url("../ae/index.html"), "../ae/index.html?source=dxplan&q=Autoimmune%20Encephalitis");
const sent = AE.clean({ type: AE.TYPE, v: 1, id: "abc", name: "Jane Doe", mrn: "1234567",
  criteria: [{ id: "possible", met: true, n: 4, of: 4, note: "Jane" }, { id: "Jane Doe", met: true }],
  picks: ["mri", "Jane Doe", "mri", "mp", "__proto__", "toString", "telemetry"] });
assert.deepStrictEqual(sent, { v: 1, type: AE.TYPE, id: "abc", criteria: [{ id: "possible", met: true, n: 4, of: 4 }], picks: ["mri", "mp", "telemetry"] });
assert.strictEqual(AE.clean({ type: "other", v: 1 }), null);
assert.strictEqual(AE.clean(null), null);
const entry = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/guidelines.json"))).filter((x) => x.id === AE.GUIDE)[0];
const g = CU.merge([entry])[0];
const all = AE.lines(g, AE.ITEMS.map((i) => i[0]));
assert.deepStrictEqual(all.unmatched.sort(), ["cyclophosphamide", "glucose", "na-watch", "nms", "pet", "sodium", "telemetry"], "only these have no line on the built-in card");
const one = AE.lines(g, ["mri", "mp", "neurochecks"]).lines;
assert.deepStrictEqual(one.map((l) => l.kind), ["test", "therapy", "monitor"]);
assert(/^MRI brain/.test(one[0].item) && /^Methylprednisolone/.test(one[1].item) && /^Neuro checks/.test(one[2].item));
const text = g.doc.sections.map((s) => AE.paragraph(g, sent, s.id).join("\n"));
assert(text[0].startsWith("Graus 2016: Possible autoimmune encephalitis MET (4/4)"));
assert(text[0].includes("Workup selected: MRI brain") && text[1].includes("IV methylprednisolone") && text[2].includes("Telemetry"));
console.log("ok: autoimmune tool <-> dx plan bridge");
