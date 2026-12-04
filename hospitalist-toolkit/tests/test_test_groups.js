const TG=require('../js/test-groups.js');let f=0;
const T={lab:['Repeat K+ in 1–2 h (post-shift)','Serum Mg2+','Serial troponin (3–6 h)','Urinalysis / microscopy','AM cortisol','VBG','Serum beta-hydroxybutyrate','INR / PTT / fibrinogen','Group & screen / crossmatch','TSH','Repeat CBC in 6–12 h','Serum & urine osmolality','Urine Na+','Repeat Cr / K+','D-dimer'],
 img:['CXR','Repeat CXR','CT head','D-dimer or CTPA (r/o PE)','MRI brain','Renal ultrasound (if obstruction possible)','Doppler legs','US abdomen','X-ray knee'],
 card:['12-lead ECG STAT','ECG','Transthoracic echocardiogram (TTE)','TEE','Holter','telemetry','PFTs','Echocardiogram (LV function)'],
 micro:['Blood cultures ×2 (prior to abx)','Repeat blood cultures q48h until clear','Urine culture','Sputum culture','C. diff PCR','MRSA swab','Wound swab','Respiratory viral PCR'],
 cons:['ID consult','GI consult','Cardiology consult','Nephrology','Surgery review','ICU outreach','Endoscopy','Paracentesis','Thoracentesis','Lumbar puncture','Bronchoscopy'],
 other:['Call family','Follow up with GP in 2 weeks','Pathology result','xyz']};
for(const k in T)T[k].forEach(n=>{const g=TG.classify(n);if(g!==k){f++;console.log('FAIL',n,'got',g,'want',k);}});
console.log(f?f+' failed':'all passed');process.exit(f?1:0);
