'use strict';
// 2026-12-27 (user「発艦も直す」): docs/launch-way-2026-12-27.md. A hangar mouth that looks at another part of its own ship (the Lucrehulk's 14, into the gap between its arms and into the ring round its core)
// has a way that turns up or down out of the gap (Rts.mouthWay): no craft is lost to its own hull going out, coming home, or recalled halfway.
const path=require('node:path'),fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v));
const key=re=>Object.keys(R.CRAFT).find(k=>re.test(R.CRAFT[k].name)),VULTURE=key(/^Vulture/),TRI=key(/^Droid Tri/),ARC=key(/^ARC-170/),TIE=key(/^TIE\/ln/);
const prof=ship=>{const d=data.designs[ship];return d.perf||d.p||d;},SHIPS=Object.keys(data.designs).filter(k=>prof(k).mouths?.length&&!prof(k).cls?.craft);
function world(ship,air,edit={}){
 const d=J(data.designs[ship]),e=J(data.designs.imperial);d.key='A';e.key='B';const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[d,e],sides:[{faction:'empire',ai:false},{faction:'rebel',ai:false}],fleets:[[{design:'A',air}],[{design:'B',air:[]}]]});
 const u=[...w.units.values()].find(u=>u.side===0),t=[...w.units.values()].find(u=>u.side===1);w.groups.get(t.group).sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,C.mul([Math.cos(u.yaw),0,Math.sin(u.yaw)],400000));R.orderGroup(w,t.group,{type:'hold'});R.orderGroup(w,u.group,{type:'hold'});u.p={...u.p,airCtl:999,...edit};
 return {w,u,S:[...w.squads.values()].filter(s=>s.home===u.id)};
}
const wing=(craft,sq,n=12)=>Array.from({length:sq},(_,i)=>({craft,n,wingNo:1+Math.floor(i/6)}));
const go=w=>{for(const g of w.wings.values())assert.equal(R.orderWing(w,g.id,{type:'strike',target:[...w.units.values()].find(x=>x.side===1).id}/* 2026-12-30 (fixture changed, docs/field-distance-2026-12-30.md): was {type:'auto'}; left to itself a strike waits aboard now while its target is further off than its craft reach, and the enemy here stands 400 km away to be out of the way */),true);},recall=w=>{for(const g of w.wings.values())g.recall=true;};
const until=(w,done,most)=>{const t0=w.time;while(!done()&&w.time-t0<most)R.tick(w,.25);return done();};
const flown=S=>S.reduce((n,s)=>n+s.n,0);
test('every mouth has a way that keeps clear of its own hull, and a gate outside it',()=>{
 const bent=[];for(const ship of SHIPS){const u={p:prof(ship),pos:[0,0,0],yaw:0},sh=C.hullShape(u.p),clear=(q,m)=>{const tb=C.hullTB(sh,q,m);return !tb||q[1]>tb[0]+m||q[1]<tb[1]-m;};
  u.p.mouths.forEach((m,i)=>{const w=R.mouthWay(u,m),g=R.gateDist(u,m);for(const k of [0,1,2])assert.ok(clear(R.wayAt(u,m,g+300*k),w?R.RULES.hullM*.5:0),`${ship} mouth ${i}: a squadron holding at place ${k} stands in the hull`);if(!w)return;bent.push(ship);
   let out=false;for(let d=0;d<=g+600;d+=5){const ok=clear(R.wayAt(u,m,d),0);if(ok)out=true;assert.ok(ok||!out,`${ship} mouth ${i}: back in the hull ${d} m out`);}
   assert.ok(clear(R.wayAt(u,m,w.L),R.RULES.hullM),`${ship} mouth ${i}: its craft are let go ${R.RULES.hullM} m clear`);assert.equal(R.launchRail(u,m).exit,w.L);
   for(let d=5;d<w.L;d+=5){const a=C.sub(R.wayAt(u,m,d),R.wayAt(u,m,d-5)),b=C.sub(R.wayAt(u,m,d+5),R.wayAt(u,m,d));assert.ok(Math.abs(Math.hypot(...a)-5)<.3,'no jump');assert.ok((a[0]*b[0]+a[1]*b[1]+a[2]*b[2])/25>.9,'no corner');}});}
 for(const k of ['lucrehulk','lucrehulk_transport'/* 2026-12-28 the same hull and doors */])assert.equal(bent.filter(s=>s===k).length,14,k);assert.deepEqual([...new Set(bent)].sort(),['golan_m3185','impellor','lucrehulk','lucrehulk_transport']/* 2026-12-27 the station's hangars open inward, on the ring's own opening; 2026-12-28 the Impellor's galleries open toward the other prong */,'the others have a clear view and go out as before');
});
test('144 craft go out of a Lucrehulk and come home, none into its hull',()=>{
 for(const craft of [VULTURE,TRI]){const {w,S}=world('lucrehulk',wing(craft,12));go(w);assert.ok(until(w,()=>S.every(s=>s.state==='out'&&!s.ops),30),'all out');for(let t=0;t<15;t+=.25)R.tick(w,.25);assert.equal(flown(S),144,'none lost going out');
  recall(w);assert.ok(until(w,()=>S.every(s=>s.state==='docked'),300),'all home: '+S.map(s=>s.state));assert.equal(flown(S),144,'none lost coming home');}
});
test('each of its 14 mouths, used alone, puts out and takes in a wing',()=>{
 const n=prof('lucrehulk').mouths.length;for(let i=0;i<n;i++){const {w,u,S}=world('lucrehulk',wing(VULTURE,2));u.p={...u.p,mouths:[u.p.mouths[i]]};go(w);assert.ok(until(w,()=>S.every(s=>s.state==='out'&&!s.ops),90),`mouth ${i}: out`);for(let t=0;t<8;t+=.25)R.tick(w,.25);recall(w);
  assert.ok(until(w,()=>S.every(s=>s.state==='docked'),300),`mouth ${i}: home`);assert.equal(flown(S),24,`mouth ${i}`);}
});
test('larger craft, and a carrier under way in a turn',()=>{
 for(const [craft,turn] of [[ARC,0],[VULTURE,.9]]){const {w,u,S}=world('lucrehulk',wing(craft,6));if(turn)R.orderGroup(w,u.group,{type:'course',hdg:u.yaw+turn});go(w);assert.ok(until(w,()=>S.every(s=>s.state==='out'&&!s.ops),90));for(let t=0;t<10;t+=.25)R.tick(w,.25);recall(w);assert.ok(until(w,()=>S.every(s=>s.state==='docked'),300));assert.equal(flown(S),72);}
});
test('recalled while it goes out, a squadron finishes its way and turns back: none is lost, no craft jumps out of the hangar',()=>{
 for(const [ship,craft,sq] of [['lucrehulk',VULTURE,4],['recusant',TRI,1],['procursator',TIE,2]])for(const at of [1,3]){const {w,S}=world(ship,wing(craft,sq));go(w);assert.ok(until(w,()=>S.some(s=>s.ops?.k==='launch'),60));for(let t=0;t<at;t+=.25)R.tick(w,.25);const s=S.find(s=>s.ops?.k==='launch');recall(w);R.tick(w,.25);
  if(s&&s.ops)assert.equal(s.ops.k,'launch',`${ship}: still on its way out`);if(s)assert.equal(s.state,'return');assert.ok(until(w,()=>S.every(s=>s.state==='docked'),400),`${ship} ${at}`);assert.equal(flown(S),sq*12,`${ship} recalled ${at} s after the first went out`);}
});
test('recalled at any moment of a whole wing\'s launch: a squadron already out takes a gate its own ship does not hide from it',()=>{
 for(const [craft,times] of [[VULTURE,[6.5,8.5,9,10.5]],[TRI,[8,9,11]]])for(const at of times){const {w,S}=world('lucrehulk',Array.from({length:12},(_,i)=>({craft,n:12,wingNo:1+i})));go(w);for(let t=0;t<at;t+=.25)R.tick(w,.25);recall(w);assert.ok(until(w,()=>S.every(s=>s.state==='docked'),300),`${at}`);assert.equal(flown(S),144,`recalled ${at} s after the order`);}
});
test('two Lucrehulks side by side in one fleet put their wings out without losing a craft to their own hulls',()=>{
 for(const ctl of [null,999]){const d=J(data.designs.lucrehulk),e=J(data.designs.imperial);d.key='A';e.key='B';const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[d,e],sides:[{faction:'empire',ai:false},{faction:'rebel',ai:false}],fleets:[[{design:'A',air:wing(VULTURE,12)},{design:'A',air:wing(VULTURE,12)}],[{design:'B',air:[]}]]});
  const U=[...w.units.values()],us=U.filter(u=>u.side===0),t=U.find(u=>u.side===1);w.groups.get(t.group).sys=us[0].sys;t.sys=us[0].sys;t.pos=C.add(us[0].pos,C.mul([Math.cos(us[0].yaw),0,Math.sin(us[0].yaw)],400000));for(const u of U)R.orderGroup(w,u.group,{type:'hold'});if(ctl)for(const u of us)u.p={...u.p,airCtl:ctl};
  go(w);for(let i=0;i<25;i+=.25)R.tick(w,.25);const S=[...w.squads.values()].filter(s=>s.side===0);assert.ok(S.filter(s=>s.state==='out').length>=(ctl?24:6),'they are out');assert.equal(flown(S),288);}
});
test('the craft drawn follow the same way out and in as the squadron, through the gap and not through the hull',()=>{
 const src=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),cut=(a,b)=>{const i=src.indexOf(a);assert.ok(i>=0,a);return src.slice(i,src.indexOf(b,i));};
 const cx=vm.createContext({Core:C,C,R,Math,Object,trialApply:(M,v)=>v.slice(),craftShip:()=>({c:[0,0,0],R:null}),smoothstep:x=>x<=0?0:x>=1?1:x*x*(3-2*x),tv:{add:(a,b,k=1)=>a.map((v,i)=>v+b[i]*k),sub:(a,b)=>a.map((v,i)=>v-b[i]),scale:(a,k)=>a.map(v=>v*k),len:a=>Math.hypot(...a),norm:a=>{const l=Math.hypot(...a)||1;return a.map(v=>v/l);},dot:(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0),cross:C.cross}});
 vm.runInContext(cut('function trialFrame(','\n')+'\n'+cut('function craftRail(','// 2026-12-27 (user')+cut('const DECK_RISE','// The craft standing on the decks')+';this.rail=craftRail;',cx);
 for(const plain of [false,true]){const {w,u,S}=world('lucrehulk',wing(VULTURE,1));go(w);const s=S[0],sh=C.hullShape(u.p);assert.ok(until(w,()=>s.ops?.k==='launch',30));
  const run=o=>{const m=R.mouthsOf(u)[o.m],q=plain?{...o,sp:null}:o;for(const i of [0,11]){let was=null,out=false;for(let t=o.t0+i*o.per;t<=o.t1+3;t+=.05){w.time=t;const r=cx.rail(w,s,u,q)(i);if(r.hide)continue;if(was)assert.ok(Math.hypot(...C.sub(r.p,was))<=(o.k==='launch'?R.LAUNCH.most:R.RULES.hatchV*1.6)*.05+.3/* 2026-12-28 out, it goes on gathering speed (docs/launch-rate-2026-12-28.md) */,`${o.k} ${i} jumps`);was=r.p;const tb=C.hullTB(sh,r.p,0),inside=tb&&r.p[1]<=tb[0]&&r.p[1]>=tb[1];if(!inside)out=true;else if(o.k==='launch')assert.ok(!out,`${o.k} ${i}: in the hull again`);}
    if(o.k==='launch'){const e=R.wayAt(u,m,R.mouthWay(u,m).L);assert.ok(Math.hypot(...C.sub(was,m.p))>Math.hypot(...C.sub(e,m.p)),`it is past the end of the gap: ${was} / ${e}`);}/* 2026-12-28 (expectation changed; user「何故一度発艦してから停止するのか」): it stood there until the last was out */}};
  const now=w.time;run(s.ops);w.time=now;for(let t=0;t<15;t+=.25)R.tick(w,.25);recall(w);assert.ok(until(w,()=>s.ops?.k==='land',200));run(s.ops);}
});
