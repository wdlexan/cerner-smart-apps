/* LifeLabs BC Standard Outpatient Laboratory Requisition (D2350): window.LLReq + module.exports.
   Positions and field names live in data/lifelabs_req_map.json. Everything is filled in the browser with pdf-lib;
   the only requests are for the blank form and map (same site) and the pdf-lib library. Signature is never filled. */
(function(root){
'use strict';
var MAP_URL='data/lifelabs_req_map.json',ORDERER_KEY='tk_lab_orderer_v1';
var LIB='https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js';
var ORDERER=['orderingName','orderingMsp','orderingAddress','orderingPhone','orderingFax'];
var ANTICOAG=/\b(warfarin|coumadin|apixaban|eliquis|rivaroxaban|xarelto|dabigatran|pradaxa|edoxaban|heparin|enoxaparin|dalteparin|tinzaparin|fondaparinux)\b/i;

function str(v){return String(v==null?'':v).replace(/\s+/g,' ').trim();}
function pad(n){return (n<10?'0':'')+n;}
function splitName(n){n=str(n);var i=n.indexOf(',');
  if(i>=0)return {surname:n.slice(0,i).trim(),first:n.slice(i+1).trim()};
  var w=n.split(' ');return w.length<2?{surname:n,first:''}:{surname:w.pop(),first:w.join(' ')};}
/* "123 Main St, Victoria, BC V8Z 5M1" -> street / city+province / postal; unknown parts stay blank */
function splitAddress(a){var s=str(a),postal='';
  var m=s.match(/\b([A-Za-z]\d[A-Za-z])\s?(\d[A-Za-z]\d)\b/);
  if(m){postal=(m[1]+' '+m[2]).toUpperCase();s=s.replace(m[0],'').replace(/[\s,]+$/,'');}
  var parts=s.split(',').map(str).filter(Boolean),prov='';
  if(parts.length&&/^(BC|B\.C\.|British Columbia|AB|Alberta|YT|Yukon)$/i.test(parts[parts.length-1]))prov=parts.pop();
  var city=parts.length>1?parts.pop():'';
  return {address:parts.join(', '),city:city,province:prov?(/^(B\.?C\.?|British Columbia)$/i.test(prov)?'BC':prov):'',postal:postal};}
function orderer(store){var d={};try{d=JSON.parse((store||root.localStorage).getItem(ORDERER_KEY)||'{}')||{};}catch(e){}
  var o={};ORDERER.forEach(function(k){o[k]=str(d[k]);});return o;}
function saveOrderer(v,store){var o={};ORDERER.forEach(function(k){o[k]=str(v[k]);});(store||root.localStorage).setItem(ORDERER_KEY,JSON.stringify(o));}
/* values the modal starts with. opts: {orderingName, copy:{name,number,fax}, antibiotics, saved, now} */
function prefill(p,opts){p=p||{};opts=opts||{};
  var now=opts.now||new Date(),n=splitName(p.name),a=splitAddress(p.address),saved=opts.saved||{},copy=opts.copy||{},abx=(opts.antibiotics||[]).map(str).filter(Boolean);
  var dob=str(p.dob).match(/^(\d{4})-(\d{1,2})-(\d{1,2})/),meds=((p.admission||{}).meds||[]).map(function(m){return typeof m==='string'?m:[m.name,m.text,m.drug].filter(Boolean).join(' ');}).join('\n');
  var v={surname:n.surname,first:n.first,initials:'',dobDay:dob?pad(+dob[3]):'',dobMonth:dob?pad(+dob[2]):'',dobYear:dob?dob[1]:'',
    sex:/^m/i.test(p.sex||'')?'M':/^f/i.test(p.sex||'')?'F':'',phn:str(p.phn),address:a.address,city:a.city,postal:a.postal,
    phone:str(p.phone||p.cell),billMsp:true,
    date:now.getFullYear()+'-'+pad(now.getMonth()+1)+'-'+pad(now.getDate()),time:'',diagnosis:str(p.reason),
    pregnant:'',fasting:'',anticoagulant:ANTICOAG.test(meds)?'Y':'',antibiotics:abx.length?'Y':'',anticoagSpecify:(meds.match(ANTICOAG)||[''])[0],
    medications:abx.length?'Antibiotics: '+abx.join(', '):'',province:a.province,phone2:'',fastingHours:'',
    copyName:str(copy.name),copyMsp:str(copy.number),copyFax:str(copy.fax),
    otherTests:'',standingExpiry:'',standingFrequency:''};
  if(p.phone&&p.cell)v.phone2=str(p.cell);
  ORDERER.forEach(function(k){v[k]=str(saved[k]);});
  if(!v.orderingName)v.orderingName=str(opts.orderingName);
  return v;}
/* modal values + ticked test ids -> {text:{key:string}, checks:[id]}. The ordering, copy-to and standing-order boxes are
   one field each on the form, so their parts are joined here (newlines are kept). */
function compile(v,tests){var text={},checks=(tests||[]).slice();
  var join=function(a,sep){return a.filter(function(x){return str(x);}).map(str).join(sep);},tag=function(t,k){return str(v[k])?t+str(v[k]):'';};
  var SKIP=/^(sex|pregnant|fasting|anticoagulant|antibiotics|ordering\w+|copy(Name|Msp|Fax)|standing(Expiry|Frequency))$/;
  Object.keys(v).forEach(function(k){if(typeof v[k]==='string'&&!SKIP.test(k)&&str(v[k]))text[k]=str(v[k]);});
  var o=join([v.orderingName,v.orderingAddress,join([tag('Ph ','orderingPhone'),tag('Fax ','orderingFax')],'  '),tag('MSP # ','orderingMsp')],'\n');if(o)text.ordering=o;
  var c=join([v.copyName,tag('MSP # ','copyMsp'),tag('Fax ','copyFax')],', ');if(c)text.copy1=c;
  if(str(v.standingExpiry)||str(v.standingFrequency))text.standing=join(['Standing order',tag('Effective: ','date'),tag('Frequency: ','standingFrequency'),tag('Expires: ','standingExpiry')],'\n');
  if(v.antibiotics==='Y'&&!/antibiotic/i.test(text.medications||''))text.medications=join([text.medications,'On antibiotics'],'; ');
  if(v.sex==='M')checks.push('sexM');if(v.sex==='F')checks.push('sexF');
  if(v.billMsp)checks.push('billMsp');
  ['pregnant','fasting','anticoagulant','antibiotics'].forEach(function(k){if(v[k]==='Y')checks.push(k+'Yes');if(v[k]==='N')checks.push(k+'No');});
  return {text:text,checks:checks};}
/* standing orders are valid for at most 24 months */
function expiryTooLong(date,expiry){var a=new Date(date+'T00:00'),b=new Date(expiry+'T00:00');if(isNaN(a)||isNaN(b))return false;a.setMonth(a.getMonth()+24);return b>a;}
function entries(map){var o={};Object.keys(map.fields||{}).forEach(function(k){o[k]=map.fields[k];});
  (map.tests||[]).forEach(function(t){o[t.id]=t;});return o;}
function placed(e){return !!e&&(!!e.field||(typeof e.x==='number'&&typeof e.y==='number'));}
/* Helvetica can only encode Latin-1 */
function latin(s){return String(s==null?'':s).replace(/≥/g,'>=').replace(/≤/g,'<=').replace(/→/g,'->').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[–—]/g,'-').replace(/β/g,'B').replace(/[^\n\x20-\x7E\xA0-\xFF]/g,'?').split('\n').map(str).filter(Boolean).join('\n');}
function wrap(s,font,size,width){var lines=[],cur='';s.split(' ').forEach(function(w){var t=cur?cur+' '+w:w;
  if(cur&&font.widthOfTextAtSize(t,size)>width){lines.push(cur);cur=w;}else cur=t;});if(cur)lines.push(cur);return lines;}
/* AcroForm report: field names, types and boxes, plus page sizes */
async function inspect(PDFLib,bytes){
  var doc=await PDFLib.PDFDocument.load(bytes),pages=doc.getPages(),fields=[];
  doc.getForm().getFields().forEach(function(f){f.acroField.getWidgets().forEach(function(w){
    var r=w.getRectangle(),ref=w.P(),page=0;pages.forEach(function(pg,i){if(ref&&pg.ref===ref)page=i;});
    fields.push({name:f.getName(),type:f.constructor.name.replace(/^PDF|\d+$/g,''),page:page,x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)});});});
  return {fields:fields,pages:pages.map(function(pg){var s=pg.getSize();return {w:s.width,h:s.height};})};}
