/* BC PharmaCare price tag for a medication row (window.MedPricing + module.exports). Data: data/bc_med_prices.json,
   refreshed by scripts/update_bc_prices.py. Deterministic and local: nothing is sent anywhere.
   A wrong price is worse than none, so anything not matched exactly (IV, combination, long-acting, unlisted strength,
   unknown extra words) gets no price; an unreadable schedule gets the unit price only. Excludes dispensing fees. */
(function(root){
'use strict';
var DATA=null,loading=null;
var BRANDS={lasix:'furosemide',eliquis:'apixaban',xarelto:'rivaroxaban',forxiga:'dapagliflozin',jardiance:'empagliflozin',lipitor:'atorvastatin',
  crestor:'rosuvastatin',pulmicort:'budesonide',ozempic:'semaglutide',resotran:'prucalopride','lax-a-day':'polyethylene glycol 3350',
  'lax a day':'polyethylene glycol 3350',restoralax:'polyethylene glycol 3350','peg 3350':'polyethylene glycol 3350',peg3350:'polyethylene glycol 3350',
  senokot:'sennosides',senna:'sennosides',sennoside:'sennosides',pantoloc:'pantoprazole',tecta:'pantoprazole',altace:'ramipril',coversyl:'perindopril',
  norvasc:'amlodipine',glucophage:'metformin',diamicron:'gliclazide','diamicron mr':'gliclazide',aldactone:'spironolactone',lopressor:'metoprolol',
  monocor:'bisoprolol','k-dur':'potassium chloride',kcl:'potassium chloride'};
var PREFIX=/\b(?:mint|apo|teva|pms|sandoz|ratio|mylan|jamp|mar|riva|auro|ran|nra|m)-(?=[a-z])/g;
/* words that may sit next to the generic name without changing the product */
var FILLER=/^(?:oral|po|tab|tabs|tablet|tablets|cap|caps|capsule|capsules|ec|enteric|coated|film|odt|calcium|sodium|magnesium|besylate|tartrate|erbumine|maleate|fumarate|neb|nebs|nebule|nebules|nebulizer|nebuliser|nebulized|nebulised|inh|inhaled|inhalation|suspension|susp|solution|powder|pkt|packet|sachet|sc|subcut|subcutaneous|pen|injection|inj|mr)$/;
var UNIT='(mg|mcg|g|mmol|meq)';
var AMOUNT=new RegExp('(\\d+(?:\\.\\d+)?)\\s*'+UNIT+'\\b(?:\\s*\\/\\s*(\\d+(?:\\.\\d+)?)\\s*ml\\b)?','i');

function lc(s){return String(s==null?'':s).toLowerCase().replace(/[™®]/g,' ').replace(/(\d),(\d{3})\b/g,'$1$2').replace(/\s+/g,' ').trim();}
/* -> {v, u} with g / mcg converted to mg and mEq to mmol; per = the "/2 mL" part of a concentration */
function amount(s){var m=lc(s).match(AMOUNT);if(!m)return null;var v=+m[1],u=m[2].toLowerCase();
  if(u==='g'){v*=1000;u='mg';}else if(u==='mcg'){v/=1000;u='mg';}else if(u==='meq')u='mmol';
  return {v:v,u:u,per:m[3]?+m[3]:null,text:m[0]};}
/* brand / manufacturer-prefixed product name -> generic key name, '' when not one of ours */
function normalizeDrug(name){
  var s=lc(name).replace(/\([^)]*\)/g,' ').replace(PREFIX,' ');
  Object.keys(BRANDS).sort(function(a,b){return b.length-a.length;}).forEach(function(b){
    s=s.replace(new RegExp('(^|[^a-z])'+b.replace(/[-]/g,'\\-')+'(?![a-z0-9])','g'),'$1'+BRANDS[b]);});
  s=s.replace(new RegExp(AMOUNT.source,'gi'),' ').replace(/\s+/g,' ').trim();
  var names=generics().sort(function(a,b){return b.length-a.length;});
  for(var i=0;i<names.length;i++){var g=names[i],at=(' '+s+' ').indexOf(' '+g+' ');if(at<0)continue;
    var rest=(' '+s+' ').replace(' '+g+' ',' ').split(' ').filter(Boolean);
    if(rest.every(function(w){w=w.replace(/^[.,;]+|[.,;]+$/g,'');return !w||FILLER.test(w)||BRANDS[w]===g||w===g;}))return g;
    return '';}
  return '';}
function generics(){var seen={};Object.keys((DATA&&DATA.prices)||{}).forEach(function(k){seen[k.split('|')[0]]=1;});return Object.keys(seen);}
/* every listed strength of a generic -> [{key, e, amt}] */
function strengths(g){return Object.keys(DATA.prices).filter(function(k){return k.indexOf(g+'|')===0;}).map(function(k){return {key:k,e:DATA.prices[k],amt:amount(k.split('|')[1])};});}

/* doses per 30 days; null when the schedule cannot be read */
function perMonth(freq){
  var f=' '+lc(freq).replace(/\./g,'').replace(/\bprn\b/g,' ')+' ';
  if(/\b(?:then|taper|once$|x ?1\b|stat|one[- ]time|single dose|sliding|titrat)|\bx ?1 dose/.test(f.trim()))return null;
  var m;
  if(/\b(?:monthly|q ?month|once a month|q4 ?w)\b/.test(f))return 1;
  if(/\b(?:q2 ?w|every 2 weeks|biweekly)\b/.test(f))return 2;
  if(/\b(?:mwf|(?:3|three) ?(?:x|times) ?(?:a |per |\/ ?)?w(?:ee)?k(?:ly)?)\b/.test(f))return 12;
  if(/\b(?:twice|2 ?x|2 times) ?(?:a |per |\/ ?)?w(?:ee)?k(?:ly)?\b/.test(f))return 8;
  if(/\b(?:q1 ?w|q ?w(?:ee)?k(?:ly)?|weekly|q7 ?d|once a week|every week)\b/.test(f))return 4;
  if(/\b(?:mon|tues?|wed|thur?s?|fri|sat|sun)(?:day)?\b/.test(f))return null;
  if(/\b(?:qod|q2 ?d|q48 ?h|every other day)\b/.test(f))return 15;
  if((m=f.match(/\bq ?(\d+) ?(?:-|to) ?\d+ ?h/)))return null;
  if((m=f.match(/\bq ?(\d+) ?h(?:r|rs|ours?)?\b/)))return {4:180,6:120,8:90,12:60,24:30}[m[1]]||null;
  if(/\bqid\b|\b4 times (?:a |per )?(?:daily|day)\b|\bfour times\b|\bac ?(?:&|and) ?hs\b/.test(f))return 120;
  if(/\btid\b|\b3 times (?:a |per )?(?:daily|day)\b|\bthree times\b/.test(f))return 90;
  if(/\bbid\b|\btwice\b|\b2 times (?:a |per )?(?:daily|day)\b/.test(f))return 60;
  var times=f.match(/\b(?:qam|qpm|qhs|hs|am|pm|bedtime|breakfast|lunch|noon|supper|dinner|morning|evening)\b/g)||[];
  if(times.length>1&&/&|\band\b|\+|,|\//.test(f))return 30*times.length;
  if(times.length||/\b(?:daily|od|qd|qday|q day|once a day|every day)\b/.test(f))return 30;
  return null;}

/* how many of the listed unit one dose takes, and the entry: {e, n} | null */
function pick(g,nameAmt,doseText){
  var list=strengths(g),d=lc(doseText),da=amount(d),count=null,m;
  if((m=d.match(/^(\d+(?:\.\d+)?|½|¼)\s*(?:-\s*\d+\s*)?(?:tab|tablet|cap|capsule|nebule|neb|packet|pkt|sachet)s?\b/)))count=m[1]==='½'?0.5:m[1]==='¼'?0.25:+m[1];
  var range=/\d\s*(?:-|–|to)\s*\d/.test(d);
  function at(a){return list.filter(function(x){return x.amt&&a&&x.amt.u===a.u&&Math.abs(x.amt.v-a.v)<1e-9;})[0];}
  var base=nameAmt?at(nameAmt):null;
  if(nameAmt&&!base&&g!=='potassium chloride')return null; /* a strength we have no price for */
  if(base&&base.e.split_of){var whole=at(amount(base.e.split_of));return whole?{e:whole.e,n:base.amt.v/whole.amt.v*(count||1),range:range}:null;}
  if(base){
    if(count!=null)return {e:base.e,n:count,range:range};
    if(da&&da.u===base.amt.u)return {e:base.e,n:da.v/base.amt.v,range:range};
    return {e:base.e,n:1,range:range||!!(d&&!da)};}
  if(!da)return null;
  var x=at(da);
  if(x&&x.e.split_of){var w=at(amount(x.e.split_of));return w?{e:w.e,n:x.amt.v/w.amt.v,range:range}:null;}
  if(x)return {e:x.e,n:count||1,range:range};
  /* no tablet of exactly that strength: half a tablet, else whole multiples */
  var same=list.filter(function(y){return y.amt&&y.amt.u===da.u&&!y.e.split_of;}).sort(function(a,b){return a.amt.v-b.amt.v;});
  if(!same.length||same[0].e.unit_label!=='tab')return null;
  var half=same.filter(function(y){return Math.abs(y.amt.v/2-da.v)<1e-9;})[0];
  if(half)return {e:half.e,n:0.5,range:range};
  var mult=same.filter(function(y){var q=da.v/y.amt.v;return q>1&&Math.abs(q-Math.round(q))<1e-9;}).pop();
  return mult?{e:mult.e,n:Math.round(da.v/mult.amt.v),range:range}:null;}

function money(x){return '$'+(x>0&&x<0.005?x.toFixed(3):x.toFixed(2));}
var COVER={Reg:'Regular Benefit',SA:'Limited Coverage / Special Authority','Non-Benefit':'Non-Benefit'};
var SUFFIX={SA:' • SA','Non-Benefit':' • Non-Ben'};

/* m = {name, dose, route, freq, prn} -> {text, unitPrice, qty, monthly, coverage, title} | null */
function estimate(m){
  if(!DATA||!m||!m.name)return null;
  var name=lc(m.name),route=lc(m.route),freq=lc(m.freq),dose=lc(m.dose),all=[name,route,freq,dose].join(' ');
  if(/\b(?:iv|ivp|ivpb|intravenous|im|intramuscular|infusion)\b/.test(all))return null;
  if(/\b(?:sr|xl|xr|er|la|cr|cd)\b/.test(name)&&!/gliclazide|diamicron|potassium|k-dur|kcl/.test(name))return null;
  var g=normalizeDrug(name);if(!g)return null;
  if(g==='semaglutide'){if(/\b(?:rybelsus|wegovy|oral|po|tab|tabs|tablet)\b/.test(all))return null;}
  else if(/\b(?:sc|subcut\w*|injection|inj)\b/.test(route+' '+name))return null;
  if(g==='budesonide'&&!/neb|\d\s*mg\s*\/\s*\d*\s*ml|mg\/ml/.test(all))return null; /* only the nebules are priced, not inhalers or capsules */
  if(g==='potassium chloride'&&/\b(?:liq\w*|solution|ml|8 ?mmol|600 ?mg)\b/.test(all))return null;
  var na=amount(name.replace(/\([^)]*\)/g,' '));
  if(na&&na.per&&g==='budesonide')na={v:na.v/na.per*2,u:na.u}; /* 0.25 mg/mL nebuamp = 0.5 mg/2 mL */
  if(na&&g==='potassium chloride'){if(na.u==='mg'&&na.v!==1500)return null;na={v:20,u:'mmol'};}
  var p=pick(g,na,dose);
  if(!p)return null;
  if(typeof p.e.unit_price!=='number')return p.e.coverage==='Non-Benefit'?{text:'Non-Ben (no list price)',unitPrice:null,qty:null,monthly:null,coverage:'Non-Benefit',prn:!!m.prn,
    title:'BC PharmaCare: Non-Benefit (not covered); PharmaCare lists no price'+(p.e.as_of?' · data file '+p.e.as_of:'')}:null;
  var e=p.e,prn=!!m.prn||/\bprn\b/.test(freq+' '+dose),label=e.unit_label||'tab';
  var n=p.n,dpm=prn||p.range?null:perMonth(freq||(dose.match(/\b(?:daily|od|bid|tid|qid|qam|qhs)\b/)||[''])[0]),qty=null;
  if(dpm!=null&&n>0){
    if(e.doses_per_unit){var da=amount(dose),per=da?da.v/0.5:1;qty=Math.ceil(dpm*per/e.doses_per_unit);}
    else if(n>=0.25&&Math.abs(n*4-Math.round(n*4))<1e-9)qty=n*dpm;}
  if(e.doses_per_unit){var sd=amount(dose);if(sd&&sd.v>1)return null;}
  var monthly=qty==null?null:qty*e.unit_price;
  var unit='~'+money(e.unit_price)+'/'+label;
  var text=unit+(prn?' (PRN)':monthly==null?'':' (~'+money(monthly)+'/mo)')+(SUFFIX[e.coverage]||'');
  var title='BC PharmaCare: '+(COVER[e.coverage]||'coverage not checked')+(e.notes&&e.notes!=='Special Authority'?' · '+e.notes:'')
    +(qty==null?'':' · '+(Math.round(qty*100)/100)+' '+label+(qty===1?'':'s')+' per 30 days')
    +' · list price'+(e.as_of?' as of '+e.as_of:DATA.effective?' effective '+DATA.effective:'')+', excl. dispensing fee';
  return {text:text,unitPrice:e.unit_price,unitLabel:label,qty:qty,monthly:monthly,coverage:e.coverage,prn:prn,title:title};}

/* a typed line such as "atorvastatin 40 mg daily" -> {name, dose, freq, at: where the name ends} */
function parseLine(line){var s=String(line||''),m=s.match(/\s(?=\d|½|¼|(?:po|oral|iv|sc|sl)\b)/i);
  var name=m?s.slice(0,m.index):s,sig=m?s.slice(m.index+1):'';
  var after=sig.split(/→|->|\bto\b(?=\s*\d)/).pop(),a=after.match(AMOUNT)||sig.match(AMOUNT);
  return {name:name,dose:a?a[0]:'',route:/\biv\b/i.test(sig)?'IV':'',freq:sig,end:name.length};}
function fromText(line){var x=parseLine(line);
  var r=estimate({name:x.name,dose:x.dose,route:x.route,freq:x.freq,prn:/\bprn\b/i.test(x.freq)});return r;}
/* "" or " ~$0.14/tab (~$4.20/mo)", to append after a medication name */
function suffix(m){var r=estimate(m);return r?' '+r.text:'';}
/* the typed line with the price put right after the drug name */
function annotate(line){var x=parseLine(line),r=fromText(line);return r?x.name+' '+r.text+String(line).slice(x.end):String(line||'');}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function badge(m){var r=estimate(m);return r?' <span class="medprice" title="'+esc(r.title)+'">'+esc(r.text)+'</span>':'';}

function setData(d){DATA=d&&d.prices?d:null;}
/* fetch the price file once; cb runs after it arrives */
function load(url,cb){
  if(DATA){if(cb)cb();return Promise.resolve(true);}
  if(!root.fetch)return Promise.resolve(false);
  if(!loading)loading=root.fetch(url).then(function(r){if(!r.ok)throw new Error(r.status);return r.json();}).then(function(d){setData(d);return !!DATA;})
    .catch(function(){loading=null;return false;});
  return loading.then(function(ok){if(ok&&cb)cb();return ok;});}

var api={setData:setData,load:load,ready:function(){return !!DATA;},normalizeDrug:normalizeDrug,perMonth:perMonth,estimate:estimate,
  fromText:fromText,suffix:suffix,annotate:annotate,badge:badge};
root.MedPricing=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
