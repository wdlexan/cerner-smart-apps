/* Tests to review: clinical category lookup (classic script, no DOM): window.TG + module.exports.
   TG.classify(name) -> category id; first matching rule wins, anything unmatched is "other" so no entry is ever dropped. */
(function(root){
'use strict';
var CATS=[
 {id:'lab',label:'Labs & Bloodwork'},
 {id:'img',label:'Imaging'},
 {id:'card',label:'Cardiac & Bedside Diagnostics'},
 {id:'micro',label:'Microbiology & Cultures'},
 {id:'cons',label:'Consults & Procedures'},
 {id:'other',label:'Other / Follow-up'}];
var RULES=[ // order matters: culture before blood/urine labs, imaging before consult/lab words
 ['micro',/cultures?\b|\bC\s*&\s*S\b|sputum|c\.?\s*diff(?:icile)?\b|\bcdiff\b|swabs?\b|\bPCR\b|\bMRSA\b|\bVRE\b|gram\s*stain|sensitivit|respiratory\s*(?:viral\s*)?panel|\bNP\s*swab|covid|influenza|\bRSV\b|legionella|strep\s*(?:antigen|screen)|ova\s*(?:&|and)\s*parasites|stool\s*(?:culture|pathogen)|\bAFB\b|fungal|fungitell|beta-?d-?glucan|galactomannan/i],
 ['img',/\bCXR\b|chest\s*x-?ray|x-?ray|\bXR\b|radiograph|\bCT(?:PA|A|AP)?\b|\bCT\b|cat\s*scan|\bMRI\b|\bMRA\b|\bMRCP\b|ultra-?sound|\bUS\b|\bUSS\b|doppler|\bV\/Q\b|\bVQ\s*scan|bone\s*scan|nuclear|PET|mammogra\w*|fluoroscop\w*|barium|\bKUB\b|\bAXR\b|dexa|imaging/i],
 ['card',/\bECGs?\b|\bEKGs?\b|12-?\s*lead|\bTTE\b|\bTEE\b|echo(?:cardio\w*)?\b|holter|telemetry|\bPFTs?\b|pulmonary function|spirometry|stress\s*test|\bEEG\b|event\s*monitor|cardiac\s*monitor|ABPM|ambulatory\s*BP|sleep\s*study|oximetry|bladder\s*scan/i],
 ['cons',/\bconsult\w*|referral|refer\s+to|cardiology|nephrology|neurology|oncology|rheumatology|hematology|haematology|psychiatry|geriatrics|gastroenterology|pulmonology|endocrinology|urology|orthopaedics|orthopedics|palliative|physio\w*|\bOT\b|dietitian|social\s*work|outreach|endoscopy|\bEGD\b|gastroscopy|colonoscopy|sigmoidoscopy|bronchoscopy|cystoscopy|paracentesis|thoracentesis|lumbar\s*puncture|biops(?:y|ies)|procedure|\bsurgery\b|surgical|\bERCP\b|\bTIPS\b|pleurodesis|drain\w*/i,/\b(?:ID|GI|ICU|LP|IR|ENT)\b/],
 ['lab',/\bCBC\b|\bhgb\b|h(?:a)?emoglobin|\bHb\b|\bK\+|potassium|\bNa\+|sodium|\bcr\b|creatinine|\begfr\b|lactate|troponin|\bINR\b|\bPTT\b|\baPTT\b|fibrinogen|cortisol|\bACTH\b|osmolality|beta-?hydroxybutyrate|\bBHB\b|\bVBG\b|\bABG\b|\bblood\s*gas|urinalysis|\bUA\b|urine\s*(?:Na|lytes|protein|albumin|ACR|osm|electrolytes|microscopy)|\bTSH\b|\bT4\b|\bA1c\b|glucose|\bMg\b|magnesium|phosph\w*|calcium|\bCa\b|\blytes\b|electrolytes|d-?dimer|group\s*(?:&|and)\s*screen|crossmatch|type\s*(?:&|and)\s*screen|\bLFTs?\b|\bALT\b|\bAST\b|bilirubin|lipase|amylase|\bBNP\b|\bNT-?proBNP\b|procalcitonin|\bCRP\b|\bESR\b|ferritin|\biron\b|B12|folate|vitamin|\bPSA\b|\bLDH\b|\bCK\b|albumin|ammonia|serum|\blabs?\b|bloodwork|blood\s*work|level\b|\bWBC\b|platelet|\bplt\b|retic\w*|smear|\bANA\b|ANCA|complement|\bSPEP\b|\bFLC\b|\bHIV\b|hepatitis|serolog\w*|\bTSAT\b|\bPTH\b|\bBUN\b|\burea\b|anion\s*gap|urine\s*output|drug\s*level|vancomycin\s*(?:trough|level)|digoxin\s*level|tacrolimus/i]
];
function classify(name){var n=String(name||'');for(var i=0;i<RULES.length;i++){for(var j=1;j<RULES[i].length;j++){if(RULES[i][j].test(n))return RULES[i][0];}}return 'other';}
function label(id){for(var i=0;i<CATS.length;i++)if(CATS[i].id===id)return CATS[i].label;return CATS[CATS.length-1].label;}
var TG={CATS:CATS,classify:classify,label:label};
if(typeof module!=='undefined'&&module.exports)module.exports=TG;
root.TG=TG;
})(typeof window!=='undefined'?window:globalThis);
