'use strict';
// 2026-12-27 (user「地上兵器は艦隊戦でもサイズ的に展開できればハッチに配置して射撃とかも出来るようにして(航空機とは干渉する)」): docs/hatch-guns-2026-12-27.md. The vehicles a ship carries stand on its operations deck behind an opening, as far as
// their outline fits, and fire out of it with their own guns; they share the deck and the opening with the aircraft (deck-parking-2026-12-27).
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v));
const key=re=>Object.keys(R.CRAFT).find(k=>re.test(R.CRAFT[k].name)),TIE=key(/^TIE\/ln/),X=key(/^T-65B/),near=(a,b,e,m)=>assert.ok(Math.abs(a-b)<=e,`${m||''} ${a} vs ${b}`);
const wing=(craft,sq)=>Array.from({length:sq},(_,i)=>({craft,n:12,wingNo:1+Math.floor(i/6)}));
function world(ship,{air=[],veh={atat:20},foe=[],ai=false,edit={}}={}){
 const d=J(data.designs[ship]),e=J(data.designs.imperial);d.key='A';e.key='B';const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[d,e],sides:[{faction:'empire',ai},{faction:'rebel',ai:false}],fleets:[[{design:'A',air,ground:R.canonGround(Object.entries(veh).map(([type,count])=>({kind:'vehicle',type,count})),'empire')}],[{design:'B',air:foe}]]});
 const u=[...w.units.values()].find(u=>u.side===0),t=[...w.units.values()].find(u=>u.side===1);w.groups.get(t.group).sys=u.sys;t.sys=u.sys;for(const q of w.squads.values())q.sys=u.sys;t.pos=C.add(u.pos,C.mul([Math.cos(u.yaw),0,Math.sin(u.yaw)],400000));for(const x of [u,t]){R.orderGroup(w,x.group,{type:'hold'});x.velocity=[0,0,0];}u.p={...u.p,airCtl:999,...edit};
 for(const g of w.wings.values())R.orderWing(w,g.id,{type:'standby'});return {w,u,t,S:[...w.squads.values()].filter(s=>s.home===u.id),F:[...w.squads.values()].filter(s=>s.home===t.id)};
}
const run=(w,s,f)=>{for(let t=0;t<s;t+=.25){f?.(t);R.tick(w,.25);}};
const openings=(ship,k,veh)=>R.hatchOpenings(world(ship,{veh}).u,k);
// A squadron of the enemy held at a place before an opening (m ahead of it, up, aside), its craft in formation.
function hang(w,u,s,i,m,up=0,aside=0){const q=R.mouthsOf(u)[i],b=C.hatchBay(R.builtMouths(u)[i]);s.state='out';s.ops=null;s.sys=u.sys;s.ind=null;s.vel=[0,0,0];s.pos=C.add(u.pos,R.shipToWorld(u,C.add(b.p,C.add(C.add(C.mul(b.n,m),C.mul(b.z,aside)),[0,up,0]))));}
test('what fits is the vehicle\'s own outline against the opening and the deck behind it',()=>{
 const at=openings('imperial','atat'),st=openings('imperial','atst',{atst:20});assert.deepEqual(at.map(o=>[o.room,o.why]),[[9,undefined],[0,'floor']],'nine AT-ATs of 11.2 m abreast in 128 m (ten of the 10.7 m of the one before it); none stands in a floor opening');assert.equal(st[0].room,16);
 assert.deepEqual(openings('dreadnaught','atat').map(o=>o.why),['tall']);assert.equal(openings('dreadnaught','atst',{atst:4})[0].room,4);assert.deepEqual(openings('recusant','atst',{atst:4}).map(o=>o.why),['tall','tall']);assert.equal(openings('procursator','atat')[0].room,3);
 const m={...world('procursator').u.p.mouths[0]};assert.equal(C.hatchRoom({...m,bs:[20,32,50]},[27.4,10.72,22.72]).why,'deep');assert.equal(C.hatchRoom({...m,o:[10,30]},[27.4,10.72,22.72]).why,'wide');
});
test('a gun fires as far as its own mount turns and the opening lets it, and sees less from farther back; the ship\'s own hull is in the way',()=>{
 const {u}=world('procursator'),m=R.builtMouths(u)[0],b=C.hatchBay(m),d=R.hatchDesign('atat'),g=d.guns[0].at[0],dir=(yaw,el)=>{const r=Math.PI/180,x=Math.cos(el*r);return C.add(C.add(C.mul(b.n,Math.cos(yaw*r)*x),C.mul(b.z,Math.sin(yaw*r)*x)),[0,Math.sin(el*r),0]);};
 const seen=set=>{let n=0;for(let y=-80;y<=80;y+=5)for(let e=-60;e<=60;e+=5)if(C.hatchLine(b,d.dims,0,g,dir(y,e),set))n++;return n;};
 assert.ok(C.hatchLine(b,d.dims,0,g,dir(0,0)));assert.equal(C.hatchLine(b,d.dims,0,g,dir(180,0)),null);assert.equal(C.hatchLine(b,d.dims,0,g,dir(g[4]+3,0)),null,'past its traverse');assert.ok(seen(C.hatchBack(b,d.dims,true))<=seen(C.HATCH_GUN.lip));assert.ok(seen(40)<.8*seen(C.HATCH_GUN.lip),'its mount turns 38° to a side: only from deep within does the opening take more');
 // it looks forward out of a recess under the hull: level is into the hull, down and ahead is clear
 const clear=(y,e)=>C.hatchClear(u.p,b,C.hatchLine(b,d.dims,0,g,dir(y,e)),dir(y,e),3000);assert.equal(clear(0,0),false);assert.equal(clear(0,-20),true);assert.equal(clear(10,-20),true);assert.equal(C.hatchLine(b,d.dims,0,g,dir(0,-g[6]-3)),null,'lower than its mount goes (2026-12-27: the axis it hangs on, no longer the turntable alone)');
});
test('vehicles and aircraft share the deck and the opening: fewer places, a slower way out over them, and all of it back when they are withdrawn',()=>{
 const {w,u,S}=world('imperial',{air:wing(TIE,6)});R.deckBoard(w,u);const all=R.deckParked(w,u).length,r0=R.mouthsOf(u)[0].r;assert.equal(all,72);
 const o=R.orderHatch(w,u.id,0,'atat',9);assert.equal(o.ok,true);assert.ok(o.below>0,'those in their way go below');assert.ok(o.t>=20+o.below/6);const left=R.deckParked(w,u);assert.equal(left.length,all-o.below);
 const V=u.hatchGuns[0],b=C.hatchBay(R.builtMouths(u)[0]),dims=R.hatchDesign('atat').dims,feet=Array.from({length:9},(_,k)=>C.hatchFoot(b,dims,C.hatchSpot(b,dims[1],k),C.HATCH_GUN.lip)),half=q=>{const c=R.CRAFT[q.craft].dims,along=(q.ax===0)!==!!q.turn;return along?[c[0]/2,c[1]/2]:[c[1]/2,c[0]/2];};
 const apart=()=>{for(const q of R.deckParked(w,u))for(const f of feet){const h=half(q);assert.ok(q.at[0]+h[0]<=f[0]+.1||q.at[0]-h[0]>=f[1]-.1||q.at[2]+h[1]<=f[2]+.1||q.at[2]-h[1]>=f[3]-.1,'no craft under a vehicle');}};apart();
 for(let i=0;i<9;i++)for(let j=0;j<i;j++)assert.ok(feet[i][2]>=feet[j][3]-.01||feet[i][3]<=feet[j][2]+.01,'nor one vehicle in another');
 const m=R.mouthsOf(u)[0];near(m.r/r0,R.hatchOpenings(u,'atat')[0].all===undefined?0:1-R.hatchOpenings(u,'atat')[0].all,1e-9,'the share of the launches');assert.ok(m.r<.6*r0&&m.r>.3*r0);assert.ok(m.o[1]>=9&&m.p[1]>R.builtMouths(u)[0].p[1],'a TIE passes over their backs');
 run(w,o.t+1);assert.equal(V.n,9);assert.equal(V.t,null);for(const g of w.wings.values())R.orderWing(w,g.id,{type:'strike',target:[...w.units.values()].find(x=>x.side===1).id}/* 2026-12-30 (fixture changed, docs/field-distance-2026-12-30.md): was {type:'auto'}; left to itself a strike waits aboard now while its target is further off than its craft reach, and the enemy here stands 400 km away to be out of the way */);const went=new Set();run(w,240,()=>{for(const s of S)if(s.state==='out')went.add(s.id);});assert.ok(went.size===S.length&&S.every(s=>s.n===12),'the wing goes out all the same');/* 2026-12-28 that they went out, as below: they are on their way back for fuel by then (docs/craft-keep-moving-2026-12-28.md) */
 for(const g of w.wings.values())g.recall=true;run(w,400);assert.ok(S.every(s=>s.state==='docked'&&s.n===12),'and comes home: '+S.map(s=>s.state+s.n));apart();
 assert.equal(R.orderHatch(w,u.id,0,'atat',0).ok,true);run(w,60);assert.equal(u.hatchGuns,undefined);assert.equal(R.mouthsOf(u)[0].r,r0);run(w,30);assert.equal(R.deckParked(w,u).length,all);
});
test('where no craft has a way or a place left the hatch is shut to it: it waits, inside and out, until they are withdrawn; by another hatch it goes; set back they leave the opening free',()=>{
 const {w,u,S}=world('procursator',{air:wing(X,1)}),m=u.p.mouths[0],open=()=>{u.hatchOpen=1;u.hatchOpenById={[m.hatchId]:1};};R.deckBoard(w,u);const o=R.orderHatch(w,u.id,0,'atat',3);assert.equal(o.ok,true);run(w,o.t+1);assert.equal(R.deckParked(w,u).length,0,'three AT-ATs fill the deck');
 open();assert.equal(R.launchSquad(w,u,S[0],1),false);assert.equal(S[0].wait,'hatch');assert.equal(S[0].lift??null,null);
 S[0].state='return';S[0].pos=C.add(u.pos,R.shipToWorld(u,C.add(m.p,C.mul(m.n,R.RULES.gateD))));S[0].vel=[0,0,0];for(let i=0;i<20;i++){open();R.squadHome(w,S[0],u,1,1);w.time++;if(i>4)assert.ok(C.len(S[0].vel)>50,'under way, not standing: '+C.len(S[0].vel));}assert.equal(S[0].ops??null,null);assert.equal(S[0].state,'return','outside, round its ship'/* 2026-12-28 was: held at its gate (docs/craft-keep-moving-2026-12-28.md) */);assert.equal(S[0].n,12);
 assert.equal(R.orderHatch(w,u.id,0,'atat',0).ok,true);let t=0;while(S[0].state!=='docked'&&t++<900){open();R.hatchMoves(w);R.squadHome(w,S[0],u,1,1);w.time++;}assert.equal(u.hatchGuns,undefined);assert.equal(S[0].state,'docked');
 {const {w,u,S}=world('imperial',{air:wing(X,2),veh:{atat:20}});R.orderHatch(w,u.id,0,'atat',10);run(w,60);for(const g of w.wings.values())R.orderWing(w,g.id,{type:'strike',target:[...w.units.values()].find(x=>x.side===1).id});const out=new Set();run(w,200,()=>{for(const s of S)if(s.state==='out')out.add(s.id);});assert.equal(out.size,S.length,S.map(s=>s.state+s.wait).join());/* 2026-12-27 test code changed (docs/craft-friends-and-fuel-2026-12-27.md): that they went out, not that they are out after 200 s, when they have turned back for fuel */}
 const {w:w2,u:u2}=world('imperial',{air:wing(TIE,2)}),was=R.mouthsOf(u2)[0].r;R.deckBoard(w2,u2);assert.equal(R.orderHatch(w2,u2.id,0,'atat',10,true).ok,true);assert.equal(R.mouthsOf(u2)[0].r,was,'set back: the opening is free');assert.ok(R.deckParked(w2,u2).length>=12,'with a row of fighters before them');
});
test('they fire at the enemy\'s craft before the opening, more the nearer, and at none behind the ship, past their reach, or while a craft is passing',()=>{
 const kills=(m,opt={})=>{const {w,u,F,S}=world('imperial',{foe:wing(X,2),air:opt.air||[]});R.orderHatch(w,u.id,0,'atat',10);run(w,45);const n0=F[0].n;let shots=0;run(w,40,t=>{hang(w,u,F[0],0,m,opt.up??-Math.abs(m)*.36/* down and ahead, clear of the recess */);opt.each?.(w,u,S);if(u.hatchGuns[0].shot)shots++;});return {lost:n0-F[0].n,shots,e:u.hatchGuns?.[0],w,u};};
 const a=kills(500),b=kills(2000),c=kills(4500),d=kills(-2500);assert.ok(a.lost>=2,`at 500 m ${a.lost}`);assert.ok(b.lost<a.lost,`at 2,000 m ${b.lost}`);assert.ok(b.shots>50,`${b.shots} steps of fire at 2,000 m`);assert.equal(c.shots,0);assert.equal(d.shots,0);assert.equal(d.lost,0);assert.equal(a.e.kills,a.lost);
 {const {w,u,F,S}=world('imperial',{foe:wing(X,1),air:wing(TIE,1)});R.orderHatch(w,u.id,0,'atat',10);run(w,45);run(w,6,()=>hang(w,u,F[0],0,500,-180));assert.ok(u.hatchGuns[0].shot);hang(w,u,F[0],0,500,-180);S[0].state='out';S[0].ops={k:'launch',u:u.id,m:0,t0:w.time-1,per:1,n:12,exit:260,off:0,t1:w.time+50};R.hatchGunTick(w,u.sys,[u],new Map(),.25);assert.equal(u.hatchGuns[0].shot,null,'not while one passes');assert.equal(u.hatchGuns[0].hold,'air');}
});
test('the ship\'s card offers what fits and says what it costs the aircraft, in both languages, and the picture stands them where the battle has them',()=>{
 const fs=require('node:fs'),vm=require('node:vm'),src=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),cut=(a,b)=>{const i=src.indexOf(a);assert.ok(i>=0,a);return src.slice(i,src.indexOf(b,i));},{w,u}=world('imperial',{air:wing(TIE,2),veh:{atat:12,atst:4}}),voy={w};
 const cx=vm.createContext({console,navigator:{language:'en-US'},Core:C,C,R,Math,voy,esc:v=>String(v),tv:{add:(a,b,k=1)=>a.map((v,i)=>v+b[i]*k),scale:(a,k)=>a.map(v=>v*k)}});for(const f of ['js/lang-en.js','js/i18n.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx);
 vm.runInContext(cut('const HATCH_HOLD','function voyFoeCard(')+cut('function hatchModel(','function hatchPlaces(')+cut('function hatchPlaces(','function hatchDraw(')+';this.model=hatchModel;this.html=voyHatchHTML;this.places=hatchPlaces;',cx);
 const words=h=>h.split(/<[^>]*>/).map(v=>v.trim()).filter(v=>v&&v!=='·'),en=h=>{for(const x of words(h))assert.doesNotMatch(cx.KSI18n.t(x),/[\u3040-\u30ff\u3400-\u9fff]/,x+' => '+cx.KSI18n.t(x));};
 const a=cx.html(u);assert.match(a,/ハッチ 1（前向き）に 9 両まで/);assert.match(a,/発着の速さ 50%/);assert.match(a,new RegExp(`data-vhatch="${u.id}:0:9:0:atat"`));assert.match(a,/奥に展開/);en(a);
 const o=R.orderHatch(w,u.id,0,'atat',9);en(cx.html(u));assert.match(cx.html(u),/展開中/);run(w,o.t+1);const b=cx.html(u);assert.match(b,/撤収/);assert.match(b,/目標を待っています/);en(b);
 const q=cx.places(u,u.hatchGuns[0],w.time),bay=C.hatchBay(R.builtMouths(u)[0]),dims=R.hatchDesign('atat').dims;assert.equal(q.list.length,9);q.list.forEach((v,k)=>{const f=C.hatchFoot(bay,dims,C.hatchSpot(bay,dims[1],k),C.HATCH_GUN.lip);near(v.p[0],(f[0]+f[1])/2,.01);near(v.p[2],(f[2]+f[3])/2,.01);near(v.p[1]-dims[2]/2,bay.floor,.01,'on the floor');});
 const none=world('dreadnaught',{veh:{atat:1}});cx.performance={now:()=>0};voy.w=none.w;assert.match(cx.html(none.u),/車両が高すぎて、この位置には配置できません/);en(cx.html(none.u));
});
test('a ray shield over the hatch stays up: they fire out through it (user 2026-12-27「下ろさずに撃てる」)',()=>{
 const ray=k=>world(k,{veh:{atst:4}}).u.p.mouths.map(m=>C.hatchRay(m));for(const k of ['dreadnaught','providence','invisible_hand'])assert.ok(ray(k).every(v=>v),k);for(const k of ['imperial','procursator','recusant'])assert.ok(!ray(k).some(v=>v),k);assert.deepEqual(ray('venator'),[false,false,true,true]);
 const {w,u,F}=world('providence',{veh:{atat:14},foe:wing(X,1)});const o=R.orderHatch(w,u.id,0,'atat',14);assert.equal(o.ok,true);run(w,o.t+1);let shots=0;run(w,10,()=>{hang(w,u,F[0],0,500,-100);if(u.hatchGuns[0].shot)shots++;});assert.ok(shots>10,`${shots} steps of fire`);
});
test('against a ship they do no more than their own bolts: next to nothing',()=>{
 const {w,u,t}=world('procursator');R.orderHatch(w,u.id,0,'atat',3);run(w,45);const at=()=>{t.pos=C.add(u.pos,R.shipToWorld(u,[2600,0,0]));t.velocity=[0,0,0];};run(w,20,at);const e=u.hatchGuns[0];assert.ok(e.tt>0,'they fire at it');const perS=e.tt/20,own=3*R.hatchDesign('atat').guns.reduce((n,g)=>n+g.n*g.kt/g.cycle,0)/C.KT_PER_TT;assert.ok(perS<=own*R.RULES.damage+1e-15,`${perS} TT/s of ${own}`);
});
test('fire that reaches the hull on their side wrecks them, one a hit; fire elsewhere, or that a field facing it keeps off, does not; a field that faces another way is none',()=>{
 // whole shots of 1 TT of its hull's own size, from ahead or astern, through the ship's own combat (R.applyDamage)
 const hit=(from,{face=0,blast=false,also=0,ray=false}={})=>{const {w,u}=world('imperial');if(ray)u.p={...u.p,mouths:u.p.mouths.map(m=>({...m,r:2.4e-4*m.o[0]*m.o[1]}))};R.orderHatch(w,u.id,0,'atat',9);run(w,45);const e=u.hatchGuns[0];let n=0;
  for(let i=0;i<40&&u.hatchGuns;i++){e.open=true;u.sec.forEach(x=>{x.s=x.max;});u.shieldMax=face?1e6:0;u.shield=u.shieldMax;u.shieldFace=face?C.bodyToWorld(u,[face,0,0]):null;const o=C.combatIncoming(),at=C.add(u.pos,C.bodyToWorld(u,[from*20000,0,0]));if(blast)C.combatBlastAdd(o,4,1e-9,'x',null,0,[from*u.p.len*.45,0,0]);else for(const [f,k] of [[from,1],[also,also?9:0]])if(k)C.combatAdd(o,u,C.add(u.pos,C.bodyToWorld(u,[f*20000,0,0])),{sf:k*1e-6,hull:k*1e-6,shot:1e-9},null,'x');
   const L=R.hatchBefore([u],new Map([[u.id,o]]));assert.equal(L.length,1);C.combatResolve({ev(){},rand:w.rand,damage:1},u,o,.25,C.fleetSystems(u));R.hatchStruck(w,u.sys,L);n++;}
  return {lost:9-(u.hatchGuns?.[0]?.n||0),aboard:R.hatchKinds(u)[0]?.aboard||0};};
 const a=hit(1);assert.ok(a.lost>0,'from ahead');assert.equal(a.aboard,20-a.lost,'lost to its regiment');assert.equal(hit(-1).lost,0,'from astern');assert.equal(hit(1,{ray:true}).lost,0,'nor through a ray shield over the hatch (user 2026-12-27)');assert.equal(hit(1,{ray:true,blast:true}).lost,0);assert.equal(hit(1,{face:1}).lost,0,'the field holds');assert.ok(Math.abs(hit(1,{face:-1}).lost-a.lost)<=3,'one that faces aft is none to the bow');assert.equal(hit(1,{face:1,also:-1}).lost,0,'nor does bare fire astern bring in what the bow keeps off');{const {w,u}=world('imperial'),o=C.combatIncoming(),from=f=>C.add(u.pos,C.bodyToWorld(u,[f*20000,0,0]));R.orderHatch(w,u.id,0,'atat',10);u.shieldMax=u.shield=0;C.combatAdd(o,u,from(1),{sf:1e-3,hull:1e-3,shot:1e-3},null,'x');C.combatAdd(o,u,from(-1),{sf:1.5e-7,hull:1.5e-7,shot:1e-9},null,'y');const f=C.combatFaceShots(o,{});near(f[0],1,.05,'a heavy bolt ahead is one');near(f[1],150,.5,'and 150 light ones astern stay astern');}
 assert.ok(hit(1,{blast:true}).lost>0,'warheads at the bow');assert.equal(hit(-1,{blast:true}).lost,0,'and at the stern');
});
test('a vehicle lost is the ship\'s own: the order of battle it came from, and a ship built from the same rows, keep theirs',()=>{
 const {w,u}=world('imperial'),rows=u.ground,was=J(rows),x=R.hatchKinds(u)[0].aboard;R.hatchDrop(u,'atat',4);assert.equal(R.hatchKinds(u)[0].aboard,x-4);assert.deepEqual(J(rows),was);R.hatchDrop(u,'atat',1);assert.equal(R.hatchKinds(u)[0].aboard,x-5);void w;
});
test('out of battle too they come up and go back, and a squadron shut out gets home',()=>{
 const {w,u,t,S}=world('procursator',{air:wing(X,1)});R.orderHatch(w,u.id,0,'atat',3);run(w,45);assert.equal(u.hatchGuns[0].n,3);const m=u.p.mouths[0];S[0].state='out';S[0].pos=C.add(u.pos,R.shipToWorld(u,C.add(m.p,C.mul(m.n,2000))));S[0].vel=[0,0,0];
 t.sys=null;t.dead=true;run(w,60);assert.equal(w.battles.size,0,'no battle');assert.equal(S[0].state,'return');const o=R.orderHatch(w,u.id,0,'atat',0);assert.equal(o.ok,true);run(w,o.t+1);assert.equal(u.hatchGuns,undefined);run(w,300);assert.equal(S[0].state,'docked');assert.equal(S[0].n,12);
 const p=R.orderHatch(w,u.id,0,'atat',2);assert.equal(p.ok,true);run(w,p.t+1);assert.equal(u.hatchGuns[0].n,2);assert.equal(u.hatchGuns[0].shot,null);
});
test('no ship docks over them: it takes another hangar or is told why, and they do not come up in a ship\'s way',()=>{
 const {w,u}=world('imperial'),small={id:'s',p:{len:60,width:18,height:16},pos:C.add(u.pos,C.bodyToWorld(u,C.add(u.p.mouths[0].in,[0,0,0]))),yaw:u.yaw};
 const before=C.dockState(u,small);assert.ok(before,'it fits');R.orderHatch(w,u.id,0,'atat',10);const after=C.dockState(u,small);if(after)assert.notEqual(C.dockBay(after.mouth),C.dockBay(u.p.mouths[0]));assert.equal(C.dockFilled(u,u.p.mouths[0]),true);
 {const {w,u,t}=world('imperial');t.side=u.side;t.carrier=u.id;t.status='carried';t.p={...t.p,len:60,width:18,height:16};R.orderHatch(w,u.id,0,'atat',10);assert.equal(R.launchCarried(w,u.id),0,'nor goes out through them');assert.equal(t.status,'carried');t.status='ready';t.pos=C.add(u.pos,[2000,0,0]);t.p.hyper=null;assert.equal(R.dockCheck(w,t.id,u.id).vehicles,true);}
 const q=world('imperial'),y=[...q.w.units.values()].find(z=>z!==q.u);y.side=q.u.side;y.order={type:'dock',target:q.u.id};q.u.dockLanes={0:y.id};assert.equal(R.orderHatch(q.w,q.u.id,0,'atat',2).why,R.HATCH_WHY.dock);
});
test('an opening wider than its deck, or beside its middle: they stand where the deck is behind it; a gun that turns all round has no dead side',()=>{
 const m={p:[0,0,0],n:[1,0,0],ax:[0,0,1],o:[128,40],d:40,bs:[80,40,60],in:[-40,0,20],r:1},dims=[27.4,10.72,22.72],b=C.hatchBay(m),{n}=C.hatchRoom(m,dims);assert.equal(b.span,60);near(b.mid,20*b.z[2],1e-9);assert.equal(n,4);
 for(let k=0;k<n;k++){const f=C.hatchFoot(b,dims,C.hatchSpot(b,dims[1],k),1);assert.ok(f[2]>=20-30-1e-6&&f[3]<=20+30+1e-6,`${f}`);assert.ok(f[0]>=-80&&f[1]<=0);}
 const g=[0,0,0,180,180,85,8,180],r=Math.PI/180;for(const a of [-20,-5,5,20])assert.ok(C.hatchLine(b,dims,b.mid,g,C.add(C.mul(b.n,Math.cos(a*r)),C.mul(b.z,Math.sin(a*r)))),`${a} degrees`);
 const up=[0,0,0,10,10,5,5,0,30],at=e=>C.hatchLine(b,dims,b.mid,up,[Math.cos(e*r),Math.sin(e*r),0]);assert.equal(at(0),null,'built to look 30 degrees up');
});
test('orders: what cannot be done says why, a change takes its time, and the troops that land take them along',()=>{
 const {w,u}=world('imperial',{veh:{atat:3}});assert.equal(R.orderHatch(w,u.id,1,'atat',1).why,R.HATCH_WHY.floor);assert.equal(R.orderHatch(w,u.id,0,'atst',1).why,R.HATCH_WHY.none);assert.equal(R.orderHatch(w,'nobody',0,'atat',1).ok,false);
 const o=R.orderHatch(w,u.id,0,'atat',99);assert.equal(o.n,3,'as many as are aboard');assert.equal(R.orderHatch(w,u.id,0,'atat',0).why,R.HATCH_WHY.busy);run(w,o.t+1);assert.equal(R.orderHatch(w,u.id,0,'atat',1).ok,true);run(w,45);assert.equal(u.hatchGuns[0].n,1);
 w.landings=[{done:false,units:[u.id]}];R.hatchMoves(w);assert.equal(u.hatchGuns,undefined);assert.equal(R.orderHatch(w,u.id,0,'atat',1).why,R.HATCH_WHY.landing);
});
test('the computer brings them up only on a ship with no fighters left, while enemy craft are near',()=>{
 for(const [air,far,want] of [[[],5000,true],[wing(TIE,1),5000,false],[[],60000,false]]){const {w,u,F}=world('imperial',{ai:true,air,foe:wing(X,1)});w.battles.set(u.sys,{log:[]});for(let i=0;i<8;i++){hang(w,u,F[0],0,far);R.aiHatch(w);w.time+=.25;}assert.equal(!!u.hatchGuns?.length,want,`${air.length} squadrons, foe at ${far} m`);if(want){run(w,60,()=>hang(w,u,F[0],0,far));assert.ok(u.hatchGuns[0].n>0);F[0].state='docked';run(w,90);assert.equal(u.hatchGuns,undefined,'back in once none is near');}}
});
test('a vehicle\'s model the renderer has dropped is asked for again',async()=>{
 const fs=require('node:fs'),vm=require('node:vm'),src=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),i=src.indexOf('function hatchModel('),cache=new Set();let asked=0,fail=false,now=0;
 const cx=vm.createContext({voy:{},console:{warn(){}},performance:{now:()=>now},view:{fleetCache:cache,loadFleet:k=>cache.add(k)},gsModel:async k=>{asked++;if(fail)throw Error('no');return {key:'gs:'+k,geometry:{}};}});vm.runInContext(src.slice(i,src.indexOf('\nfunction hatchPlaces',i))+';this.model=hatchModel;',cx);
 const settle=()=>new Promise(r=>setImmediate(r));assert.equal(cx.model('at_at'),null);assert.equal(cx.model('at_at'),null);await settle();assert.equal(asked,1);assert.equal(cx.model('at_at'),'gs:at_at');cache.clear();assert.equal(cx.model('at_at'),null);await settle();assert.equal(cx.model('at_at'),'gs:at_at');assert.equal(asked,2);
 cache.clear();fail=true;cx.model('at_at');await settle();cx.model('at_at');assert.equal(asked,3,'not at once after a failure');now=21000;fail=false;cx.model('at_at');await settle();assert.equal(cx.model('at_at'),'gs:at_at');
});
