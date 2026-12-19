/* Patient phone number (classic script, no DOM: window.PP + module.exports). Stored as p.phone (a string; the home phone the admission note parser already fills).
   PP.format("250-555-0199") -> "(250) 555-0199"; PP.tel(...) -> "tel:2505550199" (digits only, a leading "+" kept; 11 digits starting 1 -> +1...);
   PP.fromTelecom(Patient.telecom) -> the phone from a FHIR Patient (home first, then mobile, then any phone); PP.html(p, esc) -> the line shown under the patient's name. */
(function (root) {
  "use strict";
  var PP = {};
  var digits = function (s) { return String(s == null ? "" : s).replace(/[\u00A0\u2000-\u200A\u202F]/g, " ").replace(/\D/g, ""); };
  PP.digits = digits;
  PP.format = function (s) {
    var raw = String(s == null ? "" : s).replace(/[\u00A0\u2000-\u200A\u202F]/g, " ").trim(); if (!raw) return "";
    var m = raw.match(/^(.*?)(?:\s*(?:x|ext\.?|#)\s*(\d{1,6}))?$/i), d = digits(m[1]), ext = m[2] ? " x" + m[2] : "";
    if (d.length === 11 && d[0] === "1") d = d.slice(1);
    if (d.length === 10) return "(" + d.slice(0, 3) + ") " + d.slice(3, 6) + "-" + d.slice(6) + ext;
    if (d.length === 7) return d.slice(0, 3) + "-" + d.slice(3) + ext;
    return raw;                                   // unrecognised shape: keep what was typed
  };
  PP.tel = function (s) {
    var raw = String(s || "").trim(), m = raw.match(/^(.*?)(?:\s*(?:x|ext\.?|#)\s*(\d{1,6}))?$/i), d = digits(m[1]); if (!d) return "";
    var plus = /^\s*\+/.test(m[1]) || (d.length === 11 && d[0] === "1");
    return "tel:" + (plus ? "+" : "") + d + (m[2] ? ";ext=" + m[2] : "");
  };
  PP.fromTelecom = function (arr) {
    var ph = (Array.isArray(arr) ? arr : []).filter(function (t) { return t && t.system === "phone" && digits(t.value).length >= 7; });
    var pick = function (u) { return ph.filter(function (t) { return t.use === u; })[0]; };
    var t = pick("home") || pick("mobile") || ph[0]; return t ? PP.format(t.value) : "";
  };
  PP.html = function (p, esc, editFn) {
    var ph = p && p.phone ? PP.format(p.phone) : "";
    if (!ph) return editFn ? '<div class="ppline no-print"><a href="#" class="mut" style="font-size:10.5px" title="No phone number — click to add" onclick="event.stopPropagation();' + editFn + ';return false">+ phone</a></div>' : "";
    return '<div class="ppline"><a href="' + esc(PP.tel(ph)) + '" class="mut" style="font-size:11px;white-space:nowrap" title="Call ' + esc(ph) + '" onclick="event.stopPropagation()">☎ ' + esc(ph) + "</a></div>";
  };
  root.PP = PP; if (typeof module !== "undefined" && module.exports) module.exports = PP;
})(typeof window !== "undefined" ? window : globalThis);
