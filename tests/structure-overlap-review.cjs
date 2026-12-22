const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});const C=vm.runInContext('Core',cx),plain=x=>JSON.parse(JSON.stringify(x)),near=(a,b,why='structural material differs',tol=1e-8)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=Math.max(1e-6,Math.abs(b)*tol),`${why}: ${a} != ${b}`);
// 2026-12-21 #170 (expectation changed; user「大重量の燃料タンクを支えられるレベルには艦内構造や設備なども重くして」→「8 倍」): structure and equipment weigh C.STRUCTURE_MASS_FACTOR (8) times their tabled density: SD is what a cubic metre of structure weighs.
const SM=C.STRUCTURE_MASS_FACTOR,SD=C.K.structDens*SM;
function ship(assembly=true){const s=C.newShip({L:300,W:200,H:160,assembly,plan:'rect',sec:'rect',bowW:1,bowH:1,stern:1},'Structural union review');s.parts=[];s.fits=[];s.nextId=1;s.armor={hull:0,cit:0};s.detail=0;return s;}
function box(s,c=[100,40,0],size=[100,40,60],opt={}){const p=C.placePart(s,'struct',c,size,{form:'box',...opt},false);assert.ok(p?.id);return p;}
// 2026-11-26 expectation changed (the repulsorlift is carried for the mass without a part: user decision 2026-11-26, C.REPULSORLIFT): S.mass was volume x structDens -> S.mass less the carried lift's own mass (S.repulsorlift.mass) is volume x structDens; S.cost was the rounded build cost of the material -> the build cost plus the lift's price (S.repulsorlift.cost = volume x 1 + 3500), rounded to whole credits as S.cost is. Tolerances unchanged.
function uniform(S,p,volume,why){near(S.mass-S.repulsorlift.mass,volume*SD,why+' mass',1e-6);near(S.cost,Math.round(C.partBuildCost(p,volume)+S.repulsorlift.cost),why+' cost',1e-6);}
function material(S,id,volume){near(S.info[id]?.materialVolume,volume,'owned material volume for part'+id,1e-6);}

test('coincident structural objects retain editable geometry while shared material is charged once',()=>{
 const s=ship(),a=box(s),original=plain(C.serialize(s).parts[0]),single=C.computeStats(s),b=box(s);const S=C.computeStats(s);near(S.mass,single.mass,'duplicate geometry cannot create a second material mass');near(S.cost,single.cost,'duplicate geometry cannot create a second material bill');near(S.hp,single.hp,'the same shared material cannot create an extra structural HP budget');uniform(S,a,240000,'coincident boxes');assert.equal(s.parts.length,2);assert.deepEqual(plain(C.serialize(s).parts.find(p=>p.id===a.id)),original);near(C.partVolume(a),240000,'full requested object volume stays available to the editor');near(C.partVolume(b),240000);material(S,a.id,240000);material(S,b.id,0);const loaded=C.deserialize(C.serialize(s));const after=C.computeStats(loaded);near(after.mass,S.mass);near(after.cost,S.cost);assert.equal(loaded.parts.length,2);
});

test('a partial structural intersection contributes only its exclusive material and never depends on array order',()=>{
 const s=ship(),a=box(s),b=box(s,[150,40,0]),before=plain(C.serialize(s).parts),S=C.computeStats(s);uniform(S,a,360000,'100×40×60 plus100×40×60 minus50×40×60');material(S,a.id,240000);material(S,b.id,120000);s.parts.reverse();const reordered=C.computeStats(s);near(reordered.mass,S.mass);near(reordered.cost,S.cost);material(reordered,a.id,240000);material(reordered,b.id,120000);assert.deepEqual(plain(C.serialize(s).parts).sort((a,b)=>a.id-b.id),before.sort((a,b)=>a.id-b.id));
});

