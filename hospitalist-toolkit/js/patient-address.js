/* Patient address -> Google Maps (classic script, no DOM: window.PA + module.exports).
   PA.url("432-4680 Elk Lake Dr, Victoria, BC V8Z 5M1") -> "https://www.google.com/maps/search/?api=1&query=432-4680%20Elk%20Lake%20Dr%2C%20Victoria%2C%20BC%20V8Z%205M1"
   The default query is the address exactly as typed (trimmed, spaces collapsed). PA.url(a,{normalize:true}) rewrites "unit-street" to "street, Unit unit" for use if a raw search ever fails.
   PA.html(address, esc) -> the compact map link (hidden-looking/disabled when empty), target=_blank + rel=noopener noreferrer. */
(function (root) {
  "use strict";
  var PA = {};
  PA.clean = function (s) { return String(s == null ? "" : s).replace(/[\u00A0\u2000-\u200A\u202F]/g, " ").replace(/\s+/g, " ").trim(); };
  // "432-4680 Elk Lake Dr, Victoria" -> "4680 Elk Lake Dr, Unit 432, Victoria"; "#432 4680 Elk Lake Dr" is handled too. Anything else is returned unchanged.
  PA.normalizeUnit = function (s) {
    var a = PA.clean(s), m = a.match(/^(?:(?:unit|apt|suite|ste)\.?\s*|#\s*)?(\d{1,5}[A-Za-z]?)\s*[-\u2013\u2014]\s*(\d{1,6}[A-Za-z]?\s+[^,]+?)(\s*(?:,.*)?)$/i);
    return m ? m[2].trim() + ", Unit " + m[1] + m[3] : a;
  };
  PA.url = function (raw, opts) {
    var a = PA.clean(raw); if (!a) return "";
    if (opts && opts.normalize) a = PA.normalizeUnit(a);
    return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(a);
  };
  PA.html = function (address, esc) {
    var u = PA.url(address), e = esc || function (x) { return x; };
    if (!u) return '<a class="mapbtn sm disabled" aria-disabled="true" title="Enter an address to open it in Google Maps" style="opacity:.4;pointer-events:none;text-decoration:none">\uD83D\uDCCD</a>';
    return '<a class="mapbtn sm" href="' + e(u) + '" target="_blank" rel="noopener noreferrer" title="Open in Google Maps" aria-label="Open address in Google Maps" style="text-decoration:none">\uD83D\uDCCD</a>';
  };
  root.PA = PA; if (typeof module !== "undefined" && module.exports) module.exports = PA;
})(typeof window !== "undefined" ? window : globalThis);
