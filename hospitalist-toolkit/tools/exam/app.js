/* Physical Exam – click-to-document SMART on FHIR app (Cerner)
 * Each system has elements; each element has one normal phrase and a list of
 * abnormal phrases. Clicking builds a note to paste into PowerChart.
 */

// ---------------------------------------------------------------- exam content
const SYSTEMS = [
  { id: "gen", name: "General", els: [
    { id: "app", label: "Appearance", n: "well-appearing, in no acute distress",
      a: ["unwell-appearing", "in mild distress", "in moderate distress", "in severe distress",
          "diaphoretic", "pale", "cachectic", "frail", "obese", "in pain at rest"] },
    { id: "ms", label: "Mental status", n: "alert and oriented x3",
      a: ["oriented to person and place only", "oriented to person only", "disoriented",
          "drowsy but rousable to voice", "rousable to pain only", "unresponsive",
          "inattentive (CAM positive)", "agitated", "hypoactive and withdrawn"] },
    { id: "hyd", label: "Hydration", n: "mucous membranes moist",
      a: ["dry mucous membranes", "reduced skin turgor", "appears volume overloaded"] },
  ]},
  { id: "heent", name: "HEENT / Neck", els: [
    { id: "eyes", label: "Eyes", n: "pupils equal and reactive, sclerae anicteric, no conjunctival pallor",
      a: ["scleral icterus", "conjunctival pallor", "anisocoria", "pupils sluggish",
          "pinpoint pupils", "periorbital edema", "conjunctival injection"] },
    { id: "oro", label: "Mouth / throat", n: "oropharynx clear",
      a: ["oral thrush", "poor dentition", "dental abscess", "tonsillar exudate",
          "tongue laceration", "mucositis", "dry tongue"] },
    { id: "neck", label: "Neck", n: "neck supple, no lymphadenopathy",
      a: ["cervical lymphadenopathy", "supraclavicular lymphadenopathy", "meningismus",
          "neck stiffness", "thyromegaly", "thyroid nodule", "tracheal deviation"] },
  ]},
  { id: "cvs", name: "Cardiovascular", els: [
    { id: "rhy", label: "Rate / rhythm", n: "regular rate and rhythm",
      a: ["irregularly irregular", "tachycardic", "bradycardic", "regularly irregular"] },
    { id: "hs", label: "Heart sounds", n: "normal S1 S2, no murmurs, rubs or gallops",
      a: ["systolic ejection murmur at RUSB", "holosystolic murmur at apex", "diastolic murmur",
          "new murmur", "S3 present", "S4 present", "pericardial rub", "muffled heart sounds",
          "mechanical valve click"] },
    { id: "jvp", label: "JVP", n: "JVP not elevated",
      a: ["JVP elevated", "JVP elevated to angle of jaw", "positive abdominojugular reflux",
          "JVP not seen", "Kussmaul sign"] },
    { id: "ed", label: "Edema", n: "no peripheral edema",
      a: ["trace pedal edema", "1+ pitting edema to ankles", "2+ pitting edema to mid-shin",
          "3+ pitting edema to knees", "pitting edema to thighs", "sacral edema",
          "asymmetric leg swelling L > R", "asymmetric leg swelling R > L"] },
    { id: "perf", label: "Perfusion", n: "extremities warm and well perfused, capillary refill < 2 s",
      a: ["cool peripheries", "mottled knees", "capillary refill > 3 s",
          "diminished pedal pulses", "absent pedal pulses", "radial-radial delay"] },
  ]},
  { id: "resp", name: "Respiratory", els: [
    { id: "wob", label: "Work of breathing", n: "no increased work of breathing, speaking in full sentences",
      a: ["tachypneic", "accessory muscle use", "speaking in short phrases", "speaking in single words",
          "pursed-lip breathing", "paradoxical breathing", "stridor", "on nasal prongs",
          "on high-flow nasal cannula", "on BiPAP"] },
    { id: "ae", label: "Air entry", n: "good air entry bilaterally",
      a: ["reduced air entry right base", "reduced air entry left base",
          "reduced air entry bilateral bases", "silent chest", "absent breath sounds right",
          "absent breath sounds left"] },
    { id: "bs", label: "Added sounds", n: "vesicular breath sounds, no crackles or wheeze",
      a: ["bibasilar crackles", "right basal crackles", "left basal crackles",
          "crackles to mid-zones", "diffuse expiratory wheeze", "polyphonic wheeze",
          "bronchial breathing right base", "bronchial breathing left base",
          "prolonged expiratory phase", "coarse crackles that clear with cough"] },
    { id: "perc", label: "Percussion", n: "resonant to percussion",
      a: ["dull to percussion right base", "dull to percussion left base", "hyperresonant"] },
  ]},
  { id: "abdo", name: "Abdomen", els: [
    { id: "insp", label: "Inspection", n: "abdomen soft and non-distended",
      a: ["distended", "tense", "obese", "surgical scars", "caput medusae", "ostomy present",
          "PEG tube in situ"] },
    { id: "tend", label: "Tenderness", n: "non-tender, no guarding or rebound",
      a: ["RUQ tenderness", "epigastric tenderness", "LUQ tenderness", "RLQ tenderness",
          "LLQ tenderness", "suprapubic tenderness", "diffuse tenderness", "voluntary guarding",
          "involuntary guarding", "rebound tenderness", "Murphy sign positive",
          "right CVA tenderness", "left CVA tenderness"] },
    { id: "org", label: "Organs / masses", n: "no hepatosplenomegaly or masses",
      a: ["hepatomegaly", "splenomegaly", "palpable mass", "shifting dullness", "fluid wave",
          "palpable bladder", "reducible hernia", "irreducible hernia"] },
    { id: "bow", label: "Bowel sounds", n: "normal bowel sounds",
      a: ["hypoactive bowel sounds", "absent bowel sounds", "hyperactive bowel sounds",
          "tinkling bowel sounds"] },
    { id: "pr", label: "DRE (if done)", tip: "dre", n: "DRE: normal tone, brown stool, no melena or blood",
      a: ["DRE: melena", "DRE: bright red blood", "DRE: fecal impaction", "DRE: reduced tone",
          "DRE: enlarged prostate"] },
  ]},
  { id: "lines", name: "Lines / devices", els: [
    { id: "iv", label: "IV sites", n: "IV site clean, no erythema or tenderness",
      a: ["IV site erythematous", "IV site tender with cord (phlebitis)", "PICC site clean",
          "PICC site erythematous", "central line site clean", "central line site erythematous"] },
    { id: "dev", label: "Other devices", n: "no urinary catheter",
      a: ["urinary catheter in situ", "drain in situ", "chest tube in situ", "NG tube in situ",
          "telemetry on", "nephrostomy tube in situ"] },
  ]},
  { id: "skin", name: "Skin / wounds", els: [
    { id: "sk", label: "Skin", n: "warm and dry, no rashes",
      a: ["jaundice", "pallor", "cyanosis", "petechiae", "purpura", "ecchymoses",
          "maculopapular rash", "urticaria", "spider angiomata", "palmar erythema",
          "cellulitis of lower leg", "skin tears"] },
    { id: "pi", label: "Pressure areas", n: "no pressure injuries",
      a: ["sacral pressure injury stage 1", "sacral pressure injury stage 2",
          "sacral pressure injury stage 3–4", "heel pressure injury", "unstageable pressure injury",
          "deep tissue injury"] },
    { id: "wd", label: "Wounds", n: "no wounds",
      a: ["surgical wound clean, dry and intact", "wound erythema", "wound discharge",
          "wound dehiscence", "venous ulcer", "arterial ulcer", "diabetic foot ulcer"] },
  ]},
  { id: "msk", name: "Musculoskeletal", els: [
    { id: "jt", label: "Joints", n: "no joint swelling, effusion or tenderness",
      a: ["knee effusion", "hot swollen joint", "gouty tophi", "synovitis of hands",
          "reduced range of motion", "joint deformity"] },
    { id: "limb", label: "Limbs / hip", n: "no limb deformity",
      a: ["right leg shortened and externally rotated", "left leg shortened and externally rotated",
          "pain on hip movement", "calf tenderness", "compartments soft",
          "distal neurovascular status intact", "post-op dressing clean and dry"] },
    { id: "sp", label: "Spine", n: "no spinal tenderness",
      a: ["midline spinal tenderness", "paraspinal tenderness", "kyphosis"] },
  ]},
  { id: "neuro", name: "Neurological", els: [
    { id: "gcs", label: "Level", n: "GCS 15",
      a: ["GCS 13–14", "GCS 9–12", "GCS ≤ 8"] },
    { id: "spch", label: "Speech", n: "speech fluent, no dysarthria or aphasia",
      a: ["dysarthria", "expressive aphasia", "receptive aphasia", "word-finding difficulty"] },
    { id: "cn", label: "Cranial nerves", hideIf: "cn", n: "cranial nerves II–XII grossly intact",
      a: ["left facial droop", "right facial droop", "gaze deviation", "visual field defect",
          "nystagmus", "diplopia", "tongue deviation"] },
    { id: "mot", label: "Motor", n: "power 5/5 in all limbs, normal tone",
      a: ["left hemiparesis", "right hemiparesis", "proximal weakness", "bilateral leg weakness",
          "pronator drift", "increased tone", "cogwheel rigidity", "generalized weakness"] },
    { id: "sens", label: "Sensation", n: "sensation grossly intact",
      a: ["reduced sensation left side", "reduced sensation right side",
          "stocking distribution sensory loss", "sensory level"] },
    { id: "refl", label: "Reflexes", n: "reflexes symmetric, plantars downgoing",
      a: ["hyperreflexia", "hyporeflexia", "upgoing plantar left", "upgoing plantar right", "clonus"] },
    { id: "coord", label: "Coordination / gait", hideIf: "cereb", n: "no dysmetria, gait not assessed",
      a: ["gait normal", "dysmetria", "ataxic gait", "shuffling gait", "unable to assess gait",
          "asterixis", "rest tremor", "action tremor", "myoclonus"] },
  ]},
  { id: "cn", name: "Cranial nerves", labelled: true, els: [
    { id: "cn1", label: "CN I (smell)", n: "not tested",
      a: ["smell intact", "anosmia", "reduced smell"] },
    { id: "cn2a", label: "CN II acuity", n: "visual acuity grossly normal",
      a: ["reduced acuity left eye", "reduced acuity right eye", "blind left eye", "blind right eye"] },
    { id: "cn2f", label: "CN II fields", n: "visual fields full to confrontation",
      a: ["left homonymous hemianopia", "right homonymous hemianopia", "left upper quadrantanopia", "right upper quadrantanopia",
          "left lower quadrantanopia", "right lower quadrantanopia", "bitemporal hemianopia", "monocular field loss", "visual neglect"] },
    { id: "cn2p", label: "CN II/III pupils", n: "pupils equal, round and reactive to light, no RAPD",
      a: ["left pupil larger", "right pupil larger", "left pupil unreactive", "right pupil unreactive", "left RAPD", "right RAPD",
          "pinpoint pupils", "Horner syndrome left (ptosis, miosis)", "Horner syndrome right (ptosis, miosis)"] },
    { id: "fundi", label: "Fundi", n: "not examined",
      a: ["fundi normal, discs sharp", "papilledema", "optic disc pallor", "retinal hemorrhages", "unable to visualize"] },
    { id: "cn346", label: "CN III, IV, VI (eye movements)", n: "extraocular movements full, no diplopia, no ptosis",
      a: ["left ptosis", "right ptosis", "left CN III palsy (down and out)", "right CN III palsy (down and out)",
          "left CN IV palsy", "right CN IV palsy", "left CN VI palsy (cannot abduct)", "right CN VI palsy (cannot abduct)",
          "left INO", "right INO", "horizontal gaze palsy to left", "horizontal gaze palsy to right", "vertical gaze palsy",
          "gaze deviation to left", "gaze deviation to right", "diplopia on lateral gaze", "fatigable ptosis"] },
    { id: "nys", label: "Nystagmus", n: "no nystagmus",
      a: ["horizontal nystagmus beating left", "horizontal nystagmus beating right", "direction-changing nystagmus",
          "gaze-evoked nystagmus", "vertical nystagmus", "torsional nystagmus", "end-gaze nystagmus (physiological)"] },
    { id: "cn5", label: "CN V (trigeminal)", n: "facial sensation intact V1–V3 bilaterally, jaw strength normal",
      a: ["reduced sensation left V1", "reduced sensation left V2", "reduced sensation left V3", "reduced sensation right V1",
          "reduced sensation right V2", "reduced sensation right V3", "reduced sensation whole left face", "reduced sensation whole right face",
          "absent left corneal reflex", "absent right corneal reflex", "jaw deviates on opening", "brisk jaw jerk"] },
    { id: "cn7", label: "CN VII (facial)", n: "face symmetric, normal forehead and lower face strength",
      a: ["left lower facial weakness, forehead spared (UMN)", "right lower facial weakness, forehead spared (UMN)",
          "left facial weakness including forehead (LMN)", "right facial weakness including forehead (LMN)",
          "bilateral facial weakness", "unable to close left eye", "unable to close right eye"] },
    { id: "cn8", label: "CN VIII (hearing)", n: "hearing grossly intact to finger rub bilaterally",
      a: ["reduced hearing left", "reduced hearing right", "Weber lateralizes left", "Weber lateralizes right",
          "Rinne bone > air left", "Rinne bone > air right"] },
    { id: "cn910", label: "CN IX, X (palate, swallow)", n: "palate elevates symmetrically, uvula midline",
      a: ["uvula deviates to left", "uvula deviates to right", "reduced palatal elevation", "absent gag reflex",
          "hoarse voice", "nasal speech", "wet voice / cough with water swallow", "bovine cough"] },
    { id: "cn11", label: "CN XI (accessory)", n: "shoulder shrug and head turn strength normal",
      a: ["weak shoulder shrug left", "weak shoulder shrug right", "weak head turn to left", "weak head turn to right", "weak neck flexion"] },
    { id: "cn12", label: "CN XII (hypoglossal)", n: "tongue midline, no atrophy or fasciculations",
      a: ["tongue deviates to left", "tongue deviates to right", "tongue fasciculations", "tongue atrophy", "slow tongue movements"] },
  ]},
  { id: "cereb", name: "Cerebellar", labelled: true, els: [
    { id: "fn", label: "Finger-nose", n: "no dysmetria or intention tremor",
      a: ["dysmetria left", "dysmetria right", "dysmetria bilateral", "intention tremor left", "intention tremor right",
          "past-pointing", "limited by weakness"] },
    { id: "hs", label: "Heel-shin", n: "smooth and accurate bilaterally",
      a: ["ataxic left", "ataxic right", "ataxic bilateral", "limited by weakness", "unable to perform"] },
    { id: "rapid", label: "Rapid alternating movements", n: "normal bilaterally",
      a: ["dysdiadochokinesia left", "dysdiadochokinesia right", "dysdiadochokinesia bilateral", "slowed by weakness or rigidity"] },
    { id: "rebound", label: "Rebound / tone", n: "no rebound, tone normal",
      a: ["rebound left arm", "rebound right arm", "hypotonia left", "hypotonia right", "pendular reflexes"] },
    { id: "cspeech", label: "Speech", n: "no scanning or ataxic dysarthria",
      a: ["scanning speech", "ataxic dysarthria", "slurred speech"] },
    { id: "trunk", label: "Sitting / trunk", n: "sits unsupported without truncal ataxia",
      a: ["mild truncal ataxia", "unable to sit unsupported", "titubation"] },
    { id: "romberg", label: "Stance / Romberg", n: "stands with feet together; Romberg negative",
      a: ["Romberg positive (sensory ataxia)", "unsteady with feet together, eyes open (cerebellar)", "falls to left", "falls to right",
          "unable to stand"] },
    { id: "gaitc", label: "Gait", n: "normal gait, able to tandem walk",
      a: ["wide-based ataxic gait", "unable to tandem walk", "veers to left", "veers to right", "needs assistance to walk",
          "not assessed (bed-bound)"] },
  ]},
  { id: "psych", name: "Mental status (MSE)", labelled: true, els: [
    { id: "appear", label: "Appearance", n: "appropriately groomed and dressed, appears stated age, normal posture",
      a: ["dishevelled", "poor hygiene", "malodorous", "signs of self-neglect", "inappropriately dressed for setting",
          "appears older than stated age", "appears younger than stated age", "slumped posture", "unusual or bizarre dress",
          "visible self-inflicted injuries", "intoxicated appearance"] },
    { id: "behav", label: "Behaviour / rapport", n: "good eye contact, calm and cooperative, good rapport",
      a: ["poor eye contact", "intense or staring eye contact", "guarded", "suspicious", "hostile", "uncooperative",
          "withdrawn", "disinhibited", "overly familiar", "tearful", "irritable", "fearful"] },
    { id: "psychomotor", label: "Psychomotor", n: "no psychomotor agitation or retardation, no abnormal movements",
      a: ["psychomotor agitation", "restless and pacing", "psychomotor retardation", "tremor", "tics",
          "abnormal involuntary movements (tardive dyskinesia)", "akathisia", "catatonic features (posturing, waxy flexibility)",
          "mannerisms or stereotypies"] },
    { id: "speech", label: "Speech", n: "normal rate, rhythm, volume and tone; fluent and coherent",
      a: ["pressured speech", "rapid speech", "slow speech", "hesitant speech", "increased response latency", "soft speech",
          "loud speech", "monotonous speech", "slurred speech", "poverty of speech", "mute", "dysarthric"] },
    { id: "mood", label: "Mood (reported)", n: "mood reported as good",
      a: ["reports low mood", "reports feeling depressed", "reports anxious mood", "reports irritable mood",
          "reports elevated mood", "reports feeling hopeless", "reports feeling numb", "reports feeling angry"] },
    { id: "affect", label: "Affect (observed)", n: "affect euthymic, full range, reactive and congruent with mood",
      a: ["depressed affect", "anxious affect", "irritable affect", "euphoric affect", "expansive affect", "labile affect",
          "constricted affect", "blunted affect", "flat affect", "affect incongruent with mood", "affect inappropriate to content"] },
    { id: "tproc", label: "Thought process", n: "thought process linear, logical and goal-directed",
      a: ["circumstantial", "tangential", "flight of ideas", "loosening of associations", "thought blocking",
          "perseveration", "concrete thinking", "disorganized", "word salad", "clang associations", "neologisms"] },
    { id: "tcont", label: "Thought content", n: "no suicidal or homicidal ideation; no delusions, obsessions or phobias",
      a: ["passive death wish", "suicidal ideation without plan or intent", "suicidal ideation with plan",
          "suicidal ideation with intent", "homicidal ideation", "thoughts of harming others", "persecutory delusions",
          "grandiose delusions", "delusions of reference", "somatic delusions", "nihilistic delusions", "delusional jealousy",
          "thought insertion or broadcasting", "obsessions", "compulsions", "phobias", "preoccupations / ruminations",
          "hopelessness", "excessive guilt", "overvalued ideas"] },
    { id: "percep", label: "Perception", n: "no hallucinations or illusions, not responding to internal stimuli",
      a: ["auditory hallucinations", "command auditory hallucinations", "visual hallucinations", "tactile hallucinations",
          "olfactory hallucinations", "gustatory hallucinations", "illusions", "responding to internal stimuli",
          "depersonalization", "derealization"] },
    { id: "alert", label: "Alertness / attention", n: "alert, attention intact (months of year backwards correct)",
      a: ["drowsy", "hypervigilant", "fluctuating level of consciousness", "inattentive (unable to do months backwards)",
          "easily distracted", "CAM positive"] },
    { id: "orient", label: "Orientation", n: "oriented to person, place and time",
      a: ["disoriented to time", "disoriented to place", "disoriented to person", "disoriented to situation"] },
    { id: "memory", label: "Memory", n: "recent and remote memory grossly intact, 3/3 recall at 5 minutes",
      a: ["recall 2/3 at 5 minutes", "recall 1/3 at 5 minutes", "recall 0/3 at 5 minutes", "impaired remote memory",
          "confabulation", "impaired immediate registration"] },
    { id: "calc", label: "Calculation / abstraction", n: "serial 7s intact, abstraction intact",
      a: ["errors on serial 7s", "unable to do serial 7s", "impaired abstraction (concrete proverbs)",
          "impaired executive function (clock drawing abnormal)"] },
    { id: "insight", label: "Insight", n: "insight good: aware of illness and need for treatment",
      a: ["partial insight", "poor insight", "no insight: denies illness", "attributes symptoms to external causes"] },
    { id: "judg", label: "Judgment", n: "judgment intact",
      a: ["impaired judgment", "poor judgment: unsafe decisions", "impulsive", "unable to weigh risks and benefits"] },
  ]},
];

