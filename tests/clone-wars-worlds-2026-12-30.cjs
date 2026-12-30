'use strict';
// 2026-12-30 (user「ほかの戦場の星も足す」; docs/clone-wars-worlds-2026-12-30.md): the twenty worlds of the Clone Wars that the map lacked: where they stand, whose they are, the ways to them, what a fleet and an army find there, and that nothing kept before is lost.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),cx=vm.createContext({console,performance});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(read(f),cx,{filename:f});
const {G,R,W}=vm.runInContext('({G:Galaxy,R:Rts,W:World})',cx),app=read('js/app.js'),plain=v=>JSON.parse(JSON.stringify(v));
// key: [square of the atlas, region, Clone Wars, Civil War]
const WANT={gwori:['K4','outer','cis','empire'],yarille:['K6','outer','republic','empire'],janfathal:['K6','outer','cis','empire'],yout:['L7','mid','neutral','empire'],maridun:['Q6','outer','neutral','empire'],balmorra:['M10','colonies','cis','empire'],antar:['N12','inner','cis','empire'],
 lanos:['Q14','mid','republic','empire'],nexusortai:['Q14','mid','cis','empire'],queel:['P15','mid','cis','empire'],falleen:['P15','mid','cis','empire'],pastil:['S15','outer','republic','empire'],ryndellia:['O17','mid','republic','neutral'],bestine:['M14','inner','republic','empire'],
 vassek:['I17','outer','cis','neutral'],tibrin:['L18','mid','cis','empire'],agomar:['M18','outer','republic','empire'],clakdor:['M18','outer','contested','empire'],sluisvan:['M19','outer','cis','empire'],ortoplutonia:['P19','outer','neutral','neutral']},KEYS=Object.keys(WANT);
const planet=k=>{const v=G.BY[k].v;return W.planetOf({name:k,planet:{gal:k,kind:v.k,look:v.look||null,ring:v.ring||null,radius:v.r}});};

