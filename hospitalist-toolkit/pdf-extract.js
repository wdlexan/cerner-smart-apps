/* PDF text -> candidate FHIR items for the Hospitalist Toolkit. Pure functions (browser or node). UNVERIFIED draft written by Claude.
   Nothing here is sent anywhere. Every item is shown to the physician to tick, correct or reject before it is used.
   Lab names are matched from a built-in list; LOINC codes in it are unverified (tools also match by display name). */
(function (root) {
  const L = (key, re, loinc, display, unit, o) => Object.assign({ key, re: new RegExp(re, "ig"), loinc, display, unit }, o || {});
  const TXT = { text: true };
  /* order matters only for display; overlaps are resolved by position and length */
  const LABS = [
    L("hba1c", "hemoglobin\\s*a1c|haemoglobin\\s*a1c|hba1c|glycated hemoglobin", "4548-4", "Hemoglobin A1c", "%"),
    L("hgb", "hemoglobin|haemoglobin|\\bhgb\\b|\\bhb\\b", "718-7", "Hemoglobin", "g/L"),
    L("hct", "hematocrit|haematocrit|\\bhct\\b", "4544-3", "Hematocrit", "L/L"),
    L("wbc", "white blood cells?(?: count)?|white cell count|leukocytes?|\\bwbc\\b", "6690-2", "White blood cell count", "x10^9/L"),
    L("anc", "absolute neutrophils?|neutrophils?\\s*(?:abs|#)|\\banc\\b|neutrophils?", "751-8", "Neutrophils", "x10^9/L"),
    L("lymph", "lymphocytes?\\s*(?:abs|#)?", "731-0", "Lymphocytes", "x10^9/L"),
    L("eos", "eosinophils?", "711-2", "Eosinophils", "x10^9/L"),
    L("plt", "platelets?(?: count)?|\\bplt\\b", "777-3", "Platelet count", "x10^9/L"),
    L("rbc", "red blood cells?(?: count)?|red cell count|\\brbc\\b", "789-8", "Red blood cell count", "x10^12/L"),
    L("mcv", "\\bmcv\\b|mean corpuscular volume", "787-2", "MCV", "fL"),
    L("na", "sodium|\\bna\\b", "2951-2", "Sodium", "mmol/L"),
    L("k", "potassium|\\bk\\b", "2823-3", "Potassium", "mmol/L"),
    L("cl", "chloride", "2075-0", "Chloride", "mmol/L"),
    L("hco3", "bicarbonate|total co2|carbon dioxide|\\bhco3\\b", "1963-8", "Bicarbonate", "mmol/L"),
    L("bun", "\\bbun\\b|blood urea nitrogen|\\burea\\b", "3094-0", "Urea / BUN", "mmol/L"),
    L("creat", "creatinine|\\bcr\\b|\\bcreat\\b", "2160-0", "Creatinine", "umol/L"),
    L("egfr", "\\begfr\\b|estimated gfr|glomerular filtration", "62238-1", "eGFR", "mL/min/1.73m2"),
    L("glucose", "glucose", "2345-7", "Glucose", "mmol/L"),
    L("ca", "calcium", "17861-6", "Calcium", "mmol/L"),
    L("mg", "magnesium", "19123-9", "Magnesium", "mmol/L"),
    L("phos", "phosphate|phosphorus", "2777-1", "Phosphate", "mmol/L"),
    L("alb", "albumin", "1751-7", "Albumin", "g/L"),
    L("tp", "total protein", "2885-2", "Total protein", "g/L"),
    L("alt", "alanine aminotransferase|\\balt\\b|\\bsgpt\\b", "1742-6", "ALT", "U/L"),
    L("ast", "aspartate aminotransferase|\\bast\\b|\\bsgot\\b", "1920-8", "AST", "U/L"),
    L("alp", "alkaline phosphatase|\\balp\\b", "6768-6", "Alkaline phosphatase", "U/L"),
    L("ggt", "gamma.?glutamyl|\\bggt\\b", "2324-2", "GGT", "U/L"),
    L("bili", "total bilirubin|bilirubin,? total|bilirubin", "1975-2", "Total bilirubin", "umol/L"),
    L("ldh", "lactate dehydrogenase|\\bldh\\b", "2532-0", "LDH", "U/L"),
    L("rdw", "\\brdw\\b|red cell distribution width", "788-0", "RDW", "%"),
    L("hapto", "haptoglobin", "4542-7", "Haptoglobin", "g/L"),
    L("retic", "reticulocytes?(?: count)?|\\bretic\\b", "17849-1", "Reticulocytes", "%"),
    L("lipase", "lipase", "3040-3", "Lipase", "U/L"),
    L("ck", "creatine kinase|\\bck\\b|\\bcpk\\b", "2157-6", "Creatine kinase", "U/L"),
    L("urate", "uric acid|urate", "3084-1", "Uric acid", "umol/L"),
    L("crp", "c.?reactive protein|\\bcrp\\b", "1988-5", "C reactive protein", "mg/L"),
    L("esr", "sed(?:imentation)? rate|\\besr\\b", "4537-7", "Erythrocyte sedimentation rate", "mm/h"),
    L("calpro", "fecal calprotectin|faecal calprotectin|calprotectin", null, "Fecal calprotectin", "ug/g"),
    L("pct", "procalcitonin", "33959-8", "Procalcitonin", "ug/L"),
    L("lactate", "lactate|lactic acid", "2524-7", "Lactate", "mmol/L"),
    // blood gas and ketones (VBG/ABG lines such as "VBG: pH 7.19 | pCO2 24 mmHg | HCO3 10 mmol/L"); min/max reject numbers that cannot be this test (e.g. "Ph: 250-…" phone)
    L("ph", "\\bph\\b", "11558-4", "pH (blood gas)", "", { min: 6.5, max: 8 }),
    L("pco2", "\\bp[av]?\\s?co2\\b|partial pressure of (?:carbon dioxide|co2)", "2019-8", "pCO2", "mm[Hg]", { min: 5, max: 200 }),
    L("po2", "\\bp[av]?\\s?o2\\b(?!\\s*sat)|partial pressure of oxygen", "2703-7", "pO2", "mm[Hg]", { min: 10, max: 700 }),
    L("bhb", "beta.?hydroxybutyrate|β.?hydroxybutyrate|\\bb.?ohb\\b|\\bbhb\\b|serum ketones|blood ketones", "53060-9", "Beta-hydroxybutyrate", "mmol/L", { min: 0, max: 30 }),
    L("ag", "anion gap", "33037-3", "Anion gap", "mmol/L", { min: -10, max: 80 }),
    L("prolactin", "prolactin", "2842-3", "Prolactin", "ug/L"),
    L("ethanol", "ethanol|blood alcohol|serum alcohol", "5643-2", "Ethanol", "mmol/L"),
    L("ammonia", "ammonia", "16362-6", "Ammonia", "umol/L"),
    L("osm", "serum osmolality|osmolality", "2692-2", "Serum osmolality", "mmol/kg"),
    L("ica", "ionized calcium|ionised calcium|calcium,? ionized", "1994-3", "Ionized calcium", "mmol/L"),
    L("cea", "\\bcea\\b|carcinoembryonic antigen", "2039-6", "CEA", "ug/L"),
    L("ca125", "\\bca[ -]?125\\b|cancer antigen 125", "10334-1", "CA-125", "kU/L"),
    L("ca199", "\\bca[ -]?19[ -]9\\b|cancer antigen 19-9", "24108-3", "CA 19-9", "kU/L"),
    L("ca724", "\\bca[ -]?72[ -]4\\b", "17842-6", "CA 72-4", "kU/L"),
    L("ca153", "\\bca[ -]?15[ -]3\\b|cancer antigen 15-3", "6875-9", "CA 15-3", "kU/L"),
    L("he4", "\\bhe4\\b|human epididymis protein 4", "55180-3", "HE4", "pmol/L"),
    L("afp", "\\bafp\\b|alpha.?fetoprotein", "1834-1", "AFP", "ug/L"),
    L("hcg", "beta.?hcg|\\bhcg\\b|chorionic gonadotropin", "21198-7", "beta-hCG", "IU/L"),
    L("phtfree", "phenytoin,?\\s*free(?: level)?|free phenytoin(?: level)?", "3969-3", "Phenytoin level, free", "umol/L"),
    L("pht", "phenytoin (?:level|concentration)", "3968-5", "Phenytoin level", "umol/L"),
    L("vpa", "valpro\\w*(?: acid)? (?:level|concentration)", "4086-5", "Valproate level", "umol/L"),
    L("cbz", "carbamazepine (?:level|concentration)", "3432-2", "Carbamazepine level", "umol/L"),
    L("pbarb", "phenobarbital (?:level|concentration)", "3948-7", "Phenobarbital level", "umol/L"),
    L("lev", "levetiracetam (?:level|concentration)", "30533-4", "Levetiracetam level", "umol/L"),
    L("ltg", "lamotrigine (?:level|concentration)", "6948-4", "Lamotrigine level", "umol/L"),
    L("ferritin", "ferritin", "2276-4", "Ferritin", "ug/L"),
    L("tsat", "transferrin sat(?:uration)?|iron sat(?:uration)?|\\btsat\\b", "2502-3", "Transferrin saturation", "%"),
    L("tibc", "total iron.binding capacity|\\btibc\\b", "2500-7", "TIBC", "umol/L"),
    L("iron", "serum iron|\\biron\\b", "2498-4", "Iron", "umol/L"),
    L("b12", "vitamin b12|cobalamin|\\bb12\\b", "2132-9", "Vitamin B12", "pmol/L"),
    L("folate", "folate|folic acid", "2284-8", "Folate", "nmol/L"),
    L("vitd", "25.?hydroxy.?vitamin d|25.?oh.?vitamin d|vitamin d", "1989-3", "25-hydroxy vitamin D", "nmol/L"),
    L("inr", "\\binr\\b|international normalized ratio", "6301-6", "INR", ""),
    L("ptt", "partial thromboplastin|\\bptt\\b|\\baptt\\b", "3173-2", "PTT", "s"),
    L("fib", "fibrinogen", "3255-7", "Fibrinogen", "g/L"),
    L("ddimer", "d.?dimer", null, "D-dimer", "ug/L"),
    L("trop", "troponin\\s*[it]?|hs.?tn[it]?", "10839-9", "Troponin", "ng/L"),
    L("bnp", "nt.?pro.?bnp|\\bbnp\\b", "33762-6", "NT-proBNP / BNP", "ng/L"),
    L("tsh", "\\btsh\\b|thyroid stimulating", "3016-3", "TSH", "mIU/L"),
    L("ft4", "free t4|\\bft4\\b", "3024-7", "Free T4", "pmol/L"),
    L("chol", "total cholesterol|cholesterol", "2093-3", "Cholesterol", "mmol/L"),
    L("ldl", "\\bldl(?:[- ]?c\\b|[- ]cholesterol\\b)?|low[- ]density lipoprotein(?:[- ]cholesterol)?", "2089-1", "LDL", "mmol/L"),
    L("hdl", "\\bhdl(?:[- ]?c\\b|[- ]cholesterol\\b)?|high[- ]density lipoprotein(?:[- ]cholesterol)?", "2085-9", "HDL", "mmol/L"),
    L("tg", "triglycerides?", "2571-8", "Triglycerides", "mmol/L"),
    L("b2m", "beta.?2.?microglobulin|\\bb2m\\b", null, "Beta-2 microglobulin", "mg/L"),
    L("igg", "\\bigg\\b", null, "IgG", "g/L"),
    L("mprot", "m.?protein|paraprotein", null, "M-protein", "g/L"),
    // autoimmune serology (Autoimmune serology tab). Text results use "vals" when the answer is a titre or pattern, not positive/negative.
    L("anapat", "\\bana pattern|antinuclear antibod(?:y|ies) pattern", null, "ANA pattern", "", { text: true, vals: /^[^\n\d]{0,40}?\b(dense fine speckled|homogeneous|speckled|nucleolar|cytoplasmic|rim|peripheral|centromere|mixed|negative)\b/i }),
    L("ana", "\\bana(?: titre| titer)?\\b|antinuclear antibod(?:y|ies)(?: titre| titer)?", null, "ANA titre", "", { text: true, vals: /^[^\n]{0,40}?(1\s*:\s*\d+|negative|positive)/i }),
    L("dsdna", "anti.?ds.?dna|double.?stranded dna", null, "Anti-dsDNA", "IU/mL"),
    L("rnp", "anti.?(?:u1.?)?rnp", null, "Anti-U1 RNP", "", TXT),
    L("sm", "anti.?sm\\b|anti.?smith", null, "Anti-Sm", "", TXT),
    L("ro", "anti.?ro(?:\\/ss-?a)?\\b|\\bss-?a\\b", null, "Anti-Ro/SSA", "", TXT),
    L("la", "anti.?la(?:\\/ss-?b)?\\b|\\bss-?b\\b", null, "Anti-La/SSB", "", TXT),
    L("scl70", "anti.?scl.?70|topoisomerase i\\b", null, "Anti-Scl-70", "", TXT),
    L("cenp", "anti.?centromere|centromere b|\\bcenp", null, "Anti-centromere", "", TXT),
    L("rnapol", "anti.?rna polymerase iii|rna pol(?:ymerase)? iii", null, "Anti-RNA polymerase III", "", TXT),
    L("jo1", "anti.?jo.?1\\b|\\bjo.?1\\b", null, "Anti-Jo-1", "", TXT),
    L("histone", "anti.?histone", null, "Anti-histone", "", TXT),
    L("pr3", "anti.?pr3\\b|\\bpr3\\b|proteinase.?3", null, "Anti-PR3", "U/mL"),
    L("mpo", "anti.?mpo\\b|\\bmpo\\b|myeloperoxidase", null, "Anti-MPO", "U/mL"),
    L("anca", "\\banca\\b(?: \\(?iif\\)?)?", null, "ANCA (IIF)", "", { text: true, vals: /^[^\n\d]{0,40}?\b(perinuclear|cytoplasmic|atypical|negative|positive)\b/i }),
    L("gbm", "anti.?gbm|glomerular basement membrane", null, "Anti-GBM", "U/mL"),
    L("acl", "anti.?cardiolipin(?: ig[gm])?", null, "Anticardiolipin IgG", "GPL"),
    L("b2gpi", "anti.?beta.?2.?glycoprotein(?: i)?(?: ig[gm])?", null, "Anti-beta2 glycoprotein I IgG", "U/mL"),
    L("lac", "lupus anticoagulant|\\bdrvvt\\b", null, "Lupus anticoagulant", "", TXT),
    L("ccp", "anti.?ccp|cyclic citrullinated peptide", null, "Anti-CCP", "U/mL"),
    L("rf", "rheumatoid factor|\\brf\\b", null, "Rheumatoid factor", "IU/mL"),
    L("c3", "\\bc3\\b(?: complement)?|complement c3", null, "C3 complement", "g/L"),
    L("c4", "\\bc4\\b(?: complement)?|complement c4", null, "C4 complement", "g/L"),
    L("cryo", "cryoglobulins?", null, "Cryoglobulins", "", TXT),
    L("ama", "anti.?mitochondrial(?: antibod(?:y|ies))?", null, "Anti-mitochondrial antibody", "", TXT),
    L("asma", "anti.?smooth muscle(?: antibod(?:y|ies))?", null, "Anti-smooth muscle antibody", "", TXT),
    L("b27", "hla.?b27", null, "HLA-B27", "", TXT),
    L("dat", "direct antiglobulin(?: test)?|direct coombs|\\bdat\\b", null, "Direct antiglobulin test", "", TXT),
    L("cdiff", "c\\.? ?difficile(?: toxin)?|clostridi\\w+ difficile|clostridioides difficile|toxin [ab]", null, "C. difficile", "", TXT),
    L("tb", "quantiferon|\\bigra\\b|t-?spot|mantoux|tuberculin", null, "TB test (IGRA / skin)", "", TXT),
    L("hbsag", "hepatitis b surface antigen|\\bhbsag\\b", "5196-1", "Hepatitis B surface antigen", "", TXT),
    L("hbcab", "hepatitis b core (?:total )?antibody|anti.?hbc|\\bhbcab\\b", null, "Hepatitis B core antibody", "", TXT),
    L("hbsab", "hepatitis b surface antibody|anti.?hbs|\\bhbsab\\b", null, "Hepatitis B surface antibody", "", TXT),
    L("hcv", "hepatitis c(?: antibody)?|\\bhcv\\b", null, "Hepatitis C antibody", "", TXT),
    L("hiv", "\\bhiv\\b(?: 1\\/2)?(?: ag\\/ab)?", null, "HIV", "", TXT),
    L("vzv", "varicella(?: zoster)?(?: igg)?|\\bvzv\\b", null, "Varicella zoster IgG", "", TXT),
    L("cmv", "cytomegalovirus|\\bcmv\\b", null, "CMV", "", TXT),
    L("sarscov2", "sars.?cov.?2(?: (?:rna|pcr|naat|nat|antigen|ag))*|covid.?19 (?:pcr|naat|swab|test|antigen)|covid (?:pcr|swab|test)", "94500-6", "SARS-CoV-2 RNA", "", TXT)
  ];
  const URINE = /\burin(?:e|ary|alysis)\b|\bu\/?a\b(?=\s*[:(]|\s{2})|\bdipstick\b|\/hpf\b/i;
  const TEXTVAL = /^[^\n\d]{0,40}?\b(not detected|non-?reactive|not immune|negative|positive|detected|reactive|indeterminate|immune|present|absent|neg|pos)\b/i;
  const NUM = /^[\s:.\-–=]*(?:\([^)]*\)\s*)?([<>]?\s?\d{1,6}(?:[.,]\d{1,4})?)\s*/;
  const UNIT = /^((?:x\s?)?(?:10\s?[\^*]\s?\d+|µ|u|m|n|p|k)?(?:g|mol|L|U|IU|iu|mmol|umol|µmol|mL|dL|mm|fL|s|%|mIU|ng|pg|ug|mg|kg|Hg)[A-Za-zµ\/\^*0-9.%]*(?:\/[A-Za-z0-9\^*.µ]+)*|%|x\s?10\s?\^?\d+\s?\/\s?[µu]?L)/i;
  const RANGE = /(\d+(?:[.,]\d+)?)\s*(?:-|–|to)\s*(\d+(?:[.,]\d+)?)/;
  const FLAG = /(?:^|\s)(HH|LL|H|L|A|AA|High|Low|Critical|Abnormal)(?=\s|$|\*)/;

  const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };
  const MONTH_WORD = /^(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sep(t(ember)?)?|oct(ober)?|nov(ember)?|dec(ember)?)$/i;
  const mon = (w) => (MONTH_WORD.test(w) ? MONTHS[w.slice(0, 3).toLowerCase()] : undefined);
  const DATE_RES = [
    [/\b(20\d{2}|19\d{2})[-\/.](\d{1,2})[-\/.](\d{1,2})\b/, (m) => [+m[1], +m[2] - 1, +m[3]]],
    [/\b(\d{1,2})[\s\-]([A-Za-z]{3,9})\.?[\s\-,]+(20\d{2}|19\d{2})\b/, (m) => [+m[3], mon(m[2]), +m[1]]],
    [/\b([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d{2}|19\d{2})\b/, (m) => [+m[3], mon(m[1]), +m[2]]],
    [/\b(\d{1,2})[\/.-](\d{1,2})[\/.-](20\d{2}|19\d{2})\b/, (m) => { const a = +m[1], b = +m[2]; return a > 12 ? [+m[3], b - 1, a] : [+m[3], a - 1, b, "ambiguous"]; }]
  ];
  function findDate(s) {
    let best = null;
    for (const [re, f] of DATE_RES) {
      const m = re.exec(s); if (!m) continue;
      const v = f(m); if (v[1] == null || isNaN(v[1])) continue;
      const d = new Date(v[0], v[1], v[2], 12); if (isNaN(d) || d.getMonth() !== v[1]) continue;
      if (!best || m.index < best.idx) best = { t: d.getTime(), idx: m.index, ambiguous: v[3] === "ambiguous" };
    }
    return best;
  }
  const iso = (t) => { const d = new Date(t); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  const num = (s) => { s = String(s).replace(/\s/g, ""); const lt = /^[<>]/.test(s) ? s[0] : ""; s = s.replace(/^[<>]/, ""); if (/^\d+,\d{1,2}$/.test(s)) s = s.replace(",", "."); else s = s.replace(/,/g, ""); return { v: parseFloat(s), cmp: lt }; };

  const DATE_HINT = /collected|collection|specimen|drawn|reported|date of (?:service|procedure|exam|study|visit|test)|procedure date|performed|dictated|examination date|date:/i;
  function documentDate(lines) {
    for (let i = 0; i < Math.min(lines.length, 80); i++) if (DATE_HINT.test(lines[i])) { const d = findDate(lines[i]); if (d) {
      // a clock time on the same line or the next two ("Time: 14:30")
      for (const l of lines.slice(i, i + 3)) { const tm = /\b(?:time[:\s]*)?([01]?\d|2[0-3]):([0-5]\d)\b/i.exec(l.replace(/\d{1,2}\/\d{1,2}\/\d{2,4}/g, "")); if (tm) { const x = new Date(d.t); x.setHours(+tm[1], +tm[2], 0, 0); d.t = x.getTime(); break; } }
      return d; } }
    for (const ln of lines.slice(0, 40)) { if (/\b(dob|d\.o\.b|date of birth|birth ?date|born)\b/i.test(ln)) continue; const d = findDate(ln); if (d) return d; }
    return null;
  }

  /* patient details printed on the report, to prefill a "separate patient" (always shown to the physician to check) */
  const STOP = /\s{2,}|\t|\b(dob|d\.o\.b\.?|date of birth|birth ?date|sex|gender|mrn|phn|hcn|age|collected|dos|visit|location|ward|room|provider|physician|dr\.?)\b/i;
  const title = (w) => w.toLowerCase().replace(/(^|[\s'’-])([a-z])/g, (m, a, b) => a + b.toUpperCase());
  /* pasted text often loses its line breaks ("Arthur PendeltonDate of Birth: …MalePersonal Health Number …"): put each known label back on its own line */
  const GLUED = /(?<=[a-z0-9)\].])(?=(?:Patient Name|Name|Date of Birth|DOB|Birth ?Date|Age|Sex|Gender|Personal Health Number|PHN|Health Card|MRN|Medical Record|Address|Home Address|Home Phone|Phone|Telephone|Cell|Mobile|Emergency Contact|Next of Kin|NOK|Primary Care Provider|Family (?:Physician|Doctor)|GP|Preferred Language|Language|Code Status|Allergies|Admission Date|Admit Date|Attending|MRP)\b\s*(?:\/[^:\n]{0,20})?(?:\([^)\n]{0,10}\))?\s*:)/g;
  const unglue = (t) => String(t || "").replace(GLUED, "\n");
  function demographics(text) {
    const out = {}, lines = unglue(text).split(/\r?\n/).slice(0, 80);
    for (const ln of lines) {
      let m;
      if (!out.name && (m = ln.match(/\b(?:patient(?:\s+name)?|pt\.?\s*name|name)\s*[:#]\s*(.+)$/i))) {
        let v = m[1]; const cut = v.search(STOP); if (cut > 0) v = v.slice(0, cut);
        if (/,\s*$/.test(v.trim())) { const nx = (lines[lines.indexOf(ln) + 1] || "").trim().split(/\s{2,}/)[0]; if (/^[A-Za-z'’\-]+(\s+[A-Za-z'’\-.]+)?$/.test(nx)) v = v.trim() + " " + nx; }
        v = v.replace(/[^A-Za-z'’,\-\s.]/g, " ").replace(/\s+/g, " ").trim().replace(/[,.]$/, "");
        if (/^[A-Za-z'’\-]+\s*,\s*[A-Za-z'’\-]+(\s+[A-Za-z'’\-.]+)?$/.test(v)) { const [fam, giv] = v.split(/\s*,\s*/); out.family = title(fam); out.given = title(giv); }
        else if (/^[A-Za-z'’\-.]+(\s+[A-Za-z'’\-.]+){1,3}$/.test(v)) { const w = v.split(" "); out.family = title(w.pop()); out.given = title(w.join(" ")); }
        if (out.family) out.name = out.given + " " + out.family;
      }
      if (!out.birthDate && (m = ln.match(/\b(?:dob|d\.o\.b\.?|date of birth|birth ?date)\s*[:#]?\s*(.{6,24})/i))) { const d = findDate(m[1]); if (d) { out.birthDate = iso(d.t); out.birthAmbiguous = !!d.ambiguous; } }
      if (out.age == null && (m = ln.match(/\bage\s*[:#]?\s*(\d{1,3})\b/i) || ln.match(/\b(\d{1,3})\s*(?:y\/o|yo|years? old|year-old|yrs?\b)/i))) { const a = +m[1]; if (a > 0 && a < 120) out.age = a; }
      if (!out.sex && (m = ln.match(/\b(?:sex|gender)\s*[:#]?\s*(male|female|m|f)\b/i))) out.sex = /^f/i.test(m[1]) ? "female" : "male";
      if (!out.phn && (m = ln.match(/\b(?:phn|personal health number|hcn)\s*(?:\((?:phn|hcn)\))?\s*[:#]?\s*(\d[\d\s]{8,14}\d)/i))) { const d = m[1].replace(/\s/g, ""); if (d.length === 10) out.phn = d; }
      if (!out.mrn && (m = ln.match(/\b(?:mrn|medical record(?: number| no\.?| #)?|chart(?: number| no\.?| #))\s*[:#]?\s*([A-Z0-9][A-Z0-9-]{3,14})\b/i))) out.mrn = m[1];
    }
    // typed notes: "SMITH, John, 76 M", "John Smith 76F", "Mrs. Mary Jones (DOB …)", "76 yo male"
    const head = lines.slice(0, 15).map((l) => l.trim()).filter(Boolean);
    const NOTNAME = /^(?:phone|report|note|notes|summary|history|plan|admission|admit|discharge|consult|consultation|patient|pt|labs?|from|the|hospital|clinic|dr|doctor|progress|assessment|impression|outside|referral|letter|re|subject|date|today|chief|complaint|hpi|ed|er|emergency|ward|unit|bed|room|mrn|phn|dob|sex|age|test|tests|result|results|medications?|meds|allergies|vitals?|imaging|ct|mri|cbc|na|hgb|pmh|social|family|exam|reason|called|spoke|seen|new|old|lab|test)$/i;
    const okName = (...ws) => ws.join(" ").split(/\s+/).every((w) => w.length > 1 && !NOTNAME.test(w.replace(/[.,]/g, "")));
    const TAILOK = /^\s*$|^\s*[,(\-–:;]|^\s+\d{1,3}\s?(?:y|yo|y\/o|yrs?|years?|-year|m|f)\b|^\s+(?:dob|phn|mrn|age|male|female|born|aged?)\b/i;
    if (!out.family) for (const l of head) {
      let m = /^(?:(?:Re|RE|Pt|PT|Patient)\s*:?\s*)?([A-Z][a-zA-Z'’-]+)\s*,\s*([A-Z][a-zA-Z'’-]+(?:\s+[A-Z][a-zA-Z'’.-]+)?)(.*)$/.exec(l);
      if (m && TAILOK.test(m[3]) && okName(m[1], m[2])) { out.family = title(m[1]); out.given = title(m[2]); break; }
      m = /^(?:(?:Re|RE|Pt|PT|Patient)\s*:?\s*)?(?:(Mr|Mrs|Ms|Miss|MR|MRS|MS|MISS)\.?\s+)?([A-Z][a-zA-Z'’-]+(?:\s+[A-Z][a-zA-Z'’.-]+)?)\s+([A-Z][a-zA-Z'’-]+)(.*)$/.exec(l);
      if (m && TAILOK.test(m[4]) && okName(m[2], m[3])) { out.family = title(m[3]); out.given = title(m[2]); if (!out.sex && m[1]) out.sex = /^mr$/i.test(m[1]) ? "male" : "female"; break; }
    }
    if (out.family && !out.name) out.name = out.given + " " + out.family;
    const headTxt = head.join("\n");
    if (out.age == null) { const m = /(?<![\d.])(\d{1,3})\s?(?:y\/?o|yo|yrs?|years?)?\s?-?\s?([MF])\b/.exec(headTxt); if (m && +m[1] >= 15 && +m[1] < 115) out.age = +m[1]; }
    if (!out.sex) { let m = /(?<![\d.])\d{1,3}\s?(?:y\/?o|yo|yrs?|years?(?:[- ]old)?|-year-old)?\s?-?\s?([MF])\b/.exec(headTxt) || /\b(male|female|man|woman|gentleman|lady)\b/i.exec(headTxt) || /\b(Mr|Mrs|Ms|Miss)\.?\s+[A-Z]/.exec(headTxt);
      if (m) out.sex = /^(?:f|female|woman|lady|mrs|ms|miss)$/i.test(m[1]) ? "female" : "male"; }
    // phone and address (labelled, or an address block under the name: "2048 Some Road" / "Victoria, British Columbia V9B 0A0")
    const tel = (re) => { for (const l of head) { const m = re.exec(l); if (m) { const d = m[1].replace(/\D/g, ""); if (d.length === 10) return d.slice(0, 3) + "-" + d.slice(3, 6) + "-" + d.slice(6); } } return ""; };
    const PH = "(\\(?\\d{3}\\)?[\\s.-]*\\d{3}[\\s.-]*\\d{4})\\b";
    const mob = tel(new RegExp("\\b(?:cell(?:ular)?|mobile)(?: phone)?\\s*[:#.]?\\s*" + PH, "i")); if (mob && !out.mobile) out.mobile = mob;
    const hph = tel(new RegExp("\\b(?:home phone|phone|tel(?:ephone)?|ph)\\s*[:#.]?\\s*" + PH, "i")); if (hph && !out.phone) out.phone = hph;
    if (!out.street) {
      const PROV = "British Columbia|BC|B\\.C\\.|Alberta|AB|Saskatchewan|SK|Manitoba|MB|Ontario|ON|Quebec|QC|Yukon|YT|Nunavut|NU|Northwest Territories|NT|New Brunswick|NB|Nova Scotia|NS|Prince Edward Island|PE|Newfoundland and Labrador|NL";
      const CITY = new RegExp("^([A-Z][A-Za-z.'’ -]{1,40}?),?\\s+(" + PROV + ")\\.?,?\\s+([A-Z]\\d[A-Z]\\s?\\d[A-Z]\\d)\\b", "i");
      const STREET = /^(?:(?:unit|suite|apt\.?|#)\s*\w+\s*[-,]?\s*)?(?:\d{1,5}[A-Za-z]?\s*-\s*)?\d{1,6}[A-Za-z]?\s+(?:[A-Za-z0-9.'’-]+\s+){0,4}?(?:street|st|road|rd|avenue|ave|drive|dr|crescent|cres|way|place|pl|court|ct|lane|ln|boulevard|blvd|crossing|terrace|trail|close|circle|highway|hwy|row|gate|grove|heights|hts|park|square|sq|parkway|pkwy|landing|walk|view|ridge|green)\b\.?(?:\s+(?:north|south|east|west|[NSEW]))?(?:\s*,?\s*(?:#|unit|suite|apt\.?)\s*\w+)?/i;
      for (let i = 0; i < head.length; i++) {
        let l = head[i].replace(/^(?:address|home address|addr)\s*[:#.]?\s*/i, ""), m = STREET.exec(l);
        if (!m) continue;
        let c = CITY.exec(l.slice(m[0].length).replace(/^[\s,]+/, "")) || CITY.exec(head[i + 1] || "");
        out.street = m[0].replace(/[,\s]+$/, "");
        if (c) { out.city = c[1].trim(); out.province = /^(?:british columbia|b\.?c\.?)$/i.test(c[2]) ? "BC" : c[2]; out.postal = c[3].toUpperCase().replace(/^(\w{3})\s?(\w{3})$/, "$1 $2"); }
        break;
      }
      // no street found (or no city line after it): still take a "City, Province A1A 1A1" line or a labelled postal code
      if (!out.postal) for (const l of head) {
        const c = CITY.exec(l.replace(/^(?:address|home address|addr)\s*[:#.]?\s*/i, "").trim());
        if (c) { out.city = out.city || c[1].trim(); out.province = out.province || (/^(?:british columbia|b\.?c\.?)$/i.test(c[2]) ? "BC" : c[2]); out.postal = c[3].toUpperCase().replace(/^(\w{3})\s?(\w{3})$/, "$1 $2"); break; }
        const p = /\bpostal(?: code)?\s*[:#.]?\s*([A-Z]\d[A-Z]\s?\d[A-Z]\d)\b/i.exec(l);
        if (p) { out.postal = p[1].toUpperCase().replace(/^(\w{3})\s?(\w{3})$/, "$1 $2"); break; }
      }
      if (out.street || out.postal) out.address = [out.street, out.city, [out.province, out.postal].filter(Boolean).join(" ")].filter(Boolean).join(", ");
    }
    if (!out.age && out.birthDate) { const b = new Date(out.birthDate), n = new Date(); out.age = n.getFullYear() - b.getFullYear() - (n < new Date(n.getFullYear(), b.getMonth(), b.getDate()) ? 1 : 0); }
    return out;
  }

  // "Urea / Creatinine: 14.8 mmol/L / 142 µmol/L" -> "Urea: 14.8 mmol/L | Creatinine: 142 µmol/L" (the first value used to be read as the creatinine)
  const PAIR = /^(\s*)([A-Za-z][A-Za-z .-]{0,30}?)\s*\/\s*([A-Za-z][A-Za-z .-]{0,30}?)\s*:\s*([<>]?\d[\d.,]*)\s*([^\s\/|]*(?:\/[A-Za-zµ]+)?)\s*\/\s*([<>]?\d[\d.,]*)(.*)$/;
  const splitPair = (ln) => ln.replace(PAIR, (m, sp, a, b, v1, u1, v2, rest) => `${sp}${a}: ${v1} ${u1} | ${b}: ${v2}${rest}`);
  // a value said to be a baseline or an old value ("baseline Cr 78", "previous creatinine 90") is not today's result
  const MED_DOSE_AFTER = /^[\s:=]*\d+(?:[.,]\d+)?\s?(?:mg|mcg|µg|ug|g|units?|iu|mEq|meq|mmol|tabs?|tablets?|caps?|capsules?)\b(?!\s*\/)/i;
  const OLDVAL = /\b(?:baseline|usual|previous|prior|prev\.?|old|from)\s*$/i;
  function labItems(lines, docT, fileName) {
    const out = []; let sectionT = null;
    lines.forEach((ln0, li) => {
      const ln = splitPair(ln0);
      if (URINE.test(ln)) return; // urinalysis / urine chemistry: never read as blood values
      if (DATE_HINT.test(ln)) { const d = findDate(ln); if (d && !/\d+(?:\.\d+)?\s*(?:-|–)\s*\d/.test(ln.replace(/\b\d{4}-\d{1,2}-\d{1,2}\b|\b\d{1,2}-\d{1,2}-\d{2,4}\b/g, ""))) sectionT = d; }
      const hits = [];
      LABS.forEach((def) => { def.re.lastIndex = 0; let m; while ((m = def.re.exec(ln))) { if (!m[0]) { def.re.lastIndex++; continue; } hits.push({ def, i: m.index, e: m.index + m[0].length }); } });
      hits.sort((a, b) => a.i - b.i || (b.e - b.i) - (a.e - a.i));
      const kept = []; let end = -1; hits.forEach((h) => { if (h.i >= end) { kept.push(h); end = h.e; } });
      kept.forEach((h, k) => {
        if (h.i > 45 && k === 0 && !/[:\t]|\s{2}/.test(ln.slice(Math.max(0, h.i - 3), h.i))) { /* name deep inside a sentence: keep only with a clear separator */ }
        const nextI = k + 1 < kept.length ? kept[k + 1].i : ln.length, rest = ln.slice(h.e, nextI);
        const def = h.def; let value = null, unit = "", cmp = "", text = null, tail = "";
        if (OLDVAL.test(ln.slice(Math.max(0, h.i - 20), h.i))) return;
        if (MED_DOSE_AFTER.test(rest) || PC_ROW.test(ln)) return; // a medication dose (folic acid 1 mg, KCl 20 mEq, B12 1000 mcg), not a lab result
        if (def.text) { const m = (def.vals || TEXTVAL).exec(rest); if (!m) return; text = m[1].replace(/^neg$/i, "Negative").replace(/^pos$/i, "Positive"); text = text[0].toUpperCase() + text.slice(1).toLowerCase(); tail = rest.slice(m[0].length); }
        else {
          const m = NUM.exec(rest); if (!m) return;
          const n = num(m[1]); if (isNaN(n.v)) return; if ((def.min != null && n.v < def.min) || (def.max != null && n.v > def.max)) return; value = n.v; cmp = n.cmp; tail = rest.slice(m[0].length).replace(/^(\S+)\s+\/\s*(?=[A-Za-zµ])/, "$1/");
          if (/^\/\s*(?:hpf|lpf|hp|field)/i.test(tail)) return; // cells per high-power field: urine microscopy
          const um = UNIT.exec(tail); if (um) { unit = um[1].replace(/^x\s?10\s?\^?3\s?\/\s?[µu]L$/i, "x10^9/L").replace(/^x\s?10\s?\^?6\s?\/\s?[µu]L$/i, "x10^12/L"); tail = tail.slice(um[0].length); }
          if (!unit && def.unit && !/^\s*(?:\(|\[)?\s*\d/.test(tail.slice(0, 2)) ) unit = ""; // unit not stated: leave blank, flagged below
        }
        // reference range and flag in the rest of this cell
        let low = null, high = null; const rm = RANGE.exec(tail);
        if (rm && !def.text) { low = num(rm[1]).v; high = num(rm[2]).v; if (!(low <= high)) { low = high = null; } }
        const lt = /[<≤]\s*(\d+(?:[.,]\d+)?)/.exec(tail), gt = /[>≥]\s*(\d+(?:[.,]\d+)?)/.exec(tail);
        if (low == null && lt && !def.text) high = num(lt[1]).v; if (low == null && gt && !def.text) low = num(gt[1]).v;
        const fm = FLAG.exec(tail); const flag = fm ? fm[1].toUpperCase() : "";
        const dm = findDate(ln); const sT = sectionT && docT && iso(sectionT.t) === iso(docT.t) ? docT.t : sectionT && sectionT.t; const useT = dm ? dm.t : sT ? sT : docT ? docT.t : null;
        out.push({ kind: "lab", key: def.key, label: def.display, value, text, cmp, unit, unitGuess: !unit ? def.unit : "", low, high, flag, loinc: def.loinc, t: useT, dateFrom: dm ? "line" : sectionT ? "section" : docT ? "document" : "none", ambiguous: !!((dm && dm.ambiguous) || (!dm && sectionT && sectionT.ambiguous)), line: ln.trim().slice(0, 200), li });
      });
    });
    return out;
  }

  function vitalItems(lines, docT) {
    const out = [];
    lines.forEach((ln, li) => {
      const add = (o) => out.push(Object.assign({ kind: "vital", t: (findDate(ln) || docT || {}).t || null, line: ln.trim().slice(0, 200), li }, o));
      let m;
      if ((m = /(?:\bBP\b|blood pressure)[:\s]*(\d{2,3})\s*\/\s*(\d{2,3})/i.exec(ln))) { const s = +m[1], d = +m[2]; if (s > d && s >= 50 && s <= 280) add({ key: "bp", label: "Blood pressure", value: s, value2: d, unit: "mm[Hg]" }); }
      if ((m = /(?:\bHR\b|heart rate|pulse)[:\s]*(\d{2,3})(?!\d)/i.exec(ln))) { const v = +m[1]; if (v >= 20 && v <= 240) add({ key: "hr", label: "Heart rate", value: v, unit: "/min" }); }
      if ((m = /(?:\bRR\b|resp(?:iratory)? rate)[:\s]*(\d{1,2})(?!\d)/i.exec(ln))) { const v = +m[1]; if (v >= 4 && v <= 70) add({ key: "rr", label: "Respiratory rate", value: v, unit: "/min" }); }
      if ((m = /(?:spo2|o2 sat(?:uration)?|oxygen saturation|sat)[:\s]*(\d{2,3})\s*%/i.exec(ln))) { const v = +m[1]; if (v >= 50 && v <= 100) add({ key: "spo2", label: "Oxygen saturation", value: v, unit: "%" }); }
      if ((m = /(?:\btemp(?:erature)?\b(?:\s*\([^)]*\))?|^\s*T(?:\s*\([^)]*\))?\s*:)[:\s]*(\d{2}(?:\.\d)?)\s*°?\s*([CF])?/i.exec(ln))) { let v = +m[1]; const f = (m[2] || "").toUpperCase() === "F" || v > 50; if (f) v = Math.round(((v - 32) * 5) / 9 * 10) / 10; if (v >= 30 && v <= 43) add({ key: "temp", label: "Temperature", value: v, unit: "degC" }); }
      // oxygen: "4 L NP", "O2 2 L/min nasal cannula", "HFNC 60 L FiO2 70%"
      if ((m = /(?:(?:\bo2\b|oxygen|hfnc|high.?flow|optiflow|airvo)[^\d\n]{0,15}?(\d{1,2})\s*(?:l|lpm|l\/min)\b|\b(\d{1,2})\s*(?:l|lpm|l\/min)\s*(?:\/\s*min\s*)?(?:of\s+)?(?:np|nc|nasal|by nasal|via|o2|oxygen|hfnc|high.?flow|optiflow|airvo|face ?mask|fm|nrb|venturi)\b)/i.exec(ln))) { const v = +(m[1] || m[2]); if (v >= 0.5 && v <= 80) add({ key: "o2flow", label: "Oxygen flow rate", value: v, unit: "L/min" }); }
      if ((m = /\bfio2[:\s=]*(?:(\d{2,3})\s*%|(0?\.\d{1,2}|1\.0))/i.exec(ln))) { const v = m[1] ? +m[1] : Math.round(+m[2] * 100); if (v >= 21 && v <= 100) add({ key: "fio2", label: "FiO2", value: v, unit: "%" }); }
      if ((m = /(?:\bweight\b|\bwt\b)[:\s]*(\d{2,3}(?:\.\d)?)\s*(kg|lbs?|lb)\b/i.exec(ln))) { let v = +m[1]; const u = m[2].toLowerCase(); if (u.startsWith("lb")) v = Math.round(v * 0.45359237 * 10) / 10; if (v >= 20 && v <= 400) add({ key: "wt", label: "Weight", value: v, unit: "kg" }); }
    });
    return out;
  }

  const DOSE = /\b([A-Za-z][A-Za-z\-]{2,}(?:\/[A-Za-z][A-Za-z\-]{2,})?(?:\s+(?:[A-Z][A-Za-z\-]+|XR|SR|ER|CR))?):?\s+(\d+(?:[.,]\d+)?(?:\/\d+(?:[.,]\d+)?)?)\s?(mg|mcg|µg|ug|g|units?|iu|ml|mL|mEq|meq)\b([^\n]{0,70})/i;
  const FREQ = /\b(daily|once daily|bid|b\.i\.d|tid|qid|q\d+h|q\d+ ?hours?|qhs|hs|prn|weekly|monthly|every \d+|po|iv|im|sc|subcut\w*|sl|pr|inh|topical|nightly|qam|od\b|twice)\b/i;
  const FREQ_ROUTE = /^\s*(?:IV|PO|SC|SUBCUT|IM|SL|PR)\b/i;
  const MED_HDR = /(?:medications?|meds\b|prescriptions?|rx\b|current medications|discharge medications|home medications)/i;
  const NOT_MED = /^(?:take|dose|total|result|range|normal|weight|height|age|bmi|sodium|potassium|creatinine|glucose|hemoglobin)$/i;
  // e.g. "metoclopramide (Maxeran) 10 mg, oral, TID", "multivitamin, prenatal 1 tab, oral, DAILY", "ondansetron (Zofran inj) 8 mg, IV, DAILY"
  const PC_ROW = /^\s*([A-Za-z][A-Za-z0-9\-\/ ,.']{2,60}?)\s*(\([^)]{1,40}\))?\s+(\d+(?:[.,]\d+)?(?:\/\d+(?:[.,]\d+)?)?)\s?(mg|mcg|µg|ug|g|units?|iu|mL|ml|mEq|meq|mmol|tabs?|tablets?|caps?|capsules?|puffs?|drops?|patch(?:es)?|sprays?|supp\w*|applications?|sachets?|packets?|lozenges?)\b\s*,\s*([^\n]{0,90})$/i;
  const PC_ROUTE = /^(?:oral|po|iv|im|sc|subcut\w*|sl|sublingual|pr|rectal|inh\w*|neb\w*|topical|transdermal|ng|ng tube|g-?tube|gt|j-?tube|ophthalmic|eye|otic|ear|nasal|intranasal|vaginal|buccal|chew|oral chew|iv push|ivpb|iv piggyback|inj\w*)\b/i;
  function medItems(lines, docT) {
    const out = []; let inMeds = false, since = 0;
    lines.forEach((ln, li) => {
      if (/^\s*[A-Za-z ]{3,40}:?\s*$/.test(ln) && ln.trim().length < 40) inMeds = MED_HDR.test(ln); else if (MED_HDR.test(ln) && ln.trim().length < 60) inMeds = true; else if (/^\s*(?:allerg|assessment|plan|impression|diagnos|vitals?|labs?|history|examination)\w*\s*:?/i.test(ln)) inMeds = false;
      // PowerChart / MAR med-list row: "generic (Brand) dose unit, route, frequency" - the whole line is one order
      const pc = PC_ROW.exec(ln);
      if (pc && PC_ROUTE.test(pc[5])) {
        const name = pc[1].replace(/[,\s]+$/, "").trim();
        if (name && !NOT_MED.test(name)) { // whole name: "potassium chloride" is a drug, "potassium" alone is a lab label
          out.push({ kind: "med", key: "med", label: name, dose: pc[3] + " " + pc[4], text: ln.replace(/\s+/g, " ").trim(), t: (findDate(ln) || docT || {}).t || null, line: ln.trim().slice(0, 200), li });
          return;
        }
      }
      if (!DOSE.test(ln) || !(inMeds || FREQ.test(ln))) return;
      // two drugs on one line ("apixaban 5 mg po bid and metoprolol 25 mg po bid") -> one item each
      ln.split(/\s*(?:;|,|\band\b|\+)\s*(?=[A-Za-z][A-Za-z-]{3,}\s+\d)/i).forEach((seg) => {
      const m = DOSE.exec(seg); if (!m) return;
      const name = m[1].trim().replace(/^(?:(?:was|were|then)\s+)?(?:started|start|restarted|restart|resumed?|continued?|continue on|increased?|decreased?|reduced|changed to|switched to|now on|on|new|plus)\s+/i, ""); if (!name || NOT_MED.test(name.split(/\s/)[0])) return;
      const route = /\b(IV|PO|SC|SUBCUT|IM|SL|PR)\s*$/i.exec(seg.slice(0, m.index)), rest = m[4];
      const text = (name + " " + m[2] + " " + m[3] + (route && !FREQ_ROUTE.test(rest) ? " " + route[1].toUpperCase() : "") + rest).replace(/\s+/g, " ").trim();
      out.push({ kind: "med", key: "med", label: name, dose: m[2] + " " + m[3], text, t: (findDate(ln) || docT || {}).t || null, line: ln.trim().slice(0, 200), li });
      });
    });
    // "Hold pramipexole", "pramipexole held": order kept but marked on hold (shown in the review for the physician to confirm)
    const all = lines.join(" ");
    out.forEach((it) => { const w = it.label.split(/[\s\/]/)[0].replace(/[^A-Za-z-]/g, ""); if (w.length < 4) return;
      const re = new RegExp("\\b(?:hold|held|holding|withhold|withheld|on hold)\\b[^.;]{0,60}?\\b" + w + "\\b|\\b" + w + "\\b[^.;]{0,25}?\\b(?:held|on hold|withheld)\\b", "i");
      const hm = re.exec(all); if (hm) { it.held = true; it.heldWhy = hm[0].slice(0, 120); } });
    return out;
  }

  const ENDO = /colonoscop\w*|sigmoidoscop\w*|ileoscop\w*|pouchoscop\w*|upper endoscop\w*|esophagogastroduodenoscop\w*|\begd\b|enteroscop\w*|capsule endoscop\w*|gastroscop\w*|bronchoscop\w*|cystoscop\w*|endoscopy/i;
  const IMAGING = /\b((?:(?:head|chest|abdo\w*|pelvi\w*|brain|spine|neck) )?ct\b(?: (?:scan|abdomen|chest|head|pelvis|angiogram))?|mri|magnetic resonance|ultrasound|sonograph\w*|echocardiogra\w*|x-?ray|radiograph\w*|chest film|mr enterography|ct enterography|pet(?:\/ct| scan))\b/i;
  function sectionAfter(text, re, n) { const m = re.exec(text); if (!m) return ""; return text.slice(m.index, m.index + (n || 700)).replace(/\s+/g, " ").trim(); }
  function procedureItems(lines, text, docT, fileName) {
    const out = [];
    // A chart extract holding several reports, each under its own heading followed by a "Date of exam" line -> one report each
    const EXAM_DATE = /date of (?:exam|study|procedure)/i, blocks = [];
    for (let i = 0; i < lines.length; i++) {
      if (!isHeading(lines[i]) || !(IMAGING.test(lines[i]) || /\b(?:cta|ct angio\w*|eeg|telemetry|ecg|ekg|cultures?|gram stain|pcr)\b/i.test(lines[i])) || !EXAM_DATE.test(lines[i + 1] || "")) continue;
      let j = i + 2;
      for (; j < lines.length; j++) if ((isHeading(lines[j]) && EXAM_DATE.test(lines[j + 1] || "")) || /\bpage \d+\s*$/i.test(lines[j])) break;
      const body = lines.slice(i + 2, j).join("\n"), d = findDate(lines[i + 1]) || docT;
      blocks.push({ kind: "report", key: "imaging", label: lines[i].trim(), text: (sectionAfter(body, /impression|conclusion/i, 800) || body.replace(/\s+/g, " ").trim()).slice(0, 800),
        t: d ? d.t : null, ambiguous: !!(d && d.ambiguous), line: ("Report: " + lines[i].trim()).slice(0, 200), li: i });
      i = j - 1;
    }
    if (blocks.length) return blocks;
    const all = text.match(new RegExp(ENDO.source, "ig")) || [], pick = all.find((x) => !/^endoscopy$/i.test(x)) || all[0], em = pick ? [pick] : null;
    if (em) {
      const concl = sectionAfter(text, /impression|conclusion|findings|summary|diagnosis/i, 800) || text.slice(0, 800).replace(/\s+/g, " ");
      const dm = lines.map((l) => (/(date of (?:procedure|exam|service)|procedure date|performed)/i.test(l) ? findDate(l) : null)).find(Boolean) || docT;
      out.push({ kind: "procedure", key: "endo", label: em[0][0].toUpperCase() + em[0].slice(1).toLowerCase(), text: concl, t: dm ? dm.t : null, ambiguous: !!(dm && dm.ambiguous), line: ("Report mentions: " + em[0]).slice(0, 200), li: 0 });
    } else {
      const im = IMAGING.exec(text);
      const row = NOTE.test(text) ? lines.find((l) => { const c = cells(l); return c.length >= 2 && IMAGING.test(c[0].text); }) : null;
      if (row) {
        const c = cells(row).map((x) => x.text).filter((x) => !/^[—–-]$/.test(x));
        out.push({ kind: "report", key: "imaging", label: c[0].replace(/\s*\(\s*/g, " (").trim(), text: c.slice(1).join(" — "), t: docT ? docT.t : null, ambiguous: !!(docT && docT.ambiguous), line: row.trim().replace(/\s{2,}/g, " | ").slice(0, 200), li: lines.indexOf(row) });
      } else if (im) {
        const concl = sectionAfter(text, /impression|conclusion|summary/i, 800) || sectionAfter(text, /findings/i, 800) || text.slice(0, 800).replace(/\s+/g, " ");
        out.push({ kind: "report", key: "imaging", label: im[0].trim().replace(/^./, (c) => c.toUpperCase()), text: concl, t: docT ? docT.t : null, ambiguous: !!(docT && docT.ambiguous), line: ("Report mentions: " + im[0]).slice(0, 200), li: 0 });
      }
    }
    return out;
  }

  const CONDITIONS = [
    ["Crohn disease", /crohn/i, "K50.9"], ["Ulcerative colitis", /ulcerative colitis|proctitis/i, "K51.9"], ["Inflammatory bowel disease", /inflammatory bowel/i, "K52.9"],
    ["Multiple myeloma", /multiple myeloma/i, "C90.00"], ["Heart failure", /heart failure|\bchf\b|\bhfref\b|\bhfpef\b/i, "I50.9"], ["COPD", /\bcopd\b|chronic obstructive/i, "J44.9"],
    ["Chronic kidney disease", /chronic kidney disease|\bckd\b/i, "N18.9"], ["Type 2 diabetes", /type 2 diabetes|\bt2dm\b|diabetes mellitus/i, "E11.9"], ["Atrial fibrillation", /[Aa]trial [Ff]ibrillation|\b[Aa][Ff]ib\b|\bAF\b|ATRIAL FIBRILLATION/, "I48.91"],
    ["Hypertension", /hypertension|\bhtn\b/i, "I10"], ["Pneumonia", /pneumonia/i, "J18.9"], ["Pulmonary embolism", /pulmonary embol/i, "I26.99"], ["Deep vein thrombosis", /deep vein thrombosis|\bdvt\b/i, "I82.40"],
    ["Cirrhosis", /cirrhosis/i, "K74.60"], ["Stroke", /\bstroke\b|cerebrovascular accident|\bcva\b/i, "I63.9"], ["Dementia", /dementia/i, "F03.90"], ["Asthma", /asthma/i, "J45.909"],
    ["Anorexia nervosa", /anorexia nervosa/i, "F50.00"], ["Parkinson disease", /parkinson'?s?\s+disease/i, "G20"], ["Benign prostatic hyperplasia", /benign prostatic|\bbph\b/i, "N40.0"],
    ["Mild cognitive impairment", /mild cognitive impairment|\bmci\b/i, "G31.84"], ["Urinary tract infection", /urinary tract infection|\buti\b|pyelonephritis|cystitis/i, "N39.0"], ["Delirium", /delirium/i, "F05"],
    ["Acute kidney injury", /acute kidney injury|\baki\b/i, "N17.9"], ["Hyponatremia", /hyponatr(?:a)?emia/i, "E87.1"], ["Sepsis", /\bsepsis\b|\bseptic\b/i, "A41.9"],
    ["Hip fracture", /hip fracture|fractured? (?:neck of )?femur|femoral neck fracture|intertrochanteric|subtrochanteric/i, "S72.0"], ["Peritoneal carcinomatosis", /carcinomatosis|peritoneal metasta|metasta\w* (?:to|of|in) (?:the )?peritone|neoplasm of (?:the )?peritoneum|omental (?:cake|caking|mass|metasta)/i, "C78.6"], ["Pseudomyxoma peritonei", /pseudomyxoma/i, "C48.2"],
    ["Malignant neoplasm of colon/rectum", /(?:malignant neoplasm|cancer|carcinoma|adenocarcinoma) of (?:the )?(?:sigmoid |ascending |descending |transverse )?(?:colon|rectum|cecum)|(?:colon|colorectal|rectal|sigmoid) (?:cancer|adenocarcinoma|carcinoma)/i, "C18.9"],
    ["Malignant neoplasm of stomach", /(?:malignant neoplasm|cancer|carcinoma|adenocarcinoma) of (?:the )?stomach|gastric (?:cancer|adenocarcinoma|carcinoma)/i, "C16.9"],
    ["Malignant neoplasm of ovary", /(?:malignant neoplasm|cancer|carcinoma) of (?:the )?ovary|ovarian (?:cancer|carcinoma)|high.grade serous/i, "C56.9"],
    ["Malignant neoplasm of pancreas", /(?:malignant neoplasm|cancer|carcinoma|adenocarcinoma) of (?:the )?pancreas|pancreatic (?:cancer|adenocarcinoma|carcinoma)/i, "C25.9"],
    ["Appendiceal mucinous neoplasm", /appendiceal (?:mucinous )?(?:neoplasm|cancer|adenocarcinoma|carcinoma)/i, "C18.1"],
    ["Bowel obstruction", /bowel obstruction|intestinal obstruction|\bsbo\b/i, "K56.69"], ["Gastric outlet obstruction", /gastric outlet obstruction/i, "K31.1"],
    ["Ascites", /ascites/i, "R18.8"], ["Liver metastases", /(?:liver|hepatic) metasta/i, "C78.7"],
    ["Cancer (as stated)", /\bcarcinoma\b|\blymphoma\b|\bleukemia\b/i, "C80.1"],
    ["Status epilepticus", /status epilepticus/i, "G40.901"], ["Epilepsy", /epilep(?:sy|tic)|seizure disorder/i, "G40.909"], ["Seizure", /\bseizures?\b(?! disorder)|convulsions?/i, "R56.9"],
    ["Multiple sclerosis", /multiple sclerosis|\bMS\b(?! ?contin)(?!.*mitral)/, "G35"], ["Depression", /(?<!respiratory |\bST |ST-segment |segment )\bdepression\b|major depressive|\bMDD\b/i, "F32.A"],
    ["Nephrolithiasis", /nephrolithiasis|urolithiasis|kidney stones?|renal (?:calculi|calculus|stones?)|staghorn/i, "N20.0"], ["Neurogenic bladder", /neurogenic bladder/i, "N31.9"],
    ["Suprapubic catheter", /suprapubic (?:catheter|tube)|cystostomy/i, "Z93.59"], ["Altered level of consciousness", /altered (?:level of )?consciousness|consciousness,? altered|decreased level of consciousness|altered mental status/i, "R41.82"],
    ["Brain injury", /brain injury|(?:frontal|temporal|parietal|occipital) lobe injury|\bTBI\b|cerebral palsy|hypoxic.ischemic/i, "S06.9"],
    ["Alcohol use disorder", /alcohol use disorder|alcohol dependence|alcoholism/i, "F10.20"],
    ["Cellulitis", /cellulitis|erysipelas/i, "L03.90"], ["Necrotizing fasciitis", /necroti[sz]ing fasciitis|necroti[sz]ing soft tissue/i, "M72.6"], ["Diverticulitis", /diverticulitis/i, "K57.92"],
    ["Meningitis", /meningitis/i, "G03.9"], ["Encephalitis", /encephalitis/i, "G04.90"], ["Septic arthritis", /septic arthritis|prosthetic joint infection/i, "M00.9"],
    ["Raynaud phenomenon", /raynaud/i, "I73.00"], ["Interstitial lung disease", /interstitial lung disease|pulmonary fibrosis|\bild\b/i, "J84.9"], ["Glomerulonephritis", /glomerulonephritis/i, "N05.9"],
    ["Pleural effusion", /pleural effusion/i, "J90"], ["Pericarditis", /pericarditis/i, "I30.9"], ["Nasal polyps", /nasal polyp/i, "J33.9"], ["Purpura", /purpura/i, "D69.2"],
    ["Mononeuritis multiplex", /mononeuritis multiplex/i, "G58.7"], ["Polyarthritis", /(?<!osteo)polyarthritis|inflammatory arthritis|synovitis/i, "M13.0"], ["Pulmonary hypertension", /pulmonary (?:arterial )?hypertension/i, "I27.20"],
    ["Malar rash", /malar rash|acute cutaneous lupus/i, "L93.2"], ["Sclerodactyly", /sclerodactyly/i, "M34.9"], ["Hypertensive emergency", /hypertensive (?:emergency|urgency)|malignant hypertension/i, "I16.1"],
    ["Oral ulcers", /oral ulcers?|aphthous/i, "K12.0"], ["Alveolar hemorrhage", /alveolar h(?:a)?emorrhage/i, "R04.89"], ["Lung nodules", /(?:lung|pulmonary) nodules?|cavitating nodule/i, "R91.8"], ["Osteomyelitis", /osteomyelitis/i, "M86.9"],
    ["Prostatitis", /prostatitis/i, "N41.0"], ["Sinusitis", /sinusitis/i, "J32.9"], ["Dental abscess", /dental abscess|odontogenic|periapical abscess|ludwig/i, "K04.7"],
    ["Ascending cholangitis", /cholangitis/i, "K83.09"], ["Cholecystitis", /cholecystitis/i, "K81.9"], ["Choledocholithiasis", /choledocholithiasis/i, "K80.50"],
    ["Tuberculosis", /tuberculosis/i, "A15.9"], ["Fournier gangrene", /fournier/i, "N49.3"], ["Epididymo-orchitis", /epididym|orchitis/i, "N45.3"], ["Perianal abscess", /perianal abscess|perirectal abscess|ischiorectal abscess/i, "K61.0"]
  ];
  const DX_CTX = /diagnos|problem|\bdx\b|history of|\bpmh\b|\bhx\b|assessment|impression|comorbid/i, NEG = /\bno (?:history|evidence|signs?)\b|\bno (?:[a-z]+ ){0,2}(?:obstruction|metasta\w*|ascites|carcinomatosis)\b|denies|negative for|rule out|\br\/o\b|family history|\bfhx\b|without|differential|\bddx\b|\bvs\.?\s|versus|\?|possible|query|to exclude|precautions?/i;
  const DX_SECTION = /past medical|medical history|\bpmh\b|problem list|active problems|diagnos[ie]s|assessment|impression|comorbidit/i;
  // a mixed-case section title on its own line, e.g. "Problem List/Past Medical History" (PowerChart), "Past Medical History:"
  const OTHER_SECTION = /^\s*(?:home |current |discharge |inpatient )?(?:medications?|meds|allerg\w*|social history|family history|review of systems|ros|physical exam\w*|exam(?:ination)?|vitals?|vital signs|labs?|laboratory|investigations|imaging|plan|hpi|history of present illness|chief complaint|reason for (?:admission|referral)|procedures?|immunizations?|surgical history|past surgical history)\b[^a-z]{0,3}\s*:?\s*$/i;
  const DX_TITLE = (ln) => { const t = ln.trim(); return t.length <= 60 && !/\d/.test(t) && DX_SECTION.test(t) && /^[A-Za-z][A-Za-z /&,()-]*:?$/.test(t); };
  const STATUS_ONLY = /^\s*(?:ongoing|historical|resolved|active|inactive|chronic|current|past|comments?|none|nil|n\/a|no (?:known )?problems?(?: recorded)?|no (?:significant )?(?:past )?medical history|problem list|past medical history)\s*:?\s*$/i;
  const LIST_SECTION = /problem list|past medical|medical history|\bpmh\b|active problems|comorbidit/i; // list-style sections: every line is a problem
  function conditionItems(lines, docT) {
    const out = [], seen = new Set(); let inDx = false, bySection = false;
    lines.forEach((ln, li) => {
      if (isHeading(ln)) { inDx = DX_SECTION.test(ln); bySection = LIST_SECTION.test(ln); return; }
      if (DX_TITLE(ln)) { inDx = true; bySection = LIST_SECTION.test(ln); return; }
      if (OTHER_SECTION.test(ln) && ln.trim().length <= 45) { inDx = false; bySection = false; return; }
      const before = ((lines[li - 1] || "").split(/[.;:]\s/).pop() || "");
      if (!inDx && !DX_CTX.test(ln) && !DX_CTX.test(before)) return;
      let hit = false;
      ln.split(/[.;]\s/).forEach((cl, k) => {
        if (k === 0 && NEG.test(before)) return;
        if (NEG.test(cl)) return;
        CONDITIONS.forEach(([name, re, icd]) => { if (re.test(cl)) { hit = true; if (!seen.has(name)) { seen.add(name); out.push({ kind: "condition", key: "dx", label: name, icd, t: (findDate(ln) || docT || {}).t || null, line: ln.trim().slice(0, 200), li }); } } });
      });
      // inside a problem-list / past-history section: keep any other line as written, so nothing is lost
      const txt = ln.replace(/^\s*(?:[-•●▪*]|\d+[.)])\s*/, "").trim();
      if (!hit && bySection && txt.length >= 3 && txt.length <= 140 && /[A-Za-z]{3}/.test(txt) && !STATUS_ONLY.test(txt) && !NEG.test(txt) && !DOSE.test(txt) && !/^[A-Za-z][\w ]{0,30}:\s/.test(txt) && (txt.match(/[.!]\s+[A-Z]/g) || []).length < 2) {
        const key = "free:" + txt.toLowerCase();
        if (!seen.has(key)) { seen.add(key); out.push({ kind: "condition", key: "dx", label: txt, icd: "", asWritten: true, t: (findDate(ln) || docT || {}).t || null, line: ln.trim().slice(0, 200), li }); }
      }
    });
    return out;
  }

  /* ---------- layout: rows of text with their columns ---------- */
  /* A cell is text separated from its neighbours by 2+ spaces. Positions (start) are character columns, so layoutLines() output and
     "pdftotext -layout" output are handled the same way. */
  function cells(ln) { const out = [], re = /\S+(?: \S+)*/g; let m; while ((m = re.exec(ln))) out.push({ start: m.index, text: m[0] }); return out.filter((c) => !/^[•●▪◦·\-*]$/.test(c.text)); }
  const isHeading = (ln) => { const c = cells(ln), t = ln.trim(); return c.length === 1 && t.length >= 4 && t.length <= 60 && t === t.toUpperCase() && /[A-Z]{3}/.test(t) && !/\d{2}/.test(t); };
  const headCell = (t) => t.length >= 5 && t === t.toUpperCase() && /[A-Z]{4}/.test(t);
  const NOTE = /history of present illness|chief complaint|\bhpi\b|admission note|consult(?:ation)? note|progress note|discharge summary|physical exam/i;
  const VITAL_HDR = /^(?:t|temp(?:erature)?|bp|blood pressure|hr|heart rate|pulse|p|rr|resp(?:iratory)?(?: rate)?|spo2|sao2|o2 sat(?:uration)?|sat|wt|weight|gcs|pain)\b/i;
  const pad = (cs) => cs.reduce((s, c) => (s.length ? s + " ".repeat(Math.max(3, c.start - s.length)) : " ".repeat(c.start)) + c.text, "");

  /* Turn a page laid out in columns and tables into lines the readers below can use:
     - two columns side by side under two headings (PAST MEDICAL HISTORY | HOME MEDICATIONS) -> left column, then right column
     - a header row of vital signs with the values on the next row -> "BP: 138/82" lines
     - a table row whose cells wrap over several lines ("Serum" / 1.1 mg/dL / "Creatinine") -> one line per row
     Blank lines separate rows; layoutLines() and pdftotext both leave them. */
  function structure(lines) {
    const out = [];
    // 1. side-by-side columns
    for (let i = 0; i < lines.length; i++) {
      const c = cells(lines[i]);
      if (c.length === 2 && headCell(c[0].text) && headCell(c[1].text) && c[1].start - c[0].start > 20) {
        const split = c[1].start - 3, L = [c[0].text], R = [c[1].text];
        let j = i + 1, list = true;
        for (; j < lines.length; j++) {
          const cj = cells(lines[j]);
          if (!cj.length) { const nx = lines.slice(j + 1).find((l) => l.trim()); if (!nx || !cells(nx).some((x) => x.start >= split)) break; continue; }
          if (isHeading(lines[j]) || (cj.length === 1 && cj[0].start < split && cj[0].start + cj[0].text.length > split + 10)) break;
          const l = cj.filter((x) => x.start < split), r = cj.filter((x) => x.start >= split).map((x) => ({ start: Math.max(0, x.start - c[1].start), text: x.text }));
          if (l.length > 1 || r.length > 1) { list = false; break; } // a grid or table, not two lists side by side (e.g. a page title row)
          if (l.length) L.push(pad(l)); if (r.length) R.push(pad(r));
        }
        if (list && j > i + 1) { out.push(...L, "", ...R, ""); i = j - 1; continue; }
      }
      out.push(lines[i]);
    }
    // 2. rows separated by blank lines
    const groups = []; let g = [];
    out.forEach((ln) => { if (ln.trim()) g.push(ln); else { if (g.length) groups.push(g); g = []; } }); if (g.length) groups.push(g);
    const res = [];
    groups.forEach((grp, gi) => {
      // vital signs header with the values on the next row
      const hc = grp.length === 1 ? cells(grp[0]) : [];
      if (hc.length >= 3 && hc.filter((c) => VITAL_HDR.test(c.text)).length >= 3 && groups[gi + 1]) {
        res.push(...grp);
        const vc = cells(groups[gi + 1][0]);
        if (vc.length >= 3 && vc.some((c) => /\d/.test(c.text))) vc.forEach((v) => { const h = hc.reduce((b, c) => (Math.abs(c.start - v.start) < Math.abs(b.start - v.start) ? c : b)); res.push(h.text + ": " + v.text); });
        res.push(""); return;
      }
      // a row whose cells wrap over several lines
      const cl = grp.map(cells), cols = [];
      cl.flat().map((c) => c.start).sort((a, b) => a - b).forEach((s) => { if (!cols.length || s - cols[cols.length - 1] > 3) cols.push(s); });
      const colOf = (c) => { let k = 0; cols.forEach((s, i) => { if (s <= c.start + 3) k = i; }); return k; };
      const key = (cs) => cs.map(colOf).join(",");
      const same = cl.every((cs) => key(cs) === key(cl[0])), prose = cl.some((cs) => cs.length === 1 && cs[0].text.length >= 70);
      // "Label:   value" form rows (CareConnect / Cerner report headers: Patient:, PHN:, Date of Birth:) are separate rows, not one wrapped row
      const labelRows = cl.filter((cs) => cs.some((c, k) => /:$/.test(c.text) && k < cs.length - 1)).length, form = labelRows >= 2 && labelRows * 2 >= grp.length;
      // a table header row ("Test  Result  Units  Reference  Flag") or a "Label: text" line is its own row, not part of a wrapped row
      const hw = grp[0].trim().split(/\s+/), header = hw.length >= 3 && hw.every((w) => /^(?:test|tests|result|results|value|units?|reference|ref\.?|range|normal|interval|flag|flags|name|component|analyte|collected|date|time|status|comment|low|high)$/i.test(w));
      const labelLine = cl.some((cs) => cs.length && /^[A-Za-z][A-Za-z /]{2,30}:\s*\S/.test(cs[0].text));
      // two or more lines that are each a whole result row on their own ("Potassium  3.0  mmol/L  3.5 - 5.0  L") are a short table, not one
      // wrapped row: merging them put the first value under the last test's name (troponin 340 read as "Sodium 340")
      const fullRows = cl.filter((cs) => cs.length >= 2 && /[A-Za-z]{2}/.test(cs[0].text) && /^[<>≤≥]?\s*-?\d/.test(cs[1].text)).length;
      if (grp.length >= 2 && grp.length <= 6 && cols.length >= 2 && !same && !prose && !form && !header && !labelLine && fullRows < 2) {
        const merged = cols.map(() => "");
        cl.forEach((cs) => cs.forEach((c) => { const k = colOf(c); merged[k] = merged[k] ? merged[k] + (/-$/.test(merged[k]) ? "" : " ") + c.text : c.text; }));
        res.push(pad(cols.map((s, k) => ({ start: s, text: merged[k] })).filter((c) => c.text)), ""); return;
      }
      res.push(...grp, "");
    });
    return res;
  }

  /* pdf.js text items -> layout lines. pages: [[{s, x, y, w, h}]]. Columns are kept as character positions, and a blank line is left
     between rows further apart than normal line spacing (table rows, paragraphs). */
  function layoutLines(pages) {
    const lines = [];
    pages.forEach((items) => {
      items = items.filter((it) => it.s && it.s.trim()); if (!items.length) return;
      const ws = items.filter((it) => it.s.length >= 3 && it.w > 0).map((it) => it.w / it.s.length).sort((a, b) => a - b), cw = ws.length ? ws[Math.floor(ws.length / 2)] : 5;
      const minX = Math.min(...items.map((it) => it.x)), rows = [];
      items.forEach((it) => { let r = rows.find((q) => Math.abs(q.y - it.y) < 2.5); if (!r) { r = { y: it.y, h: 0, parts: [] }; rows.push(r); } r.h = Math.max(r.h, it.h || 0); r.parts.push(it); });
      rows.sort((a, b) => b.y - a.y);
      let prev = null;
      rows.forEach((r) => {
        if (prev && prev.y - r.y > 1.55 * Math.max(r.h, prev.h, 6)) lines.push("");
        r.parts.sort((a, b) => a.x - b.x); let s = "", end = null;
        r.parts.forEach((q) => {
          const col = Math.round((q.x - minX) / cw);
          if (end == null) s = " ".repeat(Math.max(0, col)); else { const gap = q.x - end; s += gap > Math.max(6, 1.6 * cw) ? " ".repeat(Math.max(3, col - s.length)) : gap > 1.2 ? " " : ""; }
          s += q.s; end = q.x + q.w;
        });
        lines.push(s.replace(/\s+$/, "")); prev = r;
      });
      lines.push("", "");
    });
    return lines;
  }

  /* lines: array of strings (one per visual row). */
  function fromLines(lines, opts) {
    opts = opts || {};
    lines = structure(lines.map((s) => String(s).replace(/\u00a0/g, " ").replace(/μ/g, "µ").replace(/\t/g, "   ").replace(/[ \t]+$/g, ""))).filter((s) => s.trim());
    const text = lines.join("\n"), docT = documentDate(lines);
    const items = [].concat(labItems(lines, docT, opts.fileName), vitalItems(lines, docT), medItems(lines, docT), procedureItems(lines, text, docT, opts.fileName), conditionItems(lines, docT));
    const seen = new Set();
    const uniq = items.filter((it) => { const k = [it.kind, it.key, it.label, it.value, it.value2, it.text, it.t && iso(it.t)].join("|"); if (seen.has(k)) return false; seen.add(k); return true; });
    uniq.forEach((it, i) => { it.id = "i" + i; });
    return { docT: docT ? docT.t : null, docDateAmbiguous: !!(docT && docT.ambiguous), lines: lines.length, chars: text.length, text, items: uniq, fileName: opts.fileName || "" };
  }
  const fromText = (text, opts) => fromLines(String(text).split(/\r?\n/), opts);

  /* ---------- FHIR resources from accepted items ---------- */
  function tag(fileName) { return { tag: [{ system: "urn:toolkit:import", code: "pdf-import", display: "Imported from PDF: " + (fileName || "file") }] }; }
  const hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  function toResource(it, ctx) {
    const pid = ctx.patientId, when = new Date(it.t || ctx.now).toISOString(), id = "pdf-" + hash([ctx.fileName, it.kind, it.key, it.label, it.value, it.value2, it.text, when].join("|"));
    const base = { id, status: "final", subject: { reference: "Patient/" + pid }, meta: tag(ctx.fileName) };
    if (it.kind === "lab") {
      const r = Object.assign({ resourceType: "Observation", category: [{ coding: [{ system: "http://terminology.hl7.org/CodeSystem/observation-category", code: "laboratory" }] }], code: { coding: it.loinc ? [{ system: "http://loinc.org", code: it.loinc, display: it.label }] : [], text: it.label }, effectiveDateTime: when }, base);
      if (it.text != null) r.valueString = it.text; else { r.valueQuantity = { value: it.value, unit: it.unit || "" }; if (it.cmp) r.valueQuantity.comparator = it.cmp; }
      if (it.low != null || it.high != null) r.referenceRange = [{ low: it.low != null ? { value: it.low } : undefined, high: it.high != null ? { value: it.high } : undefined }];
      if (it.flag) r.interpretation = [{ coding: [{ code: /^(HH|LL|H|L|A|AA)$/.test(it.flag) ? it.flag : /high/i.test(it.flag) ? "H" : /low/i.test(it.flag) ? "L" : "A" }] }];
      return r;
    }
    if (it.kind === "vital") {
      const cat = [{ coding: [{ system: "http://terminology.hl7.org/CodeSystem/observation-category", code: "vital-signs" }] }];
      if (it.key === "bp") return Object.assign({ resourceType: "Observation", category: cat, code: { coding: [{ system: "http://loinc.org", code: "85354-9", display: "Blood pressure panel" }], text: "Blood pressure" }, effectiveDateTime: when,
        component: [{ code: { coding: [{ system: "http://loinc.org", code: "8480-6", display: "Systolic blood pressure" }], text: "Systolic blood pressure" }, valueQuantity: { value: it.value, unit: "mm[Hg]" } }, { code: { coding: [{ system: "http://loinc.org", code: "8462-4", display: "Diastolic blood pressure" }], text: "Diastolic blood pressure" }, valueQuantity: { value: it.value2, unit: "mm[Hg]" } }] }, base);
      const L = { hr: ["8867-4", "Heart rate"], rr: ["9279-1", "Respiratory rate"], spo2: ["59408-5", "Oxygen saturation"], temp: ["8310-5", "Body temperature"], wt: ["29463-7", "Body weight"], o2flow: ["3151-8", "Oxygen flow rate"], fio2: ["3150-0", "Inhaled oxygen concentration"] }[it.key];
      return Object.assign({ resourceType: "Observation", category: cat, code: { coding: [{ system: "http://loinc.org", code: L[0], display: L[1] }], text: L[1] }, effectiveDateTime: when, valueQuantity: { value: it.value, unit: it.unit } }, base);
    }
    if (it.kind === "med") return { resourceType: "MedicationRequest", id, status: it.held ? "on-hold" : "active", intent: "order", subject: base.subject, meta: base.meta, authoredOn: when, medicationCodeableConcept: { text: it.text } }; // the text already holds dose and directions
    if (it.kind === "procedure") return { resourceType: "Procedure", id, status: "completed", subject: base.subject, meta: base.meta, code: { text: it.label }, performedDateTime: when, note: [{ text: it.text }] };
    if (it.kind === "report") return { resourceType: "DiagnosticReport", id, status: "final", subject: base.subject, meta: base.meta, category: [{ coding: [{ code: "imaging" }] }], code: { text: it.label }, effectiveDateTime: when, issued: when, conclusion: it.text };
    if (it.kind === "condition") return { resourceType: "Condition", id, subject: base.subject, meta: base.meta, category: [{ coding: [{ system: "http://terminology.hl7.org/CodeSystem/condition-category", code: "problem-list-item" }] }], clinicalStatus: { coding: [{ system: "http://terminology.hl7.org/CodeSystem/condition-clinical", code: "active" }] }, code: it.icd ? { coding: [{ system: "http://hl7.org/fhir/sid/icd-10", code: it.icd, display: it.label }], text: it.label } : { text: it.label }, recordedDate: when };
    return null;
  }
  function docResource(text, ctx, docT) {
    const when = new Date(docT || ctx.now).toISOString();
    const b64 = typeof Buffer !== "undefined" ? Buffer.from(text, "utf8").toString("base64") : btoa(String.fromCharCode.apply(null, Array.from(new TextEncoder().encode(text))).replace(/[^\x00-\xff]/g, "?"));
    return { resourceType: "DocumentReference", id: "pdf-doc-" + hash(ctx.fileName + text.length), status: "current", subject: { reference: "Patient/" + ctx.patientId }, meta: tag(ctx.fileName),
      type: { coding: [{ system: "http://loinc.org", code: "34109-9", display: "Note" }], text: "Imported PDF: " + ctx.fileName }, category: [{ coding: [{ system: "http://hl7.org/fhir/us/core/CodeSystem/us-core-documentreference-category", code: "clinical-note" }] }],
      description: "Imported PDF: " + ctx.fileName, date: when, content: [{ attachment: { contentType: "text/plain", data: b64, title: ctx.fileName } }] };
  }

  /* ---------- plain-text summary of one read PDF (rule-based, no AI), for the physician to edit ---------- */
  const SUM_KEY = /^(?:[A-Za-z]+\s+)?(?:diagnos[ie]s|oncologic diagnosis|reason for (?:referral|visit|admission|consult(?:ation)?)|chief complaint|history of present(?:ing)? illness|hpi|interval history|assessment(?: and plan)?|impression(?: and plan)?|plan|recommendations?|summary|conclusions?|findings|discharge diagnos[ie]s|follow[- ]?up|hospital course|course in hospital|clinical course|discharge plan)\b/i;
  const HEADLIKE = /^[A-Z][A-Za-z /&()\-]{2,50}:?$/;
  /* headed sections of a note (Diagnosis, Impression and Plan, Plan, Recommendations…): [{name, body}] */
  function sections(text, max) {
    const lines = String(text || "").split(/\r?\n/).map((l) => l.trim()), out = [], seen = new Set(), cap = max || 900;
    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i]; if (ln.length > 60 || !SUM_KEY.test(ln) || !HEADLIKE.test(ln)) continue;
      const name = ln.replace(/:$/, ""); if (seen.has(name.toLowerCase())) continue;
      const body = []; let n = 0;
      for (let j = i + 1; j < lines.length && n < cap; j++) {
        const b = lines[j]; if (!b) continue;
        if (HEADLIKE.test(b) && b.length <= 50 && !/[.,]$/.test(b)) break; // next heading
        if (/^(?:ai|al) (?:disclaimer|scribe)\b|^(?:disclaimer|electronically signed|additional copies to)\b/i.test(b)) break; // "AI Disclaimer: …" and similar side paragraphs
        if (/^(?:page \d+|report tracking id|if you have received|this printed report|printed (?:by|on))/i.test(b)) continue; // page furniture
        body.push(b); n += b.length;
      }
      if (!body.length) continue;
      seen.add(name.toLowerCase());
      // numbered or bulleted plan items keep their own lines
      let t = body.map((b, i) => (i && /^(?:\d+[.)]|[-•*])\s/.test(b) ? "\n" : i ? " " : "") + b).join("").replace(/[ \t]+/g, " ").trim(); if (n >= cap) t = t.slice(0, cap).replace(/\s\S*$/, "") + " …";
      out.push({ name, body: t });
    }
    return out;
  }
  function summarize(r) {
    const text = String(r.text || ""), lines = text.split(/\r?\n/).map((l) => l.trim()), out = [];
    const field = (re) => { const m = re.exec(text); return m ? m[1].split(/\s{3,}/)[0].trim() : ""; };
    const docType = field(/document (?:type|subject):\s+(.+)/i) || field(/^\s*(?:report|note) type:\s+(.+)/im);
    const when = field(/service date(?:\/time)?:\s+(.+)/i) || (r.docT ? iso(r.docT) : "");
    const by = field(/sign(?:ed)? (?:information|by):\s+(.+)/i) || field(/(?:dictated|author|physician):\s+(.+)/i);
    if (r.typed) out.push(r.fileName || "Typed note");
    else { out.push([docType || "PDF report", when, by].filter(Boolean).join(" | ")); out.push("Source: " + (r.fileName || "PDF") + (r.ocr ? " (read by OCR: check values against the PDF)" : "")); }
    const d = demographics(text);
    if (d.name || d.birthDate || d.phn) out.push("Patient: " + [d.name, d.sex, d.birthDate ? "DOB " + d.birthDate + (d.age != null ? " (" + d.age + " y)" : "") : d.age != null ? d.age + " y" : "", d.phn ? "PHN " + d.phn : ""].filter(Boolean).join(", "));
    sections(text).forEach((x) => out.push("", x.name.toUpperCase(), x.body));
    const items = r.items || [], pick = (k) => items.filter((it) => it.kind === k);
    const meds = pick("med"); if (meds.length) out.push("", "MEDICATIONS MENTIONED", ...meds.map((m) => "- " + m.text.replace(/\s+/g, " ").trim()));
    const labs = pick("lab"), vit = pick("vital");
    if (labs.length || vit.length) out.push("", "LABS / VITALS FOUND",
      ...labs.map((l) => "- " + l.label + " " + (l.text != null ? l.text : (l.cmp || "") + l.value + (l.unit ? " " + l.unit : "")) + (l.flag ? " (" + l.flag + ")" : "") + (l.t ? "  " + iso(l.t) : "")),
      ...vit.map((v) => "- " + v.label + " " + (v.key === "bp" ? v.value + "/" + v.value2 : v.value) + (v.unit ? " " + v.unit : "")));
    const dx = pick("condition"); if (dx.length) out.push("", "DIAGNOSES CODED", ...dx.map((c) => "- " + c.label));
    const rep = pick("report").filter((x) => !out.some((o) => o.length > 40 && x.text && x.text.includes(o.slice(0, 40))));
    if (rep.length) out.push("", "REPORTS", ...rep.map((x) => "- " + x.label + ": " + String(x.text || "").replace(/\s+/g, " ").slice(0, 400)));
    return out.join("\n");
  }

  root.PdfExtract = { layoutLines, structure, cells, demographics, LABS, CONDITIONS, findDate, fromLines, fromText, toResource, docResource, iso, summarize, sections };
  if (typeof module !== "undefined" && module.exports) module.exports = root.PdfExtract;
})(typeof window !== "undefined" ? window : globalThis);
