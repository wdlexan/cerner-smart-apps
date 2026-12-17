/* My Pearls (classic script, no DOM): window.TKMyPearls + module.exports.
   Personal clinical pearls / reminders the user attaches to a tool (targetType "tool", targetId = the shell tab key, e.g. "chf", "abx"),
   a health issue (targetType "condition", targetId = a diagnosis-template id such as "chf", "copd", "aki", or a slug of free text)
   or nothing in particular (targetType "general", targetId "general"). Browser-only storage, never patient data (the UI warns: no PHI).
   Key tk_clinical_pearls_user_v1 = [{id,targetType,targetId,targetLabel,siteTag,text,updatedAt,source:'user'[,deleted:true]}].
   A separate key is used on purpose: the older tk_clinical_pearls_v1 is a plain array that js/clinical-pearls.js still reads as the legacy custom-pearl list.
   Deleting keeps a tombstone ({deleted:true, text:''}) so a delete is not undone by a merge from OneDrive / a backup file; tombstones never show in lists or exports to Markdown.
   Sync: js/clinical-pearls.js getSyncState()/importJSON() carry `userNotes` when this script is loaded, so the Rounding notebook's OneDrive file and Export backup include them.
   Merge rule everywhere: by id, the newer updatedAt wins (a tie keeps the local copy). Unverified personal content, not guideline text. */