test('twenty worlds, each in the square of the atlas its sources give, on its side in both eras',()=>{
 assert.equal(KEYS.length,20);const col='CDEFGHIJKLMNOPQRSTU';
 for(const [k,[sq,region,cw,gcw]] of Object.entries(WANT)){const s=G.BY[k];assert.ok(s,k);assert.equal(col[Math.floor(s.at[0])]+(Math.floor(s.at[1])+1),sq,k);assert.equal(s.region,region,k);assert.equal(G.allegiance('cw',k),cw,k);assert.equal(G.allegiance('gcw',k),gcw,k);assert.ok(s.short&&s.note&&s.v.r>2e6,k);}
 assert.equal(new Set(G.SYSTEMS.map(s=>s.name)).size,G.SYSTEMS.length,'no two of one name');
 let near=9;for(const k of KEYS)for(const s of G.SYSTEMS)if(s.key!==k)near=Math.min(near,Math.hypot(s.at[0]-G.BY[k].at[0],s.at[1]-G.BY[k].at[1]));assert.ok(near>.1,'none on top of another: '+near);
 for(const k of ['gwori','clakdor','queel'])assert.equal(G.territoryAt('cw',G.BY[k].at),'cis',k);
});
test('every one of them is reached from Coruscant, and the great routes go on through the new ones',()=>{
 for(const k of KEYS){assert.ok((G.ADJ[k]||[]).length>=(k==='yarille'?2:1),k);const a=G.itinerary('coruscant',k),b=G.itinerary(k,'coruscant');assert.ok(a?.segments.length&&a.final===k,k);assert.ok(b?.segments.length&&b.final==='coruscant',k);}
 const on=(r,...l)=>{const p=plain(G.ROUTE_BY[r].path).filter(x=>typeof x==='string');assert.equal(p.join().includes(l.join()),true,p.join());};
 on('spine','hosnianprime','bestine','yagdhul');on('rimma','sullust','agomar','eriadu','clakdor','sluisvan','dagobah');
});
test('each has its battle of the Clone Wars, with two sides that can fight it',()=>{
 for(const k of KEYS){const b=G.BATTLES[k];assert.ok(b,k);assert.equal(b.era,'クローン戦争',k);assert.deepEqual([b.own,b.foe].sort(),['cis','republic'],k);
  const w=R.createWorld({mode:'test',region:k,seed:13,sides:[{faction:b.own,ai:false},{faction:b.foe,ai:false}],fleets:[]}),s=w.sector.systems.find(s=>s.gal===k);assert.ok(s,k);assert.notEqual(w.sides[0].start,w.sides[1].start,k);}
});
test('an army finds ground on each of them, of the kind that is told of it',()=>{
 const share=k=>{const w=W.of(planet(k));assert.ok(w,k);return plain(w.share);};
 for(const k of KEYS)share(k);
 for(const k of ['bestine','tibrin','antar'])assert.ok(share(k).sea>.6,k);assert.ok(share('maridun').grass>.5);assert.ok(share('queel').swamp>.3);assert.ok(share('ortoplutonia').sea===undefined||share('ortoplutonia').sea<.05);
 for(const k of KEYS){const ids=R.sceneForKey(k,G.BY[k].v.r).moons.map(m=>m.id),S=G.SKIES[k];for(const id of Object.keys(S?.look||{}))assert.ok(ids.includes(id),`${k} ${id}`);}
 assert.ok(R.sceneForKey('ortoplutonia',5.6e6).moons.some(m=>m.id==='pantora'),'Pantora goes round Orto Plutonia');
});
test('a mission kept before is taken up as it was, and one kept with a new world too',()=>{
 const from=app.indexOf('function msNavigationNormalize'),src=app.slice(from,app.indexOf('\n',from)),run=st=>{const c=vm.createContext({Galaxy:G,voyObTgs:o=>o.tgs,st});return plain(vm.runInContext(`${src};msNavigationNormalize(st)`,c));};
 // a jump under way before the map grew: the same place, the same end, by the ways there are now
 const old=run({home:'coruscant',at:{a:'yagdhul'},ob:{tgs:[{id:'a'}]},navigation:{a:{version:1,final:'eriadu',stop:'yagdhul',remaining:['sullust','eriadu'],waiting:true}}});assert.equal(old.a.final,'eriadu');assert.equal(old.a.stop,'yagdhul');assert.equal(old.a.remaining.at(-1),'eriadu');
 const now=run({home:'coruscant',at:{a:'kuat'},ob:{tgs:[{id:'a'}]},navigation:{a:{version:1,final:'sluisvan',stop:'kuat',remaining:[],waiting:true}}});assert.equal(now.a.final,'sluisvan');
 // the 84 there were are all there still, under their keys
 for(const k of ['coruscant','kuat','saleucami','yavin','rishi','kaliida','kamino','terminus','csilla'])assert.ok(G.BY[k],k);assert.equal(G.SYSTEMS.length-KEYS.length,84);
});
test('the areas that were there keep every system under its number, and the new worlds stand after them in a theatre',()=>{
 // a scenario kept before names systems by number (start, deploy.sys, siege.sys); the numbers are those of main before the change (faa3af90)
 const crypto=require('node:crypto'),h=crypto.createHash('sha256');
 for(const k of Object.keys(R.REGIONS).filter(k=>!WANT[k]).sort())for(const seed of [13,4242]){const S=R.makeSector(k,seed),n=S.systems.findIndex(s=>WANT[s.gal]),m=n<0?S.systems.length:n;
  if(n>=0){assert.ok(k.startsWith('th_'),k);for(const s of S.systems.slice(n)){assert.ok(WANT[s.gal],`${k} ${s.name}`);assert.ok(s.links.length>0,s.name);for(const q of S.systems)if(q!==s)assert.ok(Math.hypot(q.pos[0]-s.pos[0],q.pos[1]-s.pos[1])>20,`${s.name} ${q.name}`);}}
  h.update(JSON.stringify([k,S.systems.slice(0,m).map(s=>[s.id,s.name,s.pos.map(x=>+x.toFixed(3)),s.pop,s.star,s.planet.kind]),S.edges.filter(e=>e.a<m&&e.b<m).map(e=>[e.id,e.a,e.b,e.kind]),S.starts]));}
 assert.equal(h.digest('hex').slice(0,16),'2e7274f8734bb30b');
 const late=k=>plain(G.theaterBox(G.THEATER_BY[k]).late);assert.deepEqual(late('th_outerrim').sort(),['agomar','clakdor','sluisvan','tibrin']);assert.equal(late('th_kaliida').length,5);
});
