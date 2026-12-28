const assert = require("assert");
const MP = require("../js/medPricing.js");
MP.setData(require("../data/bc_med_prices.json"));
const t = (m) => { const r = MP.estimate(m); return r && r.text; };
const P = require("../data/bc_med_prices.json").prices;
const $ = (x) => "$" + x.toFixed(2);
const line = (key, qty, extra) => `~${$(P[key].unit_price)}/${P[key].unit_label} (~${$(P[key].unit_price * qty)}/mo)${extra || ""}`;

// the five sample rows
assert.strictEqual(t({ name: "apixaban 2.5 mg tab", dose: "2.5 mg", freq: "AM & SUPPER" }), line("apixaban|2.5mg", 60));
assert.strictEqual(t({ name: "atorvastatin 20 mg oral tablet", dose: "20 mg", freq: "QHS" }), line("atorvastatin|20mg", 30));
const half = MP.estimate({ name: "Mint-Furosemide 20 mg oral tab", dose: "10 mg", route: "PO", freq: "QAM" });
assert.strictEqual(half.qty, 15);
assert.strictEqual(half.text, line("furosemide|20mg", 15));
assert.strictEqual(t({ name: "Mint-Furosemide 20 mg oral tab", dose: "20 mg", freq: "DAILY", prn: true }), "~$0.02/tab (PRN)");
assert.strictEqual(t({ name: "lasix", dose: "20", route: "IV", freq: "BID" }), null);
assert.strictEqual(t({ name: "lasix iv 20 bid" }), null);

// names
assert.strictEqual(MP.normalizeDrug("Apo-Atorvastatin calcium 40mg tablet"), "atorvastatin");
assert.strictEqual(MP.normalizeDrug("Lasix"), "furosemide");
assert.strictEqual(MP.normalizeDrug("Eliquis (apixaban)"), "apixaban");
assert.strictEqual(MP.normalizeDrug("RestoraLAX"), "polyethylene glycol 3350");
assert.strictEqual(MP.normalizeDrug("rivaroxaban"), "rivaroxaban");
assert.strictEqual(MP.normalizeDrug("ramipril-hydrochlorothiazide"), "");

// schedules and quantities
[["daily", 30], ["OD", 30], ["BID", 60], ["TID", 90], ["QID", 120], ["Q1W", 4], ["q8h", 90], ["sometimes", null]]
  .forEach(([f, n]) => assert.strictEqual(MP.perMonth(f), n, f));
assert.strictEqual(MP.estimate({ name: "furosemide", dose: "80 mg", freq: "daily" }).qty, 60);
assert.strictEqual(MP.estimate({ name: "spironolactone", dose: "12.5 mg", freq: "daily" }).qty, 15);
assert.strictEqual(MP.estimate({ name: "metoprolol 25 mg tab", dose: "2 tabs", freq: "BID" }).qty, 120);
assert.strictEqual(t({ name: "bisoprolol 5 mg", dose: "2.5-5 mg", freq: "daily" }), "~$0.07/tab");

// coverage, nebules, pens
assert.ok(t({ name: "pantoprazole 40 mg EC tab", freq: "daily" }).endsWith(" • SA"));
assert.strictEqual(MP.estimate({ name: "Pulmicort", dose: "0.5 mg", route: "NEB", freq: "BID" }).qty, 60);
assert.strictEqual(t({ name: "budesonide", dose: "200 mcg", route: "INH", freq: "BID" }), null);
assert.strictEqual(MP.estimate({ name: "Ozempic", dose: "0.5 mg", route: "SC", freq: "Q1W" }).qty, 1);
assert.strictEqual(t({ name: "Rybelsus semaglutide 3 mg tab", freq: "daily" }), null);

// never guess
[{ name: "furosemide 500 mg tab", freq: "daily" },
 { name: "metoprolol SR 100 mg", freq: "daily" }, { name: "metformin 1000 mg", freq: "BID" },
 { name: "ceftriaxone", dose: "1 g", freq: "daily" }].forEach((m) => assert.strictEqual(t(m), null, m.name));

// single-source and non-benefit entries from the PharmaCare data file
assert.strictEqual(t({ name: "Jardiance", dose: "10 mg", freq: "daily" }), line("empagliflozin|10mg", 30));
assert.ok(/not listed for Fair PharmaCare/.test(MP.estimate({ name: "Jardiance 10 mg", freq: "daily" }).title));
assert.strictEqual(t({ name: "Resotran", dose: "2 mg", freq: "daily" }), "Non-Ben (no list price)");
assert.strictEqual(t({ name: "RestoraLAX", dose: "17 g", freq: "daily" }), line("polyethylene glycol 3350|17g", 30, " • Non-Ben"));
assert.ok(P["polyethylene glycol 3350|17g"].unit_price > 0.5, "priced per dose, not per gram");

// discharge text
assert.strictEqual(MP.annotate("atorvastatin 20 mg daily"), `atorvastatin ${line("atorvastatin|20mg", 30)} 20 mg daily`);
assert.strictEqual(MP.annotate("physio referral"), "physio referral");
assert.ok(/excl\. dispensing fee/.test(half.title) && /Regular Benefit/.test(half.title));

// patient medication sheet carries the same string
const S = require("../js/pt-medsheet.js");
const sh = S.build({ admission: { meds: [{ name: "apixaban 2.5 mg tab", dose: "2.5 mg", freq: "AM & SUPPER", group: "Home" }] }, discharge: {} }, {});
const row = sh.cont.concat(sh.ask)[0];
assert.strictEqual(row.price, line("apixaban|2.5mg", 60));
assert.ok(S.text(sh).includes("apixaban 2.5 mg tab " + row.price));
assert.ok(S.html(sh).includes('class="ms-price"'));
console.log("test_med_pricing: all passed");
