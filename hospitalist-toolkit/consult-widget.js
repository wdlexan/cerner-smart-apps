/* Consult message button - shared by the toolkit shell and the standalone apps. Read-only; nothing is sent anywhere.
   Builds a ~50-word message in Wayne's format:
     Hello Dr. ___,  This is Wayne, hospitalist. I have NAME, AGE, MRN ___, ... Could you see ... ?  Your help is much appreciated.  Thanks, Wayne
   Patient comes from window.CONSULT_CTX (set by the toolkit shell: { client, topic(), tabKey() }) or from the page's own SMART session.
   Inside toolkit iframes the shell shows the button, so tool pages do not. UNVERIFIED draft written by Claude. */
(function () {
  const SRC = typeof document !== "undefined" && document.currentScript ? document.currentScript.src : "";
  if (window.__consultWidget) return; window.__consultWidget = true;
  try { if (window.top !== window && window.top.__consultWidget) return; } catch (e) { /* cross-origin parent: show it */ }

  const SERVICES = ["Infectious diseases", "General surgery", "Internal medicine", "Cardiology", "Nephrology", "Neurology", "Gastroenterology", "Respirology", "Hematology", "Rheumatology", "Medical oncology", "Endocrinology", "Geriatrics", "Palliative care", "Psychiatry", "Orthopedics", "Urology", "Neurosurgery", "Vascular surgery", "Thoracic surgery", "Interventional radiology", "ICU", "Hospitalist", "Other"];
  // toolkit tab key -> usual service
  const BY_TAB = { abx: "Infectious diseases", fuo: "Infectious diseases", asplenia: "Infectious diseases", covid: "Infectious diseases", abxmap: "Infectious diseases", infections: "Infectious diseases", aki: "Nephrology", transplant: "Nephrology", hypona: "Nephrology", lytes: "Nephrology", acidbase: "Nephrology",
    stroke: "Neurology", neuro: "Neurology", seizure: "Neurology", ae: "Neurology", dementia: "Geriatrics", pd: "Neurology", acls: "ICU", acs: "Cardiology", chf: "Cardiology", as: "Cardiology", af: "Cardiology", liver: "Gastroenterology", sbo: "General surgery", cryo: "Physical medicine & rehabilitation", ibd: "Gastroenterology",
    pc: "Medical oncology", onc: "Medical oncology", ild: "Respirology", pleural: "Respirology", tox: "Medical oncology", bispecific: "Medical oncology", g6pd: "Hematology", rbc: "Hematology", sero: "Rheumatology", hip: "Orthopedics", pain: "Palliative care", diabetes: "Endocrinology", ed: "Psychiatry", edr: "Psychiatry",
    opioid: "Palliative care", hah: "Internal medicine", mobility: "Geriatrics", falls: "Geriatrics", deprx: "Geriatrics", withdrawal: "Addiction medicine" };
  const BY_TITLE = [[/bowel obstruction|\bsbo\b|volvulus/i, "General surgery"], [/serolog|rheumat|lupus|vasculitis/i, "Rheumatology"], [/infect|antibiot|abx|sepsis|fever|fuo/i, "Infectious diseases"], [/\baki\b|kidney|renal|transplant|electrolyte|sodium|acid/i, "Nephrology"], [/stroke|seizure|neuro|encephalit/i, "Neurology"],
    [/dementia|falls|mobility/i, "Geriatrics"], [/pleura|effusion|chest tube|empyema/i, "Respirology"], [/heart|chf|atrial|cardi|nstemi|coronary/i, "Cardiology"], [/liver|cirrho|ibd|crohn|colitis/i, "Gastroenterology"], [/carcinomatosis|oncolog|myeloma|bispecific|toxicit/i, "Medical oncology"],
    [/g6pd|hemat/i, "Hematology"], [/hip|fracture|ortho/i, "Orthopedics"], [/pain|opioid|palliat/i, "Palliative care"], [/diabet/i, "Endocrinology"], [/eating disorder/i, "Psychiatry"]];

  const css = `
  #cw-btn{position:fixed;right:16px;bottom:16px;z-index:99998;background:#0b6bcb;color:#fff;border:0;border-radius:22px;padding:9px 15px;font:600 13.5px system-ui,-apple-system,"Segoe UI",sans-serif;box-shadow:0 3px 10px rgba(0,0,0,.25);cursor:pointer}
  #cw-btn:hover{background:#0957a6}
  #cw-pan{position:fixed;right:16px;bottom:62px;z-index:99999;width:min(460px,calc(100vw - 32px));max-height:calc(100vh - 90px);max-height:calc(100dvh - 90px);overflow:auto;background:#fff;color:#1f2933;border:1px solid #cfd6df;border-radius:12px;box-shadow:0 8px 28px rgba(0,0,0,.25);padding:12px 14px;font:13.5px system-ui,-apple-system,"Segoe UI",sans-serif;display:none}
  #cw-pan h3{margin:0 0 6px;font-size:15px} #cw-pan .row{display:flex;gap:6px;flex-wrap:wrap;margin:5px 0;align-items:center}
  #cw-pan label{font-size:12px;color:#5f6c7b;display:flex;flex-direction:column;gap:2px;flex:1;min-width:120px}
  #cw-pan input,#cw-pan select,#cw-pan textarea{font:13px system-ui,sans-serif;padding:4px 6px;border:1px solid #cfd6df;border-radius:6px;background:#fff;color:#1f2933;width:100%;box-sizing:border-box}
  #cw-pan textarea{min-height:150px;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12.5px}
  #cw-pan .acts{display:flex;justify-content:space-between;align-items:center;margin-top:6px} #cw-pan .muted{color:#5f6c7b;font-size:12px}
  #cw-pan button{font:600 13px system-ui,sans-serif;border-radius:6px;padding:5px 12px;cursor:pointer;border:1px solid #0b6bcb;background:#0b6bcb;color:#fff} #cw-pan button.ghost{background:#fff;color:#0b6bcb}
  @media (prefers-color-scheme: dark){#cw-pan{background:#1a1f26;color:#e8edf2;border-color:#2b333d}#cw-pan input,#cw-pan select,#cw-pan textarea{background:#111418;color:#e8edf2;border-color:#2b333d}#cw-pan .muted,#cw-pan label{color:#9aa7b5}#cw-pan button.ghost{background:#1a1f26}}
  @media (max-width:768px){
    /* phones: hang from the top, below the status bar / Dynamic Island, and scroll inside */
    #cw-pan{top:12px;top:max(12px,env(safe-area-inset-top));bottom:auto;left:8px;right:8px;margin:0 auto;width:auto;max-width:460px;box-sizing:border-box;max-height:calc(100vh - env(safe-area-inset-top) - 16px);max-height:calc(100dvh - env(safe-area-inset-top) - 16px);overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding-bottom:0}
    #cw-pan .acts{position:sticky;bottom:0;z-index:1;flex-wrap:wrap;gap:6px;margin:6px -14px 0;padding:8px 14px;padding-bottom:max(10px,env(safe-area-inset-bottom));background:#fff;border-top:1px solid #cfd6df}
  }
  @media (max-width:768px) and (prefers-color-scheme: dark){#cw-pan .acts{background:#1a1f26;border-color:#2b333d}}
  @media print{#cw-btn,#cw-pan{display:none!important}}`;

  const words = (t) => (String(t).trim().match(/\S+/g) || []).length;
  const ageOf = (b) => { if (!b) return null; const d = new Date(b), n = new Date(); let a = n.getFullYear() - d.getFullYear(); if (n < new Date(n.getFullYear(), d.getMonth(), d.getDate())) a--; return isNaN(a) ? null : a; };


  /* ---- labs: short names, which are pertinent to each service ---- */
  const LAB_SHORT = [[/creatinine(?!.*(urine|clearance|kinase|ratio))/i, "Cr"], [/^potassium|potassium,? (serum|plasma|blood)/i, "K"], [/^sodium|sodium,? (serum|plasma|blood)/i, "Na"], [/bicarbonate|total co2|\bco2\b|\bhco3/i, "HCO3"], [/urea|\bbun\b/i, "Urea"],
    [/hemoglobin(?!.*a1c)|haemoglobin(?!.*a1c)|^hgb\b|^hb\b/i, "Hb"], [/platelet/i, "Plt"], [/^wbc|white blood|leukocyte(?!.*esterase)/i, "WBC"], [/neutrophil/i, "Neut"], [/c.reactive|^crp/i, "CRP"], [/lactate(?! dehydrogenase)|lactic/i, "Lactate"],
    [/procalcitonin/i, "PCT"], [/troponin/i, "Trop"], [/bnp|natriuretic/i, "NT-proBNP"], [/bilirubin/i, "Bili"], [/\balt\b|alanine/i, "ALT"], [/\bast\b|aspartate/i, "AST"], [/alkaline phos|\balp\b/i, "ALP"],
    [/\binr\b|prothrombin/i, "INR"], [/albumin(?!.*urine)/i, "Alb"], [/lipase/i, "Lipase"], [/glucose/i, "Gluc"], [/a1c/i, "A1c"], [/^calcium|calcium,? (total|serum)/i, "Ca"], [/magnesium/i, "Mg"], [/phosph(?!atase)/i, "PO4"],
    [/lactate dehydrogenase|\bldh\b/i, "LDH"], [/ferritin/i, "Ferritin"], [/haptoglobin/i, "Hapto"], [/reticulocyte/i, "Retic"], [/\bpco2\b/i, "pCO2"], [/^ph\b|\bph,? (arterial|venous|blood)/i, "pH"], [/\btsh\b|thyrotropin/i, "TSH"], [/b12|cobalamin/i, "B12"],
    [/\bcea\b/i, "CEA"], [/ca[ -]?125/i, "CA-125"], [/ck\b|creatine kinase/i, "CK"], [/ammonia/i, "NH3"], [/osmolal/i, "Osm"]];
  const PERTINENT = { "Infectious diseases": ["WBC", "CRP", "Lactate", "PCT", "Cr", "Neut"], "General surgery": ["WBC", "Lactate", "Hb", "Lipase", "Bili", "Cr", "INR"], "Internal medicine": ["Hb", "WBC", "Na", "K", "Cr"],
    Cardiology: ["Trop", "NT-proBNP", "K", "Mg", "Cr", "Hb"], Nephrology: ["Cr", "Urea", "K", "Na", "HCO3", "PO4", "Ca"], Neurology: ["Na", "Gluc", "Ca", "WBC"], Gastroenterology: ["Hb", "Bili", "ALT", "ALP", "INR", "Alb", "Lipase", "Plt"],
    Respirology: ["WBC", "CRP", "pCO2", "pH", "NT-proBNP"], Hematology: ["Hb", "Plt", "WBC", "Neut", "INR", "LDH", "Bili", "Retic", "Hapto"], "Medical oncology": ["Hb", "Plt", "WBC", "Neut", "Ca", "Cr", "Alb", "Bili"],
    Endocrinology: ["Gluc", "A1c", "Na", "K", "HCO3", "Ca", "TSH"], Geriatrics: ["Na", "Ca", "Hb", "Cr", "TSH", "B12"], "Palliative care": ["Ca", "Cr", "Na", "Alb", "Hb"], Psychiatry: ["Na", "K", "PO4", "Mg", "Gluc"],
    Orthopedics: ["Hb", "Cr", "INR", "Plt", "WBC"], Urology: ["Cr", "K", "WBC", "Hb"], Neurosurgery: ["Na", "INR", "Plt", "Hb"], "Vascular surgery": ["Hb", "Cr", "Lactate", "INR"], "Thoracic surgery": ["WBC", "Hb", "INR"],
    "Interventional radiology": ["INR", "Plt", "Hb", "Cr"], ICU: ["Lactate", "pH", "pCO2", "HCO3", "Cr", "K", "WBC", "Hb"], Hospitalist: ["Hb", "WBC", "Na", "K", "Cr"], Other: [] };
  const shortName = (n) => { const h = LAB_SHORT.find(([re]) => re.test(n || "")); return h ? h[1] : null; };
  const fmtV = (v) => (Math.abs(v) >= 100 ? Math.round(v) : +(+v).toFixed(Math.abs(v) < 10 ? 2 : 1)).toString().replace(/\.0+$/, "");
  /* observations -> [{key, label, v, prev, unit, t, flag}] latest per short name, newest first */
  function summarizeLabs(obs, all) {
    const by = {};
    (obs || []).forEach((o) => {
      if (!o || !o.valueQuantity || o.valueQuantity.value == null || /entered-in-error|cancelled/.test(o.status || "")) return;
      const name = (o.code && (o.code.text || ((o.code.coding || [])[0] || {}).display)) || "", key = shortName(name) || (all ? name.trim() : "");
      if (!key || /urine|fluid|csf|ascit|pleural/i.test(name)) return;
      const t = new Date(o.effectiveDateTime || o.issued || 0).getTime(); if (!t) return;
      const interp = ((o.interpretation || [])[0] || {}), code = ((interp.coding || [])[0] || {}).code || interp.text || "";
      (by[key] = by[key] || []).push({ v: +o.valueQuantity.value, unit: o.valueQuantity.unit || "", t, flag: /^(H|HH|L|LL|A|AA|HU|LU)$/.test(code) ? code : "" });
    });
    return Object.entries(by).map(([key, a]) => { a.sort((x, y) => y.t - x.t); const vs = a.map((x) => x.v);
      return { key, v: a[0].v, unit: a[0].unit, t: a[0].t, flag: a[0].flag, prev: a.length > 1 ? a[1].v : null, min: Math.min(...vs), max: Math.max(...vs), n: a.length }; }).sort((x, y) => y.t - x.t);
  }
  function labLine(labs) { return labs.length ? "Labs: " + labs.map((l) => `${l.key} ${fmtV(l.v)}${l.prev != null && fmtV(l.prev) !== fmtV(l.v) ? ` (prev ${fmtV(l.prev)})` : ""}`).join(", ") + "." : ""; }

  /* Change only the Labs part of a message the user wrote or edited. prev = the Labs text last put there; line = "Labs: ...." or "" */
  function setLabsLine(text, line, prev) {
    text = String(text || "");
    const own = /^[ \t]*Labs:.*$/m, inline = /Labs: [^\n]*?\.(?=\s|$)/;
    const old = prev && text.includes(prev) ? prev : (text.match(own) || text.match(inline) || [""])[0];
    if (old) {
      if (line) return text.replace(old, () => line);
      const cut = [old + "\n\n", old + "\n", " " + old, old + " "].find((x) => text.includes(x)) || old;
      return text.replace(cut, "");
    }
    if (!line) return text;
    const m = text.match(/^(Your help is much appreciated|Thanks,|Contact for call-back:)/m);
    if (!m) return text.replace(/\s*$/, "") + "\n" + line;
    const head = text.slice(0, m.index);
    return head + line + (/\n\n$/.test(head) ? "\n\n" : "\n") + text.slice(m.index);
  }
  /* "Hello Dr. X," at the top of a saved draft: filled in, or added if the draft has no greeting */
  function setGreeting(text, dr) {
    const re = /^\s*Hello Dr\.[ \t]*[^,\n]*,/, name = String(dr || "").replace(/^dr\.?\s+/i, "").trim();
    if (re.test(text)) return name ? text.replace(re, () => `Hello Dr. ${name},`) : text;
    return `Hello Dr. ${name || "___"},\n\n${text}`;
  }

  /* "Consult HaH" text: ask the Hospital at Home doctor whether the patient fits; unknown sex reads "they are" */
  const hahWho = (sex) => (sex === "female" ? "she is" : sex === "male" ? "he is" : "they are");
  // "Regards to: NAME (MRN: 123)", leaving out whatever is blank (no line at all when both are)
  const hahRegards = (name, mrn) => { const n = String(name || "").trim(), m = String(mrn || "").trim(); return n || m ? "Regards to: " + [n, m && `(MRN: ${m})`].filter(Boolean).join(" ") : ""; };
  const hahMessage = (sex, name, mrn) => { const r = hahRegards(name, mrn); return `Hey\n\n${r ? r + "\n" : ""}Do you think ${hahWho(sex)} a good fit for HaH?\nThanks for reviewing.\n\nCheers\nWayne`; };
  const hahPronoun = (text, sex) => String(text || "").replace(/Do you think (?:she is|he is|they are) /, () => `Do you think ${hahWho(sex)} `);
  // Patient / MRN changed: swap the Regards line we wrote last (one edited by hand is left alone)
  const hahSetRegards = (text, was, now) => {
    const t = String(text || ""); if (was === now) return t;
    if (was) return t.split("\n").flatMap((l) => (l === was ? (now ? [now] : []) : [l])).join("\n");
    return /^Regards to:/m.test(t) ? t : t.replace(/^Do you think /m, () => `${now}\nDo you think `);
  };

  /* Pure builder (also used by tests): o = { dr, service, name, age, sex, mrn, problem, hx, why } */
  function build(o) {
    const sexWord = o.sex === "female" ? "woman" : o.sex === "male" ? "man" : "patient", pro = o.sex === "female" ? "her" : o.sex === "male" ? "him" : "them";
    const who = [o.name || "___", o.age != null && o.age !== "" ? String(o.age) : "", "MRN " + (o.mrn || "___")].filter(Boolean).join(", ");
    const prob = String(o.problem || "___").trim().replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase());
    const art = /^(a|an|the|possible|suspected|new|acute|chronic|severe|recurrent)\b/i.test(prob) || /^[A-Z0-9]{2,}/.test(prob) || /^[A-Z]\.\s/.test(prob) || /s$/.test(prob) || prob === "___" ? "" : /^[aeiou]/i.test(prob) ? "an " : "a ";
    const hx = String(o.hx || "").trim().replace(/([^.!?])$/, "$1.");
    const why = String(o.why || "").trim().replace(/[.?]+$/, "");
    const ask = why ? (o.service === "Infectious diseases" || /advice|recommend|antibiotic|dose|which/i.test(why) ? `Could you see ${pro} for advice on ${why.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}?` : `Could you see ${pro} to ${/^(assess|review|help|consider|see|evaluate|manage)\b/i.test(why) ? why.replace(/^[A-Z]/, (c) => c.toLowerCase()) : "assess " + why.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}?`) : `Could you see ${pro}? ___`;
    const labs = String(o.labs || "").trim().replace(/([^.])$/, "$1.");
    const body = `I have ${who}, a ${sexWord} with ${art}${prob}. ${hx} ${labs === "." ? "" : labs} ${ask}`.replace(/\s+/g, " ").trim();
    const sig = String(o.sig || "").trim();
    return { text: `Hello Dr. ${o.dr || "___"},\n\nThis is Wayne, hospitalist. ${body}\n\nYour help is much appreciated.\n\nThanks,\nWayne${sig ? "\n" + sig : ""}`, words: words(body) + 4 };
  }
  // Specialist list: one per line "Name | Service | cell | pager" (the pager part is left off when there is none). Kept in this browser only (localStorage), never in the public code.
  // Also takes rows copied from Excel (tab-separated, e.g. "Choo, Kelsey<TAB>Pharmacy – Infectious Disease<TAB>250-204-2739 x6721"); a header row is skipped.
  const cleanName = (n) => { n = String(n || "").replace(/\s*\([^)]*\)?\s*$/, "").replace(/\(\s*dr\.?\s*\)/ig, "").replace(/^dr\.?\s+/i, "").replace(/\s+/g, " ").trim();
    const m = n.match(/^([^,]+),\s*(.+)$/); return m ? m[2] + " " + m[1] : n; }; // "Daniels, Shay-Anne (Dr)" -> "Shay-Anne Daniels"
  const isNum = (v) => /\d{3}/.test(v || "") && !/@/.test(v);
  const tabRows = (txt) => String(txt || "").split(/\r?\n/).filter((l) => !/^\s*#/.test(l) && l.trim()).map((l) => l.split("\t").map((x) => x.trim()));
  const hasHeader = (rows) => rows.length > 0 && rows[0].length > 1 && rows[0].some((h) => /^name$/i.test(h)) && rows[0].some((h) => /pager|\b(cell|mobile|phone)/i.test(h));
  function parseContacts(txt) {
    // rows copied or exported with their header row: the headers say which column is Cell and which is Pager
    const tab = tabRows(txt);
    if (hasHeader(tab))
      return sheetContacts(Object.fromEntries(tab.map((v, i) => [i + 1, Object.fromEntries(v.map((x, j) => [j, x]).filter((c) => c[1]))])));
    return String(txt || "").split(/\r?\n/).filter((l) => !/^\s*#/.test(l) && l.trim()).map((l) => (l.includes("|") ? l.split("|") : l.split("\t")).map((x) => x.trim()))
      .filter((p) => p[0] && !/^name$/i.test(p[0])).map(([name, svc, cell, pager]) => {
      pager = isNum(pager) ? pager : "";
      if (!cell && !pager && /\d{3}/.test(svc || "")) { cell = svc; svc = ""; }
      return contact(name && cleanName(name), toService(svc), cell, pager);
    });
  }
  const toService = (t) => { t = String(t || "").replace(/\|/g, "/").trim(); return t ? SERVICES.find((x) => x.toLowerCase().startsWith(t.toLowerCase())) || guessService(t) || t : ""; };
  // Excel sheet (rows from readSheet) -> contacts: finds the header row with Name / Specialty (or Service) / Phone columns.
  // strict = an unnamed sheet: a header with patient columns (MRN, room, age ...) is a patient list, not specialists.
  // Cell column first, then "Phone Number", then any other phone column. A pager-only column is kept apart.
  const PHONE_COLS = [/\b(cell|mobile)/i, /^\s*phone\s*(number|no\.?|#)\s*:?\s*$/i, /\b(phone|tel|telephone)\b|^\s*(phone|tel)/i];
  const PAGER_COL = /\bpager/i, isPagerOnly = (h) => PAGER_COL.test(h) && !/\b(cell|mobile|phone|tel|telephone)\b/i.test(h);
  const MRN_COL = /\bmrn\b|medical record|\bphn\b/i, PATIENT_COL = /^\s*(room|bed|age|dob|date of birth|admi)/i;
  // "(pager)" is a label, not part of the number; a number marked with it is a pager, not a cell
  const PAGER_TAG = /\(\s*pager\s*\)/i;
  const cleanPhone = (v) => String(v || "").replace(/\(\s*pager\s*\)/ig, " ").replace(/\s+/g, " ").trim();
  // one contact; a phone value marked "(pager)" moves to the pager field
  function contact(name, service, cell, pager) {
    let c = PAGER_TAG.test(cell || "") ? "" : cleanPhone(cell); const p = cleanPhone(pager) || (PAGER_TAG.test(cell || "") ? cleanPhone(cell) : "");
    return { name, service, cell: c, pager: p };
  }
  function sheetContacts(rows, strict) {
    const out = [], nums = Object.keys(rows).map(Number).sort((a, b) => a - b); let hdr = null, cN, cS, cP, cG;
    for (const n of nums) {
      const r = rows[n], col = (re) => Object.keys(r).find((c) => re.test(r[c]));
      if (!hdr) { // header = a short "Name" cell with a Specialty / Phone / Email column beside it (title rows above the table are skipped)
        const cN2 = col(/^\s*(full\s+)?(name|physician|specialist|consultant|doctor)s?\s*:?\s*$/i), cS2 = col(/^\s*(specialt|service|dept|department|division|discipline)/i),
          phoneCols = Object.keys(r).filter((c) => !/e-?mail/i.test(r[c])), cE2 = col(/^\s*e-?mail/i),
          cG2 = phoneCols.filter((c) => isPagerOnly(r[c])),
          cP2 = [...new Set(PHONE_COLS.flatMap((re) => phoneCols.filter((c) => !cG2.includes(c) && re.test(r[c]))))];
        if (cN2 && (cS2 || cP2.length || cG2.length || cE2)) {
          if (strict && (col(MRN_COL) || col(PATIENT_COL))) return [];
          hdr = n; cN = cN2; cS = cS2; cP = cP2; cG = cG2; } continue; }
      const r2 = rows[n], svc = String((cS && r2[cS]) || "").trim();
      const vals = cP.map((c) => String(r2[c] || "")), cell = vals.filter((v) => !PAGER_TAG.test(v)).map(cleanPhone).find(Boolean) || "";
      const pager = cG.map((c) => cleanPhone(r2[c])).find(Boolean) || vals.filter((v) => PAGER_TAG.test(v)).map(cleanPhone).find(Boolean) || "";
      const name = cleanName(r2[cN] || (svc && (cell || pager) ? svc : "")).replace(/\|/g, "/"); // an on-call line with no person keeps its service as the name
      if (name) out.push({ name, service: toService(svc), cell, pager });
    }
    return out;
  }
  // what the reader saw in a workbook (tab names, header row, row count): headers only, never the data rows
  const VERSION = "20261228g";
  function describeSheets(sheets) {
    return sheets.map((x) => {
      const nums = Object.keys(x.rows).map(Number).sort((a, b) => a - b), vals = (n) => Object.values(x.rows[n]);
      const hdr = nums.find((n) => vals(n).some((v) => v.length < 30 && /^\s*(full\s+)?((physician|specialist|doctor|patient)\s+)?(name|physician|specialist|consultant|doctor)s?\s*:?\s*$/i.test(v)));
      const cols = hdr == null ? "no header row found" : Object.keys(x.rows[hdr]).map((c) => `${c}: ${x.rows[hdr][c]}`).join(" | ");
      return `Sheet "${x.name || "(unnamed)"}": ${nums.length} rows, ${sheetContacts(x.rows).length} contacts read\n  Headers: ${cols}`;
    }).join("\n");
  }
  /* sheets = [{ name, rows }] -> the specialist list in a workbook, or [] when it is not one (then it is read as a patient list).
     A "Specialists" sheet wins; otherwise any contact-style sheet, unless the workbook has an MRN column anywhere. */
  function workbookContacts(sheets) {
    const named = sheets.filter((x) => /specialist/i.test(x.name || ""));
    if (!named.length && sheets.some((x) => Object.values(x.rows).some((r) => Object.values(r).some((v) => v.length < 30 && MRN_COL.test(v))))) return [];
    const seen = new Set();
    return (named.length ? named : sheets).flatMap((x) => sheetContacts(x.rows, !named.length)).filter((c) => { const k = [c.name, c.service, c.cell, c.pager].join("|").toLowerCase(); return !seen.has(k) && !!seen.add(k); });
  }
  const digits = (c) => { let d = String(c || "").split(/\s*(?:x|ext\.?|extension)\s*\d/i)[0].replace(/[^\d+]/g, ""); if (/^\d{10}$/.test(d)) d = "+1" + d; else if (/^1\d{10}$/.test(d)) d = "+" + d; return d; };
  // iPhone Messages wants sms:NUMBER&body=… ; Android wants ?body=
  function smsLink(cell, text, ios) { return "sms:" + digits(cell) + (ios ? "&" : "?") + "body=" + encodeURIComponent(text || ""); }
  // Contacts from the iPhone: vCard (.vcf) files shared from the Contacts app, or the Contact Picker where Safari has it.
  const SVC_ALIAS = [[/hospitalist/i, "Hospitalist"], [/\bID\b|infectio/i, "Infectious diseases"], [/gen(eral)?\.? ?surg/i, "General surgery"], [/cardio|\bcard\b/i, "Cardiology"], [/nephro|renal|kidney/i, "Nephrology"], [/neurosurg/i, "Neurosurgery"], [/neuro/i, "Neurology"],
    [/\bGI\b|gastro/i, "Gastroenterology"], [/resp|pulm|lung/i, "Respirology"], [/hemat|haemat/i, "Hematology"], [/rheum/i, "Rheumatology"], [/onc/i, "Medical oncology"], [/endo|diabet/i, "Endocrinology"], [/geriat/i, "Geriatrics"],
    [/palliat/i, "Palliative care"], [/psych/i, "Psychiatry"], [/ortho/i, "Orthopedics"], [/urol/i, "Urology"], [/vascular/i, "Vascular surgery"], [/thoracic/i, "Thoracic surgery"], [/\bIR\b|interv/i, "Interventional radiology"], [/\bICU\b|intensiv|critical care/i, "ICU"], [/internal med|\bIM\b/i, "Internal medicine"]];
  const guessService = (t) => { const h = SVC_ALIAS.find(([re]) => re.test(t || "")); return h ? h[1] : ""; };
  function parseVcards(txt) {
    const out = [];
    String(txt || "").replace(/\r?\n[ \t]/g, "").split(/BEGIN:VCARD/i).slice(1).forEach((card) => {
      const lines = card.split(/\r?\n/), get = (k) => lines.filter((l) => new RegExp("^(item\\d+\\.)?" + k + "[;:]", "i").test(l));
      const val = (l) => l.slice(l.indexOf(":") + 1).replace(/\\,/g, ",").replace(/\\;/g, ";").replace(/\\n/gi, " ").trim();
      const n = (get("N")[0] && val(get("N")[0]).split(";")) || [], fn = get("FN")[0] ? val(get("FN")[0]) : "";
      const isPg = (l) => /pager/i.test(l.split(":")[0]), pg = get("TEL").find(isPg), tels = get("TEL").filter((l) => !isPg(l));
      const tel = tels.find((l) => /cell|mobile|iphone/i.test(l.split(":")[0])) || tels[0];
      const extra = [...get("ORG"), ...get("TITLE"), ...get("NOTE")].map(val).join(" ") + " " + fn;
      const name = (n[0] || fn.replace(/^dr\.?\s+/i, "").split(/\s+/).pop() || "").trim();
      if (name && (tel || pg)) out.push({ name, service: guessService(extra), cell: tel ? val(tel) : "", pager: pg ? val(pg) : "" });
    });
    return out;
  }
  const contactLine = (c) => [c.name, c.service || "", c.cell || ""].concat(c.pager ? [c.pager] : []).join(" | ");
  // add contacts to a list: an entry already there (same number, or same name with no number) is not doubled, and gets any number it was missing
  function mergeContacts(have, list) {
    const out = have.map((c) => Object.assign({}, c)), num = (v) => digits(v).slice(-10), nums = (c) => [num(c.cell), num(c.pager)].filter(Boolean);
    let added = 0, filled = 0;
    (list || []).forEach((c) => {
      if (!c.name) return;
      const same = (o) => o.name.toLowerCase() === c.name.toLowerCase(), shared = (o) => nums(o).some((n) => nums(c).includes(n));
      const old = out.find((o) => same(o) && (shared(o) || !nums(c).length || !nums(o).length)) || out.find(shared);
      if (!old) { out.push(c); added++; return; }
      if (same(old)) ["cell", "pager"].forEach((k) => { if (!old[k] && c[k] && !nums(old).includes(num(c[k]))) { old[k] = c[k]; filled++; } });
    });
    return { list: out, added, filled };
  }
  // put a new Cell / Pager on one specialist in the list text; only that line changes (comments and other lines are kept)
  function setNumber(text, who, field, value) {
    const same = (c) => !!c && ["name", "service", "cell", "pager"].every((k) => c[k] === who[k]);
    const line = contactLine(Object.assign({}, who, { [field]: String(value || "").replace(/[|\t\r\n]+/g, " ").trim() })), next = parseContacts(line)[0];
    const lines = String(text || "").split("\n"), i = hasHeader(tabRows(text)) ? -1 : lines.findIndex((l) => same(parseContacts(l)[0]));
    if (i >= 0) { lines[i] = line; return { text: lines.join("\n"), contact: next }; }
    const all = parseContacts(text), j = all.findIndex(same); // a list pasted with its header row: rewrite it as plain lines
    if (j < 0) return null;
    all[j] = next; return { text: all.map(contactLine).join("\n"), contact: next };
  }
  // Specialist list -> the parts of a one-sheet .xlsx (Name | Specialty | Phone), readable by sheetContacts()
  function xlsxParts(list) {
    const x = (t) => String(t == null ? "" : t).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const rows = [["Name", "Specialty", "Cell", "Pager"]].concat((list || []).map((c) => [c.name, c.service, c.cell, c.pager]));
    const sheet = rows.map((r, i) => `<row r="${i + 1}">` + r.map((v, j) => (v ? `<c r="${"ABCD"[j]}${i + 1}" t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>` : "")).join("") + "</row>").join("");
    const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', pk = "http://schemas.openxmlformats.org/package/2006/", od = "http://schemas.openxmlformats.org/officeDocument/2006/relationships", sm = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
    return {
      "[Content_Types].xml": `${head}<Types xmlns="${pk}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${sm}sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${sm}worksheet+xml"/></Types>`,
      "_rels/.rels": `${head}<Relationships xmlns="${pk}relationships"><Relationship Id="rId1" Type="${od}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      "xl/workbook.xml": `${head}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${od}"><sheets><sheet name="Specialists" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      "xl/_rels/workbook.xml.rels": `${head}<Relationships xmlns="${pk}relationships"><Relationship Id="rId1" Type="${od}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
      "xl/worksheets/sheet1.xml": `${head}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="4" width="30" customWidth="1"/></cols><sheetData>${sheet}</sheetData></worksheet>`
    };
  }

  // Patients from Wayne's VGH list Excel (tools/plist format): D room, E age, F name ("Smith, Ann"), H admit reason, O issues, pmhx rows under the name.
  // Read in the browser only; nothing from the file is saved.
  const unx = (t) => String(t).replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
  function readSheet(sheetXml, sstXml) {
    const sst = []; String(sstXml || "").replace(/<si>([\s\S]*?)<\/si>/g, (m, x) => { sst.push(unx((x.match(/<t[^>]*>[\s\S]*?<\/t>/g) || []).join(""))); return m; });
    const rows = {};
    String(sheetXml).replace(/<c r="([A-Z]+)(\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g, (m, col, r, attrs, body) => {
      if (!body) return m; const t = (attrs.match(/t="(\w+)"/) || [])[1]; let v;
      if (t === "inlineStr") v = unx((body.match(/<t[^>]*>[\s\S]*?<\/t>/g) || []).join(""));
      else { const x = (body.match(/<v>([\s\S]*?)<\/v>/) || [])[1]; if (x == null) return m; v = t === "s" ? sst[+x] || "" : unx(x); }
      v = String(v).trim(); if (v) (rows[r] = rows[r] || {})[col] = v; return m;
    });
    return rows;
  }
  // worksheet file path -> tab name
  function sheetNames(wb, rels) {
    const attr = (tag, a) => unx((tag.match(new RegExp(`\\s${a}="([^"]*)"`)) || [])[1] || ""), target = {}, out = {};
    (String(rels).match(/<Relationship\b[^>]*>/g) || []).forEach((t) => { const to = attr(t, "Target").replace(/^\//, ""); target[attr(t, "Id")] = to.startsWith("xl/") ? to : "xl/" + to; });
    (String(wb).match(/<sheet\b[^>]*>/g) || []).forEach((t) => { const k = target[attr(t, "r:id")]; if (k) out[k] = attr(t, "name"); });
    return out;
  }
  function listPatients(rows) {
    const nums = Object.keys(rows).map(Number).sort((a, b) => a - b), hdr = rows[nums[0]] || {};
    const colOf = (re) => Object.keys(hdr).find((c) => re.test(hdr[c]));
    const cMrn = colOf(/\bmrn\b|medical record/i), cSex = colOf(/^\s*(sex|gender)\s*$/i);
    const out = []; let cur = null;
    nums.slice(1).forEach((n) => {
      const r = rows[n], f = r.F || "";
      // a patient is a name with a room (D) on the same row; text in the name column without a room is that patient's pmhx
      if (/^pmhx:?/i.test(f) || (cur && !r.D)) { if (cur) { const t = f.replace(/^pmhx:?\s*/i, ""); if (t) cur.pmhx.push(t); if (r.O) cur.issues.push(r.O); } return; }
      if (!f || !r.D || /^(name|patient)$/i.test(f)) { cur = null; return; }
      let name = f; if (/,/.test(name)) name = name.split(",").map((x) => x.trim()).filter(Boolean).reverse().join(" ");
      const sx = String(cSex ? r[cSex] || "" : "").toLowerCase();
      cur = { name, age: r.E && /^\d+(\.\d+)?$/.test(r.E) ? String(Math.floor(+r.E)) : (r.E || ""), room: r.D || "", reason: r.H || "", mrn: cMrn ? r[cMrn] || "" : "",
        sex: /^f/.test(sx) ? "female" : /^m/.test(sx) ? "male" : "", issues: r.O ? [r.O] : [], pmhx: [] };
      out.push(cur);
    });
    return out;
  }
  /* ---- when to consult: chart findings -> suggested consults (rules only; a prompt to think, not an order) ----
     d = { labs: summarizeLabs(...) output, probs: [active problem strings], micro: [culture result strings] }
     returns [{ service, problem, why, labs:[keys], reason, urgent }] most urgent first. SI units assumed (Hb g/L, Cr µmol/L); g/dL and mg/dL are converted. */
  function suggest(d) {
    const L = {}; (d.labs || []).forEach((l) => (L[l.key] = l));
    const conv = (l, k) => { if (!l) return null; const f = (x) => (x == null ? null : k === "Hb" && x < 25 ? x * 10 : k === "Cr" && x < 20 ? x * 88.4 : x); return Object.assign({}, l, { v: f(l.v), prev: f(l.prev), min: f(l.min), max: f(l.max) }); };
    const g = (k) => conv(L[k], k), P = (d.probs || []).join(" | "), M = (d.micro || []).join(" | "), has = (re) => re.test(P);
    const out = [], add = (o) => out.push(Object.assign({ labs: [], urgent: false }, o));
    // Infectious diseases
    if (/staph[a-z]*\.? aureus|\bS\.? ?aureus\b|\bMRSA\b|\bMSSA\b/i.test(M) || has(/staph[a-z]* aureus bacter|\bMRSA bacter|\bMSSA bacter|S\.? aureus bacter/i))
      add({ service: "Infectious diseases", problem: "S. aureus bacteremia", why: "S. aureus bacteremia management (echo, source control, antibiotic and duration)", labs: ["WBC", "CRP", "Cr"], urgent: true,
        reason: "S. aureus in a blood culture. An ID consult is recommended for every S. aureus bacteremia (linked with lower mortality)." });
    if (/candida/i.test(M) || has(/candidemia|candidaemia/i))
      add({ service: "Infectious diseases", problem: "candidemia", why: "candidemia management (eye exam, line removal, antifungal and duration)", labs: ["WBC", "CRP", "Cr"], urgent: true, reason: "Candida in a blood culture – ID input is standard for candidemia." });
    if (has(/necroti[sz]ing fasciitis/i)) add({ service: "General surgery", problem: "possible necrotizing fasciitis", why: "urgent surgical assessment and debridement", labs: ["WBC", "CRP", "Lactate", "Cr"], urgent: true, reason: "Necrotizing fasciitis on the problem list – needs urgent surgery." });
    // Nephrology
    const K = g("K"), Cr = g("Cr"), HC = g("HCO3"), PH = g("pH"), Na = g("Na"), Lac = g("Lactate"), Hb = g("Hb"), Plt = g("Plt"), Tr = g("Trop"), CO2 = g("pCO2");
    if (K && K.v >= 6.5) add({ service: "Nephrology", problem: `severe hyperkalemia (K ${fmtV(K.v)})`, why: "assess need for urgent dialysis", labs: ["K", "Cr", "HCO3", "Urea"], urgent: true, reason: `K ${fmtV(K.v)} (≥ 6.5) – treat now and involve nephrology if it does not settle or with AKI.` });
    const aki3 = Cr && Cr.n > 1 && (Cr.v >= 3 * Cr.min || (Cr.v >= 354 && Cr.v - Cr.min >= 26.5));
    if (aki3) add({ service: "Nephrology", problem: "AKI (KDIGO stage 3)", why: "AKI work-up and need for dialysis", labs: ["Cr", "Urea", "K", "HCO3", "Na"], reason: `Cr ${fmtV(Cr.v)} from ${fmtV(Cr.min)} in the past week – stage 3 AKI.` });
    if (has(/glomerulonephritis|\bGN\b|vasculitis|interstitial nephritis|\bAIN\b|nephrotic/i)) add({ service: "Nephrology", problem: (P.match(/glomerulonephritis|vasculitis|interstitial nephritis|nephrotic syndrome/i) || ["possible glomerulonephritis"])[0].toLowerCase(), why: "diagnosis (urine sediment, serology, ± biopsy) and treatment", labs: ["Cr", "Urea", "K", "Alb"], reason: "GN / AIN / vasculitis on the problem list – nephrology usually leads." });
    if (Na && Na.v <= 120) add({ service: "Nephrology", problem: `severe hyponatremia (Na ${fmtV(Na.v)})`, why: "safe correction plan and cause", labs: ["Na", "K", "Cr", "Gluc"], reason: `Na ${fmtV(Na.v)} (≤ 120) – high risk of seizures and overcorrection.` });
    // ICU
    if ((Lac && Lac.v >= 4) || (PH && PH.v < 7.2) || (PH && PH.v < 7.3 && CO2 && CO2.v > 60))
      add({ service: "ICU", problem: Lac && Lac.v >= 4 ? `lactate ${fmtV(Lac.v)}` : CO2 && CO2.v > 60 && PH.v < 7.3 ? "hypercapnic respiratory failure" : `severe acidosis (pH ${fmtV(PH.v)})`, why: "assessment for ICU / higher level of care", labs: ["Lactate", "pH", "pCO2", "HCO3", "Cr", "K"], urgent: true,
        reason: [Lac && Lac.v >= 4 ? `lactate ${fmtV(Lac.v)} (≥ 4)` : "", PH && PH.v < 7.2 ? `pH ${fmtV(PH.v)}` : "", PH && PH.v < 7.3 && CO2 && CO2.v > 60 ? `pCO2 ${fmtV(CO2.v)} with pH ${fmtV(PH.v)}` : ""].filter(Boolean).join(", ") + " – consider ICU / outreach." });
    else if (HC && HC.v <= 12) add({ service: "Nephrology", problem: `severe metabolic acidosis (HCO3 ${fmtV(HC.v)})`, why: "cause and need for dialysis", labs: ["HCO3", "Cr", "K", "Lactate"], reason: `HCO3 ${fmtV(HC.v)} (≤ 12).` });
    // GI
    const hbDrop = Hb && Hb.max - Hb.v;
    if (hbDrop >= 20 && has(/gi bleed|gastrointestinal (bleed|hemorrhage|haemorrhage)|melena|melaena|hematemesis|haematemesis|hematochezia|peptic ulcer|varic/i))
      add({ service: "Gastroenterology", problem: /hematochezia|lower gi/i.test(P) ? "lower GI bleed" : "upper GI bleed", why: "endoscopy", labs: ["Hb", "Plt", "INR", "Urea", "Cr"], urgent: true, reason: `Hb ${fmtV(Hb.v)} from ${fmtV(Hb.max)} (fall of ${fmtV(hbDrop)} g/L) with a GI bleed on the problem list.` });
    // Cardiology
    const trHigh = Tr && (/^H/.test(Tr.flag || "") || (/ng\/l/i.test(Tr.unit) && Tr.v > 26) || (/(ug|µg|mcg)\/l|ng\/ml/i.test(Tr.unit) && Tr.v > 0.04));
    if (trHigh && Tr.prev != null && Tr.v >= 1.2 * Tr.prev)
      add({ service: "Cardiology", problem: "rising troponin", why: "assess for acute coronary syndrome", labs: ["Trop", "Hb", "K", "Cr"], reason: `Troponin ${fmtV(Tr.v)} from ${fmtV(Tr.prev)} – rising. Check ECG and symptoms first (type 2 MI is common).` });
    if (has(/complete heart block|third.degree|mobitz (type )?(ii|2)|ventricular tachycardia|\bVT\b|torsade/i))
      add({ service: "Cardiology", problem: (P.match(/complete heart block|third.degree (av )?block|mobitz (type )?(ii|2)|ventricular tachycardia|torsades?/i) || ["arrhythmia"])[0].toLowerCase(), why: "pacing / arrhythmia management", labs: ["K", "Mg", "Trop"], urgent: true, reason: "High-grade AV block or ventricular arrhythmia on the problem list." });
    // Hematology
    if (Plt && Plt.v < 50) add({ service: "Hematology", problem: `thrombocytopenia (platelets ${fmtV(Plt.v)})`, why: "work-up (HIT, TTP/HUS, marrow, drugs) and transfusion threshold", labs: ["Plt", "Hb", "WBC", "INR", "LDH", "Bili"], reason: `Platelets ${fmtV(Plt.v)} (< 50). Check for a known cause (chemo, cirrhosis) before calling.` });
    // Neuro / neurosurgery
    if (has(/cauda equina|cord compression|spinal cord compression|epidural (abscess|hematoma)|subdural/i))
      add({ service: "Neurosurgery", problem: (P.match(/cauda equina( syndrome)?|(spinal )?cord compression|epidural (abscess|hematoma)|(acute |chronic )?subdural (hematoma|haematoma)?/i) || ["spinal emergency"])[0].toLowerCase(), why: "urgent neurosurgical assessment", labs: ["INR", "Plt", "Hb"], urgent: true, reason: "Spinal or subdural emergency on the problem list." });
    if (has(/status epilepticus|guillain|myasthenia|\bGBS\b/i))
      add({ service: "Neurology", problem: (P.match(/status epilepticus|guillain[- ]barr[eé]( syndrome)?|myasthenia( gravis)?/i) || ["neuromuscular emergency"])[0].toLowerCase(), why: "diagnosis and treatment (watch breathing – FVC/NIF)", labs: ["Na", "Gluc", "Ca"], urgent: true, reason: "Status epilepticus, GBS or myasthenia on the problem list." });
    // General surgery
    if (has(/bowel obstruction|perforat|ischemic (bowel|colitis)|mesenteric ischemia|appendicitis|cholecystitis|cholangitis/i) && !out.some((o) => o.service === "General surgery"))
      add({ service: "General surgery", problem: (P.match(/(small |large )?bowel obstruction|perforat\w*( viscus)?|ischemic (bowel|colitis)|mesenteric ischemia|appendicitis|cholecystitis|cholangitis/i) || ["acute abdomen"])[0].toLowerCase(), why: "surgical assessment", labs: ["WBC", "Lactate", "Hb", "Cr", "Lipase"], reason: "Surgical abdominal problem on the problem list." });
    // one card per service, urgent first
    const by = {}; out.forEach((o) => { if (!by[o.service]) by[o.service] = o; else { by[o.service].reason += " Also: " + o.reason; by[o.service].urgent = by[o.service].urgent || o.urgent; by[o.service].problem += " and " + o.problem; by[o.service].labs = [...new Set(by[o.service].labs.concat(o.labs))]; } });
    return Object.values(by).sort((a, b) => b.urgent - a.urgent);
  }
  // culture results as text, from lab Observations (blood cultures only)
  function microText(obs) {
    return (obs || []).filter((o) => o && /culture|blood c/i.test((o.code && (o.code.text || ((o.code.coding || [])[0] || {}).display)) || "") && /blood/i.test(JSON.stringify(o.code || "") + JSON.stringify(o.specimen || "")))
      .map((o) => [o.valueString, o.valueCodeableConcept && (o.valueCodeableConcept.text || ((o.valueCodeableConcept.coding || [])[0] || {}).display), ...(o.note || []).map((n) => n.text), o.conclusion].filter(Boolean).join(" "))
      .filter((t) => t && !/no growth|negative|pending/i.test(t));
  }
  window.ConsultWidget = { describeSheets, hahMessage, hahPronoun, hahRegards, hahSetRegards, sheetNames, setLabsLine, setGreeting, xlsxParts, workbookContacts, build, suggest, microText, summarizeLabs, labLine, shortName, PERTINENT, parseContacts, sheetContacts, smsLink, mergeContacts, setNumber, SERVICES, parseVcards, guessService, contactLine, readSheet, listPatients };
  if (typeof document === "undefined") return;

  let pt = null, probs = [], labs = [], labsLoaded = false, micro = [], probsLoaded = false, chartSaved = null, lastOv = null;
  async function loadPatient() {
    const ctx = window.CONSULT_CTX || {};
    let client = ctx.client || null;
    if (!client && window.FHIR && (location.search.includes("code=") || sessionStorage.getItem("SMART_KEY"))) { try { client = await FHIR.oauth2.ready(); } catch (e) {} }
    if (ctx.patient) pt = ctx.patient;
    else if (client) { try { pt = await client.patient.read(); } catch (e) {} }
    if (ctx.labs && !labsLoaded) { labs = summarizeLabs(ctx.labs, true); micro = microText(ctx.labs); labsLoaded = true; }
    if (client && !labsLoaded) {
      try {
        const since = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
        const obs = await client.request(`Observation?patient=${client.patient.id}&category=laboratory&date=ge${since}&_count=200`, { pageLimit: 3, flat: true });
        labs = summarizeLabs(obs, true); micro = microText(obs); labsLoaded = true;
      } catch (e) { labsLoaded = true; }
    }
    if (client && !probsLoaded) { probsLoaded = true;
      try {
        const cs = await client.request(`Condition?patient=${client.patient.id}&_count=100`, { flat: true });
        probs = [...new Set(cs.filter((c) => !(c.clinicalStatus && /resolved|inactive/.test(JSON.stringify(c.clinicalStatus)))).map((c) => (c.code && (c.code.text || ((c.code.coding || [])[0] || {}).display)) || "").filter(Boolean))].slice(0, 40);
      } catch (e) {}
    }
  }
  function patientFields() {
    if (!pt) return { name: "", age: "", sex: "", mrn: "" };
    const n = (pt.name || []).find((x) => x.use === "official") || (pt.name || [])[0] || {};
    let name = [(n.given || []).join(" "), n.family].filter(Boolean).join(" ") || n.text || "";
    if (/,/.test(name)) name = name.split(",").map((x) => x.trim()).reverse().join(" ");
    const id = (pt.identifier || []).find((i) => /\bMR\b|mrn|medical record/i.test(JSON.stringify(i.type || "") + " " + (i.system || "")));
    return { name, age: ageOf(pt.birthDate), sex: String(pt.gender || "").toLowerCase(), mrn: id ? id.value : "" };
  }
  function topic() { const c = window.CONSULT_CTX; try { return (c && c.topic && c.topic()) || document.title.replace(/\s*[–-]\s*(Hospitalist Toolkit|launching).*$/i, ""); } catch (e) { return document.title; } }
  function defaultService() {
    const c = window.CONSULT_CTX; let k = ""; try { k = (c && c.tabKey && c.tabKey()) || ""; } catch (e) {}
    // a tab can name a better service for the loaded patient (e.g. Oncology tab → Hematology for leukemia/lymphoma)
    const ov = window.CONSULT_SERVICE_OVERRIDE || {}; if (k && ov[k]) return ov[k]; if (!k && window.CONSULT_SERVICE) return window.CONSULT_SERVICE;
    if (BY_TAB[k]) return BY_TAB[k];
    const t = topic(); const hit = BY_TITLE.find(([re]) => re.test(t)); return hit ? hit[1] : "Internal medicine";
  }

  function el(tag, attrs, html) { const e = document.createElement(tag); Object.assign(e, attrs || {}); if (html != null) e.innerHTML = html; return e; }
  function init() {
    document.head.appendChild(el("style", {}, css));
    const btn = el("button", { id: "cw-btn", type: "button", title: "Draft a consult message (ID, surgery, any service)" }, "✉ Consult");
    const pan = el("div", { id: "cw-pan", role: "dialog" }, `
      <h3 style="display:flex;align-items:center;gap:8px">Consult message <button type="button" class="ghost" id="cw-reset" title="Clear the recipient and rebuild the text for a new consult" style="margin-left:auto;padding:2px 9px;font-size:12px">↺ Reset / New Consult</button><button type="button" id="cw-hah" title="Write the short Hospital at Home fit question" style="padding:2px 9px;font-size:12px">🏠 Consult HaH</button></h3>
      <div id="cw-sug" style="display:none;margin:4px 0 8px;padding:6px 8px;border:1px solid #f0c36d;background:#fff8e6;border-radius:8px;color:#3d2e00"></div>
      <div class="muted">~50 words. Pick a specialist, then 💬 Text opens Messages with their number and this message filled in – you tap Send.</div>
      <div class="row"><label>Find a specialist<input id="cw-q" type="search" placeholder="type a name or service…" autocomplete="off"></label></div>
      <div class="row"><label><span>Send to <span id="cw-whonote" class="muted"></span> <a href="#" id="cw-allsvc" style="color:#0b6bcb;font-size:11.5px"></a></span><select id="cw-who"></select></label><label style="max-width:125px;min-width:95px"><span>Cell <span id="cw-cell-ok" role="status" style="color:#067647;font-size:11px"></span></span><input id="cw-cell" inputmode="tel" placeholder="250-555-1234"></label><label style="max-width:125px;min-width:95px"><span>Pager <span id="cw-pager-ok" role="status" style="color:#067647;font-size:11px"></span></span><input id="cw-pager" inputmode="tel" placeholder="pager #"></label></div>
      <div id="cw-ed" style="display:none;margin:4px 0"><div class="muted">One per line: <b>Name | Service | cell | pager</b> (pager optional) – e.g. <code>Smith | Infectious diseases | 250-555-1234 | 250-555-9999</code>. Or copy rows straight from an Excel list (Name, Specialty, Cell, Pager) and paste them here, or use ⬇ Import list file to open the .xlsx. Saved in this browser/phone only.</div>
        <textarea id="cw-list" style="min-height:90px" placeholder="Smith | Infectious diseases | 250-555-1234"></textarea>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px"><span><button type="button" class="ghost" id="cw-imp">📇 From Contacts</button><input type="file" id="cw-vcf" accept=".vcf,text/vcard,text/x-vcard" multiple style="display:none"></span><span><button type="button" class="ghost" id="cw-clear" title="Erase the specialist list saved on this device (the Drive file is not touched)">🗑 Clear specialist list</button> <button type="button" id="cw-save">Save list</button></span></div>
        <div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap"><button type="button" class="ghost" id="cw-exp">⬆ Export list</button><button type="button" class="ghost" id="cw-impf">⬇ Import list file</button><input type="file" id="cw-lf" accept=".txt,text/plain,.vcf,text/vcard,.xlsx,.csv,.tsv" style="display:none">
          <span class="muted" style="flex:1;min-width:180px">Move the list between phone and desktop: Export on one (email / AirDrop / OneDrive it to yourself), Import on the other. Your sign-off line goes with it.</span></div>
        <div class="muted" id="cw-impnote" style="margin-top:3px">On iPhone: Contacts → open the specialist → Share Contact → Save to Files, then tap 📇 From Contacts and pick the file. Check the service after importing.</div></div>
      <div class="row"><label>Service<select id="cw-svc">${SERVICES.map((s) => `<option>${s}</option>`).join("")}</select></label><label>Dr.<input id="cw-dr" placeholder="name"></label></div>
      <div class="row"><label>Patient from my Excel list<select id="cw-xp"><option value="">– choose the list file first –</option></select></label><span style="align-self:flex-end"><button type="button" class="ghost" id="cw-xbtn">📋 Excel list…</button><input type="file" id="cw-xf" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" style="display:none"></span></div>
      <div class="row" style="justify-content:flex-end"><span id="cw-gnote" class="muted" role="status" style="flex:1;min-width:160px"></span><button type="button" class="ghost" id="cw-gsave" title="Save the specialist list (not patients) as specialists.xlsx in your Google Drive folder">☁ Save to Drive</button><button type="button" class="ghost" id="cw-gload" title="Replace this device's specialist list with specialists.xlsx from your Google Drive folder">☁ Load from Drive</button></div>
      <div class="row" id="cw-gcid" style="display:none"><label>Google OAuth Client ID (the same one the Rounding notebook uses)<input id="cw-gcidin" placeholder="123456-abc.apps.googleusercontent.com"></label><button type="button" id="cw-gcidsave" style="align-self:flex-end">Save ID</button></div>
      <div class="row"><label>Patient<input id="cw-name"></label><label style="max-width:70px;min-width:60px">Age<input id="cw-age"></label><label style="max-width:120px">MRN<input id="cw-mrn"></label>
        <label style="max-width:90px;min-width:80px">Sex<select id="cw-sex"><option value="">–</option><option value="female">F</option><option value="male">M</option></select></label></div>
      <div class="row"><label>Problem<input id="cw-prob" list="cw-probs" placeholder="e.g. ESBL pyelonephritis"><datalist id="cw-probs"></datalist></label></div>
      <div class="row"><label>Brief history (1–2 key facts)<input id="cw-hx" placeholder="e.g. Febrile on day 3 of ceftriaxone, creatinine rising."></label></div>
      <div class="row"><label>Why you need their help<input id="cw-why" placeholder="e.g. antibiotic choice and duration / drainage / dialysis"></label></div>
      <div class="row" style="flex-direction:column;align-items:stretch"><label style="flex:none">Labs to include <span id="cw-labnote"></span></label>
        <div style="display:flex;gap:8px;align-items:center"><input id="cw-labq" type="search" placeholder="search labs…" autocomplete="off" style="flex:1"><a href="#" id="cw-lball" style="font-size:12px;color:#0b6bcb;white-space:nowrap">Select all</a><a href="#" id="cw-lbnone" style="font-size:12px;color:#0b6bcb;white-space:nowrap">Clear all</a></div>
        <div id="cw-labs" style="display:flex;flex-wrap:wrap;gap:3px 10px;font-size:12.5px;max-height:160px;overflow:auto;margin:4px 0"></div>
        <input id="cw-labx" placeholder="other results to add, e.g. CT: 4 cm abscess"></div>
      <div class="row"><label>Sign-off line under "Thanks, Wayne" <span class="muted">(saved on this computer only – not in the app code)</span><input id="cw-sig" placeholder="e.g. Dr. Wayne Dong · MSP ##### · cell ###-###-####"></label></div>
      <textarea id="cw-msg"></textarea>
      <div style="text-align:right;font-size:12px"><a href="#" id="cw-tpl" style="color:#0b6bcb" title="Replace the text with the default message built from the fields above">Reset to template</a></div>
      <div id="cw-qr" style="display:none;text-align:center;margin:8px 0;padding:8px;border:1px solid #cfd6df;border-radius:8px">
        <div style="font-weight:600;margin-bottom:4px">Scan with your iPhone camera</div><div id="cw-qrimg" style="background:#fff;display:inline-block;padding:6px;border-radius:6px"></div>
        <div class="muted" style="margin-top:4px">Messages opens on your phone with the number and message filled in – tap Send.<br><a href="#" id="cw-sms-here" style="color:#0b6bcb">or open this computer's messaging app</a> · <a href="#" id="cw-qrx" style="color:#0b6bcb">hide</a></div></div>
      <div class="acts"><span id="cw-words" class="muted"></span><span><button class="ghost" id="cw-close" type="button">Close</button> <button class="ghost" id="cw-copy" type="button">Copy</button> <button class="ghost" id="cw-logc" type="button" style="display:none" title="Log this consult request under the patient's Consults tab">💾 Save to Patient Consults</button> <button id="cw-text" type="button">💬 Text</button></span></div>`);
    document.body.appendChild(btn); document.body.appendChild(pan);
    const $ = (id) => pan.querySelector("#" + id);
    let edited = false, picked = null; // picked: Set of lab keys the user ticked (null = use the service defaults)
    let draft = false, lastDr = "", lastSeg = "", draftLabx = ""; // draft: the text is a saved Stage 1 request, so fields never rebuild it
    let hah = false, hahRe = ""; // hah: the text is the Hospital at Home question; fields only change its pronoun and Regards line (hahRe)
    const recentLabs = () => { const since = Date.parse(new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10)); return labs.filter((l) => l.t >= since); };
    const usual = () => new Set(PERTINENT[$("cw-svc").value] || []);
    const pickedLabs = () => recentLabs().filter((l) => (picked || usual()).has(l.key));
    const labSeg = () => [labLine(pickedLabs()).replace(/\.$/, ""), $("cw-labx").value.trim()].filter(Boolean).join("; ").replace(/^(?!Labs:)(.)/, "Labs: $1").replace(/([^.])$/, "$1.");
    const labsChanged = () => {
      if (!draft && !edited) return refresh();
      const seg = labSeg(); $("cw-msg").value = setLabsLine($("cw-msg").value, seg, lastSeg); lastSeg = seg;
    };
    const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
    const shownLabs = () => { const q = $("cw-labq").value.trim().toLowerCase(), u = usual(); return recentLabs().filter((l) => l.key.toLowerCase().includes(q)).sort((x, y) => u.has(y.key) - u.has(x.key)); };
    const drawLabs = () => {
      const sel = picked || usual(), all = recentLabs(), list = shownLabs(), old = labs.length - all.length;
      $("cw-labnote").textContent = (all.length ? `(${all.length} from the last 7 days; ${all.filter((l) => sel.has(l.key)).length} ticked)` : "(no lab results in the last 7 days – type them below)") + (old ? ` – ${old} older not shown` : "");
      $("cw-labs").innerHTML = list.map((l) => `<label style="flex-direction:row;align-items:center;gap:3px;min-width:0;flex:none;color:inherit"><input type="checkbox" data-k="${esc(l.key)}" style="width:auto"${sel.has(l.key) ? " checked" : ""}>${esc(l.key)} <b${l.flag ? ' style="color:#b42318"' : ""}>${fmtV(l.v)}</b>${l.prev != null ? ` <span class="muted">(${fmtV(l.prev)})</span>` : ""}</label>`).join("") || (all.length ? '<span class="muted">no lab matches that search</span>' : "");
      $("cw-labs").querySelectorAll("input").forEach((x) => (x.onchange = () => { picked = picked || new Set(sel); x.checked ? picked.add(x.dataset.k) : picked.delete(x.dataset.k); drawLabs(); labsChanged(); }));
    };
    // Select all / Clear all act on what the search shows
    const tickShown = (on) => (e) => { e.preventDefault(); picked = new Set(picked || usual()); shownLabs().forEach((l) => (on ? picked.add(l.key) : picked.delete(l.key))); drawLabs(); labsChanged(); };
    // suggested consults from the chart: click one to fill in service, problem, why and the labs
    let sugs = [], curOv = null, lastLogged = "", curLink = null;   // curLink: the Consults-tab card this message was opened from { cid, svc, sync(fields) }
    const drawSug = () => {
      const box = $("cw-sug");
      if (!sugs.length) { box.style.display = "none"; return; }
      box.style.display = "block";
      if ($("cw-xp").value) { box.innerHTML = `<b>Suggested consults</b> are for the chart patient, not the patient picked from the Excel list.`; return; }
      box.innerHTML = `<div style="font-weight:600;margin-bottom:3px">Suggested consults – from the chart, your call</div>` + sugs.map((x, i) =>
        `<div style="margin:4px 0"><button type="button" data-sug="${i}" style="${x.urgent ? "background:#b42318;border-color:#b42318" : ""}">${x.urgent ? "⚠ " : ""}${x.service}</button> <b>${x.problem.replace(/</g, "&lt;")}</b><div style="font-size:11.5px;margin-top:2px">${x.reason.replace(/</g, "&lt;")}</div></div>`).join("") +
        `<div style="font-size:11px;margin-top:3px">Rules only – check the patient. Place the consult order in PowerChart too.</div>`;
      box.querySelectorAll("[data-sug]").forEach((b) => (b.onclick = () => {
        const x = sugs[+b.dataset.sug];
        $("cw-svc").value = x.service; $("cw-svc").dispatchEvent(new Event("change"));
        $("cw-prob").value = x.problem; $("cw-why").value = x.why;
        const have = new Set(labs.map((l) => l.key)); picked = new Set(x.labs.filter((k) => have.has(k))); drawLabs();
        const only = [...$("cw-who").options].filter((o) => /^\d+$/.test(o.value));
        if (only.length === 1 && !/showing all/.test($("cw-whonote").textContent)) { $("cw-who").value = only[0].value; $("cw-who").onchange(); }
        edited = false; refresh(); (only.length === 1 ? $("cw-text") : $("cw-q")).focus();
      }));
    };
    const refresh = () => {
      if (hah) { const r = hahRegards($("cw-name").value, $("cw-mrn").value); $("cw-msg").value = hahSetRegards(hahPronoun($("cw-msg").value, $("cw-sex").value), hahRe, r); hahRe = r; return; }
      if (draft) { const d = $("cw-dr").value.trim(); if (d !== lastDr) { lastDr = d; $("cw-msg").value = setGreeting($("cw-msg").value, d || "___"); } return; }
      if (edited) return;
      const m = build({ dr: $("cw-dr").value.trim(), service: $("cw-svc").value, name: $("cw-name").value.trim(), age: $("cw-age").value.trim(), sex: $("cw-sex").value, mrn: $("cw-mrn").value.trim(), problem: $("cw-prob").value, hx: $("cw-hx").value, why: $("cw-why").value,
        sig: $("cw-sig").value,
        labs: lastSeg = labSeg() });
      $("cw-msg").value = m.text; $("cw-words").textContent = `~${m.words} words` + (m.words > 60 ? " – a bit long, trim the history" : "");
    };
    $("cw-svc").addEventListener("change", () => { draft = false; hah = false; });   // another service = another consult (must run before the listeners below)
    ["cw-svc", "cw-dr", "cw-name", "cw-age", "cw-mrn", "cw-sex", "cw-prob", "cw-hx", "cw-why"].forEach((id) => { $(id).addEventListener("input", () => { edited = false; refresh(); }); $(id).addEventListener("change", () => { edited = false; refresh(); }); });
    $("cw-svc").addEventListener("change", () => { picked = null; drawLabs(); refresh(); });
    try { $("cw-sig").value = localStorage.getItem("consult-signoff") || ""; } catch (e) {}
    $("cw-sig").addEventListener("input", () => { try { localStorage.setItem("consult-signoff", $("cw-sig").value); } catch (e) {} edited = false; refresh(); });
    $("cw-labx").addEventListener("input", labsChanged);
    $("cw-labq").addEventListener("input", drawLabs);
    $("cw-lball").onclick = tickShown(true);
    $("cw-lbnone").onclick = tickShown(false);
    $("cw-tpl").onclick = (e) => {
      e.preventDefault(); if (draft && !$("cw-labx").value) $("cw-labx").value = draftLabx;
      draft = false; hah = false; edited = false; picked = null; drawLabs(); refresh();
    };
    $("cw-msg").addEventListener("input", () => { edited = true; $("cw-words").textContent = "edited by hand"; });
    const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const MAC = !IOS && /Macintosh|Mac OS X/.test(navigator.userAgent);   // Mac Messages (iMessage + iPhone text forwarding)
    const PHONE = IOS || /Android/i.test(navigator.userAgent);
    let qrLib = null;
    const loadQr = () => qrLib || (qrLib = new Promise((ok, no) => { if (window.qrcode) return ok(window.qrcode); const sc = document.createElement("script");
      sc.src = "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js"; sc.onload = () => (window.qrcode ? ok(window.qrcode) : no()); sc.onerror = () => { qrLib = null; no(); }; document.head.appendChild(sc); }));
    const showQr = async (link, hereLink) => {
      $("cw-qr").style.display = "block"; $("cw-qrimg").textContent = "Making QR code…";
      try { const qrcode = await loadQr(); const q = qrcode(0, "L"); q.addData(link); q.make();
        const cell = Math.max(2, Math.min(5, Math.floor(260 / q.getModuleCount()))); $("cw-qrimg").innerHTML = q.createSvgTag(cell, 8);
      } catch (e) { $("cw-qrimg").textContent = link.length > 2500 ? "Message is too long for a QR code. Use Copy instead." : "Couldn't load the QR maker (no internet?). Use Copy instead."; }
      $("cw-sms-here").onclick = (ev) => { ev.preventDefault(); window.location.href = hereLink || link; };
    };
    let xPts = [], zipLib = null;
    const loadZip = () => zipLib || (zipLib = new Promise((ok, no) => { if (window.JSZip) return ok(window.JSZip); const sc = document.createElement("script");
      sc.src = "https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js"; sc.onload = () => (window.JSZip ? ok(window.JSZip) : no()); sc.onerror = () => { zipLib = null; no(); }; document.head.appendChild(sc); }));
    $("cw-xbtn").onclick = () => $("cw-xf").click();
    const readWorkbook = async (f) => {
      const zip = await (await loadZip()).loadAsync(await f.arrayBuffer());
      const part = async (k) => (zip.file(k) ? zip.file(k).async("string") : "");
      const paths = Object.keys(zip.files).filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort((a, b) => parseInt(a.match(/\d+/)) - parseInt(b.match(/\d+/)));
      const sst = await part("xl/sharedStrings.xml"), names = sheetNames(await part("xl/workbook.xml"), await part("xl/_rels/workbook.xml.rels"));
      const sheets = []; for (const k of paths) sheets.push({ name: names[k] || "", rows: readSheet(await part(k), sst) });
      return sheets;
    };
    $("cw-xf").onchange = async () => {
      const f = $("cw-xf").files[0]; $("cw-xf").value = ""; if (!f) return;
      $("cw-words").textContent = "Reading " + f.name + "…";
      try {
        const sheets = await readWorkbook(f);
        const report = `${f.name} (widget ${VERSION})\n${describeSheets(sheets)}`;
        console.log("[Excel list]\n" + report); alert(report);
        const docs = workbookContacts(sheets);
        if (docs.length) { replaceList(docs, f.name); return; }
        if (sheets.some((x) => /specialist/i.test(x.name))) { $("cw-words").textContent = "That Specialists sheet has no Name column with Specialty / Phone / Email beside it, so your list is unchanged."; return; }
        xPts = listPatients(sheets[0].rows);
        $("cw-xp").innerHTML = `<option value="">– pick a patient (${xPts.length}) –</option>` + xPts.map((p, i) => `<option value="${i}">${[p.room, p.name, p.age].filter(Boolean).join(" · ").replace(/</g, "&lt;")}</option>`).join("");
        $("cw-words").textContent = xPts.length ? `${xPts.length} patients from ${f.name}` : "No patients found in that file (expects your VGH list format).";
      } catch (e) { $("cw-words").textContent = "Couldn't read that Excel file" + (window.JSZip ? "." : " (no internet to load the reader?)."); }
    };
    ["cw-name", "cw-mrn"].forEach((id) => $(id).addEventListener("input", () => { $("cw-xp").value = ""; }));
    $("cw-xp").addEventListener("change", () => drawSug());
    $("cw-xp").onchange = () => {
      const p = xPts[+$("cw-xp").value]; if (!p || $("cw-xp").value === "") return;
      $("cw-name").value = p.name; $("cw-age").value = p.age; $("cw-mrn").value = p.mrn; $("cw-sex").value = p.sex;
      $("cw-prob").value = p.reason;
      const hx = [p.issues.join("; "), p.pmhx.length ? "PMHx " + p.pmhx.join(", ") : ""].filter(Boolean).join(". ");
      draft = false;
      $("cw-hx").value = hx.length > 160 ? hx.slice(0, 157).replace(/[,;\s]+\S*$/, "") + "…" : hx;
      edited = false; refresh();
      if (!p.mrn) $("cw-words").textContent = "MRN and sex aren't in the list – type them in.";
    };
    $("cw-qrx").onclick = (ev) => { ev.preventDefault(); $("cw-qr").style.display = "none"; };
    let contacts = [], chosen = null; // chosen = the saved specialist now in Dr./Cell/Pager
    let allSvc = false;
    // the Send to list: only the chosen service's specialists, unless searching (search looks through everyone) or "all services" is on
    const drawWho = (autoPick) => {
      const q = $("cw-q").value.trim().toLowerCase(), svc = $("cw-svc").value, keep = $("cw-who").value;
      const all = contacts.map((c, i) => Object.assign({ i }, c));
      let list = q ? all.filter((c) => (c.name + " " + c.service + " " + c.cell + " " + c.pager).toLowerCase().includes(q)) : allSvc ? all : all.filter((c) => c.service === svc);
      let note = q ? `(${list.length} found)` : allSvc ? `(${list.length} found, all services)` : `(${svc})`;
      if (!q && !allSvc && !list.length && contacts.length) { list = all; note = `(no ${svc} specialist in your list – showing all ${all.length})`; }
      $("cw-whonote").textContent = contacts.length ? note : "";
      $("cw-allsvc").textContent = q || !contacts.length ? "" : allSvc ? "only this service" : "show all services";
      $("cw-who").innerHTML = `<option value="">${!contacts.length ? "– no list yet –" : list.length ? "– pick a specialist –" : "– no match –"}</option>` +
        list.sort((a, b) => a.name.localeCompare(b.name)).map((c) => `<option value="${c.i}">${c.name.replace(/</g, "&lt;")}${c.service ? " · " + c.service.replace(/</g, "&lt;") : ""}</option>`).join("") + `<option value="edit">✎ Add / edit list…</option>`;
      if (keep !== "" && keep !== "edit" && list.some((c) => String(c.i) === keep)) $("cw-who").value = keep;
      else if (autoPick && q && list.length === 1) { $("cw-who").value = String(list[0].i); $("cw-who").onchange(); }
    };
    const loadContacts = () => { let t = ""; try { t = localStorage.getItem("consult-contacts") || ""; } catch (e) {} $("cw-list").value = t;
      const was = chosen != null && contacts[chosen]; contacts = parseContacts(t);   // the list may have been reordered: find the selected specialist again
      const at = was ? contacts.findIndex((c) => c.name === was.name && c.service === was.service) : -1; chosen = at < 0 ? null : at; drawWho(); };
    $("cw-q").addEventListener("input", () => drawWho(true));
    $("cw-allsvc").onclick = (e) => { e.preventDefault(); allSvc = !allSvc; drawWho(); };
    const okTimers = {};
    const flag = (id, t) => { clearTimeout(okTimers[id]); $(id + "-ok").textContent = t; if (t) okTimers[id] = setTimeout(() => ($(id + "-ok").textContent = ""), 2500); };
    const setNums = (cell, pager) => { $("cw-cell").value = cell || ""; $("cw-pager").value = pager || ""; flag("cw-cell", ""); flag("cw-pager", ""); };
    // the number to use: Cell, or the Pager only when Cell is blank
    const number = () => $("cw-cell").value.trim() || $("cw-pager").value.trim();
    $("cw-svc").addEventListener("change", () => {
      const c = chosen != null && contacts[chosen];
      if (c && SERVICES.includes(c.service) && c.service !== $("cw-svc").value) { $("cw-dr").value = ""; setNums(); chosen = null; $("cw-who").value = ""; edited = false; refresh(); }
      drawWho();
    });
    $("cw-who").onchange = () => {
      const v = $("cw-who").value;
      if (v === "edit") { $("cw-ed").style.display = "block"; $("cw-who").value = ""; $("cw-list").focus(); return; }
      const c = contacts[+v]; if (!c || v === "") return;
      $("cw-dr").value = c.name; setNums(c.cell, c.pager); chosen = +v;
      if (SERVICES.includes(c.service) && c.service !== $("cw-svc").value) { $("cw-svc").value = c.service; picked = null; drawLabs(); }
      edited = false; refresh(); $("cw-q").value = ""; drawWho();
    };
    // typing in Cell / Pager updates the selected specialist straight away, so Save to Drive carries the new number
    const editNumber = (field) => {
      const id = "cw-" + field, c = chosen != null && contacts[chosen];
      if (!c || $("cw-dr").value.trim() !== c.name) return; // Dr. was changed by hand: the number is someone else's
      const shown = setNumber($("cw-list").value, c, field, $(id).value), stored = setNumber(ls("consult-contacts"), c, field, $(id).value);
      if (!shown && !stored) return;
      if (shown) $("cw-list").value = shown.text;   // the list box and the stored list are updated separately, so unsaved typing in the box stays unsaved
      contacts[chosen] = (stored || shown).contact;
      if (stored) ls("consult-contacts", stored.text);
      const kept = !!stored && ls("consult-contacts") === stored.text;
      flag(id, kept ? "✓ Saved" : "Not saved");
      if (kept) $("cw-gsave").classList.remove("ghost");   // Drive does not have it yet
    };
    ["cell", "pager"].forEach((f) => $("cw-" + f).addEventListener("input", () => editNumber(f)));
    // the Rounding notebook patient's own data for the chosen service: Problem, Brief history, Why, and the ticked labs
    const applyOv = () => {
      if (!curOv || !curOv.forService || $("cw-xp").value) return; let r = {}; try { r = curOv.forService($("cw-svc").value) || {}; } catch (e) {}
      if (r.problem) $("cw-prob").value = r.problem; $("cw-hx").value = r.hx || ""; $("cw-why").value = r.why || ""; $("cw-labx").value = "";
    };
    // nothing from the last consult stays behind: Find a specialist, Send to, Cell and Dr. are cleared
    const resetRecipient = () => { $("cw-q").value = ""; $("cw-who").value = ""; setNums(); $("cw-dr").value = ""; chosen = null; $("cw-qr").style.display = "none"; drawWho(); };
    $("cw-svc").addEventListener("change", () => { if (curLink && mapSvc(curLink.svc) !== $("cw-svc").value) curLink = null; resetRecipient(); picked = null; if (curOv) applyOv(); drawLabs(); edited = false; refresh(); });
    $("cw-reset").onclick = () => {
      draft = false; hah = false; curLink = null; resetRecipient(); ["cw-prob", "cw-hx", "cw-why", "cw-labx"].forEach((id) => ($(id).value = "")); $("cw-xp").value = ""; picked = null; lastLogged = "";
      if (curOv) applyOv(); drawLabs(); edited = false; refresh();
      $("cw-words").textContent = curOv ? `Reset – recipient cleared, text rebuilt from the chart for ${$("cw-svc").value}.` : "Reset – recipient and message text cleared."; $("cw-q").focus();
    };
    // log the request under the patient's Consults tab (automatically when you press Text; the Save button does it for Copy)
    const logConsult = (auto) => {
      if (curOv && $("cw-xp").value) { if (!auto) $("cw-words").textContent = "That patient is from the Excel list, not the notebook – not logged."; return; }
      if (!curOv || !curOv.save) { if (!auto) $("cw-words").textContent = "Open the drawer from a Rounding notebook patient to log it."; return; }
      const msg = $("cw-msg").value, key = msg + "|" + $("cw-svc").value; if (auto && lastLogged === key) return;
      if (curLink && curLink.sync) {   // opened from a consult card: keep that card in step (consultant, time sent, number) instead of adding a second one
        let r = null; try { r = curLink.sync({ service: $("cw-svc").value, dr: $("cw-dr").value.trim(), cell: number(), text: msg }); } catch (e) {}
        if (r && r.ok) { lastLogged = key; $("cw-words").textContent = "Consult card updated (consultant, time sent) in Patient Consults."; } else if (!auto) $("cw-words").textContent = "Could not update the consult card.";
        return;
      }
      let r = null; try { r = curOv.save({ service: hah ? "Hospital at Home" : $("cw-svc").value, dr: $("cw-dr").value.trim(), cell: number(), text: msg }); } catch (e) {}
      if (r && r.ok) { lastLogged = key; $("cw-words").textContent = `Saved to Patient Consults – ⏳ Awaiting ${r.service}${r.dup ? " (already saved)" : ""}.`; }
      else if (!auto) $("cw-words").textContent = "Could not save – is that patient still open in the Rounding notebook?";
    };
    $("cw-logc").onclick = () => logConsult(false);
    $("cw-hah").onclick = () => {
      hah = true; draft = false; edited = false; curLink = null; hahRe = hahRegards($("cw-name").value, $("cw-mrn").value); $("cw-msg").value = hahMessage($("cw-sex").value, $("cw-name").value, $("cw-mrn").value);
      $("cw-words").textContent = "HaH question ready – Copy, Save or Text. “Reset to template” brings back the usual message.";
    };
    const addImported = (list) => {
      const m = mergeContacts(parseContacts($("cw-list").value), list);
      if (m.added || m.filled) $("cw-list").value = m.list.map(contactLine).join("\n");
      $("cw-impnote").textContent = list.length ? `Added ${m.added} (${list.length - m.added} already in the list${m.filled ? `, ${m.filled} missing numbers filled in` : ""}). Fill in any missing service, then Save list.` : "No names found in that file (Excel needs a Name column; Specialty, Cell / Phone Number and Pager columns are used if present).";
    };
    // a new import starts with no recipient: Dr., Cell and Pager are cleared
    const newImport = (list) => { addImported(list); resetRecipient(); };
    // a specialist workbook picked with "Excel list…" or "Import list file" (or loaded from Drive) replaces the saved list; Drive is only written when Save to Drive is tapped
    const replaceList = (list, file, fromDrive) => {
      $("cw-list").value = list.map(contactLine).join("\n"); ls("consult-contacts", $("cw-list").value); contacts = parseContacts($("cw-list").value);
      allSvc = true; chosen = null; resetRecipient();   // Find a specialist, Send to, Cell, Pager and Dr. start empty
      const svc = defaultService(); if ($("cw-svc").value !== svc) { $("cw-svc").value = svc; $("cw-svc").dispatchEvent(new Event("change")); } else { edited = false; refresh(); }
      const msg = `Specialist list replaced with ${list.length} from ${file}.${fromDrive ? "" : " Tap ☁ Save to Drive to overwrite the old synced list."}`;
      $("cw-words").textContent = msg; gNote(msg); $("cw-gsave").classList.toggle("ghost", !!fromDrive);
    };
    // erase the list and the remembered Drive file on this device; the sign-off line, patient fields and the Drive file stay
    $("cw-clear").onclick = () => {
      if (!confirm("Erase the specialist list saved on this device?\n\nThe copy in Google Drive is not deleted: after importing your new file, tap Save to Drive to overwrite it.")) return;
      ["consult-contacts", SP_ID, SP_MT, SP_AT].forEach((k) => { try { localStorage.removeItem(k); } catch (e) {} });
      $("cw-list").value = ""; contacts = []; allSvc = false; chosen = null; resetRecipient(); synced(); $("cw-gsave").classList.add("ghost"); refresh();
      $("cw-impnote").textContent = $("cw-words").textContent = "Specialist list cleared on this device.";
    };
    $("cw-imp").onclick = async () => {
      if (navigator.contacts && navigator.contacts.select) {
        try { const r = await navigator.contacts.select(["name", "tel"], { multiple: true });
          newImport(r.filter((c) => (c.tel || [])[0]).map((c) => { const fn = ((c.name || [])[0] || "").trim(); return { name: fn.replace(/^dr\.?\s+/i, "").split(/\s+/).pop(), service: guessService(fn), cell: c.tel[0], pager: "" }; })); edited = false; refresh(); return;
        } catch (e) {}
      }
      $("cw-vcf").click();
    };
    // export / import the whole list (plus the sign-off line) as a small text file
    const exportText = () => ["# Hospitalist Toolkit – consult specialist list (Name | Service | cell | pager)", "# sign-off: " + $("cw-sig").value.trim(),
      ...parseContacts($("cw-list").value).map(contactLine)].join("\n") + "\n";
    $("cw-exp").onclick = async () => {
      const name = "specialists.txt", text = exportText();
      try { const f = new File([text], name, { type: "text/plain" });
        if (PHONE && navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: "Specialist list" }); $("cw-impnote").textContent = "List shared."; return; }
      } catch (e) { if (e && e.name === "AbortError") return; }
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" })); a.download = name;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      $("cw-impnote").textContent = "Saved specialists.txt (" + parseContacts($("cw-list").value).length + " specialists). Send it to your other device and use ⬇ Import list file there.";
    };
    $("cw-impf").onclick = () => $("cw-lf").click();
    $("cw-lf").onchange = async () => {
      const f = $("cw-lf").files[0]; $("cw-lf").value = ""; if (!f) return;
      if (/\.xlsx$/i.test(f.name)) { // Excel list, e.g. the ID contact sheet: Name | Specialty | Phone Number
        $("cw-impnote").textContent = "Reading " + f.name + "…";
        try { const sheets = await readWorkbook(f), list = workbookContacts(sheets);
          console.log("[Import list file]\n" + f.name + " (widget " + VERSION + ")\n" + describeSheets(sheets));
          if (list.length) { replaceList(list, f.name); $("cw-impnote").textContent = $("cw-words").textContent; }
          else $("cw-impnote").textContent = "No specialists found in that file (Excel needs a Name column with Specialty / Phone / Email beside it), so your list is unchanged.";
        } catch (e) { $("cw-impnote").textContent = "Couldn't read that Excel file" + (window.JSZip ? "." : " (no internet to load the reader?)."); }
        return;
      }
      let t = ""; try { t = await f.text(); } catch (e) {}
      if (/\.csv$/i.test(f.name)) t = t.split(/\r?\n/).map((l) => (l.match(/("([^"]|"")*"|[^,]*)(,|$)/g) || []).map((c) => c.replace(/,$/, "").replace(/^"|"$/g, "").replace(/""/g, '"')).join("\t")).join("\n");
      if (/BEGIN:VCARD/i.test(t)) { newImport(parseVcards(t)); edited = false; refresh(); return; }
      const sig = (t.match(/^#\s*sign-off:\s*(.+)$/im) || [])[1];
      if (sig && !$("cw-sig").value.trim()) { $("cw-sig").value = sig.trim(); try { localStorage.setItem("consult-signoff", sig.trim()); } catch (e) {} }
      addImported(parseContacts(t));
      try { localStorage.setItem("consult-contacts", $("cw-list").value); } catch (e) {} loadContacts(); resetRecipient(); edited = false; refresh();
      $("cw-impnote").textContent = $("cw-impnote").textContent.replace(/ Fill in any missing service, then Save list\./, "") + " Saved on this device.";
    };
    $("cw-vcf").onchange = async () => { let all = []; for (const f of $("cw-vcf").files) { try { all = all.concat(parseVcards(await f.text())); } catch (e) {} } $("cw-vcf").value = ""; newImport(all); edited = false; refresh(); };
    $("cw-list").addEventListener("paste", (e) => {
      const t = (e.clipboardData && e.clipboardData.getData("text/plain")) || ""; if (!t.includes("\t")) return; // copied from Excel
      e.preventDefault(); addImported(parseContacts(t));
    });
    /* ---- Specialist list <-> Google Drive: specialists.xlsx in the notebook's folder; sign-in, API helper and folder from js/gdrive-core.js ----
       Only the specialist list goes to Drive (never the patient list). Load replaces this device's list with the Drive one. */
    const SP_NAME = "specialists.xlsx", SP_ID = "tk_gdrive_spec_file_id", SP_AT = "tk_gdrive_spec_synced", SP_MT = "tk_gdrive_spec_mtime";
    const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", API = "https://www.googleapis.com/drive/v3/files", UP = "https://www.googleapis.com/upload/drive/v3/files";
    const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k) || ""; localStorage.setItem(k, v); } catch (e) {} return ""; };
    let coreP = null, gBusy = false;
    const loadCore = () => coreP || (coreP = new Promise((ok, no) => { if (typeof gdToken === "function") return ok(); const sc = document.createElement("script");
      sc.src = new URL("js/gdrive-core.js?v=20261229d", SRC || location.href).href; sc.onload = () => ok(); sc.onerror = () => { coreP = null; sc.remove(); no(new Error("Could not load the Drive code (offline?)")); }; document.head.appendChild(sc); }));
    const gNote = (t, bad) => { $("cw-gnote").textContent = t; $("cw-gnote").style.color = bad ? "#d92d20" : ""; };
    const synced = () => { const at = ls(SP_AT); gNote(at ? "Specialist list · Drive synced " + new Date(at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : ""); };
    const readyDrive = () => loadCore().then(() => gdLoad()).catch(() => {}); // loaded before the tap, so the sign-in popup is not blocked
    // already signed in on the Rounding notebook tab: reuse that token instead of asking again
    const adoptToken = () => { try { const w = document.querySelector('#frames iframe[data-k="round"]').contentWindow, t = w.eval("gdTok&&Date.now()<gdExp-60000?[gdTok,gdExp]:null"); if (t) { gdTok = t[0]; gdExp = t[1]; } } catch (e) {} };
    // newest specialists.xlsx in the folder first, so a re-uploaded file is not hidden by the remembered one
    const findFile = async () => {
      const q = `name='${SP_NAME}' and '${GD_FOLDER}' in parents and trashed=false`;
      const j = await gdApi(`${API}?spaces=drive&supportsAllDrives=true&includeItemsFromAllDrives=true&orderBy=modifiedTime%20desc&fields=files(id,name,modifiedTime)&pageSize=1&q=${encodeURIComponent(q)}`);
      if ((j.files || [])[0]) return j.files[0];
      const id = ls(SP_ID);
      if (id) { try { const f = await gdApi(`${API}/${encodeURIComponent(id)}?supportsAllDrives=true&fields=id,name,modifiedTime,trashed`); if (!f.trashed) return f; } catch (e) { if (e.status !== 404) throw e; } }
      return null;
    };
    const remember = (f) => { ls(SP_ID, f.id); ls(SP_MT, f.modifiedTime || ""); ls(SP_AT, new Date().toISOString()); };
    const saveDrive = async () => {
      const list = parseContacts($("cw-list").value);
      if (!list.length) throw new Error("the specialist list is empty, so nothing was saved");
      const zip = new (await loadZip())(), parts = xlsxParts(list); Object.keys(parts).forEach((k) => zip.file(k, parts[k]));
      const data = await zip.generateAsync({ type: "arraybuffer" }), old = await findFile();
      if (old && old.modifiedTime !== ls(SP_MT) && !confirm(`${SP_NAME} in Drive was changed somewhere else since this device last synced.\n\nOK = overwrite it with this device's ${list.length} specialists.\nCancel = keep it (then use Load from Drive first).`)) return null;
      const q = "&supportsAllDrives=true&fields=id,name,modifiedTime";
      if (old) return { f: await gdApi(`${UP}/${old.id}?uploadType=media${q}`, { method: "PATCH", headers: { "Content-Type": XLSX_TYPE }, body: new Blob([data], { type: XLSX_TYPE }) }), n: list.length };
      const bd = "tkgd" + Date.now(), body = new Blob([`--${bd}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: SP_NAME, parents: [GD_FOLDER], mimeType: XLSX_TYPE })}\r\n--${bd}\r\nContent-Type: ${XLSX_TYPE}\r\n\r\n`, data, `\r\n--${bd}--`]);
      return { f: await gdApi(`${UP}?uploadType=multipart${q}`, { method: "POST", headers: { "Content-Type": "multipart/related; boundary=" + bd }, body }), n: list.length };
    };
    const loadDrive = async () => {
      const f = await findFile(); if (!f) throw new Error(`no ${SP_NAME} in the Drive folder yet – use Save to Drive first`);
      const r = await fetch(`${API}/${encodeURIComponent(f.id)}?alt=media&supportsAllDrives=true`, { headers: { Authorization: "Bearer " + gdTok } });
      if (!r.ok) { if (r.status === 401) { gdTok = null; gdExp = 0; } const e = new Error("Drive " + r.status); e.status = r.status; throw e; }
      const list = workbookContacts(await readWorkbook(r));
      if (!list.length) throw new Error(`no specialists found in ${f.name}`);
      replaceList(list, f.name, true);
      return { f, n: list.length };
    };
    const driveClick = async (btn, run, busy, done, msg) => {
      if (gBusy) return;
      if (typeof gdToken !== "function") { readyDrive(); gNote("Google sign-in is still loading – tap again in a moment.", true); return; }
      const label = btn.textContent; gBusy = true; btn.textContent = busy; gNote("");
      try {
        adoptToken(); await gdToken(true); // first thing after the tap: opens the Google sign-in window if needed
        const res = await run(); if (!res) { btn.textContent = label; synced(); return; }
        remember(res.f); if (btn.id === "cw-gsave") btn.classList.add("ghost"); btn.textContent = done; gNote(msg(res)); setTimeout(() => { btn.textContent = label; }, 2500);
      } catch (e) {
        btn.textContent = label;
        if (e && e.needCid) { $("cw-gcid").style.display = ""; gNote("Paste your Google Client ID below, then tap again.", true); $("cw-gcidin").focus(); }
        else gNote("Drive failed: " + gdExplain(e).replace(/the cloud button/g, "the Drive button") + " (your list on this device is unchanged)", true);
      } finally { gBusy = false; }
    };
    $("cw-gsave").onclick = () => driveClick($("cw-gsave"), saveDrive, "Saving…", "Saved to Drive ✓", (r) => `Saved ${r.n} specialists to ${r.f.name}.`);
    $("cw-gload").onclick = () => driveClick($("cw-gload"), loadDrive, "Loading…", "Loaded ✓", (r) => `Specialist list replaced with ${r.n} from Drive.`);
    $("cw-gcidsave").onclick = () => { const v = $("cw-gcidin").value.trim(); if (!v) return; ls("tk_gdrive_client_id", v); $("cw-gcid").style.display = "none"; gNote("Client ID saved – tap Save or Load again."); };
    btn.addEventListener("click", () => { readyDrive(); synced(); });

    loadContacts();
    window.addEventListener("storage", (e) => { if (e.key === "consult-contacts") loadContacts(); });   // Load Bundle in the notebook frame
    $("cw-save").onclick = () => { try { localStorage.setItem("consult-contacts", $("cw-list").value); } catch (e) {} loadContacts(); $("cw-ed").style.display = "none"; };
    $("cw-text").onclick = () => {
      const cell = number();
      if (!/\d{3}/.test(cell)) { $("cw-cell").focus(); $("cw-words").textContent = "Pick a specialist or type a cell or pager number first."; return; }
      const msg = $("cw-msg").value; logConsult(true);
      if (PHONE || MAC) window.location.href = smsLink(cell, msg, IOS || MAC);
      else showQr(smsLink(cell, msg, true), smsLink(cell, msg, false));   // QR is scanned by the iPhone; the "this computer" link is for Windows Phone Link
    };
    $("cw-close").onclick = () => { pan.style.display = "none"; curLink = null; };
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") pan.style.display = "none"; });
    $("cw-copy").onclick = () => { if (curLink) logConsult(true); $("cw-msg").select(); try { navigator.clipboard.writeText($("cw-msg").value); } catch (e) { document.execCommand("copy"); } $("cw-copy").textContent = "Copied"; setTimeout(() => ($("cw-copy").textContent = "Copy"), 1200); };
    // count of suggested consults on the button, worked out in the background once the chart is reachable
    const badge = () => { const n = pt ? sugs.length : 0, u = sugs.some((x) => x.urgent);
      btn.textContent = n ? `✉ Consult · ${n} suggested` : "✉ Consult"; btn.style.background = n ? (u ? "#b42318" : "#b7791f") : "";
      btn.title = n ? "Suggested: " + sugs.map((x) => x.service + " – " + x.problem).join("; ") : "Draft a consult message (ID, surgery, any service)"; };
    let tries = 0;
    const pre = async () => {
      const ctx = window.CONSULT_CTX || {};
      if (!(ctx.client || ctx.patient || ctx.labs) && !(window.FHIR && (location.search.includes("code=") || sessionStorage.getItem("SMART_KEY")))) { if (++tries < 10) setTimeout(pre, 3000); return; }
      try { await loadPatient(); if (pt) { sugs = suggest({ labs, probs, micro }); badge(); } } catch (e) {}
    };
    setTimeout(pre, 2000);
    btn.onclick = async () => {
      if (pan.style.display === "block") { pan.style.display = "none"; return; }
      pan.style.display = "block"; $("cw-words").textContent = "Reading the patient…";
      await loadPatient();
      // A tab with its own patient (Rounding notebook) can hand over that patient instead of the Cerner/test one
      let ov = null; try { ov = window.CONSULT_CTX && window.CONSULT_CTX.override && window.CONSULT_CTX.override(); } catch (e) {}
      curOv = ov || null; if (ov) { if (!chartSaved) chartSaved = { labs, micro, probs }; labs = summarizeLabs(ov.labs || [], true); micro = []; probs = ov.problems || []; }
      else if (chartSaved) { ({ labs, micro, probs } = chartSaved); chartSaved = null; }
      const newPt = !!(ov && ov.key !== lastOv);
      if (newPt) { draft = false; hah = false; lastOv = ov.key; ["cw-prob", "cw-hx", "cw-why"].forEach((id) => ($(id).value = "")); $("cw-xp").value = ""; picked = null; }
      if (!ov && lastOv) { draft = false; hah = false; lastOv = null; ["cw-prob", "cw-hx", "cw-why"].forEach((id) => ($(id).value = "")); }
      const f = ov ? { name: ov.name, age: ov.age, sex: ov.sex, mrn: ov.mrn } : patientFields();
      if (ov) { $("cw-name").value = f.name || ""; $("cw-age").value = f.age || ""; $("cw-mrn").value = f.mrn || ""; $("cw-sex").value = f.sex || "";
        if (!$("cw-prob").value && ov.problem) $("cw-prob").value = ov.problem; if (!$("cw-hx").value && ov.hx) $("cw-hx").value = ov.hx; }
      // a patient picked from the Excel list stays picked; otherwise the chart patient fills in
      if (!$("cw-xp").value) { if (f.name) $("cw-name").value = f.name; if (f.age != null && f.age !== "") $("cw-age").value = f.age; if (f.mrn) $("cw-mrn").value = f.mrn; if (f.sex) $("cw-sex").value = f.sex; }
      $("cw-probs").innerHTML = probs.map((p) => `<option value="${p.replace(/"/g, "&quot;")}">`).join("");
      const t = topic().replace(/\s*\b(check|tab|review|by site|follow-?up|toolkit|calculator|summary|chooser|flowsheet|screen|monitor|app|pathway|matrix|tracker)\b.*$/i, "").trim();
      if (!$("cw-prob").value && t && !/^(rounding|patient list|today|notes|labs|forms|meds|physical exam|infections|antibiotic|what changed|ai|diagnosis|choosing wisely|consult|mobility|watch)/i.test(t)) $("cw-prob").value = t;
      $("cw-prob").placeholder = probs.length ? "pick from the problem list or type" : "e.g. ESBL pyelonephritis";
      if (!draft && !$("cw-dr").value) { $("cw-svc").value = defaultService(); picked = null; if (ov && newPt) applyOv(); drawLabs(); } drawWho(); edited = false; refresh();
      $("cw-logc").style.display = ov && ov.save ? "" : "none";
      if (ov) $("cw-words").textContent = "Patient from the Rounding notebook" + (ov.mrn ? "" : " – no MRN saved there, type it in") + ".";
      else if (!pt) $("cw-words").textContent = "No chart patient (demo or not launched) – type name, age and MRN.";
      sugs = ov ? suggest({ labs: [], probs, micro: [] }) : pt ? suggest({ labs, probs, micro }) : []; drawSug(); badge();
    };
    // Open the panel from a tool (e.g. Rounding notebook: "complex infection" typed in a note) with a service and reason filled in
    const mapSvc = (x) => { x = String(x || "").toLowerCase().trim(); if (!x) return "";
      const alias = { "infectious diseases": "Infectious diseases", "oncology": "Medical oncology", "hepatology": "Gastroenterology", "icu / critical care": "ICU", "critical care": "ICU", "palliative care": "Palliative care", "general surgery": "General surgery", "vascular surgery": "Vascular surgery", "thoracic surgery": "Thoracic surgery", "stroke": "Neurology", "thrombosis": "Hematology", "icu / outreach": "ICU", "ccu": "Cardiology", "cardiac surgery": "Cardiac surgery" };
      return alias[x] || SERVICES.find((s) => s.toLowerCase() === x) || SERVICES.find((s) => s.toLowerCase().startsWith(x.split(/\s+/)[0])) || "Other"; };
    window.ConsultWidget.open = async (o) => { o = o || {};
      draft = false; hah = false; $("cw-labq").value = "";
      if (pan.style.display !== "block") await btn.onclick();
      const sv = mapSvc(o.service); curLink = o.link || null;
      if (sv) { $("cw-svc").value = sv; resetRecipient(); picked = null; if (curOv && !$("cw-xp").value) applyOv(); }   // clears the last specialist's name / cell; the notebook patient's own data for this service
      if (o.patient) { const q = o.patient; if (q.name) $("cw-name").value = q.name; if (q.age != null && q.age !== "") $("cw-age").value = q.age; if (q.mrn) $("cw-mrn").value = q.mrn; if (q.sex) $("cw-sex").value = q.sex; $("cw-xp").value = ""; }
      if (o.dr != null) $("cw-dr").value = o.dr;
      if (o.cell != null || o.pager != null) {   // a consult card stores one number: if it is a listed pager, show it under Pager
        const n = digits(o.cell), isPager = n && !o.pager && !contacts.some((c) => digits(c.cell) === n) && contacts.some((c) => digits(c.pager) === n);
        setNums(isPager ? "" : o.cell, isPager ? o.cell : o.pager);
      }
      if (o.problem != null && String(o.problem).trim()) $("cw-prob").value = o.problem;
      if (o.hx != null && String(o.hx).trim()) $("cw-hx").value = o.hx;
      if (o.why != null) $("cw-why").value = sv === "Other" && o.service && !o.full ? o.service + ": " + o.why : o.why;
      if (o.labx != null) $("cw-labx").value = o.labx;
      if (Array.isArray(o.labs)) { const have = new Set(labs.map((l) => l.key)); picked = new Set(o.labs.filter((k) => have.has(k))); }
      drawLabs(); drawWho(); edited = false; refresh();
      const saved = String(o.draft || "").trim();
      if (saved) {   // show the Stage 1 draft as written; only a Labs line it already has starts out ticked
        const [had, ...extra] = ((saved.match(/Labs:[ \t]*([^\n]*)/) || [])[1] || "").replace(/\.$/, "").split("; ");
        draft = true; draftLabx = $("cw-labx").value; $("cw-labx").value = extra.join("; ");
        picked = new Set(recentLabs().filter((l) => (", " + had).includes(`, ${l.key} `)).map((l) => l.key));
        lastDr = $("cw-dr").value.trim(); lastSeg = ""; $("cw-msg").value = setGreeting(saved, lastDr); drawLabs();
        $("cw-words").textContent = "Your Stage 1 draft – ticking labs only changes its Labs line.";
        return;
      }
      if (o.note) $("cw-words").textContent = o.note; };
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
