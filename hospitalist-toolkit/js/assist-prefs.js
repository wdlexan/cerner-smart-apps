/* Assistant level (Off | Safety | Full) + per-feature switches (classic script: window.TKAssist + module.exports).
   localStorage: tk_assistant_level (1 Off | 2 Safety, default | 3 Full), tk_assist_features (my saved Full checkboxes),
   tk_assist_safety_edit (checkboxes changed while in Safety; cleared by pressing Safety or Full, so Full's saved set is untouched).
   Off overrides every checkbox. The section switches (PRESET_KEYS): pressing a level button always puts them back to that level's value
   (Full = all on, Off = all off, Safety = all off except Dx Plan Agent, which defaults on), and turning one on while Off moves to Safety (shown as Custom). */
(function (root) {
  'use strict';
  var LEVEL_KEY = 'tk_assistant_level', FULL_KEY = 'tk_assist_features', SAFE_KEY = 'tk_assist_safety_edit';
  var FEATURES = [
    ['planVsChart', 'Plan vs chart gap check'],
    ['guidelineChips', 'Open: Guideline / Tool chips'],
    ['urgentOnly', 'URGENT safety chips only'],
    ['visualChips', 'Visual: reference chips'],
    ['dxCheck', 'Dx Check (unaccounted diagnoses)'],
    ['addPearl', '+ Add My Pearl button'],
    ['timeOut', 'Time-Out (Fresh Eyes & Cognitive Bias Review)'],
    ['dxPlanAgent', 'Dx Plan Agent (Guideline Suggestions & Antibiotic Checkboxes)'],
    ['templates', 'Templates (Note Templates & Quick-Insert Snippets)'],
    ['suggestedTests', 'Suggested Tests & Workup (Immediate & Follow-Up Test Checkboxes)'],
    ['quiz', 'Quiz (Pearl Quiz Buttons & Clinical Quiz Drawer)']
  ];
  var PRESET_KEYS = ['timeOut', 'dxPlanAgent', 'templates', 'suggestedTests', 'quiz'];
  var FULL = { planVsChart: true, guidelineChips: true, urgentOnly: false, visualChips: true, dxCheck: true, addPearl: true, timeOut: true, dxPlanAgent: true, templates: true, suggestedTests: true, quiz: true };
  var SAFETY = { planVsChart: false, guidelineChips: false, urgentOnly: true, visualChips: false, dxCheck: true, addPearl: false, timeOut: false, dxPlanAgent: true, templates: false, suggestedTests: false, quiz: false };
  var NONE = { planVsChart: false, guidelineChips: false, urgentOnly: false, visualChips: false, dxCheck: false, addPearl: false, timeOut: false, dxPlanAgent: false, templates: false, suggestedTests: false, quiz: false };

  function read(k) { try { return root.localStorage.getItem(k); } catch (e) { return null; } }
  function write(k, v) { try { if (v == null) root.localStorage.removeItem(k); else root.localStorage.setItem(k, v); } catch (e) {} }
  function prefs(k, base) {
    var o = null, out = {}; try { o = JSON.parse(read(k) || 'null'); } catch (e) {}
    FEATURES.forEach(function (f) { out[f[0]] = o && typeof o[f[0]] === 'boolean' ? o[f[0]] : base[f[0]]; });
    return out;
  }
  function level() { var v = parseInt(read(LEVEL_KEY), 10); return v === 1 || v === 3 ? v : 2; }
  function get() {
    var l = level();
    return l === 1 ? prefs('', NONE) : l === 3 ? prefs(FULL_KEY, FULL) : prefs(SAFE_KEY, SAFETY);
  }
  function has(k) { return !!get()[k]; }
  /* may an "Open: …" chip be drawn? urgent chips: either box; other chips: guidelineChips without urgentOnly */
  function chip(urgent) { var e = get(); return urgent ? e.guidelineChips || e.urgentOnly : e.guidelineChips && !e.urgentOnly; }
  function setLevel(n) {
    write(LEVEL_KEY, String(n)); write(SAFE_KEY, null);
    var o = null; try { o = JSON.parse(read(FULL_KEY) || 'null'); } catch (e) {}
    if (o) { PRESET_KEYS.forEach(function (k) { delete o[k]; }); write(FULL_KEY, JSON.stringify(o)); }
  }
  function setFeature(k, on) {
    if (!(k in NONE)) return;
    if (level() === 1) { if (!on || PRESET_KEYS.indexOf(k) < 0) return; setLevel(2); }
    var l = level();
    var next = get(); next[k] = !!on; write(l === 3 ? FULL_KEY : SAFE_KEY, JSON.stringify(next));
  }
  function isCustom() {
    var l = level(); if (l === 1) return false;
    var base = l === 3 ? FULL : SAFETY, e = get();
    return FEATURES.some(function (f) { return e[f[0]] !== base[f[0]]; });
  }
  function reset() { write(level() === 3 ? FULL_KEY : SAFE_KEY, null); }

  var api = { LEVEL_KEY: LEVEL_KEY, FULL_KEY: FULL_KEY, SAFE_KEY: SAFE_KEY, FEATURES: FEATURES, PRESET_KEYS: PRESET_KEYS, level: level, get: get, has: has, chip: chip,
    setLevel: setLevel, setFeature: setFeature, isCustom: isCustom, reset: reset };
  root.TKAssist = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
