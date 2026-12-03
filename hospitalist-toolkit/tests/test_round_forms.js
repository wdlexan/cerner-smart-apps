const fs=require('fs'),a=require('assert');
const html=fs.readFileSync(__dirname+'/../tools/round/index.html','utf8');
const code=html.slice(html.indexOf('/* ---- Actionable forms'),html.indexOf('/* ---- end Actionable forms'));
const document={addEventListener(){}},esc=s=>String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;'),fmt=d=>d,trunc=(s,n)=>String(s||'').slice(0,n),todayStr=()=>'2026-12-03';
const {frmScan,frmCtx,frmText,FRM_FORMS,frmPrintHtml}=new Function('document','esc','fmt','trunc','todayStr',code+';return {frmScan,frmCtx,frmText,FRM_FORMS,frmPrintHtml};')(document,esc,fmt,trunc,todayStr);

const P=(o)=>Object.assign({name:'DOE, Jane',dob:'1950-01-02',sex:'F',phn:'9876543210',phone:'250-555-0100',cell:'',room:'7B-12',address:'1 Main St',notes:[],tasks:[],consults:[],pending:[],imaging:[],labs:[],basics:{},baseline:{},discharge:{followup:[]},admission:{problems:[],meds:[],medsRaw:'',raw:''},noteDraft:{text:''}},o||{});
const note=t=>({date:'2026-12-02',text:t});
let m=frmScan(P({admission:{problems:[{text:'New diagnosis of lung adenocarcinoma',status:'Active',plan:''}],meds:[],raw:''}}));a(m.bccancer);
m=frmScan(P({admission:{problems:[{text:'History of breast cancer, in remission',status:'Active'}],meds:[]}}));a(!m.bccancer,'history ignored');
m=frmScan(P({notes:[note('No metastatic disease on CT.')]}));a(!m.bccancer,'negated');
m=frmScan(P({notes:[note('First seizure this AM, witnessed GTC 2 minutes.')]}),'');a(m.seizure);
m=frmScan(P({notes:[note('New seizure on known epilepsy')]}),'Epilepsy');a(!m.seizure,'epilepsy suppresses');
m=frmScan(P({tasks:[{text:'Refer UMAC for 1 week',done:false}]}));a(m.umac);
m=frmScan(P({tasks:[{text:'Refer UMAC',done:true}]}));a(!m.umac,'done task');
m=frmScan(P({consults:[{service:'GI',recs:[{text:'outpatient colonoscopy in 6 weeks'}]}]}));a(m.gi);
m=frmScan(P({notes:[note('Suicidal ideation with plan. Form 4.1 completed.')]}));a(m.mha);
m=frmScan(P({notes:[note('Denies suicidal ideation.')]}));a(!m.mha,'denies');
m=frmScan(P({admission:{problems:[{text:'Newly diagnosed HFrEF',status:'Active'}],meds:[]}}));a(m.hfc);
// builders
const fd={observations:[{code:{text:'Potassium'},valueQuantity:{value:4.1,unit:'mmol/L'},effectiveDateTime:'2026-12-02T06:00:00'},{code:{text:'Hemoglobin A1c'},valueQuantity:{value:7.2,unit:'%'},effectiveDateTime:'2026-12-01'}],meds:[]};
const full=P({notes:[note('NYHA III. Ischemic cardiomyopathy. Echo LVEF 30% on Dec 1. Dry weight 78 kg. Seizure witnessed, generalized tonic-clonic, 2 minutes, post-ictal confusion. Suicidal ideation noted.')],
  admission:{problems:[{text:'Newly diagnosed HFrEF',status:'Active',plan:''}],meds:[{name:'Ramipril',dose:'5 mg',route:'PO',freq:'daily'},{name:'Furosemide',dose:'40 mg',route:'PO',freq:'BID'},{name:'Apixaban',dose:'5 mg',route:'PO',freq:'BID'}],raw:''},
  pending:[{test:'MRI brain',status:'Pending'}],imaging:[{exam:'Echo',mod:'US',date:'2026-12-01',impression:'LVEF 30%'}],labs:[{name:'Ferritin',value:'45',unit:'ug/L',date:'2026-12-01'},{name:'Hemoglobin',value:'88',unit:'g/L',date:'2026-12-02'}]});
const c=frmCtx(full,fd);
Object.keys(FRM_FORMS).forEach(id=>{const v=FRM_FORMS[id].build(c);a(v.name==='DOE, Jane',id);const t=frmText(id,v);a(!/undefined|null/.test(t),id+' no undefined/null');a(frmPrintHtml(id,v).length>100);});
let v=FRM_FORMS.hfc.build(c);a.strictEqual(v.nyha,'III');a.strictEqual(v.etiology,'Ischemic');a(/30%/.test(v.echo));a(v.gdmt.includes('ARNI / ACEi / ARB'));a(!v.gdmt.includes('MRA'));a(/Furosemide/.test(v.loop));a(/4\.1/.test(v.kk));a(/7\.2/.test(v.a1c));a(/45/.test(v.ferr));a.strictEqual(v.bnp,'[__]');a(/78 kg/.test(v.dry));
v=FRM_FORMS.seizure.build(c);a.strictEqual(v.witnessed,'Witnessed');a.strictEqual(v.type,'Generalized');a(/2 minutes/.test(v.duration));a.strictEqual(v.driving,false);a(v.inv.includes('Labs'));
v=FRM_FORMS.gi.build(c);a(v.anti.includes('DOAC'));a(/Hgb: 88/.test(v.labs));a(/MCV: \[__\]/.test(v.labs));
v=FRM_FORMS.bccancer.build(c);a(/Victoria/.test(v.centre)&&v.referrer.includes('21341'));a.strictEqual(v.informed,'');
a(/REQUIRED/.test(frmPrintHtml('bccancer',v)));
v=FRM_FORMS.mha.build(c);a(/Royal Jubilee/.test(v.facility)&&/\d{4}-\d\d-\d\dT\d\d:\d\d/.test(v.examdt)&&/Suicidal/.test(v.findings));
console.log('ok');
