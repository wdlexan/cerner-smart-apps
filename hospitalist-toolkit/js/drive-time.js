/* Driving time from Victoria General Hospital to the patient's address (classic script, no DOM: window.DT + module.exports).
   Free public services, no key: Nominatim (OpenStreetMap) geocodes, OSRM routes. Only the street address is sent (unit number removed; no name / MRN).
   Results are cached per address in localStorage. OSRM has no live traffic, so times are typical driving times. */
(function (root) {
  "use strict";
  var DT = {};
  var ORIGIN = "Victoria General Hospital, 1 Hospital Way, Victoria, BC", KEY = "tk_drive_cache_v1", RETRY_MS = 7 * 864e5, MAX = 300;
  // VGH as OpenStreetMap places it (it files the hospital under View Royal, so a "..., Victoria" search finds nothing)
  var VGH = { lat: 48.4665512, lon: -123.4322551 };
  // "Victoria" on a Greater Victoria address is often really another municipality: retry the street alone, inside this box only
  var LOCAL = /,\s*(?:victoria|saanich|esquimalt|view royal|oak bay|langford|colwood|central saanich|north saanich|saanichton|brentwood bay|sidney|sooke|metchosin|highlands)\b/i, BOX = "&viewbox=-123.75,48.75,-123.25,48.30&bounded=1";
  var pending = {}, chain = Promise.resolve(), last = 0;
  DT.gapMs = 1100; // Nominatim usage policy: at most one request a second
  DT.clean = function (s) { return String(s == null ? "" : s).replace(/[\u00A0\u2000-\u200A\u202F]/g, " ").replace(/\s+/g, " ").trim(); };
  // "432-4680 Elk Lake Dr, ..." / "Unit 5, 12 Main St" -> the building only
  DT.street = function (s) {
    return DT.clean(s).replace(/^(?:unit|apt|suite|ste|#)\.?\s*\w+\s*,\s*/i, "")
      .replace(/^(?:(?:unit|apt|suite|ste)\.?\s*|#\s*)?\d{1,5}[A-Za-z]?\s*[-\u2013\u2014]\s*(?=\d{1,6}[A-Za-z]?\s+[A-Za-z0-9])/i, "")
      .replace(/,?\s*(?:unit|apt|suite|ste|#)\.?\s*\d+\w?(?=\s*(?:,|$))/i, "");
  };
  // needs a civic number and a street name, so a half-typed address or a town on its own is never looked up
  DT.usable = function (s) { return /\b\d{1,6}[A-Za-z]?\s+[A-Za-z0-9.'-]*[A-Za-z]{2}/.test(DT.street(s)); };
  DT.queries = function (s) {
    var a = DT.street(s).replace(/,?\s*canada\s*$/i, ""), b = a.replace(/,?\s*\b[A-Z]\d[A-Z]\s*\d[A-Z]\d\b/i, "");
    var out = (a === b ? [a] : [a, b]).map(function (q) { return { q: q + ", Canada", local: false }; });
    if (LOCAL.test(a)) out.push({ q: a.split(",")[0].trim(), local: true });
    return out;
  };
  var keyOf = function (s) { return DT.clean(s).toLowerCase(); };
  DT.directionsUrl = function (address) {
    return "https://www.google.com/maps/dir/?api=1&origin=" + encodeURIComponent(ORIGIN) + "&destination=" + encodeURIComponent(DT.clean(address)) + "&travelmode=driving";
  };
  function load() { try { return JSON.parse(root.localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function store(k, v) {
    var c = load(); c[k] = v;
    var ks = Object.keys(c); if (ks.length > MAX) ks.sort(function (x, y) { return c[x].at - c[y].at; }).slice(0, ks.length - MAX).forEach(function (x) { delete c[x]; });
    try { root.localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) {}
  }
  // {min, km} | {none:true} (could not be found) | null (not looked up yet)
  DT.cached = function (address) {
    var v = load()[keyOf(address)]; if (!v || (v.none && Date.now() - v.at > RETRY_MS)) return null; return v;
  };
  function json(url) { return root.fetch(url, { credentials: "omit", referrerPolicy: "origin" }).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }); }
  function geocode(q, local) {
    var run = chain.then(function () { return new Promise(function (ok) { setTimeout(ok, Math.max(0, last + DT.gapMs - Date.now())); }); }).then(function () {
      last = Date.now();
      return json("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=ca" + (local ? BOX : "") + "&q=" + encodeURIComponent(q));
    });
    chain = run.catch(function () {});
    return run.then(function (l) { return l && l[0] ? { lat: +l[0].lat, lon: +l[0].lon } : null; });
  }
  // resolves to {min, km} or {none:true}; a network / service error resolves null and is not cached
  DT.lookup = function (address) {
    if (!DT.usable(address)) return Promise.resolve({ none: true });
    var k = keyOf(address), hit = DT.cached(address); if (hit) return Promise.resolve(hit);
    if (pending[k]) return pending[k];
    var qs = DT.queries(address);
    var find = function (i) { return geocode(qs[i].q, qs[i].local).then(function (p) { return p || (i + 1 < qs.length ? find(i + 1) : null); }); };
    pending[k] = find(0).then(function (to) {
        if (!to) return { none: true };
        return json("https://router.project-osrm.org/route/v1/driving/" + VGH.lon + "," + VGH.lat + ";" + to.lon + "," + to.lat + "?overview=false").then(function (d) {
          var r = d && d.routes && d.routes[0]; return r ? { min: Math.max(1, Math.round(r.duration / 60)), km: Math.round(r.distance / 100) / 10 } : { none: true };
        });
    }).then(function (v) { v.at = Date.now(); store(k, v); delete pending[k]; return v; }, function () { delete pending[k]; return null; });
    return pending[k];
  };
  DT.html = function (address, v, esc) {
    if (!v || v.none || !DT.clean(address)) return "";
    var e = esc || function (x) { return x; };
    return '<a class="drivepill no-print" href="' + e(DT.directionsUrl(address)) + '" target="_blank" rel="noopener noreferrer" title="Typical drive from Victoria General Hospital (no live traffic). Click for directions in Google Maps. Data \u00A9 OpenStreetMap contributors">\uD83D\uDE97 ~' + v.min + " min \u00B7 " + v.km + " km from VGH</a>";
  };
  root.DT = DT; if (typeof module !== "undefined" && module.exports) module.exports = DT;
})(typeof window !== "undefined" ? window : globalThis);
