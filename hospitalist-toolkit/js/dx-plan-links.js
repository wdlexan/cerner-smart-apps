/* Inline "Dx Plan" links beside matched problems on the Rounding notebook's Problems tab. Shown only while Dx Plan is ON (and the Assistant level is not Off).
   Needs js/dx-plan.js. Clicking one opens the Dx Plan tab with that guideline searched. */
(function () {
  "use strict";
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
          try { localStorage.setItem(DP.QUERY_KEY, g.name); } catch (e) {}
          if (window.parent !== window) window.parent.postMessage({ type: "HT_OPEN_MODULE_LINK", tool: "dxplan" }, location.origin);
          else location.href = "../dxplan/index.html";
        };
        row.appendChild(b);
      });
    });
  }
  function later() { clearTimeout(timer); timer = setTimeout(decorate, 250); }
  new MutationObserver(later).observe(document.body, { childList: true, subtree: true });
  document.addEventListener("input", later);
  window.addEventListener("storage", function (e) { if (e.key === DP.ON_KEY || e.key === "tk_assistant_level") later(); });
  fetch("../../data/guidelines.json").then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) { list = d; later(); }, function () {});
})();
