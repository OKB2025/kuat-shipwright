const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test'),{C}=require('../scripts/update-ship-examples.cjs').loadRuntime(path.join(__dirname,'..'));
const copy=x=>JSON.parse(JSON.stringify(x));
// Rewritten 2026-12-05 for the parts consolidation (docs/parts-consolidation-2026-12-05.md, decision 5: the four bridge pods are retired). This test moved the
// Imperial hangar-control pod to the castle wall (C.relocateImperialHangarControl, an example builder) and checked that no gun moved. A saved design now loses
// its pods on load, so there is no pod left to move; the examples are not built any more (docs/examples-reset-2026-12-05.md). What still holds, and what this
// checks: the factory blueprints' two pods (hangar control #39, air control #127) and their links go on load, and every gun keeps its id and pose.
for(const key of ['imperial','imperial2'])test(key+' factory blueprint loses its retired pods on load and keeps every gun fixed',()=>{
 const raw=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname,'..','assets/source',key+'-2300g-factory-blueprints',key+'.json.gz'))));
 assert.deepEqual(raw.fits.filter(f=>/^pod/.test(f.k)).map(f=>[f.id,f.k]),[[39,'podHangar'],[127,'podAir']],'the source still holds the two pods');
 const guns=copy(raw.fits.filter(f=>C.FITS[f.k]?.cat==='w')),s=C.deserialize(raw);
 assert.equal(s.fits.some(f=>/^pod/.test(f.k)),false);assert.equal(s.consolidatedParts.pods,2);
 assert.equal((s.links||[]).some(l=>['f39','f127'].includes(l.from)||['f39','f127'].includes(l.to)),false,'no link points at a removed pod');
 const after=s.fits.filter(f=>C.FITS[f.k]?.cat==='w');assert.equal(after.length,guns.length);
 for(const gun of guns){const now=after.find(f=>f.id===gun.id);assert.ok(now,'gun '+gun.id);assert.equal(now.k,gun.k);for(const field of ['p','n','q'])if(Array.isArray(gun[field]))assert.ok(gun[field].every((x,i)=>Math.abs(x-now[field][i])<1e-9),'gun '+gun.id+' '+field);}
});
