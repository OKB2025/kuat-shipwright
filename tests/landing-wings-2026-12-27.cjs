// 2026-12-27 (user「シャトルやガンシップなども製作して。…フラクタルの船があれば追加して」; docs/shuttles-gunships-2026-12-27.md): wings that fold to land (wing.land), and the six craft: what they are, and what they hang and carry.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{x,run}=require('./helpers/trial-page.cjs')(root),C=run('C'),Gfx=run('Gfx'),J=v=>JSON.parse(JSON.stringify(v));
const design=k=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,`data/examples/${k}/design.json.gz`)))),D=run('YardFleetData').designs;

// A hull with a drooping wing on either side, each with a lamp at its tip.
const winged=land=>{const s=C.newShip({...C.HULLS.block,L:40,W:12,H:8},'t','smallcraft');C.ensurePrimaryHull(s,{newDesign:true});const hull=s.parts[0],[cx,cy]=hull.c,ids=[];
 for(const z of [1,-1]){const id=s.nextId++,lamp=s.nextId++;ids.push(id);s.parts.push({id:lamp,k:'struct',label:'灯',c:[cx,cy-14,z*7.5],s:[1,1,1],taper:0,form:'box',yaw:0,offsetX:0,offsetZ:0},
  {id,k:'wing',c:[cx,cy-8,z*7.2],s:[10,.4,14],taper:0,form:'box',yaw:0,offsetX:0,offsetZ:0,wing:{thermal:'low',feed:0,reinf:0,foil:true,...(land?{land:true}:{}),axis:'x',stow:150,open:0,T:4,pivot:[cx,cy-1,z*7.2],members:{parts:[lamp],fits:[]}}});}
 return {s,ids};};

test('the setting is kept in the file; a wing without it is as before',()=>{
 const a=winged(true),t=C.deserialize(J(C.serialize(a.s)));for(const id of a.ids)assert.equal(t.parts.find(p=>p.id===id).wing.land,true);
 const b=winged(false),u=C.deserialize(J(C.serialize(b.s)));for(const id of b.ids)assert.ok(!('land' in u.parts.find(p=>p.id===id).wing));
 assert.ok(!('landRise' in Gfx.fleetGeometry(u)),'an S-foil has no landing pose');
});
test('landing wings fly deployed, in battle or out of it; an S-foil starts closed',()=>{
 const u={p:{foils:[{id:1,T:2,land:true},{id:2,T:2}]}};C.foilInit(u);assert.deepEqual([...u.fo.d],[1,0]);C.foilStep(u,1,i=>i?1:0);assert.deepEqual([...u.fo.d],[.5,.5]);
});
test('folded, the ship reaches less far down and is narrower: the ground is met by its hull',()=>{
 const g=Gfx.fleetGeometry(C.deserialize(J(C.serialize(winged(true).s)))),r=g.landRise;assert.equal(r.y.length,9);assert.equal(r.y[0],0);for(let i=1;i<9;i++)assert.ok(r.y[i]>=r.y[i-1]-1e-6);
 assert.ok(r.y[8]>8,'the wings hung 11 m below the hull');assert.ok(Math.abs(r.z[0]-(g.bounds[5]-g.bounds[2])/2)<1e-6);
});
test('a wing that folds beside another that folds is not said to strike what the other carries',()=>{
 const {s,ids}=winged(true),t=C.deserialize(J(C.serialize(s))),w=t.parts.find(p=>p.id===ids[0]);assert.ok(!C.foilSweep(t,w).hits.some(h=>h.name.startsWith('灯')));
});

const ATAT=[27.4,10.72,22.72],FATAT=[27.26,11.18,22.63]/* the Fractalsponge one */,KEYS={theta_barge:['smallcraft',54.1,1],zeta_carryall:['smallcraft',20.6,1],chi_dropship:['corvette',148.9,2],laav_i:['smallcraft',17.9,0,30],sentinel_lander:['smallcraft',38.1,0,75],lambda_shuttle:['smallcraft',20.2,0,21]};
test('the six craft are bundled at their sizes; the carriers take their AT-ATs, of either make; the shuttles have their troops\' seats',()=>{
 const B=run('YardFleetData').blueprints;for(const [k,[cls,len,n,troops=0]] of Object.entries(KEYS)){assert.ok(B[k],k+' bundled');const s=C.deserialize(design(k));assert.equal(s.shipClass,cls,k);
  const L=k==='chi_dropship'?D[k].p.len:B[k].craft.dims[0];assert.ok(Math.abs(L-len)<.2,`${k}: ${L} m`);
  for(const d of [ATAT,FATAT])assert.equal(C.clampList(s).reduce((a,m)=>a+C.clampFit(m,d).n,0),n,k+': what it hangs');
  if(troops)assert.ok(s.parts.some(p=>p.k==='hangar'&&p.troopSeats),k+': a cabin');}
 const p=D.chi_dropship.p;assert.ok(p.clamps.liftT>C.motionMassKg(p)/1000,'its lift bears the two it plans');assert.ok(p.foils.length===4&&p.foils.every(f=>f.land));
});
test('folded, the wings of the three strike nothing',()=>{
 for(const k of ['chi_dropship','sentinel_lander','lambda_shuttle']){const s=C.deserialize(design(k));C.refreshPlacementGeometry(s);for(const w of s.parts.filter(C.isFoil))assert.deepEqual(J(C.foilSweep(s,w).hits),[],k+' '+w.label);}
});
