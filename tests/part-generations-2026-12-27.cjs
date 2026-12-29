'use strict';
// 2026-12-27 (user「各装備の設置画面で世代を選べるようにしたい。最初に作るときに世代を選びそこからパーツごとに動かせる(1番高い世代に船の世代が合わせられる) コストや人員数、エネルギー消費率が異なる」;
// docs/part-generations-2026-12-27.md): the generation of a part (techGen): what it changes and what it leaves, saving, the ship's own, both kinds of battle, the screens and the English texts.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{loadGas}=require('./helpers/store-gas.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),app=read('js/app.js'),plain=v=>JSON.parse(JSON.stringify(v));
const x=vm.createContext({console,structuredClone,performance});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(read(f),x,{filename:f});const {C,R}=vm.runInContext('({C:Core,R:Rts})',x);
// A plain ship with one of each kind of part, small enough to be worked out in a second.
const mk=()=>{const s=C.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'Generations'),at=(id,k,c,d)=>({id,k,c,d});s.parts=[at(1,'gen',[200,40,0],30),at(2,'fuel',[200,40,35],12),at(3,'shield',[150,40,0],14),at(4,'hyper',[110,40,0],20),at(5,'command',[60,40,0],14),at(6,'firecontrol',[60,40,30],12),at(7,'sensor',[60,40,-30],10),at(8,'habitat',[110,40,35],20),at(10,'hdis',[200,40,-38],20)];
 s.fits=[20,21].map((id,i)=>({id,k:'triple40',p:[100+60*i,80,0],a:2,ped:0,base:0,low:0,float:false}));s.nextId=30;assert.ok(C.placePart(s,'engine',[285,40,0],20,{dir:[1,0,0]}));assert.ok(C.placePart(s,'struct',[30,40,0],[8,8,8],{allowOverlap:true}));C.enableSurfaceMode(s,true,{report:false})/* as the app starts a design */;loadGas(C,s,300);return s;};
const rel=(a,b,e=1e-9,label='')=>assert.ok(Math.abs(a-b)<=e*Math.max(1e-30,Math.abs(b)),`${label} ${a} is not ${b}`);
const carriers=s=>[...s.parts.filter(p=>C.techGenCarrier('parts',p)),...s.fits.filter(f=>C.techGenCarrier('fits',f))];
const cache={},at=(key,g)=>{const id=key+g;if(cache[id])return cache[id];const s=mk();if(g){for(const q of carriers(s))q.techGen=g;s.techGen=g;}const S=C.computeStats(s);return cache[id]={s,S,p:plain(C.fleetProfile(S,key,s))};};
const KEY='plain';
const same=(a,b)=>{assert.deepEqual(Object.keys(a).sort(),Object.keys(b).sort());const walk=(p,q,at)=>{if(typeof p==='number'&&typeof q==='number'){if(p!==q)rel(p,q,1e-9,at);return;}if(p&&q&&typeof p==='object'&&typeof q==='object'){for(const k of new Set([...Object.keys(p),...Object.keys(q)]))if(!['driveProfileId','driveProfile','generation','techGen'].includes(k))walk(p[k],q[k],at+'.'+k);return;}assert.equal(p,q,at);};walk(a,b,'');};

test('a design with no generation written is of generation 4, and is saved as it was',()=>{/* 2026-12-28 (expectations changed, user「等級「なし」はなくして」, docs/no-unset-generation-2026-12-28.md): what has none written counts as generation 4, hands included */
 const a=at(KEY,0),b=at(KEY,4);assert.equal(a.S.generation,4);assert.equal(a.p.generation,4);assert.ok(!JSON.stringify(C.serialize(a.s)).includes('techGen'));
 for(const k of ['mass','accelG','jumpChargeJ','reactantEfficiency','weaponWasteFrac','crew','cost'])rel(b.S[k],a.S[k],1e-9,k);assert.equal(b.S.genPowerK,undefined);assert.equal(a.S.shieldInputK,undefined);same(a.p,b.p);
 const o=at(KEY,1);assert.ok(o.S.crew>1.1*a.S.crew,'the first generation has more hands');
});
test('every part and fit counts as one of the six: a wrong or missing one as 4, an engine with the old drive as 1, a structure as none',()=>{
 for(const q of [{k:'gen'},{k:'gen',techGen:0},{k:'gen',techGen:9},{k:'gen',techGen:'3'},{k:'htl'},{},undefined])assert.equal(C.techGenOf(q),4);assert.equal(C.techGenOf({k:'engine',driveProfileId:'old'}),1);assert.equal(C.techGenOf({k:'engine',driveProfileId:'old',techGen:3}),3);assert.equal(C.techGenGiven({k:'gen'}),0);
 for(const w of ['cost','crew','power'])assert.equal(C.techGenK({k:'struct'},w),1);
});

