// 2026-12-28 (user「コンソリデーター級を作ってそれを地上軍の母艦にして」「フラクタルの艦」「他の作例艦と同レベルの読み込み性能にして」「この形で進める」): the Consolidator, the Imperial Army's own ship, from Fractalsponge's
// pictures (docs/consolidator-2026-12-28.md).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),cx=vm.createContext({console:{log(){},warn(){},error:console.error},performance,structuredClone,navigator:{language:'ja'}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(read(f),cx,{filename:f});
const {C,R,G,F}=vm.runInContext('({C:Core,R:Rts,G:Ground,F:YardFleetData})',cx),near=(a,b,e,what)=>assert.ok(Math.abs(a-b)<=e,`${what} ${a} != ${b}`),copy=v=>JSON.parse(JSON.stringify(v)),sum=(l,f)=>l.reduce((n,x)=>n+f(x),0);
const gz=f=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,f)))),KEY='consolidator',d=gz(`assets/source/examples/${KEY}.json.gz`),P=gz(`data/examples/${KEY}/prepared.json.gz`),row=F.designs[KEY],tris=s=>sum(s.parts,p=>p.mesh?sum(p.mesh.f,f=>f.length-2):0);
const ground=()=>R.canonGround(C.expandGroundForces(d.plannedGround),'empire',R.troopRoom(row.info,'empire')),load=()=>{const g=ground();return {ground:g,air:R.defaultAir(row.info,'empire',C.normalizeAirWings(d.plannedAir),g)};};

