/* Ward phone lookup (classic script: window.WardPhones + module.exports, no DOM).
   Location strings such as "S4B-VGH S413 P" -> ward code "S4B" (text before "-VGH"; the room number and trailing bed letter are ignored)
   -> normalized key "4B South" -> extension. Format [S|N][floor][side]: S = South, N = North.
   Add wards in WARDS (key = "<floor><side> <North|South>", value = extension). Use ALIASES for any other spelling that must map to a key
   (e.g. a wing labelled differently in the directory). Only wards listed here ever get a link; unknown wards show no tel: link. */
(function (root) {
  "use strict";
  var WARDS = {
    "4B South": "14433"
    /* add the rest of the VGH ward directory here, e.g. "4A South": "1xxxx", "4A North": "1xxxx" */
  };
  var ALIASES = {
    /* explicit overrides, keys compared upper-case with spaces removed: "S4B": "4B South" */
  };
  var SIDE = { S: "South", N: "North" };
  var norm = function (s) { return String(s == null ? "" : s).toUpperCase().replace(/\s+/g, ""); };
  /* ward code from a location string: the part before "-VGH" (or any "-site" suffix), first token only */
  function wardCode(loc) {
    var s = String(loc == null ? "" : loc).trim();
    var m = s.match(/^\s*([A-Za-z0-9 ]+?)\s*-\s*[A-Za-z]{2,5}\b/) || s.match(/^\s*([SN]\d{1,2}[A-Z])\b/i);
    return m ? m[1].replace(/\s+/g, "") : "";
  }
  /* normalized directory key from a ward code or label: "S4B", "4B South", "South 4B", "4B-South" -> "4B South"; "" when not understood */
  function keyOf(code) {
    var raw = String(code == null ? "" : code).trim(), n = norm(raw);
    if (!n) return "";
    if (ALIASES[n]) return ALIASES[n];
    var m;
    if ((m = n.match(/^([SN])(\d{1,2})([A-Z])$/))) return m[2] + m[3] + " " + SIDE[m[1]];
    if ((m = n.match(/^(\d{1,2})([A-Z])[-,]?(SOUTH|NORTH)$/))) return m[1] + m[2] + " " + (m[3] === "SOUTH" ? "South" : "North");
    if ((m = n.match(/^(SOUTH|NORTH)[-,]?(\d{1,2})([A-Z])$/))) return m[2] + m[3] + " " + (m[1] === "SOUTH" ? "South" : "North");
    return "";
  }
  /* -> {label:"4B South", ext:"14433", tel:"tel:14433", code:"S4B"} or null when the ward is not in the directory */
  function lookup(loc) {
    var code = wardCode(loc), key = keyOf(code) || keyOf(loc);
    if (!key || !Object.prototype.hasOwnProperty.call(WARDS, key)) return null;
    var ext = WARDS[key];
    return { label: key, ext: ext, tel: "tel:" + ext, code: code };
  }
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  /* "<a class="wardtel" href="tel:14433">4B South · 14433</a>" or "" (never a broken link) */
  function html(loc) {
    var w = lookup(loc);
    return w ? '<a class="wardtel no-print-link" href="' + esc(w.tel) + '" title="Call the ward desk (' + esc(w.label) + ')" onclick="event.stopPropagation()">' + esc(w.label) + " \u00B7 " + esc(w.ext) + "</a>" : "";
  }
  var api = { WARDS: WARDS, ALIASES: ALIASES, wardCode: wardCode, keyOf: keyOf, lookup: lookup, html: html };
  root.WardPhones = api; if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