test('the table: six generations; newer costs more and takes fewer hands and no more energy; the fourth is 1',()=>{
 assert.deepEqual(plain(C.TECH_GENS.map(g=>g.id)),[1,2,3,4,5,6]);assert.equal(Object.keys(C.TECH_FACTORS).length,6);
 for(const [k,f]of Object.entries(C.TECH_FACTORS)){for(const w of ['cost','crew','power']){assert.equal(f[w].length,6);assert.equal(f[w][w==='crew'?0:3],1,k);}for(let i=1;i<6;i++){assert.ok(f.cost[i]>f.cost[i-1]);assert.ok(f.crew[i]<f.crew[i-1]||k==='control'/* a share of the others */);assert.ok(f.power[i]<=f.power[i-1]);}}
 assert.ok(C.TECH_FACTORS.guns.power.every(k=>k>=.97),'a gun puts 97 % of its input into the bolt');assert.ok(C.TECH_FACTORS.reactor.power.every(k=>k>=1),'a reactor burns all of its fuel');
 for(const bad of [0,7,1.5,'3',null,undefined])assert.equal(C.techGenValid(bad),false);
});

test('price, crew and energy go with the generation; mass, output, shield and the shot do not',()=>{
 const a=at(KEY,0).S,o=at(KEY,1).S,n=at(KEY,6).S;assert.ok(n.crew<at(KEY,4).S.crew&&at(KEY,4).S.crew<o.crew);
 for(const k of ['mass','reactorOutput','shieldCapacity','allGunVolleyTT','Vgen','Vsh'])if(Number.isFinite(a[k]))for(const q of [o,n])rel(q[k],a[k],1e-9,k);
 assert.ok(o.draw.weapons>a.draw.weapons&&n.draw.weapons<a.draw.weapons);const H=C.TECH_FACTORS.field.power;if(a.Vhyp>0){rel(o.draw.jump/a.draw.jump,H[0],1e-9,'jump');rel(n.draw.jump/a.draw.jump,H[5],1e-9,'jump');}
 rel(at(KEY,1).p.accel/at(KEY,0).p.accel,.7,.02,'an engine of the first gives 0.7 of the thrust for its power');
 assert.ok(o.reactantEfficiency<a.reactantEfficiency);rel(n.reactantEfficiency,a.reactantEfficiency,1e-12);
});

test('one part: its own price and hands only',()=>{
 const s=mk(),g=s.parts.find(p=>p.k==='gen'),V=C.partVolume(g),c0=C.partBuildCost(g,V,s),f=s.fits.find(q=>C.FITS[q.k].cat==='w'&&!C.FITS[q.k].craft&&C.fitSpec(q).power>0),d0=C.fitSpec(f),w0=C.weaponWasteFrac(d0);
 g.techGen=6;rel(C.partBuildCost(g,V,s)/c0,1.5);f.techGen=1;const d1=C.fitSpec(f);rel(d1.power/d0.power,1.3);assert.equal(d1.tt,d0.tt);assert.equal(d1.aa,d0.aa);rel(d1.mass,d0.mass);
 // The bolt is the same: what the older gun takes on top of it is heat.
 rel(d1.power*(1-C.weaponWasteFrac(d1)),d0.power*(1-w0));f.techGen=6;const d6=C.fitSpec(f);assert.ok(C.weaponWasteFrac(d6)>=0&&C.weaponWasteFrac(d6)<w0);rel(d6.power*(1-C.weaponWasteFrac(d6)),d0.power*(1-w0));
});