/* -> {bytes, unmapped:[{key,value}], overflow:[key]}. A selected value with no position is reported, never dropped silently. */
/* AcroForm entries are placed at the field's own widget rectangle and drawn as page content (pdf-lib's flatten writes
   broken checkbox graphics for this form, whose boxes are already printed on the page); the form layer is then removed. */
async function fill(PDFLib,blank,map,data){
  var doc=await PDFLib.PDFDocument.load(blank),form=doc.getForm(),font=await doc.embedFont(PDFLib.StandardFonts.Helvetica);
  var pages=doc.getPages(),all=entries(map),cal=map.calibration||{},dx=cal.dx||0,dy=cal.dy||0,unmapped=[],overflow=[],taken={},skip=map.notOnForm||[];
  var black=PDFLib.rgb(0,0,0),byName={};form.getFields().forEach(function(f){byName[f.getName()]=f;});
  /* -> {page, x, y, w, h} of the field's widget (for grouped boxes, the one whose on-value is e.option), or null */
  var rect=function(e){var f=byName[e.field];if(!f)return null;var w=f.acroField.getWidgets().filter(function(x){return !e.option||x.getOnValue()===PDFLib.PDFName.of(e.option);})[0];
    if(!w)return null;var r=w.getRectangle(),page=0;pages.forEach(function(pg,i){if(w.P()&&pg.ref===w.P())page=i;});return {page:page,x:r.x,y:r.y,w:r.width,h:r.height};};
  var draw=function(page,s,x,y,size){pages[page].drawText(s,{x:x+dx,y:y+dy,size:size,font:font,color:black});};
  var lay=function(s,size,w,multi){var out=[];s.split('\n').forEach(function(p){out=out.concat(multi?wrap(p,font,size,w):[p]);});return out;};
  var wide=function(lines,size,w){return lines.every(function(l){return font.widthOfTextAtSize(l,size)<=w;});};
  Object.keys(data.text).forEach(function(k){
    var e=all[k],r=placed(e)&&e.field?rect(e):null;if(!placed(e)||(e.field&&!r))return unmapped.push({key:k,value:data.text[k]});
    var s=latin(data.text[k]),multi=r?!!e.multiline:(e.maxLines||1)>1,w=r?r.w-4:(e.maxWidth||Infinity),size=r?10:(e.size||9),lines,fits;
    if(!multi)s=s.replace(/\n/g,' ');
    for(;;size-=0.5){lines=lay(s,size,w,multi);fits=wide(lines,size,w)&&(r?lines.length===1||lines.length*size*1.15<=r.h:lines.length<=(e.maxLines||1));if(fits||size<=6)break;}
    if(!fits){overflow.push(k);lines=lines.slice(0,Math.max(1,r?Math.floor(r.h/(size*1.15)):e.maxLines||1));}
    lines.forEach(function(l,i){
      if(!r)return draw(e.page||0,l,e.x,e.y-i*(size+1),size);
      draw(r.page,l,r.x+2,multi?r.y+r.h-size-i*size*1.15:r.y+Math.max(2,(r.h-size*0.7)/2),size);});});
  data.checks.forEach(function(k){
    if(skip.indexOf(k)>=0)return;
    var e=all[k],r=placed(e)&&e.field?rect(e):null;if(!placed(e)||(e.field&&!r))return unmapped.push({key:k,value:'ticked'});
    if(!r)return draw(e.page||0,'X',e.x,e.y,e.size||9);
    if(e.option){if(taken[e.field])return unmapped.push({key:k,value:'ticked',reason:'only one choice per group'});taken[e.field]=true;}
    var size=Math.min(r.w,r.h)+1;draw(r.page,'X',r.x+(r.w-font.widthOfTextAtSize('X',size))/2,r.y+(r.h-size*0.72)/2,size);});
  pages.forEach(function(pg){pg.node.delete(PDFLib.PDFName.of('Annots'));});doc.catalog.delete(PDFLib.PDFName.of('AcroForm'));
  return {bytes:await doc.save(),unmapped:unmapped,overflow:overflow};}

