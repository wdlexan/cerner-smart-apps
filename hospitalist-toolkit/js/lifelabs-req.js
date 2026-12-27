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
  return {address:parts.join(', '),city:[city,prov].filter(Boolean).join(', '),postal:postal};}
function orderer(store){var d={};try{d=JSON.parse((store||root.localStorage).getItem(ORDERER_KEY)||'{}')||{};}catch(e){}
  var o={};ORDERER.forEach(function(k){o[k]=str(d[k]);});return o;}
function saveOrderer(v,store){var o={};ORDERER.forEach(function(k){o[k]=str(v[k]);});(store||root.localStorage).setItem(ORDERER_KEY,JSON.stringify(o));}
/* values the modal starts with. opts: {orderingName, copy:{name,number,fax}, antibiotics, saved, now} */
function prefill(p,opts){p=p||{};opts=opts||{};
  var now=opts.now||new Date(),n=splitName(p.name),a=splitAddress(p.address),saved=opts.saved||{},copy=opts.copy||{};
  var dob=str(p.dob).match(/^(\d{4})-(\d{1,2})-(\d{1,2})/),meds=((p.admission||{}).meds||[]).map(function(m){return typeof m==='string'?m:[m.name,m.text,m.drug].filter(Boolean).join(' ');}).join('\n');
  var v={surname:n.surname,first:n.first,initials:'',dobDay:dob?pad(+dob[3]):'',dobMonth:dob?pad(+dob[2]):'',dobYear:dob?dob[1]:'',
    sex:/^m/i.test(p.sex||'')?'M':/^f/i.test(p.sex||'')?'F':'',phn:str(p.phn),address:a.address,city:a.city,postal:a.postal,
    phone:str(p.phone||p.cell),chart:str(p.mrn),billMsp:true,
    date:now.getFullYear()+'-'+pad(now.getMonth()+1)+'-'+pad(now.getDate()),time:'',diagnosis:str(p.reason),
    pregnant:'',fasting:'',anticoagulant:ANTICOAG.test(meds)?'Y':'',antibiotics:opts.antibiotics?'Y':'',
    copyName:str(copy.name),copyMsp:str(copy.number),copyFax:str(copy.fax),
    otherTests:'',standingExpiry:'',standingFrequency:''};
  ORDERER.forEach(function(k){v[k]=str(saved[k]);});
  if(!v.orderingName)v.orderingName=str(opts.orderingName);
  return v;}
/* modal values + ticked test ids -> {text:{key:string}, checks:[id]} */
function compile(v,tests){var text={},checks=(tests||[]).slice();
  Object.keys(v).forEach(function(k){if(typeof v[k]==='string'&&!/^(sex|pregnant|fasting|anticoagulant|antibiotics)$/.test(k)&&str(v[k]))text[k]=str(v[k]);});
  if(v.sex==='M')checks.push('sexM');if(v.sex==='F')checks.push('sexF');
  if(v.billMsp)checks.push('billMsp');
  ['pregnant','fasting','anticoagulant','antibiotics'].forEach(function(k){if(v[k]==='Y')checks.push(k+'Yes');if(v[k]==='N')checks.push(k+'No');});
  return {text:text,checks:checks};}
function entries(map){var o={};Object.keys(map.fields||{}).forEach(function(k){o[k]=map.fields[k];});
  (map.tests||[]).forEach(function(t){o[t.id]=t;});return o;}
