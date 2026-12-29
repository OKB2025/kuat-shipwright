'use strict';
// 2026-12-28 (user「発艦速度をもっと上げて」): docs/launch-rate-2026-12-28.md. Craft go out of a hatch side by side, as many abreast as it is wide (Core.deckLanes, Rts.laneOut), those standing on the decks first, off the deck while
// the doors open; the size of the hatch and the way up from the hangar zones still decide how fast a ship is.
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v));
const key=re=>Object.keys(R.CRAFT).find(k=>re.test(R.CRAFT[k].name)),TIE=key(/^TIE\/ln/),X=key(/^T-65B/),VULTURE=key(/^Vulture/),box=c=>R.standDims(R.CRAFT[c]);
function world(ship,air,edit={}){
 const d=J(data.designs[ship]),e=J(data.designs.imperial);d.key='A';e.key='B';const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[d,e],sides:[{faction:'empire',ai:false},{faction:'rebel',ai:false}],fleets:[[{design:'A',air}],[{design:'B',air:[]}]]});
 const u=[...w.units.values()].find(u=>u.side===0),t=[...w.units.values()].find(u=>u.side===1);w.groups.get(t.group).sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,C.mul([Math.cos(u.yaw),0,Math.sin(u.yaw)],400000));for(const x of [t,u])R.orderGroup(w,x.group,{type:'hold'});u.p={...u.p,airCtl:999,...edit};
 for(const g of w.wings.values())R.orderWing(w,g.id,{type:'cap'});return {w,u,S:[...w.squads.values()].filter(s=>s.home===u.id)};
}
const wing=(craft,sq,n=12)=>Array.from({length:sq},(_,i)=>({craft,n,wingNo:1+Math.floor(i/6)}));
// Everything that goes out in `T` seconds: [{s, craft, m, T: when at the opening, a, b: where in it}], and how many stood on the decks at the start.
function run(x,T){const {w,u,S}=x,out=[],seen=new Map();R.deckBoard(w,u);const stood=R.deckParked(w,u).length;for(let t=0;t<T;t+=.25){R.tick(w,.25);for(const s of S)if(s.ops?.k==='launch'&&seen.get(s.id)!==s.ops.t0){seen.set(s.id,s.ops.t0);for(let i=0;i<s.ops.n;i++)out.push({s:s.id,craft:s.craft,m:s.ops.m,o:s.ops,T:s.ops.t0+i*s.ops.per,a:s.ops.sp?.[i][4],b:s.ops.sp?.[i][5]});}if(S.every(s=>seen.has(s.id)))break;}return {out:out.sort((p,q)=>p.T-q.T),stood};}
test('the lanes of a hatch: as many as fit abreast, none in another, all inside the opening; out of a side one layer, up or down over the whole of it',()=>{
 for(const ship of ['imperial2','venator','dreadnaught','procursator','secutor','providence','lucrehulk','victory','golan_m3185'])for(const craft of [TIE,X,VULTURE]){const {u}=world(ship,wing(craft,1)),B=R.deckBaysOf(u);
  B.ms.forEach((m,i)=>{const b=B.bays[B.of[i]],o=b&&C.deckRows(b,box(craft));if(!o)return;const L=C.deckLanes(b,m,box(craft),o.turn),z=C.mouthSize(b,m,box(craft),o.turn);assert.ok(L.length>=1);
   if(L.length>1)for(const q of L)assert.ok(Math.abs(q.a)<=Math.max(0,m.o[0]-z.wa)/2+.01&&Math.abs(q.b)<=Math.max(0,m.o[1]-z.wb)/2+.01||z.stands,`${ship} ${craft}: outside the opening`);
   for(let p=0;p<L.length;p++)for(let q=0;q<p;q++)assert.ok(Math.abs(L[p].a-L[q].a)>=z.wa+C.STOW_GAP-.01||Math.abs(L[p].b-L[q].b)>=z.wb+C.STOW_GAP-.01,`${ship} ${craft}: two lanes in one`);
   if(!z.lie)assert.ok(L.every(q=>q.b===0),'one layer');});}
});
test('no craft enters a lane before the one ahead in it is 260 m off, whatever the squadrons, types and hatches',()=>{
 for(const [ship,air] of [['imperial2',[...wing(TIE,4),...wing(X,3),...wing(TIE,3)]],['venator',[...wing(X,6),...wing(key(/^ARC-170/),6),...wing(key(/^BTL-B/),3)]],['dreadnaught',wing(X,2)],['procursator',wing(TIE,4)],['lucrehulk',wing(VULTURE,8,36)],['secutor',wing(TIE,10)]]){
  const x=world(ship,air),{out}=run(x,240),B=R.deckBaysOf(x.u),k=C.fleetSystems(x.u).hangar??1;assert.equal(out.length,x.S.reduce((n,s)=>n+s.n,0),`${ship}: all out`);
  for(let i=0;i<out.length;i++)for(let j=i+1;j<out.length;j++){const p=out[i],q=out[j],m=B.ms[p.m],gap=R.laneGap(x.u,m,k);if(q.T-p.T>=gap-1e-6)break;if(q.m!==p.m)continue;const b=B.bays[B.of[p.m]],z=c=>C.mouthSize(b,m,box(c),C.deckRows(b,box(c)).turn);
   assert.ok(!R.sameLane({...p,...z(p.craft)},{...q,...z(q.craft)}),`${ship}: ${p.s} and ${q.s} in one lane ${(q.T-p.T).toFixed(3)} s apart (${gap.toFixed(2)})`);}}
});
test('the Imperial II: twelve craft within three seconds of the first, 72 in under ten, and three squadrons sooner than the twenty seconds it took',()=>{
 const {out}=run(world('imperial2',wing(TIE,6)),60),t=n=>out[n-1].T-out[0].T;assert.ok(t(12)<=3,`${t(12)} s`);assert.ok(t(72)<10,`${t(72)} s`);assert.ok(out[35].T<10,`${out[35].T} s after the order, the doors included`);
});
test('the hatch still decides: a narrower one is slower, a ray shield lets six tenths through, and a hatch that looks at its own ship keeps the old speed on its bend',()=>{
 const time=o=>{const ms=J(data.designs.imperial2.p.mouths).map(m=>({...m,o:[m.o[0]*o,m.o[1]]}));const {out}=run(world('imperial2',wing(TIE,4),{mouths:ms}),120);return out.at(-1).T-out[0].T;};const wide=time(1),half=time(.5),third=time(.25);assert.ok(half>wide*1.2&&third>half*1.2,`${wide} ${half} ${third} s`);
 const {u}=world('imperial2',[]),m=R.mouthsOf(u)[0],ray={...m,r:C.K.launchRay*m.o[0]*m.o[1]};assert.ok(Math.abs(R.laneGap(u,m,1)/R.laneGap(u,ray,1)-.6)<1e-6);assert.ok(Math.abs(R.laneGap(u,m,.5)-2*R.laneGap(u,m,1))<1e-9,'half the hangar, half the pace');
 assert.equal(R.launchSpeed(u,m),R.RULES.launchV);const l=world('lucrehulk',[]).u,bent=R.mouthsOf(l).filter(m=>R.mouthWay(l,m));assert.ok(bent.length);assert.ok(bent.every(m=>R.launchSpeed(l,m)===R.RULES.hatchV));
});
test('the way up from the hangar zones still decides: no more are out than stood ready and came up since, at the feed\'s rate, and a slower feed makes the whole wing slower',()=>{
 for(const [ship,air] of [['imperial2',wing(TIE,16)],['procursator',wing(TIE,6)],['dreadnaught',wing(X,3)],['venator',wing(key(/^ARC-170/),16)]]){const x=world(ship,air),{out,stood}=run(x,300),f=x.u.p.deckFeed*R.RULES.deckUp*(C.fleetSystems(x.u).hangar??1);assert.equal(out.length,x.S.length*12,ship);
  out.forEach((q,i)=>assert.ok(i+1<=stood+f*q.T+1.01,`${ship}: ${i+1} out at ${q.T.toFixed(1)} s, ${stood} stood, ${f.toFixed(2)} a second`));}
 const all=feed=>run(world('imperial2',wing(TIE,16),{deckFeed:feed}),600).out.at(-1).T,a=all(6),b=all(3);assert.ok(b>a*1.4,`${a} s, at half the feed ${b} s`);
});
test('those that stand on the decks go first, and a busy hatch does not keep the rest of the wing from another',()=>{
 const x=world('imperial2',wing(TIE,12)),{out,stood}=run(x,200);const whole=[];{const y=world('imperial2',wing(TIE,12));R.deckBoard(y.w,y.u);const n=new Map();for(const q of R.deckParked(y.w,y.u))n.set(q.sq,(n.get(q.sq)||0)+1);for(const [id,k] of n)if(k===12)whole.push(id);}
 assert.ok(whole.length>=4);const order=[...new Set(out.map(q=>q.s))];const first=order.slice(0,whole.length-1);assert.ok(first.every(q=>whole.includes(q)),`the whole ones first: ${order} (${whole})`);/* 2026-12-30 all of them before: with the Imperial II's hangar up to the top of its hull (docs/coarse-zones-2026-12-30.md) 7.1 craft/s come up in place of 6.3, so squadrons stand whole on the forward rows before the last of the first ones, on the rows behind, has gone, and go before it */assert.ok(new Set(out.slice(0,stood).map(q=>q.m)).size===2,'by both hatches');
});
test('off the rails a squadron flies on at the speed it went out at, and none is lost to a hull, its own or a neighbour\'s decks',()=>{
 for(const [ship,craft] of [['imperial2',TIE],['tector',TIE],['venator',X],['providence',VULTURE],['lucrehulk',VULTURE],['nebula',X],['secutor',TIE]]){const x=world(ship,wing(craft,8)),{w,u,S}=x;let left=new Set(),fast=0;for(let t=0;t<60;t+=.25){const on=new Set(S.filter(s=>s.ops?.k==='launch').map(s=>s.id));R.tick(w,.25);for(const s of S)if(on.has(s.id)&&!s.ops&&s.state==='out'){left.add(s.id);const v=C.len(C.sub(s.vel,u.velocity||[0,0,0]));if(v>100)fast++;}}
  assert.equal(S.reduce((n,s)=>n+s.n,0),96,`${ship}: none lost`);assert.ok(left.size>0&&fast===left.size,`${ship}: ${fast} of ${left.size} kept their way`);}
});
test('recalled while it waits for its place, for the hatch or to come up, a squadron stays aboard whole, and goes when sent again',()=>{
 for(const at of [.5,1,3,5]){const {w,S}=world('imperial2',wing(TIE,10));for(let t=0;t<at;t+=.25)R.tick(w,.25);for(const g of w.wings.values())g.recall=true;for(let t=0;t<200;t+=.25)R.tick(w,.25);assert.ok(S.every(s=>s.state==='docked'&&s.n===12),`after ${at} s`);
  for(const s of S)s.t=0;for(const g of w.wings.values())g.recall=false;for(let t=0;t<90;t+=.25)R.tick(w,.25);assert.ok(S.every(s=>s.state==='out'),`after ${at} s: ${S.filter(s=>s.state!=='out').length} still aboard`);}
});
test('where little comes up at a time the squadrons still go in their turn, and one coming home is not kept out by those that are to come up',()=>{
 for(const [ship,air] of [['tector',wing(TIE,8)],['dreadnaught',[...wing(TIE,2),...wing(X,2),...wing(VULTURE,1,36)]]]){const x=world(ship,air),{w,u,S}=x;R.deckBoard(w,u);const up=new Set(R.deckParked(w,u).map(q=>q.sq)),t0=new Map();let ahead=0;for(let t=0;t<900&&t0.size<S.length;t+=.25){R.tick(w,.25);for(const s of S){if(s.lift)ahead=Math.max(ahead,s.lift.t0-w.time);if(s.ops?.k==='launch'&&!t0.has(s.id))t0.set(s.id,s.ops.t0);}}
  assert.equal(t0.size,S.length,ship+': all out');const T=S.filter(s=>!up.has(s.id)).map(s=>t0.get(s.id));for(let i=1;i<T.length;i++)assert.ok(T[i]>=T[i-1]-1e-6,`${ship}: ${T.map(v=>v.toFixed(0))}`);assert.ok(ahead<20,`${ship}: the hatch is kept ${ahead.toFixed(1)} s ahead`);}
});
// 2026-12-28 (user「何故一度発艦してから停止するのか」「滑走路があるのだから進みながら斜め前に出ていけばいい」)
const place=(x,s,o,i,t)=>R.launchCraft(x.u,s,o,i,t);
test('no craft stops once it is out: each gathers speed without a break until it is in its place, and none is slower than it was let go at once it is clear of the hatch',()=>{
 for(const [ship,craft,n] of [['imperial2',TIE,4],['venator',X,6],['providence',VULTURE,4],['lucrehulk',VULTURE,4],['dreadnaught',X,1],['nebula',X,3],['secutor',TIE,4],['golan_m3185',TIE,2]]){const x=world(ship,wing(craft,n)),{w,u,S}=x;const seen=new Map();let least=1e9,squad=1e9;
  for(let t=0;t<90;t+=.25){R.tick(w,.25);for(const s of S){if(s.state==='out')squad=Math.min(squad,!s.ops||w.time>s.ops.t0+1.5?C.len(C.sub(s.vel,u.velocity||[0,0,0])):1e9);const o=s.ops?.k==='launch'?s.ops:null;if(o)seen.set(s.id,[s,o]);}if(S.every(s=>s.state==='out'&&!s.ops&&!s.off))break;}
  assert.equal(seen.size,S.length,ship);assert.ok(squad>100,`${ship}: a squadron at ${squad} m/s`);
  for(const [s,o] of seen.values())for(const i of [0,1,5,11]){const T=o.t0+i*o.per,end=T+R.joinT(o,i)+1;let was=place(x,s,o,i,T+.8);for(let t=T+.85;t<=end;t+=.05){const q=place(x,s,o,i,t),v=C.len(C.sub(q.p,was.p))/.05;least=Math.min(least,v);assert.ok(v>.55*R.launchSpeed(u,R.mouthsOf(u)[o.m]),`${ship} ${i}: ${v.toFixed(0)} m/s ${(t-T).toFixed(2)} s after it came out`);assert.ok(v<R.LAUNCH.most,`${ship} ${i}: ${v}`);was=q;}
   const L=R.launchLead(u,o,end),F=R.craftFormation(i,R.CRAFT[s.craft].role,R.CRAFT[s.craft].dims);assert.ok(Math.abs(C.len(C.sub(place(x,s,o,i,end).p,L.p))-Math.hypot(...F))<Math.max(25,.2*Math.hypot(...F)),`${ship} ${i}: in its place`);}
 }
});
test('the way out turns, clear of the hull, to where the ship is going; out of a hatch that looks aft it goes straight on',()=>{
 for(const ship of ['imperial2','imperial','venator','providence','secutor','victory','kontos','nebula','republic_sd','lucrehulk','golan_m3185','acclamator']){const {u}=world(ship,[]),sh=C.hullShape(u.p);R.mouthsOf(u).forEach((m,i)=>{const T=R.launchTrack(u,m);if(m.n[0]>-.5||R.mouthWay(u,m))assert.ok(T.g[0]>.9,`${ship} ${i}: ${T.g}`);else assert.ok(C.dot(T.g,m.n)>.9);
   for(let d=T.clear;d<T.L+2*sh.R;d+=10){const p=R.trackAt(T,d).p,tb=C.hullTB(sh,p,R.RULES.hullM*.5);assert.ok(!tb||p[1]>=tb[0]+R.RULES.hullM*.5-1e-6||p[1]<=tb[1]-R.RULES.hullM*.5+1e-6,`${ship} ${i}: in the hull ${d} m out`);}
   for(let d=5;d<T.L+100;d+=5)assert.ok(C.dot(R.trackAt(T,d).h,R.trackAt(T,d-5).h)>.9,`${ship} ${i}: a corner ${d} m out`);});}
});
test('a deck under a long opening is a runway: craft run along it to the bow, over what stands and over the end of the opening, and no two run into one another; other decks are not',()=>{
 for(const ship of ['imperial2','providence','victory','secutor','kontos','lucrehulk'])assert.ok(R.deckBaysOf(world(ship,[]).u).bays.every(b=>!b.run),ship);
 for(const air of [wing(X,3),[...wing(X,10),...wing(key(/^ARC-170/),10),...wing(key(/^BTL-B/),8)]]){const x=world('venator',air),{w,u,S}=x,B=R.deckBaysOf(u),b=B.bays[0],m=B.ms[0];assert.ok(b.run);const seen=new Map();for(let t=0;t<60;t+=.25){R.tick(w,.25);for(const s of S)if(s.ops?.k==='launch'&&s.ops.run)seen.set(s.id,[s,s.ops]);}assert.ok(seen.size>=1);
  const all=[...seen.values()].flatMap(([s,o])=>o.sp.map((q,i)=>({s,o,i,S:o.t0+i*o.per-C.DECK_RUN.t,z:box(s.craft),turn:q[3]}))),end=m.p[0]+m.o[0]/2,rim=m.p[1];
  for(const c of all){let was=null,over=false;for(let t=c.S+.01;t<c.S+4;t+=.02){const p=place(x,c.s,c.o,c.i,t).p;if(was)assert.ok(p[0]>was[0]&&p[1]>=was[1]-1e-6,'forward, and never down');was=p;const nose=p[0]+c.z[0]/2,belly=p[1]-c.z[2]/2;if(nose>end&&p[0]-c.z[0]/2<end)assert.ok(belly>rim-.01,`${R.CRAFT[c.s.craft].name} ${c.i}: ${(rim-belly).toFixed(1)} m under the end of the opening`);if(belly>rim)over=true;if(p[0]>end+300)break;}assert.ok(over);}
  for(let a=0;a<all.length;a++)for(let d=a+1;d<all.length;d++){const p=all[a],q=all[d];if(Math.abs(p.S-q.S)>4)continue;for(let t=Math.max(p.S,q.S)+.01;t<Math.min(p.S,q.S)+2;t+=.04){const u1=place(x,p.s,p.o,p.i,t).p,u2=place(x,q.s,q.o,q.i,t).p,r=k=>(p.z[k]+q.z[k])/2;assert.ok(Math.abs(u1[0]-u2[0])>=Math.min(r(0),r(1))-.5||Math.abs(u1[1]-u2[1])>=r(2)-.5||Math.abs(u1[2]-u2[2])>=Math.min(r(0),r(1))-.5,`${p.s.id}:${p.i} and ${q.s.id}:${q.i} touch`);}}
 }
});