/* ---- modal ---- */
var lib=null,box=null,urls=[];
function loadLib(){if(root.PDFLib)return Promise.resolve(root.PDFLib);return lib||(lib=new Promise(function(ok,no){var s=root.document.createElement('script');s.src=LIB;
  s.onload=function(){ok(root.PDFLib);};s.onerror=function(){lib=null;s.remove();no(new Error('could not load the PDF library; check the connection'));};root.document.head.appendChild(s);}));}
function close(){if(box)box.remove();box=null;urls.forEach(function(u){root.URL.revokeObjectURL(u);});urls=[];}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function style(){if(root.document.getElementById('llrCss'))return;var c=root.document.createElement('style');c.id='llrCss';
  c.textContent='.llr-ov{position:fixed;inset:0;background:rgba(15,23,42,.45);z-index:110;display:flex;justify-content:center;align-items:flex-start;padding:12px;overflow:auto}'
  +'.llr-card{background:#fff;color:#0f172a;border-radius:12px;padding:14px 16px;max-width:760px;width:100%;font-size:13px}'
  +'.llr-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px}.llr-card label{display:flex;flex-direction:column;font-size:11px;font-weight:600}'
  +'.llr-card input:not([type=checkbox]),.llr-card select,.llr-card textarea{width:100%;box-sizing:border-box;font:inherit;font-weight:400}'
  +'.llr-card label.llr-line{flex-direction:row;gap:5px;align-items:center;font-weight:400;font-size:12px}.llr-card summary{cursor:pointer;font-weight:700;margin-top:8px}'
  +'.llr-msg{margin-top:8px;font-weight:600;color:#b91c1c;white-space:pre-line}.llr-act{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}';
  root.document.head.appendChild(c);}
