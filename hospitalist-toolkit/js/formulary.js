/* Cerner formulary lookup (classic script, no DOM): window.FormularyCatalog + module.exports.
   Data: tools/round/data/cerner-formulary.json (built by scripts/build_formulary_json.py), lazy-loaded from the same site, never sent anywhere.
   With no catalog loaded every lookup returns nothing, so the notebook behaves as before.
   Unverified decision support: confirm formulary status with pharmacy. */
(function(root){
'use strict';
var SYN={aspirin:'asa','acetylsalicylic acid':'asa'},ING=new Map(),ALIAS=new Map(),state='none';
var SALT=/^(tartrate|succinate|hydrochloride|hcl|besylate|maleate|mesylate|bisulfate|hydrobromide|sodium|calcium|potassium)$/;
var MFR=/^(sandoz|sdz|apo|teva|pms|jamp|mylan|mint|taro|auro|mar|act|riva|sanis|pro|nat|ran|novo|accel|nra|van|sivem|marcan|ratio)[- ]+(?=[a-z])/;
var REL=/\b(er|sr|cr|dr|ec|xl|xr|cd|xc|la)\b/g;
function nameOnly(s){return String(s||'').toLowerCase().replace(/\s+/g,' ').trim().replace(MFR,'').split(/\s*\b\d/)[0].replace(/[()\[\],]/g,' ').replace(/\s+/g,' ').trim();}
function load(data){ING=new Map();ALIAS=new Map();var seen=new Map();
  ((data&&data.rows)||[]).forEach(function(r){var k=String(r.genericKey||'').split('|'),ing=k[0];if(!ing)return;
    var row={ing:ing,label:r.label,brand:r.brand||'',status:r.status,strength:mg(k[1]||''),form:k[2]||'',mod:(k[3]||'').split(' ').filter(function(x){return x&&x!=='half'&&x!=='quarter';}).join(' ')};
    if(!ING.has(ing))ING.set(ing,[]);ING.get(ing).push(row);
    var b=nameOnly(r.brand).replace(/\s+(half|quarter|tab|tabs|cap|vial|inj|take home|cartridge|solostar|kwikpen|penfill|flextouch)\b.*$/,'');if(!b||b===ing)return;
    var c=seen.get(b)||{};c[ing]=(c[ing]||0)+1;seen.set(b,c);});
  /* a brand maps to a drug only when at least 80% of its catalog rows agree */
  seen.forEach(function(c,b){var n=0,best='';Object.keys(c).forEach(function(k){n+=c[k];if(!best||c[k]>c[best])best=k;});if(c[best]>=0.8*n)ALIAS.set(b,best);});
  state=ING.size?'ready':'none';return ING.size;}
function ready(){return state==='ready';}
/* lazy load, once; cb runs only after a successful load */
function ensure(url,cb){if(state!=='none'||!root.fetch)return;state='loading';
  root.fetch(url).then(function(r){if(!r.ok)throw 0;return r.json();}).then(function(d){if(load(d)&&cb)cb();else if(!ready())state='missing';}).catch(function(){state='missing';});}
function one(n){if(!n)return '';n=n.replace(/\s*\/\s*/g,'-');if(SYN[n]&&ING.has(SYN[n]))return SYN[n];if(ING.has(n))return n;if(ALIAS.has(n))return ALIAS.get(n);
  var w=n.split(' ');if(w.length>1&&ALIAS.has(w[0])&&/^(cartridge|solostar|kwikpen|penfill|flextouch|vial)$/.test(w[w.length-1]))return ALIAS.get(w[0]);while(w.length>1){var last=w.pop();var s=w.join(' ');if(ALIAS.has(s))return ALIAS.get(s);if(!SALT.test(last)&&!/^(tab|tabs|tablet|cap|capsule|inj|injection|oral|vial|er|sr|xl|cr|dr|ec|cd|xc|la|half|quarter)$/.test(last))return '';if(ING.has(s))return s;}return '';}
/* brand or generic as written -> catalog ingredient ('' when unknown) */
function resolve(name){if(!ready())return '';var s=String(name||'').toLowerCase();var out=one(nameOnly(s.replace(/\([^)]*\)/g,' ')));if(out)return out;
  var p=s.match(/\(([^)]*)\)/g)||[];for(var i=0;i<p.length;i++){out=one(nameOnly(p[i].slice(1,-1)));if(out)return out;}return '';}
