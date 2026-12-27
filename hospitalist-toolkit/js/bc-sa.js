/* BC PharmaCare Special Authority lookup (window.BCSA + module.exports). Client-side only: the drug list is
   data/bc_pharmacare_sa.json, or a copy imported into this browser; medication names are never sent anywhere.
   Entries with verified:false are shown with "?" until checked against gov.bc.ca. Decision support only. */
(function(root){
'use strict';
var KEY_IMPORT='tk_bc_sa_import_v1',KEY_CACHE='tk_bc_sa_cache_v1';
var data=null,map=new Map(),phrases=[],source='',readyCbs=[];
/* words that do not change which product it is. "magnesium" stays: pantoprazole magnesium and sodium are separate PharmaCare listings. */
var STRENGTH=/\d+(?:\.\d+)?\s*(?:(?:mg|mcg|g)\s*)?(?:[\/\-]\s*\d+(?:\.\d+)?\s*)?(?:mg|mcg|g)\b/g;
/* lowercase, no ™/®, no strengths, route / form / weekly words, and / - + as spaces */
function normalize(s){return String(s||'').toLowerCase().replace(/[™®]|\((?:tm|r)\)/g,' ').replace(STRENGTH,' ').replace(/[\/+\-]/g,' ').replace(/\b(?:tablets?|po|sc|subcut|subcutaneous(?:ly)?|weekly|qweek|injection|pen)\b/g,' ').replace(/\s+/g,' ').trim();}
var FORM_5328='https://www2.gov.bc.ca/assets/gov/health/forms/5328fil.pdf';
/* the form for an entry: its own when it has one, else the general HLTH 5328 */
function formFor(e){return e&&e.form_url?{code:e.form_code||'drug-specific form',url:e.form_url}:{code:'HLTH 5328',url:FORM_5328};}
var DROP=/^(po|oral|sl|ng|peg|sc|subcut|subcutaneous|subcutaneously|qweek|pen|iv|inh|inhaled|inhalation|neb|nebs|nebule|nebules|nebulizer|nebuliser|im|injection|inj|lai|depot|tab|tabs|tablet|tablets|cap|caps|capsule|capsules|puff|puffs|inhaler|turbuhaler|aerosphere|genuair|ellipta|mdi|dpi|respimat|daily|bid|tid|qid|qd|od|qam|qpm|qhs|hs|prn|once|twice|nightly|weekly|monthly|with|meals|hcl|hydrochloride|sodium|calcium|besylate|cilexetil|etexilate|monohydrate|propanediol|ec|er|sr|xl|cr|cd|la|dr|and)$/;
function words(s){return String(s||'').toLowerCase().replace(/[\/+\-]/g,' ').replace(/[^a-z0-9. ]/g,' ').split(/\s+/).filter(Boolean);}
function base(s){var out=[];var w=words(s);for(var i=0;i<w.length;i++){var x=w[i].replace(/^\.+|\.+$/g,'');if(!x)continue;if(/^\d|^q\d/.test(x)){if(out.length)break;continue;}if(!DROP.test(x))out.push(x);}return out.join(' ');}
function load(d,from){var m=new Map(),ph=[];d.drugs.forEach(function(e){var names=[e.generic].concat(e.brands||[],e.aliases||[]);
    /* entries with their own brand list are also found inside free text ("continue Entresto for HFrEF") */
    if(e.brands)names.concat(e.din_pin||[]).forEach(function(n){var k=normalize(n);if(k)ph.push([' '+k+' ',e]);});
    names.forEach(function(n){var k=base(n);
    var w=words(n),hint=w.indexOf('injection')>=0?'|inj':w.indexOf('nebules')>=0?'|neb':'';if(k&&!m.has(k+hint))m.set(k+hint,e);});});
  data=d;map=m;phrases=ph;source=from||'';return m.size;}
/* "apixaban 5 mg PO BID" -> the apixaban entry, or null. extra = route text, when it is stored separately from the name. */
/* HLTH 5826 covers semaglutide injection only: not Wegovy, not Rybelsus or another tablet */
function lookupBCSpecialAuthority(medName,extra){var e=match(medName,extra);if(e&&e.generic==='semaglutide'){var t=(String(medName||'')+' '+String(extra||'')).toLowerCase();
    if(/\b(?:rybelsus|wegovy)\b/.test(t)||(!/\bozempic\b/.test(t)&&/\b(?:oral|po|tabs?|tablets?)\b/.test(t)))return null;}return e;}
function match(medName,extra){if(!data)return null;var all=String(medName||'')+' '+String(extra||''),low=all.toLowerCase();
  if(/\b(granules|enema|rectal)\b/.test(low))return null; /* separate listings */
  var hint=/\b(im|lai|depot|injection|maintena)\b/.test(low)?'|inj':/\bneb(s|ule|ules|uli[sz]er|uli[sz]ed)?\b/.test(low)?'|neb':'';
  var names=[String(medName||'').replace(/\([^)]*\)/g,' ')].concat((String(medName||'').match(/\(([^)]*)\)/g)||[]).map(function(x){return x.slice(1,-1);}));
  for(var i=0;i<names.length;i++){var k=base(names[i]);if(!k)continue;var hit=(hint&&map.get(k+hint))||map.get(k);
    /* plain "budesonide" is the 3 mg capsule listing, never the inhaler or nasal spray */
    if(hit&&hit.generic==='budesonide'&&(hint||/\b(mcg|inh|inhaled|inhaler|turbuhaler|puffs?|nasal|spray)\b/.test(low)))continue;
    if(hit)return hit;}
  for(var j=0;j<names.length;j++){var z=normalize(names[j]),kz=base(z);var h2=kz&&map.get(kz);if(h2&&h2.brands)return h2;
    for(var p=0;p<phrases.length;p++)if((' '+z+' ').indexOf(phrases[p][0])>=0)return phrases[p][1];}
  return null;}