async function open(p,opts){
  close();style();opts=opts||{};
  var base=opts.base||'../../',map;
  try{var r=await root.fetch(base+MAP_URL,{cache:'no-cache'});if(!r.ok)throw 0;map=await r.json();}catch(e){root.alert('LifeLabs requisition map could not be loaded.');return;}
  var v=prefill(p,Object.assign({saved:orderer()},opts));
  var inp=function(k,label,type){return '<label>'+esc(label)+'<input data-k="'+k+'" type="'+(type||'text')+'" value="'+esc(v[k])+'"></label>';};
  var yn=function(k,label){return '<label>'+label+'<select data-k="'+k+'">'+['','Y','N'].map(function(o){return '<option value="'+o+'"'+(v[k]===o?' selected':'')+'>'+(o||'—')+'</option>';}).join('')+'</select></label>';};
  var sec=function(t,body,isOpen){return '<details'+(isOpen?' open':'')+'><summary>'+esc(t)+'</summary><div class="llr-grid">'+body+'</div></details>';};
  var tests=(map.sections||[]).map(function(s){var items=(map.tests||[]).filter(function(t){return t.section===s;});
    return items.length?sec(s,items.map(function(t){var site=t.site&&map.fields[t.site];return '<div><label class="llr-line"><input type="checkbox" data-t="'+esc(t.id)+'">'+esc(t.label)+'</label>'
      +(site?'<input data-k="'+esc(t.site)+'" placeholder="'+esc(site.label)+'" aria-label="'+esc(site.label)+'">':'')+'</div>';}).join('')):'';}).join('');
  box=root.document.createElement('div');box.className='llr-ov no-print';
  box.innerHTML='<div class="llr-card" role="dialog" aria-label="LifeLabs requisition"><div style="display:flex;justify-content:space-between"><b style="font-size:16px">LifeLabs requisition</b><button type="button" data-a="x">✕</button></div>'
    +sec('Patient',inp('surname','Surname')+inp('first','First name')+inp('initials','Initials')+inp('dobDay','DOB day')+inp('dobMonth','DOB month')+inp('dobYear','DOB year')
      +'<label>Sex<select data-k="sex">'+['','M','F'].map(function(o){return '<option value="'+o+'"'+(v.sex===o?' selected':'')+'>'+(o||'—')+'</option>';}).join('')+'</select></label>'
      +inp('phn','PHN')+inp('address','Address')+inp('city','City')+inp('province','Province')+inp('postal','Postal code')+inp('phone','Phone')+inp('phone2','Second phone')
      +'<label class="llr-line"><input type="checkbox" data-k="billMsp"'+(v.billMsp?' checked':'')+'>Bill to MSP</label>',true)
    +sec('Ordering physician (remembered in this browser)',inp('orderingName','Name')+inp('orderingMsp','MSP #')+inp('orderingAddress','Address')+inp('orderingPhone','Phone')+inp('orderingFax','Fax'),!v.orderingMsp)
    +sec('Copy to (family physician)',inp('copyName','Name')+inp('copyMsp','MSP / practitioner #')+inp('copyFax','Fax'),true)
    +sec('Clinical',inp('date','Date','date')+inp('time','Time','time')+inp('diagnosis','Diagnosis / indications')+yn('pregnant','Pregnant')+yn('fasting','Fasting')+yn('anticoagulant','Anticoagulant')+yn('antibiotics','Antibiotics')+inp('anticoagSpecify','Which anticoagulant')+inp('fastingHours','Hours fasting')+inp('medications','Current medications / last dose')
      +'<label>'+esc(map.fields.clinicalInfo.label)+'<input data-k="clinicalInfo"></label>',true)
    +(tests||'<p class="llr-msg">No test checkboxes are mapped yet. Type tests under Other tests.</p>')
    +sec('Other tests / standing order','<label style="grid-column:1/-1">Other tests<textarea data-k="otherTests" rows="2"></textarea></label>'+inp('standingExpiry','Standing order expiry','date')+inp('standingFrequency','Frequency'),true)
    +'<div class="llr-msg" data-a="msg" role="status"></div><div class="llr-act"><button type="button" class="pri" data-a="go">Generate PDF</button><span data-a="links"></span>'
    +'<label class="llr-line">Blank form (only if not on the site) <input type="file" accept="application/pdf" data-a="file"></label></div></div>';
  root.document.body.appendChild(box);
  var el=box,q=function(a){return el.querySelector('[data-a="'+a+'"]');};
  el.addEventListener('click',function(e){if(e.target===el||(e.target.dataset&&e.target.dataset.a==='x'))close();});
  q('go').onclick=async function(){var msg=q('msg');msg.textContent='';
    var val={},ticked=[];el.querySelectorAll('[data-k]').forEach(function(i){val[i.dataset.k]=i.type==='checkbox'?i.checked:i.value;});
    el.querySelectorAll('[data-t]:checked').forEach(function(i){ticked.push(i.dataset.t);});
    try{saveOrderer(val);}catch(e){}
    try{var PDFLib=await loadLib(),file=q('file').files[0],blank;
      if(file)blank=await file.arrayBuffer();else{var r=await root.fetch(base+map.pdf);if(!r.ok)throw new Error('the blank form is not on the site; choose the D2350 PDF below');blank=await r.arrayBuffer();}
      var out=await fill(PDFLib,blank,map,compile(val,ticked));
      var labels=entries(map),name=function(k){return (labels[k]&&labels[k].label)||k;};
      var warn=[];if(expiryTooLong(val.date,val.standingExpiry))warn.push('Standing order expiry is more than 24 months away.');if(out.unmapped.length)warn.push('NOT on the PDF, add by hand: '+out.unmapped.map(function(u){return name(u.key)+(u.value==='ticked'?(u.reason?' ('+u.reason+')':''):' = '+u.value);}).join('; '));
      if(out.overflow.length)warn.push('Too long for its box, check: '+out.overflow.map(name).join(', '));
      msg.textContent=warn.join('\n');
      var url=root.URL.createObjectURL(new root.Blob([out.bytes],{type:'application/pdf'}));urls.push(url);
      var fn='lifelabs-req-'+(val.date||'')+'.pdf';
      q('links').innerHTML='<a href="'+url+'" download="'+fn+'">Download</a> · <a href="'+url+'" target="_blank" rel="noopener">Open</a>';
      q('links').querySelector('a').click();
    }catch(e){msg.textContent='Could not make the PDF: '+e.message;}};}
var api={expiryTooLong:expiryTooLong,prefill:prefill,compile:compile,fill:fill,inspect:inspect,splitName:splitName,splitAddress:splitAddress,orderer:orderer,saveOrderer:saveOrderer,entries:entries,placed:placed,open:open,close:close,loadLib:loadLib};
root.LLReq=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