// Review of systems: each symptom is + reports, − denies, or untouched
const ROS = [
  { id: "const", name: "Constitutional", s: ["fever", "chills", "rigors", "night sweats", "weight loss", "fatigue", "reduced appetite", "falls"] },
  { id: "eyes", name: "Eyes", s: ["vision change", "double vision", "eye pain", "red eye"] },
  { id: "ent", name: "ENT", s: ["sore throat", "ear pain", "hearing loss", "nasal congestion", "dental pain", "mouth sores", "difficulty swallowing"] },
  { id: "cvs", name: "Cardiovascular", s: ["chest pain", "palpitations", "syncope", "presyncope", "orthopnea", "PND", "leg swelling", "claudication"] },
  { id: "resp", name: "Respiratory", s: ["shortness of breath", "cough", "sputum", "hemoptysis", "wheeze", "pleuritic chest pain"] },
  { id: "gi", name: "Gastrointestinal", s: ["nausea", "vomiting", "abdominal pain", "diarrhea", "constipation", "melena", "hematochezia", "hematemesis", "heartburn", "jaundice", "change in bowel habit"] },
  { id: "gu", name: "Genitourinary", s: ["dysuria", "frequency", "urgency", "hematuria", "urinary retention", "incontinence", "flank pain", "reduced urine output", "genital discharge or bleeding"] },
  { id: "msk", name: "Musculoskeletal", s: ["joint pain", "joint swelling", "back pain", "neck pain", "myalgia", "stiffness"] },
  { id: "skin", name: "Skin", s: ["rash", "itch", "wounds or ulcers", "easy bruising", "new skin lesions"] },
  { id: "neuro", name: "Neurological", s: ["headache", "dizziness or vertigo", "focal weakness", "numbness or tingling", "speech change", "confusion", "seizure", "gait change", "tremor", "memory problems"] },
  { id: "psych", name: "Psychiatric", s: ["low mood", "anxiety", "sleep problems", "suicidal thoughts", "hallucinations", "alcohol or substance use"] },
  { id: "endo", name: "Endocrine", s: ["polyuria", "polydipsia", "heat intolerance", "cold intolerance", "hypoglycemia symptoms"] },
  { id: "heme", name: "Hematologic / lymphatic", s: ["easy bleeding", "swollen glands", "previous blood clots"] },
];