function placed(e){return !!e&&(!!e.field||(typeof e.x==='number'&&typeof e.y==='number'));}
/* Helvetica can only encode Latin-1 */
function latin(s){return str(s).replace(/≥/g,'>=').replace(/≤/g,'<=').replace(/→/g,'->').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[–—]/g,'-').replace(/[^\x20-\x7E\xA0-\xFF]/g,'?');}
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
async function fill(PDFLib,blank,map,data){
  var doc=await PDFLib.PDFDocument.load(blank),form=doc.getForm(),font=await doc.embedFont(PDFLib.StandardFonts.Helvetica);
  var pages=doc.getPages(),all=entries(map),cal=map.calibration||{},dx=cal.dx||0,dy=cal.dy||0,unmapped=[],overflow=[],usedForm=false;
  var black=PDFLib.rgb(0,0,0),names=form.getFields().map(function(f){return f.getName();});
  var has=function(e){return placed(e)&&(!e.field||names.indexOf(e.field)>=0);};
  Object.keys(data.text).forEach(function(k){
    var e=all[k],s=latin(data.text[k]);if(!has(e))return unmapped.push({key:k,value:data.text[k]});
    if(e.field){var tf=form.getTextField(e.field);if(tf.getMaxLength()!==undefined&&s.length>tf.getMaxLength()){overflow.push(k);s=s.slice(0,tf.getMaxLength());}tf.setText(s);usedForm=true;return;}
    var size=e.size||9,max=e.maxLines||1,w=e.maxWidth||0,lines=[s];
    while(w){lines=max>1?wrap(s,font,size,w):[s];if(size<=6||(lines.length<=max&&lines.every(function(l){return font.widthOfTextAtSize(l,size)<=w;})))break;size-=0.5;}
    if(lines.length>max||(w&&lines.some(function(l){return font.widthOfTextAtSize(l,size)>w;})))overflow.push(k);
    lines.slice(0,max).forEach(function(l,i){pages[e.page||0].drawText(l,{x:e.x+dx,y:e.y+dy-i*(size+1),size:size,font:font,color:black});});});
  data.checks.forEach(function(k){
    var e=all[k];if(!has(e))return unmapped.push({key:k,value:'ticked'});
    if(e.field){usedForm=true;var f=form.getFields()[names.indexOf(e.field)];
      if(f.constructor.name.indexOf('RadioGroup')>=0)f.select(e.option);else f.check();return;}
    var s=e.size||9;pages[e.page||0].drawText('X',{x:e.x+dx,y:e.y+dy,size:s,font:font,color:black});});
  if(usedForm){form.updateFieldAppearances(font);form.flatten();}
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
    return items.length?sec(s,items.map(function(t){return '<label class="llr-line"><input type="checkbox" data-t="'+esc(t.id)+'">'+esc(t.label)+'</label>';}).join('')):'';}).join('');
  box=root.document.createElement('div');box.className='llr-ov no-print';
  box.innerHTML='<div class="llr-card" role="dialog" aria-label="LifeLabs requisition"><div style="display:flex;justify-content:space-between"><b style="font-size:16px">LifeLabs requisition</b><button type="button" data-a="x">✕</button></div>'
    +sec('Patient',inp('surname','Surname')+inp('first','First name')+inp('initials','Initials')+inp('dobDay','DOB day')+inp('dobMonth','DOB month')+inp('dobYear','DOB year')
      +'<label>Sex<select data-k="sex">'+['','M','F'].map(function(o){return '<option value="'+o+'"'+(v.sex===o?' selected':'')+'>'+(o||'—')+'</option>';}).join('')+'</select></label>'
      +inp('phn','PHN')+inp('address','Address')+inp('city','City, province')+inp('postal','Postal code')+inp('phone','Phone')+inp('chart','Chart #')
      +'<label class="llr-line"><input type="checkbox" data-k="billMsp"'+(v.billMsp?' checked':'')+'>Bill to MSP</label>',true)
    +sec('Ordering physician (remembered in this browser)',inp('orderingName','Name')+inp('orderingMsp','MSP #')+inp('orderingAddress','Address')+inp('orderingPhone','Phone')+inp('orderingFax','Fax'),!v.orderingMsp)
    +sec('Copy to (family physician)',inp('copyName','Name')+inp('copyMsp','MSP / practitioner #')+inp('copyFax','Fax'),true)
    +sec('Clinical',inp('date','Date','date')+inp('time','Time','time')+inp('diagnosis','Diagnosis / indications')+yn('pregnant','Pregnant')+yn('fasting','Fasting')+yn('anticoagulant','Anticoagulant')+yn('antibiotics','Antibiotics'),true)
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
      var warn=[];if(out.unmapped.length)warn.push('NOT on the PDF, add by hand: '+out.unmapped.map(function(u){return name(u.key)+(u.value==='ticked'?'':' = '+u.value);}).join('; '));
      if(out.overflow.length)warn.push('Too long for its box, check: '+out.overflow.map(name).join(', '));
      msg.textContent=warn.join('\n');
      var url=root.URL.createObjectURL(new root.Blob([out.bytes],{type:'application/pdf'}));urls.push(url);
      var fn='lifelabs-req-'+(val.date||'')+'.pdf';
      q('links').innerHTML='<a href="'+url+'" download="'+fn+'">Download</a> · <a href="'+url+'" target="_blank" rel="noopener">Open</a>';
      q('links').querySelector('a').click();
    }catch(e){msg.textContent='Could not make the PDF: '+e.message;}};}
var api={prefill:prefill,compile:compile,fill:fill,inspect:inspect,splitName:splitName,splitAddress:splitAddress,orderer:orderer,saveOrderer:saveOrderer,entries:entries,placed:placed,open:open,close:close,loadLib:loadLib};
root.LLReq=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
