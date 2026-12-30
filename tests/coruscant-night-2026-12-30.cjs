'use strict';
// The lamps of Coruscant's night side (docs/coruscant-night-2026-12-30.md): what the program has to keep to.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'..','js/gfx.js'),'utf8'),a=src.indexOf('const FS_PLANET = `'),fsp=src.slice(a,src.indexOf('`;',a));
test('every function of the planet program is written once and before it is used',()=>{
 for(const f of ['kh','lit','netAt','road','cityNet','dots','cityNight','coruscant','kuatLamps','lines','vn']){
  const def=[...fsp.matchAll(new RegExp(`(?:float|vec2|vec3) ${f}\\(`,'g'))];assert.equal(def.length,1,f);
  assert.ok(fsp.search(new RegExp(`(?<!(?:float|vec2|vec3) )\\b${f}\\(`))>def[0].index,`${f} is used before it is written`);}
});
test('the day side works out no lamps, and where it is wholly night and near the day city is left out',()=>{
 const f=fsp.slice(fsp.indexOf('vec3 coruscant('),fsp.indexOf('// Kuat: oceans'));
 assert.match(f,/if\(night\*far>0\.0\)lamps=cityNight/);assert.ok(f.indexOf('if(day<=0.0&&far>0.98)')<f.indexOf('float region='));
});
test('no picture file is added for it',()=>assert.doesNotMatch(fsp.slice(fsp.indexOf('float lit('),fsp.indexOf('vec3 coruscant(')),/texture2D/));