// Exam templates: which systems are shown (and filled by "All normal")
const TEMPLATES = {
  "Admission – full":        ["gen","heent","cvs","resp","abdo","lines","skin","msk","neuro","psych"],
  "Daily progress":          ["gen","cvs","resp","abdo","lines","skin"],
  "Heart failure":           ["gen","heent","cvs","resp","abdo","skin"],
  "Pneumonia / COPD":        ["gen","heent","cvs","resp"],
  "Sepsis / fever":          ["gen","heent","cvs","resp","abdo","lines","skin","msk","neuro"],
  "Stroke / neuro":          ["gen","cvs","neuro"],
  "Neuro – detailed (CN, cerebellar)": ["gen","neuro","cn","cereb"],
  "Delirium":                ["gen","abdo","lines","skin","neuro","psych"],
  "Mental status (MSE)":     ["gen","psych"],
  "Hip fracture / ortho":    ["gen","cvs","resp","lines","skin","msk","neuro"],
  "GI bleed / liver":        ["gen","heent","cvs","abdo","skin","neuro"],
};

// ---------------------------------------------------------------- skin lesion / wound builder (sentence logic: ../../js/exam-bridge.js EB.lesionSentence)
const LES_PRIMARY = [["Macule (<1 cm flat)", "Flat, non-palpable colour change, under 1 cm"], ["Patch (≥1 cm flat)", "Flat, non-palpable colour change, 1 cm or more"],
  ["Papule (<1 cm raised)", "Solid raised lesion under 1 cm"], ["Plaque (≥1 cm raised)", "Raised, flat-topped lesion 1 cm or more across"],
  ["Nodule (>1 cm deep)", "Solid lesion over 1 cm that extends into the dermis or deeper"], ["Wheal", "Transient, itchy, raised pink swelling (hive)"],
  ["Vesicle (<1 cm fluid)", "Clear fluid-filled blister under 1 cm"], ["Bulla (≥1 cm fluid)", "Fluid-filled blister 1 cm or more"], ["Pustule", "Raised lesion filled with pus"]];