/* "8 mg" -> 8, "1 g" -> 1000, "100 mcg" -> 0.1; concentrations and combinations -> null */
function mg(s){var m=String(s||'').toLowerCase().replace(/,/g,'').match(/^\s*(\d+(?:\.\d+)?)\s*(mg|mcg|g|units?)\s*$/);if(!m)return null;var n=parseFloat(m[1]);return m[2]==='mcg'?n/1000:m[2]==='g'?n*1000:n;}
function mods(t){return (String(t||'').toLowerCase().match(REL)||[]).filter(function(v,i,a){return a.indexOf(v)===i;}).sort().join(' ');}
function sameProduct(a,b){var x=resolve(a&&a.name),y=resolve(b&&b.name);return !!x&&x===y&&mods(a.name)===mods(b.name);}
function hasTab(name,strength){return (ING.get(resolve(name))||[]).some(function(r){return r.form==='tab'&&r.strength===strength;});}
var ORAL=/^(tab|cap|liquid)$/,INJ=/^(vial|inj|bag|syringe|amp)$/;
function statusOf(rows){var s=rows.map(function(r){return r.status;}).filter(function(v,i,a){return a.indexOf(v)===i;});
  if(s.length>1)s=s.filter(function(v){return v!=='Stores';});return s.length===1?s[0]:'Mixed';}
/* q = {name, mg (per dose, or null), route}. -> {ingredient,status,match:'strength'|'ingredient',formOnly} or null */
function lookup(q){var ing=resolve(q&&q.name);if(!ing)return null;var all=ING.get(ing),rows=all;
  var route=String(q.route||'').toUpperCase(),m=mods(q.name);
  var want=/^(PO|NG|PEG)$/.test(route)?ORAL:/^(IV|IM|SC)$/.test(route)?INJ:null;
  if(want){var f=rows.filter(function(r){return !r.form||want.test(r.form);});if(f.length)rows=f;}
  var f2=rows.filter(function(r){return r.mod===m||(!!m&&r.mod&&m===r.mod);});if(f2.length)rows=f2;
  var dose=q.mg;
  if(dose){var tiers=[[1],[0.5,0.25],[2,3,4]];
    for(var t=0;t<tiers.length;t++){var hit=rows.filter(function(r){return r.strength&&tiers[t].some(function(k){return Math.abs(r.strength*k-dose)<1e-9&&(k===1||r.form==='tab'||r.form==='cap'&&k>1||r.form==='vial');});});
      if(hit.length)return {ingredient:ing,status:statusOf(hit),match:'strength'};}
    /* strength not stocked: only claim "NF form" when every strength of the drug could be read */
    if(all.every(function(r){return r.strength!=null;})&&all.some(function(r){return r.status==='Formulary';}))return {ingredient:ing,status:'Non-Formulary',match:'ingredient',formOnly:true};}
  /* no usable strength (insulin units, inhalers, pens): narrow to the brand as written, e.g. Lantus not Toujeo */
  var w=nameOnly(String(q.name||'').replace(/\([^)]*\)/g,' ')).split(' ').filter(function(x){return ALIAS.get(x)===ing;})[0];
  var own=w?all.filter(function(r){return r.brand.toLowerCase().indexOf(w)===0;}):[];
  return {ingredient:ing,status:statusOf(own.length?own:all),match:'ingredient'};}
