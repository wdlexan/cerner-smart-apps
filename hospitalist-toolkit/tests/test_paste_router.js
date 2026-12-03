// node tests/test_paste_router.js : Cerner paste classifier, command palette views and key relay wiring
const PR = require("../js/paste-router.js"), PAL = require("../js/palette.js"), fs = require("fs");
let n = 0; const ok = (c, m) => { n++; if (!c) { console.error("FAIL:", m); process.exit(1); } };
const k = (t) => { const r = PR.classify(t); return r ? r.kind : null; };
ok(k("Sodium\t128\tmmol/L\tL\t23/11/26 04:25\nPotassium\t4.1\tmmol/L\t\t23/11/26 04:25\nCreatinine\t143\tumol/L\tH\t23/11/26 04:25\nWBC\t18.4\tx10^9/L\tH\t23/11/26 04:25") === "labs", "lab TSV");
ok(k("WBC: 13.6\nHgb: 108\nPlt: 210\nNa: 138\nK: 4.0\nCr: 90") === "labs", "lab key-value");
ok(k("BP 128/76\nHR 88\nRR 18\nSpO2 94% on 2 L\nTemp 37.2") === "vitals", "vitals block");
ok(k("T 38.1 HR 104 BP 110/70 SpO2 92%") === "vitals", "vitals one line");
ok(k("Furosemide 40 mg IV BID\nMetoprolol 25 mg PO BID\nApixaban 5 mg PO BID\nPantoprazole 40 mg PO daily\nAcetaminophen 650 mg PO q6h PRN") === "meds", "MAR list");
const adm = "Reason for admission: pneumonia\nHPI: 78M with 3 days of cough and fever.\nPMHx: CHF, COPD, AF\nMedications: furosemide 40 mg PO daily\nAllergies: penicillin\nPhysical exam: crackles right base\nAssessment and plan:\n1. CAP - ceftriaxone\n" + "Social: lives alone. ".repeat(10);
ok(k(adm) === "admission", "admission note (not meds even though it lists a drug)");
ok(k("Patient is alert and oriented, ambulating with a walker. ".repeat(12) + "\nNursing note line two\nline three\nline four\nline five\nline six") === "admission", "long nursing note");
ok(k("ok") === null && k("") === null && k(null) === null, "too short");
ok(k("Please call the family tomorrow about discharge plans.") === null, "short prose ignored");
ok(PAL.VIEWS.length === 9 && PAL.VIEWS.map((v) => v.n).join("") === "123456789", "nine views");
ok(PAL.VIEWS[0].label === "Round" && PAL.VIEWS[8].label === "Guidelines" && PAL.VIEWS[1].entry.arg === "notes" && PAL.VIEWS[2].entry.arg === "problems", "view labels / targets");
// shell wiring and relay
const shell = fs.readFileSync(__dirname + "/../shell.js", "utf8"), dl = fs.readFileSync(__dirname + "/../js/deeplink.js", "utf8"), idx = fs.readFileSync(__dirname + "/../index.html", "utf8");
ok(/HTPalette\.init/.test(shell) && /keys-relay\.js/.test(dl) && /js\/palette\.js/.test(idx), "wired");
// palette key handling
let jumped = null; PAL.init({ getIndex: () => [], search: () => [], jump: (e, t) => { jumped = e; }, openEvidence: () => {} });
ok(PAL.view(5) === true && jumped.arg === "labs", "Alt+5 -> labs"); ok(PAL.view(7) && jumped.tool === "copd", "Alt+7 -> COPD");
// relay posts the right message
const posted = []; const w = { addEventListener(t, f) { w.f = f; }, parent: { postMessage: (m) => posted.push(m) }, console }; w.self = w;
global.location = { origin: "http://x" }; new Function("window", "globalThis", fs.readFileSync(__dirname + "/../js/keys-relay.js", "utf8").replace(/\}\)\(typeof window[^;]*;\s*$/, "})(window);"))(w, w);
w.f({ key: "k", ctrlKey: true, preventDefault() {}, stopPropagation() {} }); w.f({ key: "3", code: "Digit3", altKey: true, preventDefault() {}, stopPropagation() {} }); w.f({ key: "a", preventDefault() {} });
ok(posted.length === 2 && posted[0].cmd === "palette" && posted[1].cmd === "view" && posted[1].n === 3, "relay messages");
console.log("test_paste_router.js: " + n + " checks passed");
