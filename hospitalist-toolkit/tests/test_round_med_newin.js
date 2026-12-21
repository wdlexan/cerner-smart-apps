/* node tests/test_round_med_newin.js - Home vs inpatient diff: new inpatient meds are never dropped */
const fs=require("fs"),root=__dirname+"/..";
const s=fs.readFileSync(root+"/tools/round/index.html","utf8");
const demo=fs.readFileSync(__dirname+"/test_round_admission_demo.js","utf8").split("\n").find(l=>l.startsWith("const pre = "));
eval(demo.replace(/^const pre/,"var pre"));
const cut=(a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)));
const abx=s.slice(s.indexOf("const ABX="),s.indexOf("\n",s.indexOf("];",s.indexOf("const ABX="))));
const M=new Function(pre+abx+"\n"+cut("const HEAD=","/* ============ actions")+cut("const PHONE_RE=","function addContactsFromBox")+cut("function parseDemo","function summarizeAdmission")+";return {compareMeds};")();
let fail=0;const eq=(n,a,b)=>{const ok=JSON.stringify(a)===JSON.stringify(b);if(!ok)fail++;console.log((ok?"ok   ":"FAIL ")+n+(ok?"":"  "+JSON.stringify(a)));};
const H=(name,o)=>Object.assign({name,dose:"",route:"",freq:"daily",group:"Home"},o),I=(name,o)=>H(name,Object.assign({group:"Inpatient"},o));
const names=a=>a.map(x=>(x.i||x).name);
const warns=[];console.warn=m=>warns.push(m);
const r=M.compareMeds([H("Sandoz-Apixaban 5 mg oral tablet",{dose:"5 mg",freq:"BID"}),H("semaglutide",{dose:"1 mg",freq:"weekly"}),
  I("Medication name"),I(""),I(null),I("apixaban",{dose:"5 mg",freq:"BID"}),I("  SDZ-Sotalol   80 mg tab",{dose:"80 mg",freq:"BID"}),I("Ozempic",{dose:"1 mg",freq:"weekly"}),I("melatonin",{dose:"3 mg",prn:true})]);
eq("new: sotalol and PRN, rows after blanks",names(r.newIn),["  SDZ-Sotalol   80 mg tab","melatonin"]);
eq("brand/generic kept for review",r.changed.map(x=>[x.i.name,!!x.alias,x.kind]),[["Ozempic",true,"same"]]);
eq("prefix stripped match",r.same.length,1);eq("nothing held",r.held.length,0);
eq("skipped rows warned",warns.length===1&&/3 inpatient row/.test(warns[0]),true);
const x=M.compareMeds([H("sotalol",{dose:"40 mg",freq:"BID"}),I("sotalol",{dose:"40 mg",freq:"BID"}),I("sotalol",{dose:"80 mg",prn:true}),I("sotalol",{dose:"40 mg",prn:true})]);
eq("extra order at a new dose is new, same dose is not",x.newIn.map(m=>m.dose),["80 mg"]);
const y=M.compareMeds([H("sodium chloride tablet",{dose:"1 g"}),I("sodium bicarbonate",{dose:"500 mg"})]);
eq("different sodium salts do not match",[names(y.newIn),y.held.length],[["sodium bicarbonate"],1]);
const z=M.compareMeds([H("simvastatin",{dose:"20 mg"}),H("rosuvastatin",{dose:"10 mg"}),I("rosuvastatin",{dose:"10 mg"}),I("atorvastatin",{dose:"40 mg"})]);
eq("class swap never steals an exact match",[z.changed.map(c=>c.i.name),z.same.length,z.newIn.length],[["atorvastatin"],1,0]);
eq("New pill on the Inpatient header",/\$\{g===pillG\?newPill:''\}<\/summary>/.test(s)&&/New \(\$\{newN\}\)/.test(s),true);
console.log(fail?fail+" failed":"all passed");process.exit(fail?1:0);
