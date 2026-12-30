// 2026-12-27 (user「ドクトリンは自動で決めるのでは無く自分で決めてその通りにその艦を扱う」「スターウォーズ的にカタカナ語を多用して、反乱同盟では無く新共和国で」, docs/design-doctrine-2026-12-27.md)
// What a design is used as is chosen by the player, kept with the design, changes no figure of it, and is what fleets and the AI go by.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
const plain=x=>JSON.parse(JSON.stringify(x));
let shared;
function load(fresh=false){
 if(shared&&!fresh)return shared;const c=vm.createContext({console,navigator:{language:'en-US'}});
 for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),c,{filename:f});
 vm.runInContext('const C=Core,R=Rts,D=YardFleetData.designs;',c);if(!fresh)shared=c;return c;
}
const run=(s,c=load())=>vm.runInContext(s,c);
// One system, two task groups 40 km apart; doc: a doctrine by ship of side 0 (the first is the flagship).
function battle(c,own,foe,docs,ai=true){
 run(`var row=(k,i)=>({...D[k],key:k+'_'+i,info:R.withDoctrine(D[k].info,(${JSON.stringify(docs)})[i])});
 var own=${JSON.stringify(own)}.map(row),foe=${JSON.stringify(foe)}.map(k=>({...D[k],key:k}));
 var w=R.createWorld({seed:7,sensors:false,designs:[...own,...new Map(foe.map(d=>[d.key,d])).values()],sides:[{faction:'empire',ai:${ai}},{faction:'cis',ai:true}],
  fleets:[{ctgs:[{name:'A',tgs:[{name:'A1',ships:own.map((d,i)=>({design:d.key,name:'a'+i}))}]}]},{ctgs:[{name:'B',tgs:[{name:'B1',ships:foe.map((d,i)=>({design:d.key,name:'b'+i}))}]}]}]});
 var us=[...w.units.values()],a=us.filter(u=>u.side===0),b=us.filter(u=>u.side===1),sys=a[0].sys;
 for(const u of us){u.sys=sys;u.jump=null;u.warp=null;}for(const g of w.groups.values())g.sys=sys;
 a.forEach((u,i)=>{u.pos=[-20000,0,(i-1)*4000];u.yaw=0;});b.forEach((u,i)=>{u.pos=[20000,0,(i-1)*4000];u.yaw=Math.PI;});`,c);
}
const step=(n,c)=>run(`for(let i=0;i<${n};i++)R.tick(w,R.TICK)`,c);

