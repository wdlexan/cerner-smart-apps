/* Live drug-drug interaction lookup (classic script, no DOM): window.TKDdiChecker + module.exports.
   1. normalise each medication to its ingredient with the free NLM RxNav REST API (rxcui.json?name=, then approximateTerm.json, then properties / related?tty=IN);
      the local cleaner strips dose, route, frequency first ("linezolid 600 mg PO q12h" -> "linezolid") and is the offline fallback.
   2. for each pair ask the free OpenFDA drug-label API whether one label's drug_interactions names the other
      (search=openfda.generic_name:"A"+AND+drug_interactions:"B", both directions), and keep short snippets of drug_interactions / boxed_warning / warnings.
   3. cache RxCUIs and pair results in localStorage (30-day TTL, keyed by the sorted pair), so repeat lookups are instant and work offline.
   4. fail quietly: offline -> "Offline — showing local rules only"; no hit -> "No FDA label interaction found".
   Browser-only storage, no patient identifiers are ever sent (only drug names). Matching depends on the label naming the other drug, so a miss is NOT proof of safety.
   Keys: tk_ddi_rxcui_v1, tk_ddi_pairs_v1, tk_ddi_auto_v1 ('1' = auto-check on). Unverified decision support; verify with pharmacy / the product monograph. */