/* throws with a readable reason; returns a clean copy (only known fields, only https gov.bc.ca links) */
function validate(d){if(!d||!Array.isArray(d.drugs)||!d.drugs.length)throw new Error('no "drugs" list');
  return {version:String(d.version||''),last_updated:String(d.last_updated||''),drugs:d.drugs.map(function(e,i){var at='entry '+(i+1)+': ';
    if(!e||typeof e.generic!=='string'||!e.generic.trim())throw new Error(at+'"generic" is missing');
    if(!Array.isArray(e.aliases))throw new Error(at+'"aliases" must be a list');
    if(typeof e.sa_required!=='boolean'||typeof e.auto_adjudicate!=='boolean')throw new Error(at+'"sa_required" and "auto_adjudicate" must be true or false');
    if(!Array.isArray(e.indications))throw new Error(at+'"indications" must be a list');
    var url=String(e.criteria_url||'');['criteria_url','form_url'].forEach(function(k){var u=String(e[k]||'');if(u&&!/^https:\/\/([a-z0-9-]+\.)*gov\.bc\.ca(\/|$)/i.test(u))throw new Error(at+'"'+k+'" must be an https gov.bc.ca link');});
    var extra={};['id','form_code','form_version','form_url','approval_period','din_pin','indication'].forEach(function(k){if(e[k])extra[k]=String(e[k]);});
    if(Array.isArray(e.brands))extra.brands=e.brands.map(String);
    if(Array.isArray(e.dins))extra.dins=e.dins.map(String);
    if(Array.isArray(e.alt_forms))extra.alt_forms=e.alt_forms.map(function(a){var u=String((a&&a.form_url)||'');if(!/^https:\/\/([a-z0-9-]+\.)*gov\.bc\.ca\//i.test(u))throw new Error(at+'"alt_forms" links must be https gov.bc.ca links');
      return {form_code:String(a.form_code||''),form_url:u,label:String(a.label||'')};});
    return Object.assign(extra,{generic:e.generic.toLowerCase().trim(),aliases:e.aliases.map(String),sa_required:e.sa_required,auto_adjudicate:e.auto_adjudicate,category:String(e.category||''),
      indications:e.indications.map(String),practitioner_exemptions:String(e.practitioner_exemptions||''),criteria_url:url,last_updated:String(e.last_updated||''),verified:e.verified!==false});})};}
function esc(s){return String(s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function badge(medName,extra){var e=lookupBCSpecialAuthority(medName,extra);if(!e)return '';var list=[];
  if(e.auto_adjudicate)list.push(['auto','SA Auto*']);else if(e.sa_required)list.push(['req','SA Req']);
  if(/\bRDP\b/.test(e.category))list.push(['rdp','RDP']);
  return list.map(function(b){return ' <button type="button" class="bcsa-badge bcsa-'+b[0]+(e.verified?'':' bcsa-unv')+'" data-bcsa="'+esc(medName)+'" data-bcsax="'+esc(extra||'')+'" title="BC PharmaCare: '+esc(e.generic)+(e.verified?'':' (not yet verified)')+'">'+b[1]+(b[0]==='req'&&e.form_code?' · '+esc([e.form_code].concat((e.alt_forms||[]).map(function(a){return a.form_code.replace('HLTH ','');})).join('/')):'')+(e.verified?'':' ?')+'</button>';}).join('');}
var api={load:load,validate:validate,base:base,normalize:normalize,formFor:formFor,lookupBCSpecialAuthority:lookupBCSpecialAuthority,badge:badge};
root.BCSA=api;root.lookupBCSpecialAuthority=lookupBCSpecialAuthority;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(typeof document==='undefined')return;

/* ---------------- browser: loading, popover, import ---------------- */
var URL_DATA=new URL('../../data/bc_pharmacare_sa.json',root.location.href).href;
function stored(k){try{var s=root.localStorage.getItem(k);return s?validate(JSON.parse(s)):null;}catch(e){return null;}}
function fire(){readyCbs.forEach(function(f){f();});}
function start(){var imp=stored(KEY_IMPORT);if(imp){load(imp,'imported');fire();return;}
  root.fetch(URL_DATA,{cache:'no-cache'}).then(function(r){if(!r.ok)throw 0;return r.json();}).then(function(d){var v=validate(d);load(v,'built-in');try{root.localStorage.setItem(KEY_CACHE,JSON.stringify(v));}catch(e){}fire();})
    .catch(function(){var c=stored(KEY_CACHE);if(c){load(c,'saved copy');fire();}});}
api.onReady=function(f){readyCbs.push(f);if(data)f();};
var box=null;
function close(){if(box)box.remove();box=null;}
function importFile(file,msg){if(!file)return;if(file.size>2e6){msg('File is too large.');return;}file.text().then(function(t){var d=validate(JSON.parse(t));root.localStorage.setItem(KEY_IMPORT,JSON.stringify(d));load(d,'imported');open();fire();box.querySelector('.bcsa-msg').textContent='Imported '+d.drugs.length+' drugs. Stored in this browser only.';})
  .catch(function(e){msg('Not imported: '+e.message);});}
function open(medName,extra){close();var e=medName?lookupBCSpecialAuthority(medName,extra):null;
  box=document.createElement('div');box.className='bcsa-ov no-print';
  var body=e?'<h3>'+esc(e.generic)+'</h3>'+(e.verified?'':'<p class="bcsa-warn">NOT VERIFIED — check every line against gov.bc.ca before relying on it.</p>')
      +'<p><b>Category:</b> '+esc(e.category)+'<br><b>Special Authority:</b> '+(e.auto_adjudicate?'auto-adjudicated*':e.sa_required?'required':'not required')+'</p>'
      +'<p><b>Criteria / notes</b></p><ul>'+e.indications.map(function(x){return '<li>'+esc(x)+'</li>';}).join('')+'</ul>'
      +'<p><b>Practitioner exemptions:</b> '+esc(e.practitioner_exemptions||'None listed')+'<br><b>Last updated:</b> '+esc(e.last_updated)+'</p>'
      +(e.approval_period?'<p><b>Approval period:</b> '+esc(e.approval_period)+(e.din_pin?' · <b>PIN:</b> '+esc(e.din_pin):'')+'</p>':'')
      +(e.sa_required?'<p><a class="chip bcsa-form" href="'+esc(formFor(e).url)+'" target="_blank" rel="noopener noreferrer">Open SA Form ('+esc(formFor(e).code)+') ↗</a> '
        +(e.alt_forms||[]).map(function(a){return '<a class="chip bcsa-form" href="'+esc(a.form_url)+'" target="_blank" rel="noopener noreferrer">Open SA Form ('+esc(a.form_code)+(a.label?', '+esc(a.label):'')+') ↗</a> ';}).join('')
        +(root.SAForm?'<button type="button" class="pri bcsa-gen">Pre-fill '+esc(formFor(e).code)+'</button>':'')+'</p>':'')
      +(e.criteria_url?'<p><a href="'+esc(e.criteria_url)+'" target="_blank" rel="noopener noreferrer">Official criteria (gov.bc.ca) ↗</a></p>':'')
    :'<h3>BC Special Authority list</h3>';
  box.innerHTML='<div class="bcsa-card" role="dialog" aria-modal="true" aria-label="BC PharmaCare coverage"><button type="button" class="bcsa-x" aria-label="Close">✕</button>'+body
    +'<div class="bcsa-foot"><span class="mut">List in use: '+esc(source||'none')+(data?' · '+data.drugs.length+' drugs · '+esc(data.last_updated):'')+'</span>'
    +'<span><button type="button" class="chip bcsa-imp">⬆ Import list (.json)</button>'+(source==='imported'?' <button type="button" class="chip bcsa-reset">Use built-in list</button>':'')+'</span><input type="file" accept=".json,application/json" hidden><div class="bcsa-msg" role="status"></div></div></div>';
  document.body.appendChild(box);var file=box.querySelector('input[type=file]'),say=function(t){if(box)box.querySelector('.bcsa-msg').textContent=t;};
  box.addEventListener('click',function(ev){if(ev.target===box||ev.target.closest('.bcsa-x'))close();else if(ev.target.closest('.bcsa-gen')){close();root.SAForm.open(e,medName);}else if(ev.target.closest('.bcsa-imp'))file.click();
    else if(ev.target.closest('.bcsa-reset')){root.localStorage.removeItem(KEY_IMPORT);data=null;map=new Map();phrases=[];source='';start();close();}});
  file.addEventListener('change',function(ev){ev.stopPropagation();importFile(file.files[0],say);file.value='';});
  box.querySelector('.bcsa-x').focus();}
api.open=open;api.close=close;
document.addEventListener('click',function(ev){var b=ev.target.closest&&ev.target.closest('.bcsa-badge');if(b){ev.preventDefault();open(b.dataset.bcsa,b.dataset.bcsax);}});
document.addEventListener('keydown',function(ev){if(ev.key==='Escape')close();});
start();
})(typeof window!=='undefined'?window:globalThis);