var BADGE={'Formulary':['ok','Formulary'],'Non-Formulary':['nf','Non-Formulary'],'SAP':['sap','SAP'],'Investigational':['inv','Investigational'],'Stores':['ok','Stores'],'Mixed':['nf','Formulary status varies by form']};
/* ---- search for the add-medication box ---- */
var CLASSES=[['Antihistamine',/^(cetirizine|loratadine|desloratadine|fexofenadine|diphenhydramine|hydroxyzine|bilastine|rupatadine|chlorpheniramine)\b/],
 ['Anticoagulant',/^(apixaban|rivaroxaban|edoxaban|dabigatran|warfarin|enoxaparin|dalteparin|tinzaparin|heparin|fondaparinux|argatroban|bivalirudin)\b/],
 ['Antiseizure',/^(levetiracetam|brivaracetam|lacosamide|phenytoin|fosphenytoin|valpro|divalproex|carbamazepine|lamotrigine|topiramate|clobazam|gabapentin|pregabalin|oxcarbazepine|phenobarbital|perampanel|ethosuximide)/],
 ['PPI',/^(pantoprazole|omeprazole|esomeprazole|lansoprazole|rabeprazole|dexlansoprazole)\b/],
 ['Diuretic',/^(furosemide|bumetanide|hydrochlorothiazide|chlorthalidone|indapamide|spironolactone|eplerenone|metolazone|amiloride|acetazolamide)\b/]];
var FIRST=['cetirizine 10 mg tab','loratadine 10 mg tab','diphenhydramine 25 mg cap','diphenhydramine 50 mg/ml vial - 1 ml','hydroxyzine 25 mg cap'];
function classOf(ing){for(var i=0;i<CLASSES.length;i++)if(CLASSES[i][1].test(ing))return CLASSES[i][0];var c=root.MC&&root.MC.classify(ing);return c&&c.sub!=='Unclassified'?c.sub:'';}
function words(s){return String(s).toLowerCase().split(/[^a-z0-9.%]+/).filter(Boolean);}
function medName(r){var n=r.label.split(/\s+\d/)[0].replace(/\s+(half|quarter)\s+tab.*$/i,'').trim();return r.ing.indexOf('-')>0&&n.toLowerCase().indexOf(r.ing)!==0?r.ing:n;}
var idx=null,idxFor=null;
function index(){if(idxFor===ING)return idx;idx=[];idxFor=ING;ING.forEach(function(list,ing){var cls=classOf(ing);list.forEach(function(r){
  if(/rxit|take home|- vial x/i.test(r.label+' '+r.brand))return;
  var low=r.label.toLowerCase(),f=FIRST.indexOf(low),brand=r.brand==='VIHA Manuf'?'':r.brand;
  idx.push({label:r.label,brand:brand,status:r.status,cls:cls,name:medName(r),ing:ing,first:f<0?99:f,solid:/^(tab|cap)$/.test(r.form)?0:1,
    w:words(ing+' '+r.label+' '+brand+' '+cls+(/^(vial|inj|amp)$/.test(r.form)?' iv injection inj':''))});});});return idx;}
/* every typed word must start a word of the generic, label, brand or class */
function search(q,opts){var t=words(q);if(!t.length||!ready())return [];var lead=t[0];
  return index().filter(function(e){return (!(opts&&opts.formularyOnly)||e.status==='Formulary')&&t.every(function(x){return e.w.some(function(w){return w.indexOf(x)===0;});});})
    .sort(function(a,b){return (a.ing.indexOf(lead)===0?0:1)-(b.ing.indexOf(lead)===0?0:1)||a.first-b.first||a.solid-b.solid||a.label.localeCompare(b.label,'en',{numeric:true,sensitivity:'base'});});}
function statusBadge(status,tip){var b=BADGE[status];return b?' <span class="fbadge '+b[0]+'"'+(tip?' title="'+String(tip).replace(/"/g,'&quot;')+'"':'')+'>'+b[1]+'</span>':'';}
function badge(q){var h=lookup(q);if(!h)return '';var b=BADGE[h.status];if(!b)return '';
  var text=h.formOnly?'NF form — check alternative':b[1];
  var tip=(h.match==='strength'?'Matched on drug and strength':'Matched on drug only')+' in the Cerner catalog ('+h.ingredient+'). '+(h.status==='Non-Formulary'?'Check therapeutic interchange or own supply. ':'')+'Confirm with pharmacy.';
  return ' <span class="fbadge '+b[0]+'" title="'+tip.replace(/"/g,'&quot;')+'">'+text+'</span>';}
var api={search:search,statusBadge:statusBadge,classOf:classOf,load:load,ensure:ensure,ready:ready,resolve:resolve,lookup:lookup,badge:badge,sameProduct:sameProduct,hasTab:hasTab};
root.FormularyCatalog=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