(function (root) {
  'use strict';
  var KEY = 'tk_clinical_pearls_user_v1', MAX = 500, TEXT_MAX = 2000;
  var PHI_NOTICE = 'Personal clinical pearls only \u2014 do not enter patient identifiers (PHI).';
  var TYPES = ['tool', 'condition', 'general'];
  var DEFAULT_SITES = ['All', 'VGH', 'RJH', 'HaH'];
  var mem = null;

  function ls() { try { return root.localStorage || null; } catch (e) { return null; } }
  function nowIso() { return new Date().toISOString(); }
  function uid() { return 'mp-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8); }
  function str(v, n) { return String(v == null ? '' : v).replace(/\r\n?/g, '\n').slice(0, n); }
  function slug(s) { return String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60); }
  function validIso(s) { return typeof s === 'string' && !isNaN(Date.parse(s)); }

  function sane(o) {
    if (!o || typeof o !== 'object') return null;
    var type = TYPES.indexOf(o.targetType) >= 0 ? o.targetType : 'general';
    var id = str(o.id, 60).trim(); if (!id) return null;
    var label = str(o.targetLabel, 100).trim(), tid = slug(o.targetId) || slug(label);
    if (type === 'general') { tid = 'general'; label = label || 'General'; }
    if (!tid) { type = 'general'; tid = 'general'; label = label || 'General'; }
    var r = { id: id, targetType: type, targetId: tid, targetLabel: label || tid, siteTag: str(o.siteTag, 24).trim() || 'All',
      text: str(o.text, TEXT_MAX).trim(), updatedAt: validIso(o.updatedAt) ? o.updatedAt : nowIso(), source: 'user' };
    if (o.deleted) { r.deleted = true; r.text = ''; }
    return r;
  }
  function loadAll() {
    if (mem) return mem;
    var l = ls(), raw = null;
    try { raw = l ? JSON.parse(l.getItem(KEY) || 'null') : null; } catch (e) { raw = null; }
    mem = Array.isArray(raw) ? raw.map(sane).filter(Boolean) : [];
    return mem;
  }
  function persist(list, silent) {
    mem = list.slice(0, MAX + 200);
    var l = ls(); if (l) { try { l.setItem(KEY, JSON.stringify(mem)); } catch (e) {} }
    if (!silent) changed();
  }
  var listeners = [];
  function onChange(fn) { if (typeof fn === 'function') listeners.push(fn); }
  function changed() {
    listeners.forEach(function (f) { try { f(); } catch (e) {} });
    try { if (root.dispatchEvent && typeof root.CustomEvent === 'function') root.dispatchEvent(new root.CustomEvent('tk-my-pearls-changed')); } catch (e) {}
  }
  function reload() { mem = null; return loadAll(); }

  function all() { return loadAll().filter(function (p) { return !p.deleted; }); }
  function raw() { return loadAll().slice(); }
  function byId(id) { return loadAll().filter(function (p) { return p.id === id; })[0] || null; }
  function forTarget(type, id) {
    var t = slug(id);
    return all().filter(function (p) { return p.targetType === type && p.targetId === t; }).sort(function (a, b) { return a.updatedAt < b.updatedAt ? -1 : 1; });
  }

  /* add({targetType,targetId,targetLabel,siteTag,text}) -> {ok, pearl} | {ok:false, error} */
  function add(o) {
    var text = str(o && o.text, TEXT_MAX).trim(); if (!text) return { ok: false, error: 'Write the pearl first.' };
    if (all().length >= MAX) return { ok: false, error: 'Limit of ' + MAX + ' personal pearls reached.' };
    var p = sane({ id: uid(), targetType: o.targetType, targetId: o.targetId, targetLabel: o.targetLabel, siteTag: o.siteTag, text: text, updatedAt: nowIso() });
    if (!p) return { ok: false, error: 'Pick a tool or health issue.' };
    var list = loadAll().slice(); list.push(p); persist(list); return { ok: true, pearl: p };
  }
  function update(id, patch) {
    var list = loadAll().slice(), i = -1; list.forEach(function (p, k) { if (p.id === id && !p.deleted) i = k; });
    if (i < 0) return { ok: false, error: 'Pearl not found.' };
    var m = Object.assign({}, list[i], patch || {}, { id: id, updatedAt: nowIso() });
    if (!str(m.text, TEXT_MAX).trim()) return { ok: false, error: 'Write the pearl first.' };
    var s = sane(m); if (!s) return { ok: false, error: 'Invalid pearl.' };
    list[i] = s; persist(list); return { ok: true, pearl: s };
  }
  function remove(id) {
    var list = loadAll().slice(), i = -1; list.forEach(function (p, k) { if (p.id === id) i = k; });
    if (i < 0 || list[i].deleted) return false;
    list[i] = Object.assign({}, list[i], { deleted: true, text: '', updatedAt: nowIso() }); persist(list); return true;
  }

  /* ---- merge / export / import ---- */
  function incomingList(x) {
    var a = x; if (typeof a === 'string') { try { a = JSON.parse(a); } catch (e) { return null; } }
    if (Array.isArray(a)) return a;
    if (a && typeof a === 'object') {
      if (Array.isArray(a.userNotes)) return a.userNotes;
      if (a.pearlState && Array.isArray(a.pearlState.userNotes)) return a.pearlState.userNotes;
    }
    return null;
  }
  /* by id, the newer updatedAt wins; equal timestamps keep the local copy. Returns {added, updated, skipped, deleted} (or {error}). */
  function merge(incoming, opts) {
    var a = incomingList(incoming); if (!a) return { added: 0, updated: 0, skipped: 0, deleted: 0, error: 'No personal pearls found in that file.' };
    var list = loadAll().slice(), by = {}, r = { added: 0, updated: 0, skipped: 0, deleted: 0 };
    list.forEach(function (p, i) { by[p.id] = i; });
    a.map(sane).filter(Boolean).forEach(function (p) {
      if (by[p.id] == null) {
        if (p.deleted) { by[p.id] = list.push(p) - 1; r.skipped++; return; }
        if (all().length + r.added >= MAX) { r.skipped++; return; }
        by[p.id] = list.push(p) - 1; r.added++;
      } else if (Date.parse(p.updatedAt) > Date.parse(list[by[p.id]].updatedAt)) {
        if (p.deleted) r.deleted++; else r.updated++;
        list[by[p.id]] = p;
      } else r.skipped++;
    });
    if (r.added || r.updated || r.deleted || r.skipped) persist(list, !!(opts && opts.silent) || !(r.added || r.updated || r.deleted));
    return r;
  }
  function getSyncState() { return raw(); }          // includes tombstones, so deletes travel with the file
  function exportObject() { return { format: 'tk-my-pearls', version: 1, exportedAt: nowIso(), userNotes: raw() }; }
  function exportJSON() { return JSON.stringify(exportObject(), null, 2); }
  var BACKUP_NAME = 'my-pearls-backup.json';

  /* ---- search / filter ---- */
  function siteTags() {
    var seen = {}, out = [];
    DEFAULT_SITES.concat(all().map(function (p) { return p.siteTag; })).forEach(function (s) { var k = s.toLowerCase(); if (s && !seen[k]) { seen[k] = 1; out.push(s); } });
    return out;
  }
  /* opts: {q, type: 'all'|'tool'|'condition'|'general', site: ''|tag}. A pearl tagged "All" shows under every site filter. */
  function search(opts) {
    opts = opts || {}; var q = String(opts.q || '').toLowerCase().trim(), type = opts.type || 'all', site = String(opts.site || '').toLowerCase();
    return all().filter(function (p) {
      if (type !== 'all' && p.targetType !== type) return false;
      if (site && site !== 'all' && p.siteTag.toLowerCase() !== site && p.siteTag.toLowerCase() !== 'all') return false;
      if (!q) return true;
      return [p.text, p.targetLabel, p.targetId, p.siteTag, p.targetType === 'tool' ? 'tool app' : p.targetType === 'condition' ? 'health issue diagnosis condition' : 'general'].join('\n').toLowerCase().indexOf(q) >= 0;
    }).sort(function (a, b) { return a.targetLabel.toLowerCase() < b.targetLabel.toLowerCase() ? -1 : a.targetLabel.toLowerCase() > b.targetLabel.toLowerCase() ? 1 : a.updatedAt < b.updatedAt ? 1 : -1; });
  }
  var TYPE_NAME = { tool: 'Tools / apps', condition: 'Health issues / diagnoses', general: 'General' };
  /* "Copy All as Markdown": grouped by type, then by tool / condition. */
  function toMarkdown(list) {
    list = list || all(); if (!list.length) return '# My Pearls\n\n_No personal pearls yet._\n';
    var out = ['# My Pearls', '', '_Personal notes, not guideline content. No patient identifiers._', ''];
    TYPES.forEach(function (t) {
      var items = list.filter(function (p) { return p.targetType === t; }); if (!items.length) return;
      out.push('## ' + TYPE_NAME[t], '');
      var groups = {}, order = [];
      items.forEach(function (p) { var k = p.targetLabel; if (!groups[k]) { groups[k] = []; order.push(k); } groups[k].push(p); });
      order.sort(function (a, b) { return a.toLowerCase() < b.toLowerCase() ? -1 : 1; }).forEach(function (k) {
        out.push('### ' + k, '');
        groups[k].forEach(function (p) {
          var lines = p.text.split('\n').map(function (s) { return s.replace(/^\s*[-*\u2022]\s*/, '').trim(); }).filter(Boolean);
          var tag = p.siteTag && p.siteTag !== 'All' ? ' _[' + p.siteTag + ']_' : '';
          lines.forEach(function (s, i) { out.push('- ' + s + (i === lines.length - 1 ? tag : '')); });
        });
        out.push('');
      });
    });
    return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }

  /* ---- plain-text copy ---- */
  /* "[Tool or health issue] text": Markdown marks and bullet symbols removed, blank lines and empty parts dropped. */
  function plainLine(s) {
    return String(s == null ? '' : s).replace(/^\s*(?:#{1,6}\s+|[-*\u2022\u25CF\u25AA]\s+|>\s+)/, '').replace(/(\*\*|__)(.*?)\1/g, '$2').replace(/(^|[^*\w])[*_]([^*_\n]+)[*_](?![*\w])/g, '$1$2').replace(/`([^`]*)`/g, '$1').replace(/\s+/g, ' ').trim();
  }
  function toPlain(p) {
    if (!p) return '';
    var body = String(p.text || '').split('\n').map(plainLine).filter(Boolean).join('\n'), label = plainLine(p.targetLabel);
    if (!body) return '';
    return (label ? '[' + label + '] ' : '') + body;
  }
  function toPlainList(list) { return (list || all()).map(toPlain).filter(Boolean).join('\n\n'); }

  /* ---- topics ---- */
  /* conditions from diagnosis templates ([{id,title,keywords}]) whose keyword is a whole word in any of `texts` (active problems etc.) */
  function matchConditions(texts, templates) {
    var hay = (Array.isArray(texts) ? texts : [texts]).join('\n').toLowerCase(), tpls = templates || root.DIAGNOSIS_TEMPLATES || [], out = [];
    tpls.forEach(function (t) {
      var hit = (t.keywords || []).some(function (k) { var kk = String(k).toLowerCase().trim(); return kk && new RegExp('(?:^|[^a-z0-9])' + kk.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+') + '(?![a-z0-9])').test(hay); });
      if (hit) out.push({ targetType: 'condition', targetId: t.id, targetLabel: String(t.title || t.id).replace(/\s+Template$/i, '') });
    });
    return out;
  }
  function countFor(type, id) { return forTarget(type, id).length; }

  var api = { KEY: KEY, PHI_NOTICE: PHI_NOTICE, BACKUP_NAME: BACKUP_NAME, TYPES: TYPES, TYPE_NAME: TYPE_NAME, DEFAULT_SITES: DEFAULT_SITES, slug: slug, sane: sane,
    all: all, raw: raw, byId: byId, forTarget: forTarget, countFor: countFor, add: add, update: update, remove: remove, merge: merge, importJSON: merge,
    toPlain: toPlain, toPlainList: toPlainList, getSyncState: getSyncState, exportObject: exportObject, exportJSON: exportJSON, search: search, siteTags: siteTags, toMarkdown: toMarkdown,
    matchConditions: matchConditions, onChange: onChange, reload: reload, MAX: MAX,
    _reset: function () { mem = []; var l = ls(); if (l) { try { l.removeItem(KEY); } catch (e) {} } } };
  root.TKMyPearls = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
