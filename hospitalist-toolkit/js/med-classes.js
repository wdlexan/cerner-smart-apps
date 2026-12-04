/* Medication class lookup (classic script, no DOM): window.MC + module.exports.
   Maps Canadian inpatient generic + brand names to a therapeutic group and sub-class.
   Local regex dictionary only; unrecognized drugs go to "Other / Unclassified" so nothing is dropped.
   Unverified decision support: check the sub-class lists against local formulary. */
(function(root){
'use strict';
var G=[
 {id:'ac',label:'Anticoagulants & Antiplatelets'},
 {id:'cv',label:'Cardiovascular & Diuretics'},
 {id:'en',label:'Diabetes & Endocrine'},
 {id:'ai',label:'Anti-Infectives'},
 {id:'cns',label:'Neuro, Psych & Analgesics (Delirium / Fall Risk)'},
 {id:'resp',label:'Respiratory'},
 {id:'gi',label:'GI & Electrolytes / Supplements'},
 {id:'oth',label:'Other / Unclassified'}];
/* [group, subclass, regex, duplicate-warning label (only for sub-classes where two drugs at once is a red flag)]; first match wins, so specific entries precede broad ones */
var S=[
 ['ai','Antifungal',/\b(nystatin|fluconazole|voriconazole|posaconazole|isavuconazole|itraconazole|micafungin|caspofungin|anidulafungin|amphotericin|terbinafine|diflucan)\b/i],
 ['ac','Anticoagulant (DOAC)',/\b(apixaban|rivaroxaban|edoxaban|dabigatran|eliquis|xarelto|lixiana|savaysa|pradaxa)\b/i,'anticoagulants'],
 ['ac','Anticoagulant (warfarin)',/\b(warfarin|coumadin|jantoven)\b/i,'anticoagulants'],
 ['ac','Anticoagulant (heparin / LMWH)',/\b(enoxaparin|dalteparin|tinzaparin|fondaparinux|lovenox|fragmin|innohep|arixtra|heparin|argatroban|bivalirudin)\b(?![^,]*\b(flush|lock)\b)/i,'anticoagulants'],
 ['ac','Antiplatelet (ASA)',/\b(aspirin|ASA|acetylsalicylic|entrophen|ecasa)\b/i],
 ['ac','Antiplatelet (P2Y12)',/\b(clopidogrel|ticagrelor|prasugrel|plavix|brilinta|effient|ticlopidine)\b/i,'P2Y12 inhibitors'],
 ['ac','Antiplatelet (other)',/\b(dipyridamole|cilostazol|pentoxifylline|aggrenox)\b/i],
 ['en','Insulin',/\b(insulin|glargine|detemir|degludec|lispro|aspart|glulisine|NPH|humulin|novolin|lantus|toujeo|basaglar|levemir|tresiba|humalog|novorapid|apidra|fiasp|trurapi)\b/i],
 ['en','SGLT2 inhibitor',/\b(empagliflozin|dapagliflozin|canagliflozin|ertugliflozin|jardiance|farxiga|invokana|synjardy|xigduo)\b/i],
 ['en','GLP-1 / DPP-4',/\b(semaglutide|liraglutide|dulaglutide|exenatide|tirzepatide|ozempic|rybelsus|victoza|trulicity|mounjaro|sitagliptin|linagliptin|saxagliptin|alogliptin|januvia|trajenta|onglyza)\b/i],
 ['en','Metformin / sulfonylurea',/\b(metformin|glucophage|gliclazide|glyburide|glimepiride|diamicron|pioglitazone|repaglinide|acarbose)\b/i],
 ['en','Systemic steroid',/\b(prednisone|prednisolone|dexamethasone|methylprednisolone|hydrocortisone|fludrocortisone|solu-?medrol|solu-?cortef|decadron|cortef)\b/i],
 ['en','Thyroid / other endocrine',/\b(levothyroxine|synthroid|eltroxin|liothyronine|methimazole|propylthiouracil|cabergoline|desmopressin|tolvaptan)\b/i],
 ['ai','Antiviral',/\b(acyclovir|aciclovir|valacyclovir|valganciclovir|ganciclovir|famciclovir|oseltamivir|remdesivir|nirmatrelvir|paxlovid|tamiflu|zovirax|valtrex|baloxavir|tenofovir|emtricitabine|dolutegravir|bictegravir|biktarvy)\b/i],
 ['ai','Antibiotic',/\b(\w*cillin|\w*cillin-?\w*|cefazolin|ceftriaxone|cefuroxime|cephalexin|cefalexin|cefixime|cefprozil|cefotaxime|ceftazidime|cefepime|cefoxitin|cefadroxil|ceftaroline|ancef|keflex|rocephin|pip-?tazo|tazocin|tazobactam|clavulan\w*|clavulin|meropenem|ertapenem|imipenem|vancomycin|azithromycin|clarithromycin|erythromycin|clindamycin|gentamicin|tobramycin|amikacin|ciprofloxacin|levofloxacin|moxifloxacin|doxycycline|minocycline|tigecycline|metronidazole|flagyl|sulfamethoxazole|trimethoprim|TMP-?SMX|septra|bactrim|nitrofurantoin|macrobid|fosfomycin|linezolid|daptomycin|rifampin|rifampicin|rifaximin|isoniazid|ethambutol|pyrazinamide|colistin|polymyxin|cloxacillin|cotrimoxazole|fusidic|mupirocin)\b/i],
 ['cns','Opioid',/\b(morphine|hydromorphone|oxycodone|fentanyl|codeine|tramadol|methadone|buprenorphine|tapentadol|meperidine|dilaudid|percocet|oxycontin|oxy-?ir|statex|zomorph|kadian|suboxone|tylenol\s*#?\s*[1-4]|cocodamol|co-?codamol)\b/i,'opioids'],
 ['cns','Benzodiazepine',/\b(\w*azepam|\w*azolam|clonazepam|lorazepam|diazepam|oxazepam|temazepam|alprazolam|midazolam|clobazam|ativan|rivotril|valium|serax|xanax|restoril)\b/i,'benzodiazepines'],
 ['cns','Z-drug / sedative',/\b(zopiclone|zolpidem|eszopiclone|imovane|sublinox|melatonin|doxepin|zaleplon)\b/i,'Z-drugs / hypnotics'],
 ['cns','Antipsychotic',/\b(quetiapine|olanzapine|risperidone|haloperidol|aripiprazole|clozapine|paliperidone|ziprasidone|loxapine|chlorpromazine|methotrimeprazine|levomepromazine|seroquel|zyprexa|risperdal|haldol|nozinan)\b/i,'antipsychotics'],
 ['cns','Antidepressant',/\b(sertraline|citalopram|escitalopram|fluoxetine|paroxetine|fluvoxamine|venlafaxine|desvenlafaxine|duloxetine|mirtazapine|trazodone|bupropion|amitriptyline|nortriptyline|imipramine|vortioxetine|zoloft|cipralex|celexa|effexor|cymbalta|remeron|wellbutrin)\b/i,'antidepressants'],
 ['cns','Gabapentinoid',/\b(gabapentin|pregabalin|neurontin|lyrica)\b/i],
 ['cns','Anticonvulsant',/\b(levetiracetam|brivaracetam|lacosamide|phenytoin|fosphenytoin|valpro\w*|divalproex|carbamazepine|lamotrigine|topiramate|oxcarbazepine|phenobarbital|primidone|keppra|dilantin|epival|tegretol|lamictal|vimpat|zonisamide|perampanel)\b/i],
 ['cns','Non-opioid analgesic',/\b(acetaminophen|paracetamol|tylenol|ibuprofen|naproxen|ketorolac|celecoxib|diclofenac|indomethacin|meloxicam|toradol|advil|motrin|aleve|ketamine|lidocaine\s*(patch|5)|nsaid)\b/i],
 ['cns','Dementia / Parkinson / other CNS',/\b(donepezil|rivastigmine|galantamine|memantine|aricept|exelon|levodopa|carbidopa|sinemet|pramipexole|ropinirole|rasagiline|amantadine|benztropine|baclofen|tizanidine|cyclobenzaprine|methocarbamol|oxybutynin|tolterodine|solifenacin|trospium|ditropan)\b/i],
 ['resp','Beta-agonist / anticholinergic inhaler',/\b(salbutamol|albuterol|terbutaline|ipratropium|tiotropium|umeclidinium|glycopyrronium|aclidinium|formoterol|salmeterol|indacaterol|vilanterol|olodaterol|ventolin|atrovent|spiriva|combivent|duoneb|ultibro|anoro|inspiolto|breztri|symbicort|advair|breo|trelegy|zenhale|turbuhaler|puffer|MDI)\b/i],
 ['resp','Inhaled steroid / other',/\b(budesonide|fluticasone|beclomethasone|ciclesonide|mometasone|pulmicort|flovent|qvar|alvesco|asmanex|montelukast|singulair|theophylline|roflumilast|acetylcysteine|guaifenesin|dextromethorphan|nebuli[sz]\w*)\b/i],
 ['cv','Beta-blocker',/\b(\w+olol|bisoprolol|carvedilol|labetalol|nebivolol|sotalol|lopressor|metoprolol|atenolol|propranolol|nadolol|coreg|bisoprol|tenormin)\b/i,'beta-blockers'],
 ['cv','ACEi / ARB / ARNI',/\b(\w+pril|\w+sartan|sacubitril|entresto|altace|vasotec|zestril|prinivil|diovan|atacand|micardis|cozaar|avapro|olmesartan|tritace)\b/i,'ACEi / ARB / ARNI'],
 ['cv','Loop diuretic',/\b(furosemide|bumetanide|torsemide|torasemide|ethacrynic|lasix|demadex)\b/i,'loop diuretics'],
 ['cv','Thiazide / MRA / other diuretic',/\b(hydrochlorothiazide|HCTZ|chlorthalidone|indapamide|metolazone|spironolactone|eplerenone|finerenone|amiloride|triamterene|acetazolamide|aldactone|inspra|lasix)\b/i],
 ['cv','Calcium channel blocker',/\b(\w+dipine|diltiazem|verapamil|cardizem|norvasc|adalat|isoptin)\b/i],
 ['cv','Nitrate / vasodilator',/\b(nitroglycerin|glyceryl\s*trinitrate|GTN|nitro\b|isosorbide|hydralazine|minoxidil|ranolazine|nitrolingual|imdur|apresoline|midodrine|clonidine|doxazosin|prazosin|terazosin|methyldopa|catapres)\b/i],
 ['cv','Digoxin / antiarrhythmic',/\b(digoxin|amiodarone|flecainide|propafenone|dronedarone|procainamide|lanoxin|cordarone|ivabradine|vernakalant)\b/i],
 ['cv','Statin / lipid',/\b(\w+vastatin|\w+statin|ezetimibe|fenofibrate|gemfibrozil|bezafibrate|evolocumab|alirocumab|lipitor|crestor|zocor|ezetrol|repatha|icosapent)\b/i],
 ['gi','Proton-pump inhibitor',/\b(\w+prazole|pantoloc|losec|nexium|prevacid|pariet|dexlansoprazole|PPI)\b/i,'PPIs'],
 ['gi','H2 blocker / antacid',/\b(famotidine|ranitidine|cimetidine|nizatidine|pepcid|sucralfate|antacid|maalox|gaviscon|misoprostol|tums)\b/i],
 ['gi','Antiemetic',/\b(ondansetron|metoclopramide|prochlorperazine|domperidone|dimenhydrinate|gravol|maxeran|zofran|stemetil|granisetron|aprepitant|promethazine|scopolamine|nabilone|droperidol)\b/i],
 ['gi','Bowel regimen / GI',/\b(senna|sennosides|lactulose|polyethylene\s*glycol|PEG\s*3350|peg-?lax|lax-?a-?day|restoralax|docusate|colace|bisacodyl|dulcolax|glycerin|psyllium|metamucil|loperamide|imodium|ursodiol|mesalamine|mesalazine|5-?ASA|sulfasalazine|simethicone|pancrelipase|creon|fleet|enema|sennokot|senokot|pegylyte|picosulfate|prucalopride)\b/i],
 ['gi','Potassium / magnesium / calcium / phosphate',/\b(potassium|K-?dur|slow-?k|klor|kcl|magnesium|mag-?ox|mgso4|calcium|caltrate|tums|phosphate|phos-?lo|k-?phos|sodium\s*bicarbonate|sodium\s*chloride\s*tab|sevelamer|calcitriol|alfacalcidol|cinacalcet|sodium\s*polystyrene|kayexalate|patiromer|veltassa|lokelma)\b/i],
 ['gi','Vitamin / iron / supplement',/\b(vitamin|vit\.?\s*[a-kA-K]\d*|cholecalciferol|ergocalciferol|d3|folic|folate|thiamine|cyanocobalamin|B-?12|B-?complex|multivit\w*|iron|ferrous|ferric|venofer|monoferric|ferritin|zinc|vitamin\s*c|ascorbic|omega-?3|fish\s*oil|pyridoxine|nicotinamide|phytonadione|melatonin|oral\s*nutrition)\b/i],
];
function norm(n){return String(n||'').replace(/\s+/g,' ').trim();}
function classify(name,extra){
  var n=norm(name);
  if(!n)return {group:'oth',label:G[7].label,sub:'Unclassified',dup:null,key:''};
  if(extra&&extra.length&&/\b(\w{4,})\b/.test(n)){ // names on the notebook's Antibiotics tab always count as anti-infectives
    for(var j=0;j<extra.length;j++){var e=norm(extra[j]).toLowerCase().split(/[\s,(]/)[0];if(e.length>=4&&n.toLowerCase().indexOf(e)>=0){return {group:'ai',label:G[3].label,sub:'Antibiotic',dup:null,key:e};}}
  }
  for(var i=0;i<S.length;i++){var m=n.match(S[i][2]);if(m){return {group:S[i][0],label:labelOf(S[i][0]),sub:S[i][1],dup:S[i][3]||null,key:m[0].toLowerCase()};}}
  return {group:'oth',label:G[7].label,sub:'Unclassified',dup:null,key:''};
}
function labelOf(id){for(var i=0;i<G.length;i++)if(G[i].id===id)return G[i].label;return id;}
function isHeld(m){return /\bheld?\b|hold/i.test((m&&m.dc||'')+' '+(m&&m.group||''));}
function isStopped(m){return /stop|discontinu/i.test((m&&m.dc||'')+' '+(m&&m.group||''));}
/* group a list of {m,i} (or plain meds) into ordered class sections; empty sections are omitted */
function groupMeds(items,abxNames){
  var by={};G.forEach(function(g){by[g.id]={id:g.id,label:g.label,items:[]};});
  items.forEach(function(it){var m=it&&it.m?it.m:it;var c=classify(m&&m.name,abxNames);by[c.group].items.push(it&&it.m?{m:it.m,i:it.i,cls:c}:{m:m,cls:c});});
  return G.map(function(g){return by[g.id];}).filter(function(g){return g.items.length;});
}
/* duplicate-class warnings among ACTIVE meds (not stopped / held); only distinct drugs within a high-risk sub-class count */
function dupWarnings(meds,abxNames,isInpt){
  var act=(meds||[]).filter(function(m){return m&&m.name&&!isStopped(m)&&!isHeld(m);});
  var inpt=isInpt?act.filter(function(m){return isInpt(m.group);}):[];
  if(inpt.length)act=inpt; // compare against what is actually ordered in hospital when there is an inpatient list
  var by={};
  act.forEach(function(m){var c=classify(m.name,abxNames);if(!c.dup)return;var k=c.dup,d=c.key;(by[k]=by[k]||{}) [d]=m.name;});
  var out=[];Object.keys(by).forEach(function(k){var names=Object.keys(by[k]).map(function(d){return norm(by[k][d]).replace(/\s*\(.*?\)\s*/g,' ').trim();});
    if(names.length>1)out.push({cls:k,names:names,text:'Duplicate class: '+names.length+' '+k+' ('+names.join(' + ')+')'});});
  return out;
}
/* clean grouped text for exports: "CLASS (n)" then "- name dose freq [HELD]" */
function exportLines(meds,fmt,abxNames){
  var f=fmt||function(m){return norm([m.name,m.dose,m.freq].filter(Boolean).join(' '));};
  var o=[];groupMeds(meds,abxNames).forEach(function(g){o.push(g.label+' ('+g.items.length+'):');g.items.forEach(function(it){var m=it.m;o.push('- '+f(m)+(isHeld(m)?' [HELD]':(m.dc&&m.dc!=='Continue'?' ['+m.dc+']':'')));});});
  return o;
}
var MC={GROUPS:G,SUBCLASSES:S,classify:classify,groupMeds:groupMeds,dupWarnings:dupWarnings,exportLines:exportLines,isHeld:isHeld,isStopped:isStopped,labelOf:labelOf,
  getMode:function(){try{return root.localStorage&&root.localStorage.getItem('tk_meds_view')==='flat'?'flat':'class';}catch(e){return 'class';}},
  setMode:function(v){try{root.localStorage&&root.localStorage.setItem('tk_meds_view',v==='flat'?'flat':'class');}catch(e){}}};
if(typeof module!=='undefined'&&module.exports)module.exports=MC;
root.MC=MC;
})(typeof window!=='undefined'?window:globalThis);
