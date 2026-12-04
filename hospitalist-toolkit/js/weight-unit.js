/* kg | lbs weight toggle + weight text parser. Classic script: window.TKWeight + module.exports (parse / conversions only under Node).
   Kilograms are ALWAYS the stored value: the original weight <input> keeps holding kg, so every calculator (Cockcroft-Gault CrCl, BMI, mg/kg dosing, notebook / FHIR sync) reads it unchanged.
   In lbs mode the original input is hidden and a lbs box is shown; typing there writes round1(lbs / 2.20462) into the kg input and fires input + change. The lbs box keeps exactly what was typed,
   so toggling back and forth never recomputes from a rounded value (no drift). Autofill that sets the kg input's .value is mirrored into the lbs box. Unit preference: localStorage 'tk_weight_unit'.
   Which inputs: number inputs whose id is wt / weight / kg / kWt / dWt / n-weight / m-weight / ix-wt / npo-wt / vt-kg / o-kg, or data-k="weight". Inputs added later (re-rendered tabs) are picked up by a MutationObserver. */
(function (root) {
  "use strict";
  var LB = 2.20462, KEY = "tk_weight_unit";
  var r1 = function (n) { return Math.round(n * 10) / 10; };
  var toKg = function (lbs) { return r1(lbs / LB); }, toLbs = function (kg) { return r1(kg * LB); };
  /* "Wt: 82 kg", "Weight 180 lbs", "180 lb", "80.5kg", "weight is 176 pounds" -> kg (1 dp) or null. Without a weight word a bare number needs its unit. */
  function parse(text, defUnit) {
    var t = String(text == null ? "" : text), m;
    m = /(?<![A-Za-z])(?:body\s+)?(?:weight|wt)\b\s*(?:on admission\s*)?[:=\-]?\s*(?:is\s+)?(\d{2,3}(?:\.\d{1,2})?)\s*(kgs?|kilograms?|lbs?|pounds?|#)?/i.exec(t);
    if (m) { var u = (m[2] || defUnit || "kg").toLowerCase(), v = +m[1]; return /^(lb|pound|#)/.test(u) ? toKg(v) : r1(v); }
    m = /(?<![\w.])(\d{2,3}(?:\.\d{1,2})?)\s*(kgs?|kilograms?|lbs?|pounds?)\b/i.exec(t);
    if (m) { var v2 = +m[1]; return /^(lb|pound)/i.test(m[2]) ? toKg(v2) : r1(v2); }
    return null;
  }
  var api = { LB_PER_KG: LB, toKg: toKg, toLbs: toLbs, parse: parse };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof document === "undefined") return;
  root.TKWeight = api;

  var ID_RE = /^(?:[a-z]{1,3}[-_])?(?:kg|wt|weight)$|^[kd]wt$/i;
  var unit = function () { try { return localStorage.getItem(KEY) === "lbs" ? "lbs" : "kg"; } catch (e) { return "kg"; } };
  var setUnit = function (u) { try { localStorage.setItem(KEY, u); } catch (e) {} };
  var FIELDS = [];
  var nativeVal = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");

  function isWeight(el) { return el && el.tagName === "INPUT" && (el.type === "number" || el.type === "text") && !el.__tkwu && (ID_RE.test(el.id || "") || (el.dataset && el.dataset.k === "weight")); }

  function enhance(el) {
    if (!isWeight(el)) return; el.__tkwu = 1;
    var wrap = document.createElement("span"), seg = document.createElement("span"), lb = document.createElement("input"), eq = document.createElement("span"), busy = false, typed = "";
    wrap.style.cssText = "display:inline-flex;gap:4px;align-items:center;vertical-align:middle;margin-left:4px;font-size:12px";
    seg.style.cssText = "display:inline-flex;border:1px solid #94a3b8;border-radius:6px;overflow:hidden";
    ["kg", "lbs"].forEach(function (u) { var b = document.createElement("button"); b.type = "button"; b.textContent = u; b.dataset.u = u; b.title = "Show weight in " + u + " (stored as kg)"; b.style.cssText = "border:0;padding:0 7px;line-height:20px;font-size:12px;cursor:pointer;background:transparent;color:inherit"; seg.appendChild(b); });
    lb.type = "text"; lb.inputMode = "decimal"; lb.placeholder = "lbs"; lb.setAttribute("aria-label", "Weight in pounds"); lb.style.cssText = "width:" + (el.style.width || "70px") + ";display:none";
    eq.style.cssText = "color:#64748b;white-space:nowrap"; wrap.appendChild(seg); wrap.appendChild(lb); wrap.appendChild(eq);
    el.insertAdjacentElement("afterend", wrap);

    function kgNow() { var n = parseFloat(nativeVal.get.call(el)); return isFinite(n) ? n : null; }
    function paint() {
      var u = unit(), k = kgNow();
      el.style.display = u === "lbs" ? "none" : ""; lb.style.display = u === "lbs" ? "" : "none";
      Array.prototype.forEach.call(seg.children, function (b) { var on = b.dataset.u === u; b.style.background = on ? "#0b6bcb" : "transparent"; b.style.color = on ? "#fff" : "inherit"; b.setAttribute("aria-pressed", on); });
      if (u === "lbs") {
        // keep what the user typed if it still maps to the stored kg (no rounding drift); otherwise show kg x 2.20462
        var tk = typed === "" ? null : toKg(parseFloat(typed));
        if (!(typed !== "" && tk === k)) { typed = k == null ? "" : String(toLbs(k)); }
        lb.value = typed; eq.textContent = k == null ? "" : "= " + k + " kg";
      } else eq.textContent = "";
    }
    function writeKg(kg) { busy = true; try { nativeVal.set.call(el, kg == null ? "" : String(kg)); el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); } finally { busy = false; } }
    lb.addEventListener("input", function () {
      var raw = lb.value.trim(); typed = raw;
      if (raw === "") { writeKg(null); eq.textContent = ""; return; }
      var n = parseFloat(raw), kg;
      if (/kg|kilo/i.test(raw)) { kg = parse(raw, "kg"); } else if (/[a-z#]/i.test(raw)) { kg = parse(raw, "lbs"); } else kg = isFinite(n) ? toKg(n) : null;   // "82 kg" or "180 lb" typed in the box converts too
      if (kg == null) { eq.textContent = ""; return; }
      writeKg(kg); eq.textContent = "= " + kg + " kg";
    });
    lb.addEventListener("blur", function () { var k = kgNow(); if (unit() === "lbs" && k != null && /[a-z#]/i.test(lb.value)) { typed = String(toLbs(k)); lb.value = typed; } });
    seg.addEventListener("click", function (e) { var b = e.target.closest("button[data-u]"); if (!b) return; setUnit(b.dataset.u); FIELDS.forEach(function (f) { f.paint(); }); });
    // autofill: code sets el.value = kg -> mirror into the lbs box
    Object.defineProperty(el, "value", { configurable: true, get: function () { return nativeVal.get.call(el); }, set: function (v) { nativeVal.set.call(el, v); if (!busy) { typed = ""; paint(); } } });
    el.addEventListener("input", function () { if (!busy) { typed = ""; paint(); } });
    FIELDS.push({ paint: paint, el: el }); paint();
  }
  function scan(rootEl) { var list = (rootEl.querySelectorAll ? rootEl.querySelectorAll("input") : []); Array.prototype.forEach.call(list, enhance); if (rootEl.tagName === "INPUT") enhance(rootEl); }
  function start() {
    scan(document);
    new MutationObserver(function (ms) { ms.forEach(function (m) { Array.prototype.forEach.call(m.addedNodes, function (n) { if (n.nodeType === 1) scan(n); }); }); FIELDS = FIELDS.filter(function (f) { return document.contains(f.el); }); }).observe(document.body, { childList: true, subtree: true });
    window.addEventListener("storage", function (e) { if (e.key === KEY) FIELDS.forEach(function (f) { f.paint(); }); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})(typeof window !== "undefined" ? window : globalThis);