test('guns of the weapon list, the size of the pictures, and a design no heavier to open than the other large ships',()=>{
 const line=read('js/app.js').split('\n').find(l=>l.startsWith('const WEAPONS = [')),n={};
 for(const f of d.fits){n[f.k]=(n[f.k]||0)+1;assert.equal(!!C.FITS[f.k].catalogHidden,false,f.k);assert.ok(line.includes("'"+f.k+"'")||C.R24_NEW_GUN_KEYS.includes(f.k),f.k+' is in the weapon list');}
 assert.deepEqual(n,{ball720:3,quad200:46,pd:160});assert.equal(d.faction,'empire');assert.equal(row.faction,'empire');near(row.p.len,1854,6,'length');assert.deepEqual(copy(d.doctrine),{roles:['transport','support']});
 /* user「窓のパーツなど細いパーツはなくていい。窓はどうせ生成されるでしょ？」: the game draws the windows, as on the other Imperial ships */assert.notEqual(C.hullLights(C.deserialize(copy(d))),'off');assert.ok(!d.parts.some(p=>/窓|灯火|誘導灯|空中線|配管/.test(p.label||'')),'no parts for windows');
 const D=gz('assets/source/examples/dominator.json.gz');assert.ok(d.parts.length<D.parts.length,'parts '+d.parts.length);assert.ok(tris(d)<tris(D),'triangles '+tris(d));assert.ok(JSON.stringify(d).length<1.2e6,'text '+JSON.stringify(d).length);
 assert.equal(row.model.modelKey,C.profileModelKey(C.storedKinds(row.model)),'its stored figures are in use');
 assert.ok(read('index.html').includes('コンソリデーター級の作例も、作者の許可を得て'),'credited');assert.ok(read('js/lang-en.js').includes('"'+d.name+'":'),'its name in English');
});
test('opened as the game opens it every gun keeps its seat, every hatch its deck, it can stand on its legs, and the stored figures carry no warning',()=>{
 const w=P.displayStats.warnings;assert.ok(Array.isArray(w));assert.deepEqual(copy(w.filter(x=>x.lv==='bad'||x.lv==='warn')),[]);const g=gz(`data/examples/${KEY}/design.json.gz`),s=g.design||g;assert.deepEqual(s.fits.filter(f=>f.float).map(f=>f.id),[]);
 assert.equal(d.hatches.length,20);for(const h of d.hatches)assert.ok(d.parts.some(p=>p.id===h.bay&&p.k==='hangar'));near(P.displayStats.accelG,1400,40,'G with the corps aboard');near(P.displayStats.hyperClass,1,.03,'hyperdrive class');assert.ok(P.displayStats.canLand);
});
test('one corps of the Imperial Army, by the squads and battalions of the ground battle, with all of its vehicles and craft in the hangar',()=>{
 const rows=d.plannedGround,veh=C.expandGroundForces(rows).filter(r=>r.kind==='vehicle'),n=re=>sum(veh.filter(r=>re.test(r.name)),r=>r.count),B=G.ARMIES.empireArmy.battalions.flatMap(([,cs])=>cs),per=k=>sum(B,c=>c[4][k]||0);
 assert.equal(sum(rows,r=>r.count),55392);assert.equal(sum(veh,r=>r.count),8741);assert.ok(!veh.some(r=>/AT-AT|AT-ST/.test(r.name)),'the walkers go with the stormtroopers');
 const line=rows.filter(r=>/連隊（/.test(r.name));assert.equal(line.length,12);for(const r of line){assert.equal(r.count,4*G.wholeOf('empireArmy')+300);const h=k=>r.heavy.find(q=>q.name===R.VEHICLES[k].name)?.count||0;assert.equal(h('dv_scythe_havr'),4*per('dv_scythe_havr'));assert.ok(h('dv_chariot_lavr_apc')>=4*per('dv_chariot_lavr_apc'));}
 assert.equal(n(/SPHA.*Railgun/),72);assert.equal(n(/AT-SP/),4);assert.equal(n(/AT-SE/),32);
 const L=load(),st=R.shipStow(row.info,L.air,[],L.ground);assert.match(L.ground[0].name,/帝国陸軍連隊/);assert.equal(sum(L.ground,r=>R.regimentTotals(r).troops),55392);assert.equal(sum(st.wings,q=>q.unembarked||0),0);assert.equal(sum(st.vehicles,v=>v.count-v.embarked),0);
 const own=L.air.filter(q=>C.craftLift(q.craft));assert.ok(sum(own,q=>q.n)>=500);assert.ok(sum(own,q=>q.n*(C.craftLift(q.craft).hung||0))>=400,'the vehicles of a regiment come down at once');
});
test('it is the ship over the field for the Army, the Imperial for the stormtroopers, and it keeps out of the line of battle',()=>{
 const app=read('js/app.js');assert.match(app,/GD_CAPITAL = \{empire: 'imperial', empireArmy: 'consolidator'/);const at=app.indexOf('const GD_SKY'),src=app.slice(at,app.indexOf('\n',app.indexOf('function gdOverhead',at)));
 const over=vm.runInContext(`(()=>{const R=Rts,GD=Ground;${src};return o=>gdOverhead({over:'ship',army:'',mission:'',...o})?.ships[0].id;})()`,cx);
 assert.equal(over({faction:'empire'}),'imperial')/* 2026-12-30 a landing with no way of fighting chosen is the stormtroopers' now (docs/storm-first-2026-12-30.md): was the Army's ship */;assert.equal(over({faction:'empire',mission:'front'}),KEY);assert.equal(over({faction:'empire',mission:'stronghold'}),'imperial');assert.equal(over({faction:'empire',army:'empire'}),'imperial');assert.equal(over({faction:'republic'}),'venator');assert.equal(over({faction:'cis'}),'lucrehulk');
 assert.equal(over({faction:'rebel'}),undefined,'a faction with no ship of its own has none');assert.equal(over({faction:'republic',army:'empireArmy'}),'venator','the ship is the attacker\'s own');
 assert.deepEqual(copy(C.EXAMPLE_DOCTRINES[KEY]),{roles:['transport','support']});assert.deepEqual(copy(R.rolesOf({info:R.withDoctrine(row.info,C.EXAMPLE_DOCTRINES[KEY])})),['transport','support']);
});