test('a doctrine is kept with the design, cleaned, and changes none of its figures',()=>{
 const c=load();
 assert.deepEqual(plain(run("C.cleanDoctrine({type:'lineDestroyer',roles:['line','x','line','hunter'],duty:'bomber',more:1})")),{type:'lineDestroyer',roles:['line','hunter'],duty:'bomber'});
 for(const bad of ['null','[]','"line"','{}','{type:"toString"}','{roles:["constructor"]}','{duty:"valueOf"}'])assert.equal(run(`C.cleanDoctrine(${bad})`),null,bad);
 run("var s1=C.newShip(C.HULLS.wedge,'t');s1.doctrine={type:'heavyFrigate',roles:['escort','line']};var o1=C.serialize(s1),s2=C.deserialize(JSON.parse(JSON.stringify(o1)));",c);
 assert.deepEqual(plain(run('s2.doctrine')),{type:'heavyFrigate',roles:['escort','line']});
 run("var s3=C.newShip(C.HULLS.wedge,'t');",c);assert.equal(run("'doctrine' in C.serialize(s3)"),false,'a design with none is written as before');
 assert.equal(run("JSON.stringify(R.withDoctrine(D.imperial.info,null))===JSON.stringify(D.imperial.info)"),true,'no doctrine: the info as it was');
 // its own side uses it by its type; the enemy goes on seeing the ship there is
 assert.equal(run("R.servesCapital(R.withDoctrine(D.imperial.info,{type:'heavyFrigate'}))"),false);assert.equal(run("R.servesCapital(R.withDoctrine(D.dreadnaught.info,{type:'lightCruiser'}))"),true);assert.equal(run("R.servesCapital(D.imperial.info)"),true);
 assert.equal(run("R.withDoctrine(D.imperial.info,{type:'gunboat'}).capital"),true);
});
test('the names are the ten roles of the sheet in katakana, and the faction is the New Republic',()=>{
 assert.deepEqual(plain(run('Object.values(C.SHIP_ROLES)')),['ハンター','ウイング','ライン','シージ','キャリア','エスコート','ユーティリティ','インターディクター','トランスポート','サポート']);
 for(const t of ['SHIP_TYPES','CRAFT_DUTIES','VEHICLE_DUTIES'])for(const n of plain(run(`Object.values(C.${t})`)))assert.match(n,/^[゠-ヿ・]+$/,n);
 assert.equal(run('R.FACTIONS.rebel.name'),'新共和国');assert.equal(run('C.DESIGN_FACTIONS.rebel'),'新共和国');assert.equal(run("R.SIDE_OF['反乱同盟']"),'rebel','what is saved under the old name is still its own');
 assert.equal(run("C.doctrineText(C.EXAMPLE_DOCTRINES.venator)"),'ライト・デストロイヤー　ハンター／キャリア');
 // (the nine ships of the user's files come in a change of their own)
 const later=['secutor','gladiator','provocator','arquitens_546','ton_falk','republic_sd','nebula','kontos','proclamator'];
 for(const k of plain(run('Object.keys(C.EXAMPLE_DOCTRINES)'))){assert.ok(later.includes(k)||run(`!!D.${k}`)||run(`!!YardFleetData.blueprints.${k}?.ground`)/* 2026-12-30 (docs/new-republic-vehicles-2026-12-30.md): vehicles as their files have it */,k);assert.deepEqual(plain(run(`C.cleanDoctrine(C.EXAMPLE_DOCTRINES.${k})`)),plain(run(`C.EXAMPLE_DOCTRINES.${k}`)),k);}
});
test('what the roles chosen make a ship do',()=>{
 const of=roles=>run(`R.shipConduct({info:{doctrine:${JSON.stringify(roles?{roles}:null)}}})`);
 assert.equal(of(null),null);assert.equal(of(['utility']),null);assert.equal(of(['escort']),'guard');assert.equal(of(['escort','line']),'guard');assert.equal(of(['line','escort']),'line');
 assert.equal(of(['hunter']),'hunt');assert.equal(of(['hunter','wing']),'hunt');assert.equal(of(['hunter','wing','line']),'line');assert.equal(of(['hunter','carrier']),'line');
 assert.equal(of(['carrier']),'rear');assert.equal(of(['support']),'rear');assert.equal(of(['transport']),'flee');assert.equal(of(['line','siege']),'line');
});
test('in battle an escort guards its flagship, a hunter leaves for the weakest, a carrier stands back, a transport runs, a line ship stays',()=>{
 const c=load(),k='victory';battle(c,['imperial',k,k,k,k,k],['munificent','munificent','recusant'],{1:{roles:['escort']},2:{roles:['hunter']},3:{roles:['carrier']},4:{roles:['transport']},5:{roles:['line']}});
 run('var weak=b[1];for(const x of weak.sec)x.s=x.max*.5;weak.shield=0;',c);step(40,c);
 const o=i=>plain(run(`R.effectiveOrder(a[${i}],w)`));
 assert.equal(o(1).type,'escort');assert.equal(o(1).target,run('a[0].id'));
 assert.equal(o(2).type,'attack');assert.equal(o(2).apart,true);
 assert.equal(o(3).type,'move');assert.equal(o(3).rear,true);
 assert.equal(run('!!a[4].fleeing'),true,'the transport runs');assert.equal(run('!!a[5].fleeing'),false);assert.equal(o(5).apart,undefined);
 step(600,c);
 const foeX="(q=>q.reduce((n,u)=>n+u.pos[0],0)/q.length)(b.filter(u=>!u.dead).length?b.filter(u=>!u.dead):b)";
 assert.ok(run(`Math.hypot(a[3].pos[0]-${foeX},a[3].pos[2])>Math.hypot(a[0].pos[0]-${foeX},a[0].pos[2])`),'the carrier is farther from the enemy than the flagship');
});
test('an order the player gives comes before the role',()=>{
 const c=load();battle(c,['imperial','victory','victory'],['munificent'],{1:{roles:['escort']},2:{roles:['carrier']}},false);
 run("var g=w.groups.get(a[0].group);g.order={type:'attack',target:b[0].id};",c);step(12,c);
 for(const i of [1,2])assert.equal(run(`R.effectiveOrder(a[${i}],w).type`),'attack');
 run("g.order={type:'auto'};",c);step(12,c);assert.equal(run('R.effectiveOrder(a[1],w).type'),'escort');
});
test('a transport of the player\'s runs while left to itself and attacks when told to',()=>{
 const c=load();battle(c,['imperial','victory'],['munificent'],{1:{roles:['transport']}},false);
 run("var g=w.groups.get(a[0].group);g.order={type:'auto'};",c);step(12,c);assert.equal(run('!!a[1].fleeing'),true);
 run("g.order={type:'attack',target:b[0].id};",c);step(12,c);assert.equal(run('!!a[1].fleeing'),false);
});
test('a ship without a doctrine is given no place of its own',()=>{
 const c=load();battle(c,['imperial','victory','dreadnaught'],['munificent','recusant'],{});step(400,c);
 assert.equal(run('a.every(u=>!u.post&&!u.info.doctrine)'),true);
});
test('craft and vehicles are used as what was chosen; a transport stays one',()=>{
 const c=load(true);run("var key=R.exampleCraftKeys.tie_ln_remodel,was=R.CRAFT[key].role;",c);
 assert.equal(run("R.setCraftDuty(key,'bomber');R.CRAFT[key].role",c),'bomber');assert.equal(run("R.setCraftDuty(key,'interceptor');R.CRAFT[key].role",c),'interceptor');
 assert.equal(run("R.setCraftDuty(key,null);R.CRAFT[key].role===was&&!R.CRAFT[key].duty",c),true);
 assert.equal(run("R.setCraftDuty(R.exampleCraftKeys.lambda_shuttle,'bomber')",c),false);assert.equal(run("R.CRAFT[R.exampleCraftKeys.lambda_shuttle].role",c),'transport');
 assert.equal(run("R.setVehicleDuty('dv_at_te','artillery')&&R.VEHICLES.dv_at_te.duty",c),'artillery');assert.equal(run("R.setVehicleDuty('dv_at_te','x');'duty' in R.VEHICLES.dv_at_te",c),false);
});
test('a craft of the player\'s own design flies as what was chosen in it',()=>{
 const c=load(true),zlib=require('node:zlib');c.raw=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/tie_ln_remodel/design.json.gz'))));
 const role=duty=>run(`(()=>{const s=C.deserialize(JSON.parse(JSON.stringify(raw)));${duty?`s.doctrine={duty:'${duty}'};`:''}C.syncCompartments(s);const d=C.designCraftSnapshot(s,C.computeStats(s)),k=R.registerDesignCraft(d);return [R.CRAFT[k].role,R.CRAFT[k].duty||''].join();})()`,c);
 assert.equal(role(null).split(',')[1],'');assert.equal(role('bomber'),'bomber,bomber');assert.equal(role('interceptor'),'interceptor,interceptor');
});
// ---- on the ground: the attackers' vehicles only, on gentle open land ----
function ground(c,duties,faction,seed,men=false){
 run(`for(const k of Object.keys(R.VEHICLES))if(k.startsWith('dv_'))R.setVehicleDuty(k,(${JSON.stringify(duties)})[k]||null);
  var cfg=Ground.clashConfig('${faction}',${faction==='cis'?"'republic'":"'cis'"},{seed:${seed},kind:2,armies:['${faction}']/* 2026-12-28 the walkers' battalion of the Empire, not the Army's (docs/army-main-force-2026-12-28.md) */,land:{at:(x,y)=>[Math.sin(x/400)*6+Math.cos(y/300)*5,null]}});${men?'':"cfg.sides[0].forces=cfg.sides[0].forces.filter(f=>f.kind==='veh');"}
  var gb=Ground.createBattle(cfg);Ground.start(gb);var mine=()=>gb.units.filter(u=>u.side===0&&u.n>0);`,c);
}
const REST={atat:'dv_at_at',atst:'dv_at_st'};
test('vehicles that were all chosen for the rear still go forward when nobody else does',()=>{
 const c=load(true);ground(c,Object.fromEntries(plain(run("Object.keys(R.VEHICLES).filter(k=>k.startsWith('dv_'))",c)).map(k=>[k,'artillery'])),'empire',6/* 5 before the armies of docs/army-doctrine-2026-12-27.md: twice as many defenders, they are beaten there before they have gone 300 m */);
 run('var p0=new Map(),far=0;for(let i=0;i<1500&&!gb.result&&far<=300;i++){Ground.step(gb,1);for(const u of mine())if(u.landed){if(!p0.has(u.id))p0.set(u.id,[...u.pos]);far=Math.max(far,Math.hypot(u.pos[0]-p0.get(u.id)[0],u.pos[1]-p0.get(u.id)[1]));}}',c);
 assert.ok(run('p0.size>0',c));assert.ok(run('far',c)>300,'they went '+run('far',c)+' m');
});
test('in the deep battle those of the rear are in neither echelon and keep behind the one in front',()=>{
 const c=load(true);ground(c,{[REST.atat]:'artillery',[REST.atst]:'assault'},'empire',5,true);run('for(let i=0;i<500&&!gb.result;i++)Ground.step(gb,1);',c);
 assert.deepEqual(plain(run("[...new Set(gb.units.filter(u=>u.side===0&&u.key==='atat').map(u=>u.ech))]",c)),['back']);
 assert.deepEqual(plain(run("[...new Set(gb.units.filter(u=>u.side===0&&u.key==='atst').map(u=>u.ech))]",c)),[0]);
});
test('お任せ編成 places a design where its doctrine says, and one without as before',()=>{
 const at=app.indexOf('function voyDoctrinePlace('),src=app.slice(at,app.indexOf('\n}\n',at)+3),c=load();vm.runInContext(src,c);
 const place=(info,set=true)=>vm.runInContext(`voyDoctrinePlace(${JSON.stringify({doctrineSet:set,info})})`,c);
 assert.equal(place({capital:true},true),null);assert.equal(place({capital:false,doctrine:{roles:['line']}},false),null);
 assert.equal(place({capital:false,doctrine:{roles:['line']}}),'line');assert.equal(place({capital:true,doctrine:{roles:['escort','line']}}),'escort');
 assert.equal(place({capital:true,doctrine:{roles:['hunter','wing']}}),'line');assert.equal(place({capital:false,doctrine:{roles:['hunter','wing']}}),'escort');
 assert.equal(place({capital:false,doctrine:{roles:['transport']}}),'aux');assert.equal(place({capital:true,doctrine:{type:'lineDestroyer'}}),'line');
 assert.equal(place({capital:true,doctrine:{roles:['utility']}}),'line');assert.equal(place({capital:true,doctrine:{type:'gunboat',roles:['utility']}}),'escort');
});
// ---- the screen (voyDoctrineHTML and what its buttons do), run on the bundled designs ----
function screen(){
 const c=load(true),store={};for(const f of ['js/lang-en.js','js/i18n.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),c,{filename:f});c.store=store;
 run(`const esc=x=>String(x??''),toast=()=>{},LS={get:k=>store[k]??null,set:(k,v)=>{store[k]=v;return true;}},voy={designs:new Map(),poolGen:0},voyShort=n=>String(n||'').split('｜')[0],voyFacName=k=>R.FACTIONS[k]?.name||k,voyPlayerDesigns=()=>[];let renders=0;const voyRenderSetup=()=>{renders++;};`,c);
 const a=app.indexOf('function voyExampleDesigns()'),b=app.indexOf("const DOCTRINE_KEY = "),e=app.indexOf('// Where お任せ編成 puts a design');
 run(app.slice(a,app.indexOf('\n}\n',a)+3)+app.slice(b,e)+'\nvoyDoctrineApply();',c);return c;
}
const jp=/[぀-ヿ㐀-鿿]/;
// (2026-12-30 a CR90 in place of the Gozanti, which comes with a use of its own now: a transport)
test('the screen lists every bundled design; a choice is kept on the device, reaches the designs in use, and can be taken back',()=>{
 const c=screen(),html=()=>run('voyDoctrineHTML()',c);
 assert.equal((html().match(/class="doc-row/g)||[]).length,run('voyExampleDesigns().length',c));assert.match(html().replace(/<\/?span>/g,''),/ライン・デストロイヤー · ハンター／ウイング／ライン/);
 run("for(const d of voyExampleDesigns())voy.designs.set(d.key,d);voyDoctrineClick({voy:'docpick:cr90'});",c);assert.match(html(),/data-docset="role" data-dock="escort" aria-pressed="false"/);
 run("voyDoctrineClick({docset:'role',dock:'transport'});voyDoctrineClick({docset:'role',dock:'escort'});voyDoctrineClick({docset:'type',dock:'gunboat'});",c);
 assert.deepEqual(plain(run("voy.designs.get('cr90').info.doctrine",c)),{type:'gunboat',roles:['transport','escort']});assert.equal(run("voy.designs.get('cr90').doctrineSet",c),true);
 assert.deepEqual(JSON.parse(c.store['yard.doctrines.v1']),{cr90:{type:'gunboat',roles:['transport','escort']}});assert.match(html(),/トランスポート<small>主<\/small>/);
 run("voyDoctrineClick({docset:'role',dock:'transport'});",c);assert.match(html(),/エスコート<small>主<\/small>/);
 run("voyDoctrineClick({voy:'docreset'});",c);assert.equal(run("'doctrine' in voy.designs.get('cr90').info",c),false);assert.deepEqual(JSON.parse(c.store['yard.doctrines.v1']),{});
 // all taken off a ship that comes with one: nothing chosen, and that is kept
 run("voyDoctrineClick({voy:'docpick:victory'});voyDoctrineClick({docset:'role',dock:'line'});voyDoctrineClick({docset:'type',dock:'lightDestroyer'});",c);assert.deepEqual(JSON.parse(c.store['yard.doctrines.v1']),{victory:{}});assert.equal(run("voyDoctrineOf('victory')",c),null);
});
test('a bundled craft and a bundled vehicle chosen on the screen go into battle as that',()=>{
 const c=screen();run("voyDoctrineClick({voy:'dockind:craft'});voyDoctrineClick({voy:'docpick:tie_ln_remodel'});voyDoctrineClick({docset:'duty',dock:'bomber'});",c);
 assert.equal(run("R.CRAFT[R.exampleCraftKeys.tie_ln_remodel].role",c),'bomber');assert.equal(run("/lambda_shuttle/.test(voyDoctrineHTML())",c),false,'shuttles are not listed');
 run("voyDoctrineClick({voy:'dockind:vehicle'});voyDoctrineClick({voy:'docpick:at_te'});voyDoctrineClick({docset:'duty',dock:'artillery'});",c);assert.equal(run("R.VEHICLES.dv_at_te.duty",c),'artillery');
});
test('in English no Japanese is left on the screen but the names of designs',()=>{
 const c=screen();run("KSI18n.setLanguage?.('en')",c);const T=s=>run('KSI18n.t('+JSON.stringify(s)+')',c);
 for(const [kind,key] of [['ship','victory'],['craft','tie_ln_remodel'],['vehicle','at_te']]){run(`voyDoctrineClick({voy:'dockind:${kind}'});voyDoctrineClick({voy:'docpick:${key}'});`,c);
  for(const k of plain(run(kind==='ship'?'Object.keys(C.SHIP_ROLES)':kind==='craft'?'Object.keys(C.CRAFT_DUTIES)':'Object.keys(C.VEHICLE_DUTIES)',c))){run(`voyDoctrineClick(${JSON.stringify({docset:kind==='ship'?'role':'duty',dock:k})});`,c);
   for(const text of run('voyDoctrineHTML()',c).replace(/<b[^>]*>[^<]*<\/b><small>/g,'<small>').split(/<[^>]*>/))if(text.trim())assert.doesNotMatch(T(text),jp,text+' => '+T(text));}}
});
test('お任せ編成 of a navy whose ships were all chosen as escorts still fills a fleet, and by default is as the faction\'s lists have it',()=>{
 const c=screen(),end=app.indexOf('\n}\n',app.indexOf('\nfunction voyAutoOrbat('))+3,cut=(a,b)=>app.slice(app.indexOf(a),b<0?undefined:app.indexOf(b,app.indexOf(a)));
 run(cut('const VOY_SHARED','const voySaveKey')+'const voyPool=()=>voyExampleDesigns(),voyMoves=()=>true;'+cut('const VOY_SCALES','const VOY_SHARED')+cut('const VOY_FLEET_DOCTRINE','const VOY_ROLE_TF')+cut('const VOY_ROLE_TF','function voyAutoOrbat(')+cut('function voyDoctrinePlace(','\n}\n')+'\n}\n'+app.slice(app.indexOf('\nfunction voyAutoOrbat('),end)+cut('const voyObStance','// The opponent first offered')/* 2026-12-29 it deals its ships out by mission: docs/task-groups-by-mission-2026-12-29.md */+`
  const voyObTgs=ob=>ob.ctgs.flatMap(c=>c.tgs),voyShipDesign=sh=>voyDesign(sh.key);
  const TG_MIN=4,TG_MAX=8,voyUid=o=>'o'+o.next++,voyNextName=(f,u)=>'n'+u.size,voyAutoLoad=()=>({air:[],ground:[]}),voyShipDemand=sh=>({people:D[sh.key].info.crew,supply:0}),voyFactionDesign=d=>d,voyDesign=k=>voyExampleDesigns().find(d=>d.key===k);
  const keys=(f,s)=>voyAutoOrbat(f,s,()=>.5,{cap:48}).ctgs.flatMap(x=>x.tgs.flatMap(t=>t.ships.map(q=>q.key)));`,c);
 const was=plain(run("keys('empire','decisive')",c)),small=plain(run("keys('empire','small')",c));assert.ok(was.length>8);assert.ok(was.some(k=>/^imperial/.test(k)),String(was));
 run("for(const d of voyExampleDesigns())if(d.faction==='empire')voyDoctrineSet(d.key,{roles:['escort']});",c);assert.ok(run("keys('empire','decisive').length",c)>4);
 run("for(const d of voyExampleDesigns())voyDoctrineSet(d.key,undefined);voyDoctrineSet('imperial',{roles:['transport']});voyDoctrineSet('imperial2',{roles:['transport']});",c);const now=plain(run("keys('empire','decisive')",c));assert.ok(now.length>4&&!now.some(k=>/^imperial/.test(k)),String(now));
 // (a fleet too small for any Star Destroyer is as it was before there were doctrines, as long as nobody chose otherwise)
 run("voyDoctrineSet('imperial',undefined);voyDoctrineSet('imperial2',undefined);",c);assert.deepEqual(plain(run("keys('empire','decisive')",c)),was);
 assert.ok(small.length>0);assert.deepEqual(plain(run("keys('empire','small')",c)),small)/* 2026-12-27 it was one Gozanti until the small warships came */;
});
test('what another tab chose is kept, and the armies\' own types go by the bundled design of the same vehicle',()=>{
 const c=screen();run("voyDoctrineSet('imperial',{roles:['escort']})",c);const k=run('DOCTRINE_KEY',c),was=run(`LS.get('${k}')`,c);
 run(`LS.set('${k}',JSON.stringify({...JSON.parse(LS.get('${k}')),victory:{roles:['line']}}));voyDoctrineSet('venator',{roles:['carrier']});`,c);
 assert.deepEqual(plain(run(`Object.keys(JSON.parse(LS.get('${k}'))).sort()`,c)),['imperial','venator','victory']);assert.ok(was);
 assert.equal(run("Ground.dutyOf({kind:'veh',key:'aat',prof:R.VEHICLES.aat})",c),null);run("R.setVehicleDuty('dv_aat','artillery')",c);assert.equal(run("Ground.dutyOf({kind:'veh',key:'aat',prof:R.VEHICLES.aat})",c),'artillery');run("R.setVehicleDuty('dv_aat',null)",c);
});
