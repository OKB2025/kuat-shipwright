'use strict';
// 2026-12-27 (user「航空機の着陸と離陸を作り、実際に運用甲板に着陸状態でおいてから発艦させる」): docs/deck-parking-2026-12-27.md. The craft of a carrier stand on its operations decks, each at its own place
// (Core.deckBays, Rts.deckBoard), lift off from there, and land on places kept for them; as many as deckReady counts, and no later out than the way across the deck takes.
const path=require('node:path'),fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),K=require('./helpers/bundled-craft.cjs'),J=v=>JSON.parse(JSON.stringify(v));
const key=re=>Object.keys(R.CRAFT).find(k=>re.test(R.CRAFT[k].name)),TIE=key(/^TIE\/ln/),X=key(/^T-65B/),VULTURE=key(/^Vulture/);
function world(ship,air,edit={}){
 const d=J(data.designs[ship]),e=J(data.designs.imperial);d.key='A';e.key='B';const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[d,e],sides:[{faction:'empire',ai:false},{faction:'rebel',ai:false}],fleets:[[{design:'A',air}],[{design:'B',air:[]}]]});
 const u=[...w.units.values()].find(u=>u.side===0),t=[...w.units.values()].find(u=>u.side===1);w.groups.get(t.group).sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,C.mul([Math.cos(u.yaw),0,Math.sin(u.yaw)],400000));R.orderGroup(w,t.group,{type:'hold'});R.orderGroup(w,u.group,{type:'hold'});u.p={...u.p,airCtl:999,...edit};
 return {w,u,S:[...w.squads.values()].filter(s=>s.home===u.id)};
}
const wing=(craft,sq,n=12)=>Array.from({length:sq},(_,i)=>({craft,n,wingNo:1+Math.floor(i/6)}));
const go=(w,type='auto')=>{for(const g of w.wings.values())assert.equal(R.orderWing(w,g.id,type==='auto'?{type:'strike',target:[...w.units.values()].find(x=>x.side===1).id}:{type})/* 2026-12-30 (fixture changed, docs/field-distance-2026-12-30.md): was {type:'auto'}; left to itself a strike waits aboard now while its target is further off than its craft reach, and the enemy here stands 400 km away to be out of the way */,true);};
const doors=u=>{u.hatchOpen=1;u.hatchOpenById=Object.fromEntries(u.p.mouths.map((m,i)=>[String(m.hatchId??'mouth:'+i),1]));};
const box=q=>{const d=R.standDims(R.CRAFT[q.craft]),along=(q.ax===0)!==!!q.turn;return along?[d[0]/2,d[1]/2]:[d[1]/2,d[0]/2];};
function clear(list){for(let i=0;i<list.length;i++)for(let j=0;j<i;j++){const p=list[i],q=list[j];if(p.bay!==q.bay)continue;const a=box(p),b=box(q);assert.ok(Math.abs(p.at[0]-q.at[0])>=a[0]+b[0]-.11||Math.abs(p.at[2]-q.at[2])>=a[1]+b[1]-.11,`${p.sq}:${p.id} stands in ${q.sq}:${q.id}`);}}
test('the places on the decks are as many as the count of craft that stand ready, none in another and all inside the bay',()=>{
 for(const ship of ['imperial','procursator','dreadnaught','venator','victory','tector'])for(const craft of [TIE,X,VULTURE]){const {w,u}=world(ship,wing(craft,30,36)),n=R.deckStand(w,u).n,want=C.deckReadyFor(u.p.deckFloors,[{dims:R.standDims(R.CRAFT[craft])/* 2026-12-28 with its wings folded (docs/hangar-folded-wings-2026-12-28.md) */,count:1080}]),P=R.deckParked(w,u),B=R.deckBaysOf(u).bays;
  assert.equal(n,Math.min(1080,want),`${ship} ${craft}`);assert.equal(P.length,n);clear(P.slice(0,200));
  for(const q of P){const b=B[q.bay],h=box(q);assert.ok(Math.abs(q.at[0]-b.c[0])<=b.L/2-h[0]+.11&&Math.abs(q.at[2]-b.c[2])<=b.W/2-h[1]+.11,`${ship}: outside its bay`);}}
});
test('craft of several types stand together without one in another, and craft lost aboard or gone leave their places',()=>{
 const {w,u,S}=world('venator',[...wing(X,3),...wing(key(/^BTL-B/),2),...wing(key(/^ARC-170/),2)]);R.deckBoard(w,u);const P=R.deckParked(w,u);assert.equal(P.length,84);clear(P);assert.equal(new Set(P.map(q=>q.craft)).size,3);
 S[0].n=7;S[0].slots=R.squadSlots?R.squadSlots(S[0]).slice(0,7):undefined;w.time+=1;R.deckBoard(w,u);assert.equal(R.deckParked(w,u).filter(q=>q.sq===S[0].id).length,7);
});
test('a squadron goes out from where it stands: the first is at the mouth after its lift and its way across, the rest lane by lane behind it',()=>{
 const {w,u,S}=world('imperial',wing(TIE,6));go(w);let s=null;for(let t=0;t<30&&!s;t+=.25){R.tick(w,.25);s=S.find(s=>s.lift);}
 const o=s.lift,m=R.mouthsOf(u)[o.m],b=R.deckBaysOf(u).bays[o.bay],dims=R.CRAFT[s.craft].dims,way=C.deckWay(b,m,o.sp[0],dims);assert.equal(s.state,'docked','aboard until it is at the mouth');assert.equal(o.up,12,'the whole squadron stood ready');assert.equal(o.sp.length,12);
 const lead=o.t0-o.at;assert.ok(lead>=way.t-1e-6&&lead<=way.t+4.6/* 2026-12-28 (docs/launch-rate-2026-12-28.md) it lifts off while the doors open: 4 s and two steps */,`lead ${lead}, its way ${way.t}`);
 /* 2026-12-28 (expectation changed; user「発艦速度をもっと上げて」): the pace is the opening's lanes, not its area by the craft's size */const lay=C.deckRows(b,dims),lanes=C.deckLanes(b,m,dims,lay.turn).length;assert.ok(Math.abs(o.per-Math.max(.06,R.laneGap(u,m,C.fleetSystems(u).hangar??1)/lanes))<1e-9,`${lanes} lanes: ${o.per}`);
 o.sp.forEach((q,i)=>assert.ok(C.deckWay(b,m,q,dims).t<=lead+i*o.per+1e-6,'each has the time its own way takes'));
 while(s.state==='docked')R.tick(w,.25);assert.ok(w.time>=o.t0&&w.time<o.t0+.26);assert.equal(s.ops.t0,o.t0);assert.ok(!R.deckParked(w,u).some(q=>q.sq===s.id),'its places are free');
});
test('recalled, or its carrier ordered to jump, while it lifts off: the squadron is still aboard and none of it is lost',()=>{
 for(const [ship,craft] of [['procursator',TIE],['dreadnaught',X],['imperial',TIE]])for(const how of ['recall','jump']){const {w,u,S}=world(ship,wing(craft,1));go(w);for(let t=0;t<30&&!S[0].lift;t+=.25)R.tick(w,.25);assert.ok(S[0].lift,ship);
  if(how==='recall')for(const g of w.wings.values())g.recall=true;else u.jump={phase:'spool'};for(let t=0;t<20;t+=.25)R.tick(w,.25);assert.equal(S[0].n,12,`${ship} ${how}`);assert.equal(S[0].state,'docked');}
});
test('the wing is out sooner than by the count alone (2026-12-28: side by side through the opening), and home again on places of its own',()=>{
 const time=board=>{const {w,u,S}=world('procursator',wing(TIE,2));if(!board)for(const m of u.p.mouths=u.p.mouths.map(m=>({...m})))delete m.bs;go(w);let out=null;for(let t=0;t<90&&out==null;t+=.25){R.tick(w,.25);if(S.every(s=>s.state==='out'&&w.time>=s.ops?.t1-1e-9||s.state==='out'&&!s.ops))out=t;}
  for(let t=0;t<10;t+=.25)R.tick(w,.25);for(const g of w.wings.values())g.recall=true;let home=null;for(let t=0;t<300&&home==null;t+=.25){R.tick(w,.25);if(S.every(s=>s.state==='docked'))home=t;}if(board){R.deckBoard(w,u);const P=R.deckParked(w,u);assert.equal(P.length,20);clear(P);}else assert.equal(u.board,undefined,'no places without measures');return {out,home};};
 const a=time(true),z=time(false);assert.ok(a.out<z.out,`out ${a.out} s, by the count ${z.out} s`);assert.ok(a.home-z.home<30/* 2026-12-28 (expectation changed; user「何故一度発艦してから停止するのか」): 15 before; they do not wait off the hatch any more, so those out sooner are farther off when they are called back 10 s after the last (docs/launch-rate-2026-12-28.md) */,`home ${a.home} s, by the count ${z.home} s`);
});
test('a lift nobody asks for any more is over: the squadron is on its places, the mouth is free at once, and a new order starts it afresh with the doors open',()=>{
 for(const later of [.25,.5,2,8]){const {w,u,S}=world('dreadnaught',wing(X,1));go(w);for(let t=0;t<30&&!S[0].lift;t+=.25)R.tick(w,.25);assert.ok(u.mq[0]>S[0].lift.t0&&u.mq[0]>w.time+5,'its mouth is kept for it');const back=v=>{for(const g of w.wings.values())g.recall=v;};back(true);for(let t=0;t<later;t+=.25)R.tick(w,.25);
  if(later>=2){assert.equal(S[0].lift,null);assert.ok(u.mq[0]<=w.time,'and free again');assert.equal(R.deckParked(w,u).length,4,'as many as the deck holds');}back(false);go(w,'auto');const t0=w.time;while(S[0].state==='docked'&&w.time-t0<60)R.tick(w,.25);
  assert.equal(S[0].state,'out');assert.ok(w.time-t0<12,`out ${w.time-t0} s after the new order, ${later} s after the recall`);assert.ok(S[0].ops.t0>w.time-.26,'its launch time is now');assert.ok(R.mouthOpen(u,R.mouthsOf(u)[0],0)>.99,'through open doors');}
});
test('an order taken back does not hurry what was sent below, and frees the mouth for one coming home also where no battle is fought',()=>{
 const start=()=>{const x=world('dreadnaught',wing(X,2));doors(x.u);R.deckBoard(x.w,x.u);x.u.mq=[];assert.equal(R.launchSquad(x.w,x.u,x.S[1],1),false);x.w.time+=.25;assert.equal(R.launchSquad(x.w,x.u,x.S[1],1),false);/* 2026-12-28 with craft still below it is asked twice before it takes the mouth */assert.ok(x.S[1].lift);return x;};
 {const {w,u,S}=start(),t0=S[1].lift.t0,way=t0-w.time;assert.ok(way>5,`others go below first: ${way} s`);w.time+=2;assert.equal(R.launchSquad(w,u,S[0],1),false);assert.equal(S[1].lift,null);S[0].lift=null;u.mq=[];u.standing={};u.rising=null;S[1].ask=null;for(let i=0;i<400&&!S[1].lift;i++){assert.equal(R.launchSquad(w,u,S[1],1),false);if(!S[1].lift)w.time+=.25;}/* 2026-12-28 it waits until the zones are free for it */assert.ok(S[1].lift.t0>=t0-.01,`${S[1].lift.t0} not before ${t0}`);}
 {const {w,u,S}=start(),m=R.mouthsOf(u)[0];w.time+=2;S[0].state='return';S[0].sys=u.sys;S[0].ops=null;S[0].landM=null;S[0].vel=[0,0,0];S[0].pos=C.add(u.pos,C.add(R.shipToWorld(u,m.p),C.mul(R.shipToWorld(u,m.n),R.RULES.gateD)));for(let t=0;t<20&&S[0].ops?.k!=='land';t++){doors(u);R.squadHome(w,S[0],u,1,1);w.time+=1;}assert.equal(S[0].ops?.k,'land','it need not wait for a squadron that stayed');}
});
test('a squadron earlier in the wing that gets ready does not end the lift of one behind it',()=>{
 const {w,u,S}=world('dreadnaught',wing(X,2));S[0].t=5;go(w);for(let t=0;t<30&&!S[1].lift;t+=.25)R.tick(w,.25);assert.ok(S[1].lift);S[0].t=0;const at=S[1].lift.t0;while(S[1].state==='docked'&&w.time<at+20)R.tick(w,.25);assert.equal(S[1].state,'out');assert.equal(S[1].ops.t0,at);
});
test('a deck full of others is cleared below at the feed\'s rate before a squadron comes up on it',()=>{
 // 6 X-wings fill the deck of a Procursator (2026-12-28: 9 before they stood with their S-foils closed, 12.1 m wide and not 11.7): of two squadrons of 6 one stands; the other goes first
 const {w,u,S}=world('procursator',[{craft:X,n:6,wingNo:1},{craft:X,n:6,wingNo:2}],{deckFeed:.5});R.deckBoard(w,u);assert.deepEqual([...new Set(R.deckParked(w,u).map(q=>q.sq))],[S[0].id]);
 doors(u);assert.equal(R.launchSquad(w,u,S[1],1),false);w.time+=.25;assert.equal(R.launchSquad(w,u,S[1],1),false);const o=S[1].lift;assert.ok(o,'it is on its way');assert.equal(o.up,0,'none of it stood ready');const gone=6-R.deckParked(w,u).length;
 assert.ok(gone>0,'some went below to make room');assert.ok(o.t0-w.time>=gone/(.5*R.RULES.deckUp)/* 2026-12-28 twice the feed for a launch */,'which takes its time');assert.ok(o.per>=1/(.5*R.RULES.deckUp)-1e-9,'one after another as the zones bring them up');
});
test('squadrons at the gate each wait for what was taken below for them, and all come aboard: a tapered deck with craft of several types, and a deck with no feed',()=>{
 for(const [ship,air,land,edit] of [['venator',[...wing(X,16),...wing(key(/^ARC-170/),8),...wing(key(/^BTL-B/),10)],34,{}],['venator',[...wing(key(/^ARC-170/),3),...wing(X,20)],3,{}],['procursator',wing(TIE,4),4,{deckFeed:.1}],['procursator',wing(TIE,4),4,{deckFeed:0}],['recusant',wing(key(/^Droid Tri/),3),3,{}]]){
  const {w,u,S}=world(ship,air,edit);doors(u);for(const s of S.slice(0,land)){const m=R.mouthsOf(u)[0];s.state='return';s.sys=u.sys;s.landM=null;s.ops=null;s.vel=[0,0,0];s.pos=[...u.pos];}R.deckBoard(w,u);
  const back=S.slice(0,land),M=R.mouthsOf(u);let t=0;for(;t<6000&&back.some(s=>s.state!=='docked');t++){w.time+=1;doors(u);for(const s of back){if(s.state==='docked')continue;if(!s.ops){const i=s.landM??0;s.pos=C.add(u.pos,C.add(R.shipToWorld(u,M[i].p),C.mul(R.shipToWorld(u,M[i].n),R.RULES.gateD)));}R.squadHome(w,s,u,1,1);}}
  assert.ok(back.every(s=>s.state==='docked'&&s.n===12),`${ship} ${land} squadrons: ${back.filter(s=>s.state!=='docked').length} still outside after ${t} s`);R.deckBoard(w,u);const P=R.deckParked(w,u);clear(P.slice(0,300));assert.equal(new Set(P.map(q=>q.sq+':'+q.id)).size,P.length,'no craft in two places');}
});
test('with nothing coming up from below, every squadron that stands goes out, also one that stands in two bays',()=>{
 const {w,u,S}=world('imperial',wing(X,2,12),{deckFeed:0});R.deckBoard(w,u);assert.equal(R.deckParked(w,u).length,24/* 2026-12-28 the bays take 18 and 6 with the S-foils closed (24 and 6 before, with squadrons of 14) */,'both stand');let t=0;for(;t<200&&S.some(s=>s.state==='docked');t+=.25){w.time+=.25;doors(u);for(const s of S)if(s.state==='docked')R.launchSquad(w,u,s,1);}assert.ok(S.every(s=>s.state==='out'),'out by '+t);
});
test('on a low deck open at both ends only what stands between a squadron and its own mouth goes below',()=>{
 const {w,u,S}=world('providence',wing(TIE,4),{});u.p={...u.p,deckFloors:[{length:60,width:60,height:16,area:3600}],mouths:u.p.mouths.map(m=>({...m,p:[m.in[0],m.p[1],m.in[2]+30*Math.sign(m.n[2])],bs:[60,16,60]}))};R.deckBoard(w,u);
 const B=R.deckBaysOf(u),n=R.deckParked(w,u).length,mine=R.deckParked(w,u).filter(q=>q.sq===S[1].id);assert.equal(mine.length,12);assert.ok(mine.some(q=>(q.at[2]-B.bays[0].c[2])*B.bays[0].s<0),'the second stands at the far end');assert.equal(R.launchSquad(w,u,S[1],1),false);assert.ok(S[1].lift);
 assert.equal(R.deckParked(w,u).length,n-12,'nobody went below for it');
});
test('a craft drawn on its way out leaves from its place and passes the mouth without a jump, and one coming in ends on its place',()=>{
 const src=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),cut=(a,b)=>{const i=src.indexOf(a);assert.ok(i>=0,a);return src.slice(i,src.indexOf(b,i));};
 const cx=vm.createContext({Core:C,C,R,Math,Object,voyCraftModel:c=>c,voyCraftWant(){},trialApply:(M,v)=>v.slice(),craftShip:()=>({c:[0,0,0],R:null}),voy3DSeen:()=>true/* its own ship */,smoothstep:x=>x<=0?0:x>=1?1:x*x*(3-2*x),tv:{add:(a,b,k=1)=>a.map((v,i)=>v+b[i]*k),sub:(a,b)=>a.map((v,i)=>v-b[i]),scale:(a,k)=>a.map(v=>v*k),len:a=>Math.hypot(...a),norm:a=>{const l=Math.hypot(...a)||1;return a.map(v=>v/l);},dot:(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0),cross:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]}});
 vm.runInContext(cut('function trialFrame(','\n')+'\n'+cut('function craftRail(','// 2026-12-27 (user')+cut('const DECK_RISE',"// The craft's attitude from how it moves on screen")+';this.rail=craftRail;this.deck=deckDraw;',cx);
 const parked=(w,u)=>{const cand=[];cx.deck(w,[{u,c:[0,0,0],R:null,H:{R:900}}],[0,0,0],1e6,cand);return new Map(cand.map(c=>[c.q.sq+':'+c.q.pos.map(v=>Math.round(v)).join(),c.q]));},turn=(a,b)=>Math.acos(Math.max(-1,Math.min(1,a.reduce((n,v,i)=>n+v*b[i],0))));
 for(const [ship,craft] of [['imperial',TIE],['tector',TIE],['venator',X],['invisible_hand',VULTURE]]){const {w,u,S}=world(ship,wing(craft,1));go(w);const s=S[0];for(let t=0;t<30&&s.state==='docked';t+=.25)R.tick(w,.25);assert.equal(s.ops?.k,'launch',ship);
  const run=(o,ends)=>{for(const i of [0,11]){let was=null;for(let t=o.t0-20;t<=o.t1+20;t+=.02){w.time=t;const r=cx.rail(w,s,u)(i);if(r.hide){assert.equal(was,null);continue;}if(was){const d=Math.hypot(...r.p.map((v,j)=>v-was.p[j]));if(o.k==='launch'){if(t<=o.t1)assert.ok(d<=.02*R.LAUNCH.most+.2&&(was.d==null||Math.abs(d-was.d)<.7/* 30 m/s across the deck from the lift, as before */),`${ship} launch ${i}: ${was.d} then ${d} m in .02 s at ${(t-o.t0).toFixed(2)} s`);r.d=d;}/* 2026-12-28 (expectation changed): it gathers speed all the way, evenly */else assert.ok(d<=R.RULES.hatchV*.02*1.6+.2,`${ship} ${o.k} ${i} jumps ${d} m at ${(t-o.t0).toFixed(2)} s`);if(r.h&&was.h)assert.ok(turn(r.h,was.h)<.12,`${ship} ${o.k} ${i} turns ${turn(r.h,was.h)} rad at once at ${(t-o.t0).toFixed(2)} s`);}was=r;}
    w.time=ends==='start'?o.t0-20:o.t1+20;const r=cx.rail(w,s,u)(i),p=r.p;assert.equal(r.inside,true,'aboard: nothing to aim at');for(let j=0;j<3;j++)assert.ok(Math.abs(p[j]-o.sp[i][j])<.05,`${ship} ${o.k} ${i}: on its place ${o.sp[i]}, at ${p}`);}};
  {/* recalled at the last moment before the mouth: every craft drawn has an attitude */const {w,u,S}=world(ship,wing(craft,1));go(w);for(let t=0;t<30&&!S[0].lift;t+=.25)R.tick(w,.25);while(w.time+.25<S[0].lift.t0)R.tick(w,.25);for(const g of w.wings.values())g.recall=true;for(let t=0;t<4;t+=.25){doors(u);for(const q of parked(w,u).values())assert.ok(q.h?.length===3&&q.up?.length===3&&q.pos.every(Number.isFinite),ship);R.tick(w,.25);}assert.equal(S[0].n,12);}
  const now=w.time;run(s.ops,'start');w.time=now;for(let t=0;t<40;t+=.25)R.tick(w,.25);for(const g of w.wings.values())g.recall=true;for(let t=0;t<200&&s.ops?.k!=='land';t+=.25)R.tick(w,.25);assert.equal(s.ops?.k,'land',ship);const o=s.ops,then=w.time;run(o,'end');
  w.time=then;while(s.state!=='docked')R.tick(w,.25);doors(u);const P=[...parked(w,u).values()];for(const q of o.sp)assert.ok(P.some(p=>Math.hypot(p.pos[0]-q[0],p.pos[1]-q[1],p.pos[2]-q[2])<.1),`${ship}: aboard it stands where it came down`);}
});