const LES_FEAT = [["Erythematous (blanching)", "Red and fades with pressure (vasodilation)"], ["Non-blanching (petechiae/purpura)", "Red-purple and does not fade with pressure (bleeding into skin)"],
  ["Violaceous", "Purple-blue colour"], ["Hyper/hypopigmented", "Darker or lighter than surrounding skin"], ["Scaly", "Flaking surface skin"], ["Crusted", "Dried serum, blood or pus on the surface"],
  ["Excoriated", "Scratch marks / linear erosions"], ["Eroded / Ulcerated", "Loss of epidermis (erosion) or into dermis and deeper (ulcer)"], ["Slough / Eschar", "Yellow-white devitalised tissue (slough) or black dry necrotic tissue (eschar)"],
  ["Warm", "Warmer than the surrounding skin"], ["Tender", "Painful to palpation"], ["Indurated", "Firm, hard thickening of the tissue"], ["Fluctuant", "Fluid-filled, compressible: suggests abscess"]];
const LES_CONF = [["Discrete", "Individual lesions that do not touch"], ["Confluent", "Lesions that merge together"], ["Annular", "Ring-shaped, clearing in the centre"], ["Dermatomal", "Follows a single dermatome (e.g. zoster)"],
  ["Linear", "Arranged in a line"], ["Morbilliform", "Measles-like: widespread small macules and papules that coalesce"], ["Targetoid", "Concentric rings with a dusky centre"],
  ["Well-demarcated", "Sharp, clearly defined edge"], ["Ill-defined / spreading", "Indistinct edge that blends in; may be advancing"], ["Borders marked with pen", "Margin traced in skin marker to track progression"]];
const LES_LOC = ["Face", "Trunk", "Back / Sacrum", "L UE", "R UE", "L Hand", "R Hand", "L Thigh", "R Thigh", "L Shin", "R Shin", "L Foot / Heel", "R Foot / Heel"];
const LES_PI = [["Stage 1", "Intact skin, non-blanchable erythema"], ["Stage 2", "Partial-thickness loss with exposed dermis (blister or shallow open)"], ["Stage 3", "Full-thickness skin loss; fat visible, no bone/tendon/muscle"],
  ["Stage 4", "Full-thickness loss with exposed fascia, muscle, tendon, ligament, cartilage or bone"], ["Unstageable", "Base obscured by slough or eschar, depth unknown"], ["DTPI", "Deep tissue pressure injury: persistent purple/maroon discoloration or blood blister"]];
const lesLocWord = (l) => l.replace(/^L /, "left ").replace(/^R /, "right ").replace(/ UE$/, " upper extremity").toLowerCase();
const lesSentence = (L) => EB.lesionSentence(Object.assign({}, L, { loc: (L.loc || []).map(lesLocWord) }));
const lesEmpty = () => ({ primary: "", features: [], config: [], loc: [], size: "", pressure: "" });
const lesDraftAny = (d) => !!(d.primary || d.pressure || d.size.trim() || d.features.length || d.config.length || d.loc.length);

function lesionHtml() {
  const d = state.les.draft, on = (arr, v) => arr.includes(v) ? " on" : "";
  const pill = (grp, [v, def]) => `<button type="button" class="chip${grp === "primary" ? on(d.primary ? [d.primary] : [], v) : grp === "pressure" ? on(d.pressure ? [d.pressure] : [], v) : on(d[grp], v)}" data-les="${grp}" data-v="${v.replace(/"/g, "&quot;")}" title="${def.replace(/"/g, "&quot;")}">${v}</button>`;
  const prev = lesDraftAny(d) ? lesSentence(d) : "";
  return `<details class="les" ${state.les.open ? "open" : ""}>
    <summary>🩹 Skin Lesion / Wound Builder${state.les.list.length ? ` <span class="st">${state.les.list.length} added</span>` : ""}</summary>
    <div class="lesbody">
      <h4>Primary lesion</h4><div class="chips">${LES_PRIMARY.map(x => pill("primary", x)).join("")}</div>
      <h4>Colour &amp; secondary features (multi-select)</h4><div class="chips">${LES_FEAT.map(x => pill("features", x)).join("")}</div>
      <h4>Configuration &amp; borders</h4><div class="chips">${LES_CONF.map(x => pill("config", x)).join("")}</div>
      <h4>Location &amp; size</h4><div class="chips">${LES_LOC.map(x => `<button type="button" class="chip${on(d.loc, x)}" data-les="loc" data-v="${x}" title="Add this location">${x}</button>`).join("")}</div>
      <input type="text" data-les-size placeholder="Size / detail, e.g. 8 × 5 cm, anterior" value="${d.size.replace(/"/g, "&quot;")}">
      <h4>Pressure injury staging (optional)</h4><div class="chips">${LES_PI.map(x => pill("pressure", x)).join("")}</div>
      <div class="lesprev" data-les-prev>${prev ? prev.replace(/</g, "&lt;") + "." : '<span style="color:var(--muted)">Pick pills above to build a description…</span>'}</div>
      <div class="lesbtns"><button type="button" class="chip n" data-les-add>+ Add Lesion</button><button type="button" data-les-clr>Reset pills</button></div>
      <ul class="leslist">${state.les.list.map((L, i) => `<li><span><b>Lesion ${i + 1}:</b> ${lesSentence(L).replace(/</g, "&lt;")}.</span><button type="button" data-les-edit="${i}" title="Load back into the builder">Edit</button><button type="button" data-les-del="${i}" title="Remove">✕</button></li>`).join("")}</ul>
    </div></details>`;
}
function bindLesion(card) {
  const d0 = card.querySelector("details.les"); if (!d0) return;
  d0.ontoggle = () => { state.les.open = d0.open; persist(); };
  const redo = () => { state.les.open = true; renderSystems(); build(); persist(); };
  d0.querySelectorAll("[data-les]").forEach(b => b.onclick = (ev) => {
    ev.preventDefault(); const g = b.dataset.les, v = b.dataset.v, d = state.les.draft;
    if (g === "primary" || g === "pressure") d[g] = d[g] === v ? "" : v;
    else { const i = d[g].indexOf(v); i >= 0 ? d[g].splice(i, 1) : d[g].push(v); }
    redo();
  });
  const sz = d0.querySelector("[data-les-size]");
  sz.oninput = () => { state.les.draft.size = sz.value; const p = d0.querySelector("[data-les-prev]"), t = lesDraftAny(state.les.draft) ? lesSentence(state.les.draft) : ""; p.textContent = t ? t + "." : "Pick pills above to build a description…"; persist(); };
  d0.querySelector("[data-les-add]").onclick = (ev) => { ev.preventDefault();
    if (!lesDraftAny(state.les.draft)) { toast("Pick at least one pill first"); return; }
    state.les.list.push(JSON.parse(JSON.stringify(state.les.draft))); state.les.draft = lesEmpty(); state.edited = false; $("#edited").style.display = "none"; redo(); };
  d0.querySelector("[data-les-clr]").onclick = (ev) => { ev.preventDefault(); state.les.draft = lesEmpty(); redo(); };
  d0.querySelectorAll("[data-les-del]").forEach(b => b.onclick = (ev) => { ev.preventDefault(); state.les.list.splice(+b.dataset.lesDel, 1); redo(); });
  d0.querySelectorAll("[data-les-edit]").forEach(b => b.onclick = (ev) => { ev.preventDefault(); const i = +b.dataset.lesEdit; state.les.draft = JSON.parse(JSON.stringify(state.les.list[i])); state.les.list.splice(i, 1); redo(); });
}
const lesParts = () => state.les.list.map((L, i) => `Lesion ${i + 1}: ${lesSentence(L)}`).filter(x => x.length > 10);

