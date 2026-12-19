/* node tests/test_round_allergies.js - admission note parser: Allergies section with NBSP / indentation / negative phrases */
const fs = require("fs");
const s = fs.readFileSync(__dirname + "/../tools/round/index.html", "utf8");
const cut = (a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a)));
const pre = "const trunc=(x,n)=>{x=String(x||'');return x.length>n?x.slice(0,n-1)+'…':x};const todayStr=()=>'2026-12-02';const curP=()=>null;const esc=x=>x;const fmt=x=>String(x);const document={getElementById:()=>null,addEventListener(){},querySelector:()=>null};const window={};const localStorage={getItem:()=>null,setItem(){}};";
const abx = s.slice(s.indexOf("const ABX="), s.indexOf("\n", s.indexOf("];", s.indexOf("const ABX="))));
const src = pre + abx + "\n" + cut("const HEAD=", "/* ============ actions") + cut("const PHONE_RE=", "function addContactsFromBox") + cut("function parseDemo", "function summarizeAdmission") + ";return {parseNote,parseDemo,parseContacts,allergyIsNegative,normNoteWs};";
const M = new Function(src)();
const assert = require("assert");
const A = (t) => M.parseNote(t);
// exact failing input
const r = A("Allergies\n\u00A0\u00A0\u00A0\u00A0No\u00A0Known\u00A0Allergies");
assert.strictEqual(r.allergies, "No Known Allergies"); assert.strictEqual(r.allergyNeg, true);
assert(!/\u00A0/.test(r.allergies)); assert(r.found.includes("allergies")); assert(/Allergies: No Known Allergies/.test(r.summary));
// colon / case / inline / indented next line
assert.strictEqual(A("ALLERGIES:\n    NKDA\n\nHPI: x").allergies, "NKDA");
assert.strictEqual(A("allergies :\u00A0No\u00A0Known\u00A0Drug\u00A0Allergies").allergies, "No Known Drug Allergies");
assert.strictEqual(A("Allergies: NKA").allergyNeg, true);
assert.strictEqual(A("Allergies\n\n   None").allergies, "None");               // blank line before the text is fine
// stops at the first blank line after the text and at the next header
assert.strictEqual(A("Allergies\n  NKDA\n\nSome other paragraph.\nMore.").allergies, "NKDA");
assert.strictEqual(A("Allergies\n  Penicillin (rash)\n  Sulfa\n\nSocial History\nlives alone").allergies, "Penicillin (rash) Sulfa");
assert.strictEqual(A("Allergies\n  Penicillin (rash)\nSocial History\nlives alone").allergies, "Penicillin (rash)");
// real allergies are not negative
assert.strictEqual(A("Allergies: penicillin (rash)").allergyNeg, false);
["No Known Allergies", "no\u00A0known\u00A0allergies", "NKA", "nkda", "No Known Drug Allergies", "None", "none.", "  NIL "].forEach((t) => assert.strictEqual(M.allergyIsNegative(t), true, t));
["penicillin", "No known allergies to penicillin but sulfa rash", ""].forEach((t) => assert.strictEqual(M.allergyIsNegative(t), false, t));
assert.strictEqual(M.normNoteWs("a\u00A0b\u2009c\u202Fd\u200Be"), "a b c de");
console.log("ok  allergies parsing");
