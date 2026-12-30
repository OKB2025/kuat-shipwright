// 2026-12-28 (user「作って」 to「格納庫で翼を畳めるようにすれば、ラムダ級とセンチネル級が多くの艦に入ります。降下バージは、艦によって数を減らします」): docs/hangar-folded-wings-2026-12-28.md.
// A craft whose wings turn on hinges stands in a hangar, on a deck and in a hatch with them folded, by its own design; it opens them when it is clear of its ship and has them in again before it is back at the hatch.
const path=require('node:path'),fs=require('node:fs'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const plain=v=>JSON.parse(JSON.stringify(v)),key=ref=>R.exampleCraftKeys[ref],craft=ref=>R.CRAFT[key(ref)],design=k=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',k,'design.json.gz')))),live=k=>{const s=C.deserialize(design(k));C.syncCompartments(s);return s;};
const vol=d=>d[0]*d[1]*d[2],crafts=Object.keys(R.exampleCraftKeys);
test('the folded box comes from the design: every hinged wing at its own stowed angle, whatever craft it is',()=>{
 let n=0;for(const ref of crafts){const c=craft(ref),hinged=c.snapshot.blueprint?C.hasFoldingWings(c.snapshot.blueprint.parts):C.hasFoldingWings(design(ref).parts);assert.equal(!!c.fold,hinged,ref);if(!hinged){assert.equal(c.size,C.stowSize(c.dims),ref);continue;}n++;assert.equal(c.size,C.stowSize(c.fold),ref);assert.deepEqual(plain(R.standDims(c)),plain(c.fold));}
 assert.ok(n>=14,`${n} craft fold`);
 for(const ref of ['lambda_shuttle','v_wing_remodel']){const s=live(ref),f=C.foldedBox(s),c=craft(ref);f.d.forEach((v,i)=>assert.ok(Math.abs(v-c.fold[i])<.02,ref));assert.ok(vol(c.fold)<vol(c.dims)*.7,ref);
  // Turned by another angle the box follows: no figure is kept for a craft.
  for(const p of s.parts)if(p.wing?.foil)p.wing.stow=p.wing.open;const open=C.foldedBox(s);open.d.forEach((v,i)=>assert.ok(Math.abs(v-c.dims[i])<.2,`${ref} ${open.d} ${c.dims}`));}
 assert.equal(C.foldedBox(live('tie_ln_remodel')),null);
});
test('a record saved before is given its box; its key stays; a row with an outline typed in by hand keeps that',()=>{
 const d=plain(craft('lambda_shuttle').snapshot),old=plain(d);delete old.craft.folded;assert.equal(R.registerDesignCraft(d),key('lambda_shuttle'));assert.equal(R.registerDesignCraft(old),key('lambda_shuttle'));
 assert.deepEqual(plain(C.cleanDesignCraft(old).craft.folded),plain(d.craft.folded),'a bundled craft without its blueprint, by its name');
 const own=C.designCraftSnapshot(live('v_wing_remodel'),C.computeStats(live('v_wing_remodel')),''),saved=plain(own);delete saved.craft.folded;assert.ok(own.craft.folded);assert.deepEqual(plain(C.cleanDesignCraft(saved).craft.folded),plain(own.craft.folded),'one of the player’s own, from its blueprint');
 const typedOld={...plain(saved),dims:[20,20,20]};assert.equal(C.cleanDesignCraft(typedOld).craft.folded,null,'a squadron saved with an outline typed in by hand');assert.equal(R.CRAFT[R.registerDesignCraft(typedOld)].size,C.stowSize([20,20,20]));
 const row=C.normalizeAirWings([{name:'a',design:d,count:1}])[0],wide=C.normalizeAirWings([{name:'a',design:d,dims:[20,20,20],count:1}])[0];assert.equal(row.size,craft('lambda_shuttle').size);assert.deepEqual(plain(row.dims),plain(d.dims),'the outline shown is the craft as it flies');assert.deepEqual(plain(C.rowStowDims(row)),plain(d.craft.folded.d));
 assert.equal(wide.size,C.stowSize([20,20,20]));assert.deepEqual(plain(C.rowStowDims(wide)),[20,20,20]);
 const typed=R.CRAFT[R.registerPlannedCraft(wide)];assert.equal(typed.fold,undefined,'in the battle too');assert.equal(typed.size,wide.size);
});
const world=(ship,ref,sq,n)=>{const a=plain(data.designs[ship]),b=plain(data.designs.imperial);a.key='A';b.key='B';const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[a,b],sides:[{faction:'empire',ai:false},{faction:'republic',ai:false}],fleets:[[{design:'A',air:Array.from({length:sq},(_,i)=>({craft:key(ref),n,wingNo:1+i}))}],[{design:'B',air:[]}]]});
 const U=[...w.units.values()],u=U.find(x=>x.side===0),t=U.find(x=>x.side===1);w.groups.get(t.group).sys=u.sys;t.sys=u.sys;t.pos=[u.pos[0]+400000,u.pos[1],u.pos[2]];for(const x of [u,t])R.orderGroup(w,x.group,{type:'hold'});u.p={...u.p,airCtl:999};return {w,u,S:[...w.squads.values()].filter(s=>s.home===u.id)};};
