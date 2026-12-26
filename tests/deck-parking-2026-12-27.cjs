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
const go=(w,type='patrol')=>{for(const g of w.wings.values())R.orderWing(w,g.id,{type});};
const box=q=>{const d=R.CRAFT[q.craft].dims,along=(q.ax===0)!==!!q.turn;return along?[d[0]/2,d[1]/2]:[d[1]/2,d[0]/2];};
function clear(list){for(let i=0;i<list.length;i++)for(let j=0;j<i;j++){const p=list[i],q=list[j];if(p.bay!==q.bay)continue;const a=box(p),b=box(q);assert.ok(Math.abs(p.at[0]-q.at[0])>=a[0]+b[0]-.11||Math.abs(p.at[2]-q.at[2])>=a[1]+b[1]-.11,`${p.sq}:${p.id} stands in ${q.sq}:${q.id}`);}}
test('the places on the decks are as many as the count of craft that stand ready, none in another and all inside the bay',()=>{
 for(const ship of ['imperial','procursator','dreadnaught','venator','victory','tector'])for(const craft of [TIE,X,VULTURE]){const {w,u}=world(ship,wing(craft,30,36)),n=R.deckStand(w,u).n,want=C.deckReadyFor(u.p.deckFloors,[{dims:R.CRAFT[craft].dims,count:1080}]),P=R.deckParked(w,u),B=R.deckBaysOf(u).bays;
  assert.equal(n,Math.min(1080,want),`${ship} ${craft}`);assert.equal(P.length,n);clear(P.slice(0,200));
  for(const q of P){const b=B[q.bay],h=box(q);assert.ok(Math.abs(q.at[0]-b.c[0])<=b.L/2-h[0]+.11&&Math.abs(q.at[2]-b.c[2])<=b.W/2-h[1]+.11,`${ship}: outside its bay`);}}
});
test('craft of several types stand together without one in another, and craft lost aboard or gone leave their places',()=>{
 const {w,u,S}=world('venator',[...wing(X,3),...wing(key(/^BTL-B/),2),...wing(key(/^ARC-170/),2)]);R.deckBoard(w,u);const P=R.deckParked(w,u);assert.equal(P.length,84);clear(P);assert.equal(new Set(P.map(q=>q.craft)).size,3);
 S[0].n=7;S[0].slots=R.squadSlots?R.squadSlots(S[0]).slice(0,7):undefined;w.time+=1;R.deckBoard(w,u);assert.equal(R.deckParked(w,u).filter(q=>q.sq===S[0].id).length,7);
});
test('a squadron goes out from where it stands: the first is at the mouth after its lift and its way across, the rest at the mouth\'s rate as before',()=>{
 const {w,u,S}=world('imperial',wing(TIE,6));go(w);let s=null;for(let t=0;t<30&&!s;t+=.25){R.tick(w,.25);s=S.find(s=>s.ops?.k==='launch');}
 const o=s.ops,m=R.mouthsOf(u)[o.m],b=R.deckBaysOf(u).bays[o.bay],way=C.deckWay(b,m,o.sp[0],R.CRAFT[s.craft].dims);assert.equal(o.up,12,'the whole squadron stood ready');assert.equal(o.sp.length,12);
 const lead=o.t0-w.time;assert.ok(lead>=way.t-.26&&lead<=way.t+4,`lead ${lead}, its way ${way.t}`);assert.ok(Math.abs(o.per-R.CRAFT[s.craft].size/(m.r*(C.fleetSystems(u).hangar??1)))<1e-9,'the mouth\'s rate');
 assert.ok(!R.deckParked(w,u).some(q=>q.sq===s.id),'its places are free');
 o.sp.forEach((q,i)=>assert.ok(C.deckWay(b,m,q,R.CRAFT[s.craft].dims).t<=lead+i*o.per+1e-6,'each has the time its own way takes'));
});
test('the wing is out about as soon as by the count alone, and home again on places of its own',()=>{
 const time=board=>{const {w,u,S}=world('procursator',wing(TIE,2));if(!board)for(const m of u.p.mouths=u.p.mouths.map(m=>({...m})))delete m.bs;go(w);let out=null;for(let t=0;t<90&&out==null;t+=.25){R.tick(w,.25);if(S.every(s=>s.state==='out'&&w.time>=s.ops?.t1-1e-9||s.state==='out'&&!s.ops))out=t;}
  for(let t=0;t<10;t+=.25)R.tick(w,.25);for(const g of w.wings.values())g.recall=true;let home=null;for(let t=0;t<300&&home==null;t+=.25){R.tick(w,.25);if(S.every(s=>s.state==='docked'))home=t;}if(board){R.deckBoard(w,u);const P=R.deckParked(w,u);assert.equal(P.length,20);clear(P);}else assert.equal(u.board,undefined,'no places without measures');return {out,home};};
 const a=time(true),z=time(false);assert.ok(a.out-z.out>=0&&a.out-z.out<6,`out ${a.out} s, by the count ${z.out} s`);assert.ok(a.home-z.home<15,`home ${a.home} s, by the count ${z.home} s`);
});
test('a deck full of others is cleared below at the feed\'s rate before a squadron lands or comes up on it',()=>{
 // 9 X-wings fill the deck of a Procursator: of two squadrons of 9 one stands; the other goes first
 const {w,u,S}=world('procursator',[{craft:X,n:9,wingNo:1},{craft:X,n:9,wingNo:2}],{deckFeed:.5});R.deckBoard(w,u);assert.deepEqual([...new Set(R.deckParked(w,u).map(q=>q.sq))],[S[0].id]);
 u.hatchOpen=1;u.hatchOpenById=Object.fromEntries(u.p.mouths.map((m,i)=>[String(m.hatchId??'mouth:'+i),1]));assert.equal(R.launchSquad(w,u,S[1],1),true);const o=S[1].ops;assert.equal(o.up,0,'none of it stood ready');
 assert.ok(o.t0-w.time>=(o.sp?1:0)&&o.per>=1/.5-1e-9,'one after another as the zones bring them up');assert.ok(R.deckParked(w,u).length<9,'some went below to make room');
 assert.ok(S[1].ops.t0-w.time>=1/.5,'which takes its time');
});
test('a craft drawn on its way out leaves from its place and passes the mouth without a jump, and one coming in ends on its place',()=>{
 const src=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),cut=(a,b)=>{const i=src.indexOf(a);assert.ok(i>=0,a);return src.slice(i,src.indexOf(b,i));};
 const cx=vm.createContext({Core:C,C,R,Math,trialApply:(M,v)=>v.slice(),craftShip:()=>({c:[0,0,0],R:null}),smoothstep:x=>x<=0?0:x>=1?1:x*x*(3-2*x),tv:{add:(a,b,k=1)=>a.map((v,i)=>v+b[i]*k),sub:(a,b)=>a.map((v,i)=>v-b[i]),scale:(a,k)=>a.map(v=>v*k),len:a=>Math.hypot(...a),norm:a=>{const l=Math.hypot(...a)||1;return a.map(v=>v/l);},dot:(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0),cross:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]}});
 vm.runInContext(cut('function trialFrame(','\n')+'\n'+cut('function craftRail(','// 2026-12-27 (user')+cut('const DECK_RISE','// The craft standing on the decks of the ships near')+';this.rail=craftRail;',cx);
 for(const [ship,craft] of [['imperial',TIE],['tector',TIE],['venator',X],['invisible_hand',VULTURE]]){const {w,u,S}=world(ship,wing(craft,1));go(w);const s=S[0];for(let t=0;t<30&&s.ops?.k!=='launch';t+=.25)R.tick(w,.25);assert.equal(s.ops?.k,'launch',ship);
  const run=(o,ends,rail=i=>cx.rail(w,s,u)(i))=>{for(const i of [0,11]){let was=null;for(let t=o.t0-20;t<=o.t1+20;t+=.05){w.time=t;const r=rail(i);if(r.hide){assert.equal(was,null);continue;}if(was)assert.ok(Math.hypot(...r.p.map((v,j)=>v-was[j]))<=R.RULES.hatchV*.05*1.6+.2,`${ship} ${o.k} ${i} jumps ${Math.hypot(...r.p.map((v,j)=>v-was[j]))} m at ${(t-o.t0).toFixed(2)} s`);was=r.p;}
    w.time=ends==='start'?o.t0-20:o.t1+20;const p=rail(i).p;if(p)for(let j=0;j<3;j++)assert.ok(Math.abs(p[j]-o.sp[i][j])<.05,`${ship} ${o.k} ${i}: on its place ${o.sp[i]}, at ${p}`);}};
  const now=w.time;run(s.ops,'start');w.time=now;for(let t=0;t<40;t+=.25)R.tick(w,.25);for(const g of w.wings.values())g.recall=true;for(let t=0;t<200&&s.ops?.k!=='land';t+=.25)R.tick(w,.25);assert.equal(s.ops?.k,'land',ship);run(s.ops,'end');}
});
