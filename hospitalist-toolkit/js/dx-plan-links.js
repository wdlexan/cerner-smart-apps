/* Inline "Dx Plan" links beside matched problems on the Rounding notebook's Problems tab. Shown only while the Assistant "Dx Plan Agent" switch is on.
   Needs js/dx-plan.js. Clicking one opens the Dx Plan pop-out window (js/dx-plan-popout.js) with that guideline searched. */
(function () {
  "use strict";
  var VER = String((document.currentScript || {}).src || "").split("?")[1] || "";   // data file versioned with this script
  var DP = window.DxPlan, list = null, timer = 0;
  if (!DP || !document.body) return;
  function decorate() {
    [].forEach.call(document.querySelectorAll(".dxplink"), function (b) { if (!DP.active()) b.remove(); });
    if (!list || !DP.active()) return;
    [].forEach.call(document.querySelectorAll(".probcard.act"), function (card) {
      var input = card.querySelector(".ptitle"), row = card.querySelector(".row"); if (!input || !row) return;
      var text = input.value != null ? input.value : input.textContent, hits = DP.match(list, [{ text: text, source: "notebook" }]);
      var want = hits.map(function (h) { return h.id; }).join(",");
      if (card.getAttribute("data-dxp") === want && (!want || card.querySelector(".dxplink"))) return;
      card.setAttribute("data-dxp", want);
      [].forEach.call(card.querySelectorAll(".dxplink"), function (b) { b.remove(); });
      hits.forEach(function (h) {
        var g = list.filter(function (x) { return x.id === h.id; })[0], b = document.createElement("button");
        b.type = "button"; b.className = "sm dxplink no-print"; b.textContent = "Dx Plan: " + g.aliases[0].toUpperCase(); b.title = "Open the suggested plan for " + g.name;
        b.onclick = function () {
          var S = null; try { S = JSON.parse(localStorage.getItem("rounding-notebook-v1")); } catch (e) {}
          var pid = (typeof curP === "function" && curP() && curP().id) || (S && S.cur) || "";   // a problems pop-out shows its own patient
          window.DxPop.open({ base: "../../", q: g.name, pid: pid });
        };
        row.appendChild(b);
      });
    });
  }
  function later() { clearTimeout(timer); timer = setTimeout(decorate, 250); }
  new MutationObserver(later).observe(document.body, { childList: true, subtree: true });
  document.addEventListener("input", later);
  window.addEventListener("storage", function (e) { if (/^tk_assist/.test(e.key || "")) later(); });
  fetch("../../data/guidelines.json?" + VER).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) { list = d; later(); }, function () {});
})();
