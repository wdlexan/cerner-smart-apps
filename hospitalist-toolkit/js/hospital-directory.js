/* Hospital Directory (VGH seed + ward phone matching). Classic script, no DOM: window.HD + module.exports.
   State lives in the notebook state S (rounding-notebook-v1, JSON export, Google Drive rounding-notebook.json):
   S.hospitalDirectory = [{id,name,category,aliases[],phone,ext,notes}], S.directoryMeta = {autoAttendant,lastUpdated,seeded}.
   UI wiring: block "Hospital Directory" in tools/round/index.html. Tests: tests/test_hospital_directory.js. */
(function (root) {
  'use strict';
  var AA = '250-519-5300';
  function V(id, name, category, aliases, ext, notes, phone) { return { id: id, name: name, category: category, aliases: aliases, phone: phone || AA, ext: ext, notes: notes || '' }; }
  var SEED_META = { autoAttendant: AA, lastUpdated: '2026-07-23' };
  var SEED = [
    V('vgh-3a-south', '3A South (Mother/Babe)', 'ward', ['3AS', '3A', 'VGH 3A'], '14136', 'Fax: 14431'),
    V('vgh-3b-south', '3B South (Mother/Babe)', 'ward', ['3BS', '3B', 'VGH 3B'], '14135', 'Fax: 14040'),
    V('vgh-4a-south', '4A South (Gastro/Gen Med)', 'ward', ['4AS', '4A', 'VGH 4A'], '14139', 'Fax: 14227'),
    V('vgh-4b-south', '4B South (Gen Med)', 'ward', ['4BS', '4B', 'VGH 4B'], '14433', 'Fax: 14434'),
    V('vgh-4c-north', '4C North (Pediatrics)', 'ward', ['4CN', '4C', 'VGH 4C'], '14185', 'Fax: 14012'),
    V('vgh-4d-north', '4D North (Pediatrics)', 'ward', ['4DN', '4D', 'VGH 4D'], '14183', 'Fax: 14012'),
    V('vgh-5a-south', '5A South (Orthopedics)', 'ward', ['5AS', '5A', 'VGH 5A'], '14174', 'Fax: 14043'),
    V('vgh-5b-south', '5B South (Stroke/Med Sub Acute)', 'ward', ['5BS', '5B', 'VGH 5B'], '14144', 'Fax: 14486'),
    V('vgh-5-north', '5 North (Neuro Rehab)', 'ward', ['5N', '5 North', 'VGH 5N'], '14035', 'Fax: 14062'),
    V('vgh-6a-south', '6A South (Neurosciences)', 'ward', ['6AS', '6A', 'VGH 6A'], '14177', 'Fax: 14044'),
    V('vgh-6b-south', '6B South (Neurosciences)', 'ward', ['6BS', '6B', 'VGH 6B'], '14366', 'Fax: 14396'),
    V('vgh-6c-north', '6C North (Gen Med)', 'ward', ['6CN', '6C', 'VGH 6C'], '14147', 'Fax: 14393'),
    V('vgh-6d-north', '6D North (Gen Med)', 'ward', ['6DN', '6D', 'VGH 6D'], '14140', 'Fax: 14363'),
    V('vgh-7a-south', "7A South (Women's)", 'ward', ['7AS', '7A', 'VGH 7A'], '14137', 'Fax: 14436'),
    V('vgh-7b-south', '7B South (Gen Surgery)', 'ward', ['7BS', '7B', 'VGH 7B'], '14138', 'Fax: 14487'),
    V('vgh-7d-north', '7D North (Restorative Care Unit)', 'ward', ['7DN', '7D', 'RCU', 'VGH 7D'], '14590', 'Fax: 14591'),
    V('vgh-antepartum', 'Antepartum', 'ward', ['AP'], '14243', 'Fax: 14041'),
    V('vgh-ld', 'Labour/Delivery', 'ward', ['L&D', 'LD', 'Labor'], '14244', 'Fax: 14424'),
    V('vgh-ed', 'Emergency', 'ward', ['ED', 'ER'], '14181', 'Unit Clerk: 14105 | Fax: 14596'),
    V('vgh-icu-adult', 'Intensive Care - Adult', 'ward', ['ICU', 'Adult ICU'], '14154', 'Fax: 14392'),
    V('vgh-nicu', 'Intensive Care - Neonatal', 'ward', ['NICU'], '14151', ''),
    V('vgh-picu', 'Intensive Care - Pediatric', 'ward', ['PICU'], '14186', ''),
    V('vgh-lab-call', 'Laboratory Call Centre', 'diagnostic', ['lab', 'laboratory'], '14401', 'Results: 18355'),
    V('vgh-lab-results', 'Laboratory Results', 'diagnostic', ['lab results', 'results'], '18355', ''),
    V('vgh-mi-enquiries', 'Medical Imaging Enquiries', 'diagnostic', ['xray', 'x-ray', 'di', 'radiology', 'radiologists'], '14208', 'Also: 14461 | Reports: 14353 | Fax: 14320'),
    V('vgh-mi-booking', 'Booking Medical Imaging', 'diagnostic', ['mi booking', 'mammography'], '14455', 'Mammography Screening: 14338'),
    V('vgh-mri-booking', 'MRI Booking', 'diagnostic', ['mri'], '14045', 'Cancellations: 14508 | MRI/Nuclear Med: 14115 (Fax: 14448)'),
    V('vgh-us-routine', 'Ultrasound - Routine', 'diagnostic', ['ultrasound', 'us'], '', 'Same Day/Urgent: 250-519-3471 | Cancel: 250-519-3474 | Fax: 250-519-3472', '250-519-3475'),
    V('vgh-echo', 'Echo', 'diagnostic', ['echocardiography'], '11550', 'EDS Echo: 14440 | Fax: 18495'),
    V('vgh-endoscopy', 'Endoscopy Booking', 'diagnostic', ['endo', 'gi'], '14131', 'Service: 14234 | Fax: 14240 / 14317'),
    V('vgh-eds', 'EDS - Electro Diagnostic Services', 'diagnostic', ['holter', 'neuro eds', 'treadmill'], '14200', 'Holter: 14226 | Neuro: 18333 | Treadmill: 15107'),
    V('vgh-pft-rjh', 'PFT (RJH) Inpatient', 'diagnostic', ['pft', 'pulmonary function'], '18008', 'Outpatient: 11642 | Fax: 18070'),
    V('vgh-pharmacy', 'Pharmacy Dispensary', 'pharmacy', ['rx', 'pharm'], '14291', 'Fax: 14065'),
    V('vgh-rt', 'Respiratory Therapy - Inpatient', 'consult', ['rt', 'respiratory'], '14252', 'Fax: 14429'),
    V('vgh-hah', 'Hospital at Home', 'consult', ['hah'], '14397', 'Fax: 14013'),
    V('vgh-sw', 'Social Work', 'consult', ['sw'], '14170', ''),
    V('vgh-pt-ot', 'Inpatient Therapy Svs (PT, OT)', 'consult', ['pt', 'ot', 'physio'], '14173', 'Speech: 14090 | Fax: 14437'),
    V('vgh-picc', 'PICC Program - PICC RN', 'consult', ['picc'], '15800', ''),
    V('vgh-ipac', 'Infection Prevention & Control', 'consult', ['ipac'], '13817', 'Fax: 14003'),
    V('vgh-nutrition', 'Nutrition Services', 'consult', ['dietitian', 'nutrition'], '14203', 'Fax: 14168'),
    V('vgh-admitting', 'Admitting', 'other', ['placement', 'discharge'], '14502', 'Discharge: 14503 | Patient Info: 14157 | Fax: 14032'),
    V('vgh-health-records', 'Health Records Enquiries', 'other', ['records', 'dictation', 'transcription'], '14195', 'Dictation: 14444 | Transcription: 14282 | Fax: 14114'),
    V('vgh-security', 'Protection Services', 'other', ['security'], '18575', 'Lost & Found: 14599'),
    V('vgh-service-desk', 'Service Desk (Computer/Technical)', 'other', ['it', 'helpdesk'], '18777', 'Clinical Service Desk: Option #3'),
    V('vgh-switchboard', 'Switchboard', 'other', ['operator'], '18000', 'Alt: 14212 | After Hours Emergency: dial 0')
  ];
  var CATS = ['ward', 'diagnostic', 'pharmacy', 'consult', 'other'];
  var CAT_LABEL = { all: 'All', ward: 'Wards', diagnostic: 'Diagnostics', pharmacy: 'Pharmacy', consult: 'Consults', other: 'Other' };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function sanitize(e) {
    e = e || {};
    var al = Array.isArray(e.aliases) ? e.aliases : String(e.aliases || '').split(/[;,]/);
    return {
      id: String(e.id || ('hd-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6))),
      name: String(e.name || '').trim(),
      category: CATS.indexOf(e.category) >= 0 ? e.category : 'other',
      aliases: al.map(function (a) { return String(a).trim(); }).filter(Boolean),
      phone: String(e.phone || '').trim(),
      ext: String(e.ext || '').trim(),
      notes: String(e.notes || '').trim()
    };
  }
  /* Add seed entries whose id is missing; never touches an existing entry (user edits stay). */
  function mergeSeed(dir) {
    dir = Array.isArray(dir) ? dir : [];
    var have = {}, added = 0;
    dir.forEach(function (e) { if (e && e.id) have[e.id] = 1; });
    SEED.forEach(function (s) { if (!have[s.id]) { dir.push(clone(s)); added++; } });
    return { dir: dir, added: added };
  }
  /* Make S.hospitalDirectory / S.directoryMeta exist. First time (no array yet) seeds everything. Returns true when S changed. */
  function ensure(S) {
    var ch = false;
    if (!S) return false;
    if (!Array.isArray(S.hospitalDirectory)) { S.hospitalDirectory = mergeSeed([]).dir; ch = true; }
    if (!S.directoryMeta || typeof S.directoryMeta !== 'object') { S.directoryMeta = clone(SEED_META); ch = true; }
    else {
      if (!S.directoryMeta.autoAttendant) { S.directoryMeta.autoAttendant = SEED_META.autoAttendant; ch = true; }
      if (!S.directoryMeta.lastUpdated) { S.directoryMeta.lastUpdated = SEED_META.lastUpdated; ch = true; }
    }
    return ch;
  }

  /* ---- ward matching ---- */
  function norm(s) { return String(s == null ? '' : s).toLowerCase().replace(/&/g, ' and ').replace(/[\u2010-\u2015\-_/,.;:()#]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  function stripVgh(s) { return s.replace(/^vgh\s+/, ''); }
  /* "4A-212" -> "4a", "4A 212" -> "4a", "5 North 12" -> "5 north", "4a212" -> "4a", "4A" stays "4a" */
  function wardKey(loc) {
    var s = stripVgh(norm(loc)), t = s.split(' ').filter(Boolean);
    if (t.length === 1) {
      var g = t[0].match(/^(\d[a-z]{1,2})(\d{2,4}[a-z]?)$/);
      return g ? g[1] : t[0];
    }
    while (t.length > 1 && /^\d{1,4}[a-z]?$/.test(t[t.length - 1])) t.pop();
    if (t.length === 1) { var g2 = t[0].match(/^(\d[a-z]{1,2})(\d{2,4}[a-z]?)$/); if (g2) return g2[1]; }
    return t.join(' ');
  }
  function nameCore(name) { return stripVgh(norm(String(name || '').replace(/\([^)]*\)/g, ' '))); }
  function hasToken(hay, needle) { return (' ' + hay + ' ').indexOf(' ' + needle + ' ') >= 0; }
  /* Normalized location: UPPER-CASE, trimmed, spaces collapsed, trailing bed letter (A/B/C/D/P...) removed. "n527 a" -> "N527", "S4B-VGH S414 C" -> "S4B-VGH S414" */
  function normLocation(loc) {
    var u = String(loc == null ? '' : loc).toUpperCase().replace(/\s+/g, ' ').trim();
    return u.replace(/^(.*\d)\s+[A-Z]$/, '$1');
  }
  /* Cerner location codes: [S|N][floor][side A-D optional][room digits]: "S4B-VGH S414 C" -> "4b south", "N527 A" -> "5 north", "N6C14" -> "6c north".
     S = South, N = North; the room number and bed letter never pick the ward. WARD_CODE_ALIASES maps any other code to an exact ward key (lower-case, e.g. { s9z: '4b south' }). */
  var WARD_CODE_ALIASES = {};
  /* Room-number blocks for codes that carry no wing letter ("N615 B" = N6 + room 15): [S|N][floor][first room digit] -> ward key. Edit freely.
     S40 / S41 / N62 are confirmed by the wing codes seen on the chart (S4A-VGH S408, S4B-VGH S414, N6D-VGH N621); N61 -> 6C North is INFERRED (6C is the other 6th-floor North ward). */
  var WARD_ROOM_BLOCKS = { S40: '4a south', S41: '4b south', N62: '6d north', N61: '6c north' };
  function cernerWardKey(loc) {
    var u = normLocation(loc), tok = u.split(' ')[0].split('-')[0];
    if (!tok) return '';
    var al = WARD_CODE_ALIASES[tok.toLowerCase()];
    if (al) return al;
    var g = tok.match(/^([SN])(\d)([A-D])?(\d{0,3})$/);
    if (!g) return '';
    var nxt = u.split(' ')[1] || '';
    if (!g[4] && u.indexOf('-') < 0 && !/^\d{2,3}$/.test(nxt)) return ''; /* a bare "N5" / "S4B" is too vague unless a site or room number follows */
    var room = g[4] || (/^\d{2,3}$/.test(nxt) ? nxt : '');
    if (!g[3] && room && WARD_ROOM_BLOCKS[g[1] + g[2] + room.charAt(0)]) return WARD_ROOM_BLOCKS[g[1] + g[2] + room.charAt(0)];
    return g[2] + (g[3] ? g[3].toLowerCase() : '') + (g[1] === 'S' ? ' south' : ' north');
  }
  /* location prefixes mapped to a ward entry by alias; used only when the directory has such a ward entry ("if configured"), else no pill */
  var PREFIX_ALIASES = { HAH: 'hah' };
  function prefixEntry(loc, wards) {
    var u = normLocation(loc);
    for (var p in PREFIX_ALIASES) if (u.indexOf(p) === 0) {
      var want = PREFIX_ALIASES[p];
      for (var i = 0; i < wards.length; i++) for (var a = 0; a < (wards[i].aliases || []).length; a++) if (norm(wards[i].aliases[a]) === want) return wards[i];
      return null;
    }
    return undefined;
  }
  /* Saved links (ward aliases) and lookups use the same compact key: UPPER-CASE, no spaces / dashes. */
  function compactKey(x) { return String(x == null ? '' : x).toUpperCase().replace(/[\s\-_.]+/g, ''); }
  /* keys tried for a location, most specific first: "N615 B" -> ["N615B", "N615", "N61", "N6"] (exact, room, wing prefix, floor prefix) */
  function locationKeys(loc) {
    var u = normLocation(loc), full = compactKey(String(loc == null ? '' : loc).toUpperCase().trim()), out = [];
    var push = function (k) { if (k && out.indexOf(k) < 0) out.push(k); };
    push(full); push(compactKey(u));
    var g = compactKey(u.split(' ')[0].split('-')[0]).match(/^([SN]\d[A-D]?)(\d{2,3})$/);
    if (u.split(' ')[1] && /^\d{2,3}$/.test(u.split(' ')[1])) g = (compactKey(u.split(' ')[0]).match(/^([SN]\d[A-D]?)$/) || []).length ? [0, compactKey(u.split(' ')[0]), u.split(' ')[1]] : g;
    if (g) { push(g[1] + g[2]); for (var n = g[2].length - 1; n >= 1; n--) push(g[1] + g[2].slice(0, n)); push(g[1]); }
    return out;
  }
  /* the alias saved when a row is linked by hand: the wing prefix (N615 B -> "N61", so N615 / N616 resolve together); other rooms keep their compact key */
  function linkAlias(loc) { var k = locationKeys(loc); return k.length > 2 ? k[2] : (k[1] || k[0] || ''); }
  function aliasEntry(loc, wards) {
    var keys = locationKeys(loc);
    for (var ki = 0; ki < keys.length; ki++) for (var i = 0; i < wards.length; i++) for (var a = 0; a < (wards[i].aliases || []).length; a++) { var c = compactKey(wards[i].aliases[a]); if (/\d/.test(c) && /^[A-Z]/.test(c) && c === keys[ki]) return wards[i]; }
    return null;
  }
  /* console helper: HD.debugLocation('N615 B', directory) */
  function debugLocation(loc, directory) {
    var wards = (directory || []).filter(function (e) { return e && e.category === 'ward'; }), m = matchWardDirectoryEntry(loc, directory);
    var r = { raw: loc, normalized: normLocation(loc), keysTried: locationKeys(loc), cernerKey: cernerWardKey(loc), alias: aliasEntry(loc, wards) && aliasEntry(loc, wards).name, match: m ? m.name + ' ext ' + m.ext : null };
    if (typeof console !== 'undefined') console.log('[ward-link]', r); return r;
  }
  /* opts.override = a directory entry id chosen by hand for this patient ("none" = no pill); beats every rule */
  function matchWardDirectoryEntry(locationStr, directory, opts) {
    var all = (directory || []).filter(function (e) { return e && e.category === 'ward'; });
    var ov = opts && opts.override;
    if (ov) { if (ov === 'none') return null; for (var oi = 0; oi < all.length; oi++) if (all[oi].id === ov) return all[oi]; }
    var pe = prefixEntry(locationStr, all);
    if (pe !== undefined) return pe;
    var ae = aliasEntry(locationStr, all);
    if (ae) return ae; /* manual links (exact room, room, wing prefix) win over the built-in code rules */
    var ck = cernerWardKey(locationStr);
    if (ck) {
      for (var ci = 0; ci < all.length; ci++) if (nameCore(all[ci].name) === ck) return all[ci];
      /* a ward renamed in the saved directory still matches by its alias ("6DN" / "6D North") */
      var parts = ck.split(' '), want = [compactKey(ck), compactKey(parts[0] + parts[1].charAt(0))];
      for (var wi = 0; wi < all.length; wi++) for (var wa = 0; wa < (all[wi].aliases || []).length; wa++) if (want.indexOf(compactKey(all[wi].aliases[wa])) >= 0) return all[wi];
      return null; /* a Cerner ward code that is not in the directory: no link (never fall back to a looser match) */
    }
    var key = wardKey(locationStr);
    if (!key) return null;
    var wards = (directory || []).filter(function (e) { return e && e.category === 'ward'; });
    var i, e, a, n;
    // 1) exact ward name
    for (i = 0; i < wards.length; i++) { e = wards[i]; if (nameCore(e.name) === key || stripVgh(norm(e.name)) === key) return e; }
    // 2) exact alias
    for (i = 0; i < wards.length; i++) { e = wards[i]; for (a = 0; a < (e.aliases || []).length; a++) if (stripVgh(norm(e.aliases[a])) === key) return e; }
    // 3) prefix / substring (longest candidate wins; short candidates only as whole words)
    var best = null, bl = 0;
    wards.forEach(function (w) {
      var cands = [nameCore(w.name)].concat((w.aliases || []).map(function (x) { return stripVgh(norm(x)); }));
      cands.forEach(function (c) {
        if (!c) return;
        var ok = false;
        if (c.length <= 3) ok = hasToken(key, c);
        else ok = key.indexOf(c) === 0 || (key.length >= 4 && c.indexOf(key) === 0) || hasToken(key, c);
        if (ok && c.length > bl) { best = w; bl = c.length; }
      });
    });
    return best;
  }
  function telHref(e) {
    var p = String((e && e.phone) || '').replace(/[^\d+]/g, ''), x = String((e && e.ext) || '').replace(/[^\d]/g, '');
    if (!p) return '';
    return 'tel:' + p + (x ? ',,' + x : '');
  }
  function display(e) { return (e.phone || '') + (e.ext ? ' ext ' + e.ext : ''); }
  function filter(dir, q, cat) {
    var t = norm(q).split(' ').filter(Boolean);
    return (dir || []).filter(function (e) {
      if (cat && cat !== 'all' && e.category !== cat) return false;
      var hay = norm([e.name, (e.aliases || []).join(' '), e.category, CAT_LABEL[e.category] || '', e.phone, e.ext, e.notes].join(' ')) + ' ' + String(e.phone || '').replace(/\D/g, '') + ' ' + String(e.ext || '');
      return t.every(function (w) { return hay.indexOf(w) >= 0; });
    });
  }
  /* Bulk import: JSON array, or lines  name | category | ext | aliases (; separated) | notes | phone(optional) */
  function parseBulk(text) {
    text = String(text || '').trim();
    if (!text) return [];
    if (/^[\[{]/.test(text)) { try { var j = JSON.parse(text); return (Array.isArray(j) ? j : [j]).map(sanitize).filter(function (e) { return e.name; }); } catch (err) { /* fall through to lines */ } }
    return text.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean).map(function (l) {
      var c = l.split(/\s*\|\s*|\t/);
      return sanitize({ name: c[0], category: (c[1] || '').toLowerCase(), ext: c[2], aliases: c[3], notes: c[4], phone: c[5] || (root.__HD_AA || AA) });
    }).filter(function (e) { return e.name; });
  }
  function importEntries(dir, list) {
    var added = 0, updated = 0;
    list.forEach(function (n) {
      var i = -1;
      dir.forEach(function (e, k) { if (i < 0 && (e.id === n.id || norm(e.name) === norm(n.name))) i = k; });
      if (i >= 0) { n.id = dir[i].id; dir[i] = n; updated++; } else { dir.push(n); added++; }
    });
    return { added: added, updated: updated };
  }

  var HD = { SEED: SEED, SEED_META: SEED_META, CATS: CATS, CAT_LABEL: CAT_LABEL, sanitize: sanitize, mergeSeed: mergeSeed, ensure: ensure, norm: norm, wardKey: wardKey,
    matchWardDirectoryEntry: matchWardDirectoryEntry, cernerWardKey: cernerWardKey, WARD_ROOM_BLOCKS: WARD_ROOM_BLOCKS, compactKey: compactKey, locationKeys: locationKeys, linkAlias: linkAlias, debugLocation: debugLocation, normLocation: normLocation, PREFIX_ALIASES: PREFIX_ALIASES, WARD_CODE_ALIASES: WARD_CODE_ALIASES, telHref: telHref, display: display, filter: filter, parseBulk: parseBulk, importEntries: importEntries };
  root.HD = HD;
  root.matchWardDirectoryEntry = matchWardDirectoryEntry;
  if (typeof module !== 'undefined' && module.exports) module.exports = HD;
})(typeof window !== 'undefined' ? window : globalThis);