// ---------------------------------------------------------------- DRE popover + MRC strength testing
const TIPS = {
  dre: `<h4>DRE: when to do it</h4>
    <h5>Strong indications (GI/anorectal)</h5>
    <ul><li>Chronic constipation in adults</li><li>Fecal incontinence</li><li>Rectal bleeding or suspected hemorrhoids (painless)</li><li>IBS with constipation</li></ul>
    <h5>Prostate/urologic</h5>
    <ul><li><b>Do it for:</b> LUTS, suspected prostatitis, or a confirmed elevated PSA</li><li><b>Skip it for:</b> asymptomatic screening</li></ul>
    <h5>Acute and other settings (standard practice)</h5>
    <ul><li>GI bleeding</li><li>Spinal cord or cauda equina</li><li>Other: suspected fecal impaction, perirectal abscess, or rectal trauma or foreign body</li></ul>
    <h5 class="av">When to avoid or defer it</h5>
    <ul><li>Acute anal pain</li><li>Profound neutropenia</li></ul>`,
};

const MRC = [
  ["5", "Normal power against full resistance"],
  ["4", "Active movement against gravity and resistance"],
  ["3", "Active movement against gravity only"],
  ["2", "Active movement with gravity eliminated"],
  ["1", "Flicker or trace of contraction (no joint movement)"],
  ["0", "No contraction"],
];
const STRENGTH = [
  { grp: "Upper extremity", short: "UE", m: [
    ["sabd", "Shoulder abduction (deltoid)", "C5"],
    ["eflex", "Elbow flexion (biceps)", "C5–6"],
    ["wext", "Wrist extension", "C6"],
    ["eext", "Elbow extension (triceps)", "C7"],
    ["grip", "Finger flexion / grip", "C8"],
    ["fabd", "Finger abduction (interossei)", "T1"] ] },
  { grp: "Lower extremity", short: "LE", m: [
    ["hflex", "Hip flexion (iliopsoas)", "L2–3"],
    ["kext", "Knee extension (quadriceps)", "L3–4"],
    ["dflex", "Ankle dorsiflexion", "L4–5"],
    ["hallux", "Great toe extension", "L5"],
    ["pflex", "Ankle plantarflexion", "S1"] ] },
];
const STR_SIDES = [["R", "Right"], ["L", "Left"]];
const strOpts = (v) => ["—", "5", "4", "3", "2", "1", "0"].map(o => `<option value="${o === "—" ? "" : o}" ${(v || "") === (o === "—" ? "" : o) ? "selected" : ""}>${o}</option>`).join("");

function strengthHtml() {
  return `<details class="str" ${state.strOpen ? "open" : ""}>
    <summary>Strength Testing (Myotomes)${strCount() ? ` <span class="st">${strCount()} graded</span>` : ""}</summary>
    <div class="strbody">
      <div class="mrc"><b>MRC grading</b>${MRC.map(([g, t]) => `<div><span class="g">${g}</span> ${t}</div>`).join("")}</div>
      <div class="strbtns"><button class="chip n" data-str-all5>All 5/5</button><button class="chip" data-str-clr>Clear strength</button></div>
      ${STRENGTH.map(g => `<div class="strgrp"><div class="sh">${g.grp}<span class="sc">R</span><span class="sc">L</span></div>
        ${g.m.map(([id, name, root]) => `<div class="sr"><span class="sn">${name} <i>${root}</i></span>
          ${STR_SIDES.map(([s]) => `<select data-str="${id}.${s}" aria-label="${name} ${s === "R" ? "right" : "left"}">${strOpts((state.str[id] || {})[s])}</select>`).join("")}</div>`).join("")}
      </div>`).join("")}
    </div></details>`;
}
const strCount = () => Object.values(state.str).reduce((n, o) => n + (o.R ? 1 : 0) + (o.L ? 1 : 0), 0);

function strengthPart(abnOnly, flag) {
  const grade = (id, s) => (state.str[id] || {})[s] || "";
  const out = []; let tested = 0, allFive = true;
  STRENGTH.forEach(g => {
    const items = [];
    g.m.forEach(([id, name, root]) => {
      const r = grade(id, "R"), l = grade(id, "L");
      if (!r && !l) return;
      tested += (r ? 1 : 0) + (l ? 1 : 0);
      const abn = (r && r !== "5") || (l && l !== "5");
      if (abn) allFive = false;
      if (abnOnly && !abn) return;
      const lab = `${name.toLowerCase().replace(/ \(.*\)/, "")} (${root})`;
      items.push(r && l && r === l ? `${lab} ${r}/5 bilaterally` : [r && `R ${r}/5`, l && `L ${l}/5`].filter(Boolean).join(", ").replace(/^/, lab + " "));
    });
    if (items.length) out.push(`${g.short} ${items.join("; ")}`);
  });
  if (!tested) return "";
  if (allFive) return abnOnly ? "" : "MRC strength 5/5 in all muscle groups tested";
  return (flag ? "*" : "") + "MRC strength: " + out.join("; ");
}

function bindStrength(card) {
  const d = card.querySelector("details.str");
  if (!d) return;
  d.ontoggle = () => { state.strOpen = d.open; };
  const refresh = () => { d.querySelectorAll("select[data-str]").forEach(s => { const [id, side] = s.dataset.str.split("."); s.value = (state.str[id] || {})[side] || ""; });
    const c = d.querySelector("summary"); c.innerHTML = `Strength Testing (Myotomes)${strCount() ? ` <span class="st">${strCount()} graded</span>` : ""}`; };
  d.querySelectorAll("select[data-str]").forEach(s => s.onchange = () => {
    const [id, side] = s.dataset.str.split(".");
    (state.str[id] = state.str[id] || {})[side] = s.value;
    refresh(); build();
  });
  d.querySelector("[data-str-all5]").onclick = (ev) => { ev.preventDefault(); STRENGTH.forEach(g => g.m.forEach(([id]) => { state.str[id] = { R: "5", L: "5" }; })); refresh(); build(); };
  d.querySelector("[data-str-clr]").onclick = (ev) => { ev.preventDefault(); state.str = {}; refresh(); build(); };
}

// Hover / focus / tap popover; kept inside the viewport and never blocks the finding chips
let tipEl = null, tipFor = null;
function hideTip() { if (tipEl) tipEl.style.display = "none"; tipFor = null; }
function showTip(anchor) {
  const html = TIPS[anchor.dataset.tip]; if (!html) return;
  if (!tipEl) { tipEl = document.createElement("div"); tipEl.className = "tippop"; tipEl.setAttribute("role", "tooltip"); document.body.appendChild(tipEl); }
  tipFor = anchor; tipEl.innerHTML = html; tipEl.style.display = "block";
  tipEl.style.left = "0px"; tipEl.style.top = "0px";
  const r = anchor.getBoundingClientRect(), w = tipEl.offsetWidth, h = tipEl.offsetHeight, vw = document.documentElement.clientWidth, vh = window.innerHeight, m = 8;
  let top = r.bottom + 6;
  if (top + h > vh - m) top = Math.max(m, r.top - h - 6);
  if (top + h > vh - m) top = Math.max(m, vh - h - m);
  tipEl.style.left = Math.max(m, Math.min(r.left, vw - w - m)) + "px";
  tipEl.style.top = top + "px";
}
function wireTips(root) {
  root.querySelectorAll("[data-tip]").forEach(el => {
    el.addEventListener("mouseenter", () => showTip(el));
    el.addEventListener("mouseleave", hideTip);
    el.addEventListener("focus", () => showTip(el));
    el.addEventListener("blur", hideTip);
    el.addEventListener("click", (ev) => { ev.stopPropagation(); showTip(el); });
    el.addEventListener("keydown", (ev) => { if (ev.key === "Escape") hideTip(); });
  });
}
if (typeof document !== "undefined") {
  document.addEventListener("click", hideTip);
  document.addEventListener("scroll", hideTip, true);
  window.addEventListener("resize", hideTip);
}

const VITALS = [
  { id: "t",    label: "Temp (°C)",  codes: ["8310-5","8331-1"] },
  { id: "hr",   label: "HR",         codes: ["8867-4"] },
  { id: "bp",   label: "BP",         codes: ["85354-9","55284-4"] },
  { id: "rr",   label: "RR",         codes: ["9279-1"] },
  { id: "spo2", label: "SpO2 (%)",   codes: ["59408-5","2708-6"] },
  { id: "o2",   label: "O2",         codes: [] },
  { id: "wt",   label: "Weight (kg)",codes: ["29463-7","3141-9"] },
  { id: "pain", label: "Pain (/10)", codes: ["72514-3"] },
];