test('touching or separated structural solids keep their complete material instead of shrinking contact neighbors',()=>{
 for(const x of [200,210]){const s=ship(),a=box(s),b=box(s,[x,40,0]),S=C.computeStats(s);uniform(S,a,480000,'non-overlapping boxes');near(C.partVolume(a),240000);near(C.partVolume(b),240000);assert.equal(s.parts.length,2);}
});

// 2026-11-14 user decision: light structures are abolished. A light flag changes nothing: the earlier part owns the overlap.
test('a light flag changes nothing: the earlier block owns coincident material without depending on source array order',()=>{
 // 2026-11-26 expectation changed (the repulsorlift is carried for the mass without a part: user decision 2026-11-26, C.REPULSORLIFT): S.mass was 240000 x structDens -> S.mass less the carried lift's own mass is that; S.cost was the rounded build cost of 240000 m3 -> the build cost plus the lift's price (S.repulsorlift.cost), rounded as S.cost is.
 const s=ship(),first=box(s);first.light=true;const second=box(s),S=C.computeStats(s);near(S.mass-S.repulsorlift.mass,240000*SD,'coincident material is counted once at the structure density');near(S.cost,Math.round(C.partBuildCost(first,240000)+S.repulsorlift.cost));material(S,first.id,240000);material(S,second.id,0);s.parts.reverse();const again=C.computeStats(s);near(again.mass,S.mass);near(again.cost,S.cost);material(again,first.id,240000);material(again,second.id,0);
});

test('rotated and cut solids use their actual closed material rather than overlapping world bounding boxes',()=>{
 const rotation={yaw:31,pitch:17,roll:23},s=ship(),a=box(s,[100,100,0],[100,40,60],rotation),b=box(s,C.worldStruct(a,[50,0,0]),[100,40,60],rotation),S=C.computeStats(s);uniform(S,a,360000,'rigidly rotated partial union');material(S,a.id,240000);material(S,b.id,120000);
 const cut=ship(),first=box(cut),second=box(cut);cut.solidCuts.push(C.normalizeSolidCut({id:cut.nextId++,shape:'box',c:[100,40,0],s:[20,80,80],structures:true}));const after=C.computeStats(cut);uniform(after,first,192000,'two coincident boxes sharing a20m through cut');material(after,first.id,192000);material(after,second.id,0);assert.equal(cut.parts.length,2);
});

test('hull-owned material is not billed again and independent native equipment keeps its full physical mass and output',()=>{
 const hull=ship(false),empty=C.computeStats(hull),inside=box(hull,[150,80,0],[20,20,20]),covered=C.computeStats(hull);near(covered.mass,empty.mass,'structure entirely inside existing hull material');near(covered.cost,empty.cost,'existing hull material is not purchased twice');material(covered,inside.id,0);near(C.partVolume(inside),8000);
 // 2026-11-26 expectation changed (the repulsorlift is carried for the mass without a part: user decision 2026-11-26, C.REPULSORLIFT): duplicate.mass - base.mass was the generator's volume x density -> the same difference with each design's carried lift mass taken off first (the lift for the generator's mass is not generator material).
 const s=ship(),host=box(s),device={id:s.nextId++,k:'gen',c:[100,40,0],d:10};s.parts.push(device);const native=plain(C.serialize(s).parts.find(p=>p.id===device.id)),V=C.partVolume(device),one=C.computeStats(s);box(s);const duplicate=C.computeStats(s);near(duplicate.mass,one.mass,'structural union does not remove native generator mass');near(duplicate.cost,one.cost);near(duplicate.power,one.power,'native generation is unchanged by structural ownership');near(C.partVolume(device),V);assert.deepEqual(plain(C.serialize(s).parts.find(p=>p.id===device.id)),native);const clear=ship(),bare=box(clear),base=C.computeStats(clear);near((duplicate.mass-duplicate.repulsorlift.mass)-(base.mass-base.repulsorlift.mass),V*C.PARTS.gen.dens*C.STRUCTURE_MASS_FACTOR,'native equipment contributes its entire own material');assert.equal(s.parts.length,3);near(C.partVolume(host),240000);near(C.partVolume(bare),240000);
});
