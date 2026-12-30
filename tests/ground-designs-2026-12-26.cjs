// 2026-12-26 Vehicle designs in the ground battle: their records (Core.groundRecord, data/examples/<key>/ground.json), the types they stand for, one scale for guns and plates, and the landing craft of an お任せ load.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib');
const F=require('../scripts/example-files.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),plain=v=>JSON.parse(JSON.stringify(v));
// records: false takes the bundled records away before the rules load.
function runtime(records=true){
 const cx=vm.createContext({console,performance});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js'])vm.runInContext(read(f),cx);
 if(!records)vm.runInContext('for(const b of Object.values(YardFleetData.blueprints))delete b.ground',cx);
 vm.runInContext(read('js/core.js')+'\n;globalThis.__={C:Core,R:Rts,G:Ground,Y:YardFleetData}',cx,{filename:'core.js'});return cx.__;
}
const {C,R,G,Y}=runtime(),bundled=k=>Y.blueprints[k].ground,near=(a,b,by,what)=>assert.ok(Math.abs(a-b)<=by,`${what}: ${a}, expected ${b} ± ${by}`);
// Hits to destroy one vehicle, by hitVehicle's law.
const hits=(w,prof,face)=>{const a=prof.armor[face],d=w.pen>=a?w.dmg:w.dmg*Math.pow(w.pen/Math.max(1,a),3)*.5;return Math.ceil(prof.hp/d);};

test('every bundled vehicle has its record, of its present design and by the present rules',()=>{
 const ships=F.readManifest(root).ships,vehicles=Object.keys(ships).filter(k=>ships[k].listing?.vehicle);assert.ok(vehicles.length>=2);
 for(const k of vehicles){const file=JSON.parse(read(F.groundPath(k)));assert.equal(file.blueprintSha256,ships[k].design.blueprintSha256,k);const {blueprintSha256,...record}=file;assert.deepEqual(plain(bundled(k)),record);assert.ok(JSON.stringify(record).length<2560,k);}
 for(const k of Object.keys(ships))if(!ships[k].listing?.vehicle)assert.equal(Y.blueprints[k].ground,undefined,k);
 const load=k=>{const d=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,F.designPath(k))))));C.remount(d,{keepFitPose:true});C.syncCompartments(d);return d;};
 assert.deepEqual(plain(C.groundRecord(load('at_st'))),plain(bundled('at_st')));assert.equal(C.groundRecord(load('u_wing')),null,'a craft is no vehicle');
});
test('the walkers\' records say what the designs are',()=>{/* 2026-12-27 (user「マージする時ATATはフラクタル版に入れ替えて」; docs/ground-vehicles-2026-12-27.md): the AT-AT is another design now. Before: 27.4 by 22.72 m, 17,934 t, 2.05 m/s, 5.3°/s, guns [2,522,2972] and [2,173,3406]. */
 const a=bundled('at_at'),s=bundled('at_st');
 near(a.dims[0],27.26,.05,'length');near(a.dims[2],22.63,.05,'height');near(a.mass,18599,20,'mass')/* 2026-12-30 was 17,979 t: the doors in its sides and astern open, and their edges are plated (docs/doors-that-open-2026-12-30.md) *//* 2026-12-26 #191 (expectation changed; the order of the calculation work, put into words by Claude and allowed by the user: 「体積の数え間違いもここで一緒に直す」): was 18,189 t; faces one body hides from another inside the same structure carry no armour any more */;near(a.speed,2.06,.03,'speed');near(a.turn,5.1,.1,'turn');assert.deepEqual([a.legs,a.crew,a.seats],[4,5,40]);
 near(s.dims[2],9.09,.05,'height');near(s.mass,162,2,'mass')/* 2026-12-26 #191: was 171 t, for the same reason: 153.7 → 139.4 m² of outer faces, armour 96.6 → 87.6 t */;near(s.speed,2.3,.03,'speed');near(s.turn,16.6,.1,'turn');assert.deepEqual([s.legs,s.crew,s.seats],[2,2,0]);
 assert.deepEqual(plain(a.guns).map(g=>[g.n,Math.round(g.kt),g.range]),[[2,306,2635],[2,114,2397]]);assert.equal(s.guns.reduce((n,g)=>n+(g.ammo?0:g.n),0),5);assert.ok(s.guns.some(g=>g.ammo>0&&g.kt===0));
 // 2026-12-26 (user「ウォーカーの地形走破力はもっと高くしてほしい」; docs/walker-any-terrain-2026-12-26.md): what they climb was 10–35° and their depth of water under half their height; both follow from the legs now (Motion.limits, wade), with the slope across and the pace on slopes beside them.
 for(const g of [a,s]){assert.ok(g.climb>=40&&g.climb<60,'climb '+g.climb);assert.ok(g.side>25&&g.side<g.climb,'side '+g.side);assert.ok(g.wade>.4*g.dims[2]&&g.wade<.6*g.dims[2],'wade '+g.wade);for(const l of [g.pace.up,g.pace.down,g.pace.side])assert.ok(l.length>=4&&l[0]===1&&l.every((v,i)=>v>0&&(!i||v<=l[i-1]))&&l[4]>.9,'pace '+l);}
 // Its front is its strongest wall and its sides the weakest; the scout is thin all round.
 assert.ok(a.armor.front>a.armor.rear&&a.armor.rear>a.armor.side&&a.armor.side>90,JSON.stringify(a.armor));for(const v of Object.values(s.armor))assert.ok(v>=8&&v<=20,JSON.stringify(s.armor));
});
test('a design stands for the type of its side, legs and height, and only for that',()=>{
 for(const [type,ref]of [['atat','at_at'],['atst','at_st']]){const p=G.vehicleProfile(type),g=bundled(ref);assert.equal(p.ref,ref);assert.deepEqual(plain(p.dims),plain(g.dims));assert.deepEqual(plain(p.armor),plain(g.armor));assert.deepEqual([p.key,p.hp,p.speedMs,p.turn,p.climb,p.wade,p.legs,p.troops],[type,g.hp,g.speed,g.turn,g.climb,g.wade,g.legs,g.seats]);
  assert.equal(p.weapons.length,g.guns.length);const own=G.vehicleProfile('dv_'+ref);assert.deepEqual([own.ref,own.hp,own.drive],[ref,g.hp,p.drive]);
  // What the type takes in a hold stays; the design is chosen by its type.
  assert.deepEqual(plain(R.VEHICLES[type].dims),plain(C.VEHICLE_TYPES[type].dims));assert.equal(R.VEHICLES[type].size,C.vehicleStowSize(C.VEHICLE_TYPES[type].dims));assert.equal(R.VEHICLES['dv_'+ref].ref,ref);assert.equal(R.vehicleServes('dv_'+ref,'empire'),false);assert.equal(R.vehicleServes(type,'empire'),true);}
 for(const k of ['itt','apc'])assert.equal(G.vehicleProfile(k).ref,'chariot_lavr_apc','2026-12-28 the old name reads as the design');for(const k of ['t47','droideka','at_xx']/* 2026-12-30 (docs/new-republic-vehicles-2026-12-30.md): the T2-B goes by its own design (was: with them) *//* 2026-12-28 expectation changed (user「砲塔無しのシャリオットのAPCタイプを作って」, docs/table-craft-to-designs-2026-12-28.md): was with itt *//* 2026-12-27 tx130 and aat go by designs of their own now (docs/ground-every-vehicle-2026-12-27.md) */.filter(k=>R.VEHICLES[k]))assert.equal(G.vehicleProfile(k).ref,null,k);
 // Without records every type is the generic body it was; a design registered later is taken up at once.
 const bare=runtime(false),B=bare.G.vehicleProfile('atat');assert.deepEqual([B.ref,B.hp,B.legs,plain(B.armor)],[null,874,4,{front:40,side:25,rear:15}]);
 const g=plain(bundled('at_at')),put=(ref,o,faction='empire')=>bare.R.registerDesignVehicle({ref,name:ref,faction,ground:{...g,...o}});
 put('low',{dims:[20,8,15]});put('six',{legs:6});put('theirs',{},'republic');assert.equal(bare.G.vehicleProfile('atat').ref,null,'another height, leg count or side');assert.equal(bare.R.vehicleServes('dv_low','empire'),true,'a design that stands for no type is a vehicle of its own');
 put('far',{dims:[27,10,25]});assert.equal(bare.G.vehicleProfile('atat').ref,'far');put('near',{dims:[27,10,22.4]});assert.equal(bare.G.vehicleProfile('atat').ref,'near');
 for(const bad of [null,{},{ref:'x'},{ref:'a b',ground:g},{ref:'x',ground:{...g,v:2}},{ref:'x',ground:{...g,dims:[1,2]}}])assert.equal(bare.R.registerDesignVehicle(bad),null);
});
test('guns and plates are on one scale, and the vehicles\' guns differ as their energies do',()=>{
 for(const kt of [36,118.28,522,1000])near(C.groundBolt(kt/1e9).pen,100*C.armorNeed(kt/1e9)/C.ARMOR_DENSITY.max,.5,kt+' kt');
 const cannon=G.groundWeapon('claser');assert.deepEqual([cannon.pen,cannon.dmg,cannon.range,cannon.mw],[98,14,860,1]);
 const main=k=>G.vehicleProfile(k).weapons.reduce((a,w)=>w.ammo||a&&a.dmg>=w.dmg?a:w,null),pens=['atst','t2b','tx130','atat','aat'].map(k=>main(k).pen);assert.deepEqual(pens,[88,92/* 2026-12-30 (docs/new-republic-vehicles-2026-12-30.md) the guns of the user's T2-B, 98 kt; 142 before */,90/* 152 before 2026-12-27, when it got the guns of its design; the AAT's 200 */,135/* the Fractalsponge AT-AT's; 161 the one before it */,107]);
 for(const k of G.EXAMPLE_KEYS)for(const w of G.vehicleProfile(k).weapons)assert.ok(w.pen>=30&&w.range>=600&&w.dmg>=8,`${k} ${w.name} ${w.pen} ${w.range}`);
 // A gun of twice the size bores deeper and reaches farther.
 const small=G.groundWeapon('claserH',.5),big=G.groundWeapon('claserH',2);assert.ok(big.pen>small.pen&&big.dmg>small.dmg&&big.range>small.range&&big.mw>small.mw);
});
test('the AT-AT is heavily armoured, but heavy guns bring it down',()=>{/* user 2026-12-26「だいぶ重装甲」 */
 const at=G.vehicleProfile('atat'),st=G.vehicleProfile('atst'),heavy=at.weapons[0],t2b=G.vehicleProfile('t2b').weapons[0],speeder=G.vehicleProfile('t47').weapons[0],fort=G.groundWeapon('ltl',.3),rocket=G.INFANTRY?.trooper.at||{pen:30,dmg:28};
 // 2026-12-27: the Fractalsponge AT-AT's plates are 9 to 31 % thicker and its own guns lighter, so its own guns need 42 to 118 hits on it (24 to 33 before) and a T2-B's 40 to 96.
 const table=Object.fromEntries(Object.entries({heavy,t2b,speeder,fort,rocket}).map(([k,w])=>[k,['front','side','rear'].map(f=>[hits(w,at,f),hits(w,st,f)])]));
 assert.ok(table.heavy.every(([a,s])=>a>20&&a<130&&s<=6),JSON.stringify(table));assert.ok(table.t2b.every(([a,s])=>a>300&&a<600&&s<=8),JSON.stringify(table.t2b))/* 2026-12-30 (docs/new-republic-vehicles-2026-12-30.md) the T2-B has the guns of its design, 98 kt, which do not go through an AT-AT's plates: 357 to 545 hits, 7 on an AT-ST; as figures alone it needed 40 to 96 */;assert.ok(table.fort.every(([a])=>a<30));
 assert.ok(table.speeder[0][0]>200&&table.speeder[1][0]>100&&table.speeder[2][0]>200,'a snowspeeder\'s guns do next to nothing');assert.ok(table.rocket.every(([a])=>a>1000),'nor does a rocket');assert.ok(table.rocket.every(([,s])=>s<=4),'which is made for a scout walker');
});
test('the seats of the vehicles are room for men, and only as far as men were to come',()=>{
 const men=[{kind:'troops',count:9000}],veh=[{kind:'vehicle',type:'atat',count:3},{kind:'vehicle',type:'atst',count:4}],troops=g=>g.reduce((n,r)=>n+R.regimentTotals(r).troops,0);
 assert.equal(troops(R.canonGround([...men,...veh],'empire',0)),120);assert.equal(troops(R.canonGround([...men,...veh],'empire',500)),620);assert.equal(troops(R.canonGround(men,'empire',0)),0);assert.equal(troops(R.canonGround(veh,'empire',0)),0,'no men are made up');assert.equal(troops(R.canonGround([{kind:'troops',count:50},...veh],'empire',0)),50);
});
// A landing craft made from a bundled craft's record: its size and deck changed.
function lander(name,dims,carry,cost,faction='empire'){const d=plain(R.CRAFT[R.exampleCraftKeys.u_wing].snapshot);d.name=name;d.ref=name;d.dims=dims;d.craft.dims=dims;d.craft.carry=carry;d.craft.role='transport';d.craft.cost=cost;const k=R.registerDesignCraft(d);assert.ok(k,name);R.CRAFT[k].faction=faction;return k;}
test('an お任せ load brings the landing craft its ground force needs, chosen by what they carry',()=>{
 const seat=.000170952,info=Y.designs.imperial.info,preset=Y.designs.imperial,ground=R.canonGround(preset.ground,'empire',R.troopRoom(info,'empire')),room=info.stow.bays.reduce((n,b)=>n+b.cap,0);
 const takes=(k,type)=>C.boxFits(R.VEHICLES[type].dims,C.craftLift(k).box)&&C.craftLift(k).size>=R.VEHICLES[type].size,size=rows=>rows.reduce((n,q)=>n+q.n*R.CRAFT[q.craft].size,0);
 const scout=lander('Scout lander',[31.5,11.8,12.1],{troops:1773,size:.303,box:[11,20,9.6,1],seatSize:seat},30000),big=lander('Walker lander',[53,22.8,26.3],{troops:12653,size:2.163,box:[22,29,23.8,1],seatSize:seat},85000),dear=lander('Dear walker lander',[60,26,30],{troops:12653,size:2.163,box:[22,29,23.8,1],seatSize:seat},900000),other=lander('Their lander',[53,22.8,26.3],{troops:12653,size:2.163,box:[22,29,23.8,1],seatSize:seat},1,'cis');
 const rows=R.landingCraftFor(info,'empire',ground);assert.ok(rows.length>0);assert.ok(takes(rows[0].craft,'atat'),'the largest vehicle goes aboard');assert.ok(rows.every(q=>q.craft!==dear&&q.craft!==other&&q.design===R.CRAFT[q.craft].snapshot&&q.n>0&&q.n<=12));assert.ok(size(rows)<=room/4+1e-6,'at most a quarter of the hangar');
 // One scout walker: a small craft does it, and one is enough. Nothing to land: none.
 const few=R.canonGround([{kind:'vehicle',type:'atst',count:1}],'empire',0),one=R.landingCraftFor(info,'empire',few);assert.deepEqual([one.length,one[0].n],[1,1]);assert.ok(takes(one[0].craft,'atst'));if(R.CRAFT[one[0].craft].ref==='Scout lander')assert.equal(one[0].craft,scout);
 assert.equal(R.landingCraftFor(info,'empire',[]).length,0);assert.equal(R.landingCraftFor(Y.designs.allegiance.info,'empire',ground).length,0,'no hangar');/* 2026-12-26 (user「軽く降下用の輸送艇を生成してみて」): the bundled landing transport serves every side, so the Republic has one too now (it had none: length 0) - and still none of another side's */const theirs=R.landingCraftFor(info,'republic',ground);assert.ok(theirs.length>0&&theirs.every(q=>['any','republic'].includes(R.CRAFT[q.craft].faction)),'only craft of its own side or of all');
 // All at once by those that hang one or two under their clamps (2026-12-27, docs/ground-slings-2026-12-27.md), three waves by those that take them on a deck, when the hangar is large: twenty AT-ATs and what goes with them.
 const wide=R.landingCraftFor(info,'empire',ground,1e6),n=wide.filter(q=>q.craft===rows[0].craft).reduce((a,q)=>a+q.n,0);const hung=C.craftLift(rows[0].craft).hung||0;assert.ok(hung?n>=Math.min(12,Math.ceil(20/hung))&&n<=12/* no more than twelve of a kind (LANDING_LOAD.most) */:n>=7&&n<=12,`${n}, ${hung} to a craft`);
 // The load: the landers first, in place of the table's own, then fighters; no vehicle is pushed out by them.
 const air=R.defaultAir(info,'empire',preset.air,ground),st=R.shipStow(info,air,[],ground),alone=R.shipStow(info,rows,[],ground),aboard=s=>s.vehicles.reduce((a,v)=>a+v.embarked,0);
 assert.deepEqual(air.slice(0,rows.length).map(q=>[q.craft,q.n]),rows.map(q=>[q.craft,q.n]));assert.ok(air.length>rows.length&&air.slice(rows.length).every(q=>R.CRAFT[q.craft].role!=='transport'));assert.equal(aboard(st),aboard(alone));assert.ok(st.wings.every(w=>w.unembarked===0));assert.ok(st.vehicles.every(v=>v.landable));
 // Asked without a ground force, the load is what it was; planned designs stay beside the landers.
 /* 2026-12-28 expectation changed (user「設計のないLAAT/iはあるものに統合して」「4つもまとめて」, docs/table-craft-to-designs-2026-12-28.md): the complement names designed craft, and the load takes as many as the hangars do (was: the types lambda, sentinel, barge) */{const own=R.defaultAir(info,'empire',preset.air),of=q=>R.CRAFT[q.craft].example;assert.deepEqual(plain(own.map(q=>[of(q),q.n])),[['lambda_shuttle',8],['sentinel_lander',6],['theta_barge',6]])/* 2026-12-29 with their wings folded (docs/hangar-folded-wings-2026-12-28.md) all of the complement goes in: was lambda 8, sentinel 3 */;assert.ok(R.shipStow(info,own).wings.every(w=>w.unembarked===0));}const V=Y.designs.venator,vg=R.canonGround(V.ground,'republic',R.troopRoom(V.info,'republic'));const few2=q=>q.map(w=>[w.craft,w.n]);assert.deepEqual(few2(R.defaultAir(V.info,'republic',V.air,[])),few2(R.defaultAir(V.info,'republic',V.air)));/* 2026-12-26: until the transport of all sides was bundled the Republic had no such craft and the load with the ground force was the same too; now its landers lead it */const led=few2(R.defaultAir(V.info,'republic',V.air,vg)),want=few2(R.landingCraftFor(V.info,'republic',vg));assert.deepEqual(led.slice(0,want.length),want);
 const tie=R.factionCraftMix('empire')[0],mine=R.defaultAir(info,'empire',[...preset.air,{name:'T',count:12,design:R.CRAFT[tie].snapshot}],ground);assert.ok(mine.some(q=>q.craft===tie&&q.n===12));assert.ok(mine.every(q=>R.CRAFT[q.craft].snapshot));
});