// ---------------------------------------------------------------- state
const state = {
  tpl: "Admission – full",
  shown: new Set(TEMPLATES["Admission – full"]),
  el: {},      // "sys.el" -> "n" | Set of abnormal phrases
  free: {},    // sys -> free text
  vit: {},     // vital id -> value
  vitTime: "",
  ros: {},     // "sys.i" -> "p" | "n"
  rosFree: {}, // sys -> free text
  view: "exam",
  edited: false,
  derm: { def: {}, level: "" }, // dermatome map: "L5.L" -> true, sensory level
  stig: {},      // stigmata id -> "p" | "n"
  str: {},       // muscle id -> {R, L} MRC grade
  strOpen: false,
  les: { open: false, draft: { primary: "", features: [], config: [], loc: [], size: "", pressure: "" }, list: [] },  // skin lesion / wound builder
  hl: [],        // system ids the Daily Note mentions (subtle highlight)
};
const $ = (s) => document.querySelector(s);
const key = (s, e) => s + "." + e;

// ---------------------------------------------------------------- render
function renderTemplates() {
  const sel = $("#tpl");
  sel.innerHTML = Object.keys(TEMPLATES).map(t => `<option>${t}</option>`).join("");
  sel.value = state.tpl;
  sel.onchange = () => {
    state.tpl = sel.value;
    state.shown = new Set(TEMPLATES[sel.value]);
    renderSystems(); build();
  };
}

function renderVitals() {
  $("#vitals").innerHTML = VITALS.map(v => v.id === "o2"
    ? `<div><label>${v.label}</label><select data-v="o2">
         ${["room air","nasal prongs","face mask","high-flow nasal cannula","non-rebreather","BiPAP"]
           .map(o => `<option ${state.vit.o2 === o ? "selected" : ""}>${o}</option>`).join("")}
       </select></div>`
    : `<div><label>${v.label}</label><input data-v="${v.id}" value="${state.vit[v.id] || ""}"></div>`
  ).join("");
  $("#vitals").querySelectorAll("[data-v]").forEach(inp => {
    inp.oninput = inp.onchange = () => { state.vit[inp.dataset.v] = inp.value; build(); };
  });
  $("#vsrc").textContent = state.vitTime;
}

function sysStatus(sys) {
  let any = false, ab = false, all = true;
  visEls(sys).forEach(e => {
    const v = state.el[key(sys.id, e.id)];
    if (!v) { all = false; return; }
    any = true;
    if (v !== "n") ab = true;
  });
  if (ab) return ["ab", "abnormal"];
  if (all) return ["ok", "normal"];
  if (any) return ["ok", "partly done"];
  return ["", "not done"];
}

function renderSystems() {
  const box = $("#systems");
  hideTip();
  box.innerHTML = "";
  SYSTEMS.forEach(sys => {
    const card = document.createElement("div");
    card.className = "card" + (state.shown.has(sys.id) ? "" : " off") + (state.hl.includes(sys.id) ? " hl" : "");
    const [cls, txt] = sysStatus(sys);
    card.innerHTML = `
      <h2><span style="cursor:pointer" data-toggle title="Show / hide this system">${state.shown.has(sys.id) ? "▾" : "▸"} ${sys.name}</span>
        <span class="st ${cls}">${state.shown.has(sys.id) ? txt : "hidden"}</span>${state.hl.includes(sys.id) ? `<span class="hlb" title="This problem or term appears in today's Daily Note">● in note</span>` : ""}<span class="sp"></span>
        ${state.shown.has(sys.id) ? `${sys.id === "neuro" ? `<button data-derm title="Dermatome and sensory map (click to chart)">🧍 Dermatome Map</button>` : ""}<button class="norm" data-alln>All normal</button><button data-clr>Clear</button>` : ""}
      </h2>
      <div class="els">
        ${visEls(sys).map(e => {
          const v = state.el[key(sys.id, e.id)];
          return `<div class="el"><div class="lab"${e.tip ? ` data-tip="${e.tip}" tabindex="0"` : ""}>${e.label}${e.tip ? ` <span class="ib" title="Clinical guide" aria-label="Clinical guide">ⓘ</span>` : ""}</div><div class="chips">
            <button class="chip n ${v === "n" ? "on" : ""}" data-e="${e.id}" data-n>✓ ${e.n}</button>
            ${e.a.map((a, i) => `<button class="chip a ${v instanceof Set && v.has(a) ? "on" : ""}" data-e="${e.id}" data-a="${i}">${a}</button>`).join("")}
          </div></div>`;
        }).join("")}
        ${sys.id === "neuro" ? strengthHtml() : ""}${sys.id === "skin" ? lesionHtml() : ""}
        <div class="free"><input placeholder="Other ${sys.name.toLowerCase()} findings (free text)…" value="${(state.free[sys.id] || "").replace(/"/g, "&quot;")}" data-free></div>
      </div>`;
    card.querySelector("[data-toggle]").onclick = () => {
      state.shown.has(sys.id) ? state.shown.delete(sys.id) : state.shown.add(sys.id);
      renderSystems(); build();
    };
    const alln = card.querySelector("[data-alln]");
    if (alln) alln.onclick = () => { sys.els.forEach(e => { if (!isAbn(sys, e)) state.el[key(sys.id, e.id)] = "n"; }); renderSystems(); build(); };
    const clr = card.querySelector("[data-clr]");
    if (clr) clr.onclick = () => { sys.els.forEach(e => delete state.el[key(sys.id, e.id)]); state.free[sys.id] = ""; if (sys.id === "neuro") { state.str = {}; state.derm = { def: {}, level: "" }; if (window.dmRefresh) dmRefresh(); } if (sys.id === "skin") { state.les.list = []; state.les.draft = lesEmpty(); } renderSystems(); build(); };
    card.querySelectorAll(".els > .el .chip").forEach(b => b.onclick = () => clickChip(sys, b));
    wireTips(card); if (sys.id === "neuro") bindStrength(card); if (sys.id === "skin") bindLesion(card);
    const dmb = card.querySelector("[data-derm]"); if (dmb) { dmb.onclick = () => dermSetOpen(!document.getElementById("dmDrawer").classList.contains("on")); if (typeof dermatomeParts === "function" && dermatomeParts().length) dmb.classList.add("has"); }
    const fr = card.querySelector("[data-free]");
    if (fr) fr.oninput = () => { state.free[sys.id] = fr.value; build(); };
    box.appendChild(card);
  });
}

const visEls = (sys) => sys.els.filter(e => !(e.hideIf && state.shown.has(e.hideIf)));
function isAbn(sys, e) { const v = state.el[key(sys.id, e.id)]; return v instanceof Set && v.size; }

function clickChip(sys, b) {
  const e = sys.els.find(x => x.id === b.dataset.e);
  const k = key(sys.id, e.id);
  if ("n" in b.dataset) {
    state.el[k] = state.el[k] === "n" ? undefined : "n";
  } else {
    const a = e.a[+b.dataset.a];
    let v = state.el[k];
    if (!(v instanceof Set)) v = new Set();
    v.has(a) ? v.delete(a) : v.add(a);
    state.el[k] = v.size ? v : undefined;
  }
  if (!state.el[k]) delete state.el[k];
  renderSystems(); build();
}

// ---------------------------------------------------------------- ROS
function renderRos() {
  const box = $("#ros"); box.innerHTML = "";
  ROS.forEach(sys => {
    const vals = sys.s.map((_, i) => state.ros[sys.id + "." + i]);
    const nP = vals.filter(v => v === "p").length, nN = vals.filter(v => v === "n").length;
    const card = document.createElement("div"); card.className = "card";
    card.innerHTML = `<h2>${sys.name} <span class="st ${nP ? "ab" : nN ? "ok" : ""}">${nP ? nP + " positive" : nN ? "negative" : "not asked"}</span><span class="sp"></span>
        <button class="norm" data-neg>All negative</button><button data-clr>Clear</button></h2>
      <div class="rchips">${sys.s.map((x, i) => `<button class="rc ${vals[i] || ""}" data-i="${i}">${x}</button>`).join("")}</div>
      <div class="free"><input placeholder="Details (onset, severity…)" value="${(state.rosFree[sys.id] || "").replace(/"/g, "&quot;")}" data-free></div>`;
    card.querySelectorAll(".rc").forEach(b => b.onclick = () => {
      const k = sys.id + "." + b.dataset.i, v = state.ros[k];
      if (!v) state.ros[k] = "p"; else if (v === "p") state.ros[k] = "n"; else delete state.ros[k];
      renderRos(); build();
    });
    card.querySelector("[data-neg]").onclick = () => { sys.s.forEach((_, i) => { const k = sys.id + "." + i; if (state.ros[k] !== "p") state.ros[k] = "n"; }); renderRos(); build(); };
    card.querySelector("[data-clr]").onclick = () => { sys.s.forEach((_, i) => delete state.ros[sys.id + "." + i]); state.rosFree[sys.id] = ""; renderRos(); build(); };
    card.querySelector("[data-free]").oninput = (e) => { state.rosFree[sys.id] = e.target.value; build(); };
    box.appendChild(card);
  });
}

