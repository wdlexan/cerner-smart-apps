/* Clinical Pearls (classic script, no DOM): window.TKClinicalPearls + module.exports.
   Compound-trigger pearls: a pearl fires only when EVERY keyword group (allGroups) has at least one term present in the text
   (case-insensitive, whole word / whole phrase, so "aki" never fires inside "taking") and none of its excludeTerms is present
   ("denies bone pain", "ruled out avn" ...). Built-in starter rules + user pearls in localStorage 'tk_clinical_pearls_v1'
   = [{id,title,groupA:string[],groupB:string[],excludeTerms:string[],pearl,action,createdAt}]. Never holds patient data.
   The same custom array rides in the notebook's OneDrive file and Export backup (merge by id, newest createdAt wins).
   Unverified decision support; check local protocols. */
(function (root) {
  'use strict';
  var KEY = 'tk_clinical_pearls_v1', MAX = 200;

  var BUILT_IN_PEARLS = [
    { id: 'transplant_immunosupp_avn', title: 'Avascular Necrosis (AVN) Risk',
      allGroups: [
        ['transplant', 'immunosuppressed', 'immunosuppression', 'tacrolimus', 'cyclosporine', 'sirolimus', 'mycophenolate', 'azathioprine', 'prednisone', 'chronic steroid', 'chronic corticosteroid'],
        ['bone pain', 'hip pain', 'groin pain', 'knee pain', 'shoulder pain', 'joint pain', 'arthralgia']],
      excludeTerms: ['denies bone pain', 'denies hip pain', 'denies groin pain', 'denies knee pain', 'denies shoulder pain', 'denies joint pain', 'no bone pain', 'no hip pain', 'no groin pain', 'no knee pain', 'no shoulder pain', 'no joint pain', 'ruled out avn', 'avn ruled out', 'no avn', 'avn excluded'],
      pearl: 'Post-transplant or chronic steroid exposure + bone/joint pain -> rule out avascular necrosis (AVN), especially femoral head or humeral head.',
      action: 'Order weight-bearing hip/shoulder X-rays (early AVN is often radiographically normal) -> MRI is gold standard; advise protected weight-bearing until cleared.' },
    { id: 'sglt2_euglycemic_dka', title: 'Euglycemic DKA Screen',
      allGroups: [
        ['empagliflozin', 'dapagliflozin', 'canagliflozin', 'jardiance', 'forxiga', 'sglt2'],
        ['nausea', 'vomiting', 'abdominal pain', 'anion gap', 'acidosis', 'ketones', 'bicarbonate', 'hco3', 'npo', 'fasting']],
      excludeTerms: ['sglt2 held', 'sglt2 stopped', 'ruled out dka', 'dka ruled out', 'no dka', 'no ketones', 'ketones negative', 'no acidosis'],
      pearl: 'SGLT2 inhibitor + GI symptoms, fasting, or metabolic acidosis -> screen for euglycemic DKA even if glucose < 14 mmol/L.',
      action: 'Check serum beta-hydroxybutyrate, venous blood gas, and anion gap; hold SGLT2i.' },
    { id: 'metformin_contrast_aki', title: 'Metformin + AKI / Contrast Hold',
      allGroups: [
        ['metformin', 'glucophage'],
        ['aki', 'acute kidney injury', 'creatinine', 'egfr', 'ct with contrast', 'iv contrast', 'angiogram', 'sepsis', 'hypoxia']],
      excludeTerms: ['metformin held', 'metformin stopped', 'metformin discontinued', 'hold metformin', 'no aki', 'aki ruled out'],
      pearl: 'Metformin + AKI, severe tissue hypoxia, or IV iodinated contrast -> risk of metformin-associated lactic acidosis (MALA).',
      action: 'Hold metformin; recheck renal function (eGFR/Cr) 48h post-contrast or once hemodynamics/renal function stabilize.' }
  ];

  /* ---- storage ---- */
  var mem = null;
  function ls() { try { return typeof localStorage !== 'undefined' ? localStorage : (root.localStorage || null); } catch (e) { return null; } }
  function arr(v, max) {
    var a = Array.isArray(v) ? v : String(v == null ? '' : v).split(/[,;\n]/), seen = {}, out = [];
    a.forEach(function (x) { var c = String(x).replace(/\s+/g, ' ').trim(); if (c.length >= 2 && c.length <= 60 && !seen[c.toLowerCase()]) { seen[c.toLowerCase()] = 1; out.push(c); } });
    return out.slice(0, max || 60);
  }
  function sane(r) {
    if (!r || typeof r !== 'object' || !r.id) return null;
    var a = arr(r.groupA), b = arr(r.groupB);
    if (!a.length) return null;
    return { id: String(r.id), title: String(r.title || '').replace(/\s+/g, ' ').trim().slice(0, 100), groupA: a, groupB: b, excludeTerms: arr(r.excludeTerms),
      pearl: String(r.pearl || '').replace(/\s+/g, ' ').trim().slice(0, 400), action: String(r.action || '').replace(/\s+/g, ' ').trim().slice(0, 400),
      createdAt: String(r.createdAt || new Date().toISOString()) };
  }
  function loadCustom() {
    var raw = null, l = ls(); if (l) { try { raw = l.getItem(KEY); } catch (e) {} } if (raw == null) raw = mem;
    var a = null; try { a = JSON.parse(raw || 'null'); } catch (e) {}
    return (Array.isArray(a) ? a : []).map(sane).filter(Boolean);
  }
  function saveCustom(list) {
    var raw = JSON.stringify(list), l = ls(); mem = raw; if (l) { try { l.setItem(KEY, raw); } catch (e) {} }
    try { if (root.dispatchEvent && typeof root.CustomEvent === 'function') root.dispatchEvent(new root.CustomEvent('tk-pearls-changed')); } catch (e) {}
    return list;
  }
  function toRule(p) {   // custom pearl -> rule with allGroups (group B optional = single-concept rule)
    var g = [p.groupA]; if (p.groupB && p.groupB.length) g.push(p.groupB);
    return { id: p.id, title: p.title, allGroups: g, excludeTerms: p.excludeTerms || [], pearl: p.pearl, action: p.action, custom: true, createdAt: p.createdAt };
  }
  function getCustom() { return loadCustom(); }
  function getAllPearls() {
    var out = BUILT_IN_PEARLS.map(function (r) { return { id: r.id, title: r.title, allGroups: r.allGroups, excludeTerms: r.excludeTerms || [], pearl: r.pearl, action: r.action, custom: false }; });
    var ids = {}; out.forEach(function (r) { ids[r.id] = 1; });
    loadCustom().forEach(function (p) { if (!ids[p.id]) { ids[p.id] = 1; out.push(toRule(p)); } });
    return out;
  }
  function addCustomPearl(o) {
    o = o || {};
    var title = String(o.title || '').replace(/\s+/g, ' ').trim();
    if (!title) return { ok: false, error: 'Title is required.' };
    if (!arr(o.groupA).length) return { ok: false, error: 'Add at least one Trigger Group A keyword (comma-separated).' };
    if (!String(o.pearl || '').trim()) return { ok: false, error: 'Add the clinical pearl sentence.' };
    var list = loadCustom(), i = o.id ? list.findIndex(function (r) { return r.id === o.id; }) : -1;
    var rec = sane({ id: o.id || ('custom-' + (title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 28) || 'pearl') + '-' + Math.random().toString(36).slice(2, 6)),
      title: title, groupA: o.groupA, groupB: o.groupB, excludeTerms: o.excludeTerms, pearl: o.pearl, action: o.action, createdAt: o.createdAt || new Date().toISOString() });
    if (i >= 0) { list[i] = rec; } else { if (list.length >= MAX) return { ok: false, error: 'Too many custom pearls (max ' + MAX + ').' }; list.push(rec); }
    saveCustom(list); return { ok: true, pearl: rec, edited: i >= 0 };
  }
  function deleteCustomPearl(id) { var l = loadCustom(), n = l.length; l = l.filter(function (r) { return r.id !== id; }); if (l.length < n) { saveCustom(l); return true; } return false; }
  function exportPearlsJSON() { return JSON.stringify(loadCustom(), null, 2); }
  /* merge custom pearls from a file / OneDrive / JSON text by id (newer createdAt wins, otherwise keep local); returns {added, updated, skipped} */
  function mergeCustom(incoming, opts) {
    var a = incoming; if (typeof a === 'string') { try { a = JSON.parse(a); } catch (e) { return { added: 0, updated: 0, skipped: 0, error: 'Not valid JSON.' }; } }
    if (a && !Array.isArray(a) && Array.isArray(a.pearls)) a = a.pearls;
    if (!Array.isArray(a)) return { added: 0, updated: 0, skipped: 0, error: 'Not a pearls list.' };
    var list = loadCustom(), by = {}, r = { added: 0, updated: 0, skipped: 0 };
    list.forEach(function (p, i) { by[p.id] = i; });
    a.map(sane).filter(Boolean).forEach(function (p) {
      if (by[p.id] == null) { if (list.length < MAX) { by[p.id] = list.push(p) - 1; r.added++; } else r.skipped++; }
      else if (String(p.createdAt) > String(list[by[p.id]].createdAt) && JSON.stringify(p) !== JSON.stringify(list[by[p.id]])) { list[by[p.id]] = p; r.updated++; }
      else r.skipped++;
    });
    if (r.added || r.updated) { if (opts && opts.silent) { var l = ls(); mem = JSON.stringify(list); if (l) { try { l.setItem(KEY, mem); } catch (e) {} } } else saveCustom(list); }
    return r;
  }

  /* ---- matching ---- */
  function esc(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function termRe(t) { return new RegExp('(?:^|[^a-z0-9])' + esc(String(t).toLowerCase().trim()).replace(/\s+/g, '\\s+') + '(?![a-z0-9])', 'i'); }
  function has(text, t) { return !!String(t || '').trim() && termRe(t).test(text); }
  function anyHit(text, terms) { for (var i = 0; i < terms.length; i++) if (has(text, terms[i])) return terms[i]; return ''; }
  function matchOne(text, r) {
    var ex = anyHit(text, r.excludeTerms || []); if (ex) return null;
    var hits = [];
    for (var g = 0; g < r.allGroups.length; g++) { var h = anyHit(text, r.allGroups[g]); if (!h) return null; hits.push(h); }
    return hits;
  }
  function evaluateText(text) {
    var t = String(text == null ? '' : text), seen = {}, out = [];
    getAllPearls().forEach(function (r) {
      if (seen[r.id]) return; var h = matchOne(t, r);
      if (h) { seen[r.id] = 1; out.push({ id: r.id, title: r.title, pearl: r.pearl, action: r.action, custom: !!r.custom, matched: h }); }
    });
    return out;
  }

  /* clean note bullet: "- <Title>: <action>" with no parentheses and arrows turned into plain punctuation */
  function cleanText(s) {
    var t = String(s == null ? '' : s);
    for (var i = 0; i < 4 && /\([^()]*\)/.test(t); i++) t = t.replace(/\s*\([^()]*\)/g, '');
    return t.replace(/[()]/g, '').replace(/\s*->\s*/g, '; ').replace(/\s+([,.;:])/g, '$1').replace(/\s+/g, ' ').trim();
  }
  function noteBullet(p) {
    var title = cleanText(p.title).replace(/[.;:]+$/, ''), act = cleanText(p.action || p.pearl).replace(/\.*$/, '');
    return '- ' + title + (act ? ': ' + act.charAt(0).toLowerCase() + act.slice(1) : '') + '.';
  }

  var api = { KEY: KEY, BUILT_IN_PEARLS: BUILT_IN_PEARLS, getAllPearls: getAllPearls, getCustom: getCustom, addCustomPearl: addCustomPearl, deleteCustomPearl: deleteCustomPearl,
    evaluateText: evaluateText, exportPearlsJSON: exportPearlsJSON, mergeCustom: mergeCustom, noteBullet: noteBullet, cleanText: cleanText, _has: has,
    _reset: function () { mem = null; var l = ls(); if (l) { try { l.removeItem(KEY); } catch (e) {} } } };
  root.TKClinicalPearls = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
