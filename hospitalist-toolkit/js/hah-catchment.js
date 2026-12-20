/* Hospital at Home (HaH) catchment: VGH vs RJH. Classic script, no DOM: window.HahCatchment + module.exports.
   Rules: Island Health HaH catchment map (revised Sept 2022). Deterministic, 100% client-side: no postal-code table, no geocoding.
   getHaHCatchment(text) -> { site: 'VGH' | 'RJH' | 'AMBIGUOUS' | 'OUT_OF_AREA', note }
   Split communities need a side word in the text (west / east, or south / north for Saanichton); without one the answer is AMBIGUOUS and the note says what to ask.
   Unverified decision support: confirm with the HaH program when the answer matters. */
(function (root) {
  "use strict";
  /* whole communities. names are matched as whole phrases (lower-case, punctuation stripped) */
  var COMMUNITIES = [
    { name: "View Royal", site: "VGH", names: ["view royal"] },
    { name: "Colwood", site: "VGH", names: ["colwood"] },
    { name: "Langford", site: "VGH", names: ["langford"] },
    { name: "Metchosin", site: "VGH", names: ["metchosin"] },
    { name: "Highlands", site: "VGH", names: ["highlands", "the highlands"] },
    { name: "Brentwood", site: "VGH", names: ["brentwood", "brentwood bay"] },
    { name: "Sidney / North Saanich", site: "VGH", names: ["sidney", "north saanich"] },
    { name: "Oak Bay", site: "RJH", names: ["oak bay"] },
    { name: "Gordon Head", site: "RJH", names: ["gordon head"] },
    { name: "Cordova Bay", site: "RJH", names: ["cordova bay"] },
    { name: "Broadmead", site: "RJH", names: ["broadmead"] },
    { name: "Vic West", site: "RJH", names: ["vic west", "victoria west"] }
  ];
  /* communities split by a street. west/east = side of the street (Saanichton: south = inside the 30-min boundary at Island View Rd) */
  var SPLITS = [
    { name: "Esquimalt", names: ["esquimalt"], street: "Lampson St", re: /\blampson\b/, west: "VGH", east: "RJH",
      westNote: "Esquimalt west of Lampson St is in the VGH catchment.", eastNote: "Esquimalt east of Lampson St is in the RJH catchment.", ask: "Esquimalt is split at Lampson St: ask whether the home is west or east of Lampson St." },
    { name: "Royal Oak", names: ["royal oak"], street: "Wilkinson Rd (at Highway 17)", re: /\bwilkinson\b/, west: "VGH", east: "RJH",
      westNote: "Royal Oak west of Wilkinson Rd is in the VGH catchment.", eastNote: "Royal Oak east of Wilkinson Rd at Highway 17 is in the RJH catchment.", ask: "Royal Oak is split at Wilkinson Rd (at Highway 17): ask whether the home is west or east of Wilkinson Rd." }
  ];
  var SAANICHTON = { name: "Saanichton", names: ["saanichton"] };

  var OPTIONS = [
    { value: "View Royal", label: "View Royal" }, { value: "Colwood", label: "Colwood" }, { value: "Langford", label: "Langford" }, { value: "Metchosin", label: "Metchosin" },
    { value: "Highlands", label: "Highlands" }, { value: "Esquimalt west of Lampson St", label: "Esquimalt: west of Lampson St" }, { value: "Royal Oak west of Wilkinson Rd", label: "Royal Oak: west of Wilkinson Rd" },
    { value: "Brentwood", label: "Brentwood" }, { value: "Sidney", label: "Sidney" }, { value: "North Saanich", label: "North Saanich" },
    { value: "Oak Bay", label: "Oak Bay" }, { value: "Gordon Head", label: "Gordon Head" }, { value: "Cordova Bay", label: "Cordova Bay" }, { value: "Broadmead", label: "Broadmead" },
    { value: "Royal Oak east of Wilkinson Rd", label: "Royal Oak: east of Wilkinson Rd at Highway 17" }, { value: "Saanichton south of Island View Rd (within 30 min)", label: "Saanichton: Island View Rd and south (30-min boundary)" },
    { value: "Saanichton north of Island View Rd (beyond 30 min)", label: "Saanichton: north of Island View Rd" },
    { value: "Esquimalt east of Lampson St", label: "Esquimalt: east of Lampson St" }, { value: "Vic West", label: "Vic West" }
  ];

  function norm(s) { return " " + String(s == null ? "" : s).toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim() + " "; }
  function has(t, phrase) { return t.indexOf(" " + phrase + " ") >= 0; }
  function anyName(t, names) { return names.some(function (n) { return has(t, n); }); }
  function side(t) { /* -> "west" | "east" | "both" | "" */
    var w = /\b(west|w)\b/.test(t) || /\bwestern\b/.test(t), e = /\b(east|e)\b/.test(t) || /\beastern\b/.test(t);
    return w && e ? "both" : w ? "west" : e ? "east" : "";
  }
  function res(site, note) { return { site: site, note: note }; }

  function getHaHCatchment(input) {
    var t = norm(input);
    if (!t.trim()) return res("AMBIGUOUS", "Enter or pick a community.");
    var hits = [], s = side(t);
    SPLITS.forEach(function (sp) {
      if (!anyName(t, sp.names) && !(sp.re.test(t) && sp.name === "Esquimalt")) return;
      if (s === "west") hits.push({ site: sp.west, note: sp.westNote });
      else if (s === "east") hits.push({ site: sp.east, note: sp.eastNote });
      else hits.push({ site: "AMBIGUOUS", note: sp.ask });
    });
    if (anyName(t, SAANICHTON.names)) {
      var south = /\b(south|within|inside|before)\b/.test(t) || /\b30 min/.test(t) && !/\b(beyond|past|north|outside)\b/.test(t), north = /\b(north|beyond|past|outside)\b/.test(t);
      if (south && north) hits.push({ site: "AMBIGUOUS", note: "Saanichton: both sides of Island View Rd were mentioned. Confirm which side of Island View Rd the home is on." });
      else if (south) hits.push({ site: "RJH", note: "Saanichton at or south of Island View Rd (inside the 30-minute boundary) is in the RJH catchment." });
      else if (north) hits.push({ site: "OUT_OF_AREA", note: "Saanichton north of Island View Rd is beyond the 30-minute boundary: outside the HaH catchment. Confirm with the HaH program." });
      else hits.push({ site: "AMBIGUOUS", note: "Saanichton: the 30-minute boundary is Island View Rd. Confirm whether the home is at / south of Island View Rd or beyond it." });
    }
    COMMUNITIES.forEach(function (c) { if (anyName(t, c.names)) hits.push({ site: c.site, note: c.name + " is in the " + c.site + " catchment." }); });
    if (!hits.length) {
      if (has(t, "saanich") || has(t, "central saanich")) return res("AMBIGUOUS", "Saanich is split between both catchments (Gordon Head, Cordova Bay, Broadmead and Royal Oak east are RJH; Brentwood, Royal Oak west and North Saanich are VGH). Ask for the neighbourhood.");
      return res("OUT_OF_AREA", "Not in the Island Health HaH catchment list (revised Sept 2022). Confirm with the HaH program.");
    }
    var sites = {}; hits.forEach(function (h) { sites[h.site] = 1; });
    var keys = Object.keys(sites);
    if (keys.length === 1) return res(keys[0], hits.map(function (h) { return h.note; }).join(" "));
    var amb = hits.filter(function (h) { return h.site === "AMBIGUOUS"; });
    return res("AMBIGUOUS", amb.length ? amb[0].note : "More than one community was mentioned and they fall in different catchments: " + hits.map(function (h) { return h.note; }).join(" "));
  }
  function label(site) { return site === "VGH" ? "VGH HaH" : site === "RJH" ? "RJH HaH" : site === "AMBIGUOUS" ? "Confirm side" : "Out of area"; }
  root.HahCatchment = { getHaHCatchment: getHaHCatchment, label: label, OPTIONS: OPTIONS, COMMUNITIES: COMMUNITIES, SPLITS: SPLITS, REVISED: "Sept 2022" };
  if (typeof module !== "undefined" && module.exports) module.exports = root.HahCatchment;
})(typeof window !== "undefined" ? window : globalThis);
