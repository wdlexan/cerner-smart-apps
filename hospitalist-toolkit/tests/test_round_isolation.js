/* node tests/test_round_isolation.js - Isolation: note extraction (BS.isolation), list pills, column placement */
const fs = require("fs");
global.window = global; const BS = require("../js/baseline-sdoh.js"); global.BS = BS;
const s = fs.readFileSync(__dirname + "/../tools/round/index.html", "utf8");
const a = s.indexOf("function isoPills"), b = s.indexOf(".join('');}", a) + ".join('');}".length;   // just the function (code may be added after it)
const isoPills = new Function("trunc", "esc", s.slice(a, b) + ";return isoPills;")((x, n) => String(x).slice(0, n), x => String(x));
let fail = 0;
const eq = (n, g, w) => { const o = JSON.stringify(g) === JSON.stringify(w); if (!o) fail++; console.log((o ? "ok   " : "FAIL ") + n + ": got " + JSON.stringify(g) + (o ? "" : ", want " + JSON.stringify(w))); };
const I = BS.isolation;
eq("labelled, two types", I("Isolation Precautions: Droplet / Contact (Pending respiratory viral panel)."), "Droplet/contact");
eq("airborne (TB)", I("Isolation: Airborne - rule out TB"), "Airborne");
eq("contact for C diff", I("Patient is on contact precautions for C. diff"), "Contact plus (C. diff)");
eq("contact for MRSA", I("MRSA screen positive, contact isolation"), "Contact");
eq("neutropenic", I("Neutropenic precautions in place"), "Neutropenic");
eq("none / standard stated", [I("Isolation: None"), I("Isolation precautions: standard"), I("No isolation required")], ["", "", ""]);
eq("negated", I("No contact precautions needed"), "");
eq("social isolation is not infection control", I("Social isolation: yes, lives alone"), "");
eq("empty / undefined", [I(""), I(undefined)], ["", ""]);
const has = (h, c) => h.includes('class="iso ' + c + '"');
eq("pill colours", [has(isoPills("Contact"), "con"), has(isoPills("Droplet"), "drp"), has(isoPills("Airborne"), "air"), has(isoPills("Neutropenic"), "neu")], [true, true, true, true]);
eq("Droplet/contact = two pills", (isoPills("Droplet/contact").match(/class="iso /g) || []).length, 2);
eq("C. diff label", /Contact\+ \(C\. diff\)/.test(isoPills("Contact plus (C. diff)")), true);
eq("unknown text still shown", has(isoPills("Special"), "oth"), true);
eq("None / Standard / blank / old patient = muted dash", [isoPills(""), isoPills(undefined), isoPills(null), isoPills("None"), isoPills("Standard")].every(h => /class="mut"[^>]*>—</.test(h)), true);
const hd = s.indexOf("<th>Admission reason</th>");
eq("header order: Admission reason, Active problems, Isolation, PMHx", /<th(?: class="[^"]*")?>Admission reason<\/th><th(?: class="[^"]*")?>Active problems<\/th><th class="lsm">Isolation<\/th><th(?: class="[^"]*")?>PMHx<\/th>/.test(s), true);
eq("cell order: problems, isolation, PMHx", s.indexOf('<td class="liss">') < s.indexOf('<td class="lsm liso">') && s.indexOf('<td class="lsm liso">') < s.indexOf('<td class="liss lpmh">'), true);
const p = { basics: {}, admission: { raw: "" } };
BS.apply(p, "Isolation Precautions: Droplet / Contact"); eq("Extract Baseline fills an empty Isolation", p.basics.isolation, "Droplet/contact");
BS.apply(p, "Isolation: Airborne"); eq("...and does not overwrite a value already set", p.basics.isolation, "Droplet/contact");

/* ---- live detection from notes: BS.isolationFromText + isoAutoCheck ---- */
const F = (t) => BS.isolationFromText(t).iso;
eq("covid -> Droplet/contact", [F("Day 2: covid positive"), F("COVID-19 PCR positive"), F("SARS-CoV-2 detected"), F("Influenza A"), F("RSV positive"), F("pertussis"), F("meningitis")], Array(7).fill("Droplet/contact"));
eq("contact organisms", [F("MRSA in wound"), F("VRE colonized"), F("ESBL E. coli UTI"), F("CPE screen positive"), F("Candida auris"), F("norovirus"), F("scabies")], Array(7).fill("Contact"));
eq("C. diff = Contact plus (C. diff)", [F("C. diff positive"), F("c diff toxin +")], ["Contact plus (C. diff)", "Contact plus (C. diff)"]);
eq("airborne", [F("r/o TB"), F("tuberculosis"), F("AFB +"), F("measles"), F("varicella"), F("chickenpox"), F("disseminated zoster")], Array(7).fill("Airborne"));
eq("airborne + another type", F("TB and MRSA"), "Airborne/contact");
eq("negated mentions ignored", ["no covid", "COVID negative", "covid neg", "r/o covid ruled out", "COVID-19 PCR: negative", "negative for influenza and RSV", "flu vaccine given", "history of covid in 2021", "no MRSA", "Seen for UTI"].map(F), Array(10).fill(""));
eq("off isolation after the trigger", [BS.isolationFromText("covid positive. Isolation discontinued.").off, BS.isolationFromText("isolation lifted. covid positive again").off], [true, false]);
{ const code = s.slice(s.indexOf("let isoT=null;"), s.indexOf("document.addEventListener('input',e=>{const t=e.target,k=t&&t.dataset&&t.dataset.b;if(k==='noteDraft"));
  const mk = (p) => { const saves = [];
    const run = new Function("curP", "BS", "document", "save", "renderSide", "toast", "S", code + ";return isoAutoCheck;")(() => p, BS, { querySelector: () => null }, () => saves.push(1), () => {}, () => {}, { view: false });
    return { run, saves }; };
  let p = { admission: { raw: "" }, notes: [], noteDraft: { text: "Plan: covid positive, keep on droplet" }, basics: { isolation: "" } }, c = mk(p); c.run();
  eq("daily note covid sets Droplet/contact", p.basics.isolation, "Droplet/contact");
  p.noteDraft.text += ". Isolation discontinued."; c.run();
  eq("isolation lifted clears an auto-set value", p.basics.isolation, "");
  p = { admission: { raw: "MRSA screen positive" }, notes: [], noteDraft: { text: "" }, basics: { isolation: "Airborne" } }; mk(p).run();
  eq("a value chosen by hand is not replaced", p.basics.isolation, "Airborne");
  p = { admission: { raw: "" }, notes: [], noteDraft: { text: "covid positive" }, basics: { isolation: "", isoLock: true } }; mk(p).run();
  eq("None chosen by hand (lock) stays empty", p.basics.isolation, "");
  p = { admission: { raw: "" }, notes: [{ text: "MRSA swab positive", course: "" }], noteDraft: { text: "" }, basics: { isolation: "" } }; mk(p).run();
  eq("saved daily notes are read too", p.basics.isolation, "Contact"); }
console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