function rosLines(abnOnly) {
  const flag = $("#optFlag").checked, lines = [];
  let anyAsked = false;
  ROS.forEach(sys => {
    const pos = [], neg = [];
    sys.s.forEach((x, i) => { const v = state.ros[sys.id + "." + i]; if (v === "p") pos.push(x); else if (v === "n") neg.push(x); });
    const fr = (state.rosFree[sys.id] || "").trim();
    if (!pos.length && !neg.length && !fr) return;
    anyAsked = true;
    const parts = [];
    if (pos.length) parts.push((flag ? "*" : "") + "Reports " + pos.join(", "));
    if (fr) parts.push(cap(fr.replace(/\.$/, "")));
    if (neg.length && !abnOnly) parts.push("Denies " + neg.join(", "));
    if (parts.length) lines.push(`${sys.name}: ${parts.join(". ")}.`);
  });
  if (anyAsked && $("#optRosRest").checked && !abnOnly) lines.push("All other systems reviewed and negative.");
  return lines;
}

function setView(v) {
  state.view = v;
  $("#rosView").style.display = v === "ros" ? "" : "none";
  $("#examView").style.display = v === "exam" ? "" : "none";
  $("#tplWrap").style.display = v === "exam" ? "" : "none";
  $("#vExam").classList.toggle("on", v === "exam"); $("#vRos").classList.toggle("on", v === "ros");
  $("#allNormal").textContent = v === "ros" ? "All negative" : "All normal";
}

// ---------------------------------------------------------------- note
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;

function vitalsLine() {
  const v = state.vit, p = [];
  if (v.t) p.push(`T ${v.t}`);
  if (v.hr) p.push(`HR ${v.hr}`);
  if (v.bp) p.push(`BP ${v.bp}`);
  if (v.rr) p.push(`RR ${v.rr}`);
  if (v.spo2) p.push(`SpO2 ${v.spo2}%${v.o2 ? " on " + v.o2 : ""}`);
  if (v.wt) p.push(`Wt ${v.wt} kg`);
  if (v.pain) p.push(`Pain ${v.pain}/10`);
  return p.length ? "Vitals: " + p.join(", ") : "";
}

function noteLines(abnOnly) {
  const flag = $("#optFlag").checked;
  const lines = [], notDone = [];
  SYSTEMS.forEach(sys => {
    const sg = typeof stigParts === "function" ? stigParts(sys.id) : { pos: [], neg: [] };
    const sgPos = sg.pos, sgNeg = abnOnly ? [] : sg.neg;
    const lesP = sys.id === "skin" ? lesParts() : [];
    const dmParts = sys.id === "neuro" && typeof dermatomeParts === "function" ? dermatomeParts() : [];
    if (!state.shown.has(sys.id) && !sgPos.length && !sgNeg.length && !dmParts.length && !lesP.length) return;
    const parts = [];
    (state.shown.has(sys.id) ? visEls(sys) : []).forEach(e => {
      const v = state.el[key(sys.id, e.id)];
      if (!v) return;
      const pre = sys.labelled ? e.label + ": " : "";
      if (v === "n") { if (!abnOnly) parts.push(pre + (sys.labelled ? e.n : cap(e.n))); }
      else parts.push((flag ? "*" : "") + pre + (sys.labelled ? [...v].join(", ") : cap([...v].join(", "))));
    });
    if (sgPos.length) parts.push((flag ? "*" : "") + (sys.labelled ? "Stigmata: " + sgPos.join(", ") : cap(sgPos.join(", "))));
    if (sgNeg.length) parts.push(sys.labelled ? "Stigmata: " + sgNeg.join(", ") : cap(sgNeg.join(", ")));
    dmParts.forEach(t => parts.push((flag ? "*" : "") + t));
    if (sys.id === "neuro" && state.shown.has(sys.id)) { const sp = strengthPart(abnOnly, flag); if (sp) parts.push(sp); }
    const fr = (state.free[sys.id] || "").trim();
    if (fr) parts.push(cap(fr.replace(/\.$/, "")));
    if (lesP.length) {   // each lesion goes on its own indented line under "Skin / wounds:" (one paragraph when that option is on)
      if ($("#optPara").checked) parts.push(...lesP.map(x => (flag ? "*" : "") + x));
      else { lines.push((parts.length ? `${sys.name}: ${parts.join(". ")}.` : `${sys.name}:`) + "\n" + lesP.map(x => "  " + (flag ? "*" : "") + x.replace(/\.$/, "") + ".").join("\n")); return; }
    }
    if (parts.length && sys.labelled && !$("#optPara").checked) lines.push(`${sys.name}:\n` + parts.map((p) => "  " + p.replace(/\.$/, "") + ".").join("\n"));
    else if (parts.length) lines.push(`${sys.name}: ${parts.join(". ")}.`);
    else notDone.push(sys.name);
  });
  return { lines, notDone };
}

function buildText(abnOnly = false) {
  const { lines, notDone } = noteLines(abnOnly);
  const out = [], d = new Date(), stamp = `${d.toLocaleDateString("en-CA")} ${d.toTimeString().slice(0,5)}`;
  const rl = rosLines(abnOnly);
  if (rl.length) {
    out.push($("#optHdr").checked ? `REVIEW OF SYSTEMS (${stamp})` : "REVIEW OF SYSTEMS");
    out.push(...($("#optPara").checked ? [rl.join(" ")] : rl), "");
  }
  const examAny = lines.length || ($("#incVit").checked && vitalsLine());
  if (!examAny && rl.length) return out.join("\n").trim();
  if ($("#optHdr").checked) out.push(`PHYSICAL EXAMINATION (${stamp})`);
  else if (rl.length) out.push("PHYSICAL EXAMINATION");
  if ($("#incVit").checked && !abnOnly) { const vl = vitalsLine(); if (vl) out.push(vl); }
  const body = $("#optPara").checked ? [lines.join(" ")] : lines;
  out.push(...body.filter(Boolean));
  if ($("#optNE").checked && notDone.length && !abnOnly) out.push(`Not examined: ${notDone.join(", ")}.`);
  return out.join("\n");
}

function build() {
  if (!state.edited) $("#out").value = buildText();
  persist();
}

// ---------------------------------------------------------------- FHIR
function obsValue(o) {
  if (o.valueQuantity) return round(o.valueQuantity.value);
  if (o.component) {
    const sys = o.component.find(c => c.code?.coding?.some(x => x.code === "8480-6"));
    const dia = o.component.find(c => c.code?.coding?.some(x => x.code === "8462-4"));
    if (sys?.valueQuantity && dia?.valueQuantity) return `${round(sys.valueQuantity.value)}/${round(dia.valueQuantity.value)}`;
  }
  return null;
}
const round = n => (typeof n === "number" ? Math.round(n * 10) / 10 : n);

