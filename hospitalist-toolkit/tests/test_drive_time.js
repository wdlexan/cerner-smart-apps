/* node tests/test_drive_time.js - driving time from VGH (mocked network; synthetic addresses) */
const store = {}; global.localStorage = { getItem: (k) => store[k] || null, setItem: (k, v) => { store[k] = v; } };
let calls = [], down = false;
global.fetch = async (u) => { calls.push(u); if (down) throw new Error("offline");
  const body = /nominatim/.test(u) ? (/Nowhere/.test(decodeURIComponent(u)) ? [] : [{ lat: "48.46", lon: "-123.43" }]) : { routes: [{ duration: 605, distance: 5320 }] };
  return { ok: true, json: async () => body }; };
const DT = require("../js/drive-time.js"); DT.gapMs = 0;
let fail = 0; const ok = (n, c, x) => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + n + (c ? "" : " " + JSON.stringify(x))); };
(async () => {
  ok("unit numbers removed", ["432-4680 Elk Lake Dr, Victoria", "Unit 5, 4680 Elk Lake Dr, Victoria", "4680 Elk Lake Dr, Apt 2, Victoria"].every((a) => DT.street(a) === "4680 Elk Lake Dr, Victoria"));
  ok("blank / town only / half typed not looked up", !DT.usable("") && !DT.usable("Victoria, BC") && !DT.usable("123") && DT.usable("12 Main St"));
  let v = await DT.lookup("432-4680 Elk Lake Dr, Victoria, BC V8Z 5M1");
  ok("time and distance", v.min === 10 && v.km === 5.3, v);
  ok("unit never sent", !calls.some((u) => /432(-|%20-)|[?&]q=432/.test(u)), calls);
  const n = calls.length; await DT.lookup("432-4680 Elk Lake Dr,  Victoria, BC V8Z 5M1"); ok("cached per address", calls.length === n);
  ok("unfindable: hidden and remembered", (await DT.lookup("1 Nowhere Rd, Victoria")).none && DT.cached("1 Nowhere Rd, Victoria").none && DT.html("1 Nowhere Rd", { none: true }) === "");
  down = true; ok("offline: nothing cached", (await DT.lookup("9 Other St, Victoria")) === null && DT.cached("9 Other St, Victoria") === null);
  down = false; calls = [];
  await DT.lookup("5 Nowhere Way, Victoria, BC");
  ok("Victoria address: street retried inside Greater Victoria", calls.length === 2 && /bounded=1&q=5%20Nowhere%20Way$/.test(calls[1]), calls);
  calls = []; await DT.lookup("5 Nowhere Way, Kelowna, BC"); ok("other city: no local retry", calls.length === 1, calls);
  const h = DT.html("12 Main St", v);
  ok("badge links to directions from VGH", /~10 min · 5\.3 km/.test(h) && /maps\/dir\/\?api=1&origin=Victoria%20General/.test(h) && /target="_blank"/.test(h), h);
  console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
})();
