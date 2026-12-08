/* Peripheral blood smear: findings, detection, differential, work-up (window.SmearRules + module.exports for Node tests). No DOM, no network.
   UNVERIFIED decision support written by Claude: thresholds and wording need checking against local protocols. Labs in SI: Hb g/L, Plt and WBC x10^9/L,
   MCV fL, bilirubin and creatinine umol/L, LDH U/L, haptoglobin g/L. */
(function (root) {
  "use strict";
  var F = function (id, group, label, rx, extra) { var o = { id: id, group: group, label: label, rx: rx }; Object.keys(extra || {}).forEach(function (k) { o[k] = extra[k]; }); return o; };

  var GROUPS = [{ id: "rbc", label: "RBC morphology" }, { id: "wbc", label: "WBC morphology" }, { id: "plt", label: "Platelet morphology" }];
  var FINDINGS = [
    F("schisto", "rbc", "Schistocytes / fragmented RBCs", /schistocyt\w*|fragmented\s+(?:red\s+)?(?:blood\s+)?(?:cells?|rbcs?)|helmet\s+cells?|(?:red\s+cell|rbc)\s+fragment\w*|microangiopathic\s+hemolytic|\bMAHA\b/gi, { urgent: true }),
    F("sphero", "rbc", "Spherocytes", /spherocyt\w*/gi),
    F("bite", "rbc", "Bite / blister cells", /bite\s+cells?|blister\s+cells?|degmacyt\w*|hemighost\w*/gi),
    F("hj", "rbc", "Howell-Jolly bodies", /howell[-\s]?jolly(?:\s+bod\w+)?/gi),
    F("target", "rbc", "Target cells", /target\s+cells?|codocyt\w*/gi),
    F("tear", "rbc", "Teardrop cells (dacrocytes)", /tear[-\s]?drop\s+(?:cells?|forms?)|dacrocyt\w*/gi),
    F("rouleaux", "rbc", "Rouleaux", /rouleaux/gi),
    F("nrbc", "rbc", "Polychromasia / nucleated RBCs", /polychromasi\w*|polychromat\w*|nucleated\s+(?:red\s+(?:blood\s+)?cells?|rbcs?)|\bnRBCs?\b|normoblasts?|erythroblasts?|leuko-?erythroblast\w*/gi),
    F("stipple", "rbc", "Basophilic stippling", /basophilic\s+stippl\w*|punctate\s+basophilia|\bstippled\b/gi),
    F("blasts", "wbc", "Circulating blasts", /(?<![a-z])(?:(?:circulating|peripheral|abnormal)\s+)?(?:myelo|lympho|mono)?blasts?(?![a-z])/gi, { urgent: true }),
    F("toxic", "wbc", "Toxic granulation / Dohle bodies", /toxic\s+granulation|d[oö]hle\s+bod\w+|toxic\s+changes?|toxic\s+vacuol\w*/gi),
    F("hyperseg", "wbc", "Hypersegmented neutrophils", /hyper-?segment\w*/gi),
    F("smudge", "wbc", "Smudge cells", /smudge\s+cells?|basket\s+cells?|gumprecht\w*/gi),
    F("atyp", "wbc", "Atypical lymphocytes", /atypical\s+lymph\w*|reactive\s+lymph\w*|variant\s+lymph\w*|downey\s+cells?/gi),
    F("clump", "plt", "Platelet clumping", /platelet\s+(?:clump\w*|aggregat\w*|satelli\w*)|clumped\s+platelets?|\bplt\s+clump\w*/gi),
    F("giant", "plt", "Giant / large platelets", /giant\s+platelets?|large\s+platelets?|macro-?thrombocyt\w*/gi)
  ];
  var BY = {}; FINDINGS.forEach(function (f) { BY[f.id] = f; });

  /* ---- negation-aware reading of free text (same idea as js/module-deep-links.js) ---- */
  var PRE_NEG = /\b(?:no|not|without|denies|denied|negative for|neg for|absence of|free of|nil|never|no evidence of|no signs? of|no history of|nor|rule[sd]? out|r\/o|to exclude|exclude)\b[^.;:\n]*$/i;
  var POST_NEG = /^[\s,)\]:=-]*(?:(?:was |is |has been |were |now )?(?:ruled out|excluded|negative|neg\b|absent|none|not (?:seen|present|suspected|found|noted|identified)|r\/o'?d)|0\s*(?:%|\/)|nil\b)/i;
  function negated(text, s, e) {
    var b = Math.max(text.lastIndexOf(".", s), text.lastIndexOf(";", s), text.lastIndexOf(":", s), text.lastIndexOf("\n", s), text.lastIndexOf("!", s), text.lastIndexOf("?", s));
    var pre = text.slice(b + 1, s), cut = /\b(?:but|however|although|except|though)\b/ig, m, last = -1;
    while ((m = cut.exec(pre))) last = m.index + m[0].length;
    if (last >= 0) pre = pre.slice(last);
    pre = pre.slice(-70);
    var after = text.slice(e, e + 60), stop = after.search(/[.;\n]/); if (stop >= 0) after = after.slice(0, stop);
    return PRE_NEG.test(pre) || POST_NEG.test(after);
  }
  /* detect(sources) -> { id: { src, text } } ; sources = [{ name, text }] searched in order, first non-negated hit wins */
  function detect(sources) {
    var out = {};
    FINDINGS.forEach(function (f) {
      for (var i = 0; i < sources.length && !out[f.id]; i++) {
        var t = String(sources[i].text || ""), re = new RegExp(f.rx.source, f.rx.flags), m;
        while ((m = re.exec(t))) {
          if (!negated(t, m.index, m.index + m[0].length)) { out[f.id] = { src: sources[i].name, text: t.slice(Math.max(0, m.index - 25), m.index + m[0].length + 25).replace(/\s+/g, " ").trim(), match: m[0] }; break; }
          if (!m[0].length) re.lastIndex++;
        }
      }
    });
    return out;
  }

  /* ---- lab definitions (matched by name on the notebook list and on FHIR display names) ---- */
  var LABS = {
    hb: /^(?:h(?:a)?emoglobin|hgb|hb)\b/i, mcv: /^(?:mcv|mean corpuscular volume)/i, rdw: /^rdw/i, wbc: /^(?:wbc|white (?:blood )?(?:cell|count))/i,
    plt: /^(?:plt|platelets?)\b(?!.*(?:volume|mpv))/i, ldh: /^(?:ldh|lactate dehydrogenase)/i, hapto: /haptoglobin/i,
    tbili: /^(?:t\.?\s?bili|total bili|bilirubin(?:,? total)?$|bilirubin$)/i, dbili: /(?:direct|conjugated)\s+bili|bili\w*,?\s+(?:direct|conjugated)|^d\.?\s?bili/i,
    retic: /^retic/i, cr: /^(?:creatinine|cr)\b(?!.*(?:ratio|clear|kinase|urine))/i, inr: /^inr\b/i
  };
  /* normalise one reading to the SI unit above; retic stays as given with pct flag */
  function norm(id, v, unit) {
    unit = String(unit || ""); v = +v; if (!isFinite(v)) return null;
    if (id === "hb" && (/g\s*\/\s*dl/i.test(unit) || v < 25)) return v * 10;
    if (id === "cr" && (/mg\s*\/\s*dl/i.test(unit) || (v < 15 && !/umol|µmol|mcmol/i.test(unit)))) return v * 88.4;
    if ((id === "tbili" || id === "dbili") && (/mg\s*\/\s*dl/i.test(unit) || (v < 4 && !/umol|µmol|mcmol/i.test(unit)))) return v * 17.1;
    if (id === "hapto" && (/mg\s*\/\s*dl/i.test(unit) || v > 8)) return v / 100;
    return v;
  }

  /* ---- findings + labs -> differential, alerts, work-up ---- */
  var TXT = function (a) { return a.filter(Boolean); };
  function derive(labs) {
    var d = { ibili: null, hemolysis: [], reticPct: false };
    if (labs.tbili != null) d.ibili = Math.max(0, labs.tbili - (labs.dbili != null ? labs.dbili : 0));
    if (labs.ldh != null && labs.ldh > 250) d.hemolysis.push("LDH " + labs.ldh);
    if (labs.hapto != null && labs.hapto < 0.3) d.hemolysis.push("haptoglobin " + labs.hapto);
    if (d.ibili != null && d.ibili > 17) d.hemolysis.push("indirect bilirubin " + Math.round(d.ibili));
    if (labs.retic != null && (labs.reticPct ? labs.retic > 2.5 : labs.retic > 100)) d.hemolysis.push("reticulocytes " + labs.retic + (labs.reticPct ? "%" : ""));
    return d;
  }

  /* PLASMIC score (Bendapudi, Lancet Haematol 2017). Platelets < 30, hemolysis, no active cancer, no transplant, MCV < 90, INR < 1.5, creatinine < 176.8 umol/L.
     Not applicable unless microangiopathic hemolysis with thrombocytopenia is already suspected. Missing items score 0 and are listed. */
  function plasmic(labs, flags) {
    var d = derive(labs), missing = [], pts = 0, items = [];
    var add = function (name, have, ok) { if (have == null) { missing.push(name); items.push({ name: name, pts: 0, known: false }); } else { if (ok) pts++; items.push({ name: name, pts: ok ? 1 : 0, known: true }); } };
    add("platelets under 30", labs.plt, labs.plt != null && labs.plt < 30);
    var hemoKnown = labs.ldh != null || labs.hapto != null || d.ibili != null || labs.retic != null;
    add("hemolysis", hemoKnown ? 1 : null, d.hemolysis.some(function (h) { return /^(?:reticulocytes|haptoglobin|indirect)/.test(h); }));
    add("no active cancer", flags && flags.cancer != null ? 1 : null, flags && flags.cancer === false);
    add("no transplant", flags && flags.transplant != null ? 1 : null, flags && flags.transplant === false);
    add("MCV under 90", labs.mcv, labs.mcv != null && labs.mcv < 90);
    add("INR under 1.5", labs.inr, labs.inr != null && labs.inr < 1.5);
    add("creatinine under 176.8", labs.cr, labs.cr != null && labs.cr < 176.8);
    return { score: pts, of: 7, missing: missing, items: items, tier: pts >= 6 ? "high" : pts === 5 ? "intermediate" : "low" };
  }

  var D = function (rank, title, why) { return { rank: rank, title: title, why: why }; };
  function analyse(sel, labs, flags, opts) {
    sel = sel || {}; labs = labs || {}; flags = flags || {}; opts = opts || {};
    var plt = labs.plt, thrombo = plt != null && plt < 150, d = derive(labs);
    var alerts = [], ddx = [], work = [], links = [], seen = {};
    var link = function (tool, label) { if (!seen[tool]) { seen[tool] = 1; links.push({ tool: tool, label: label }); } };
    var any = Object.keys(sel).some(function (k) { return sel[k]; });
    var out = { alerts: alerts, ddx: ddx, work: work, links: links, plasmic: null, derived: d, any: any, summary: [] };
    if (!any) return out;
    FINDINGS.forEach(function (f) { if (sel[f.id]) out.summary.push(f.label.replace(/\s*\/.*$/, "").replace(/\s*\(.*\)/, "").toLowerCase()); });
    var addW = function (arr) { arr.forEach(function (w) { if (work.indexOf(w) < 0) work.push(w); }); };
    var renal = labs.cr != null && labs.cr > 130;

    /* ---- urgent: microangiopathy ---- */
    if (sel.schisto && thrombo) {
      var pl = plasmic(labs, flags); out.plasmic = pl;
      alerts.push({ level: "urgent", id: "tma", title: "Schistocytes with platelets " + plt + ": assume TMA (TTP / HUS) until proven otherwise",
        text: "Urgent hematology consult now. Send ADAMTS13 activity and inhibitor before any plasma. Do not transfuse platelets unless life-threatening bleeding. PLASMIC " + pl.score + "/7 " + pl.tier + (pl.missing.length ? ", missing: " + pl.missing.join(", ") : "") + (pl.tier === "high" ? ". High score: hematology usually starts plasma exchange and steroids without waiting for ADAMTS13." : ".") });
      ddx.push(D(100, "Thrombotic microangiopathy: TTP, STEC-HUS, complement HUS", "Schistocytes plus platelets " + plt + (renal ? " with raised creatinine " + Math.round(labs.cr) + ": renal involvement favors HUS / aHUS but does not exclude TTP" : "")));
      ddx.push(D(88, "DIC", "Check INR, aPTT, fibrinogen, D-dimer; sepsis, malignancy, obstetric causes"));
      ddx.push(D(80, "Malignant hypertension, scleroderma renal crisis, HELLP / pre-eclampsia", "Blood pressure and pregnancy status"));
      ddx.push(D(74, "Drug-induced TMA", "Quinine, gemcitabine, calcineurin inhibitors, clopidogrel, VEGF inhibitors; heparin if platelets fell on heparin (HIT)"));
      ddx.push(D(66, "Evans syndrome / AIHA with ITP", "Positive DAT; schistocytes are usually few"));
      addW(["ADAMTS13 activity and inhibitor before plasma or transfusion", "Urgent hematology consult today", "DAT (Coombs), LDH, haptoglobin, reticulocytes, bilirubin with direct fraction",
        "INR, aPTT, fibrinogen, D-dimer", "Creatinine, urinalysis, urine protein", "Troponin and ECG (cardiac involvement carries a worse prognosis)", "HIV, hepatitis B and C, pregnancy test",
        "Stool Shiga toxin or culture if diarrhea", "Review drugs started in the last 2 weeks", "Repeat CBC and smear every 12 to 24 h; daily LDH", "No platelet transfusion unless life-threatening bleeding"]);
      if (renal) addW(["Complement studies (C3, C4, factor H) if ADAMTS13 activity is above 10%", "Nephrology early"]);
      link("rbc", "Red cell transfusion thresholds");
    } else if (sel.schisto) {
      alerts.push({ level: "action", id: "schisto-plt", title: plt == null ? "Schistocytes: platelet count not found" : "Schistocytes with platelets " + plt + " (not under 150)",
        text: plt == null ? "Enter or fetch the platelet count. Under 150 with schistocytes is TMA until proven otherwise (urgent hematology, ADAMTS13)." : "Look for DIC, mechanical valve or ECMO hemolysis, malignant hypertension, early TMA. Repeat CBC and smear within 12 to 24 h; call hematology if platelets are falling." });
      ddx.push(D(plt == null ? 95 : 70, "Microangiopathic hemolysis (TMA, DIC)", plt == null ? "Platelets needed to decide urgency" : "Platelets not yet low; trend them"));
      ddx.push(D(62, "Mechanical hemolysis", "Mechanical valve, ECMO, LVAD, dialysis circuit"));
      addW(["Repeat CBC and smear in 12 to 24 h", "LDH, haptoglobin, reticulocytes, bilirubin, DAT", "INR, aPTT, fibrinogen, D-dimer"]);
      if (plt == null) addW(["Platelet count now (ADAMTS13 and hematology call if under 150)"]);
      link("rbc", "Red cell transfusion thresholds");
    }

    /* ---- urgent: blasts ---- */
    if (sel.blasts) {
      alerts.push({ level: "urgent", id: "blasts", title: "Circulating blasts: acute leukemia / blast crisis until proven otherwise",
        text: "Urgent hematology consult now; same-day flow cytometry on peripheral blood. Send tumor lysis labs and coagulation screen (APL can present with DIC). " + (labs.wbc != null && labs.wbc > 100 ? "WBC " + labs.wbc + ": leukostasis risk, call hematology immediately and avoid red cell transfusion unless needed. " : "") + "Check G6PD before any rasburicase." });
      ddx.push(D(99, "Acute leukemia: AML (including APL), ALL", "Blasts on the film" + (labs.wbc != null ? ", WBC " + labs.wbc : "")));
      ddx.push(D(78, "Blast crisis of CML or transformation of MDS / MPN", "Known myeloid neoplasm or splenomegaly"));
      ddx.push(D(55, "Leukemoid reaction or marrow recovery", "Less likely when true blasts are reported; confirm with hematopathology"));
      addW(["Urgent hematology consult today", "Peripheral blood flow cytometry and manual differential", "Potassium, phosphate, calcium, uric acid, LDH, creatinine now and every 6 to 8 h",
        "INR, aPTT, fibrinogen, D-dimer", "Type and screen, blood cultures if febrile and treat as febrile neutropenia", "IV hydration, hold nephrotoxins", "G6PD before rasburicase"]);
      link("g6pd", "G6PD check before rasburicase"); link("rbc", "Red cell transfusion thresholds");
    }

    /* ---- platelet clumping ---- */
    if (sel.clump) {
      alerts.push({ level: "action", id: "clump", title: "Platelet clumping: the platelet count may be falsely low",
        text: "Redraw in a citrate (blue top) tube and ask the lab for a manual smear count. Do not transfuse platelets or work up thrombocytopenia on the EDTA count alone." });
      ddx.push(D(plt != null && plt < 150 ? 90 : 60, "EDTA-dependent pseudothrombocytopenia", "Clumping on the film; count falls in EDTA tubes"));
      addW(["Redraw platelet count in a citrate tube", "Manual platelet estimate on the film"]);
    }

    /* ---- red cell findings ---- */
    if (sel.sphero) {
      ddx.push(D(d.hemolysis.length ? 85 : 72, "Autoimmune hemolytic anemia (warm AIHA)", d.hemolysis.length ? "Spherocytes with " + d.hemolysis.join(", ") : "Spherocytes: DAT first"));
      ddx.push(D(58, "Hereditary spherocytosis", "Lifelong, family history, high MCHC, gallstones"));
      ddx.push(D(54, "Delayed hemolytic transfusion reaction", "Transfusion in the last 3 to 14 days"));
      ddx.push(D(40, "Clostridial sepsis, burns, snake or spider venom", "Rare causes with acute spherocytic hemolysis"));
      addW(["DAT (Coombs), LDH, haptoglobin, reticulocytes, bilirubin", "Ask the blood bank about recent transfusion", "Folic acid if hemolysis is ongoing"]);
    }
    if (sel.bite) {
      ddx.push(D(78, "G6PD deficiency or oxidant hemolysis", "Bite and blister cells follow an oxidant trigger: dapsone, primaquine, rasburicase, nitrofurantoin, infection, fava beans"));
      ddx.push(D(48, "Unstable hemoglobin", "Heinz body prep if G6PD is normal"));
      addW(["Hold oxidant drugs now", "G6PD level (may read falsely normal during acute hemolysis, repeat in 2 to 3 months)", "Heinz body stain"]);
      link("g6pd", "G6PD check");
    }
    if (sel.hj) {
      ddx.push(D(76, "Functional or anatomic asplenia", "Howell-Jolly bodies mean the spleen is not clearing red cells"));
      ddx.push(D(60, "Sickle cell disease, celiac disease, splenic infarct or infiltration", "Common causes of hyposplenism"));
      ddx.push(D(40, "Megaloblastic anemia or MDS", "Less specific"));
      addW(["Ask about splenectomy, sickle cell disease, celiac disease, cirrhosis, splenic imaging", "Treat as asplenic until proven otherwise: fever is an emergency, vaccines, standby antibiotic", "Ultrasound or CT of the spleen"]);
      link("asplenia", "Asplenia: OPSI, vaccines, prophylaxis");
    }
    if (sel.target) {
      ddx.push(D(52, "Liver disease or cholestasis", "Target cells with abnormal liver tests"));
      ddx.push(D(50, "Iron deficiency or thalassemia", "Low MCV, ferritin and iron studies, hemoglobin electrophoresis"));
      ddx.push(D(40, "Hemoglobinopathy (HbC, HbS) or post-splenectomy", "Hemoglobin electrophoresis"));
      addW(["Ferritin, iron, TIBC", "Liver panel", "Hemoglobin electrophoresis if microcytic with a normal ferritin"]);
    }
    if (sel.tear) {
      ddx.push(D(sel.nrbc ? 84 : 58, sel.nrbc ? "Leukoerythroblastic picture: marrow infiltration or fibrosis" : "Myelofibrosis, marrow infiltration or thalassemia", sel.nrbc ? "Teardrop cells with nucleated RBCs: metastatic cancer, myelofibrosis, granulomatous infection, MDS" : "Teardrop cells alone are nonspecific"));
      addW(["Hematology review of the film", "LDH, ALP, calcium, PSA or imaging for marrow infiltration if leukoerythroblastic", "B12 and folate", "Bone marrow biopsy via hematology"]);
    }
    if (sel.rouleaux) {
      ddx.push(D(62, "Paraprotein: multiple myeloma, MGUS, Waldenstrom", "Rouleaux with high ESR, anemia, raised creatinine or calcium"));
      ddx.push(D(48, "Inflammation, infection or pregnancy", "High fibrinogen or globulins"));
      addW(["SPEP with immunofixation and serum free light chains", "Calcium, creatinine, albumin and globulin gap, ESR or CRP", "Urine protein electrophoresis"]);
    }
    if (sel.nrbc && !sel.tear) {
      ddx.push(D(56, "Brisk marrow response: hemolysis or hemorrhage", "Polychromasia and reticulocytes" + (labs.retic != null ? ", reticulocytes " + labs.retic + (labs.reticPct ? "%" : "") : "")));
      ddx.push(D(52, "Marrow stress: hypoxia, sepsis, marrow infiltration", "Nucleated RBCs in an adult are a bad sign in a sick patient"));
      addW(["Reticulocyte count, LDH, haptoglobin, DAT", "Look for bleeding or hemolysis"]);
    }
    if (sel.stipple) {
      ddx.push(D(58, "Lead poisoning", "Basophilic stippling with microcytic anemia and abdominal pain or neuropathy"));
      ddx.push(D(50, "Thalassemia, MDS, alcohol or other heavy metals", "Marrow dyspoiesis"));
      addW(["Blood lead level", "Occupational and home exposure history"]);
    }

    /* ---- white cell and platelet findings ---- */
    if (sel.toxic) { ddx.push(D(54, "Bacterial infection or sepsis", "Toxic granulation and Dohle bodies; G-CSF and inflammation also cause them")); addW(["Look for a source, cultures and lactate if unwell"]); }
    if (sel.hyperseg) { ddx.push(D(60, "B12 or folate deficiency", "Hypersegmented neutrophils, often with a high MCV" + (labs.mcv != null ? " (MCV " + labs.mcv + ")" : ""))); ddx.push(D(42, "MDS, hydroxyurea, methotrexate, renal failure", "Other causes")); addW(["B12, folate, methylmalonic acid if borderline", "TSH, reticulocytes, drug review"]); }
    if (sel.smudge) { ddx.push(D(70, "Chronic lymphocytic leukemia", "Smudge cells with lymphocytosis")); ddx.push(D(36, "Artifact from slide preparation", "Few smudge cells with a normal lymphocyte count")); addW(["Peripheral blood flow cytometry via hematology", "Manual differential"]); }
    if (sel.atyp) { ddx.push(D(62, "Viral infection: EBV, CMV, HIV, acute hepatitis", "Atypical lymphocytes")); ddx.push(D(45, "Drug reaction (DRESS) or pertussis", "Check eosinophils, liver tests, drug list")); ddx.push(D(34, "Lymphoproliferative disorder", "If atypical cells persist or counts climb")); addW(["EBV and CMV serology, HIV test", "Liver tests and eosinophil count", "Repeat smear in 1 to 2 weeks if persistent"]); }
    if (sel.giant) { ddx.push(D(52, "Immune thrombocytopenia or marrow recovery", "Large platelets with low count and young platelets")); ddx.push(D(44, "MPN, MDS or inherited macrothrombocytopenia", "MYH9-related, Bernard-Soulier")); addW(["Immature platelet fraction if available", "Review old counts for lifelong thrombocytopenia"]); }

    /* ---- hemolysis labs and cross-link to RBC thresholds ---- */
    if (d.hemolysis.length >= 2) alerts.push({ level: "info", id: "hemolysis", title: "Labs support hemolysis", text: d.hemolysis.join(", ") });
    if ((labs.hb != null && labs.hb < 100) || sel.sphero || sel.bite) link("rbc", "Red cell transfusion thresholds");
    ddx.sort(function (a, b) { return b.rank - a.rank; });
    var seenT = {}; out.ddx = ddx.filter(function (x) { if (seenT[x.title]) return false; seenT[x.title] = 1; return true; });
    out.alerts = alerts.sort(function (a, b) { return (a.level === "urgent" ? 0 : a.level === "action" ? 1 : 2) - (b.level === "urgent" ? 0 : b.level === "action" ? 1 : 2); });
    return out;
  }

  /* Plain bullets for today's Daily note. No "Treat:" prefix, no parentheses (js/nb-bridge.js cleans again on insert). */
  function bullets(res, labs) {
    labs = labs || {}; var out = [];
    if (!res || !res.any) return out;
    out.push("Peripheral smear: " + res.summary.join(", ") + (labs.plt != null ? ", platelets " + labs.plt : "") + (labs.hb != null ? ", Hb " + Math.round(labs.hb) : ""));
    res.alerts.forEach(function (a) { if (a.level !== "info") out.push(a.title.replace(/\s*\([^)]*\)/g, "")); });
    if (res.plasmic) out.push("PLASMIC " + res.plasmic.score + " of 7, " + res.plasmic.tier + " risk" + (res.plasmic.missing.length ? ", missing " + res.plasmic.missing.join(", ") : ""));
    res.ddx.slice(0, 4).forEach(function (x, i) { if (i === 0 || x.rank >= 70) out.push("Differential: " + x.title.replace(/\s*\([^)]*\)/g, "")); });
    res.work.slice(0, 12).forEach(function (w) { out.push(w.replace(/\s*\([^)]*\)/g, "")); });
    return out.map(function (s) { return s.replace(/^\s*treat(?:ment)?\s*:\s*/i, ""); });
  }

  /* Notebook side (no smear tab open): the same auto-selection and plan lines the tab builds from the notebook patient.
     NB = js/nb-bridge.js, p = notebook patient, choice = the tab's saved ticks ({id:"on"|"off"}, localStorage "smear-sel-v1:nb-<id>").
     -> { any, bullets[] }; any = a smear finding is in the problem list / admission note / PMHx / lab comments, or ticked in the tab. Same wording as the tab (bullets()). */
  var ADM = { hb: /\b(?:Hgb|Hb|hemoglobin)\s*[:=]?\s*(\d{1,3}(?:\.\d)?)/i, mcv: /\bMCV\s*[:=]?\s*(\d{2,3}(?:\.\d)?)/i, rdw: /\bRDW\s*[:=]?\s*(\d{1,2}(?:\.\d)?)/i, wbc: /\bWBC\s*[:=]?\s*(\d{1,3}(?:\.\d)?)/i,
    plt: /\b(?:Plt|platelets?)\s*[:=]?\s*(\d{1,3})\b/i, ldh: /\bLDH\s*[:=]?\s*(\d{2,4})/i, hapto: /\bhaptoglobin\s*[:=]?\s*(<?\d+(?:\.\d+)?)/i, tbili: /\b(?:total )?bili(?:rubin)?\s*[:=]?\s*(\d{1,3}(?:\.\d)?)/i,
    dbili: /\bdirect bili(?:rubin)?\s*[:=]?\s*(\d{1,3}(?:\.\d)?)/i, retic: /\bretic\w*\s*[:=]?\s*(\d{1,3}(?:\.\d+)?)/i, cr: /\b(?:Cr|creatinine)\s*[:=]?\s*(\d{1,4}(?:\.\d+)?)/i, inr: /\bINR\s*[:=]?\s*(\d(?:\.\d+)?)/i };
  function fromNotebook(NB, p, choice) {
    choice = choice || {}; var ctx = NB.contextOf(p), c = ctx.sec;
    var lt = ctx.labs.map(function (l) { return [l.name, l.value, l.comment, l.note, l.text, l.flag].filter(Boolean).join(" "); }).join("\n");
    var auto = detect([{ name: "lab comment (notebook)", text: lt }, { name: "problem list", text: c.probs }, { name: "admission note", text: c.adm }, { name: "PMHx", text: c.pmhx }]);
    var sel = {}, any = false; FINDINGS.forEach(function (f) { var ch = choice[f.id], on = ch === "on" || (ch !== "off" && !!auto[f.id]); sel[f.id] = on; if (on) any = true; });
    if (!any) return { any: false, bullets: [] };
    var labs = {}; Object.keys(LABS).forEach(function (k) {
      var r = NB.lab(ctx, LABS[k], ADM[k] || null); if (!r) return;
      var x = norm(k, r.v, r.unit); if (k === "hapto" && /^</.test(String((ADM.hapto.exec(c.adm) || [])[1] || ""))) x = 0.05; labs[k] = Math.round(x * 100) / 100; if (k === "retic") labs.reticPct = /%/.test(r.unit) || r.v < 15;
    });
    var tx = c.probs + "\n" + c.pmhx, has = function (rx) { var m = new RegExp(rx, "i").exec(tx); return !!m && !negated(tx, m.index, m.index + m[0].length); };
    var res = analyse(sel, labs, { cancer: has("\\b(?:cancer|carcinoma|malignan\\w*|lymphoma|leuk[a]?emia|myeloma|metasta\\w*|adenocarcinoma|sarcoma)\\b"), transplant: has("\\b(?:transplant\\w*)\\b") });
    return { any: !!res.any, bullets: NB.bullets(bullets(res, labs)) };
  }

  var api = { fromNotebook: fromNotebook, FINDINGS: FINDINGS, GROUPS: GROUPS, BY: BY, LABS: LABS, detect: detect, negated: negated, norm: norm, derive: derive, plasmic: plasmic, analyse: analyse, bullets: bullets, TXT: TXT };
  root.SmearRules = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
