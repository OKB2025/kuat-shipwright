// The two Death Stars the user sent on 2026-12-30 (docs/death-star-examples-2026-12-30.md). The tests of the earlier Death Star, an example until 2026-12-05, went with it.
// Run: node --test tests/deathstar-example.cjs
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),crypto=require('node:crypto'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{run}=require('./helpers/trial-page.cjs')(root),KEYS=['deathstar','deathstar_guns'];
const gz=f=>zlib.gunzipSync(fs.readFileSync(path.join(root,f)));
test('the designs are the files the user sent, byte for byte',()=>{
 const sent={deathstar:'c1c7ef61c90f4956898c8c00f04d1d02c26d756d342a9b647c7a9f0d3e86f67b',deathstar_guns:'1ae8cfe6dab905b7cfebb77a43c8f6b7986cc416135adc56549ce62b0c3bbbc5'};
 for(const k of KEYS)assert.equal(crypto.createHash('sha256').update(gz(`assets/source/examples/${k}.json.gz`)).digest('hex'),sent[k],k);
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
