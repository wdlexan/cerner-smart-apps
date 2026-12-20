/* Problem <-> medication linking for the Rounding notebook (no DOM).
   Loaded by tools/round/index.html as <script src="../../js/problem-meds.js">; sets window.PM and, under Node, module.exports.
   State: each problem in p.admission.problems gets linkedMedIds: [] (ids of p.admission.meds entries). Meds get a stable `id`
   the first time they are linked (PM.ensureIds). Both live in 'rounding-notebook-v1', so they are in the JSON export and Drive sync.
   The class matcher is a keyword list (UNVERIFIED decision support): it only SUGGESTS; nothing is linked until the user ticks it. */
(function (root) {
  "use strict";
  const PM = {};
  const R = (s) => new RegExp(s, "i");

  /* condition regex -> drug classes. `review:true` = not a treatment for the condition, but worth a look (may cause / worsen it). */
  PM.RULES = [
    { id: "dm", cond: R("\\bdiabet|\\bDM\\b|\\bT[12]DM\\b|hyperglyc|\\bDKA\\b|\\bHHS\\b"), classes: [
      { label: "Metformin", re: R("metformin|glucophage") },
      { label: "Sulfonylurea", re: R("glyburide|glibenclamide|gliclazide|glimepiride|glipizide|diamicron") },
      { label: "SGLT2i", re: R("gliflozin|jardiance|forxiga|invokana") },
      { label: "GLP-1 RA", re: R("glutide|exenatide|tirzepatide|ozempic|victoza|trulicity|mounjaro|rybelsus") },
      { label: "DPP-4i", re: R("gliptin|januvia|tradjenta|onglyza") },
      { label: "Insulin", re: R("insulin|lantus|toujeo|basaglar|levemir|tresiba|novorapid|humalog|humulin|novolin|glargine|aspart|lispro|detemir|degludec|\\bNPH\\b") },
      { label: "Steroid (raises glucose)", re: R("prednisone|prednisolone|dexamethasone|methylprednisolone|hydrocortisone"), review: true } ] },
    { id: "gidysmot", cond: R("ogilvie|pseudo-?obstruction|dysmotility|constipation|ileus|gastroparesis|\\bSBO\\b|bowel obstruction"), classes: [
      { label: "Osmotic laxative", re: R("polyethylene|\\bPEG\\b|lactulose|magnesium (?:hydroxide|citrate)|milk of magnesia|restoralax|lax-a-day") },
      { label: "Stimulant laxative", re: R("senna|sennosides|bisacodyl|glysennid|senokot|dulcolax") },
      { label: "Stool softener / enema", re: R("docusate|colace|enema|glycerin|suppositor") },
      { label: "Prokinetic", re: R("metoclopramide|domperidone|erythromycin|maxeran") },
      { label: "Neostigmine", re: R("neostigmine") },
      { label: "GLP-1 RA (review: slows gut motility)", re: R("glutide|exenatide|tirzepatide|ozempic|victoza|trulicity|mounjaro|rybelsus"), review: true },
      { label: "Opioid (review)", re: R("morphine|hydromorphone|oxycodone|fentanyl|codeine|tramadol|methadone|dilaudid"), review: true },
      { label: "Anticholinergic (review)", re: R("oxybutynin|benztropine|amitriptyline|diphenhydramine|dimenhydrinate|hyoscine|glycopyrr|loperamide|diphenoxylate"), review: true } ] },
    { id: "htn", cond: R("hypertens|\\bHTN\\b"), classes: [
      { label: "ACEi / ARB / ARNI", re: R("pril\\b|sartan|entresto|sacubitril") },
      { label: "CCB", re: R("dipine|diltiazem|verapamil") },
      { label: "Beta-blocker", re: R("olol\\b|carvedilol") },
      { label: "Diuretic", re: R("furosemide|lasix|hydrochlorothiazide|\\bHCTZ\\b|chlorthalidone|indapamide|spironolactone|metolazone") } ] },
    { id: "hf", cond: R("heart failure|\\bCHF\\b|\\bHFrEF\\b|\\bHFpEF\\b|cardiomyopathy"), classes: [
      { label: "ACEi / ARB / ARNI", re: R("pril\\b|sartan|entresto|sacubitril") },
      { label: "Beta-blocker", re: R("bisoprolol|metoprolol|carvedilol|nebivolol") },
      { label: "MRA", re: R("spironolactone|eplerenone") },
      { label: "SGLT2i", re: R("gliflozin|jardiance|forxiga") },
      { label: "Loop diuretic", re: R("furosemide|lasix|bumetanide|torsemide") } ] },
    { id: "af", cond: R("atrial fib|\\bAF\\b|\\bAFib\\b|flutter|\\bDVT\\b|\\bPE\\b|pulmonary embol|\\bVTE\\b"), classes: [
      { label: "Anticoagulant", re: R("apixaban|rivaroxaban|dabigatran|edoxaban|warfarin|heparin|enoxaparin|dalteparin|tinzaparin|eliquis|xarelto") },
      { label: "Rate / rhythm", re: R("metoprolol|diltiazem|digoxin|amiodarone|bisoprolol|verapamil|sotalol|flecainide") } ] },
    { id: "copd", cond: R("copd|asthma|bronchospasm|emphysema"), classes: [
      { label: "Bronchodilator / inhaler", re: R("salbutamol|ipratropium|tiotropium|umeclidinium|formoterol|salmeterol|indacaterol|vilanterol|glycopyrr|ventolin|atrovent|spiriva|symbicort|advair|trelegy|breo") },
      { label: "Steroid", re: R("prednisone|methylprednisolone|budesonide|fluticasone|dexamethasone") } ] },
    { id: "inf", cond: R("pneumonia|\\bCAP\\b|\\bUTI\\b|pyelo|cellulitis|sepsis|bacteremia|abscess|infection|osteomyelitis|endocarditis"), classes: [
      { label: "Antimicrobial", re: R("cillin|cef|ceph|penem|floxacin|mycin|azole|cycline|vancomycin|piperacillin|tazobactam|clavulan|trimethoprim|sulfameth|nitrofurantoin|linezolid|daptomycin|metronidazole|acyclovir|oseltamivir|fluconazole") } ] },
    { id: "gib", cond: R("gi bleed|gib\\b|melena|hematemesis|ulcer|gerd|reflux|dyspepsia"), classes: [
      { label: "PPI / H2RA", re: R("prazole|tidine|pantoloc|losec|nexium") } ] },
    { id: "pain", cond: R("\\bpain\\b|fracture|post-?op|arthritis|neuropath"), classes: [
      { label: "Analgesic", re: R("acetaminophen|tylenol|ibuprofen|naproxen|celecoxib|morphine|hydromorphone|oxycodone|tramadol|gabapentin|pregabalin|lidocaine|ketorolac") } ] },
    { id: "seiz", cond: R("seizure|epilep"), classes: [
      { label: "Antiseizure", re: R("levetiracetam|keppra|phenytoin|valpro|lamotrigine|carbamazepine|lacosamide|topiramate|clobazam|phenobarbital") } ] },
    { id: "delir", cond: R("delirium|agitation|dementia"), classes: [
      { label: "Antipsychotic / sedative", re: R("haloperidol|quetiapine|olanzapine|risperidone|lorazepam|melatonin|trazodone") },
      { label: "Deliriogenic (review)", re: R("benzodiazepine|lorazepam|diazepam|diphenhydramine|dimenhydrinate|morphine|hydromorphone|oxybutynin|benztropine|amitriptyline"), review: true } ] },
  ];

  PM.newId = () => "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  PM.ensureIds = (meds) => { let ch = false; (meds || []).forEach((m) => { if (m && !m.id) { m.id = PM.newId(); ch = true; } }); return ch; };

  const STOP = /\b(?:stop|stopped|d\/c|discontinu\w*|dc'?d)\b/i, HELD = /\b(?:held|hold|holding|withheld|on hold)\b/i;
  /* 'active' (inpatient list, or a home med converted to an active inpatient order), 'held', 'stopped' */
  PM.status = (m) => { const t = (m.dc || "") + " " + (m.group || ""); if (STOP.test(t)) return "stopped"; if (HELD.test(t)) return "held"; return "active"; };

  const clean = (s) => String(s == null ? "" : s).replace(/\s+/g, " ").trim();
  /* "Glyburide 2.5 mg BID": name without brand parentheses / manufacturer text, then dose and frequency (route only if not oral). */
  PM.label = (m, opt) => {
    if (!m) return "";
    const raw = opt && opt.raw, eq = (t) => (raw ? t : String(t == null ? "" : t).replace(/\s*=\s*\d+(?:\.\d+)?\s*(?:tabs?|caps?|tablets?|capsules?)\b/gi, ""));   // "= 1 tab" clutter off unless {raw:true}
    const name = clean(eq(String(m.name || "")).replace(/\(.*?\)/g, " "));
    const dose = clean(eq(m.dose));
    const hasDose = /\d\s*(mg|mcg|g|units?|ml|mmol|meq)\b/i.test(name);
    const fr = clean(eq(String(m.freq || "")).replace(/,?\s*Start:.*$/i, "")).replace(/\bevery\b/i, "q").replace(/\bonce daily\b|\bdaily\b/i, "daily");
    const route = /^(?:oral|po|)$/i.test(clean(m.route)) ? "" : clean(m.route);
    return clean([name, hasDose ? "" : dose, route, fr].filter(Boolean).join(" ")) + (m.prn && !/prn/i.test(fr) ? " PRN" : "");
  };

  PM.linked = (prob, meds) => {
    const ids = (prob && prob.linkedMedIds) || [];
    return ids.map((id) => (meds || []).find((m) => m && m.id === id)).filter(Boolean);
  };
  PM.isLinked = (prob, m) => !!(prob && m && m.id && (prob.linkedMedIds || []).indexOf(m.id) >= 0);
  PM.link = (prob, m) => { if (!prob || !m) return false; if (!m.id) m.id = PM.newId(); prob.linkedMedIds = prob.linkedMedIds || []; if (prob.linkedMedIds.indexOf(m.id) >= 0) return false; prob.linkedMedIds.push(m.id); return true; };
  PM.unlink = (prob, m) => { if (!prob || !m || !prob.linkedMedIds) return false; const n = prob.linkedMedIds.length; prob.linkedMedIds = prob.linkedMedIds.filter((x) => x !== m.id); return n !== prob.linkedMedIds.length; };
  /* two-way: which problems a given med is linked to */
  PM.problemsFor = (m, problems) => (m && m.id ? (problems || []).filter((x) => (x.linkedMedIds || []).indexOf(m.id) >= 0) : []);
  /* ids that no longer point at a med (med deleted): drop them */
  PM.prune = (problems, meds) => { const ok = new Set((meds || []).map((m) => m && m.id).filter(Boolean)); let ch = false; (problems || []).forEach((x) => { if (x.linkedMedIds && x.linkedMedIds.length) { const n = x.linkedMedIds.filter((i) => ok.has(i)); if (n.length !== x.linkedMedIds.length) { x.linkedMedIds = n; ch = true; } } }); return ch; };

  /* Suggestions for a problem title: [{med, cls, review}] (unique meds, treatment classes before review classes) */
  PM.suggest = (title, meds) => {
    const t = String(title || ""), out = [], seen = new Set();
    PM.RULES.forEach((r) => { if (!r.cond.test(t)) return;
      r.classes.forEach((c) => (meds || []).forEach((m) => { if (!m || !m.name || seen.has(m)) return; if (c.re.test(m.name)) { seen.add(m); out.push({ med: m, cls: c.label, review: !!c.review }); } })); });
    return out.sort((a, b) => a.review - b.review);
  };

  /* "Meds: Glyburide 2.5 mg BID, Metformin 500 mg BID (held)"; stopped meds are marked, never silently dropped. '' when nothing linked. */
  PM.line = (prob, meds) => {
    const L = PM.linked(prob, meds); if (!L.length) return "";
    return "Meds: " + L.map((m) => { const s = PM.status(m); return PM.label(m) + (s === "active" ? "" : s === "held" ? " (held)" : " (stopped)"); }).join(", ");
  };
  /* Put the Meds line into free text without duplicating: replaces an existing "Meds:" line, else appends (or inserts at `pos`). */
  PM.merge = (text, line, pos) => {
    text = String(text || ""); if (!line) return text;
    const re = /^[ \t]*Meds:.*$/m;
    if (re.test(text)) return text.replace(re, line);
    if (typeof pos === "number" && pos >= 0 && pos <= text.length) return text.slice(0, pos) + line + text.slice(pos);
    return text + (text && !/\n$/.test(text) ? "\n" : "") + line;
  };
  /* One medication as the chart text reads: name, dose, (route if not oral), frequency - e.g. "sennosides A & B 12 mg tab 12 mg 1 tab DAILY". */
  PM.rawLabel = (m) => {
    const route = /^(?:oral|po|)$/i.test(clean(m.route)) ? "" : clean(m.route);
    const fr = clean(String(m.freq || "").replace(/,?\s*Start:.*$/i, ""));
    return clean([m.name, m.dose, route, fr].filter(Boolean).join(" ")).replace(/[,\s]+$/, "");
  };
  /* "Meds:\n<med>,\n<med>,\n<last med>" - one med per line, comma after every line except the last, no trailing dash. '' when nothing linked. */
  PM.block = (prob, meds) => {
    const L = PM.linked(prob, meds); if (!L.length) return "";
    return "Meds:\n" + L.map((m) => { const s = PM.status(m); return PM.rawLabel(m) + (s === "active" ? "" : s === "held" ? " (held)" : " (stopped)"); }).join(",\n");
  };
  /* An existing Meds: block = a header-only "Meds:" line plus the lines under it up to the first blank line, or a legacy one-line "Meds: a, b". */
  const BLOCK_RE = /^[ \t]*Meds:[ \t]*(?:\n(?![ \t]*(?:\n|$))[^\n]*)+|^[ \t]*Meds:[^\n]*/m;
  /* Meds block at the top of the text; an existing block is replaced in place (narrative kept), exactly one blank line before the narrative. */
  PM.mergeBlock = (text, block) => {
    text = String(text == null ? "" : text); if (!block) return text;
    const m = BLOCK_RE.exec(text);
    if (m) { const head = text.slice(0, m.index), rest = text.slice(m.index + m[0].length).replace(/^\s*\n/, "").replace(/^\n+/, ""); return head + block + (rest.trim() ? "\n\n" + rest : ""); }
    const body = text.replace(/^\s*\n/, "");
    return block + (body.trim() ? "\n\n" + body : "");
  };
  /* For note / handover builders: the line, or '' if the text already carries the same meds (no stale duplicate). */
  PM.lineFor = (prob, meds, existingText) => {
    const l = PM.line(prob, meds); if (!l) return "";
    return String(existingText || "").indexOf(l) >= 0 || /^[ \t]*Meds:[ \t]*\n/m.test(String(existingText || "")) ? "" : l;
  };

  root.PM = PM;
  if (typeof module !== "undefined" && module.exports) module.exports = PM;
})(typeof window !== "undefined" ? window : globalThis);