test('the projectors of a planet\'s shield are machines like it: a generation changes their energy and hands; several share the draw, each by its own',()=>{
 const F=C.TECH_FACTORS.field,put=(k,gs)=>({parts:gs.map((g,i)=>({id:i+1,k,c:[0,0,0],d:20,room:[20,20,20],...(g?{techGen:g}:{})})),fits:[]});
 for(const [k,W] of [['gateProj',C.GATE.gateW],['planetProj',C.GATE.planetW]]){assert.equal(C.techGenKind({k}),'field');assert.deepEqual(plain(C.techGenUses(put(k,[0]).parts[0])),{crew:true,power:true});
  assert.equal(C.gatePowerW(put(k,[0,0,0])),W,'without one the draw is what it was');rel(C.gatePowerW(put(k,[1])),W*F.power[0]);const two=put(k,[1,6]);rel(C.gatePowerW(two),W*(F.power[0]+F.power[5])/2);rel(two.parts.reduce((n,p)=>n+C.gateDeviceW(two,p),0),C.gatePowerW(two));
  const a=put(k,[0]),b=put(k,[6]);rel(C.designPartCrew(b,b.parts[0],false)/C.designPartCrew(a,a.parts[0],false),F.crew[5]/F.crew[3]);}
 assert.equal(C.techGenKind({k:'gateControl'}),'control');assert.deepEqual(plain(C.techGenUses({id:1,k:'mooring',c:[0,0,0],d:20})),{crew:true,power:false});
});
test('a gravity well projector is a machine like the shield: a generation changes its energy, its price and its hands, not its reach',()=>{
 for(const k of ['gravityWell','gravityWellNew']){const p={id:1,k,c:[0,0,0],d:20},own={parts:[p],fits:[]};assert.equal(C.techGenKind(p),'field');assert.deepEqual(plain(C.techGenUses(p)),{crew:true,power:true});
  for(const g of [1,6]){const q={...p,techGen:g},F=C.TECH_FACTORS.field;rel(C.gravityWellPowerW(q)/C.gravityWellPowerW(p),F.power[g-1]);rel(C.designPartCrew(own,q,false)/C.designPartCrew(own,p,false),F.crew[g-1]/F.crew[3]);assert.equal(C.gravityWellFigures({parts:[q]}).radiusM,C.gravityWellFigures(own).radiusM);}}
});

test('the ship\'s generation is the newest aboard, and the design\'s own while it is empty',()=>{
 const s=mk(),q=carriers(s);assert.equal(C.shipGeneration(s),4);for(const x of q)x.techGen=2;assert.equal(C.shipGeneration(s),2);q[3].techGen=5;assert.equal(C.shipGeneration(s),5);delete q[3].techGen;assert.equal(C.shipGeneration(s),4,'one with none written is of the fourth');q[3].techGen=2;
 s.techGen=6;assert.equal(C.shipGeneration(s),2,'what new parts start with is not yet aboard');assert.equal(C.shipGeneration({parts:[],fits:[],techGen:3}),3);
 const beam=s.parts.find(p=>p.k==='struct');beam.techGen=6;assert.equal(C.shipGeneration(s),2);
});

test('saved and loaded; what is no generation, or stands on a structure, is dropped',()=>{
 const s=mk(),q=carriers(s);s.techGen=5;q[0].techGen=1;const fit=s.fits[0];fit.techGen=6;const back=C.deserialize(plain(C.serialize(s))),find=id=>back.parts.find(p=>p.id===id)||back.fits.find(f=>f.id===id);
 assert.equal(back.techGen,5);assert.equal(find(q[0].id).techGen,1);assert.equal(find(fit.id).techGen,6);assert.equal(carriers(back).filter(p=>p.techGen).length,2);
 const j=plain(C.serialize(s));j.techGen=9;j.parts.find(p=>p.id===q[0].id).techGen='2';j.fits.find(f=>f.id===fit.id).techGen=2.5;const st=j.parts.find(p=>!C.techGenCarrier('parts',p));if(st)st.techGen=3;const t=C.deserialize(j);assert.ok(!JSON.stringify(C.serialize(t)).includes('techGen'));
});

test('an engine of a generation takes that generation\'s drive, and its own again without one',()=>{
 const s=mk(),e=s.parts.find(p=>p.k==='engine'),a=C.resolveEngineSpec(e,s);for(const g of [1,2,3,4,5,6]){e.techGen=g;const b=C.resolveEngineSpec(e,s);rel(b.wattsPerNewton/a.wattsPerNewton,C.TECH_FACTORS.drive.power[g-1]);rel(b.ratedInputW,a.ratedInputW);}
 delete e.techGen;rel(C.resolveEngineSpec(e,s).wattsPerNewton,a.wattsPerNewton);
});

