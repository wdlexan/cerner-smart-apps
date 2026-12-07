/* Shared acid-base analyzer (classic script, no DOM): window.AcidBase + window.analyzeAcidBase + module.exports.
   Used by the Acid-Base tab (tools/acidbase/app.js, broadcasts typed values) and by the Rounding notebook's "Suggested tests & workup" /
   "Suggested treatments & orders" (js/test-suggest.js, js/treatment-suggest.js).
   analyzeAcidBase(parsed, opts) -> {anionGap, correctedAnionGap, deltaAG, deltaHCO3, deltaRatio, expectedPCO2, compensation, osmolarGap, disorders[], suggestedWorkup[], suggestedTreatments[]}
     parsed = {Na,K,Cl,HCO3,pH,pCO2,Albumin,Glucose,Lactate,Cr,eGFR (+ optional Osm,Urea,Ethanol,BHB)}  SI units: mmol/L, albumin g/L, Cr umol/L, pCO2 mmHg, osm mmol/kg
     opts   = {text (note text, for "vomiting"), aki (true when the caller already knows about AKI), source ('labs'|'manual'), label}
   suggestedWorkup     = [{key,name,group,why:[string]}]                (same shape as TS.suggest items)
   suggestedTreatments = [{key,group,name,action,why:[{t,amb}]}]        (same shape as TX.suggest items; action = clean string, no "Treat:" prefix, no rationale in the note)
   analyzeFromLabList(labs, opts) parses the notebook lab list ({name,value,unit,date,time}) then analyzes it; opts.manual (a payload from the Acid-Base tab, see makePayload) is analyzed too and merged in.
   Live sync: the Acid-Base tab writes makePayload(...) to localStorage "tk_active_acid_base_result" (saveManual) and posts {type:'tk_acid_base_result',payload}; the notebook listens to `storage` / `message`.
   A manual payload carries no patient identity, so it expires after MANUAL_TTL_H hours and is labelled "Acid-Base tool" on its badges. Unverified decision support: check local protocols. */
