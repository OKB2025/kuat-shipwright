// 2026-12-26 (user「ウォーカーの地形走破力はもっと高くしてほしい。どの惑星、衛星、の重要拠点(宇宙港や軌道砲施設、シールド施設)のどのような地形でも無理矢理走破して破壊、惑星に橋頭堡を作るまさに「ストームトルーパー」の主要機械化戦力なので」
// 「遅くなる、のではなくそのように脚を動かす。足首の接地を変えたり重心を変えたり」; docs/walker-any-terrain-2026-12-26.md): how a walker stands and strides on ground that is not level, worked out from its own joints and its weight (Core Motion.hill), in the trial
// and in the ground battle. The bundled walkers are not opened here: the small walker of the tests has legs of round measures, and what the bundled ones take is in their ground records.
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),{smallWalker,settled}=require('./helpers/small-walker.cjs'),trialOf=require('./helpers/walker-trial.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),flight=trialOf(root),{C,G,run,x,trial,view,RADIUS}=flight,M=C.Motion,GD=run('Ground'),DEG=180/Math.PI,plain=v=>JSON.parse(JSON.stringify(v));
run(`Object.assign(SYSTEMS.coruscant,{key:'coruscant',name:'コルサント'});SYSTEMS.coruscant.planet.kind=0;SYSTEMS.tatooine={key:'tatooine',name:'tatooine',planet:{radius:${RADIUS},kind:6},sun:[.787,.407,.463],floor:0};`);
const small=settled(C,smallWalker(C).s),walker=()=>M.walker(M.rig(small)),turned=(R,v)=>C.add(C.add(C.mul(R.slice(0,3),v[0]),C.mul(R.slice(3,6),v[1])),C.mul(R.slice(6,9),v[2]));
// Walks over a made land: high(ahead, starboard) → [the ground's height, the water's], for T seconds; each step it is looked at.
async function over(high,T,{lever=1,each,dt=1/30}={}){
 const own=G.landFloor;try{G.landFloor=(k,u,v)=>{const q=high(-v,u);return Array.isArray(q)?q:[q,q];};Object.assign(view,{gl:{},drawLand(){},pland:{},land:{kind:6,leaf:new Map(),tiles:new Map()},city:null});trial.place='tatooine';const t=await flight.start(small);t.landUV=[0,0];run('trialReset()');for(const g of t.turrets){g.clear=true;g.charge=1;}
  t.throttle=lever;flight.step(T,{dt,each:()=>each?.(t,t.walk.w)});return {t,gone:-t.P[2],w:t.walk.w};}finally{G.landFloor=own;}
}
// Where its feet stand (world), how far the ground lies from each, how far outside the outline of the standing feet its weight lies (m, along the level).
function look(t){
 const k=t.walk,w=k.w,q=M.pose(w),place=v=>C.add(k.G,turned(k.F,C.sub(v,w.c))),up=C.norm(k.G),e1=C.norm(C.sub(k.F.slice(0,3),C.mul(up,C.dot(up,k.F.slice(0,3))))),e2=C.cross(e1,up),flat=p=>{const d=C.sub(p,k.G);return [C.dot(d,e1),C.dot(d,e2)];},feet=[];let off=0;
 w.rig.legs.forEach((l,i)=>{if(!(w.feet[i].p<0))return;const id=l.ankle>=0?l.ankle:l.hinges[l.hinges.length-1],p=place(M.at(q.body,M.at(q.links[id],l.foot.c)));x.p=p;const g=run('trialWalkGap(trial.walk,p)')[0];off=Math.max(off,Math.abs(g));feet.push({i,p,m:flat(p),r:l.foot.r});});
 const m=flat(place(M.at(q.body,w.rig.mid)));let out=0;/* the farthest it lies beyond all standing feet in any direction */for(let a=0;a<24;a++){const c=Math.cos(a*Math.PI/12),s=Math.sin(a*Math.PI/12);out=Math.max(out,m[0]*c+m[1]*s-Math.max(...feet.map(f=>f.m[0]*c+f.m[1]*s+f.r)));}
 return {q,feet,off,out,err:q.err};
}

test('level ground, and all it always walked: no stance of a slope comes into it',async()=>{
 const w=walker();assert.equal(M.hill(w,0,0).e,0);assert.equal(M.hill(w,.1,.1).e,0);assert.equal(M.hill(w,0,0),M.hill(w,-.17,0));const {w:v,t,gone}=await over(()=>300,20);assert.equal(v.hill??null,null);assert.ok(Math.abs(t.vf-v.speed)<1e-9);assert.ok(gone>v.speed*17);
});
test('the stance on a slope keeps every foot within reach and its weight over them; the steepest it finds none for is its limit, not an angle set down',()=>{
 const w=walker(),l=M.limits(w);assert.ok(l.up>=.7&&l.down>=.7&&l.side>=.17,JSON.stringify(l));/* its legs have no play to the side, so across a slope it takes what it always did */assert.equal(M.hill(w,3,0),null);assert.equal(M.hill(w,0,1.5),null);assert.equal(l.pace[0],1);for(let i=1;i<l.pace.length;i++)assert.ok(l.pace[i]<=l.pace[i-1]&&l.pace[i]>0);
 // Up a slope it brings its weight forward, down a slope back, and it crouches the lower the steeper it is.
 const a=M.hill(w,.6,0),b=M.hill(w,-.6,0);assert.ok(a.x>.3&&b.x<-.3,`${a.x}, ${b.x}`);assert.ok(a.pitch<=0&&b.pitch>=0,'held back toward the level');assert.ok(M.hill(w,l.up,0).drop>=a.drop&&a.drop>0);assert.equal(M.hill(w,.6,0),a,'worked out once');
 // Joints that turn less take less: the limit is the legs' own.
 const stiff=smallWalker(C),turn=stiff.legs.flatMap(l=>[l.hip,l.knee,l.ankle]);for(const id of turn)Object.assign(stiff.part(id).motion||={},{lo:-35,hi:35});const m=M.limits(M.walker(M.rig(settled(C,stiff.s))));assert.ok(m.up<l.up||m.down<l.down,JSON.stringify(m));
});
test('up, down and across slopes it goes on, its soles on the ground where they were set down and its weight within them',async()=>{
 for(const [name,high] of [['up',(a)=>300+a*.7],['down',(a)=>600-a*.7],['across',(a,b)=>300+b*.25]]){
  const held=new Map();let off=0,slip=0,out=0,n=0;const {gone,t}=await over(high,14,{each:t=>{const s=look(t);n++;if(n<60)return;/* it comes over to the slope it was put on */off=Math.max(off,s.off);out=Math.max(out,s.out);for(const f of s.feet){if(held.has(f.i))slip=Math.max(slip,C.len(C.sub(held.get(f.i),f.p)));held.set(f.i,f.p);}for(const i of [...held.keys()])if(!s.feet.some(f=>f.i===i))held.delete(i);}});
  assert.equal(t.warn,'',name);assert.ok(gone>6,`${name}: ${gone} m`);assert.ok(off<.12,`${name}: a sole ${off} m off the ground`);assert.ok(slip<.12,`${name}: a foot slid ${slip} m`);if(name!=='across')/* its legs have no play to the side */assert.ok(out<.35,`${name}: its weight ${out} m outside its feet`);
 }
});
test('the soles turn with the ground they stand on',async()=>{
 const {t}=await over(a=>300+a*.4,12);const k=t.walk,w=k.w,q=M.pose(w),up=C.norm(k.G),want=Math.atan(.4)*DEG;let seen=0;w.rig.legs.forEach((l,i)=>{if(!(w.feet[i].p<0))return;const id=l.ankle>=0?l.ankle:l.hinges[l.hinges.length-1],n=turned(k.F,turned(q.body.R,q.links[id].R.slice(3,6)));const lean=Math.acos(Math.min(1,C.dot(n,up)))*DEG;assert.ok(Math.abs(lean-want)<2.5,`the sole of leg ${i} leans ${lean}° on ground of ${want}°`);seen++;});assert.ok(seen>=2);
});
test('over the foot of a hill, its crest and a ditch it goes on, and no joint jumps',async()=>{
 for(const [name,high] of [['foot',a=>300+Math.max(0,a-12)*.55],['crest',a=>330-Math.abs(a-12)*.5],['ditch',a=>300+Math.abs(a-12)*.5]]){let last=null,jump=0;const {gone,t}=await over(high,18,{each:t=>{const q=M.pose(t.walk.w);if(last)q.ang.forEach((v,i)=>jump=Math.max(jump,Math.abs(v-last[i])));last=[...q.ang];}});
  assert.ok(gone>12,`${name}: ${gone} m, ${t.warn}`);assert.ok(jump<60,`${name}: a joint turned ${jump}° in a thirtieth of a second`);}
});
test('two legs that only just reach a foot on a slope walk on, and do not tread on the spot',()=>{
 // Found while steering the AT-ST over Hoth: the wait for a foot out of reach (held) never ended.
 const src=require('node:fs').readFileSync(path.join(root,'js/core.js'),'utf8');assert.match(src,/const held=w\.two\?clamp\(1-Math\.max\(0,Math\.max\(0,[^;]*w\.hill\?\.3:0/);
});

// ---- the ground battle ----
test('in the ground battle a walker goes where its record says: up and down to its climb, across only to its side, at the pace of its strides; wheels and repulsors as before',()=>{
 const a=GD.vehicleProfile('atat'),s=GD.vehicleProfile('atst');for(const p of [a,s]){assert.ok(p.climb>=40&&p.side<p.climb&&p.pace[0]===1);}
 for(const k of ['aat','speeder']){const p=GD.vehicleProfile(k);if(!p||p.legs)continue;assert.equal(p.side,undefined,k);assert.equal(p.pace,undefined,k);assert.ok(p.climb<=30,k);}
 // A ridge of 39° right across the way: 200 m of level ground, up 80 m over 100 m, down again. South to north is up and down it.
 const ridge=(x,y)=>[100+Math.max(0,100-Math.abs(y-1000))*.8,null],inf=n=>Array.from({length:n},(_,i)=>({kind:'inf',name:'隊'+i,troops:144})),veh=(key,n)=>({kind:'veh',key,n,name:key});
 const b=GD.createBattle({seed:4,planet:{kind:6},land:{at:ridge},sides:[{faction:'empire',role:'attack',forces:[...inf(1),veh('atat',1),veh('atst',1),veh('speeder',1)],lift:null},{faction:'cis',role:'defend',forces:[{kind:'inf',name:'守備',troops:10}]}]}),of=k=>b.units.find(u=>u.key===k),steep=c=>b.map.slope[c]>30;
 assert.ok([...b.map.slope].some((v,c)=>steep(c)),'the ridge is on the map');GD.start(b);const foe=b.units.find(u=>u.side===1);
 for(const [k,over] of [['atat',true],['atst',true],['speeder',false]]){const u=of(k);if(!u)continue;u.pos=[1525,1400];u.heading=-Math.PI/2;u.path=null;GD.lineUp(b,true);const way=GD.wayFor?GD.wayFor(b,u,[1525,600]):null,can=GD.canGo?GD.canGo(b,u):null;if(can)assert.equal(!!can[Math.floor(600/50)*60+30],over,k+' beyond the ridge');}
 const u=of('atat');GD.order(b,[u.id],{type:'move',to:[1525,600]});let on=0,worst=0;for(let i=0;i<900&&Math.hypot(u.pos[0]-1525,u.pos[1]-600)>40;i++){foe.pos=[2995,5];foe.sight=1;const p=[...u.pos];GD.step(b,1);const c=Math.floor(u.pos[1]/50)*60+Math.floor(u.pos[0]/50);if(steep(c)){on++;const d=[u.pos[0]-p[0],u.pos[1]-p[1]],l=Math.hypot(...d);if(l>.05)worst=Math.max(worst,Math.abs(d[0])/l);}}
 assert.ok(Math.hypot(u.pos[0]-1525,u.pos[1]-600)<=60,'it is over the ridge: '+u.pos);assert.ok(on>20,'and went over it');assert.ok(worst<.62,'not across it: '+worst);
});
