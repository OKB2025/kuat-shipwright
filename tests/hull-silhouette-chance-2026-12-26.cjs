// 2026-12-26 (user, to「艦隊戦の命中率：A 実際のシルエットで計算する / B 今の楕円のまま」:「ABAで」, and once more「進めて」; docs/gunnery-accuracy.md): the computed battle's hit chance is the share of the guns' spread
// about the place they are laid on (Core hullAim) that meets the ship's outline as the shooter sees it. It was the share about the middle of an ellipse as long and as high as the ship's box, which
// counts the open space above a wedge's deck and beside a narrow neck as hull.
'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),x=vm.createContext({console,performance}),read=f=>fs.readFileSync(path.join(root,f),'utf8');
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js'])vm.runInContext(read(f),x,{filename:f});
{const mark='surfaceCopyIdentity, surfaceCaptureConfig,',src=read('js/core.js');assert.equal(src.split(mark).length,2,'the export list');vm.runInContext(src.replace(mark,mark+' SHADOW:{normalBelow,hullSkin,hullSkins,skinJobs,warmBattleSkin,hullView,hullOutline,surfaceShellBVH,surfaceMeet},'),x,{filename:'js/core.js'});}
const {C,D}=vm.runInContext('({C:Core,D:YardFleetData.designs})',x),X=C.SHADOW,profile=k=>vm.runInContext('('+JSON.stringify(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',k,'prepared.json.gz')))).profile)+')',x);
const near=(a,b,e,m)=>assert.ok(Math.abs(a-b)<=e,`${m}: ${a} against ${b}`),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
// The normal distribution, by adding up its density (Simpson).
const below=z=>{const n=2000,a=-9,h=(z-a)/n;let s=0;for(let i=0;i<=n;i++){const t=a+i*h;s+=(i===0||i===n?1:i%2?4:2)*Math.exp(-t*t/2);}return s*h/3/Math.sqrt(2*Math.PI);};
// A ship of boxes ([from x, y, z, to x, y, z], m about its middle): its skin, and a height field of the box round them for the place the guns are laid on (the middle of the longest circle of that box).
function boxes(list){const T=[];for(const [x0,y0,z0,x1,y1,z1] of list){const v=(i,j,k)=>[i?x1:x0,j?y1:y0,k?z1:z0],q=(a,b,c,d)=>T.push(...v(...a),...v(...b),...v(...c),...v(...a),...v(...c),...v(...d));
  q([0,0,0],[1,0,0],[1,1,0],[0,1,0]);q([0,0,1],[0,1,1],[1,1,1],[1,0,1]);q([0,0,0],[0,1,0],[0,1,1],[0,0,1]);q([1,0,0],[1,0,1],[1,1,1],[1,1,0]);q([0,0,0],[0,0,1],[1,0,1],[1,0,0]);q([0,1,0],[1,1,0],[1,1,1],[0,1,1]);}
 const lo=[0,1,2].map(i=>Math.min(...list.map(b=>b[i]))),hi=[0,1,2].map(i=>Math.max(...list.map(b=>b[i+3]))),s=[0,1,2].map(i=>2*Math.max(-lo[i],hi[i])),nx=48,nz=12;
 return {len:s[0],height:s[1],width:s[2],cls:{},hf:{nx,nz,s,t:'/'.repeat(nx*nz),b:'B'.repeat(nx*nz)},surface:{shell:Float32Array.from(T),patches:[]}};}
const D0=20000,gun={acc:.7041666666666667,fireControl:true},spread=(d=D0)=>d*C.gunDispersion(gun,40000,1)*C.aimSpread(.5),chance=(p,n,d=D0,t={})=>C.gunHitChance({pos:n.map(v=>v*d),p:gun,aim:.5},{p,pos:[0,0,0],yaw:0,...t},d,40000,1);
test('the normal distribution the shares are taken from is right to a millionth',()=>{
 for(const z of [-6,-3.3012,-2,-1.0017,-.4,-.01,0,.01,.7,1.5,2.6,5])near(X.normalBelow(z),below(z),6e-7,'below '+z);assert.equal(X.normalBelow(-40),0);assert.equal(X.normalBelow(40),1);
});
test('a box is hit as its own rectangle is: the product of the two shares, from the side, the bow, above and aslant',()=>{
 const L=1000,H=200,W=400,p=boxes([[-L/2,-H/2,-W/2,L/2,H/2,W/2]]),s=spread(),share=w=>2*below(w/2/s)-1;
 for(const [n,w,h] of [[[0,0,1],L,H],[[1,0,0],W,H],[[0,1,0],L,W],[[Math.SQRT1_2,0,Math.SQRT1_2],(L+W)*Math.SQRT1_2,H]])near(chance(p,n),share(w)*share(h),.012,'seen from '+n.map(v=>v.toFixed(2)));
});
test('from above and below aslant, height and plan are laid together: a box against its picture reckoned ray by ray',()=>{
 const b=[-400,-150,-200,400,150,200],p=boxes([b]),s=spread(),meets=(o,n)=>{let a=-Infinity,z=Infinity;for(let i=0;i<3;i++){if(Math.abs(n[i])<1e-12){if(o[i]<b[i]||o[i]>b[i+3])return false;continue;}const u=(b[i]-o[i])/n[i],w=(b[i+3]-o[i])/n[i];a=Math.max(a,Math.min(u,w));z=Math.min(z,Math.max(u,w));}return z>=a;};
 for(const [az,el] of [[0,30],[35,30],[90,60],[200,-45],[310,-20],[60,85]]){const A=az*Math.PI/180,E=el*Math.PI/180,n=[Math.cos(E)*Math.cos(A),Math.sin(E),Math.cos(E)*Math.sin(A)],right=C.norm(C.cross([0,1,0],n)),up=C.cross(n,right),at=C.hullAim(p,n),g=s/12;let want=0,all=0;
  for(let i=-60;i<=60;i++)for(let j=-60;j<=60;j++){const w=Math.exp(-(i*i+j*j)*g*g/2/s/s);all+=w;if(meets([0,1,2].map(q=>at[q]+right[q]*i*g+up[q]*j*g),n))want+=w;}near(chance(p,n),want/all,.015,`seen from ${az}°, ${el}° up`);}
});
test('open space is no hull: a gap between two parts, and the corner over a low bow, let the shots through',()=>{
 const p=boxes([[-500,-100,-50,-100,100,50],[100,-100,-50,500,100,50]]),q=boxes([[-500,-100,-50,500,-60,50],[-500,-60,-50,-300,100,50]]),s=spread(),part=(u,v,l)=>l.reduce((a,[u0,v0,u1,v1])=>a+(below((u1-u)/s)-below((u0-u)/s))*(below((v1-v)/s)-below((v0-v)/s)),0);
 for(const [r,l] of [[p,[[-500,-100,-100,100],[100,-100,500,100]]],[q,[[-500,-100,500,-60],[-500,-60,-300,100]]]]){const a=C.hullAim(r,[0,0,1]);near(chance(r,[0,0,1]),part(a[0],a[1],l),.012,'the parts alone');}
 const whole=boxes([[-500,-100,-50,500,100,50]]);assert.ok(chance(p,[0,0,1])<chance(whole,[0,0,1])*.8);assert.ok(chance(q,[0,0,1])<chance(whole,[0,0,1])*.75);
});
test('a single plate at the far end of a ship is hull: seen from ahead it is as large as from astern',()=>{
 const p=boxes([[-500,-10,-10,500,10,10]]),v=[500,-150,-200,500,150,-200,500,150,200,500,-150,-200,500,150,200,500,-150,200];p.hf.s=[1000,300,400];p.surface.shell=Float32Array.from([...p.surface.shell,...v]);const q=boxes([[499,-150,-200,500,150,200]]),s=spread(),share=w=>2*below(w/2/s)-1;q.hf.s=p.hf.s;
 for(const n of [[1,0,0],[-1,0,0]])near(chance(p,n),share(300)*share(400),.012,'the plate from '+n[0]);
});
test('a ship that has left the place it was aimed at takes the shots on the side it came from, in its own frame',()=>{
 // Its hull reaches further aft of the aim than ahead of it: a ship that has sprung ahead is hit more than one that fell back.
 const p=boxes([[-500,-100,-50,-100,100,50],[-100,-100,-50,500,-60,50]]),s=spread(),n=[0,0,1],a=C.hullAim(p,n),at=(off,yaw=0,rot)=>{const w=rot?[0,1,2].map(i=>off[0]*rot[i*3]+off[1]*rot[i*3+1]+off[2]*rot[i*3+2]):C.bodyToWorld({yaw},off),m=rot?[0,1,2].map(i=>rot[i*3+2]):C.bodyToWorld({yaw},n),
  t={p,pos:[0,0,0],yaw,...(rot?{rot}:{}),_trackT:10,_track:[{t:0,pos:w.map(v=>-v),vel:[0,0,0]}]};return C.gunHitChance({pos:m.map(v=>v*D0),p:gun,aim:.5},t,D0,40000,1);};
 const rect=(u,v)=>[[-500,-100,-100,100],[-100,-100,500,-60]].reduce((q,[u0,v0,u1,v1])=>q+(below((u1-u)/s)-below((u0-u)/s))*(below((v1-v)/s)-below((v0-v)/s)),0);
 for(const off of [[300,0,0],[-300,0,0],[0,120,0],[-200,-90,0]]){const want=rect(a[0]-off[0],a[1]-off[1]);near(at(off),want,.012,'left by '+off);near(at(off,1.1),want,.012,'turned, left by '+off);const c=Math.cos(.8),k=Math.sin(.8);near(at(off,0,[c,-k,0,k,c,0,0,0,1]),want,.012,'rolled, left by '+off);}
 assert.ok(at([5000,0,0])<1e-6,'far off: missed');near(at([.001,0,0]),at([0,0,0]),1e-5,'no step at the first millimetre');
});
test('on the bundled ships the chance is that of bolts counted on the skin the trial\'s bolts meet, and under the old ellipse\'s',()=>{
 let seed=9;const rnd=()=>{seed=Math.imul(seed^seed>>>15,seed|1);seed^=seed+Math.imul(seed^seed>>>7,seed|61);return ((seed^seed>>>14)>>>0)/4294967296;},gs=()=>{let u=0;while(!u)u=rnd();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*rnd());};
 for(const [k,most,d,el,off] of [['imperial',.72,40000,0,.035],['munificent',.27,40000,0,.035],['providence',.33,40000,0,.035],['munificent',.75,20000,30,.045]]){const p=profile(k),shell=X.surfaceShellBVH(p),h=Math.sin(el*Math.PI/180),q0=Math.cos(el*Math.PI/180),s=C.gunDispersion(gun,40000,1)*C.aimSpread(.5),N=150;let hits=0,law=0,old=0;
  for(let i=0;i<24;i++){const az=(i+.5)*Math.PI/12,n=[q0*Math.cos(az),h,q0*Math.sin(az)],pos=n.map(v=>v*d),dir=C.norm(C.sub(C.hullAim(p,n),pos)),right=C.norm(C.cross([0,1,0],n)),up=C.cross(n,right);law+=chance(p,n,d)/24;old+=chance({...p,hf:null},n,d)/24;
   for(let j=0;j<N;j++){const a=gs()*s,b=gs()*s;if(X.surfaceMeet(p,shell,pos,C.norm([0,1,2].map(q=>dir[q]+right[q]*a+up[q]*b)))!=null)hits+=1/24/N;}}
  near(law,hits,off,`${k} at ${d/1000} km, ${el}° up`);assert.ok(law<most&&law<old-.1,`${k}: ${law}, by the ellipse ${old}`);}
});
test('a profile without a skin is judged by its height field; craft, rounds and bare sizes by the ellipse, as before',()=>{
 const {surface,...p}=profile('imperial'),n=[Math.SQRT1_2,0,Math.SQRT1_2];assert.ok(surface.patches.length);{const rough=chance(p,n,40000),true_=chance({...p,surface},n,40000);assert.ok(rough>=true_-.01&&rough<true_+.06,`by the height field's coarse cells: ${rough}, by the skin ${true_}`);}
 const e=chance({...p,hf:null},n,40000);assert.equal(chance({...p,cls:{craft:true}},n,40000),e);assert.equal(chance({len:p.len,width:p.width,height:p.height},n,40000),e);
 // By the ellipse the share does not go by the hull's shape: the rule of the gun's spread is left as it was (GUN_ACCURACY; tests/gunnery-accuracy.cjs).
 assert.ok(e>chance(p,n,40000));
});
test('two designs that share a height field but not a skin each keep their own outline',()=>{
 const long=boxes([[-800,-100,-100,800,100,100]]),short={...long,surface:boxes([[-60,-100,-100,60,100,100]]).surface},n=[0,0,1],a=chance(long,n),b=chance(short,n);assert.ok(b<a-.05,`${a} ${b}`);
 for(let i=0;i<3;i++){assert.equal(chance(long,n),a);assert.equal(chance(short,n),b);}
});
test('the ship is measured once per type, before the battle, and what is drawn of it is kept within bounds',()=>{
 const p=profile('dreadnaught'),u=C.fleetUnit('a','dreadnaught',p,0),w=C.fleetUnit('b','dreadnaught',p,1);assert.ok(!X.hullSkins.has(p.surface));C.fleetPrepareCollision([u]);assert.ok(X.hullSkins.has(p.surface),'made before the first shot');const skin=X.hullSkin(u.p);assert.notEqual(u.p,w.p,'each unit has a copy of the profile');assert.equal(X.hullSkin(w.p),skin);assert.equal(X.hullView(u.p,[0,0,1]),X.hullView(w.p,[0,0,1]),'units of one type share the views');
 const n=[0,0,1],one=chance(p,n),view=X.hullView(p,n),line=X.hullOutline(p,view);assert.equal(X.hullOutline(p,view),line,'drawn once');
 for(let i=0;i<1300;i++){const y=1-2*(i+.5)/1300,r=Math.sqrt(1-y*y),f=i*2.399963;X.hullOutline(p,X.hullView(p,[r*Math.cos(f),y,r*Math.sin(f)]));assert.ok(skin.drawn.length<=1024);}assert.equal(chance(p,n),one,'drawn again: the same');
});
test('a shot during warm-up finishes the same columns, without publishing a partial shadow',()=>{
 const shape=[[-90,-4,-90,90,4,90],[-45,12,0,30,22,10]],cold=boxes(shape),p=boxes(shape);
 const n=[.6,0,.8],expected=chance(cold,n);
 for(let i=0;i<4;i++)assert.ok(C.warmHull(p));
 assert.ok(X.skinJobs.has(p.surface));
 assert.equal(X.hullSkins.has(p.surface),false);
 assert.equal(chance(p,n),expected);
 assert.deepEqual(X.hullSkin(p).columns,X.hullSkin(cold).columns);
 assert.equal(X.skinJobs.has(p.surface),false);
 assert.equal(X.hullSkin({...p}),X.hullSkin(p));
});
test('fleet ticks share one batch, skip disabled fire and restart if the shell changes',()=>{
 const shape=[[-90,-4,-90,90,4,90]],p=boxes(shape),other=boxes(shape);
 const units=[p,p,other].map(p=>({p,order:{fire:false}}));
 const budget={used:false};
 X.warmBattleSkin(units,budget);
 assert.equal(X.skinJobs.has(p.surface),false);
 units[2].order.fire=true;
 X.warmBattleSkin(units,budget);
 assert.ok(X.skinJobs.has(p.surface));
 X.warmBattleSkin([units[2]],budget);
 assert.equal(X.skinJobs.has(other.surface),false);
 const small=boxes([[-30,-4,-15,30,4,15]]);
 p.surface.shell=small.surface.shell;
 for(let i=0;i<100&&!X.hullSkins.has(other.surface);i++)X.warmBattleSkin(units,{used:false});
 assert.ok(X.hullSkins.has(other.surface));
 assert.deepEqual(X.hullSkin(p).columns,X.hullSkin(small).columns);
 assert.deepEqual(X.hullSkin(other).columns,X.hullSkin(boxes(shape)).columns);
});
