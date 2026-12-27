'use strict';
// 2026-12-27 (user「フラクタルスポンジのサイトを確認して…地上兵器を作って」「残りも作る」「マージする時ATATはフラクタル版に入れ替えて」): docs/ground-vehicles-2026-12-27.md.
// The Empire's ground vehicles after Fractalsponge's pictures: every one is a saved design with its figures for the ground battle, and which design an AT-AT or an AT-ST is does not hang on what else is built.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),F=require(path.join(root,'scripts/example-files.cjs')),zlib=require('node:zlib');
const cx=vm.createContext({console});for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js'])vm.runInContext(read(f),cx,{filename:f});
vm.runInContext(read('js/core.js')+'\n;globalThis.__={C:Core,R:Rts,G:Ground,Y:YardFleetData}',cx,{filename:'core.js'});const {C,R,G,Y}=cx.__,plain=v=>JSON.parse(JSON.stringify(v));
const MADE={at_at:4,at_act:4,at_ar:2,at_pt:2,at_st_a:2,at_ha:8,at_se:2,at_sp:6,at_sw:2,chariot_lavr:0,chariot_lavr_turret:0,scythe_havr:0,scythe_havr_rail:0,havw_a6:0,hcvw_a6:0,broadsword_mavr:0,broadsword_mavr_missile:0,broadsword_mavr_aa:0,broadsword_mavr_rail:0,broadsword_mavr_howitzer:0,sabre_tank:0};
test('all twenty are bundled as the Empire\'s vehicles, with their figures and without a ship\'s row',()=>{
 for(const [k,legs]of Object.entries(MADE)){const b=Y.blueprints[k];assert.ok(b,k);assert.deepEqual([b.listing.vehicle,b.listing.faction,b.listing.cls],[true,'empire','車両'],k);assert.equal(Y.designs[k],undefined,k+' is offered to no fleet');assert.equal(fs.existsSync(path.join(root,F.combatPath(k))),false,k);
  assert.equal(b.ground.legs,legs,k);assert.ok(b.ground.guns.length>0&&b.ground.crew>0&&b.ground.hp>0,k);assert.ok(b.battle?.url&&fs.existsSync(path.join(root,b.battle.url)),k+' can be struck');assert.ok(b.ground.armor.front>0&&b.ground.armor.side>0,k);
  const d=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,F.designPath(k)))));assert.equal(d.shipClass,'vehicle',k);assert.ok(!/fractal/i.test(JSON.stringify(d.name)),k+': the maker is named in the credits');}
 for(const k of ['havw_a6','hcvw_a6'])assert.ok(Y.blueprints[k].ground.speed>30,k+' runs on its wheels');
 assert.ok(Y.blueprints.at_ha.ground.guns[0].kt>1e6,'its main gun is the sustained beam');for(const k of ['broadsword_mavr_rail','scythe_havr_rail'])assert.match(Y.blueprints[k].ground.guns[0].name,/レールキャノン/,k);
});
test('an AT-AT and an AT-ST are their own designs, whichever others come near in size',()=>{
 assert.equal(G.vehicleProfile('atat').ref,'at_at');assert.equal(G.vehicleProfile('atst').ref,'at_st');
 // AT-ACT has the AT-AT's legs and side and AT-ST/A and AT-AR the AT-ST's, all within the 15 % of height that a design may differ
 const g=k=>plain(Y.blueprints[k].ground),off=(a,b)=>Math.abs(g(a).dims[2]/g(b).dims[2]-1);assert.ok(off('at_act','at_at')<.15&&off('at_st_a','at_st')<.15&&off('at_ar','at_st')<.15);
 for(const k of Object.keys(MADE))assert.equal(G.vehicleProfile('dv_'+k).ref,k,k+' is a vehicle of its own');
 assert.equal(R.VEHICLES.atat.dims.length,3);
});
test('the wording of a gun\'s origin has no part in what its figures hang on',()=>{
 const src=read('js/core.js');assert.match(src,/KEY_WORDS/);for(const k of ['recProw','recKeel','munBow','munTwin'])assert.match(String(C.FITS[k].evidence),/R24/,k);
 const f=C.FITS.recProw,was=f.evidence,key=C.profileModelKey();f.evidence='x';assert.equal(C.profileModelKey(),key);f.evidence=was;
});
