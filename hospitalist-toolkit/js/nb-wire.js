/* Wires one toolkit tab to the Rounding notebook (needs js/nb-bridge.js and js/nb-modules.js first).
   Include on a tab page as:  <script src="../../js/nb-wire.js?v=..." data-nb="asplenia"></script>  (last script on the page).
   Adds the "From the Rounding notebook" card at the top and an "Insert Plan into Daily Note" button next to the tab's own copy / add button.
   The plan lines come from each tab's own note or plan builder; js/nb-bridge.js cleans them (plain bullets, no Treat: prefix, no parenthetical glosses) and skips lines already in today's note. */
(function () {
  "use strict";
  var key = (document.currentScript && document.currentScript.getAttribute("data-nb")) || "";
  var NM = window.NBModules, NB = window.NBBridge; if (!NM || !NB || !NM.MODULES[key]) return;
  var $ = function (s) { return document.querySelector(s); };
  var safe = function (f) { try { return f() || []; } catch (e) { return []; } };
  var fromPlanSection = function (t) { var on = false, out = []; String(t || "").split("\n").forEach(function (l) { if (/^\s*PLAN\s*:?\s*$/.test(l)) { on = true; return; } if (on && /^\s*-\s+/.test(l)) out.push(l); }); return out; };
  var PLAN = {
    asplenia: function () { return typeof state !== "undefined" && state.note ? state.note.planLines() : []; },
    sbo: function () { return typeof state !== "undefined" && state.note ? state.note.planLines() : []; },
    liver: function () { return typeof LIVER_NOTE !== "undefined" ? LIVER_NOTE.planLines() : []; },
    dementia: function () { return typeof buildNote === "function" ? fromPlanSection(buildNote()) : []; },
    ibd: function () {
      var out = [], ps = ($("#pathsum") || {}).textContent || ""; if (ps.trim()) out.push("Treatment pathway: " + ps.split(" | ")[0].trim());
      var a = window.__ibdAlerts ? window.__ibdAlerts() : []; return out.concat(a);
    },
    edr: function () { var ta = $(".edr-summary"); if (!ta) return []; return ta.value.split("\n").filter(function (l) { return /^(?:Red criteria|Amber criteria|Not yet assessed|Refeeding risk|Service|Admission steps|Discharge plan|Suicide)/.test(l); }); },
    adrenal: function () { return window.__nbAdrenal ? window.__nbAdrenal.plan() : []; }
  };
  var ANCHOR = { asplenia: "#note", sbo: "#note", liver: "#note", dementia: "#copyNote", ibd: "#copy", edr: ".edr-copy", adrenal: "#addReg" };
  var mounted = NM.mount(key, { onUpdate: function (found) { if (key === "adrenal" && window.__nbAdrenal) window.__nbAdrenal.preselect(found.stress && found.stress.text); } });
  function place() {
    var a = $(ANCHOR[key]); if (!a) return; var host = a.parentNode;
    if (key === "asplenia" || key === "sbo" || key === "liver") { if (!a.querySelector(".nb-ins")) { var row = document.createElement("div"); row.style.cssText = "margin-top:8px"; row.appendChild(NM.button(key, PLAN[key])); a.appendChild(row); } return; }
    if (host.querySelector(".nb-ins")) return;
    var b = NM.button(key, PLAN[key]); b.style.marginLeft = "8px"; host.insertBefore(b, a.nextSibling);
  }
  place();
  new MutationObserver(function () { clearTimeout(place.t); place.t = setTimeout(place, 120); }).observe(document.body, { childList: true, subtree: true });
  window.__nbWire = { key: key, plan: PLAN[key], mounted: mounted };
})();