// The same ship at two generations against a foe that does not break, in the battle of the PV kit (Core.fleetTick) and in the menu's (Rts).
const fight=(g,menu,secs=200)=>{const p=at(KEY,g).p,cp=()=>plain(p),foe=()=>{const q=cp();q.shieldBuffer*=1e6;q.D*=1e6;delete q.shieldDissipationW;return q;};let a,b,step;
 if(!menu){a=C.fleetUnit('a','a',cp(),0);b=C.fleetUnit('b','b',foe(),1);const B=C.fleetBattle([a,b],true);B.seed=7;step=()=>C.fleetTick(B,.25);}
 else{const design=(key,q)=>({key,name:key,p:q,info:{mass:1000,capital:false,sensor:1}}),w=R.createWorld({region:'kuat',seed:17,sensors:false,designs:[design('own',cp()),design('foe',foe())],sides:['cis','empire'].map(faction=>({faction,ai:false})),fleets:['own','foe'].map(d=>[{design:d,air:[],ground:[],troops:0}])});
  [a,b]=[...w.units.values()].sort((m,n)=>m.side-n.side);for(const q of w.groups.values()){q.sys=a.sys;q.inbound=null;q.order={type:'hold'};}b.sys=a.sys;const keep=structuredClone({hp:b.hp,sec:b.sec,secLost:b.secLost,mods:b.mods,armor:b.armor,crew:b.crew,fire:b.fire});step=()=>{R.tick(w,.25);w.result=null;Object.assign(b,structuredClone(keep));delete b.out;};}
 a.pos=[0,0,0];b.pos=[5000,0,0];b.yaw=Math.PI/2;a.yaw=0;for(const u of [a,b]){u.velocity=[0,0,0];u.order={...u.order,type:'hold'};}b.order.fire=false;let fired=0,input=0;for(let i=0;i<secs*4;i++){a.shield=a.shieldMax;b.shield=b.shieldMax;step();fired+=a.gunFiredTT||0;input+=(a.pw?.wpn||0)*.25/C.TT;}return {fired,input,stored:p.wCap-a.energy,crew:a.crew};};
test('in both kinds of battle an older ship\'s guns take more for what they fire, and no more than that; a newer one sails with fewer hands',()=>{
 for(const menu of [false,true]){const a=fight(0,menu),o=fight(1,menu),each=q=>q.input/Math.max(1e-9,q.fired-q.stored);assert.ok(a.fired>0&&a.input>0,JSON.stringify(a));rel(each(o)/each(a),1.3,.02,menu?'menu':'kit');assert.ok(o.fired<=a.fired*1.001);const full=q=>q.fired-q.stored;assert.ok(full(o)*1.3>.97*full(a)*Math.min(1,o.input/a.input),'the same power gives 1/1.3 of the fire');assert.ok(fight(6,menu,1).crew<a.crew);}
});
test('a refill of the field takes the generation\'s input and gives the same field',()=>{
 const o=at(KEY,1),a=at(KEY,0);if(!(a.S.Vsh>0))return;rel(o.S.shieldInputK,C.TECH_FACTORS.field.power[0]);rel(o.p.shieldInputK,o.S.shieldInputK,1e-6);assert.equal(o.p.shieldBuffer,a.p.shieldBuffer);
});

test('a mirrored twin and a part placed with a generation have it',()=>{
 const s=mk(),p=C.placePart(s,'sensor',[250,40,25],6,{techGen:5,allowOverlap:true},true);assert.ok(p);assert.equal(p.techGen,5);const twin=s.parts.find(q=>q.id===p.tw);if(twin)assert.equal(twin.techGen,5);assert.equal(C.shipGeneration(s),5);
});