for(const [ship,ref,sq,n] of [['imperial','lambda_shuttle',2,4],['venator','v_wing_remodel',2,12]])test(`${ref} from ${ship}: folded through the hatch both ways, open in between`,()=>{
 const {w,u,S}=world(ship,ref,sq,n),V=R.RULES.hatchV,share=s=>{const f=R.foldShare(w,s,0);return craft(ref).foldT>0?f.land:f.foil;};let opened=0,shut=0;
 for(const q of w.wings.values())R.orderWing(w,q.id,{type:'strike',target:[...w.units.values()].find(x=>x.side===1).id}/* 2026-12-30 (fixture changed, docs/field-distance-2026-12-30.md): was {type:'auto'}; left to itself a strike waits aboard now while its target is further off than its craft reach, and the enemy here stands 400 km away to be out of the way */);for(let k=0;k<1200&&!S.every(s=>s.state==='out'&&!s.ops);k++){R.tick(w,.25);for(const s of S)if(s.ops?.k==='launch'&&w.time<=s.ops.t0+Math.hypot(s.ops.exit,s.ops.off)/R.launchSpeed(u,R.mouthsOf(u)[s.ops.m])/* 2026-12-28 out at the launch speed */){assert.equal(share(s),0,'folded on the way out');opened++;}}
 assert.ok(opened>0&&S.every(s=>s.state==='out'));for(let k=0;k<80;k++)R.tick(w,.25);if(craft(ref).foldT>0)assert.ok(S.every(s=>share(s)===1),'open once clear');
 else for(const s of S)s.foil=1;/* its S-foils open in a fight */
 for(const q of w.wings.values())q.recall=true;for(let k=0;k<1600&&!S.every(s=>s.state==='docked');k++){R.tick(w,.25);for(const s of S)if(s.ops?.k==='land'){const m=R.mouthsOf(u)[s.ops.m],r=R.launchRail(u,m);if(w.time>=s.ops.t0-Math.hypot(r.exit,r.off)/V+1e-6){assert.ok(share(s)<=1e-6,`folded before the hatch: ${share(s)}`);shut++;}}}
 assert.ok(shut>0&&S.every(s=>s.state==='docked'&&s.n===n),'all are home');
});
test('one still opening its wings waits at the gate; one sent out again opens them',()=>{
 const {w,S}=world('imperial','lambda_shuttle',1,2),[s]=S;for(const q of w.wings.values())R.orderWing(w,q.id,{type:'strike',target:[...w.units.values()].find(x=>x.side===1).id});for(let k=0;k<1200&&!(s.state==='out'&&!s.ops);k++)R.tick(w,.25);for(let k=0;k<80;k++)R.tick(w,.25);
 assert.equal(R.foldLeft(w,s),6);s.wf=w.time;s.state='return';assert.ok(R.foldLeft(w,s)<=6);R.tick(w,.25);const f=R.foldShare(w,s,0).land;assert.ok(f<1&&f>.9);s.state='out';R.tick(w,.25);assert.equal(s.wf,null);assert.ok(s.wo);
});
test('the battle ends while its S-foils are open: they close on the way home and the squadron lands',()=>{
 for(const ref of ['u_wing','v_19_torrent_remodel']){const {w,S}=world('venator',ref,1,6),[s]=S;assert.ok(craft(ref).heat.T>(R.RULES.gateD-R.RULES.exitD)/R.RULES.hatchV,'slower than the way in');for(const q of w.wings.values())R.orderWing(w,q.id,{type:'strike',target:[...w.units.values()].find(x=>x.side===1).id});for(let k=0;k<1200&&!(s.state==='out'&&!s.ops);k++)R.tick(w,.25);
  s.foil=1;const foe=[...w.units.values()].find(x=>x.side===1);foe.sys=null;foe.dead=true;for(let k=0;k<1600&&s.state!=='docked';k++)R.tick(w,.25);assert.equal(s.state,'docked',ref);assert.equal(s.n,6);}
});
test('the ships whose planned load was rows of figures hold and launch the designed craft',()=>{
 const NOW=['imperial','imperial2'/* 2026-12-31 without the Mon Mothma: it carries the New Republic's own craft now, no Imperial shuttle (docs/new-republic-isd-generation-2026-12-31.md) */,'dominator','procursator','secutor','tector','golan_m3185'];
 for(const k of NOW){const d=design(k),rows=d.plannedAir.filter(r=>['lambda_shuttle','sentinel_lander','theta_barge'].includes(r.design?.ref));assert.ok(rows.length,k);assert.ok(!d.plannedAir.some(r=>['lambda','sentinel','barge'].includes(r.group)&&!r.design),k);
  const air=d.plannedAir.filter(r=>r.kind!=='ship').map(r=>({craft:r.design?R.registerDesignCraft(r.design):r.type,n:r.count})),st=R.shipStow(data.designs[k].info,air);assert.ok(st.wings.every(q=>q.unembarked===0&&q.undeployable===0),`${k} ${JSON.stringify(plain(st.wings.map(q=>[q.name,q.count,q.embarked,q.deployable])))}`);}
});
test('called back while its wings are opening, they turn back from where they are',()=>{
 const {w,S}=world('imperial','lambda_shuttle',1,1),[s]=S;for(const q of w.wings.values())R.orderWing(w,q.id,{type:'strike',target:[...w.units.values()].find(x=>x.side===1).id});for(let k=0;k<1200&&!(s.wo&&w.time>s.wo.t0+2);k++)R.tick(w,.25);const was=R.foldShare(w,s,0).land;assert.ok(was>.2&&was<.8);s.state='return';s.ops=null;R.tick(w,.25);assert.ok(s.wf!=null);assert.ok(Math.abs(R.foldShare(w,s,0).land-was)<.15,`${was} ${R.foldShare(w,s,0).land}`);
});
test('the battle that counts craft by their profile takes the same box',()=>{
 const s=live('v_wing_remodel'),p=C.fleetProfile(C.computeStats(s),'V',s);assert.deepEqual(plain(p.folded),plain(craft('v_wing_remodel').fold));const plainOne=live('tie_ln_remodel');assert.equal(C.fleetProfile(C.computeStats(plainOne),'T',plainOne).folded,undefined);
});
