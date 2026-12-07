/* Blood Culture Stewardship & Indication Nudge. Classic script (no DOM in the rule engine): window.BCX + module.exports.
 *   parse(text, chart, rec)              -> parsedNote {text,tmax,tmin,hr,rr,sbp,map,wbcHi,wbcLo,anc}. Data priority: chart (FHIR Observations via fromObs) > rec (p.vitals) > pasted text
 *   fromObs(observations, nowMs)         -> chart values from FHIR Observation resources (LOINC or display name)
 *   evaluateBloodCultureStewardship(n)   -> { tier:'RECOMMENDED'|'LOW_YIELD'|'NONE', label, severity:'red'|'amber'|'info'|null, triggers[], rules[], checklist[], note }
 *   html(p) / refresh() / attach(host)   -> compact collapsible card under the 24h Decline Watch banner (wired in tools/round/index.html, block "BCx stewardship")
 * Deterministic keyword + threshold rules. Negated terms ("no fever", "denies rigors", "ruled out") are skipped; "history of / prior" is skipped for infections.
 * Tier 1 always wins over Tier 2. Unverified decision support: check local protocols. */
(function (root, factory) { var api = factory(); if (typeof module === "object" && module.exports) module.exports = api; else root.BCX = api; })(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var NEG = /\b(?:no|not|without|denies|denied|negative for|neg for|ruled out|no evidence of|nil|absence of)\b/i;
  var HIST = /\b(?:history of|hx of|h\/o|prior|previous|remote|resolved|s\/p)\b/i;
  var CHECK1 = "Draw 2 peripheral sets (aerobic + anaerobic) from separate venipuncture sites BEFORE first antibiotic dose; pair central line + peripheral set if CRBSI suspected.";
  var ENDO_NOTE = "Recommend 3 sets from separate sites if endocarditis suspected";
  var CLEAR_NOTE = "Clearance follow-up: repeat blood cultures at 48–72 h (and every 24–48 h until negative) to document clearance.";
  var LOW_NOTE = "Routine blood cultures rarely alter management (<5–10% yield) and increase false-positive contamination risk unless sepsis or endovascular infection is suspected.";

  /* text before a match, cut at the last clause break, so "no fever, but has pyelonephritis" does not negate pyelonephritis */
  function ctx(t, i) { var parts = t.slice(Math.max(0, i - 45), i).split(/[.;,\n]|\bbut\b|\bhowever\b|\bwith\b/i); return parts[parts.length - 1]; }
  function find(t, re, o) {
    o = o || {}; var g = new RegExp(re.source, re.flags.indexOf("g") >= 0 ? re.flags : re.flags + "g"), m, out = [];
    while ((m = g.exec(t))) {
      var pre = ctx(t, m.index);
      if (!(o.neg !== false && NEG.test(pre)) && !(o.hist && HIST.test(pre)) && !(o.skip && o.skip(t, m))) out.push(m[0]);
      if (!m[0].length) g.lastIndex++;
    }
    return out;
  }
  function uniq(a) { var s = {}, o = []; a.forEach(function (x) { var k = String(x).toLowerCase(); if (!s[k]) { s[k] = 1; o.push(x); } }); return o; }
  function q(a) { return uniq(a).slice(0, 3).map(function (x) { return '"' + String(x).toLowerCase() + '"'; }).join(", "); }

  /* ---- parsing ---- */
  function all(t, re, f) { var g = new RegExp(re.source, re.flags.indexOf("g") >= 0 ? re.flags : re.flags + "g"), m, out = []; while ((m = g.exec(t))) { var v = f(m); if (v != null && isFinite(v)) out.push(v); if (!m[0].length) g.lastIndex++; } return out; }
  function mx(a) { return a.length ? Math.max.apply(null, a) : null; }
  function mn(a) { return a.length ? Math.min.apply(null, a) : null; }
  function parseText(t) {
    var temps = all(t, /\b(?:T(?:emp(?:erature)?)?|T ?max|febrile to|fever (?:of|to|up to))\s*[:=]?\s*(3[4-9](?:\.\d)?|4[0-2](?:\.\d)?)\b(?!\s*(?:%|L\b|mg|kg|mmol|\/|yo\b|y\/o))/gi, function (m) { return parseFloat(m[1]); })
      .concat(all(t, /\b(9[5-9]\.\d|10[3-9]\.\d)\s*°?\s*F\b/gi, function (m) { return Math.round((parseFloat(m[1]) - 32) * 5 / 9 * 10) / 10; }));
    var sbps = all(t, /\b(?:BP|blood pressure)\s*[:=]?\s*(\d{2,3})\s*\/\s*\d{2,3}/gi, function (m) { return parseInt(m[1], 10); })
      .concat(all(t, /\bSBP\s*[:=]?\s*(?:<|≤|~)?\s*(\d{2,3})\b(?!\s*\/)/gi, function (m) { return parseInt(m[1], 10); }));
    var maps = all(t, /\b(?:BP|blood pressure)\s*[:=]?\s*(\d{2,3})\s*\/\s*(\d{2,3})/gi, function (m) { return Math.round((+m[1] + 2 * +m[2]) / 3); })
      .concat(all(t, /\bMAP\s*[:=]?\s*(?:<|≤|~)?\s*(\d{2,3})\b/gi, function (m) { return parseInt(m[1], 10); }));
    var wbcs = all(t, /\b(?:WBC|white (?:blood )?(?:cell )?count|leukocytes?)\s*[:=]?\s*(\d{1,3}(?:\.\d+)?)\b/gi, function (m) { var v = parseFloat(m[1]); return v >= 0.1 && v <= 500 ? v : null; });
    var ancs = all(t, /\b(?:ANC|absolute neutrophil(?: count)?|neutrophils?)\s*[:=]?\s*(\d{1,5}(?:\.\d+)?)\b(?!\s*%)/gi, function (m) { var v = parseFloat(m[1]); if (/^neutrophils?$/i.test(m[0].replace(/[\s:=\d.]+$/, "")) && v > 30) return null; return v >= 100 ? v / 1000 : v; });
    return {
      tmax: mx(temps), tmin: mn(temps),
      hr: mx(all(t, /\b(?:HR|heart rate|pulse)\s*[:=]?\s*(\d{2,3})\b/gi, function (m) { var v = parseInt(m[1], 10); return v >= 20 && v <= 250 ? v : null; })),
      rr: mx(all(t, /\b(?:RR|resp(?:iratory)? rate)\s*[:=]?\s*(\d{1,2})\b/gi, function (m) { var v = parseInt(m[1], 10); return v >= 4 && v <= 70 ? v : null; })),
      sbp: mn(sbps.filter(function (v) { return v >= 40 && v <= 300; })), map: mn(maps.filter(function (v) { return v >= 30 && v <= 200; })),
      wbcHi: mx(wbcs), wbcLo: mn(wbcs), anc: mn(ancs)
    };
  }
  var LOINC = {
    tmax: ["8310-5", "8331-1"], hr: ["8867-4"], rr: ["9279-1"], sbp: ["8480-6"], map: ["8478-0"], wbc: ["6690-2", "26464-8", "804-5"], anc: ["751-8", "26499-4", "753-0"]
  };
  var OBSNAME = { tmax: /body temperature|^\s*temp/i, hr: /heart rate|pulse rate/i, rr: /respiratory rate|resp rate/i, sbp: /systolic/i, map: /mean (?:arterial|blood) pressure|\bMAP\b/i, wbc: /\bwbc\b|white (?:blood )?cell|leukocyte/i, anc: /absolute neutrophil|\banc\b|neutrophils?\s*(?:abs|#|count)/i };
  function obsKey(o) {
    var cc = (o && o.code) || {}, codes = (cc.coding || []).map(function (c) { return c && c.code; }), nm = cc.text || ((cc.coding || [])[0] || {}).display || o.name || "";
    for (var k in LOINC) if (codes.some(function (c) { return LOINC[k].indexOf(c) >= 0; })) return k;
    for (var k2 in OBSNAME) if (OBSNAME[k2].test(nm)) return k2;
    return null;
  }
  /* vitals: extreme within the last 36 h (worst case, as the note parser does); labs: newest value. Observations are FHIR resources or {name,value,date} rows. */
  function fromObs(obs, nowMs) {
    var now = nowMs || Date.now(), out = {}, labs = {}, vit = { tmax: [], hr: [], rr: [], sbp: [], map: [] };
    (obs || []).forEach(function (o) {
      var k = obsKey(o); if (!k) return;
      var v = o.valueQuantity ? o.valueQuantity.value : o.value; v = parseFloat(v); if (!isFinite(v)) return;
      var d = Date.parse(o.effectiveDateTime || o.issued || o.date || ""), ok = isFinite(d);
      if (vit[k]) { if (k === "tmax" && v > 45) v = Math.round((v - 32) * 5 / 9 * 10) / 10; if (!ok || now - d <= 36 * 3600e3) vit[k].push(v); }
      else if (!labs[k] || (ok && d > labs[k].d)) { if (k === "anc" && v >= 100) v /= 1000; labs[k] = { v: v, d: ok ? d : 0 }; }
    });
    if (vit.tmax.length) { out.tmax = mx(vit.tmax); out.tmin = mn(vit.tmax); }
    if (vit.hr.length) out.hr = mx(vit.hr); if (vit.rr.length) out.rr = mx(vit.rr);
    if (vit.sbp.length) out.sbp = mn(vit.sbp); if (vit.map.length) out.map = mn(vit.map);
    if (labs.wbc) { out.wbcHi = labs.wbc.v; out.wbcLo = labs.wbc.v; } if (labs.anc) out.anc = labs.anc.v;
    return out;
  }
  /* chart (FHIR) first, then rec (the notebook's structured vitals p.vitals), then the pasted text */
  function parse(text, chart, rec) {
    var t = String(text || ""), x = parseText(t), c = chart || {}, r = rec || {}, n = { text: t }, src = {};
    ["tmax", "tmin", "hr", "rr", "sbp", "map", "wbcHi", "wbcLo", "anc"].forEach(function (k) {
      var rv = k === "tmax" || k === "tmin" ? r.t : r[k];
      if (c[k] != null) { n[k] = c[k]; src[k] = "chart"; } else if (rv != null) { n[k] = rv; src[k] = "record"; } else { n[k] = x[k]; src[k] = x[k] != null ? "note" : ""; }
    });
    if (n.tmax != null && n.tmin == null) n.tmin = n.tmax; if (n.wbcHi != null && n.wbcLo == null) n.wbcLo = n.wbcHi;
    n.src = src; return n;
  }

  /* ---- vocab ---- */
  var INF_RE = /\b(?:sepsis|septic(?! (?:arthritis|emboli))|infection|bacter[a]?emia|rigors?|chills)\b/gi;
  var STROKE_RE = /\b(?:ischemic stroke|stroke|CVA|emboli)\b/gi;
  var SPEC_RE = /\b(?:mycotic(?: aneurysms?)?|Osler(?:'s)?(?: nodes?)?|Janeway(?: lesions?)?|septic emboli)\b/gi;
  var ENDO_RE = /\bendocarditis\b/gi;
  var HARD_RISK = [
    /\b(?:prosthetic|mechanical|bioprosthetic)\s+(?:heart\s+|aortic\s+|mitral\s+)?valves?\b|\bvalve replacement\b|\b(?:AVR|MVR)\b/gi,
    /\b(?:TAVR|TAVI)\b/gi, /\b(?:pacemaker|PPM|CIED)\b/gi, /\b(?:A)?ICD\b(?![- ]?(?:10|9|code))/g,
    /\b(?:vascular graft|aortic graft|AV graft|aorto-?bifemoral)\b/gi, /\b(?:IVDU|IV drug use|injection drug use|PWID|intravenous drug use)\b/gi
  ];
  var NEWMUR_RE = /\bnew (?:systolic |diastolic |regurgitant )?murmur\b/gi, MUR_RE = /\bmurmurs?\b/gi, FEVER_RE = /\b(?:fevers?|febrile|pyrexia)\b/gi;
  var IMM_RE = [/\bneutropeni\w*\b/gi, /\bchemo(?:therapy)?\b/gi, /\btransplant\w*\b/gi, /\bimmuno-?(?:suppress\w*|compromised)\b/gi, /\b(?:asplenia|asplenic|splenectomy)\b/gi];
  var SYN_RE = /\b(?:cholangitis|pyelonephritis|meningitis|epidural abscess|discitis|osteomyelitis|septic arthritis|severe (?:community[- ]acquired )?pneumonia|severe CAP|CRBSI|(?:central )?line infection|catheter[- ]related (?:blood ?stream )?infection)\b/gi;
  var LINE_RE = /\b(?:central (?:venous )?(?:line|catheter)|CVC|PICC|port-?a-?cath|(?:chest |implanted )?port|Hickman|tunn?elled (?:line|catheter)|dialysis catheter)\b/i;
  var SA_RE = /\b(?:Staphylococcus aureus|S\.? ?aureus|MRSA|MSSA|S\.? ?lugdunensis|Staphylococcus lugdunensis)\b/gi;
  var BLOODCTX = /\b(?:bacter[a]?emia|blood cultures?|BCx|BSI|bloodstream|positive (?:blood )?cultures?)\b/i;
  var CAND_RE = /\bcandid[a]?emia\b/gi;
  var CTX2 = [/\b(?:stroke|CVA|ICH|intracerebral hemorrhage|intracranial hemorrhage|subarachnoid|SAH|hemorrhage)\b/gi, /\baspiration pneumonitis\b/gi, /\bpulmonary embol\w+|\b(?:acute|new|submassive|massive) PE\b/gi, /\bpost-?op(?:erative)?\b|\bPOD ?\d+\b/gi];
  var LOCAL_RE = /\b(?:cellulitis|cystitis|lower UTI|UTI|urinary tract infection|community[- ]acquired pneumonia|CAP)\b/gi;

  function many(t, list, o) { var out = []; list.forEach(function (re) { out = out.concat(find(t, re, o)); }); return out; }
  function strokeHits(t) { return find(t, STROKE_RE, { hist: true, skip: function (s, m) { return /pulmonary\s*$/i.test(s.slice(Math.max(0, m.index - 12), m.index)); } }); }

  /* ---- the rule engine ---- */
  function evaluateBloodCultureStewardship(n) {
    n = n || {}; var t = String(n.text || ""), rules = [], low = [];
    var febrile = (n.tmax != null && n.tmax >= 38.0), fevWord = find(t, FEVER_RE), fever = febrile || fevWord.length > 0;
    var feverTxt = febrile ? "Temp " + n.tmax + " °C" : (fevWord.length ? q(fevWord) : "");
    var immHits = many(t, IMM_RE, { hist: false });
    var ancLow = n.anc != null && n.anc < 1.0, imm = immHits.length > 0 || ancLow;
    var immTxt = (ancLow ? ["ANC " + n.anc] : []).concat(immHits.length ? [q(immHits)] : []);

    // Tier 1a: sepsis / hemodynamic instability
    var inf = find(t, INF_RE, { hist: true }), crit = [], hard = false;
    if (n.tmax != null && n.tmax > 38.3) crit.push("Temp " + n.tmax + " °C"); if (n.tmin != null && n.tmin < 36.0) crit.push("Temp " + n.tmin + " °C");
    if (n.hr != null && n.hr > 90) crit.push("HR " + n.hr); if (n.rr != null && n.rr >= 20) crit.push("RR " + n.rr);
    if (n.sbp != null && n.sbp < 90) { crit.push("SBP " + n.sbp); hard = true; } if (n.map != null && n.map < 65) { crit.push("MAP " + n.map); hard = true; }
    if (n.wbcHi != null && n.wbcHi > 12) crit.push("WBC " + n.wbcHi); if (n.wbcLo != null && n.wbcLo < 4) crit.push("WBC " + n.wbcLo);
    if (inf.length && crit.length) rules.push({ id: "sepsis", title: "Sepsis / Hemodynamic Instability", prio: 3, red: hard, matched: [q(inf)].concat(uniq(crit)) });

    // Tier 1b: infective endocarditis / endovascular risk (stroke-restrained: stroke alone never fires)
    var spec = find(t, SPEC_RE), endo = find(t, ENDO_RE), strk = strokeHits(t), hr2 = many(t, HARD_RISK), nm = find(t, NEWMUR_RE), mur = find(t, MUR_RE);
    var fire = spec.length > 0 || ((hr2.length || endo.length) && fever) || (endo.length && (mur.length || strk.length)) || (nm.length && (fever || strk.length));
    if (fire) {
      var em = [].concat(spec.length ? [q(spec)] : [], endo.length ? [q(endo)] : [], hr2.length ? [q(hr2)] : [], nm.length ? [q(nm)] : [], strk.length ? [q(strk)] : [], fever ? [feverTxt] : []);
      rules.push({ id: "endo", title: strk.length ? "Endocarditis / Stroke Risk" : "Endocarditis / Endovascular Risk", prio: 5, red: true, matched: em, extra: ENDO_NOTE });
    }
    // Tier 1c: immunocompromised / febrile neutropenia
    if (fever && imm) rules.push({ id: "neutropenia", title: "Febrile Neutropenia / Immunocompromised", prio: 4, red: ancLow || immHits.some(function (h) { return /neutropeni/i.test(h); }), matched: [feverTxt].concat(immTxt) });
    // Tier 1d: high-bacteremia-risk syndromes
    var syn = find(t, SYN_RE, { hist: true, skip: function (s, m) { return /^line infection$/i.test(m[0].replace(/^central /i, "")) && !LINE_RE.test(s); } });
    if (syn.length) rules.push({ id: "syndrome", title: "High-Bacteremia-Risk Syndrome", prio: 2, red: false, matched: [q(syn)].concat(/line|CRBSI|catheter/i.test(syn.join(" ")) && LINE_RE.test(t) ? ["central line / PICC / port in situ"] : []) });
    // Tier 1e: S. aureus / candidemia clearance
    var sa = find(t, SA_RE, { hist: true, skip: function (s, m) { var after = s.slice(m.index + m[0].length, m.index + m[0].length + 25), near = s.slice(Math.max(0, m.index - 120), m.index + m[0].length + 120);
      return /^\s*(?:screen|swab|nares|colon\w*|carrier|decolon\w*)/i.test(after) || !BLOODCTX.test(near); } });
    var cand = find(t, CAND_RE, { hist: true });
    if (sa.length || cand.length) rules.push({ id: "clearance", title: "Clearance Follow-Up", prio: 1, red: false, matched: [q(sa.concat(cand))], extra: CLEAR_NOTE });

    if (rules.length) {
      rules.sort(function (a, b) { return b.prio - a.prio; });
      var extras = rules.filter(function (r) { return r.extra; }).map(function (r) { return r.extra; });
      return {
        tier: "RECOMMENDED", severity: rules.some(function (r) { return r.red; }) ? "red" : "amber", label: "BCx Recommended: " + rules[0].title,
        rules: rules, triggers: [].concat.apply([], rules.map(function (r) { return r.matched; })),
        checklist: [CHECK1].concat(rules.some(function (r) { return r.id === "endo"; }) ? [ENDO_NOTE] : [], rules.some(function (r) { return r.id === "clearance"; }) ? [CLEAR_NOTE] : []),
        note: "", extras: extras
      };
    }

    // Tier 2: low-yield stewardship guardrail
    var ctxHits = many(t, CTX2, { hist: true }), mild = n.wbcHi != null && n.wbcHi > 11 && n.wbcHi <= 15, f38 = (n.tmax != null && n.tmax > 38.0) || fevWord.length > 0;
    if (ctxHits.length && (f38 || mild)) {
      var isStroke = strokeHits(t).length > 0 || /hemorrhage|ICH|SAH/i.test(ctxHits.join(" "));
      low.push({ id: "poststroke", title: isStroke ? "Post-Stroke" : "Non-Infectious Fever", matched: [q(ctxHits)].concat(f38 ? [(n.tmax != null && n.tmax > 38.0) ? "Temp " + n.tmax + " °C" : q(fevWord)] : [], mild ? ["WBC " + n.wbcHi + " (mild)"] : []).concat(["no sepsis / endocarditis risk / high-risk source matched"]) });
    }
    var loc = find(t, LOCAL_RE, { hist: true }), urosepsis = find(t, /\burosepsis\b|\bflank pain\b/gi);
    var known = n.sbp != null || n.hr != null;
    var stable = known && (n.sbp == null || n.sbp >= 100) && (n.hr == null || n.hr <= 100) && (n.tmax == null || n.tmax <= 38.3) && (n.map == null || n.map >= 65);
    if (loc.length && !urosepsis.length && stable && !imm) low.push({ id: "local", title: "Uncomplicated", matched: [q(loc), "SBP " + (n.sbp != null ? n.sbp : "[__]") + " / HR " + (n.hr != null ? n.hr : "[__]") + " (stable)", "immunocompetent"] });
    if (low.length) {
      low.sort(function (a, b) { return a.id === "local" ? -1 : b.id === "local" ? 1 : 0; });
      return { tier: "LOW_YIELD", severity: "info", label: "BCx Low-Yield: " + low.map(function (r) { return r.title; }).join(" / "), rules: low, triggers: [].concat.apply([], low.map(function (r) { return r.matched; })), checklist: [], note: LOW_NOTE, extras: [] };
    }
    return { tier: "NONE", severity: null, label: "", rules: [], triggers: [], checklist: [], note: "", extras: [] };
  }

  /* ---- card ---- */
  var CSS = "#bcxCard .bcx{border:1px solid;border-radius:8px;margin:6px 0;padding:6px 10px;font-size:13px;line-height:1.4}#bcxCard summary{cursor:pointer;font-weight:600}" +
    "#bcxCard .bcx.red{background:#fef2f2;border-color:#fca5a5;color:#7f1d1d}#bcxCard .bcx.amber{background:#fffbeb;border-color:#fcd34d;color:#78350f}#bcxCard .bcx.info{background:#f1f5f9;border-color:#94a3b8;color:#334155}" +
    "#bcxCard .bcxchip{display:inline-block;background:rgba(255,255,255,.7);border:1px solid rgba(0,0,0,.15);border-radius:10px;padding:0 7px;margin:2px 4px 2px 0;font-size:12px}#bcxCard ul{margin:4px 0 2px 18px;padding:0}";
  function cardHtml(r) {
    if (!r || r.tier === "NONE") return "";
    var chips = uniq(r.triggers).map(function (x) { return '<span class="bcxchip">' + esc(x) + "</span>"; }).join("");
    var body = '<div><b>Matched:</b> ' + chips + "</div>";
    if (r.tier === "RECOMMENDED") body += '<div><b>Checklist:</b><ul>' + r.checklist.map(function (c) { return "<li>" + esc(c) + "</li>"; }).join("") + "</ul></div>";
    else body += "<div><b>Stewardship note:</b> " + esc(r.note) + "</div>";
    return '<div class="bcx ' + r.severity + '"><details ' + (collapsed ? "" : "open") + ' ontoggle="BCX.setCollapsed(!this.open)"><summary>' + (r.tier === "RECOMMENDED" ? "🧫 " : "ℹ️ ") + esc(r.label) + "</summary>" + body + "</details></div>";
  }

  /* ---- wiring (browser only) ---- */
  var T = null, cache = {}, last = null, collapsed = false, host = { patient: function () { return null; }, fhir: null };
  try { collapsed = localStorage.getItem("tk_bcx_collapsed") === "1"; } catch (e) {}
  function setCollapsed(v) { collapsed = !!v; try { localStorage.setItem("tk_bcx_collapsed", v ? "1" : "0"); } catch (e) {} }
  function noteText(p) {
    var a = (p && p.admission) || {}, probs = (a.problems || []).filter(function (x) { return x && x.text && x.status !== "Resolved"; }).map(function (x) { return x.text + " " + (x.plan || ""); }).join("\n");
    return [a.raw, a.oneLiner, a.summary, probs, p && p.reason].filter(Boolean).join("\n");
  }
  function compute(p) {
    if (!p || p.status === "discharged") return { pid: p && p.id, key: "", res: null };
    var text = noteText(p), c = cache[p.id], n = parse(text, c && c.vals, p.vitals);
    return { pid: p.id, key: text, res: evaluateBloodCultureStewardship(n) };
  }
  function html(p) {
    if (!p) return "";
    var cur = last && last.pid === p.id && last.key === noteText(p) ? last : (last = compute(p));
    return '<div id="bcxCard">' + cardHtml(cur.res) + "</div>";
  }
  function paint() { var el = typeof document !== "undefined" && document.getElementById("bcxCard"), p = host.patient(); if (el && p) el.outerHTML = html(p); }
  function run() {
    var p = host.patient(); last = compute(p); paint(); if (!p || !host.fhir) return;
    var c = cache[p.id]; if (c && Date.now() - c.at < 60000) return;
    Promise.resolve(host.fhir(p)).then(function (obs) { if (!obs || !obs.length) return; cache[p.id] = { at: Date.now(), vals: fromObs(obs, Date.now()) }; last = compute(host.patient()); paint(); }).catch(function () {});
  }
  function refresh(delay) { clearTimeout(T); T = setTimeout(run, delay == null ? 300 : delay); }
  function attach(h) {
    host = Object.assign(host, h || {});
    if (typeof document !== "undefined" && !document.getElementById("bcxCss")) { var st = document.createElement("style"); st.id = "bcxCss"; st.textContent = CSS; document.head.appendChild(st); }
  }
  return { evaluateBloodCultureStewardship: evaluateBloodCultureStewardship, parse: parse, parseText: parseText, fromObs: fromObs, cardHtml: cardHtml, html: html, refresh: refresh, attach: attach, setCollapsed: setCollapsed, compute: compute, CHECK1: CHECK1, ENDO_NOTE: ENDO_NOTE, LOW_NOTE: LOW_NOTE };
});
