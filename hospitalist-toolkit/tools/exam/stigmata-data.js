/* Clinical Stigmata & Syndrome Clusters: data only (classic script, window.DEFAULT_STIGMATA + module.exports).
   The drawer (stigmata-ui.js) builds its syndrome list, body-region filters and note wiring from this array, so adding a syndrome
   means adding rows here and nothing else. To add rows without editing this file, set window.STIGMATA_EXTRA = [...] before app.js.
   Schema: { id (unique), syndrome, region, targetSystem, name, pearl, noteText, negativeText }
     region        one of: HEENT / Face | Hands / Nails | Skin | Chest / CV | Abdomen | MSK / Neuro (any new text becomes a new filter)
     targetSystem  the exam section the finding is written under: GI, CV, HEENT, Skin, MSK, Neuro, Resp, General, ...
                   (or an exam section id such as abdo / cvs); see STIG_SYS in stigmata-ui.js
   Starter content: unverified teaching pearls, check against your own references. */
const DEFAULT_STIGMATA = [
 {
  "id": "cirrhosis-caput-medusae",
  "syndrome": "Cirrhosis / Chronic Liver Disease",
  "region": "Abdomen",
  "targetSystem": "GI",
  "name": "Caput medusae",
  "pearl": "Dilated periumbilical veins radiating outward with flow away from umbilicus",
  "noteText": "Caput medusae present",
  "negativeText": "no caput medusae"
 },
 {
  "id": "cirrhosis-ascites",
  "syndrome": "Cirrhosis / Chronic Liver Disease",
  "region": "Abdomen",
  "targetSystem": "GI",
  "name": "Ascites",
  "pearl": "Distended flanks, shifting dullness, fluid wave",
  "noteText": "Ascites present (shifting dullness)",
  "negativeText": "no ascites"
 },
 {
  "id": "cirrhosis-splenomegaly",
  "syndrome": "Cirrhosis / Chronic Liver Disease",
  "region": "Abdomen",
  "targetSystem": "GI",
  "name": "Splenomegaly",
  "pearl": "Palpable spleen tip suggests portal hypertension",
  "noteText": "Splenomegaly present",
  "negativeText": "no splenomegaly"
 },
 {
  "id": "cirrhosis-spider-angiomata",
  "syndrome": "Cirrhosis / Chronic Liver Disease",
  "region": "Skin",
  "targetSystem": "Skin",
  "name": "Spider angiomata",
  "pearl": "Central arteriole with radiating vessels that blanch on pressure; upper trunk, face, arms; more than 3 is abnormal",
  "noteText": "Spider angiomata present",
  "negativeText": "no spider angiomata"
 },
 {
  "id": "cirrhosis-jaundice",
  "syndrome": "Cirrhosis / Chronic Liver Disease",
  "region": "Skin",
  "targetSystem": "Skin",
  "name": "Jaundice / scleral icterus",
  "pearl": "Best seen in natural light on sclerae and under the tongue; bilirubin usually above 40 µmol/L",
  "noteText": "Jaundice present",
  "negativeText": "no jaundice"
 },
 {
  "id": "cirrhosis-palmar-erythema",
  "syndrome": "Cirrhosis / Chronic Liver Disease",
  "region": "Hands / Nails",
  "targetSystem": "Skin",
  "name": "Palmar erythema",
  "pearl": "Erythema of thenar and hypothenar eminences with sparing of the centre of the palm",
  "noteText": "Palmar erythema present",
  "negativeText": "no palmar erythema"
 },
 {
  "id": "cirrhosis-dupuytren",
  "syndrome": "Cirrhosis / Chronic Liver Disease",
  "region": "Hands / Nails",
  "targetSystem": "MSK",
  "name": "Dupuytren contracture",
  "pearl": "Palmar fascia thickening with fixed flexion of ring and little fingers",
  "noteText": "Dupuytren contracture present",
  "negativeText": "no Dupuytren contracture"
 },
 {
  "id": "cirrhosis-terry-nails",
  "syndrome": "Cirrhosis / Chronic Liver Disease",
  "region": "Hands / Nails",
  "targetSystem": "Skin",
  "name": "Terry nails / leukonychia",
  "pearl": "Proximal nail white with a narrow pink distal band",
  "noteText": "Terry nails present",
  "negativeText": "no Terry nails"
 },
 {
  "id": "cirrhosis-gynecomastia",
  "syndrome": "Cirrhosis / Chronic Liver Disease",
  "region": "Chest / CV",
  "targetSystem": "GI",
  "name": "Gynecomastia",
  "pearl": "Palpable glandular breast tissue in men; hyperestrogenism or spironolactone",
  "noteText": "Gynecomastia present",
  "negativeText": "no gynecomastia"
 },
 {
  "id": "cirrhosis-parotid",
  "syndrome": "Cirrhosis / Chronic Liver Disease",
  "region": "HEENT / Face",
  "targetSystem": "HEENT",
  "name": "Parotid enlargement",
  "pearl": "Bilateral painless swelling, classically alcohol related",
  "noteText": "Parotid enlargement present",
  "negativeText": "no parotid enlargement"
 },
 {
  "id": "cirrhosis-asterixis",
  "syndrome": "Cirrhosis / Chronic Liver Disease",
  "region": "MSK / Neuro",
  "targetSystem": "Neuro",
  "name": "Asterixis",
  "pearl": "Arms outstretched, wrists dorsiflexed for 30 s; flapping lapses of posture suggest hepatic encephalopathy",
  "noteText": "Asterixis present",
  "negativeText": "no asterixis"
 },
 {
  "id": "ie-new-murmur",
  "syndrome": "Infective Endocarditis",
  "region": "Chest / CV",
  "targetSystem": "CV",
  "name": "New or changing murmur",
  "pearl": "Regurgitant murmur (aortic or mitral) that is new or changed in a febrile patient",
  "noteText": "New regurgitant murmur present",
  "negativeText": "no new murmur"
 },
 {
  "id": "ie-splinter",
  "syndrome": "Infective Endocarditis",
  "region": "Hands / Nails",
  "targetSystem": "Skin",
  "name": "Splinter hemorrhages",
  "pearl": "Thin linear dark streaks under the distal nail; non-specific alone, trauma is common",
  "noteText": "Splinter hemorrhages present",
  "negativeText": "no splinter hemorrhages"
 },
 {
  "id": "ie-janeway",
  "syndrome": "Infective Endocarditis",
  "region": "Hands / Nails",
  "targetSystem": "Skin",
  "name": "Janeway lesions",
  "pearl": "Painless flat erythematous or hemorrhagic macules on palms and soles (septic emboli)",
  "noteText": "Janeway lesions present",
  "negativeText": "no Janeway lesions"
 },
 {
  "id": "ie-osler",
  "syndrome": "Infective Endocarditis",
  "region": "Hands / Nails",
  "targetSystem": "Skin",
  "name": "Osler nodes",
  "pearl": "Painful raised nodules on finger and toe pads (immune complex)",
  "noteText": "Osler nodes present",
  "negativeText": "no Osler nodes"
 },
 {
  "id": "ie-roth",
  "syndrome": "Infective Endocarditis",
  "region": "HEENT / Face",
  "targetSystem": "HEENT",
  "name": "Roth spots",
  "pearl": "Retinal hemorrhages with pale centres on fundoscopy",
  "noteText": "Roth spots present",
  "negativeText": "no Roth spots"
 },
 {
  "id": "ie-conj-petechiae",
  "syndrome": "Infective Endocarditis",
  "region": "HEENT / Face",
  "targetSystem": "HEENT",
  "name": "Conjunctival petechiae",
  "pearl": "Petechiae on the palpebral conjunctivae; evert the lids",
  "noteText": "Conjunctival petechiae present",
  "negativeText": "no conjunctival petechiae"
 },
 {
  "id": "ie-splenomegaly",
  "syndrome": "Infective Endocarditis",
  "region": "Abdomen",
  "targetSystem": "GI",
  "name": "Splenomegaly",
  "pearl": "Seen in subacute disease",
  "noteText": "Splenomegaly present",
  "negativeText": "no splenomegaly"
 },
 {
  "id": "thyro-lid-lag",
  "syndrome": "Hyperthyroidism / Graves Disease",
  "region": "HEENT / Face",
  "targetSystem": "HEENT",
  "name": "Lid lag",
  "pearl": "Upper lid lags behind the eye as the patient follows a finger downward",
  "noteText": "Lid lag present",
  "negativeText": "no lid lag"
 },
 {
  "id": "thyro-exophthalmos",
  "syndrome": "Hyperthyroidism / Graves Disease",
  "region": "HEENT / Face",
  "targetSystem": "HEENT",
  "name": "Exophthalmos / proptosis",
  "pearl": "Visible sclera above the iris; specific to Graves orbitopathy",
  "noteText": "Exophthalmos present",
  "negativeText": "no exophthalmos"
 },
 {
  "id": "thyro-goitre",
  "syndrome": "Hyperthyroidism / Graves Disease",
  "region": "HEENT / Face",
  "targetSystem": "HEENT",
  "name": "Goitre / thyroid bruit",
  "pearl": "Diffuse enlargement with bruit favours Graves",
  "noteText": "Goitre present",
  "negativeText": "no goitre"
 },
 {
  "id": "thyro-tremor",
  "syndrome": "Hyperthyroidism / Graves Disease",
  "region": "MSK / Neuro",
  "targetSystem": "Neuro",
  "name": "Fine postural tremor",
  "pearl": "Fine, rapid tremor of outstretched hands",
  "noteText": "Fine postural tremor present",
  "negativeText": "no fine tremor"
 },
 {
  "id": "thyro-hyperreflexia",
  "syndrome": "Hyperthyroidism / Graves Disease",
  "region": "MSK / Neuro",
  "targetSystem": "Neuro",
  "name": "Brisk reflexes",
  "pearl": "Brisk reflexes with a rapid relaxation phase",
  "noteText": "Brisk reflexes present",
  "negativeText": "no brisk reflexes"
 },
 {
  "id": "thyro-warm-skin",
  "syndrome": "Hyperthyroidism / Graves Disease",
  "region": "Skin",
  "targetSystem": "Skin",
  "name": "Warm, moist skin",
  "pearl": "Warm, smooth, moist skin",
  "noteText": "Warm moist skin",
  "negativeText": "no warm moist skin"
 },
 {
  "id": "thyro-onycholysis",
  "syndrome": "Hyperthyroidism / Graves Disease",
  "region": "Hands / Nails",
  "targetSystem": "Skin",
  "name": "Onycholysis (Plummer nails)",
  "pearl": "Distal nail separation from the nail bed",
  "noteText": "Onycholysis present",
  "negativeText": "no onycholysis"
 },
 {
  "id": "thyro-pretibial",
  "syndrome": "Hyperthyroidism / Graves Disease",
  "region": "Skin",
  "targetSystem": "Skin",
  "name": "Pretibial myxedema",
  "pearl": "Non-pitting, indurated plaques over the shins; Graves specific",
  "noteText": "Pretibial myxedema present",
  "negativeText": "no pretibial myxedema"
 },
 {
  "id": "thyro-afib",
  "syndrome": "Hyperthyroidism / Graves Disease",
  "region": "Chest / CV",
  "targetSystem": "CV",
  "name": "Tachycardia / irregular rhythm",
  "pearl": "Resting tachycardia or atrial fibrillation",
  "noteText": "Tachycardia or irregular rhythm present",
  "negativeText": "no tachycardia or irregular rhythm"
 },
 {
  "id": "rhf-jvp",
  "syndrome": "Right Heart Failure / Volume Overload",
  "region": "Chest / CV",
  "targetSystem": "CV",
  "name": "Raised JVP",
  "pearl": "Measure vertical height above the sternal angle at 45 degrees; above 3 cm is raised",
  "noteText": "JVP raised",
  "negativeText": "JVP not raised"
 },
 {
  "id": "rhf-hjr",
  "syndrome": "Right Heart Failure / Volume Overload",
  "region": "Chest / CV",
  "targetSystem": "CV",
  "name": "Hepatojugular reflux",
  "pearl": "Sustained rise in JVP with 10 s of RUQ pressure",
  "noteText": "Hepatojugular reflux positive",
  "negativeText": "no hepatojugular reflux"
 },
 {
  "id": "rhf-edema",
  "syndrome": "Right Heart Failure / Volume Overload",
  "region": "MSK / Neuro",
  "targetSystem": "MSK",
  "name": "Pitting edema",
  "pearl": "Pits on firm pressure over tibia or sacrum; note the level reached",
  "noteText": "Pitting edema present",
  "negativeText": "no pitting edema"
 },
 {
  "id": "rhf-hepatomegaly",
  "syndrome": "Right Heart Failure / Volume Overload",
  "region": "Abdomen",
  "targetSystem": "GI",
  "name": "Tender hepatomegaly",
  "pearl": "Congestive, smooth, tender liver edge, may be pulsatile with TR",
  "noteText": "Tender hepatomegaly present",
  "negativeText": "no hepatomegaly"
 },
 {
  "id": "rhf-ascites",
  "syndrome": "Right Heart Failure / Volume Overload",
  "region": "Abdomen",
  "targetSystem": "GI",
  "name": "Ascites",
  "pearl": "Shifting dullness; congestive ascites is usually accompanied by raised JVP",
  "noteText": "Ascites present",
  "negativeText": "no ascites"
 },
 {
  "id": "rhf-s3",
  "syndrome": "Right Heart Failure / Volume Overload",
  "region": "Chest / CV",
  "targetSystem": "CV",
  "name": "S3 gallop",
  "pearl": "Low-pitched early diastolic sound at the apex, best heard with the bell",
  "noteText": "S3 gallop present",
  "negativeText": "no S3 gallop"
 },
 {
  "id": "rhf-cyanosis",
  "syndrome": "Right Heart Failure / Volume Overload",
  "region": "HEENT / Face",
  "targetSystem": "HEENT",
  "name": "Peripheral cyanosis / cool extremities",
  "pearl": "Cool, dusky extremities suggest low output",
  "noteText": "Cool, cyanotic extremities",
  "negativeText": "no peripheral cyanosis"
 },
 {
  "id": "lung-clubbing",
  "syndrome": "Chronic Hypoxia / Lung Disease",
  "region": "Hands / Nails",
  "targetSystem": "Skin",
  "name": "Digital clubbing",
  "pearl": "Loss of the Lamb (Schamroth) window; angle above 180 degrees; consider lung cancer, ILD, bronchiectasis, cirrhosis",
  "noteText": "Digital clubbing present",
  "negativeText": "no digital clubbing"
 },
 {
  "id": "lung-central-cyanosis",
  "syndrome": "Chronic Hypoxia / Lung Disease",
  "region": "HEENT / Face",
  "targetSystem": "HEENT",
  "name": "Central cyanosis",
  "pearl": "Blue tongue and lips; needs about 50 g/L deoxygenated Hb",
  "noteText": "Central cyanosis present",
  "negativeText": "no central cyanosis"
 },
 {
  "id": "lung-nicotine",
  "syndrome": "Chronic Hypoxia / Lung Disease",
  "region": "Hands / Nails",
  "targetSystem": "Skin",
  "name": "Nicotine staining",
  "pearl": "Yellow-brown discoloration of fingers",
  "noteText": "Nicotine staining present",
  "negativeText": "no nicotine staining"
 },
 {
  "id": "lung-co2-flap",
  "syndrome": "Chronic Hypoxia / Lung Disease",
  "region": "MSK / Neuro",
  "targetSystem": "Neuro",
  "name": "CO2 retention flap",
  "pearl": "Coarse flapping tremor with warm hands, bounding pulse and headache",
  "noteText": "CO2 retention flap present",
  "negativeText": "no CO2 retention flap"
 },
 {
  "id": "lung-barrel",
  "syndrome": "Chronic Hypoxia / Lung Disease",
  "region": "Chest / CV",
  "targetSystem": "Resp",
  "name": "Hyperinflated / barrel chest",
  "pearl": "Increased AP diameter, reduced cricosternal distance, hyperresonance",
  "noteText": "Hyperinflated chest present",
  "negativeText": "no hyperinflation"
 },
 {
  "id": "lung-pursed",
  "syndrome": "Chronic Hypoxia / Lung Disease",
  "region": "Chest / CV",
  "targetSystem": "Resp",
  "name": "Pursed-lip breathing / accessory muscle use",
  "pearl": "Tripod posture, intercostal and sternocleidomastoid recruitment",
  "noteText": "Accessory muscle use present",
  "negativeText": "no accessory muscle use"
 },
 {
  "id": "lung-cor",
  "syndrome": "Chronic Hypoxia / Lung Disease",
  "region": "Chest / CV",
  "targetSystem": "CV",
  "name": "Signs of cor pulmonale",
  "pearl": "Raised JVP, loud P2, parasternal heave, peripheral edema",
  "noteText": "Signs of cor pulmonale present",
  "negativeText": "no signs of cor pulmonale"
 }
];
if (typeof window !== "undefined") window.DEFAULT_STIGMATA = DEFAULT_STIGMATA;
if (typeof module !== "undefined" && module.exports) module.exports = { DEFAULT_STIGMATA };
