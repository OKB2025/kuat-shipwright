// 2026-12-27 (user「案1で進める」, docs/air-attack-disable-2026-12-26.md) The fleet battles of the menu (missions, custom battles, the tutorial) run on the strategic map's
// engine (Rts) with shared Core projectile flight: the same lead on a ship under way, the same share of the main guns and the engines, and the same states told and shown.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error:console.error}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})',cx),plain=x=>JSON.parse(JSON.stringify(x)),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
const BTL=require('./helpers/bundled-craft.cjs').ywing/* BTL-A4: 4 torpedoes and 4 missiles a craft, no bombs. Its key changes with the calculation version (87, 2026-12-27). 2026-12-26 test code changed (#191): was the key itself, dsn1wp6j37_poxb4s, a hash of the design's figures, which the regenerated data changed */;
const gun=m=>m.k==='weapon'&&!m.pd,engine=m=>m.k==='engine',wreck=(u,f)=>u.p.modules.forEach((m,i)=>{if(f(m))u.mods[i]=0;});
// Wings of twelve against ships of side 1, aloft at `from`; no fire and no point defence, so only the flying and the letting go are seen.
function scene({ships=['imperial'],v=null,approach='bow',from=[-45000,0,0],wings=1,steady=false,sides=['rebel','empire']}={}){
 const designs=['dreadnaught',...new Set(ships)].map(k=>plain(D[k])),w=R.createWorld({mode:'test',sensors:false,region:'kuat',seed:13,designs,sides:sides.map(faction=>({faction,ai:false})),
  fleets:[[{design:'dreadnaught',air:Array.from({length:wings},(_,i)=>({craft:BTL,n:12,wingNo:i+1}))}],ships.map(design=>({design,air:[]}))]});
 const home=[...w.units.values()].find(u=>u.side===0),foes=[...w.units.values()].filter(u=>u.side===1),ws=[...w.wings.values()].filter(x=>x.side===0);home.pos=[-150000,0,-40000];
 foes.forEach((t,i)=>{t.sys=home.sys;w.groups.get(t.group).sys=home.sys;t.pos=[0,0,i*9000];t.yaw=v?Math.atan2(v[2],v[0]):0;t.velocity=v?[...v]:[0,0,0];});for(const u of [home,...foes])u.warp=u.jump=null;
 ws.forEach((x,k)=>{R.orderWing(w,x.id,{type:'strike',target:foes[0].id,approach});x.phase='go';for(const id of x.squads){const s=w.squads.get(id);s.state='out';s.ops=null;s.n=s.n0;s.slots=[...Array(s.n0).keys()];s.t=0;s.runs=0;s.ran=s.fired=false;s.laserGas=s.lifeSupport=null;s.pos=[from[0],from[1]+k*600,from[2]];s.h=C.norm(C.mul(from,-1));s.vel=C.mul(s.h,3000);s.launched=w.time;}});
 const hold=()=>{R.orderUnit(w,home.id,{type:'hold'});for(const t of foes)R.orderUnit(w,t.id,v?{type:'move',point:C.add(t.pos,C.mul(C.norm(v),3e5))}:{type:'hold'});for(const u of [home,...foes]){u.order.fire=false;u.order.autoPointDefense=false;}};
 const side=()=>{const a=R.APPROACH[approach],c=Math.cos(foes[0].yaw),q=Math.sin(foes[0].yaw);return [a[0]*c-a[2]*q,a[1],a[0]*q+a[2]*c];};
 const seen=new Map(),out={},run=secs=>{for(let i=0;i<4*secs;i++){if(i%20===0)hold();for(const s of w.squads.values())if(s.drive?.fuelState)s.drive.fuelState.capacityKnown=false;/* 2026-12-27 test code changed (docs/craft-friends-and-fuel-2026-12-27.md): the scene leaves out gas and life support (above), and now the fuel too. Its carrier stands 155 km off, and a wing after a ship at 1.2 km/s would turn back to it before it lets go */const at=foes.map(t=>[...t.pos]);R.tick(w,.25);if(steady)foes.forEach((t,k)=>{t.pos=C.add(at[k],C.mul(v,.25));t.velocity=[...v];});/* it keeps this speed, whatever its engines would do */for(const m of w.missiles)if(m.craft&&!seen.has(m)){if(!seen.size)out.first=Math.acos(Math.max(-1,Math.min(1,C.dot(C.norm(C.sub(m.pos,foes[0].pos)),side()))))*57.3;seen.set(m,m.n);}}let let_=0,hit=0;for(const [m,n] of seen){let_+=n;hit+=m.hit||0;}return {let_,hit};};
 return Object.assign(out,{w,home,foes,t:foes[0],wings:ws,run,seen});
}
// Before (f7b3f0de) the wing made for where the ship was: from most sides it never came within reach of one under way. The side ordered is the side it strikes from
// (off: degrees between that side and where the first round is let go), but for a ship that runs from it: nothing gets round to its bow in time.
const FROM={astern:[-45000,0,0],beam:[0,0,45000],ahead:[45000,0,0]};
for(const [v,approach,from,secs,off] of [[1200,'stern','astern',60,30],[1200,'stern','beam',90,45],[1200,'bow','beam',145,null],[1200,'above','astern',90,null],[1200,'bow','ahead',40,30],[400,'port','astern',120,60],[400,'stern','ahead',110,60],[60,'bow','beam',110,60],[60,'stern','ahead',110,60]])
 test(`a ship under way at ${v} m/s, sent in from its ${approach}, coming from ${from}`,()=>{
  const s=scene({v:[v,0,0],approach,from:FROM[from],steady:true}),r=s.run(secs);
  if (v===1200 && approach==='stern' && from==='beam') {
   const d=s.seen.keys().next().value?.aimRange;
   assert.ok(d>3000 && d<=C.ORDNANCE.cmsl.range, 'release distance in metres '+d);
  }
  assert.ok(r.let_>=40,'rounds let go '+r.let_);assert.ok(r.hit>=r.let_*.9,`${r.hit} of ${r.let_} meet the hull`);if(off!=null)assert.ok(s.first<=off,'let go '+Math.round(s.first)+' degrees off the side ordered');
 });
