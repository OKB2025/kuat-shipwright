// 2026-12-25 Two orders of the user's on the bundled designs (docs/examples-reset-2026-12-05.md): the Allegiance's main tiers are armoured like the top of its hull (「船体上面の装甲と同レベル」), and the
// hangar of the two Dreadnaughts reaches the deck that has the hatches (「直す」), so that all twelve of their craft get out, not the four that stood on it.
'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),x=vm.createContext({console,performance}),source=k=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/examples',k+'.json.gz'))));
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),x,{filename:f});
const {C,D}=vm.runInContext('({C:Core,D:YardFleetData.designs})',x),DENSE=4990.5828;

test('the Allegiance: the roofs of the tiers carry the plate of the hull\'s top beside them, the walls that lean carry it by their slope, the other faces 0.45 m',()=>{
 const d=source('allegiance'),by=new Map(d.parts.map(p=>[p.id,p])),BRIDGE=[1202,1212,22110,22111,22115],tiers=d.parts.filter(p=>p.faceArmor&&p.id>1006&&!BRIDGE.includes(p.id));assert.equal(tiers.length,62);
 for(const id of [1,1006,...BRIDGE])for(const a of Object.values(by.get(id).faceArmor))assert.deepEqual(a,{t:.6,d:7.8},'the hull (its strips lie on it), the reactor\'s dome and the bridge stay as they came: '+id);
 // The strips of the hull's top, from the stern: 160…601 m 1.8 m, …1,122 m 2.4 m, …1,650 m 6.5 m.
 const ROOF={1.8:[1038,1039,1068,1069,1074,1075,1080,1081,1086,1087,1102,1103,1108,1109,1110,1111],2.4:[1022,1023,1030,1031,1044,1045,1050,1051,1056,1057,1062,1063,1113,1114,1117,1118,2022,2023,2024,2025],6.5:[1014,1015]};
 for(const [t,ids] of Object.entries(ROOF))for(const id of ids)assert.deepEqual(by.get(id).faceArmor.top,{t:+t,d:DENSE},'roof '+id);const roofs=new Set(Object.values(ROOF).flat());
 for(const p of tiers)for(const [f,a] of Object.entries(p.faceArmor)){assert.ok(a.t>=.45,p.id+' '+f);if(a.d!==DENSE)assert.equal(a.t,.45,'thinner than 0.45 m only by its density: '+p.id+' '+f);if(f==='top'&&!roofs.has(p.id))assert.equal(a.t,.45,p.id+' top');}
 assert.deepEqual(tiers.flatMap(p=>Object.entries(p.faceArmor).filter(([,a])=>a.d!==DENSE).map(([f])=>p.id+f)),['1034stbd','1035port','1110port','1111stbd'],'the only thinned ones: walls that lean by 0.5 and 0.8 degrees (docs/allegiance-tier-armor-2026-12-25.md); the great deck\'s long walls (1052, 1053), 0.1 degree, are plain sides');
 assert.deepEqual([1010,1014,1018,1022].map(id=>by.get(id).faceArmor.stbd.t),[17.45,13.31,9.98,9.34],'the steep front steps of the wedge');for(const [a,b] of [[1010,1011],[1014,1015],[1018,1019],[1022,1023]])assert.equal(by.get(a).faceArmor.stbd.t,by.get(b).faceArmor.port.t,'port as starboard');
 assert.equal(d.armor.composite,247);const p=D.allegiance.p;assert.ok(Math.abs(p.len-2200)<30);
});
test('both Dreadnaughts: the structure round the deck follows the ship\'s own division, and the hangar feeds the deck',()=>{
 for(const k of ['dreadnaught','dreadnaught_vwing']){const d=source(k),find=(z,id)=>!z||typeof z!=='object'?null:z.id===id?z:find(z.a,id)||find(z.b,id);assert.equal(d.parts.find(p=>p.id===111).zoneFill,undefined,k);assert.equal(find(d.zones.root,6).kind,'empty',k);assert.equal(d.zoneContents['6'],undefined);
  assert.ok(Math.abs(D[k].p.deckFeed-.1782)<.0005,k+' '+D[k].p.deckFeed);}
});
test('all twelve of a Dreadnaught\'s craft get out in a battle',()=>{
 const ship=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/x_wing_remodel/design.json.gz')))));C.remount(ship,{keepFitPose:true});C.syncCompartments(ship);const wing=C.fleetProfile(C.computeStats(ship),ship.name,ship);
 for(const [k,craft] of [['dreadnaught','x_wing_remodel'],['dreadnaught_vwing','x_wing_remodel']]){
  const a=C.fleetUnit('a',k,D[k].p,0),e=C.fleetUnit('z',k,D[k].p,1);a.pos=[-60000,0,0];e.pos=[60000,0,0];e.yaw=Math.PI;const B=C.fleetBattle([a,e],true);B.seed=3;a.order={...a.order,launch:true};
  C.fleetAirSetup(B,[{home:'a',type:craft,count:12}],{[craft]:{p:wing}},{});const seen=new Set();for(let i=0;i<4*200/* s */&&seen.size<12;i++){C.fleetTick(B,.25);for(const u of B.units)if(u.sortie&&u.team===0)seen.add(u.id);}
  assert.equal(seen.size,12,k+': out after '+B.time.toFixed(0)+' s');}
});
