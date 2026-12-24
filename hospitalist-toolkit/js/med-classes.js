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
 ['resp','Antihistamine',/\b(cetirizine|loratadine|desloratadine|fexofenadine|diphenhydramine|hydroxyzine|bilastine|rupatadine|reactine|claritin|benadryl|atarax|aerius|allegra)\b/i],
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
/* generic ingredient from the formulary catalog (js/formulary.js), '' when it is not loaded or does not know the name */
function catalogName(m){var F=root.FormularyCatalog;return F&&F.ready()?F.resolve(cleanName(m)):'';}
/* duplicate-class warnings among ACTIVE meds (not stopped / held); only distinct drugs within a high-risk sub-class count */
function dupWarnings(meds,abxNames,isInpt){
  var act=(meds||[]).filter(function(m){return m&&m.name&&!isStopped(m)&&!isHeld(m);});
  var inpt=isInpt?act.filter(function(m){return isInpt(m.group);}):[];
  if(inpt.length)act=inpt; // compare against what is actually ordered in hospital when there is an inpatient list
  var by={};
  act.forEach(function(m){var c=classify(m.name,abxNames);if(!c.dup)return;var k=c.dup,d=catalogName(m)||c.key;   /* brand and generic count as one drug */(by[k]=by[k]||{}) [d]=m.name;});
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
/* ---- Therapeutic duplication detector: ingredient + pharmacological sub-class overlap among ACTIVE inpatient meds ----
   MC.dupDetect(meds,{isInpt}) -> {groups:[{id,title,sev,tip,members:[{med,name,sub,ing}],detail,text}], byMed(med)->groups[]}
   Brand names and combination products expand to every ingredient (Symbicort = budesonide ICS + formoterol LABA), so a rescue
   SABA with a controller LABA / ICS never triggers: only meds sharing the SAME sub-class (or the same ingredient) do.
   Unverified decision support: check the lists against local formulary. */
var NONINH=/\b(nasal|intranasal|rhinocort|flonase|nasonex|avamys|topical|cream|ointment|lotion|enema|rectal|entocort|uceris|ophth\w*|eye|otic|ear)\b/i;
var TOPIC=/\b(gel|cream|patch|topical|ophth\w*|eye|drops?|emulgel|pennsaid|lotion)\b/i;
/* [key, regex, sub-class tokens, flags]  flags: i = inhaled forms only, t = not topical / eye forms, a = flag duplicates across any route / PRN status */
var ING=[
 ['salbutamol',/\b(salbutamol|albuterol|ventolin|airomir|proair)\b/i,['SABA'],'i'],
 ['terbutaline',/\b(terbutaline|bricanyl)\b/i,['SABA'],'i'],
 ['ipratropium',/\b(ipratropium|atrovent)\b/i,['SAMA'],'i'],
 ['vilanterol',/\b(vilanterol)\b/i,['LABA'],'i'],
 ['formoterol',/\b(formoterol|oxeze|foradil)\b/i,['LABA'],'i'],
 ['salmeterol',/\b(salmeterol|serevent)\b/i,['LABA'],'i'],
 ['indacaterol',/\b(indacaterol|onbrez)\b/i,['LABA'],'i'],
 ['olodaterol',/\b(olodaterol|striverdi)\b/i,['LABA'],'i'],
 ['umeclidinium',/\b(umeclidinium|incruse)\b/i,['LAMA'],'i'],
 ['tiotropium',/\b(tiotropium|spiriva)\b/i,['LAMA'],'i'],
 ['glycopyrronium',/\b(glycopyrronium|seebri|glycopyrrolate\s*(inh\w*|mdi|neb\w*))\b/i,['LAMA'],'i'],
 ['aclidinium',/\b(aclidinium|tudorza)\b/i,['LAMA'],'i'],
 ['budesonide',/\b(budesonide|pulmicort)\b/i,['ICS'],'i'],
 ['fluticasone',/\b(fluticasone|flovent|arnuity)\b/i,['ICS'],'i'],
 ['beclomethasone',/\b(beclomethasone|beclometasone|qvar)\b/i,['ICS'],'i'],
 ['ciclesonide',/\b(ciclesonide|alvesco)\b/i,['ICS'],'i'],
 ['mometasone',/\b(mometasone|asmanex)\b/i,['ICS'],'i'],
 ['apixaban',/\b(apixaban|eliquis)\b/i,['DOAC']],['rivaroxaban',/\b(rivaroxaban|xarelto)\b/i,['DOAC']],
 ['edoxaban',/\b(edoxaban|lixiana|savaysa)\b/i,['DOAC']],['dabigatran',/\b(dabigatran|pradaxa)\b/i,['DOAC']],
 ['enoxaparin',/\b(enoxaparin|lovenox)\b/i,['LMWH']],['dalteparin',/\b(dalteparin|fragmin)\b/i,['LMWH']],
 ['tinzaparin',/\b(tinzaparin|innohep)\b/i,['LMWH']],['fondaparinux',/\b(fondaparinux|arixtra)\b/i,['LMWH']],
 ['heparin',/\bheparin\b/i,['UFH']],['warfarin',/\b(warfarin|coumadin|jantoven)\b/i,['warfarin']],
 ['argatroban',/\bargatroban\b/i,['DTI']],['bivalirudin',/\b(bivalirudin|angiomax)\b/i,['DTI']],
 ['ramipril',/\b(ramipril|altace|tritace)\b/i,['ACEi']],['lisinopril',/\b(lisinopril|zestril|prinivil)\b/i,['ACEi']],
 ['enalapril',/\b(enalapril|vasotec)\b/i,['ACEi']],['perindopril',/\b(perindopril|coversyl)\b/i,['ACEi']],
 ['captopril',/\b(captopril|capoten)\b/i,['ACEi']],['quinapril',/\b(quinapril|accupril)\b/i,['ACEi']],
 ['benazepril',/\b(benazepril|lotensin)\b/i,['ACEi']],['fosinopril',/\b(fosinopril|monopril)\b/i,['ACEi']],
 ['trandolapril',/\b(trandolapril|mavik)\b/i,['ACEi']],['cilazapril',/\b(cilazapril|inhibace)\b/i,['ACEi']],
 ['valsartan',/\b(valsartan|diovan)\b/i,['ARB']],['candesartan',/\b(candesartan|atacand)\b/i,['ARB']],
 ['losartan',/\b(losartan|cozaar|hyzaar)\b/i,['ARB']],['irbesartan',/\b(irbesartan|avapro|avalide)\b/i,['ARB']],
 ['telmisartan',/\b(telmisartan|micardis)\b/i,['ARB']],['olmesartan',/\b(olmesartan|olmetec|benicar)\b/i,['ARB']],
 ['azilsartan',/\b(azilsartan|edarbi)\b/i,['ARB']],['eprosartan',/\b(eprosartan|teveten)\b/i,['ARB']],
 ['sacubitril',/\b(sacubitril|entresto)\b/i,['ARNI']],
 ['ibuprofen',/\b(ibuprofen|advil|motrin)\b/i,['NSAID'],'t'],['naproxen',/\b(naproxen|aleve|naprosyn|anaprox)\b/i,['NSAID'],'t'],
 ['ketorolac',/\b(ketorolac|toradol)\b/i,['NSAID'],'t'],['celecoxib',/\b(celecoxib|celebrex)\b/i,['NSAID'],'t'],
 ['diclofenac',/\b(diclofenac|voltaren|arthrotec)\b/i,['NSAID'],'t'],['indomethacin',/\b(indomethacin|indocid)\b/i,['NSAID'],'t'],
 ['meloxicam',/\b(meloxicam|mobicox)\b/i,['NSAID'],'t'],['etodolac',/\b(etodolac|lodine)\b/i,['NSAID'],'t'],
 ['nabumetone',/\b(nabumetone|relafen)\b/i,['NSAID'],'t'],['ketoprofen',/\bketoprofen\b/i,['NSAID'],'t'],
 ['piroxicam',/\b(piroxicam|feldene)\b/i,['NSAID'],'t'],['sulindac',/\b(sulindac|clinoril)\b/i,['NSAID'],'t'],
 ['omeprazole',/\b(omeprazole|losec|prilosec)\b/i,['PPI']],['pantoprazole',/\b(pantoprazole|pantoloc|tecta)\b/i,['PPI']],
 ['esomeprazole',/\b(esomeprazole|nexium)\b/i,['PPI']],['lansoprazole',/\b(lansoprazole|prevacid)\b/i,['PPI']],
 ['rabeprazole',/\b(rabeprazole|pariet)\b/i,['PPI']],['dexlansoprazole',/\b(dexlansoprazole|dexilant)\b/i,['PPI']],
 ['atorvastatin',/\b(atorvastatin|lipitor|caduet)\b/i,['Statin']],['rosuvastatin',/\b(rosuvastatin|crestor)\b/i,['Statin']],
 ['simvastatin',/\b(simvastatin|zocor|vytorin)\b/i,['Statin']],['pravastatin',/\b(pravastatin|pravachol)\b/i,['Statin']],
 ['lovastatin',/\b(lovastatin|mevacor)\b/i,['Statin']],['fluvastatin',/\b(fluvastatin|lescol)\b/i,['Statin']],
 ['pitavastatin',/\b(pitavastatin|livalo)\b/i,['Statin']],
 ['sertraline',/\b(sertraline|zoloft)\b/i,['SSRI']],['citalopram',/\b(citalopram|celexa)\b/i,['SSRI']],
 ['escitalopram',/\b(escitalopram|cipralex|lexapro)\b/i,['SSRI']],['fluoxetine',/\b(fluoxetine|prozac)\b/i,['SSRI']],
 ['paroxetine',/\b(paroxetine|paxil)\b/i,['SSRI']],['fluvoxamine',/\b(fluvoxamine|luvox)\b/i,['SSRI']],
 ['venlafaxine',/\b(venlafaxine|effexor)\b/i,['SNRI']],['desvenlafaxine',/\b(desvenlafaxine|pristiq)\b/i,['SNRI']],
 ['duloxetine',/\b(duloxetine|cymbalta)\b/i,['SNRI']],['levomilnacipran',/\b(levomilnacipran|fetzima)\b/i,['SNRI']],
 /* identical-ingredient only (no sub-class group): hidden duplicates through combination products */
 ['acetaminophen',/\b(acetaminophen|paracetamol|tylenol|apap)\b/i,[],'a'],
 ['codeine',/\b(codeine|co-?codamol|cocodamol)\b/i,[]],['oxycodone',/\b(oxycodone|oxycontin|percocet|oxycocet|supeudol|oxy-?ir)\b/i,[]],
 ['tramadol',/\b(tramadol|tramacet|zytram|ralivia)\b/i,[]]
];
var ING_BY={};ING.forEach(function(e){ING_BY[e[0]]=e;});
/* brand / combination products -> every ingredient they contain */
var COMBO=[
 [/\b(combivent|duoneb)\b/i,['salbutamol','ipratropium']],
 [/\banoro\b/i,['umeclidinium','vilanterol']],[/\bsymbicort\b/i,['budesonide','formoterol']],
 [/\badvair\b/i,['fluticasone','salmeterol']],[/\bbreo\b/i,['fluticasone','vilanterol']],
 [/\btrelegy\b/i,['fluticasone','umeclidinium','vilanterol']],[/\binspiolto\b/i,['tiotropium','olodaterol']],
 [/\bultibro\b/i,['indacaterol','glycopyrronium']],[/\bbreztri\b/i,['budesonide','glycopyrronium','formoterol']],
 [/\bzenhale\b/i,['mometasone','formoterol']],[/\bduaklir\b/i,['aclidinium','formoterol']],
 [/\bentresto\b/i,['sacubitril','valsartan']],
 [/\btylenol\s*(#|no\.?)?\s*[1-4]\b|\btylenol\s*(with|w\/)\s*codeine/i,['acetaminophen','codeine']],
 [/\b(percocet|oxycocet)\b/i,['acetaminophen','oxycodone']],[/\btramacet\b/i,['acetaminophen','tramadol']],
 [/\b(co-?codamol|cocodamol)\b/i,['acetaminophen','codeine']],
 [/\b(acetaminophen|paracetamol)\s*(\/|\+|with|and)\s*(codeine)/i,['acetaminophen','codeine']],
 [/\b(acetaminophen|paracetamol)\s*(\/|\+|with|and)\s*(oxycodone)/i,['acetaminophen','oxycodone']]
];
var DG=[
 {id:'saba',title:'Duplicate SABA',subs:['SABA'],sev:'amber',tip:'Two short-acting beta-agonists: scheduled plus PRN, neb plus MDI, or a combination product that contains salbutamol.'},
 {id:'sama',title:'Duplicate SAMA',subs:['SAMA'],sev:'amber',tip:'Two short-acting antimuscarinics (ipratropium, including inside Combivent / DuoNeb).'},
 {id:'laba',title:'Duplicate LABA',subs:['LABA'],sev:'amber',tip:'Two long-acting beta-agonists: check combination inhalers (Symbicort, Advair, Breo, Trelegy, Anoro).'},
 {id:'lama',title:'Duplicate LAMA',subs:['LAMA'],sev:'amber',tip:'Two long-acting antimuscarinics: check combination inhalers (Anoro, Trelegy, Inspiolto).'},
 {id:'ics',title:'Duplicate ICS',subs:['ICS'],sev:'amber',tip:'Two inhaled corticosteroids: check combination inhalers (Symbicort, Advair, Breo, Trelegy).'},
 {id:'ac',title:'Duplicate anticoagulant',subs:['DOAC','LMWH','UFH','warfarin','DTI'],sev:'red',tip:'Two or more active anticoagulants (DOAC, LMWH, heparin, warfarin): confirm a deliberate bridge or transition.'},
 {id:'raas',title:'Duplicate RAAS blocker',subs:['ACEi','ARB','ARNI'],sev:'red',tip:'Two or more ACEi / ARB / ARNI: dual blockade raises hyperkalemia and AKI risk; ACEi with sacubitril/valsartan is contraindicated.'},
 {id:'nsaid',title:'Duplicate NSAID',subs:['NSAID'],sev:'amber',tip:'Two or more NSAIDs: bleeding, AKI and GI risk.'},
 {id:'ppi',title:'Duplicate PPI',subs:['PPI'],sev:'amber',tip:'Two proton-pump inhibitors.'},
 {id:'statin',title:'Duplicate statin',subs:['Statin'],sev:'amber',tip:'Two statins: myopathy risk.'},
 {id:'ssri',title:'Duplicate SSRI / SNRI',subs:['SSRI','SNRI'],sev:'amber',tip:'Two serotonergic antidepressants: serotonin syndrome risk.'}
];
var GEN_EXEMPT=/^(insulin|sodium|potassium|magnesium|calcium|dextrose|water|saline|normal|ringer|lactated|flush|vitamin|iron|oxygen|nutrition|multivit\w*|phosphate|bicarbonate|lidocaine|epinephrine|norepinephrine|nitroglycerin|oral|iv|the|dose|new|hold|held|continue)$/i;
var NORM_ROUTE={PO:'e',ORAL:'e',NG:'e',PEG:'e',NJ:'e',SL:'e',PR:'r',IV:'p',IVP:'p',IVPB:'p',SC:'p',SQ:'p',IM:'p',INH:'h',NEB:'h',TOP:'t',IN:'n'};
function routeClass(m){var r=String(m&&m.route||'').toUpperCase().replace(/[^A-Z]/g,'');return r?(NORM_ROUTE[r]||r):'';}
function cleanName(m){return norm(m&&m.name).replace(/\s*\(.*?\)\s*/g,' ').replace(/\s+\d[\d.,]*\s*(mg|mcg|g|units?|mL|%).*$/i,'').trim()||norm(m&&m.name);}
function ingredientsOf(m){
  var txt=norm(m&&m.name)+' '+norm(m&&m.route),rc=routeClass(m),found={},keys=[];
  COMBO.forEach(function(c){if(c[0].test(txt))c[1].forEach(function(k){found[k]=1;});});
  ING.forEach(function(e){if(e[1].test(txt))found[e[0]]=1;});
  Object.keys(found).forEach(function(k){var e=ING_BY[k],fl=e[3]||'';
    if(fl.indexOf('i')>=0&&(NONINH.test(txt)||rc==='e'||rc==='r'||rc==='t'||rc==='n'||rc==='p'))return;
    if(fl.indexOf('t')>=0&&(TOPIC.test(txt)||rc==='t'))return;
    if(k==='heparin'&&/\b(flush|lock|hep-?lock|picc|catheter|cvc)\b/i.test(txt))return;
    keys.push(k);});
  if(!keys.length){var g=catalogName(m);if(g&&!GEN_EXEMPT.test(g.split(/[ -]/)[0])){var parts=g.split('-').filter(function(x){return ING_BY[x];});if(parts.length)return parts;keys.push('g:'+g);}}
  if(!keys.length){var f=cleanName(m).toLowerCase().match(/[a-z][a-z-]{3,}/);if(f&&!GEN_EXEMPT.test(f[0]))keys.push('g:'+f[0]);}
  return keys;
}
function dupDetect(meds,opts){
  opts=opts||{};var isInpt=opts.isInpt;
  var act=(meds||[]).filter(function(m){return m&&m.name&&!isStopped(m)&&!isHeld(m);});
  var cand=isInpt?act.filter(function(m){return isInpt(m.group);}):act;
  if(!cand.length&&isInpt&&!(meds||[]).some(function(m){return m&&m.group&&!isInpt(m.group);}))cand=act; // one un-headed list on this tab
  var info=cand.map(function(m){var ks=ingredientsOf(m);return {m:m,keys:ks,name:cleanName(m)+(m.dose?' '+norm(m.dose):'')+(m.route?' '+norm(m.route):'')+(m.prn?' PRN':'')};});
  var groups=[],covered=[];
  function member(it,subs){for(var i=0;i<it.keys.length;i++){var e=ING_BY[it.keys[i]];if(!e)continue;for(var j=0;j<e[2].length;j++)if(subs.indexOf(e[2][j])>=0)return {med:it.m,name:it.name,sub:e[2][j],ing:it.keys[i]};}return null;}
  function push(g,members,tip,title){var uniq=[];members.forEach(function(x){if(!uniq.some(function(u){return u.med===x.med;}))uniq.push(x);});
    var detail=uniq.map(function(x){var ing=x.ing.indexOf('g:')===0?'':x.ing;return x.name+(x.sub?' ('+(ing&&x.name.toLowerCase().indexOf(ing)!==0?ing+' = ':'')+x.sub+')':'');}).join(' + ');
    groups.push({id:g.id,title:title||g.title,sev:g.sev,tip:tip||g.tip||'',members:members,detail:detail,text:(title||g.title)+': '+detail});}
  DG.forEach(function(g){var ms=[];info.forEach(function(it){var mb=member(it,g.subs);if(mb)ms.push(mb);});
    if(ms.length>1){push(g,ms);covered.push(ms.map(function(x){return x.med;}));}});
  var sa=[],la=[];info.forEach(function(it){var a=member(it,['SAMA']),b=member(it,['LAMA']);if(a)sa.push(a);if(b)la.push(b);});
  if(sa.length&&la.length){var all=sa.concat(la),meds2=[];all.forEach(function(x){if(meds2.indexOf(x.med)<0)meds2.push(x.med);});
    if(meds2.length>1)push({id:'antichol',sev:'amber'},all,'A short-acting and a long-acting antimuscarinic are active together (e.g. ipratropium with tiotropium / umeclidinium): usually stop the SAMA.','Duplicate LAMA / SAMA');}
  /* identical ingredient (identical generics, combination products): skip when a class banner already names the same drugs */
  var byIng={};info.forEach(function(it){it.keys.forEach(function(k){(byIng[k]=byIng[k]||[]).push(it);});});
  Object.keys(byIng).forEach(function(k){var list=byIng[k];if(list.length<2)return;var e=ING_BY[k],always=e&&(e[3]||'').indexOf('a')>=0,pick=[];
    list.forEach(function(a){if(list.some(function(b){if(b===a)return false;if(always)return true;
      var ra=routeClass(a.m),rb=routeClass(b.m);return !!a.m.prn===!!b.m.prn&&(!ra||!rb||ra===rb);}))pick.push(a);});
    if(pick.length<2)return;var ms=pick.map(function(it){return it.m;});
    if(covered.some(function(c){return ms.every(function(x){return c.indexOf(x)>=0;});}))return;
    var label=k.replace('g:','');
    push({id:'ing:'+k,sev:'amber'},pick.map(function(it){return {med:it.m,name:it.name,sub:'',ing:k};}),
      always?'Acetaminophen appears in more than one order (including combination products such as Tylenol #3 / Percocet): add up the total daily dose.':'The same drug is ordered more than once (same route, same PRN / scheduled status).','Duplicate '+label);});
  groups.sort(function(a,b){return (a.sev==='red'?0:1)-(b.sev==='red'?0:1);});
  return {groups:groups,byMed:function(m){return groups.filter(function(g){return g.members.some(function(x){return x.med===m;});});}};
}
var DUP_COVERED={'anticoagulants':1,'ACEi / ARB / ARNI':1,'PPIs':1,'antidepressants':1}; // old class-level warnings now handled by dupDetect
var P={
 ac:'<path d="M12 3s6 6.5 6 10.5a6 6 0 0 1-12 0C6 9.5 12 3 12 3z"/><path d="M9.5 14a2.5 2.5 0 0 0 2.5 2.5"/>',
 cv:'<path d="M12 20s-8-4.9-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15.1 12 20 12 20z"/><path d="M7 12h2.5l1.5-2.5 2 5 1.5-2.5H17"/>',
 en:'<path d="m18 2 4 4"/><path d="m17 7 3-3"/><path d="M19 9 8.7 19.3c-1 1-2.5 1-3.4 0l-.6-.6c-1-1-1-2.5 0-3.4L15 5"/><path d="m9 11 4 4"/><path d="m5 19-3 3"/><path d="m14 4 6 6"/>',
 ai:'<path d="M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6z"/><path d="M12 9v6M9 12h6"/>',
 cns:'<path d="M9.5 4A3 3 0 0 0 6.5 7a3 3 0 0 0-2 2.8 3 3 0 0 0 1 2.2 3 3 0 0 0 .5 4.5A3 3 0 0 0 9.5 20a2.5 2.5 0 0 0 2.5-2.5v-12A2.5 2.5 0 0 0 9.5 4z"/><path d="M14.5 4a3 3 0 0 1 3 3 3 3 0 0 1 2 2.8 3 3 0 0 1-1 2.2 3 3 0 0 1-.5 4.5 3 3 0 0 1-3.5 3.5 2.5 2.5 0 0 1-2.5-2.5"/><path d="M9 9.5h1.5M13.5 9.5H15M9 14h1.5M13.5 14H15"/>',
 resp:'<path d="M12 3v7"/><path d="m12 10-2 2m2-2 2 2"/><path d="M10 9C8 9 5.5 11 5 16.5c-.2 2.4 1 3.5 2.5 3.5S10 19 10 17V9z"/><path d="M14 9c2 0 4.5 2 5 7.5.2 2.4-1 3.5-2.5 3.5S14 19 14 17V9z"/>',
 gi:'<path d="M8 3v4c0 1.5 1 2.2 2.5 2.7C13 10.5 14 11.2 14 13c0 1.8-1.4 3-3 3-1.1 0-2 .6-2 1.6 0 1.7 1.6 2.9 4 2.9 4 0 7-3 7-7 0-3-1.6-4.6-4-5.6C16.4 7.3 16 6.5 16 5V3"/><path d="M8 3h2M14 3h2"/>',
 oth:'<path d="M10.5 20.5a4.95 4.95 0 0 1-7-7l10-10a4.95 4.95 0 0 1 7 7z"/><path d="m8.5 8.5 7 7"/>'};
function icon(id){return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+(P[id]||P.oth)+'</svg>';}
var MC={dupDetect:dupDetect,DUP_COVERED:DUP_COVERED,ingredientsOf:ingredientsOf,icon:icon,GROUPS:G,SUBCLASSES:S,classify:classify,groupMeds:groupMeds,dupWarnings:dupWarnings,exportLines:exportLines,isHeld:isHeld,isStopped:isStopped,labelOf:labelOf,
  getMode:function(){try{return root.localStorage&&root.localStorage.getItem('tk_meds_view')==='flat'?'flat':'class';}catch(e){return 'class';}},
  setMode:function(v){try{root.localStorage&&root.localStorage.setItem('tk_meds_view',v==='flat'?'flat':'class');}catch(e){}}};
if(typeof module!=='undefined'&&module.exports)module.exports=MC;
root.MC=MC;
})(typeof window!=='undefined'?window:globalThis);