test('the second pass reaches the ship too, and the wing goes home once its rounds are gone',()=>{for(const [v,approach,from] of [[1200,'stern','beam'],[60,'stern','astern']]){const s=scene({v:[v,0,0],approach,from:FROM[from],steady:true}),r=s.run(182);assert.ok(r.let_>=90,v+' m/s: '+r.let_);assert.equal(s.wings[0].phase==='return'||s.wings[0].phase==='docked',true,s.wings[0].phase);}});
test('a strike broken off and ordered again takes the side ordered afresh',()=>{
 const s=scene({v:[800,0,0],approach:'stern',from:[21000,0,0],steady:true}),x=s.wings[0];s.run(2);R.orderWing(s.w,x.id,{type:'cap',point:C.add(s.t.pos,[60000,0,0]),radius:1});s.run(68);
 for(const id of x.squads){const q=s.w.squads.get(id);q.pos=C.add(s.t.pos,[24000,0,0]);q.h=[-1,0,0];q.vel=[-3000,0,0];q.ind=null;}R.orderWing(s.w,x.id,{type:'strike',target:s.t.id,approach:'stern'});s.run(100);assert.ok(s.first<=60,'let go '+Math.round(s.first)+' degrees off its stern');
});
test('no round is let go that the ship outruns',()=>{const s=scene({ships:['munificent'],v:[1700,0,0],approach:'stern'});const r=s.run(75);assert.ok(r.let_>0,'let go '+r.let_);for(const m of s.seen.keys())assert.ok(m.hit>0||m.n>0&&m.life>0,'a round is lost: '+JSON.stringify({n:m.n,life:m.life,hit:m.hit}));});
test('a strike on a ship at rest lets go as many as before',()=>{const r=scene({from:[45000,0,0]}).run(60);assert.ok(r.let_>=48,'let go '+r.let_);assert.ok(r.hit>=r.let_*.9);});
test('the squadrons on one ship take its main guns and its engines in turn, through the one rule both engines use',()=>{
 const s=scene({wings:2,from:[45000,0,0]});s.run(45);const by=Object.values(s.w.focus?.['0:'+s.t.id]?.by||{});assert.ok(by.includes('weapon')&&by.includes('engine'),JSON.stringify(by));const aims=new Set([...s.seen.keys()].map(m=>m.aim));assert.ok(aims.has('weapon')&&aims.has('engine'),[...aims].join());
 const F={};assert.equal(C.airFocus(F,'0:x','a',s.t,'sensor'),C.airFocus(F,'0:x','a',s.t,'sensor'),'a squadron keeps its share');
});
test('an aim the player chose stands',()=>{const s=scene({from:[45000,0,0]});R.orderWing(s.w,s.wings[0].id,{type:'strike',target:s.t.id,approach:'bow',aim:'bridge'});s.wings[0].phase='go';for(const id of s.wings[0].squads)s.w.squads.get(id).state='out';s.run(45);const aims=new Set([...s.seen.keys()].map(m=>m.aim));assert.deepEqual([...aims],['bridge']);});
test('主砲沈黙, 航行不能 and 無力化 are told once each in the log of the battle',()=>{
 const s=scene({ships:['imperial','imperial'],wings:0,from:[-45000,0,0]}),said=()=>[...s.w.battles.values()].flatMap(b=>b.log||[]).map(e=>e.text).filter(t=>/主砲沈黙|航行不能|無力化/.test(t));
 s.run(1);assert.deepEqual(said(),[]);s.t.mods=s.t.mods||s.t.p.modules.map(()=>1);wreck(s.t,gun);s.run(1);assert.equal(said().length,1);assert.match(said()[0],/：主砲沈黙$/);wreck(s.t,engine);s.run(1);assert.equal(said().length,2);assert.match(said()[1],/：無力化（主砲沈黙・航行不能）$/);s.run(2);assert.equal(said().length,2);assert.equal(C.outOfAction(s.t),false,'it is not 戦闘不能');
});
test('a wing left to itself leaves a ship already 無力化 for one that can still fight',()=>{
 const pick=dead=>{const s=scene({ships:['imperial','imperial'],sides:['empire','rebel']/* the rebels' own bombers wait for a ship whose shields are down */}),x=s.wings[0];if(dead){const n=s.foes[0];n.mods=n.mods||n.p.modules.map(()=>1);wreck(n,gun);wreck(n,engine);}R.orderWing(s.w,x.id,{type:'auto'});x.phase='on';x.auto=null;R.aiWing(s.w,x,s.home);return s.foes.findIndex(f=>f.id===x.auto?.target);};
 const first=pick(false);assert.ok(first>=0,'it strikes one');assert.equal(pick(true),1);
});
test('the screens of the menu battles show the states apart from 戦闘不能, in English too',()=>{
 assert.match(app,/const voyTagSuffix = .*C\.fleetLossText\(u\)\)/);assert.match(app,/lost = C\.fleetLossText\(u\)/);/* 2026-12-31 (docs/results-and-drill-2026-12-31.md) the result names each ship's state on its picture, and counts them */assert.match(app,/u\.dead \? '撃沈' : u\.captured \? '拿捕された' : u\.out \? '戦闘不能' : shipNeutral\(u\) \? '無力化' : ''/);
 const w=vm.createContext({navigator:{language:'en-US'}});for(const f of ['js/lang-en.js','js/i18n.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),w,{filename:f});const T=x=>{w.x=x;return vm.runInContext('KSI18n.t(x)',w);};
 for(const [ja,en] of [['（主砲沈黙）','(Guns silenced)'],['（航行不能）','(Adrift)'],['（無力化）','(Neutralized)'],['主砲沈黙 · 待機','Guns silenced · Standby'],['5 隻中 撃沈 1 · 戦闘不能 0 · 無力化 2 · 艦載機 10 / 24 機','Of 5 Ships: Destroyed 1 · Disabled 0 · Neutralized 2 · Craft 10 / 24']])assert.equal(T(ja),en);
});
