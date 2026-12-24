/* GDMT Check: flags missing guideline therapy from the chart (FHIR) and pasted text. Rules: /data/gdmt_rules.json.
   Classic script. Top half is pure logic (window.GDMT + module.exports, tests/test_gdmt_checker.js); the bottom half adds the card to the Rounding
   notebook's Problems and Discharge tabs. Everything runs in the browser: no external calls. Unverified decision support. */
(function (root) {
  'use strict';
  const reEsc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const word = (t) => new RegExp('(?<![A-Za-z0-9])' + reEsc(t).replace(/[ -]+/g, '[\\s-]*') + '(?![A-Za-z0-9])', 'i');
  const has = (text, list) => (list || []).some((t) => word(t).test(text));

  const NEG_BEFORE = /(?:\bno\b|\bnot\b|\bdenie[sd]\b|\bwithout\b|\bnegative for\b|\bnever\b|\bnil\b|\br\/o\b|\brule[sd]? out\b|\bfamily history\b|\bfhx\b|\?)[^,;:]{0,30}$/i;
  const NEG_AFTER = /^\s*(?:history)?\s*[:=\-–]?\s*(?:none|no\b|nil|negative|absent|denied|ruled out)/i;
  const CONDITIONAL = /\b(?:monitor\w*|watch\w*|risk of|hold (?:if|for)|return if|counsel\w*|screen\w*|check for)\b/i;
  /* true when at least one mention of `term` in the clause is not negated */
  function affirmed(clause, term) {
    const re = new RegExp(word(term).source, 'gi'); let m;
    while ((m = re.exec(clause))) if (!NEG_BEFORE.test(clause.slice(0, m.index)) && !NEG_AFTER.test(clause.slice(m.index + m[0].length))) return true;
    return false;
  }

  const ALLERGY_HEAD = /^\s*(?:drug\s+)?(?:allerg(?:y|ies)|intolerances?|adverse (?:drug )?reactions?)\b/i;
  /* Text -> clauses. An "Allergies:" line (and, when the header stands alone, the list under it) is marked. */
  function clauses(text) {
    const out = []; let block = false;
    String(text || '').split(/\r?\n/).forEach((line) => {
      if (!line.trim()) { block = false; return; }
      const head = ALLERGY_HEAD.test(line);
      if (head) block = /^[^:]*:\s*$/.test(line);
      else if (block && /^\s*[^-•*\d\s][^:]{0,40}:/.test(line)) block = false;   // next section header
      const allergy = head || block;
      line.split(/;|\.(?=\s|$)|,|\bbut\b/i).forEach((c) => { if (c.trim()) out.push({ text: c.trim(), allergy: allergy, line: line }); });
    });
    return out;
  }

  const ADVERSE = /\b(?:allerg\w*|intoleran\w*|anaphyla\w*|adverse|reaction)\b/i;
  const INACTIVE = /\b(?:held|holding|hold(?!\s+(?:if|for|parameters))|stop(?:ped|ping)?|discontinu\w*|d\/c'?e?d?|dc'd|previous(?:ly)?|prior|former\w*|declined|refus\w*|contraindicat\w*|avoid\w*|not (?:on|taking|started)|no longer|taken off)\b/i;
  const PLANNED = /\b(?:to start|will start|start|restart|will resume|consider\w*|recommend\w*|suggest\w*|plan(?:ned)? (?:for|to)|candidate for|add)\b/i;
  /* "angioedema on ramipril", "DKA due to empagliflozin": the drug caused it */
  const causedBy = (text, term) => new RegExp('\\b(?:angio-?edema|hyperkal\\w*|bradycardi\\w*|hypotension|ketoacidosis|DKA|AKI|cough|rash)\\b\\s+(?:on|from|with|after|due to|secondary to)\\s+' + word(term).source, 'i').test(text);
  const clauseStatus = (c, term) => {
    if (c.allergy || ADVERSE.test(c.text) || causedBy(c.text, term)) return 'adverse';
    if (!affirmed(c.text, term) || INACTIVE.test(c.text)) return 'inactive';
    return PLANNED.test(c.text) ? 'planned' : 'active';
  };

  /* Where each term was last seen (text order is oldest to newest). A status with no drug in it ("ramipril, held for AKI") applies to the clause before. */
  function scanMeds(cl, pillar, allTerms) {
    const seen = {};
    const terms = pillar.aliases.concat((pillar.unconfirmed_aliases || []).map((u) => u.term));
    cl.forEach((c, i) => {
      const next = cl[i + 1];
      terms.forEach((t) => {
        if (!word(t).test(c.text)) return;
        if (t === 'metoprolol' && has(c.text, ['metoprolol succinate', 'Toprol'])) return;
        if (/^metoprolol$/i.test(t) && /metoprolol[\s-]*(?:XL|SR|ER|CR)\b/i.test(c.text)) return;
        let s = clauseStatus(c, t);
        if (s === 'active' && next && next.line === c.line && !has(next.text, allTerms) && /^(?:(?:was|has been|now|currently)\s+)?(?:held|on hold|stopped|discontinued|d\/c)/i.test(next.text)) s = 'inactive';
        seen[t] = { status: s, clause: c.text };
      });
    });
    return seen;
  }

  function findContra(cl, pillar) {
    const found = [];
    const add = (reason, clause) => { if (!found.some((f) => f.reason === reason)) found.push({ reason: reason, clause: clause }); };
    cl.forEach((c) => {
      (pillar.contraindications || []).forEach((t) => {
        if (!CONDITIONAL.test(c.text) && word(t).test(c.text) && affirmed(c.text, t)) add(t.toLowerCase(), c.text);
      });
      pillar.aliases.concat(pillar.class_terms || []).forEach((t) => {
        if (!word(t).test(c.text)) return;
        if ((c.allergy || ADVERSE.test(c.text)) && affirmed(c.text, t)) add('allergy / intolerance: ' + t, c.text);
        else if (/\bstopped\b|\bdiscontinued\b|\bcontraindicat/i.test(c.text) && !/\bresum|\brestarted\b/i.test(c.text)) add('stopped / contraindicated: ' + t, c.text);
      });
    });
    return found;
  }

  function parseEf(text) {
    const re = /\b(?:LV\s*EF|LVEF|EF|ejection fraction)\b(?:\s*(?:is|of|was|now|=|:|~|≈|<|>|approximately|approx\.?|estimated(?: at)?))*\s*(\d{1,2})(?:\s*%?\s*(?:-|–|to)\s*(\d{1,2}))?\s*%/gi;
    let m, last = null;
    while ((m = re.exec(String(text || '')))) last = { low: +m[1], high: +(m[2] || m[1]), text: m[0].trim() };
    return last;
  }

  function detect(cond, parts, conditions) {
    const text = parts.join('\n');
    const ef = parseEf(text);
    const evidence = [];
    (conditions || []).forEach((c) => { if (has(c.text || '', cond.diagnosis_aliases)) evidence.push('chart: ' + c.text); });
    clauses(text).forEach((c) => { cond.diagnosis_aliases.forEach((a) => { if (word(a).test(c.text) && affirmed(c.text, a)) evidence.push(c.text); }); });
    if (ef && ef.high <= cond.ef.reduced_max) evidence.push(ef.text);
    const all = text + '\n' + (conditions || []).map((c) => c.text).join('\n');
    const reducedNamed = /\bhfref\b|reduced (?:ejection fraction|ef)\b|systolic heart failure/i.test(all);
    const preserved = ef ? ef.low >= cond.ef.preserved_min : (has(all, cond.preserved_aliases) && !reducedNamed);
    return { detected: evidence.length > 0, evidence: evidence, ef: ef, preserved: evidence.length > 0 && !!preserved };
  }

  const VALUES = {
    egfr: { label: 'eGFR', codes: ['33914-3', '62238-1', '98979-8', '48642-3', '48643-1', '88293-6'], name: /\be?gfr\b|glomerular filtration/i, text: /\beGFR\b\s*(?:is|of|=|:)?\s*(\d{1,3})\b/gi },
    k: { label: 'K+', codes: ['2823-3', '6298-4'], name: /^(?:serum |plasma )?(?:potassium|k\+?)(?:\b|$)/i, text: /(?<![A-Za-z])(?:K\+?|potassium)\s*(?:is|of|=|:)?\s*(\d\.\d)\b/gi },
    cr: { label: 'Cr', codes: ['2160-0', '14682-9'], name: /^(?:serum |plasma )?(?:creatinine|creat|cr)\b(?!.*(?:ratio|clearance|urine|\/))/i, text: /\b(?:creatinine|Cr)\b\s*(?:is|of|=|:)?\s*(\d{2,4})\b/g },
    sbp: { label: 'SBP', codes: ['8480-6'], name: /systolic|^sbp\b/i, text: /\b(?:BP\s*[:=]?\s*(\d{2,3})\s*\/\s*\d{2,3}|SBP\s*[:=]?\s*(\d{2,3}))\b/gi },
    dbp: { label: 'DBP', codes: ['8462-4'], name: /diastolic|^dbp\b/i, text: /\b(?:BP\s*[:=]?\s*\d{2,3}\s*\/\s*(\d{2,3})|DBP\s*[:=]?\s*(\d{2,3}))\b/gi },
    hr: { label: 'HR', codes: ['8867-4'], name: /heart rate|^hr\b|^pulse(?: rate)?$/i, text: /\b(?:HR|heart rate|pulse)\s*[:=]?\s*(\d{2,3})\b/gi }
  };
  const codeText = (c) => String((c && (c.text || ((c.coding || [])[0] || {}).display)) || '');
  const coded = (c, v) => ((c && c.coding) || []).some((x) => v.codes.indexOf(x.code) >= 0) || (v.name.test(codeText(c)) && !/urine|\burin/i.test(codeText(c)));
  /* Latest of each value: chart observations (and BP panels) first, then the notebook's labs, then the text. */
  function values(input) {
    const out = {};
    Object.keys(VALUES).forEach((key) => {
      const v = VALUES[key], hits = [];
      const push = (q, when, src) => { if (q && q.value != null && isFinite(+q.value)) hits.push({ value: +q.value, date: String(when || ''), source: src }); };
      (input.observations || []).forEach((o) => { if (coded(o.code, v)) push(o.valueQuantity, o.effectiveDateTime || o.issued, 'chart'); });
      (input.bp || []).forEach((o) => (o.component || []).forEach((c) => { if (coded(c.code, v)) push(c.valueQuantity, o.effectiveDateTime, 'chart'); }));
      if (!hits.length) (input.labs || []).forEach((l) => { if (v.name.test(String(l.name || '').trim())) push({ value: parseFloat(String(l.value).replace(/[^\d.\-]/g, '')) }, (l.date || '') + (l.time ? 'T' + l.time : ''), 'notebook'); });
      if (hits.length) { out[key] = hits.sort((a, b) => a.date.localeCompare(b.date))[hits.length - 1]; return; }
      const re = new RegExp(v.text.source, v.text.flags), text = (input.parts || []).join('\n'); let m, last = null;
      while ((m = re.exec(text))) last = +(m[1] || m[2]);
      if (last != null) out[key] = { value: last, date: '', source: 'text' };
    });
    return out;
  }

  const medName = (m) => {
    let n = codeText(m.medicationCodeableConcept) || String((m.medicationReference && m.medicationReference.display) || '');
    if (!n) (m.contained || []).forEach((c) => { n = n || codeText(c.code); });
    return n;
  };

  /* input: { parts: [text, oldest first], meds: FHIR MedicationRequest/Statement, conditions: [{text}], observations, bp, labs } */
  function evaluate(cond, input) {
    const parts = (input.parts || []).filter(Boolean), cl = [];
    parts.forEach((t) => cl.push.apply(cl, clauses(t)));
    const d = detect(cond, parts, input.conditions);
    const vals = values(input);
    const chart = (input.meds || []).map(medName).filter(Boolean);
    const allTerms = [].concat.apply([], cond.pillars.map((p) => p.aliases));
    const pillars = cond.pillars.map((p) => {
      const seen = scanMeds(cl, p, allTerms), contra = findContra(cl, p), notes = [];
      const fromChart = p.aliases.filter((a) => chart.some((n) => word(a).test(n)));
      const fromText = p.aliases.filter((a) => seen[a] && seen[a].status === 'active' && fromChart.indexOf(a) < 0);
      const names = fromChart.concat(fromText);
      fromChart.forEach((a) => { if (seen[a] && seen[a].status !== 'active' && seen[a].status !== 'planned') notes.push('Chart lists ' + a + ' as active but the notes say: "' + seen[a].clause + '"'); });
      if (!names.length) {
        p.aliases.forEach((a) => { if (seen[a] && seen[a].status !== 'active') notes.push('Mentioned, not counted (' + seen[a].status + '): "' + seen[a].clause + '"'); });
        (p.unconfirmed_aliases || []).forEach((u) => { if ((seen[u.term] && seen[u.term].status === 'active') || chart.some((n) => word(u.term).test(n) && !has(n, p.aliases) && !/succinate|\b(?:XL|SR|ER|CR)\b|tartrate/i.test(n))) notes.push(u.note); });
      }
      const show = (p.values || []).map((k) => {
        const x = vals[k], lim = (p.limits || {})[k];
        const bad = !!x && !!lim && ((lim.below != null && x.value >= lim.below) || (lim.atLeast != null && x.value < lim.atLeast));
        return { key: k, label: VALUES[k].label, value: x ? x.value : null, date: x ? x.date.slice(0, 10) : '', source: x ? x.source : '', bad: bad };
      });
      return { id: p.id, label: p.label, short: p.short, status: names.length ? 'active' : contra.length ? 'flagged' : 'missing',
        names: Array.from(new Set(names)), notes: Array.from(new Set(notes)), contra: contra, checks: p.safety_checks, values: show, handout_tag: p.handout_tag || '' };
    });
    return { id: cond.id, title: cond.title, short: cond.short, detected: d.detected, ef: d.ef, preserved: d.preserved, evidence: d.evidence,
      active: pillars.filter((p) => p.status === 'active').length, total: pillars.length, pillars: pillars, values: vals };
  }

  function summary(r) {
    const by = (s) => r.pillars.filter((p) => p.status === s);
    const names = [].concat.apply([], by('active').map((p) => p.names));
    let out = r.short + ' GDMT: ' + r.active + '/' + r.total + ' active' + (names.length ? ' (' + names.join(', ') + ')' : '') + '.';
    const miss = by('missing'), flag = by('flagged');
    if (miss.length) {
      const sick = miss.some((p) => p.id !== 'bb');
      out += ' Missing: ' + miss.map((p) => p.short).join(', ') + ' — review ' + (sick ? 'K+, eGFR, BP, and sick-day counseling' : 'HR, BP, and volume status') + ' before initiating.';
    }
    if (flag.length) out += ' Flagged: ' + flag.map((p) => p.short + ' (' + p.contra.map((c) => c.reason).join(', ') + ')').join('; ') + '.';
    const cautions = by('active').filter((p) => p.contra.length);
    if (cautions.length) out += ' Review: ' + cautions.map((p) => p.short + ' (' + p.contra.map((c) => c.reason).join(', ') + ')').join('; ') + '.';
    if (r.preserved) out += ' Note: EF appears preserved' + (r.ef ? ' (' + r.ef.text + ')' : '') + '; 4-pillar targets apply to HFrEF.';
    return out;
  }

  function handoutFor(tag, list) {
    if (!tag) return null;
    const hits = (list || []).filter((h) => (h.tags || []).some((t) => String(t).toLowerCase() === tag.toLowerCase()) && (/^https?:\/\//i.test(h.url || '') || /^handouts\/[^\\:]+$/i.test(h.url || '')) && !String(h.url).includes('..'));
    return hits.filter((h) => h.category === 'Medications')[0] || hits[0] || null;
  }

  const h = (x) => String(x == null ? '' : x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /* Card body for one result. opts: { handouts, siteRoot } */
  function pillarsHtml(r, opts) {
    const icon = { active: '✅', missing: '⚠️', flagged: '🚫' }, word_ = { active: 'Active', missing: 'Missing', flagged: 'Flagged contraindication' };
    let out = '';
    if (r.preserved) out += '<div class="gdmt-warn">EF appears preserved' + (r.ef ? ' (' + h(r.ef.text) + ')' : ' (HFpEF)') + '. These 4 pillars are HFrEF targets; check for a prior reduced EF before acting.</div>';
    else if (!r.ef) out += '<div class="mut">No EF% found: confirm this is HFrEF.</div>';
    out += '<ul class="gdmt-list">' + r.pillars.map((p) => {
      const ho = p.status === 'missing' && handoutFor(p.handout_tag, (opts || {}).handouts);
      const vals = p.values.map((v) => '<span class="gdmt-val' + (v.bad ? ' bad' : '') + '" title="' + h([v.source, v.date].filter(Boolean).join(' ')) + '">' + h(v.label) + ' ' + (v.value == null ? '[__]' : h(v.value)) + (v.bad ? ' !' : '') + '</span>').join(' ');
      return '<li class="gdmt-' + p.status + '"><b>' + icon[p.status] + ' ' + h(p.label) + '</b> <span class="mut">' + word_[p.status] + (p.names.length ? ': ' + h(p.names.join(', ')) : '') + '</span>' +
        p.contra.map((c) => '<div class="gdmt-warn">' + h(c.reason) + ': "' + h(c.clause) + '"</div>').join('') +
        p.notes.map((n) => '<div class="mut">' + h(n) + '</div>').join('') +
        (p.status === 'active' ? '' : '<div class="gdmt-checks">' + p.checks.map(h).join(' · ') + '</div><div>' + vals + '</div>') +
        (ho ? '<a class="chip" href="' + h(new URL(ho.url, opts.siteRoot).href) + '" target="_blank" rel="noopener noreferrer" title="' + h(ho.title) + '">📄 Patient Handout</a>' : '') + '</li>';
    }).join('') + '</ul>';
    return out;
  }

  const api = { clauses, affirmed, clauseStatus, parseEf, detect, evaluate, summary, values, handoutFor, pillarsHtml };
  root.GDMT = api;
  if (typeof module !== 'undefined') module.exports = api;

  /* ---------------- UI: Rounding notebook (needs its VIEWS / curP / save globals) ---------------- */
  if (typeof document === 'undefined' || typeof VIEWS === 'undefined') return;
  const siteRoot = new URL('../../../', location.href).href;
  const load = (f) => fetch(siteRoot + 'data/' + f, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  let cfg = null, seq = 0, results = [];
  const config = () => cfg || (cfg = Promise.all([load('gdmt_rules.json'), load('patient_handouts.json').catch(() => [])]).catch((e) => { cfg = null; throw e; }));

  const st = document.createElement('style');
  st.textContent = '.gdmtBox:empty{display:none}.gdmt>summary{cursor:pointer;font-weight:700;padding:6px 10px}.gdmt .gdmt-b{padding:0 10px 10px}.gdmt-list{list-style:none;margin:6px 0;padding:0}' +
    '.gdmt-list li{border-top:1px solid var(--line);padding:6px 0}.gdmt-checks{font-size:12px;color:var(--mut)}.gdmt-warn{background:var(--ambbg);color:var(--amb);border-radius:6px;padding:3px 8px;margin:3px 0;font-size:12.5px}' +
    '.gdmt-flagged .gdmt-warn{background:var(--redbg);color:var(--red)}.gdmt-val{display:inline-block;font-size:12px;border:1px solid var(--line);border-radius:10px;padding:0 7px;margin:2px 0}.gdmt-val.bad{background:var(--redbg);color:var(--red);font-weight:700}' +
    '.gdmt textarea{width:100%;min-height:90px;box-sizing:border-box}';
  document.head.appendChild(st);

  function inputFor(p, fd) {
    const a = p.admission || {};
    const meds = (a.meds || []).filter((m) => m && m.name).map((m) => (/stop|discontinu|hold|held/i.test((m.dc || '') + ' ' + (m.group || '')) ? 'held ' : '') + [m.name, m.dose, m.freq].filter(Boolean).join(' '));
    const notes = (p.notes || []).slice().sort((x, y) => String(x.date).localeCompare(String(y.date))).map((n) => n.text);
    const problems = (a.problems || []).filter((x) => x && x.text && x.status !== 'Resolved').map((x) => x.text);
    const parts = [a.raw, a.medsRaw, meds.join('\n'), problems.join('\n'), p.reason, (p.gdmt || {}).paste].concat(notes, [(p.noteDraft || {}).text]);
    return { parts: parts.filter(Boolean), meds: fd.meds || [], conditions: fd.conditions || [], observations: fd.observations || [], bp: fd.bp || [], labs: p.labs || [] };
  }
  async function chartData(p) {
    try { const w = window.parent; if (w && w !== window && typeof w.TKFhirData === 'function') return (await w.TKFhirData({ id: p.id, mrn: p.mrn, phn: p.phn })) || {}; } catch (e) {}
    return {};
  }
  async function fill(force) {
    const box = document.querySelector('.gdmtBox'), p = curP(); if (!box || !p) return;
    const my = ++seq;
    let rules, handouts;
    try { [rules, handouts] = await config(); } catch (e) { box.innerHTML = '<div class="mut">GDMT Check: rules could not be loaded.</div>'; return; }
    const fd = await chartData(p);
    if (my !== seq || !box.isConnected || curP() !== p) return;
    const input = inputFor(p, fd);
    results = rules.conditions.map((c) => evaluate(c, input));
    const found = results.filter((r) => r.detected), state = p.gdmt || {};
    const paste = '<details class="gdmt"' + (force ? ' open' : '') + '><summary>Paste Admission Note / Echo / Med List</summary><div class="gdmt-b"><textarea id="gdmtPaste" placeholder="Paste text here. It is checked in this browser.">' + h(state.paste || '') + '</textarea>' +
      '<div><button type="button" class="pri sm" onclick="gdmtRun()">Check</button> <button type="button" class="sm" onclick="gdmtClear()">Clear</button></div></div></details>';
    const src = fd.source && fd.source !== 'none' ? 'Chart + notebook text' : 'Notebook text only (no chart data)';
    if (!found.length) { box.innerHTML = '<details class="gdmt"' + (force ? ' open' : '') + '><summary>GDMT Check: no CHF detected</summary><div class="gdmt-b">' + paste + '</div></details>'; return; }
    box.innerHTML = found.map((r) => {
      const open = state.closed ? '' : ' open';
      return '<details class="gdmt"' + open + ' data-gdmt="1"><summary>GDMT Check: ' + r.active + '/' + r.total + ' Active <span class="mut">' + h(r.short) + (r.ef ? ' · ' + h(r.ef.text) : '') + '</span></summary><div class="gdmt-b">' +
        pillarsHtml(r, { handouts: handouts, siteRoot: siteRoot }) + '<button type="button" class="pri sm" onclick="gdmtCopy(\'' + h(r.id) + '\')">Copy Gap Summary</button> <span class="mut">' + src + ' · unverified decision support</span></div></details>';
    }).join('') + paste;
    const d = box.querySelector('details[data-gdmt]');
    d.addEventListener('toggle', () => { const q = curP(); if (!q || !d.isConnected || !!(q.gdmt || {}).closed === !d.open) return; q.gdmt = Object.assign(q.gdmt || {}, { closed: !d.open }); save(); });
  }
  root.gdmtRun = function () { const p = curP(), t = document.getElementById('gdmtPaste'); if (!p || !t) return; p.gdmt = Object.assign(p.gdmt || {}, { paste: t.value, closed: false }); save(); fill(true); };
  root.gdmtClear = function () { const p = curP(); if (!p) return; p.gdmt = Object.assign(p.gdmt || {}, { paste: '' }); save(); fill(true); };
  root.gdmtCopy = function (id) {
    const r = results.filter((x) => x.id === id)[0]; if (!r) return;
    const t = summary(r);
    try { navigator.clipboard.writeText(t).then(() => toast('Copied the gap summary.'), () => toast('Could not copy.')); } catch (e) { toast('Could not copy.'); }
  };

  const mount = '<div class="gdmtBox dcfull no-print"></div>';
  const pr = VIEWS.problems;
  VIEWS.problems = function (p) { setTimeout(fill, 0); return mount + pr.apply(this, arguments); };
  const dc = VIEWS.discharge;
  if (dc) VIEWS.discharge = function (p) {   // inside the card grid, full width
    setTimeout(fill, 0);
    const out = dc.apply(this, arguments), grid = '<div class="discharge-cards-grid">';
    return out.indexOf(grid) >= 0 ? out.replace(grid, grid + mount) : mount + out;
  };
  try { render(); } catch (e) {}
})(typeof window !== 'undefined' ? window : globalThis);
