// 2026-12-05 (third physics review of C-2): for every design in the fleet table: does the strategic map's run height (hullShape hy + RULES.skim + 50) clear the hull that
// roundMeetsHull judges (the ellipsoid hullHalf in Node)? Bow-on (x) and beam (z) horizontal paths through the centre's x/z.
// usage: node c2-over-all.cjs <root> <outdir>  (writes <outdir>/c2-over-all.jsonl)
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(process.argv[2]),cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,F}=vm.runInContext('({C:Core,R:Rts,F:YardFleetData})',cx);
const rows=[];
for(const [key,d] of Object.entries(F.designs)){const p=d.p||d.profile||d;const t={pos:[0,0,0],p,yaw:0};let hs,hh;try{hs=C.hullShape(p);hh=C.hullHalf(p);}catch(e){rows.push({key,err:String(e)});continue;}
 const y=hs.hy+R.RULES.skim+50,X=hs.hx+3500,Z=(hs.hz||hs.hx)+3500;
 const bow=C.roundMeetsHull(t,[-X,y,0],[X,y,0]),beam=C.roundMeetsHull(t,[0,y,-Z],[0,y,Z]);
 rows.push({key,hx:+hs.hx.toFixed(1),hy:+hs.hy.toFixed(1),hz:+(hs.hz??NaN).toFixed(1),half:hh.map(v=>+v.toFixed(1)),runY:+y.toFixed(1),bow,beam});}
fs.writeFileSync(path.join(process.argv[3],'c2-over-all.jsonl'),rows.map(r=>JSON.stringify(r)).join('\n')+'\n');
const cut=rows.filter(r=>r.bow!=null||r.beam!=null||r.err);console.log('designs',rows.length,'cut or error',cut.length);for(const r of cut)console.log(JSON.stringify(r));