async function loadFhir(client) {
  const pt = await client.patient.read();
  const nm = pt.name?.[0];
  const name = nm ? (nm.text || `${(nm.given || []).join(" ")} ${nm.family || ""}`) : "Unknown";
  $("#pt").textContent = `${name} · DOB ${pt.birthDate || "?"} · ${pt.gender || ""}`;

  const obs = await client.request(
    `Observation?patient=${client.patient.id}&category=vital-signs&_count=200`,
    { pageLimit: 3, flat: true });
  const latest = {};
  let newest = null;
  (obs || []).forEach(o => {
    const t = o.effectiveDateTime || o.issued;
    const codes = (o.code?.coding || []).map(c => c.code);
    VITALS.forEach(v => {
      if (!v.codes.some(c => codes.includes(c))) return;
      const val = obsValue(o);
      if (val == null) return;
      if (!latest[v.id] || t > latest[v.id].t) latest[v.id] = { val, t };
    });
  });
  // separate SBP/DBP observations if no BP panel
  if (!latest.bp) {
    const pick = code => (obs || []).filter(o => o.code?.coding?.some(c => c.code === code) && o.valueQuantity)
      .sort((a, b) => (b.effectiveDateTime || "").localeCompare(a.effectiveDateTime || ""))[0];
    const s = pick("8480-6"), d = pick("8462-4");
    if (s && d) latest.bp = { val: `${round(s.valueQuantity.value)}/${round(d.valueQuantity.value)}`, t: s.effectiveDateTime };
  }
  Object.entries(latest).forEach(([k, v]) => {
    state.vit[k] = String(v.val);
    if (!newest || v.t > newest) newest = v.t;
  });
  state.vit.o2 = state.vit.o2 || "room air";
  state.vitTime = newest
    ? `Latest charted vitals, most recent ${new Date(newest).toLocaleString("en-CA")}. Edit any value before copying.`
    : "No vital signs found in the chart — enter them by hand.";
}

function loadDemo() {
  $("#demo").style.display = "";
  $("#pt").textContent = "TEST, Demo · 81 y · F";
  Object.assign(state.vit, { t: "37.9", hr: "104", bp: "102/58", rr: "22", spo2: "91", o2: "nasal prongs", wt: "58" });
  state.vitTime = "Demo values (no SMART launch detected).";
}

// ---------------------------------------------------------------- Daily Note bridge + state kept across tab switches
// The exam tab can be reloaded when the notebook re-opens it (notebook-open.js), so the clicks are kept in sessionStorage per notebook patient.
function bridgePid() {
  let pid = "";
  try { const tk = window.parent !== window && window.parent.TK; if (tk && /^pdfpt-nb-/.test(tk.patientId || "")) pid = tk.patientId.replace(/^pdfpt-nb-/, ""); } catch (e) {}
  if (!pid) try { const c = JSON.parse(sessionStorage.getItem(EB.CTX_KEY) || "null"); if (c && c.pid && Date.now() - c.at < 12 * 3600e3) pid = c.pid; } catch (e) {}
  return pid;
}
const stKey = () => "tk_exam_state_v1:" + (bridgePid() || "demo");
function persist() {
  try {
    const el = {}; Object.entries(state.el).forEach(([k, v]) => { el[k] = v instanceof Set ? [...v] : v; });
    sessionStorage.setItem(stKey(), JSON.stringify({ tpl: state.tpl, shown: [...state.shown], el, free: state.free, vit: state.vit, vitTime: state.vitTime, ros: state.ros, rosFree: state.rosFree,
      view: state.view, edited: state.edited, out: state.edited ? $("#out").value : "", stig: state.stig, str: state.str, strOpen: state.strOpen, derm: state.derm, les: state.les, opts: ["#optFlag", "#optPara", "#optNE", "#optHdr", "#incVit", "#optRosRest"].map(s => $(s).checked) }));
  } catch (e) { /* storage full or blocked: the exam still works, it just is not remembered */ }
}
function restoreState() {
  let d = null; try { d = JSON.parse(sessionStorage.getItem(stKey()) || "null"); } catch (e) {}
  if (!d) return false;
  try {
    state.tpl = TEMPLATES[d.tpl] ? d.tpl : state.tpl; state.shown = new Set(d.shown || TEMPLATES[state.tpl]);
    state.el = {}; Object.entries(d.el || {}).forEach(([k, v]) => { state.el[k] = Array.isArray(v) ? new Set(v) : v; });
    Object.assign(state, { free: d.free || {}, vit: Object.assign(state.vit, d.vit || {}), vitTime: d.vitTime || state.vitTime, ros: d.ros || {}, rosFree: d.rosFree || {}, stig: d.stig || {}, str: d.str || {}, strOpen: !!d.strOpen });
    if (d.derm && typeof d.derm === "object") state.derm = d.derm;
    if (d.les) state.les = { open: !!d.les.open, draft: Object.assign(lesEmpty(), d.les.draft), list: d.les.list || [] };
    ["#optFlag", "#optPara", "#optNE", "#optHdr", "#incVit", "#optRosRest"].forEach((s, i) => { if (d.opts && typeof d.opts[i] === "boolean") $(s).checked = d.opts[i]; });
    if (d.edited && d.out) { state.edited = true; $("#out").value = d.out; $("#edited").style.display = "block"; }
    if (d.view === "ros") setView("ros");
    return true;
  } catch (e) { console.warn("exam state not restored", e); return false; }
}
function initBridge() {
  let c = null; try { c = JSON.parse(sessionStorage.getItem(EB.CTX_KEY) || "null"); } catch (e) {}
  state.hl = c && c.pid === bridgePid() && Array.isArray(c.systems) ? c.systems : [];
  $("#insDaily").style.display = bridgePid() ? "" : "none";
  $("#insDaily").onclick = () => {
    const txt = $("#out").value.trim(), pid = bridgePid();
    if (!txt) { toast("Nothing to insert yet — click some findings first"); return; }
    if (!pid) { toast("No Daily Note patient is linked to this tab"); return; }
    persist();
    try { sessionStorage.setItem(EB.PENDING_KEY, JSON.stringify({ pid, text: txt, at: Date.now() })); } catch (e) { toast("Could not hand the exam to the Daily Note: " + e.message); return; }
    if (window.HTReturn && HTReturn.go) HTReturn.go();
    else { try { window.parent.postMessage({ type: "HT_GO_NOTEBOOK" }, location.origin); } catch (e) {} }
  };
}

// ---------------------------------------------------------------- wire up
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); setTimeout(() => t.classList.remove("show"), 1600); }

async function copyText(txt) {
  try { await navigator.clipboard.writeText(txt); }
  catch { const ta = document.createElement("textarea"); ta.value = txt; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove(); }
  toast("Copied — paste into your PowerChart note");
}

async function init() {
  renderTemplates();
  const launched = /[?&](code|state|complete)=/.test(location.search) || sessionStorage.getItem("SMART_KEY");
  if (launched && window.FHIR && !window.FHIR_FAILED) {
    try { await loadFhir(await FHIR.oauth2.ready()); }
    catch (e) { console.error(e); $("#pt").textContent = "FHIR error: " + e.message; }
  } else loadDemo();

  initBridge(); restoreState(); renderTemplates(); setView(state.view); if (window.stigRender) stigRender();
  renderVitals(); renderSystems(); build();

  $("#vExam").onclick = () => setView("exam");
  $("#vRos").onclick = () => setView("ros");
  renderRos();
  $("#allNormal").onclick = () => {
    if (state.view === "ros") {
      ROS.forEach(sys => sys.s.forEach((_, i) => { const k = sys.id + "." + i; if (state.ros[k] !== "p") state.ros[k] = "n"; }));
      renderRos(); build(); return;
    }
    SYSTEMS.forEach(s => { if (state.shown.has(s.id)) s.els.forEach(e => { if (!isAbn(s, e)) state.el[key(s.id, e.id)] = "n"; }); });
    renderSystems(); build();
  };
  $("#clearAll").onclick = () => { if (state.view === "ros") { state.ros = {}; state.rosFree = {}; renderRos(); build(); return; } state.el = {}; state.free = {}; state.str = {}; state.stig = {}; state.les.list = []; state.les.draft = lesEmpty(); state.derm = { def: {}, level: "" }; if (window.dmRefresh) dmRefresh(); if (window.stigRender) stigRender(); state.edited = false; $("#edited").style.display = "none"; renderSystems(); build(); };
  ["#optFlag","#optPara","#optNE","#optHdr","#incVit","#optRosRest"].forEach(s => $(s).onchange = build);
  $("#out").oninput = () => { state.edited = true; $("#edited").style.display = "block"; persist(); };
  $("#rebuild").onclick = (e) => { e.preventDefault(); state.edited = false; $("#edited").style.display = "none"; build(); };
  $("#copy").onclick = () => copyText($("#out").value);
  $("#copyAbn").onclick = () => {
    const t = buildText(true);
    copyText(t.split("\n").length > 1 ? t : t + "\nNo abnormal findings selected.");
  };
}

if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", init);