(function (root) {
'use strict';
var GROUP = 'ACID-BASE & ELECTROLYTES', STORE_KEY = 'tk_active_acid_base_result', MANUAL_TTL_H = 2;
function num(v) { var x = parseFloat(String(v == null ? '' : v).replace(/^[<>]=?/, '')); return isNaN(x) ? null : x; }
function r1(x) { return Math.round(x * 10) / 10; }
function r2(x) { return Math.round(x * 100) / 100; }
function pick(o, names) { for (var i = 0; i < names.length; i++) { var v = num(o[names[i]]); if (v != null) return v; } return null; }
function has(text, re) { return !!text && re.test(String(text)) && !/\b(no|not|denies|without|nil)\b[^.\n;]{0,20}\b(vomit\w*|emesis)\b/i.test(String(text)); }

function analyzeAcidBase(parsed, opts) {
  parsed = parsed || {}; opts = opts || {};
  var Na = pick(parsed, ['Na', 'na']), K = pick(parsed, ['K', 'k']), Cl = pick(parsed, ['Cl', 'cl']), pH = pick(parsed, ['pH', 'ph']), pCO2 = pick(parsed, ['pCO2', 'pco2']),
      Alb = pick(parsed, ['Albumin', 'albumin', 'alb']), Glu = pick(parsed, ['Glucose', 'glucose']), Lac = pick(parsed, ['Lactate', 'lactate']),
      Cr = pick(parsed, ['Cr', 'creatinine']), eGFR = pick(parsed, ['eGFR', 'egfr']), Osm = pick(parsed, ['Osm', 'osm']), Urea = pick(parsed, ['Urea', 'urea']),
      Eth = pick(parsed, ['Ethanol', 'ethanol']), BHB = pick(parsed, ['BHB', 'bhb']), HCO3 = pick(parsed, ['HCO3', 'hco3', 'tCO2']);
  if (HCO3 == null && pH != null && pCO2 != null) HCO3 = r1(0.0307 * pCO2 * Math.pow(10, pH - 6.1));
  var tag = opts.label || (opts.source === 'manual' ? 'Acid-Base tool' : '');
  var o = { anionGap: null, correctedAnionGap: null, deltaAG: null, deltaHCO3: null, deltaRatio: null, expectedPCO2: null, compensation: '', osmolarGap: null,
            disorders: [], suggestedWorkup: [], suggestedTreatments: [], values: { Na: Na, K: K, Cl: Cl, HCO3: HCO3, pH: pH, pCO2: pCO2, Albumin: Alb, Glucose: Glu, Lactate: Lac, Cr: Cr, eGFR: eGFR } };
  var ag = null, agUse = null;
  if (Na != null && Cl != null && HCO3 != null) {
    ag = Na - (Cl + HCO3); o.anionGap = r1(ag); agUse = ag;
    if (Alb != null) { agUse = ag + 0.25 * (40 - Alb); o.correctedAnionGap = r1(agUse); }
    o.deltaAG = r1(agUse - 12); o.deltaHCO3 = r1(24 - HCO3);
    if (o.deltaHCO3 > 0) o.deltaRatio = r2((agUse - 12) / (24 - HCO3));
  }
  var agShow = agUse != null ? r1(agUse) : null;   // the corrected gap when albumin is known, else the raw gap: it drives every threshold and badge
  // Winter's formula (metabolic acidosis): expected pCO2 = 1.5 x HCO3 + 8 (+/- 2)
  if (HCO3 != null && HCO3 < 22 && pCO2 != null) {
    var ex = 1.5 * HCO3 + 8; o.expectedPCO2 = r1(ex);
    o.compensation = pCO2 > ex + 2 ? 'Inadequate compensation (concurrent respiratory acidosis)' : pCO2 < ex - 2 ? 'Excessive compensation (concurrent respiratory alkalosis)' : 'Appropriate respiratory compensation';
  }
  // Osmolar gap (needs measured osmolality, Na, glucose, urea)
  if (Osm != null && Na != null && Glu != null && Urea != null) o.osmolarGap = r1(Osm - (2 * Na + Glu + Urea + (Eth != null ? 1.25 * Eth : 0)));
  // ---- disorders
  var D = o.disorders, hagma = agUse != null && agUse >= 16, vomit = has(opts.text, /\b(vomit\w*|emesis)\b/i);
  var mixed = hagma && ((o.deltaAG - o.deltaHCO3) >= 5 || (Cl != null && Cl < 95 && vomit));
  var nagma = HCO3 != null && HCO3 < 20 && agUse != null && agUse < 16;
  var metAlk = HCO3 != null && (HCO3 > 28 || (pH != null && pH > 7.45 && HCO3 > 26));
  var respAcid = pCO2 != null && pH != null && pCO2 > 45 && pH < 7.35;
  var severe = (pH != null && pH < 7.20) || (HCO3 != null && HCO3 < 12);
  if (hagma) D.push('HAGMA');
  if (mixed) D.push('Mixed HAGMA + Metabolic Alkalosis');
  if (nagma) D.push('NAGMA');
  if (metAlk && !mixed) D.push('Metabolic Alkalosis');
  if (respAcid) {   // acute vs chronic: where the HCO3 sits between the acute (+1 per 10 mmHg) and chronic (+3.5 per 10 mmHg) expected values
    var up = (pCO2 - 40) / 10, acuteHC = 24 + up, chronicHC = 24 + 3.5 * up;
    D.push(HCO3 != null && HCO3 >= (acuteHC + chronicHC) / 2 ? 'Chronic Respiratory Acidosis' : 'Acute Respiratory Acidosis');
  }
  if (severe) D.push('Severe Acidemia');
  // ---- suggested workup
  var W = o.suggestedWorkup, T = o.suggestedTreatments;
  function why(s) { return tag && opts.source === 'manual' ? s + ' (' + tag + ')' : s; }
  function work(key, name, w) { var it = null; W.forEach(function (x) { if (x.key === key) it = x; }); if (!it) { it = { key: key, name: name, group: GROUP, why: [] }; W.push(it); } if (it.why.indexOf(w) < 0) it.why.push(w); }
  function treat(key, action, t, amb) { var it = null; T.forEach(function (x) { if (x.key === key) it = x; }); if (!it) { it = { key: key, group: GROUP, name: action, action: action, why: [] }; T.push(it); } if (!it.why.some(function (z) { return z.t === t; })) it.why.push({ t: t, amb: !!amb }); }
  if (hagma) {
    if (!(BHB != null && Lac != null && Osm != null)) work('abHagmaWork', 'Serum ketones / beta-hydroxybutyrate, lactate, osmolar gap & toxicology screen', why('HAGMA: AG ' + agShow));
    work('abRepeatVbg', 'Repeat VBG / electrolytes in 4–6h', why('Acid-base monitoring'));
    treat('ab-hagma', 'Treat underlying cause of HAGMA (IV fluids/dextrose for starvation/alcoholic ketosis, sepsis/perfusion resuscitation, or DKA insulin protocol)', why('HAGMA: AG ' + agShow), true);
  }
  if (mixed) treat('ab-mixed', 'Isotonic 0.9% NaCl resuscitation + potassium repletion to correct chloride-depletion metabolic alkalosis alongside HAGMA', why('Mixed HAGMA + Met Alkalosis'), true);
  var sevAKI = !!opts.aki || (eGFR != null && eGFR < 30);
  if (severe && (nagma || sevAKI)) treat('ab-bicarb', 'Consider isotonic sodium bicarbonate infusion if pH < 7.15–7.20 and severe AKI/NAGMA', why(pH != null && pH < 7.20 ? 'Severe acidemia: pH ' + pH : 'Severe acidemia: HCO3 ' + HCO3), true);
  if (respAcid) treat('ab-resp', 'Target SpO2 88–92%, optimize bronchodilators, and assess for BiPAP / NIV', why('Resp acidosis: pCO2 ' + pCO2 + ', pH ' + pH), true);
  if (o.osmolarGap != null && o.osmolarGap > 10) {
    work('abOsmGap', 'Toxic alcohol screen (methanol, ethylene glycol), serum ethanol & repeat osmolality', why('Elevated osmolar gap: ' + o.osmolarGap));
    treat('ab-osmgap', 'Contact Poison Control / toxicology and nephrology for possible toxic alcohol ingestion', why('Elevated osmolar gap: ' + o.osmolarGap), true);
  }
  return o;
}

/* ---- notebook lab list -> parsed labs (latest value per test, units normalised to SI) ---- */
var NAMES = {
  Na: /^sodium\b(?!.*\b(?:urine|random)\b)|^na\b/i, K: /^potassium\b(?!.*\b(?:urine|random)\b)|^k\b/i, Cl: /^chloride\b(?!.*\b(?:urine|random|csf)\b)|^cl\b/i,
  HCO3: /^(?:bicarbonate|hco3|total co2|co2)\b/i, Albumin: /^albumin\b(?!.*\b(?:urine|random|fluid|ratio|ascit\w*|pleural)\b)/i,
  Glucose: /^(?:glucose|poc glucose|random glucose)\b(?!.*\b(?:urine|csf|fluid)\b)/i, Lactate: /^(?:lactate|lactic acid)\b/i,
  Cr: /^creatinine\b(?!.*\b(?:urine|random|clearance|ratio)\b)/i, eGFR: /^(?:e?gfr)\b|\begfr\b/i,
  pH: /^(?:(?:venous|arterial|vbg|abg|blood)\s+)?ph\b(?!.*\burine\b)/i, pCO2: /\bp(?:a|v)?co2\b/i,
  Osm: /^(?:serum\s+)?osmolality\b(?!.*\burine\b)/i, Urea: /^(?:urea|bun)\b(?!.*\burine\b)/i, Ethanol: /^(?:ethanol|etoh|alcohol)\b/i, BHB: /hydroxybutyr|^bhb\b|^ketones?\b/i };
function fromLabList(labs) {
  var best = {}, out = {};
  (labs || []).forEach(function (l) {
    if (!l || !l.name) return; var nm = String(l.name).trim(), v = num(l.value); if (v == null) return;
    Object.keys(NAMES).forEach(function (k) {
      if (!NAMES[k].test(nm)) return; var u = String(l.unit || ''), t = (l.date || '') + (l.time || '');
      if (k === 'Albumin' && (/g\s*\/\s*dl/i.test(u) || v < 10)) v = Math.round(v * 10);
      if (k === 'pCO2' && (/kpa/i.test(u) || v < 15)) v = Math.round(v * 7.5 * 10) / 10;
      if (k === 'Cr' && /mg\s*\/\s*dl/i.test(u)) v = Math.round(v * 88.4);
      if (k === 'Glucose' && (/mg\s*\/\s*dl/i.test(u) || (!u && v > 40))) v = r1(v / 18);
      if (k === 'Urea' && /mg\s*\/\s*dl/i.test(u)) v = r1(v / 2.8);
      if (k === 'Lactate' && /mg\s*\/\s*dl/i.test(u)) v = r1(v * 0.111);
      if (!(k in best) || t >= best[k]) { best[k] = t; out[k] = v; }
    });
  });
  return out;
}
function merge(a, b) {   // fold analysis b (manual) into a (labs): union of disorders / items, same key = extra why lines
  if (!b) return a;
  b.disorders.forEach(function (d) { if (a.disorders.indexOf(d) < 0) a.disorders.push(d); });
  b.suggestedWorkup.forEach(function (it) { var m = a.suggestedWorkup.filter(function (x) { return x.key === it.key; })[0]; if (!m) a.suggestedWorkup.push(it); else it.why.forEach(function (w) { if (m.why.indexOf(w) < 0) m.why.push(w); }); });
  b.suggestedTreatments.forEach(function (it) { var m = a.suggestedTreatments.filter(function (x) { return x.key === it.key; })[0]; if (!m) a.suggestedTreatments.push(it); else it.why.forEach(function (w) { if (!m.why.some(function (z) { return z.t === w.t; })) m.why.push(w); }); });
  return a;
}
function analyzeFromLabList(labs, opts) {
  opts = opts || {}; var res = analyzeAcidBase(fromLabList(labs), opts);
  var man = opts.manual; if (man && man.values && manualFresh(man)) res = merge(res, analyzeAcidBase(man.values, { text: opts.text, aki: opts.aki, source: 'manual', label: 'Acid-Base tool' }));
  return res;
}

/* ---- live sync with the Acid-Base tab ---- */
function manualFresh(p, now) { return !!(p && p.ts && ((now || Date.now()) - p.ts) <= MANUAL_TTL_H * 3600e3); }
function makePayload(values, extra) { return Object.assign({ ts: Date.now(), source: 'typed', values: values || {} }, extra || {}); }
function store() { try { return root.localStorage || null; } catch (e) { return null; } }
function saveManual(p) { var s = store(); if (!s || !p) return false; try { s.setItem(STORE_KEY, JSON.stringify(p)); return true; } catch (e) { return false; } }
function clearManual() { var s = store(); if (!s) return; try { if (s.getItem(STORE_KEY) != null) s.removeItem(STORE_KEY); } catch (e) {} }
function loadManual(now) { var s = store(); if (!s) return null; try { var p = JSON.parse(s.getItem(STORE_KEY) || 'null'); return manualFresh(p, now) ? p : null; } catch (e) { return null; } }

var API = { analyzeAcidBase: analyzeAcidBase, analyzeFromLabList: analyzeFromLabList, fromLabList: fromLabList, merge: merge, makePayload: makePayload, saveManual: saveManual,
            clearManual: clearManual, loadManual: loadManual, manualFresh: manualFresh, GROUP: GROUP, STORE_KEY: STORE_KEY, MANUAL_TTL_H: MANUAL_TTL_H };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
root.AcidBase = API; root.analyzeAcidBase = analyzeAcidBase;
})(typeof window !== 'undefined' ? window : globalThis);
