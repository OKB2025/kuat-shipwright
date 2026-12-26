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
 const at=openings('imperial','atat'),st=openings('imperial','atst',{atst:20});assert.deepEqual(at.map(o=>[o.room,o.why]),[[10,undefined],[0,'floor']],'ten AT-ATs of 10.7 m abreast in 128 m; none stands in a floor opening');assert.equal(st[0].room,16);
 assert.deepEqual(openings('dreadnaught','atat').map(o=>o.why),['tall']);assert.equal(openings('dreadnaught','atst',{atst:4})[0].room,4);assert.deepEqual(openings('recusant','atst',{atst:4}).map(o=>o.why),['tall','tall']);assert.equal(openings('procursator','atat')[0].room,3);
 const m={...world('procursator').u.p.mouths[0]};assert.equal(C.hatchRoom({...m,bs:[20,32,50]},[27.4,10.72,22.72]).why,'deep');assert.equal(C.hatchRoom({...m,o:[10,30]},[27.4,10.72,22.72]).why,'wide');
});
test('a gun fires as far as its own mount turns and the opening lets it, and sees less from farther back; the ship\'s own hull is in the way',()=>{
 const {u}=world('procursator'),m=R.builtMouths(u)[0],b=C.hatchBay(m),d=R.hatchDesign('atat'),g=d.guns[0].at[0],dir=(yaw,el)=>{const r=Math.PI/180,x=Math.cos(el*r);return C.add(C.add(C.mul(b.n,Math.cos(yaw*r)*x),C.mul(b.z,Math.sin(yaw*r)*x)),[0,Math.sin(el*r),0]);};
 const seen=set=>{let n=0;for(let y=-80;y<=80;y+=5)for(let e=-60;e<=60;e+=5)if(C.hatchLine(b,d.dims,0,g,dir(y,e),set))n++;return n;};
 assert.ok(C.hatchLine(b,d.dims,0,g,dir(0,0)));assert.equal(C.hatchLine(b,d.dims,0,g,dir(180,0)),null);assert.equal(C.hatchLine(b,d.dims,0,g,dir(g[4]+3,0)),null,'past its traverse');assert.ok(seen(C.hatchBack(b,d.dims,true))<seen(C.HATCH_GUN.lip));
 // it looks forward out of a recess under the hull: level is into the hull, down and ahead is clear
 const clear=(y,e)=>C.hatchClear(u.p,b,C.hatchLine(b,d.dims,0,g,dir(y,e)),dir(y,e),3000);assert.equal(clear(0,0),false);assert.equal(clear(0,-20),true);assert.equal(clear(0,-30),true);
});
test('vehicles and aircraft share the deck and the opening: fewer places, a slower way out over them, and all of it back when they are withdrawn',()=>{
 const {w,u,S}=world('imperial',{air:wing(TIE,6)});R.deckBoard(w,u);const all=R.deckParked(w,u).length,r0=R.mouthsOf(u)[0].r;assert.equal(all,72);
 const o=R.orderHatch(w,u.id,0,'atat',10);assert.equal(o.ok,true);assert.ok(o.below>0,'those in their way go below');assert.ok(o.t>=20+o.below/6);const left=R.deckParked(w,u);assert.equal(left.length,all-o.below);
 const V=u.hatchGuns[0],b=C.hatchBay(R.builtMouths(u)[0]),dims=R.hatchDesign('atat').dims,feet=Array.from({length:10},(_,k)=>C.hatchFoot(b,dims,C.hatchSpot(b,dims[1],k),C.HATCH_GUN.lip)),half=q=>{const c=R.CRAFT[q.craft].dims,along=(q.ax===0)!==!!q.turn;return along?[c[0]/2,c[1]/2]:[c[1]/2,c[0]/2];};
 const apart=()=>{for(const q of R.deckParked(w,u))for(const f of feet){const h=half(q);assert.ok(q.at[0]+h[0]<=f[0]+.1||q.at[0]-h[0]>=f[1]-.1||q.at[2]+h[1]<=f[2]+.1||q.at[2]-h[1]>=f[3]-.1,'no craft under a vehicle');}};apart();
 for(let i=0;i<10;i++)for(let j=0;j<i;j++)assert.ok(feet[i][2]>=feet[j][3]-.01||feet[i][3]<=feet[j][2]+.01,'nor one vehicle in another');
 const m=R.mouthsOf(u)[0];near(m.r/r0,R.hatchOpenings(u,'atat')[0].all===undefined?0:1-R.hatchOpenings(u,'atat')[0].all,1e-9,'the share of the launches');assert.ok(m.r<.6*r0&&m.r>.3*r0);assert.ok(m.o[1]>=9&&m.p[1]>R.builtMouths(u)[0].p[1],'a TIE passes over their backs');
 run(w,o.t+1);assert.equal(V.n,10);assert.equal(V.t,null);for(const g of w.wings.values())R.orderWing(w,g.id,{type:'auto'});run(w,240);assert.ok(S.every(s=>s.state==='out'&&s.n===12),'the wing goes out all the same');
 for(const g of w.wings.values())g.recall=true;run(w,400);assert.ok(S.every(s=>s.state==='docked'&&s.n===12),'and comes home: '+S.map(s=>s.state+s.n));apart();
 assert.equal(R.orderHatch(w,u.id,0,'atat',0).ok,true);run(w,60);assert.equal(u.hatchGuns,undefined);assert.equal(R.mouthsOf(u)[0].r,r0);run(w,30);assert.equal(R.deckParked(w,u).length,all);
});
test('where no craft has a way or a place left the hatch is shut to it: it waits, inside and out, until they are withdrawn; by another hatch it goes; set back they leave the opening free',()=>{
 const {w,u,S}=world('procursator',{air:wing(X,1)}),m=u.p.mouths[0],open=()=>{u.hatchOpen=1;u.hatchOpenById={[m.hatchId]:1};};R.deckBoard(w,u);const o=R.orderHatch(w,u.id,0,'atat',3);assert.equal(o.ok,true);run(w,o.t+1);assert.equal(R.deckParked(w,u).length,0,'three AT-ATs fill the deck');
 open();assert.equal(R.launchSquad(w,u,S[0],1),false);assert.equal(S[0].wait,'hatch');assert.equal(S[0].lift??null,null);
 S[0].state='return';S[0].pos=C.add(u.pos,R.shipToWorld(u,C.add(m.p,C.mul(m.n,R.RULES.gateD))));S[0].vel=[0,0,0];for(let i=0;i<20;i++){open();R.squadHome(w,S[0],u,1,1);w.time++;}assert.equal(S[0].ops?.k,'hold','outside at the gate');assert.equal(S[0].n,12);
 assert.equal(R.orderHatch(w,u.id,0,'atat',0).ok,true);let t=0;while(S[0].state!=='docked'&&t++<900){open();R.hatchGunTick(w,u.sys,[u],new Map(),1);R.squadHome(w,S[0],u,1,1);w.time++;}assert.equal(u.hatchGuns,undefined);assert.equal(S[0].state,'docked');
 {const {w,u,S}=world('imperial',{air:wing(X,2),veh:{atat:20}});R.orderHatch(w,u.id,0,'atat',10);run(w,60);for(const g of w.wings.values())R.orderWing(w,g.id,{type:'auto'});run(w,200);assert.ok(S.every(s=>s.state==='out'),S.map(s=>s.state+s.wait).join());}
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
 vm.runInContext(cut('const HATCH_HOLD','function voyFoeCard(')+cut('function hatchPlaces(','function hatchDraw(')+';this.html=voyHatchHTML;this.places=hatchPlaces;',cx);
 const words=h=>h.split(/<[^>]*>/).map(v=>v.trim()).filter(v=>v&&v!=='·'),en=h=>{for(const x of words(h))assert.doesNotMatch(cx.KSI18n.t(x),/[\u3040-\u30ff\u3400-\u9fff]/,x+' => '+cx.KSI18n.t(x));};
 const a=cx.html(u);assert.match(a,/ハッチ 1（前向き）に 10 両まで/);assert.match(a,/発着の速さ 46%/);assert.match(a,new RegExp(`data-vhatch="${u.id}:0:10:0:atat"`));assert.match(a,/奥に展開/);en(a);
 const o=R.orderHatch(w,u.id,0,'atat',10);en(cx.html(u));assert.match(cx.html(u),/展開中/);run(w,o.t+1);const b=cx.html(u);assert.match(b,/撤収/);assert.match(b,/目標を待っています/);en(b);
 const q=cx.places(u,u.hatchGuns[0],w.time),bay=C.hatchBay(R.builtMouths(u)[0]),dims=R.hatchDesign('atat').dims;assert.equal(q.list.length,10);q.list.forEach((v,k)=>{const f=C.hatchFoot(bay,dims,C.hatchSpot(bay,dims[1],k),C.HATCH_GUN.lip);near(v.p[0],(f[0]+f[1])/2,.01);near(v.p[2],(f[2]+f[3])/2,.01);near(v.p[1]-dims[2]/2,bay.floor,.01,'on the floor');});
 const none=world('dreadnaught',{veh:{atat:1}});voy.w=none.w;assert.match(cx.html(none.u),/高さが入りません/);en(cx.html(none.u));
});
test('against a ship they do no more than their own bolts: next to nothing',()=>{
 const {w,u,t}=world('procursator');R.orderHatch(w,u.id,0,'atat',3);run(w,45);const at=()=>{t.pos=C.add(u.pos,R.shipToWorld(u,[2600,0,0]));t.velocity=[0,0,0];};run(w,20,at);const e=u.hatchGuns[0];assert.ok(e.tt>0,'they fire at it');const perS=e.tt/20,own=3*R.hatchDesign('atat').guns.reduce((n,g)=>n+g.n*g.kt/g.cycle,0)/C.KT_PER_TT;assert.ok(perS<=own*R.RULES.damage+1e-15,`${perS} TT/s of ${own}`);
});
test('one lost in the hatch is lost to its regiment, and fire on another side, or on a shield that holds, does not reach them',()=>{
 const inc=(u,over)=>({gun:0,ion:0,hull:.01,direct:0,shotN:4000,blasts:[],face:[0,0,0,0,0,0].map((_,i)=>i===0?.01:0),...over}),hit=(over,field)=>{const {w,u}=world('imperial');R.orderHatch(w,u.id,0,'atat',10);run(w,45);const e=u.hatchGuns[0];e.open=true;u.shield=field?1:0;const n=e.n;for(let i=0;i<40&&u.hatchGuns;i++)R.hatchStruck(w,u.sys,[{u,was:1,field:u.shield>0,rounds:0,tt:0,blasts:0,face:[1,0,0,0,0,0],sum:()=>1,...over}]);return {lost:n-(u.hatchGuns?.[0]?.n||0),aboard:R.hatchKinds(u)[0]?.aboard||0};};
 const a=hit({rounds:400,tt:1},false);assert.ok(a.lost>0);assert.equal(a.aboard,20-a.lost);assert.equal(hit({rounds:400,tt:1,face:[0,1,0,0,0,0]},false).lost,0,'astern');assert.equal(hit({rounds:400,tt:1},true).lost,0,'the shield holds');void inc;
});
test('orders: what cannot be done says why, a change takes its time, and the troops that land take them along',()=>{
 const {w,u}=world('imperial',{veh:{atat:3}});assert.equal(R.orderHatch(w,u.id,1,'atat',1).why,R.HATCH_WHY.floor);assert.equal(R.orderHatch(w,u.id,0,'atst',1).why,R.HATCH_WHY.none);assert.equal(R.orderHatch(w,'nobody',0,'atat',1).ok,false);
 const o=R.orderHatch(w,u.id,0,'atat',99);assert.equal(o.n,3,'as many as are aboard');assert.equal(R.orderHatch(w,u.id,0,'atat',0).why,R.HATCH_WHY.busy);run(w,o.t+1);assert.equal(R.orderHatch(w,u.id,0,'atat',1).ok,true);run(w,45);assert.equal(u.hatchGuns[0].n,1);
 w.landings=[{done:false,units:[u.id]}];R.hatchGunTick(w,u.sys,[u],new Map(),.25);assert.equal(u.hatchGuns,undefined);assert.equal(R.orderHatch(w,u.id,0,'atat',1).why,R.HATCH_WHY.landing);
});
test('the computer brings them up only on a ship with no fighters left, while enemy craft are near',()=>{
 for(const [air,far,want] of [[[],5000,true],[wing(TIE,1),5000,false],[[],60000,false]]){const {w,u,F}=world('imperial',{ai:true,air,foe:wing(X,1)});for(let i=0;i<8;i++){hang(w,u,F[0],0,far);R.aiHatch(w,u.sys);w.time+=.25;}assert.equal(!!u.hatchGuns?.length,want,`${air.length} squadrons, foe at ${far} m`);}
});
