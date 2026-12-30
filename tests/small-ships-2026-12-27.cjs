// 2026-12-27 (user, KUAT_small_ships.zip; docs/small-ships-2026-12-27.md): the seventeen small ships the user handed over are bundled as they came, are offered in the fleet battles and fight there.
// Run: node --test tests/small-ships-2026-12-27.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{run}=require('./helpers/trial-page.cjs')(root),C=run('C'),R=run('R'),data=run('YardFleetData'),D=data.designs,B=data.blueprints,J=v=>JSON.parse(JSON.stringify(v));
const gz=f=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,f)))),given=k=>gz(`assets/source/examples/${k}.json.gz`),stored=k=>gz(`data/examples/${k}/design.json.gz`);
// key: name, faction, parts, guns and launchers
const SHIPS={brahatok:["Braha'tok-class Gunship",'rebel'],charger_c70:['Consular-class Frigate (Charger c70 Retrofit)','republic'],consular:['Consular-class Cruiser','republic'],cr90:['CR90 Corvette','rebel'],dp20:['DP20 Corellian Gunship','rebel'],gr75:['GR-75 Medium Transport','rebel'],hammerhead:['Sphyrna-class Hammerhead Corvette','rebel'],jtype327:['J-type 327 Nubian Royal Starship','republic']};
const CRAFT={firespray31:['Firespray-31-class Patrol Craft','any'],skipray:['GAT-12 Skipray Blastboat','empire'],hwk290:['HWK-290 Light Freighter','rebel'],st70:['ST-70 Assault Ship','any'],starspeeder_1000:['StarSpeeder 1000','civil'],starspeeder_3000:['StarSpeeder 3000','civil'],vcx100:['VCX-100 Light Freighter','rebel'],yt1300:['YT-1300 Light Freighter','civil'],yt2400:['YT-2400 Light Freighter','civil']};
const ALL={...SHIPS,...CRAFT},KEYS=Object.keys(ALL),UNARMED=['consular','jtype327'];

