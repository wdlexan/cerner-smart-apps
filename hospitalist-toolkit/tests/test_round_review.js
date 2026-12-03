const fs=require('fs'),a=require('assert');
const html=fs.readFileSync(__dirname+'/../tools/round/index.html','utf8');
const m=html.match(/function revCounts[^\n]*/);const revCounts=new Function(m[0]+';return revCounts;')();
const P=(s,r)=>({status:s,reviewedDate:r});
a.deepStrictEqual(revCounts([P('active','2026-12-03'),P('active','2026-12-02'),P('discharged','2026-12-03'),P('active','')],'2026-12-03'),{x:1,y:3});
a.deepStrictEqual(revCounts([],'2026-12-03'),{x:0,y:0});
a.deepStrictEqual(revCounts([P('active','2026-12-03')],'2026-12-04'),{x:0,y:1},'resets on a new day');
a(/pointer-events:none/.test(html)&&/DUR=3500/.test(html)&&/i<150/.test(html));
console.log('ok');
