// FP / PCP directory: header parsing, name normalisation, lookup, Drive merge. Run: node tests/test_fp_directory.js
const store = {};
global.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
const F = require("../js/fp-directory.js");
let bad = 0; const eq = (n, got, want) => { const c = JSON.stringify(got) === JSON.stringify(want); console.log((c ? "ok   " : "FAIL ") + n); if (!c) { bad++; console.log("     got", JSON.stringify(got), "want", JSON.stringify(want)); } };

const hdr = "PCP:Bachynsky DR, Theodore John";
eq("PCP value from the Cerner header", F.fromHeader(hdr), "Bachynsky DR, Theodore John");
eq("stops at the next label on the same line", F.fromHeader("MRN: 12345678 PCP: Bachynsky DR, Theodore John Attending: Smith DR, Jane"), "Bachynsky DR, Theodore John");
eq("no PCP / none", [F.fromHeader("MRN: 1234567"), F.fromHeader("PCP: None"), F.fromHeader("PCP: unattached")], ["", "", ""]);
eq("header -> lookup key", F.normalizeKey(F.fromHeader(hdr)), "bachynsky, theodore");
eq("hand-typed forms give the same key", ["Dr. Theodore John Bachynsky", "Theodore Bachynsky, MD", "BACHYNSKY, THEODORE", "Bachynsky, Theodore (ph 250-555-0100)"].map(F.normalizeKey), Array(4).fill("bachynsky, theodore"));
eq("NP, hyphen and particle surnames", ["Gray-Schleihauf NP, Christiane", "Anna Van Der Berg"].map(F.normalizeKey), ["gray-schleihauf, christiane", "van der berg, anna"]);
eq("display form", [F.display("Bachynsky DR, Theodore John"), F.display("Gray-Schleihauf NP, Christiane")], ["Dr. Theodore John Bachynsky", "Christiane Gray-Schleihauf, NP"]);

eq("nothing stored yet", F.lookup(hdr), null);
eq("chip offers to add", F.chip(hdr).includes("(+ #)"), true);
F.upsert(hdr, { number: "#12345", phone: "250-555-0100" }, 100);
eq("saved in localStorage fpDirectory under the key", Object.keys(JSON.parse(store.fpDirectory)), ["bachynsky, theodore"]);
eq("lookup by another spelling", F.lookup("Dr. Theodore Bachynsky").number, "12345");
eq("chip shows the number", F.chip("Dr. Theodore John Bachynsky").includes("#12345"), true);
eq("a different first name does not match", F.lookup("Bachynsky DR, Thomas"), null);
eq("no name, no chip button", F.chip("none (unattached)").includes("button"), false);
const local = F.load();
eq("Drive merge: newer entry wins, others kept", Object.values(F.merge(local, { "bachynsky, theodore": { number: "1", updated: 50 }, "smith, jane": { number: "2", updated: 1 } })).map((r) => r.number), ["12345", "2"]);
eq("Drive merge: a newer removal wins", F.merge(local, { "bachynsky, theodore": { number: "", updated: 200 } })["bachynsky, theodore"].number, "");

const p = { basics: { fp: "" }, admission: { raw: "Smith, John\n" + hdr + "\nCC: dyspnea" } };
eq("fills an empty Family physician box", [F.sync(p), p.basics.fp], [true, "Dr. Theodore John Bachynsky"]);
p.basics.fp = "";
eq("a cleared box stays cleared", [F.sync(p), p.basics.fp], [false, ""]);
p.basics.fp = "Dr. Other";
eq("never overwrites a typed value", [F.sync(p), p.basics.fp], [false, "Dr. Other"]);
console.log(bad ? bad + " FAILED" : "all passed"); process.exit(bad ? 1 : 0);
