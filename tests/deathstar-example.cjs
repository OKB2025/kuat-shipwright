// The two Death Stars the user sent on 2026-12-30 (docs/death-star-examples-2026-12-30.md). The tests of the earlier Death Star, an example until 2026-12-05, went with it.
// Run: node --test tests/deathstar-example.cjs
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),crypto=require('node:crypto'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{run}=require('./helpers/trial-page.cjs')(root),KEYS=['deathstar','deathstar_guns'];
const gz=f=>zlib.gunzipSync(fs.readFileSync(path.join(root,f)));
// The record of the bundled craft they carry is brought up to date with the other examples' (build-user-examples.cjs --carried); the rest is the text the user sent.
test('the designs are what the user sent, but for the record of the craft they carry',()=>{
 const sent={deathstar:'9296e33728b719771c390071359d3a8df983755efe3742f070ec7be29fee8aab',deathstar_guns:'b9093aac9e22c36bd3c30ffb45298f7fd2cf0f9a47636b3899c51a146e6f5f83'};
 for(const k of KEYS){const {plannedAir,...rest}=JSON.parse(gz(`assets/source/examples/${k}.json.gz`));assert.equal(crypto.createHash('sha256').update(JSON.stringify(rest)).digest('hex'),sent[k],k);assert.ok(plannedAir.length>0,k);}
});
test('they are battle stations of the Empire, 160 km across, whose superlaser gives 53 ZT',()=>{
 for(const k of KEYS){const d=run(`(({name,faction,cls,p,info})=>({name,faction,cls,len:info.len,station:!!p.cls.station,sw:p.sw.map(w=>[w.k,w.Emax,w.d])}))(YardFleetData.designs.${k})`);assert.equal(d.faction,'empire',k);assert.equal(d.cls,'バトルステーション',k);assert.ok(Math.abs(d.len-160000)<2000,k+' '+d.len);assert.equal(d.station,true);assert.equal(d.sw.length,1);assert.equal(d.sw[0][0],'slaser');assert.ok(Math.abs(d.sw[0][1]-5.3e10)<1e6,k+' '+d.sw[0][1]);}
});
test('the second one carries the 147,000 guns on its skin as numbers',()=>{
 const n=k=>(JSON.parse(gz(`assets/source/examples/${k}.json.gz`)).districts?.counts||[]).reduce((a,q)=>a+q.count,0);assert.equal(n('deathstar'),0);assert.equal(n('deathstar_guns'),147000);
});
test('they are in the list of designs and in the list of ships to put out in a trial, and in no fleet',()=>{
 run('voyEnsureExamples()');const all=run('fleetOptions(true)'),fleet=run('fleetOptions(false)'),designs=run("filesState.tab='ex';filesHTML()");
 for(const k of KEYS){assert.ok(all.includes(`"${k}"`),k);assert.ok(designs.includes(k),k);assert.equal(fleet.includes(`"${k}"`),false,k);assert.equal(run(`voyPool().some(d=>d.key==='${k}')`),false,k);}
 for(const scale of ['small','standard','large','decisive'])for(const seed of [3,7])assert.equal(run(`voyObShips(voyAutoOrbat('empire','${scale}',R.rng(${seed}))).some(s=>/^deathstar/.test(s.key))`),false,scale);
});