test('the seventeen are listed with their names and sides, and nothing of the design moved between the file taken in and the one the game opens',()=>{
 for(const [k,[name,side]] of Object.entries(ALL)){const l=B[k].listing,a=given(k),b=stored(k);assert.equal(l.name,name);assert.equal(l.faction,side,k);assert.equal(a.faction,side,k);assert.equal(l.craft,k in CRAFT,k);
  for(const f of ['parts','hatches','hull','armor','zones','zoneContents','groups','paint'])assert.deepEqual(b[f],a[f],`${k}: ${f}`);
  const plain=l=>l.map(f=>Object.fromEntries(Object.entries(f).filter(([q,v])=>!(v===false&&(q==='float'||q==='launcherBlocked')))));assert.deepEqual(plain(b.fits),plain(a.fits),`${k}: fits`);if(!(k in CRAFT)){const p=D[k].p;assert.ok(D[k].info.mass>0&&D[k].info.cost>0&&p.shieldBuffer>0&&p.accel>0,k);}}
});
test('no part has lost its seat and no example has a fault the user must mend',()=>{
 for(const k of KEYS){const d=C.deserialize(stored(k));C.remount(d,{keepFitPose:true});C.syncCompartments(d);assert.ok(d.fits.every(f=>!f.float),k);const bad=C.computeStats(d).warnings.filter(w=>w.lv==='bad');assert.deepEqual(J(bad.map(w=>w.text)),[],k);}
});
test('the stand-ins of the user\'s weapons are the weapons of the list now, at the size and place they were drawn',()=>{
 const f=(k,q)=>stored(k).fits.filter(f=>f.k===q);assert.equal(f('cr90','ssTL200').length,4);assert.ok(f('cr90','ssTL200').every(q=>q.scale===.62));assert.equal(f('skipray','ssIon50').length,3);assert.deepEqual(['ssIon50','ssSeismic','ssTractor'].map(q=>f('firespray31',q).length),[1,1,1]);
 assert.ok(D.cr90.p.gunBandRules.close.some(r=>r.w>7.9e-4&&r.rangeM>9000)||Object.values(D.cr90.p.gunBandRules).flat().some(r=>r.rangeM>9000),'four 200 MT guns with their own reach');
});
test('the fleet battles offer them to their own side; the automatic fleets and the patrol know the warships, and no navy\'s air wing changed',()=>{
 run('voyEnsureExamples()');const pool=run('voyPool().map(d=>[d.key,d.faction])');for(const k of Object.keys(SHIPS))assert.ok(pool.some(([q,f])=>q===k&&f===SHIPS[k][1]),k);
 const doc=run('VOY_FLEET_DOCTRINE'),foes=f=>run(`PATROL_FOES['${f}']`);for(const k of ['brahatok','cr90','dp20','hammerhead','gr75'])assert.ok(doc.rebel.escorts.includes(k),k);assert.ok(doc.republic.escorts.includes('charger_c70'));
 for(const k of ['brahatok','cr90','dp20','hammerhead'])assert.ok(foes('rebel').includes(k),k);for(const k of ['charger_c70','hammerhead']){assert.ok(foes('republic').includes(k),k);assert.ok(run(`voyServes(voyDesign('${k}'),'republic')`),k);}
 for(const k of Object.keys(CRAFT)){const c=R.CRAFT[R.exampleCraftKeys[k]];assert.ok(c,k);assert.equal(c.faction,CRAFT[k][1]);}
 for(const f of ['empire','republic','cis','rebel'])for(const k of R.factionCraftMix(f))assert.ok(!(R.CRAFT[k].example in CRAFT),`${f}: ${R.CRAFT[k].example} flies where it is picked, not by default`);
});
const duel=(mine,foe)=>{const d=J(D[mine]),e=J(D[foe]);d.key='A';e.key='B';
 const w=R.createWorld({mode:'test',region:'kuat',seed:11,sensors:false,designs:[d,e],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'A',air:[]}],[{design:'B',air:[]}]]}),us=[...w.units.values()],a=us.find(u=>u.side===0),b=us.find(u=>u.side===1);
 w.groups.get(b.group).sys=a.sys;b.sys=a.sys;b.pos=C.add(a.pos,[6000,0,500]);R.orderGroup(w,a.group,{type:'attack',target:b.id});R.orderGroup(w,b.group,{type:'attack',target:a.id});assert.ok(a.shieldMax>0,mine);
 return{w,a,b,until(t,done){for(let s=0;s<t&&!done();s+=.5)R.tick(w,.5);for(const u of [a,b])for(const v of [u.shield,u.shieldMax,u.dmgDone,...u.pos])assert.ok(Number.isFinite(v),`${mine}: ${v}`);}};};
test('in the computed battle the armed ships wound a Gozanti, the unarmed ones do not fire, and none stands before a Dreadnaught',()=>{
 for(const k of Object.keys(SHIPS)){const g=duel(k,'gozanti');g.until(120,()=>g.a.dmgDone>0);assert.equal(g.a.dmgDone>0,!UNARMED.includes(k),k);
  const x=duel(k,'dreadnaught');if(UNARMED.includes(k))R.orderGroup(x.w,x.a.group,{type:'hold'});/* 2026-12-30 (fixture changed, docs/shot-size-2026-12-30.md): an unarmed one stood there only as long as it took a cruiser's fire to come in shots of no size, some of which always struck; in the shots of its guns, three struck a Nubian of 77 m before it was away at 2 km/s. It is told to stay */x.until(60,()=>x.a.dead);assert.ok(x.b.dmgDone>0&&x.a.dead,`${k} is lost to a cruiser`);}
});
test('each craft goes up from a carrier as a picked squadron and comes back whole',()=>{
 for(const k of Object.keys(CRAFT)){const d=J(D.venator);d.key='A';const e=J(D.gozanti);e.key='B';const q=R.exampleCraftKeys[k],w=R.createWorld({mode:'test',region:'kuat',seed:5,sensors:false,designs:[d,e],sides:[{faction:'republic',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'A',air:[{craft:q,n:4}]}],[{design:'B',air:[]}]]});
  const s=[...w.squads.values()][0];assert.ok(s&&s.craft===q&&s.n===4,k);for(let t=0;t<30;t+=.5)R.tick(w,.5);assert.equal(s.n,4,k);for(const v of s.pos)assert.ok(Number.isFinite(v),k);}
});
