// 2026-12-29 (user「先に置いて計算はバックグランドで動かすようにして」, docs/first-shots-2026-12-29.md) What the first shot at a ship of a type asks for is worked out before anybody fires, a piece at a time (Core.warmHull), and is what the shot would have
// made itself; the place the guns are laid on (hullAim) is found with less work and is the same place.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const load=()=>{const cx=vm.createContext({console,performance});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(read(f),cx,{filename:f});return vm.runInContext('({C:Core,D:YardFleetData.designs})',cx);};
const profile=({C,D},k)=>C.emptyDesignProfile(D[k].p),keys=['cr90','raider_ii','gozanti','venator'];
test('the pieces end, a craft or a profile without a shape has none, and a second ship of the type finds them done',()=>{
 const g=load(),p=profile(g,'cr90');let n=0;while(g.C.warmHull(p)){assert.ok(++n<200);}assert.ok(n>=4);assert.equal(g.C.warmHull(p),false);assert.equal(g.C.warmHull({}),false);assert.equal(g.C.warmHull(null),false);assert.equal(g.C.warmHull({...p}),false);
});
test('a path meets the hull, and the guns are laid, as without it',()=>{
 const a=load(),b=load();for(const k of keys){const p=profile(a,k),q=profile(b,k);while(a.C.warmHull(p));const L=p.len;
  for(let i=0;i<60;i++){const y=1-2*(i+.5)/60,r=Math.sqrt(1-y*y),t=i*2.399963,d=[Math.cos(t)*r,y,Math.sin(t)*r],from=d.map(v=>v*L*2),to=[(i%7-3)*L*.05,0,(i%3-1)*L*.02];
   assert.equal(JSON.stringify(a.C.hullLineMeets(p,from,to)),JSON.stringify(b.C.hullLineMeets(q,from,to)),k+' '+i);assert.equal(JSON.stringify(a.C.hullAim(p,d)),JSON.stringify(b.C.hullAim(q,d)));}}
});
test('the place the guns are laid on is the one it was before the count was made shorter',()=>{
 // taken on 2026-12-29 from the version before (48edd75f), 40 views of each
 const g=load(),H=crypto.createHash('sha256');for(const k of keys){const p=profile(g,k);for(let i=0;i<40;i++){const y=1-2*(i+.5)/40,r=Math.sqrt(1-y*y),t=i*2.399963;H.update(JSON.stringify(g.C.hullAim(p,[Math.cos(t)*r,y,Math.sin(t)*r]).map(v=>+v.toFixed(4))));}}
 assert.equal(H.digest('hex').slice(0,16),'5228205eb548ebbc');
});