(function (root) {
  'use strict';
  var RX_KEY = 'tk_ddi_rxcui_v1', PAIR_KEY = 'tk_ddi_pairs_v1', AUTO_KEY = 'tk_ddi_auto_v1', TTL = 30 * 24 * 3600 * 1000, MAX_CACHE = 800;
  var RX = 'https://rxnav.nlm.nih.gov/REST/', FDA = 'https://api.fda.gov/drug/label.json';
  var MSG = { none: 'No FDA label interaction found', offline: 'Offline — showing local rules only', limit: 'OpenFDA rate limit reached — showing cached results only' };

  /* drugs whose pairs are checked first / that switch the optional auto-check on: antimicrobials, anticoagulants / antiplatelets, psychotropics, opioids, QT / MAO drugs */
  var HIGH_RISK = ['linezolid', 'tedizolid', 'isoniazid', 'rifampin', 'rifampicin', 'clarithromycin', 'erythromycin', 'azithromycin', 'ciprofloxacin', 'levofloxacin', 'moxifloxacin', 'metronidazole', 'fluconazole', 'voriconazole', 'posaconazole', 'trimethoprim', 'sulfamethoxazole', 'vancomycin', 'gentamicin', 'tobramycin', 'amikacin',
    'warfarin', 'apixaban', 'rivaroxaban', 'dabigatran', 'edoxaban', 'heparin', 'enoxaparin', 'dalteparin', 'clopidogrel', 'ticagrelor', 'prasugrel',
    'citalopram', 'escitalopram', 'sertraline', 'fluoxetine', 'paroxetine', 'fluvoxamine', 'venlafaxine', 'duloxetine', 'desvenlafaxine', 'mirtazapine', 'trazodone', 'amitriptyline', 'nortriptyline', 'bupropion', 'lithium', 'haloperidol', 'quetiapine', 'olanzapine', 'risperidone',
    'tramadol', 'methadone', 'fentanyl', 'meperidine', 'oxycodone', 'morphine', 'hydromorphone', 'ondansetron', 'methylene blue', 'selegiline', 'phenelzine', 'tranylcypromine', 'amiodarone', 'digoxin', 'carbamazepine', 'phenytoin', 'tacrolimus', 'cyclosporine'];
  var HIGH_RE = new RegExp('(?:^|[^a-z])(?:' + HIGH_RISK.map(function (x) { return x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|') + ')(?![a-z])', 'i');
  var PRIORITY_RE = /(?:^|[^a-z])(?:linezolid|tedizolid|methylene blue|warfarin|lithium|selegiline|phenelzine|tranylcypromine|methadone|meperidine)(?![a-z])/i;

  var mem = {};
  function ls() { try { return typeof localStorage !== 'undefined' ? localStorage : (root.localStorage || null); } catch (e) { return null; } }
  function rd(k) { var raw = null, l = ls(); if (l) { try { raw = l.getItem(k); } catch (e) {} } if (raw == null && mem[k] != null) raw = mem[k]; var v = null; try { v = JSON.parse(raw || 'null'); } catch (e) {} return v; }
  function wr(k, v) { var raw = JSON.stringify(v), l = ls(); mem[k] = raw; if (l) { try { l.setItem(k, raw); } catch (e) {} } }
  function now() { return Date.now(); }
  function fresh(rec, t) { return rec && typeof rec.at === 'number' && (t || now()) - rec.at < TTL; }

  /* ---- 1. name cleaning (local, offline-safe) ---- */
  var STOP = /^(?:\d\S*|mg|mcg|ug|g|gm|ml|l|meq|mmol|units?|iu|%|po|pr|iv|im|sc|sq|subq|sl|inh|top|ng|pt|gtt|neb|oral|tab|tabs|tablet|tablets|cap|caps|capsule|capsules|inj|injection|soln?|solution|susp|suspension|syrup|cream|patch|er|xr|sr|cr|dr|la|ec|odt|daily|bid|tid|qid|qhs|qam|qpm|qd|prn|stat|once|twice|q\d+.*|every|nightly|weekly|monthly|hs|ac|pc|x\d+|for|then|via|per|day|days|hr|hrs|hour|hours|wk|rx|new|home|inpatient|continue|continued|started|start|on|at)$/i;
  function cleanName(raw) {
    var s = String(raw == null ? '' : raw).toLowerCase().replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/[*#•]|^\s*[-–]\s*/g, ' ').replace(/[,;:]/g, ' ');
    var tok = s.split(/\s+/).filter(Boolean), out = [];
    for (var i = 0; i < tok.length; i++) { if (STOP.test(tok[i])) { if (out.length) break; else continue; } out.push(tok[i].replace(/[^a-z0-9\-\/']/g, '')); if (out.length >= 4) break; }
    return out.filter(Boolean).join(' ').replace(/\s+(?:hydrochloride|hcl|sulfate|sodium|succinate|tartrate|mesylate|maleate|besylate|acetate|phosphate|citrate|oxalate|potassium|calcium)$/i, '').trim();
  }
  function isHighRisk(name) { return HIGH_RE.test(String(name || '')); }

  /* ---- network helpers ---- */
  function timed(fetchFn, url, ms) {
    var ac = typeof AbortController === 'function' ? new AbortController() : null, to = ac ? setTimeout(function () { try { ac.abort(); } catch (e) {} }, ms || 9000) : null;
    return Promise.resolve(fetchFn(url, ac ? { signal: ac.signal } : undefined)).then(function (r) { if (to) clearTimeout(to); return r; }, function (e) { if (to) clearTimeout(to); throw e; });
  }
  function getJson(ctx, url) {
    if (ctx.offline) return Promise.resolve({ offline: true });
    if (ctx.limited && /api\.fda\.gov/.test(url)) return Promise.resolve({ limited: true });
    return timed(ctx.fetch, url, ctx.timeout).then(function (r) {
      if (r.status === 404) return { none: true };
      if (r.status === 429) { ctx.limited = true; return { limited: true }; }
      if (!r.ok) return { error: r.status };
      return r.json().then(function (j) { return { json: j }; });
    }, function () { ctx.offline = true; return { offline: true }; });
  }

  /* ---- 1b. RxNav normalisation (cached) ---- */
  function rxCache() { var c = rd(RX_KEY); return c && typeof c === 'object' && !Array.isArray(c) ? c : {}; }
  function normalize(raw, opts) {
    opts = opts || {}; var ctx = opts.ctx || mkCtx(opts), local = cleanName(raw), key = local;
    if (!local) return Promise.resolve({ input: raw, name: '', rxcui: '', source: 'none' });
    var c = rxCache(), hit = c[key];
    if (fresh(hit, opts.now)) return Promise.resolve({ input: raw, name: hit.name || local, rxcui: hit.rxcui || '', source: 'cache' });
    var fin = function (rxcui, name) { var cc = rxCache(); cc[key] = { rxcui: rxcui || '', name: name || local, at: now() }; pruneObj(cc, MAX_CACHE); wr(RX_KEY, cc); return { input: raw, name: name || local, rxcui: rxcui || '', source: 'rxnav' }; };
    var unresolved = { input: raw, name: local, rxcui: '', source: 'local' };
    return getJson(ctx, RX + 'rxcui.json?name=' + encodeURIComponent(local)).then(function (r) {
      if (r.offline) return unresolved;
      var id = r.json && r.json.idGroup && r.json.idGroup.rxnormId && r.json.idGroup.rxnormId[0];
      if (id) return id;
      return getJson(ctx, RX + 'approximateTerm.json?term=' + encodeURIComponent(local) + '&maxEntries=1').then(function (a) {
        var cand = a.json && a.json.approximateGroup && a.json.approximateGroup.candidate; return cand && cand[0] && cand[0].rxcui || (a.offline ? null : '');
      });
    }).then(function (id) {
      if (id && typeof id === 'object') return id;   /* unresolved (offline) */
      if (!id) return id === '' ? fin('', local) : unresolved;
      return getJson(ctx, RX + 'rxcui/' + id + '/properties.json').then(function (p) {
        var pr = p.json && p.json.properties; if (!pr) return p.offline ? unresolved : fin(id, local);
        if (pr.tty === 'IN' || pr.tty === 'MIN') return fin(id, String(pr.name || local).toLowerCase());
        return getJson(ctx, RX + 'rxcui/' + id + '/related.json?tty=IN').then(function (rel) {
          var groups = rel.json && rel.json.relatedGroup && rel.json.relatedGroup.conceptGroup || [], nm = '';
          groups.forEach(function (g) { (g.conceptProperties || []).forEach(function (cp) { if (!nm && cp.name) nm = cp.name; }); });
          return rel.offline ? unresolved : fin(id, String(nm || local).toLowerCase());
        });
      });
    });
  }
  function pruneObj(o, max) { var k = Object.keys(o); if (k.length <= max) return; k.sort(function (a, b) { return (o[a].at || 0) - (o[b].at || 0); }).slice(0, k.length - max).forEach(function (x) { delete o[x]; }); }

  /* ---- 2. OpenFDA label lookup ---- */
  function esc(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function sentences(t) { return String(t || '').replace(/\s+/g, ' ').split(/(?<=[.!?])\s+(?=[A-Z0-9•])/); }
  function tidy(s) { return String(s).replace(/^\s*(?:\d+(?:\.\d+)*\s+)?(?:DRUG INTERACTIONS|WARNINGS(?: AND PRECAUTIONS)?|BOXED WARNING|CONTRAINDICATIONS)\s*(?:\d+(?:\.\d+)*\s+)?/i, '').replace(/^\s*\d+(?:\.\d+)+\s+/, '').trim(); }
  /* up to 2 sentences from drug_interactions, then 1 from boxed_warning and 1 from warnings, each naming `other`; total trimmed to ~460 characters */
  function extractSnippets(label, other) {
    var re = new RegExp('(?:^|[^a-z0-9])' + esc(String(other).toLowerCase()).replace(/\s+/g, '\\s+') + '(?![a-z0-9])', 'i'), out = [];
    [['drug_interactions', 'Drug interactions', 2], ['boxed_warning', 'Boxed warning', 1], ['warnings', 'Warnings', 1], ['warnings_and_cautions', 'Warnings', 1], ['contraindications', 'Contraindications', 1]].forEach(function (sec) {
      var v = label && label[sec[0]]; if (!v) return; var text = Array.isArray(v) ? v.join(' ') : String(v), n = 0;
      sentences(text).forEach(function (s) { if (n < sec[2] && re.test(s)) { var t = tidy(s); if (t.length > 25) { out.push({ section: sec[1], text: t.length > 300 ? t.slice(0, 297).replace(/\s+\S*$/, '') + '…' : t }); n++; } } });
    });
    var seen = {}, res = [], len = 0;
    out.forEach(function (o) { if (!seen[o.text] && len < 460) { seen[o.text] = 1; res.push(o); len += o.text.length; } });
    return res;
  }
  function fdaUrl(a, b) { return FDA + '?search=' + encodeURIComponent('openfda.generic_name:"' + a + '"').replace(/%3A/g, ':') + '+AND+' + encodeURIComponent('drug_interactions:"' + b + '"').replace(/%3A/g, ':') + '&limit=1'; }
  /* one direction: does A's label mention B? -> {snips, label} | null | {offline} | {limited} */
  function oneWay(ctx, a, b) {
    return getJson(ctx, fdaUrl(a, b)).then(function (r) {
      if (r.offline || r.limited) return r;
      var lab = r.json && r.json.results && r.json.results[0]; if (!lab) return null;
      var sn = extractSnippets(lab, b); return sn.length ? { snips: sn, label: a } : null;
    });
  }
  function pairKey(a, b) { return [a, b].sort().join('|'); }
  function pairCache() { var c = rd(PAIR_KEY); return c && typeof c === 'object' && !Array.isArray(c) ? c : {}; }
  function lookupPair(a, b, ctx) {
    var key = pairKey(a, b), c = pairCache(), hit = c[key];
    if (fresh(hit, ctx.now)) return Promise.resolve({ rec: hit, cached: true });
    return oneWay(ctx, a, b).then(function (r1) {
      if (r1 && (r1.offline || r1.limited)) return { skipped: r1.offline ? 'offline' : 'limit' };
      if (r1) return r1;
      return oneWay(ctx, b, a);
    }).then(function (r) {
      if (r && r.skipped) return r;
      if (r && (r.offline || r.limited)) return { skipped: r.offline ? 'offline' : 'limit' };
      var rec = r ? { a: a, b: b, hit: true, label: r.label, sections: r.snips, snippet: r.snips.map(function (x) { return x.text; }).join(' ').slice(0, 480), at: now() } : { a: a, b: b, hit: false, at: now() };
      var cc = pairCache(); cc[key] = rec; pruneObj(cc, MAX_CACHE); wr(PAIR_KEY, cc);
      return { rec: rec, cached: false };
    });
  }

  /* ---- 3. whole-list check ---- */
  function mkCtx(o) { o = o || {}; var f = o.fetch || (typeof fetch === 'function' ? fetch.bind(root) : null); return { fetch: f, offline: !f || (o.assumeOnline ? false : (root.navigator && root.navigator.onLine === false)), limited: false, timeout: o.timeout || 9000, now: o.now }; }
  /* names: strings; returns Promise<{status, message, hits[], checked, total, pairs, cachedOnly, drugs[]}> status: ok | none | offline | limit */
  function check(names, opts) {
    opts = opts || {}; var ctx = mkCtx(opts), maxPairs = opts.maxPairs || 30, seen = {}, list = [];
    return Promise.all((names || []).map(function (n) { return normalize(n, { ctx: ctx, now: opts.now }); })).then(function (norm) {
      norm.forEach(function (x) { if (x.name && !seen[x.name]) { seen[x.name] = 1; list.push(x.name); } });
      var pairs = [];
      for (var i = 0; i < list.length; i++) for (var j = i + 1; j < list.length; j++) { var hi = isHighRisk(list[i]) || isHighRisk(list[j]); if (hi || opts.all) pairs.push({ a: list[i], b: list[j], pr: (PRIORITY_RE.test(list[i]) || PRIORITY_RE.test(list[j]) ? 0 : 1) + (hi ? 0 : 2) }); }
      pairs.sort(function (x, y) { return x.pr - y.pr; });
      var total = pairs.length; pairs = pairs.slice(0, maxPairs);
      var res = { hits: [], checked: 0, total: total, skipped: total - pairs.length, drugs: list, cachedOnly: true, limited: false, offlinePairs: 0 }, k = 0, lanes = ctx.offline ? 1 : 2;
      function lane() { return k >= pairs.length ? Promise.resolve() : (function (p) { return lookupPair(p.a, p.b, ctx).then(function (r) {
        if (r.skipped) { if (r.skipped === 'offline') res.offlinePairs++; else res.limited = true; return; }
        res.checked++; if (!r.cached) res.cachedOnly = false; if (r.rec.hit) res.hits.push(r.rec);
      }).then(lane); })(pairs[k++]); }
      var ls_ = []; for (var q = 0; q < lanes; q++) ls_.push(lane());
      return Promise.all(ls_).then(function () {
        var status = res.hits.length ? 'ok' : (res.checked === 0 && res.offlinePairs ? 'offline' : (res.checked === 0 && res.limited ? 'limit' : 'none'));
        res.status = status; res.pairs = pairs.length;
        res.message = res.hits.length ? res.hits.length + ' FDA label interaction' + (res.hits.length > 1 ? 's' : '') + ' found' + (res.offlinePairs ? ' (' + res.offlinePairs + ' pair' + (res.offlinePairs > 1 ? 's' : '') + ' not checked — offline)' : '') + (res.limited ? ' — rate limit reached, partial' : '')
          : status === 'offline' ? MSG.offline : status === 'limit' ? MSG.limit : (list.length < 2 || !total ? 'Fewer than two checkable high-risk drug pairs' : MSG.none) + (res.offlinePairs ? ' (' + res.offlinePairs + ' pair' + (res.offlinePairs > 1 ? 's' : '') + ' not checked — offline)' : '');
        res.hits.sort(function (x, y) { return (PRIORITY_RE.test(x.a + ' ' + x.b) ? 0 : 1) - (PRIORITY_RE.test(y.a + ' ' + y.b) ? 0 : 1); });
        return res;
      });
    });
  }

  /* ---- 4. medication list assembly: live FHIR first, then pasted / parsed meds (Data Priority rule). Inactive / stopped / held entries are left out. ---- */
  function fhirName(r) { var cc = r && r.medicationCodeableConcept; return cc && (cc.text || ((cc.coding || [])[0] || {}).display) || (r && r.medicationReference && r.medicationReference.display) || ''; }
  function collectMedNames(src) {
    src = src || {}; var out = [], seen = {};
    function add(n) { var c = cleanName(n); if (c && !seen[c]) { seen[c] = 1; out.push(String(n)); } }
    (src.fhir || []).forEach(function (r) { var s = String(r && r.status || '').toLowerCase(); if (s && s !== 'active' && s !== 'intended' && s !== 'on-hold-never') return; if (s === 'on-hold') return; add(fhirName(r)); });
    (src.pasted || []).forEach(function (m) { var n = typeof m === 'string' ? m : m && m.name; if (!n) return; if (m && typeof m === 'object' && /stop|discontinu|hold|held/i.test((m.dc || '') + ' ' + (m.group || ''))) return; add(n); });
    (src.abx || []).forEach(add);
    return out;
  }
  function shouldAuto(names) { return (names || []).some(isHighRisk); }
  function getAuto() { return rd(AUTO_KEY) === '1'; }
  function setAuto(on) { wr(AUTO_KEY, on ? '1' : '0'); }

  var api = { MSG: MSG, HIGH_RISK: HIGH_RISK, cleanName: cleanName, isHighRisk: isHighRisk, normalize: normalize, extractSnippets: extractSnippets, fdaUrl: fdaUrl, pairKey: pairKey,
    lookupPair: function (a, b, o) { return lookupPair(a, b, mkCtx(o)); }, check: check, collectMedNames: collectMedNames, shouldAuto: shouldAuto, getAuto: getAuto, setAuto: setAuto,
    _reset: function () { mem = {}; var l = ls(); if (l) [RX_KEY, PAIR_KEY, AUTO_KEY].forEach(function (k) { try { l.removeItem(k); } catch (e) {} }); }, TTL: TTL, RX_KEY: RX_KEY, PAIR_KEY: PAIR_KEY, AUTO_KEY: AUTO_KEY };
  root.TKDdiChecker = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