test('an automated part keeps its hands; one that has none, or draws nothing, says so',()=>{
 const s=mk(),g=s.parts.find(p=>p.k==='gen'),n=()=>C.computeStats(s).crewParts[g.id];const auto=(g.crewProfile='automated',n());g.techGen=6;rel(n(),auto);delete g.crewProfile;const six=n();delete g.techGen;rel(six/n(),.47/.63,.01);
 const use=x=>plain(C.techGenUses(x));assert.deepEqual(use({k:'gen'}),{crew:true,power:true});assert.deepEqual(use({k:'gen',crewProfile:'automated'}),{crew:false,power:true});assert.deepEqual(use({k:'command'}).crew,false);assert.deepEqual(use({k:'triple40'}),{crew:true,power:true});assert.equal(use({k:'claser'}).crew,false);assert.equal(use({k:'cargo'}).power,false);assert.equal(use({k:'shipMsl'}).crew,true);assert.equal(use({k:'engine',id:3,machineryId:9}).power,false);
});
test('a turret of any generation is the same turret: the extra input is heat of its feed',()=>{
 const f={k:'triple40'},h=g=>C.turretHeatMount(C.fitSpec({...f,techGen:g})).heat,a=C.turretHeatMount(C.fitSpec(f)).heat;for(const g of [1,2,3,5,6]){rel(h(g).v,a.v);rel(h(g).w0,a.w0);const k=C.TECH_FACTORS.guns.power[g-1];for(const loss of [a.w0,.2,.5]){const q=C.gunGenHeat({heat:h(g)},loss);rel(q.turret+q.ship+(1-loss)/k,1);assert.ok(q.turret>=0&&q.ship>=0);}}
 assert.equal(h(4).genK,undefined);
});
test('a superweapon of an older generation takes longer to charge from the same reactor',()=>{
 const s=mk();s.parts.push({id:40,k:'sbeam',c:[240,40,-20],d:20,dir:[1,0,0]});const w=g=>{const p=s.parts.find(q=>q.id===40);if(g)p.techGen=g;else delete p.techGen;return C.computeStats(s).superweapons[0];},a=w(0);assert.ok(a.chargeT>0&&Number.isFinite(a.chargeT));rel(w(1).efficiency*1.3,a.efficiency);assert.ok(w(1).chargeT*w(1).chargeW>1.25*a.chargeT*a.chargeW);rel(w(4).chargeT,a.chargeT);assert.equal(w(0).wasteFrac,undefined);rel(w(1).wasteFrac,1-w(1).efficiency);rel(C.swWasteFrac(w(1)),1-a.efficiency/1.3);assert.equal(C.swWasteFrac(w(0)),C.HEAT.waste.sw);
});
test('a craft carries it to the strategic map: its guns, its field, and the composite beam as strong as ever',()=>{
 const s=C.deserialize(JSON.parse(require('node:zlib').gunzipSync(fs.readFileSync(path.join(root,'assets/source/examples/blade_wing.json.gz'))))),of=g=>{for(const q of [...s.parts.filter(p=>C.techGenCarrier('parts',p)),...s.fits.filter(f=>C.techGenCarrier('fits',f))])if(g)q.techGen=g;else delete q.techGen;const S=C.computeStats(s);return {S,p:plain(C.craftPowerProfile(s,S)),beam:C.compositeBeam(s,S)};},a=of(0),o=of(1);
 assert.equal(a.p.genPowerK,undefined);assert.equal(a.p.shieldInputK,undefined);rel(o.p.genPowerK,1.3);rel(o.p.shieldInputK,1.35);assert.equal(of(6).S.crew,a.S.crew,'its hands are its seats');rel(C.weaponInputFactor(o.p)/C.weaponInputFactor(a.p),1.3);rel(1-o.p.weaponWaste,(1-C.HEAT.waste.weapon)/1.3);assert.equal(o.beam.burnTT,a.beam.burnTT);
 const c=C.cleanCraftPowerProfile(plain(o.p));rel(c.genPowerK,1.3);rel(c.shieldInputK,1.35);
});
test('gun rows keep theirs through a load and a change of the hull; new ones take the design\'s; an exchanged part keeps it',()=>{
 const s=mk();s.techGen=2;const r=C.configureTrenchArmament(s,{hostId:'hull',newTrench:{side:'both',from:.1,to:.9,level:.5,height:20,depth:20,mode:'split'},counts:[{kind:'pd',count:20}]});assert.equal(r.ok,true,r.error);const rows=q=>plain(q.fits.filter(C.isTrenchBatteryGroup).map(f=>f.techGen??0));assert.deepEqual(rows(s),[2,2]);
 for(const f of s.fits)if(C.isTrenchBatteryGroup(f))f.techGen=6;const t=C.deserialize(plain(C.serialize(s)));C.syncTrenchArmament(t);assert.deepEqual(rows(t),[6,6]);t.hull.L+=10;C.syncTrenchArmament(t);assert.deepEqual(rows(t),[6,6]);
 for(const f of t.fits)if(C.isTrenchBatteryGroup(f))delete f.techGen;const u=C.deserialize(plain(C.serialize(t)));C.syncTrenchArmament(u);assert.deepEqual(rows(u),[0,0],'none stays none');
 const v=mk();v.techGen=2;assert.equal(C.configureTrenchArmament(v,{hostId:'hull',techGen:5,newTrench:{side:'both',from:.1,to:.9,level:.5,height:20,depth:20,mode:'split'},counts:[{kind:'pd',count:20}]}).ok,true);assert.deepEqual(rows(v),[5,5],'the pick for new parts holds for rows');
 const p=s.parts.find(q=>q.k==='shield');p.techGen=6;const made=C.replacePart(s,p,'sensor',false);assert.equal((made||s.parts.find(q=>q.id===p.id)).techGen,6);
});

