'use strict';
// 2026-12-27 (user「シャトルはフラクタルにないものも調べて作って」; docs/more-shuttles-2026-12-27.md): the nine craft that are not on Fractalsponge's site, and a door's own colour (hatch.paint).
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{run}=require('./helpers/trial-page.cjs')(root),C=run('C'),Gfx=run('Gfx'),J=v=>JSON.parse(JSON.stringify(v));
const design=k=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,`data/examples/${k}/design.json.gz`)))),data=run('YardFleetData'),D=data.designs,B=data.blueprints;
// key: class, faction, length, troops' cabin with a way out, wings (legs, claws) that move to land
const KEYS={laat_i_gunship:['smallcraft','republic',18,true,0],laat_c_carrier:['smallcraft','republic',28.8,false,0],c9979_lander:['corvette','cis',177.1,true,0],nu_shuttle:['smallcraft','republic',19,true,4],rho_shuttle:['smallcraft','republic',23.8,true,2],
 hmp_gunship:['smallcraft','cis',14.2,false,0],kappa_shuttle:['smallcraft','republic',35.1,true,0],droch_boarder:['smallcraft','cis',18.5,true,4],sheathipede_shuttle:['smallcraft','cis',14.3,true,4]},ship={};
for(const k of Object.keys(KEYS))ship[k]=C.deserialize(design(k));

test('the nine are bundled at their sizes, for their side, with a way out for those they carry',()=>{
 for(const [k,[cls,side,len,ramp,foils]] of Object.entries(KEYS)){const s=ship[k],L=D[k]?.p.len??B[k].craft.dims[0];assert.equal(s.shipClass,cls,k);assert.equal(s.faction,side,k);assert.ok(Math.abs(L-len)<.3,`${k}: ${L} m`);
  assert.equal(!!C.troopRamp(s),ramp,k+': a door to walk out by');assert.equal(s.parts.filter(C.isFoil).filter(p=>p.wing.land).length,foils,k);}
});
test('what folds to land strikes nothing',()=>{
 for(const k of ['nu_shuttle','rho_shuttle','droch_boarder','sheathipede_shuttle']){const s=ship[k];C.refreshPlacementGeometry(s);for(const w of s.parts.filter(C.isFoil))assert.deepEqual(J(C.foilSweep(s,w).hits),[],k+' '+w.label);}
});
test('the LAAT/i has four beams of its own; the LAAT/c hangs one AT-TE; the HMP flies by a droid brain',()=>{
 const beams=ship.laat_i_gunship.fits.filter(f=>C.gunModeOf(f)==='beam');assert.equal(beams.length,4);for(const f of beams)assert.ok(C.fitSpec(f).gunRule.beam.burnKt>1000);
 assert.equal(C.clampList(ship.laat_c_carrier).reduce((n,m)=>n+C.clampFit(m,[22.1,12.95,10.2]).n,0),1);assert.ok(ship.hmp_gunship.fits.concat(ship.hmp_gunship.parts).some(q=>q.k==='droidbrain'));
});
test('every gun and launcher of the shuttles and gunships has its seat and an open muzzle: it counts in battle',()=>{
 for(const k of [...Object.keys(KEYS),'theta_barge','zeta_carryall','chi_dropship','laav_i','sentinel_lander','lambda_shuttle','jv7_shuttle','gamma_transport']){const s=C.deserialize(design(k)),arms=s.fits.filter(f=>C.fitSpec(f).cat==='w');C.remount(s,{keepFitPose:true});assert.deepEqual(J(arms.filter(f=>f.float).map(f=>f.id+' '+f.k)),[],k);
  const c=B[k]?.craft;if(c&&arms.some(f=>C.fitSpec(f).tt>0))assert.ok(c.craft.systems.laserUnits>0,k+': its guns in the fleet battle');}
});
test('they are at hand to be chosen, and change no side\'s air wing by themselves',()=>{
 const R=run('Rts');for(const side of ['republic','cis','empire','rebel'])for(const k of R.factionCraftMix(side))assert.ok(!Object.hasOwn(KEYS,R.CRAFT[k].example),`${side}: ${R.CRAFT[k].name}`);
});
test('a door\'s colour is kept in the file, and anything else in its place is not',()=>{
 const t=J(C.serialize(ship.nu_shuttle));assert.match(t.hatches[0].paint,/^#[0-9a-f]{6}$/);t.hatches[0].paint='#ABCDEF';assert.equal(C.deserialize(J(t)).hatches[0].paint,'#abcdef');
 for(const bad of ['red','#12',7,null,'#12345g']){t.hatches[0].paint=bad;assert.ok(!('paint' in C.deserialize(J(t)).hatches[0]),String(bad));}
});
test('a coloured door is drawn in its colour, thin on a small opening; without one it is drawn as before',()=>{
 const g=paint=>{const t=J(C.serialize(ship.nu_shuttle));if(paint)t.hatches[0].paint=paint;else delete t.hatches[0].paint;const s=C.deserialize(t),q=Gfx.fleetGeometry(s);return {s,geo:q.meshes['slideDoor_'+s.hatches[0].id+'_f'].geo};},span=e=>{let lo=Infinity,hi=-Infinity;for(let i=0;i<e.n;i++){lo=Math.min(lo,e.pos[i*3]);hi=Math.max(hi,e.pos[i*3]);}return hi-lo;},
  has=(e,c)=>{const k=e.col instanceof Float32Array?255:1;for(let i=0;i<e.n;i++)if(c.every((v,j)=>Math.abs(e.col[i*4+j]*k-v)<1.5))return true;return false;};
 const own=g('#8e1b20'),old=g(null);assert.ok(has(own.geo,[142,27,32]));assert.ok(!has(old.geo,[142,27,32]));assert.ok(span(old.geo)>.9,'the leaf of a great ship\'s gate: '+span(old.geo));assert.ok(span(own.geo)<.5*span(old.geo),`${span(own.geo)} of ${span(old.geo)}`);assert.equal(own.geo.ni,old.geo.ni);
});
