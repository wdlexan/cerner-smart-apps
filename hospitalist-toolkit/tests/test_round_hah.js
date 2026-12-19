// HaH awareness: HAH bed label detection, HaH admit date parsing, no HaH referral prompts for HaH patients. Run: node tests/test_round_hah.js
const fs = require("fs"), path = require("path");
const html = fs.readFileSync(path.join(__dirname, "../tools/round/index.html"), "utf8");
const grab = (re) => { const m = html.match(re); if (!m) throw new Error("not found: " + re); return m[0]; };
const src = [grab(/const isHah=[^\n]*\n/), grab(/function hahDateFrom\(raw,ref\)\{[\s\S]*?\n(?=function hpBanner)/)].join("\n");
const api = new Function("diff", "todayStr", "fmt", "esc", src + "\nreturn {isHah,hahDateFrom};")(() => 0, () => "2026-12-19", (x) => x, (x) => x);
let bad = 0; const ok = (n, c, x) => { console.log((c ? "ok   " : "FAIL ") + n); if (!c) { bad++; if (x !== undefined) console.log("     ", JSON.stringify(x)); } };
["HAH16 A", "HAH18 A", "HAH28 A", "hah3 b", "Bed HAH-2"].forEach((r) => ok("HaH bed: " + r, api.isHah({ room: r })));
["4N-12 A", "5W 3", "", "SHAH 2x".replace("SHAH", "ERA")].forEach((r) => ok("not HaH: '" + r + "'", !api.isHah({ room: r })));
ok("no patient / no room", !api.isHah(null) && !api.isHah({}));
const d = (t, ref) => api.hahDateFrom(t, ref);
ok("admitted to HaH on Dec 17", d("72F admitted to HaH on Dec 17 with AKI.", "2026-12-15") === "2026-12-17", d("72F admitted to HaH on Dec 17 with AKI.", "2026-12-15"));
ok("HaH admission date: ISO", d("HaH admission date: 2026-12-17") === "2026-12-17");
ok("Hospital at Home admit date: 17 December 2026", d("Hospital at Home admit date - 17 December 2026") === "2026-12-17");
ok("accepted to Hospital at Home on Dec 3rd", d("Accepted to Hospital at Home on Dec 3rd.", "2026-12-01") === "2026-12-03");
ok("no HaH date -> empty (hospital admit date is not used)", d("Admitted on Dec 1 to 4N with CHF. HaH referral discussed.") === "");
// wiring (source checks): banner / HaH Screen button / Open: HaH pill are gated; field + badge + default exist
ok("HaH banner gated", /function hpBanner\(p\)\{if\(!p\|\|p\.status!=='active'\|\|!window\.HP\|\|isHah\(p\)\)return ''/.test(html));
ok("HaH Screen button hidden for HaH patients", /\$\{isHah\(p\)\?'':`<button[^`]*🏠 HaH Screen<\/button>`\}/.test(html));
ok("Open: Hospital at Home pill filtered", /isHah\(p\)\?MDL_MEMO\.r\.filter\(x=>x\.link&&x\.link\.id!=='tool-hah'\)/.test(html));
ok("HaH Admit Date input + default + auto-fill without overwriting", /B\('hahAdmitDate'/.test(html) && /hahAdmitDate:''/.test(html) && /if\(!p\.hahAdmitDate\)\{const hd0=hahDateFrom/.test(html));
console.log(bad ? bad + " FAILED" : "all passed"); process.exit(bad ? 1 : 0);