test('in the trial a gun of any generation fires the same shot',()=>{
 const from=app.indexOf('function trialShotEnergyTT(t){'),y=vm.createContext({C,TT_J:C.TT});vm.runInContext(app.slice(from,app.indexOf('\n}',from)+2),y);
 for(const k of ['triple40','stl'])for(const g of [0,1,6]){const d=C.fitSpec({k,...(g?{techGen:g}:{})});rel(y.trialShotEnergyTT({k,power:d.power,genPowerK:d.genPowerK,rule:d.gunRule,cycle:d.cycle,charge:1,barrels:d.barrels}),d.tt||d.ion,1e-6,k+g);}
 assert.equal([...read('js/gfx.js').matchAll(/power:d\.power\|\|0,/g)].length,[...read('js/gfx.js').matchAll(/genPowerK:d\.genPowerK/g)].length);
});

// ---- the screens ----
const ui=(ship,{template,sel}={})=>{const from=app.indexOf('const techGenName = '),to=app.indexOf('function fitDetailHTML(f) {'),calls=[],y=vm.createContext({C,ship,S:null,T:q=>q,num:q=>String(q),esc:q=>String(q).replace(/[&<>"]/g,''),st:{sel,mirror:true},designPartDefinition:()=>({k:'gen'}),fitLinks:()=>[],activeTemplate:()=>template||null,selItem:()=>sel?.item||null,mutate:(label,fn)=>{calls.push(label);fn();},editSel:fn=>fn(sel.item),renderPanel:()=>calls.push('draw')});
 vm.runInContext(app.slice(from,to)+';globalThis.U={techGenRowHTML,techGenHTML,techGenShipHTML,techGenSet,techGenFresh,techGenNew,techGenLine,techGenName}',y);return {U:y.U,st:y.st,calls};};
const on=h=>[...h.matchAll(/data-tech-gen="([a-z]+)" data-tech-gen-n="(\d)"[^>]*aria-pressed="true"/g)].map(m=>m[1]+m[2]);
test('the placing panel: a new part starts with the design\'s, another may be picked for the parts to come, a placed one is changed by itself',()=>{
 const s={parts:[{id:1,k:'gen'},{id:2,k:'shield',techGen:5}],fits:[{id:3,k:'htl'}],techGen:3},{U,st,calls}=ui(s,{sel:{list:'parts'}});
 const h0=U.techGenHTML('parts',{k:'gen'},true);assert.deepEqual(on(h0),['new3']);assert.equal(U.techGenFresh('parts',{k:'gen'}).techGen,3);U.techGenSet('new',6);assert.equal(U.techGenFresh('fits',{k:'htl'}).techGen,6);assert.equal(s.techGen,3);U.techGenSet('new',0);assert.equal(U.techGenFresh('fits',{k:'htl',techGen:2}).techGen,6,'none cannot be picked');assert.ok(!h0.includes('なし')&&!h0.includes('data-tech-gen-n="0"'));
 st.sel.item=s.parts[1];const h=U.techGenHTML('parts',s.parts[1],false);assert.deepEqual(on(h),['edit5']);for(const t of ['第5世代 ギャラクティック・シビル・ウォー','+20%','−11%','−5%'])assert.ok(h.includes(t),t);U.techGenSet('edit',1);assert.equal(s.parts[1].techGen,1);U.techGenSet('edit',0);U.techGenSet('edit',9);assert.equal(s.parts[1].techGen,1);
 assert.equal(U.techGenHTML('parts',{k:'box'},true),'');assert.ok(calls.includes('世代を変える'));
});
test('the list of what is aboard: the ship\'s generation, the counts, and one switch for them all',()=>{
 const s={parts:[{id:1,k:'gen'},{id:2,k:'shield',techGen:5}],fits:[{id:3,k:'htl',techGen:5}],techGen:3},{U}=ui(s),h=U.techGenShipHTML();assert.ok(h.includes('第5世代 ギャラクティック・シビル・ウォー'));assert.ok(h.includes('第4世代 1 個 · 第5世代 2 個'));assert.ok(!h.includes('なし'));assert.deepEqual(on(h),['base3']);
 U.techGenSet('all',2);assert.deepEqual([s.techGen,...s.parts,...s.fits].map(q=>q.techGen??q),[2,2,2,2]);assert.deepEqual(on(U.techGenShipHTML()),['base2','all2']);U.techGenSet('new',6);U.techGenSet('all',2);assert.equal(U.techGenNew(),2,'the switch for all takes the place of an earlier pick');U.techGenSet('all',0);assert.deepEqual([s.techGen,...s.parts,...s.fits].map(q=>q.techGen??q),[2,2,2,2],'none cannot be picked');
});
test('a gun row has its own switch, and says so when its guns differ; a mirrored pair changes together and stays a pair with mirroring off',()=>{
 const row=(id,side,g)=>({id,k:'pd',trenchAggregate:true,aggregateCount:4,trenchRef:{hostId:'hull',trenchId:7,side},...(g?{techGen:g}:{})}),s={parts:[{id:1,k:'gen',tw:2},{id:2,k:'gen',tw:1}],fits:[row(5,'port',2),row(6,'stbd')]},{U,st}=ui(s,{sel:{list:'parts'}});
 let h=U.techGenRowHTML('hull',7);assert.deepEqual(on(h),[]);assert.ok(h.includes('砲によって世代が違います'));assert.ok(h.includes('data-tech-gen-row-key="hull:7"'));U.techGenSet('row',4,'hull:7');assert.deepEqual(s.fits.map(f=>f.techGen),[4,4]);assert.deepEqual(on(U.techGenRowHTML('hull',7)),['row4']);assert.equal(U.techGenRowHTML('hull',8),'');
 st.sel.item=s.parts[0];U.techGenSet('edit',5);assert.deepEqual(s.parts.map(p=>p.techGen),[5,5]);st.mirror=false;U.techGenSet('edit',6);assert.deepEqual(s.parts.map(p=>[p.techGen,p.tw]),[[6,2],[5,1]]);
});
test('the first generation is chosen with a new design, and every screen has its place for it',()=>{
 assert.match(app,/data-title-gen=/);assert.match(app,/if \(C\.techGenValid\(t\.gen\)\) s\.techGen = t\.gen;/);assert.match(app,/data-design-metric="generation"/);assert.match(app,/\?techGenShipHTML\(\):/);
 for(const name of ['FIT_SYNC_KEYS','FIT_TEMPLATE_KEYS'])assert.ok(app.match(new RegExp(`const ${name} = \\[[^\\]]*\\]`))[0].includes("'techGen'"),name);
 assert.match(read('index.html'),/\.tech-gens/);
});
test('the texts have English, without a word of Japanese left',()=>{
 const y=vm.createContext({console,localStorage:{getItem:()=>'en'}});for(const f of ['js/lang-en.js','js/i18n.js'])vm.runInContext(read(f),y,{filename:f});const t=q=>vm.runInContext('KSI18n',y).english(q);
 const html=[...C.TECH_GENS.map(g=>`第${g.id}世代 ${g.name}`),...C.TECH_GENS.map(g=>g.years),'第3世代 128 個','艦の世代'];for(const k of ['gen','engine','shield','htl','sensor','hangar'])for(const m of ui({parts:[],fits:[],techGen:2}).U.techGenHTML(C.FITS[k]?'fits':'parts',{k},true).matchAll(/>([^<>]+)</g))html.push(m[1].trim());
 for(const m of ui({parts:[{k:'gen'}],fits:[],techGen:2}).U.techGenShipHTML().matchAll(/>([^<>]+)</g))html.push(m[1].trim());
 for(const q of html)assert.doesNotMatch(t(q),/[\u3040-\u30ff\u3400-\u9fff]/,q+' → '+t(q));
});
