'use strict';
/* 2026-12-11 #111 (docs/crew-model-2026-12-11.md; user「容積あたりの人員を無くす。部品や装備に対しての人員のみで」「士官にだけ個室を割り振る形で区画と
   してはまとめたまま。下士官兵は2人部屋で」): a ship's crew is counted from each part's and fit's base quantity by its profile (CREW_PROFILES:
   manual / automated), then 5% damage control and 20% support; the hull's and the structures' volume take none. Officers have single rooms
   (90 m³ a head), ratings two to a room (45 m³ a head). Small craft are unchanged (their seats). */
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
// 2026-12-20 #163 C (user「機種表と航空機の価格表の後始末も進めて」): the built-in fighter types are retired; craft that flew one fly the bundled
// design of the same craft (tests/helpers/bundled-craft.cjs).
const B=require('./helpers/bundled-craft.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const U=require(path.join(root,'tests/helpers/user-dreadnought.cjs'));
const near=(a,b,tol,msg)=>assert.ok(Math.abs(a-b)<=tol,`${msg||''} ${a} vs ${b}`);
const rel=(a,b,r,msg)=>near(a,b,Math.abs(b)*r,msg);
const M=C.CREW_PROFILES.manual,A=C.CREW_PROFILES.automated;
let base=null;const ref=()=>{if(!base){const s=U.ship(C);base={s,S:C.computeStats(s)};}return base;};
const sum=o=>Object.values(o||{}).reduce((n,v)=>n+v,0);

test('the profile table: manual and automated, with the factors of the user\'s table',()=>{
 assert.deepEqual(Object.keys(C.CREW_PROFILES),['manual','automated']);
 near(M.commandPerM3,.08,1e-12);near(A.commandPerM3,.04,1e-12);near(M.controlPerM3,.08,1e-12);near(A.controlPerM3,.06,1e-12);
 near(M.perTransferW,1.5e-21,1e-33);near(A.perTransferW,.2e-21,1e-33);near(M.tankPerT,1e-5,1e-15);near(A.tankPerT,2e-6,1e-15);
 near(M.deckPerM2,1/30,1e-12);near(A.deckPerM2,1/60,1e-12);assert.equal(M.hatch,6);assert.equal(A.hatch,2);assert.equal(M.craftMaintenance,undefined,'the craft maintenance is the air wing\'s, not a deck\'s');
 assert.equal(M.missileMount,60);near(A.missileMount,12,1e-12);near(A.gunMountK,M.gunMountK/5,1e-12);near(A.machineryBase,M.machineryBase/5,1e-12);
 assert.ok(M.machineryBase>=100&&M.machineryBase<=200,'the user\'s range of base persons');
 for(const p of [M,A]){assert.equal(p.damageControl,.05);assert.equal(p.support,.2);}
 assert.equal(C.crewProfileKey({}),'manual');assert.equal(C.crewProfileKey({crewProfile:'automated'}),'automated');assert.equal(C.crewProfileKey({crewProfile:'nonsense'}),'manual');
});

test('each base quantity works by its factor (Dreadnought parts)',()=>{
 const {s}=ref(),pick=k=>({...s.parts.find(p=>p.k===k),techGen:1})/* 2026-12-28 (user「等級「なし」はなくして」): the base quantities are the first generation's; one with none written is of the fourth now */,auto=p=>({...p,crewProfile:'automated'});
 {const p=pick('command'),V=C.partVolume(p),c=C.partCrewBase(s,p),a=C.partCrewBase(s,auto(p));assert.equal(c.role,'command');near(c.n,V*.08,1e-9);near(a.n,V*.04,1e-9);}
 {const p=pick('firecontrol'),V=C.partVolume(p),c=C.partCrewBase(s,p),a=C.partCrewBase(s,auto(p));assert.equal(c.role,'control');near(c.n,V*.08,1e-9);near(a.n,V*.06,1e-9);}
 {const p=pick('gen'),W=C.ratedReactorPower(p),c=C.partCrewBase(s,p),a=C.partCrewBase(s,auto(p));assert.equal(c.role,'engineering');near(c.transferW,W,W*1e-12);rel(c.n,100+W*1.5e-21,1e-12);rel(a.n,20+W*.2e-21,1e-12);}
 {const p=pick('hyper'),W=C.hyperCapacity(p)*1e18*.025/(2*57001.057106733206/63409314.81363409)/* 2026-12-27 (expectation changed; user「基準を決め直す」, docs/hyperdrive-baseline-2026-12-27.md): the crew goes by the drive's size, at the former power for it; was C.K.hyperW, 3.2 times that now, which would put the Dreadnought above its 16,000 */,c=C.partCrewBase(s,p);rel(c.n,100+W*1.5e-21,1e-12,'hyperdrive: base + its size');}
 {const p=pick('shield'),c=C.partCrewBase(s,p);assert.equal(c.transferW,0,'the shield generator passes no energy (user 2026-12-11)');assert.equal(c.n,100);}
 {const p=pick('engine'),sp=C.resolveEngineSpec(p,s),c=C.partCrewBase(s,p);rel(c.n,100+sp.ratedInputW*1.5e-21,1e-12,'nozzle: base + its rated input');
  const seen=new Set();C.partCrewBase(s,p,seen);assert.equal(C.partCrewBase(s,{...p},seen).transferW,0,'a drive\'s input is counted once');}
 {const p=pick('hdis'),c=C.partCrewBase(s,p);rel(c.transferW,C.dissipatorCap?C.dissipatorCap(p):c.transferW,1e-12);assert.equal(c.base,0);}
 {const p=pick('fuel'),V=C.partVolume(p),t=(V*C.PARTS.fuel.dens-V*.25)*(Number.isFinite(p.compress)?p.compress:1),c=C.partCrewBase(s,p),a=C.partCrewBase(s,auto(p));assert.equal(c.role,'tanks');rel(c.n,t/1e5,1e-9);rel(a.n,t/5e5,1e-9);}
 {const p=pick('hangar'),area=C.deckFloor(p).area,c=C.partCrewBase(s,p),a=C.partCrewBase(s,auto(p));assert.equal(c.role,'deckCrew');rel(c.n,area/30,1e-12);rel(a.n,area/60,1e-12);}
 {const p=s.parts.find(p=>p.k==='struct');assert.equal(C.partCrewBase(s,p),null,'a structure takes no crew');}
 {const f={...s.fits.find(f=>f.k==='quad200'),techGen:1}/* 2026-12-28 (user「等級「なし」はなくして」, docs/no-unset-generation-2026-12-28.md): one without a generation counts as the fourth now, whose crew is smaller; the base quantity is the first's */,fm={...s.fits.find(f=>f.k==='shipMsl'),techGen:1};assert.equal(C.fitMountCrew(f),C.FITS.quad200.crew*M.gunMountK);assert.equal(C.fitMountCrew({...f,crewProfile:'automated'}),C.FITS.quad200.crew*A.gunMountK);assert.equal(C.fitMountCrew(fm),60);assert.equal(C.fitMountCrew({k:'claser'}),0,'a small craft\'s weapon takes none');}
});

test('the hull\'s and the structures\' volume do not change the crew',()=>{
 const {S}=ref(),grown=U.ship(C,o=>{for(const p of o.parts)if(p.k==='struct'&&!p.zone&&!p.zoneKind){p.s=p.s.map(v=>v*1.05);}}),G=C.computeStats(grown);
 assert.ok(S.crewRoles,'a ship has the role breakdown');
 // Larger structures draw more hotel power (K.hotelW per m³), so less is left for the guns: only the guns' charge (their share of the weapons'
 // budget, d.power × rc) changes, and the roles fed from it (damage control, support). Every other post is the same.
 for(const r of ['engineering','tanks','deckCrew','hatches'])near(G.crewRoles[r].n,S.crewRoles[r].n,1e-9,r);
 // 2026-12-27 (expectation changed, user「乗員の数え方だけ直す」): command and control are 21% of the other posts now, so they follow the guns' charge too; was: the same.
 for(const x of [G,S]){const R=x.crewRoles;rel(R.command.n+R.control.n,.21*['guns','engineering','tanks','deckCrew','hatches'].reduce((n,r)=>n+R[r].n,0),1e-9);}
 const mounts=x=>U.ship(C).fits.reduce((n,f)=>n+C.fitMountCrew(f),0);assert.equal(mounts(G),mounts(S));assert.ok(G.crewRoles.guns.n<=S.crewRoles.guns.n);
 const parts=sum(S.crewParts),fits=sum(S.crewFits),hatches=(U.ship(C).hatches.length)*M.hatch,b=parts+fits+hatches;
 rel(S.crewBase,Math.round(b*1.05*1.2),1e-4,'every person comes from a part, a fit or a hatch, with damage control and support');
});

test('damage control is 5% of the posts, support 20% of the posts and damage control',()=>{
 const R=ref().S.crewRoles,posts=['command','control','guns','engineering','tanks','deckCrew','hatches'].reduce((n,r)=>n+R[r].n,0);
 rel(R.damageControl.n,posts*.05,1e-12);rel(R.support.n,(posts+R.damageControl.n)*.2,1e-12);
 near(C.CREW_ROLES.reduce((n,r)=>n+R[r].n,0),ref().S.crewBase,1,'the roles add up to the crew');
});

test('the Dreadnought (all manual) needs 16,000 ±3%',()=>{
 /* the shipped example (assets/source/examples/dreadnaught), not the 12-10 test fixture. 2026-12-22 (expectation changed): it is the user's R37 file now (KUAT_Fleet_R37.zip), was the 12-11 version the 16,000 was given for; the total still holds (16,172), the posts follow the new parts. 2026-12-24 (expectation changed, #209, user「作例はこれを使って、統合艦橋も廃止。」): it is the user's R68 file of KUAT_Fleet_R69.zip now; 15,869 */
 const zlib=require('node:zlib'),fs=require('node:fs'),o=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/examples/dreadnaught.json.gz')))),S=C.computeStats(C.deserialize(o.design||o));assert.ok(S.crew>=16000*.97&&S.crew<=16000*1.03,`crew ${S.crew}`);
 const R=S.crewRoles;rel(R.command.n,1086.7,.01)/* 2026-12-30 (expectation changed, docs/coarse-zones-2026-12-30.md): was 1103.5, with control 1109.3; command and control together are the same 2,213 posts, divided a little otherwise by the larger rooms, and the total still holds. 2026-12-27 (expectation changed, user「世代のまま遅くする」): was 1092; its engines are generation 1 now and give off more heat, so the deck's heat converter rooms are larger and have more posts, of which command is a share. 2026-12-24 #209: was 1249.86 (the R37 file); the R68 file has the 12-11 version's posts again */;rel(R.control.n,1126.2,.01)/* 2026-12-27 (as command) was 1098 */;assert.ok(R.guns.n>0&&R.engineering.n>0&&R.tanks.n>0);rel(R.deckCrew.n,41.8,.02,'deck crew ≈42')/* was 56 (12-11 version) */;assert.equal(R.hatches.n,6,'one hatch, six controllers');assert.equal(ref().S.airWing,undefined,'a design carries no craft, so its crew holds no air wing');
});

// 2026-12-27 (user「乗員の数え方だけ直す」; docs/crew-command-share-2026-12-27.md): a ship's command and control posts are 21% of its other posts, divided by the
// rooms' former figures; before, they grew with the rooms' volume (80 a 1,000 m³) and were three quarters of the crew of an Imperial I.
const OTHERS=['guns','engineering','tanks','deckCrew','hatches'];
test('a ship\'s command and control posts are 21% of its other posts, whatever the size of the rooms',()=>{
 assert.equal(C.CREW_COMMAND_SHARE,.21);const {s,S}=ref(),R=S.crewRoles,others=R=>OTHERS.reduce((n,r)=>n+R[r].n,0);
 assert.equal(C.isCraft(s),false);rel(R.command.n+R.control.n,others(R)*.21,1e-9);
 // The rooms divide those posts by their former figures.
 const cmd=s.parts.filter(p=>p.k==='command'&&S.crewParts[p.id]>0),w=p=>C.partCrewBase(s,p).n;assert.ok(cmd.length);for(const p of cmd)rel(S.crewParts[p.id]/w(p),S.crewParts[cmd[0].id]/w(cmd[0]),1e-9);
 // All automated: the same share of the fewer other posts; one command room automated alone: the same total, more of it to the other rooms.
 const a=U.ship(C);for(const x of [a,...a.parts,...a.fits,...a.hatches])x.crewProfile='automated';const A=C.computeStats(a).crewRoles;rel(A.command.n+A.control.n,others(A)*.21,1e-9);
 const o=U.ship(C);o.parts.find(p=>p.id===cmd[0].id).crewProfile='automated';const O=C.computeStats(o);rel(O.crewRoles.command.n+O.crewRoles.control.n,R.command.n+R.control.n,1e-9);assert.ok(O.crewParts[cmd[0].id]<S.crewParts[cmd[0].id]);
 // None without a room, a sensor or a fire-control room.
 const none=U.ship(C);none.parts=none.parts.filter(p=>C.partCrewBase(none,p)?.role!=='command'&&C.partCrewBase(none,p)?.role!=='control');const N=C.computeStats(none).crewRoles;assert.equal(N.command.n+N.control.n,0);
});
test('a small craft\'s command and control posts stay by volume',()=>{
 const s=C.newShip({L:20,W:8,H:4},'Craft');assert.equal(C.isCraft(s),true);s.parts.push({id:s.nextId++,k:'sensor',c:[10,2,0],d:3});const p=s.parts.at(-1),S=C.computeStats(s);near(S.crewParts[p.id],C.partCrewBase(s,p).n,1e-12);assert.ok(S.crewParts[p.id]>0);
});

test('the profile switch: every part automated takes fewer, and it is saved and read back',()=>{
 const {S}=ref(),s=U.ship(C);for(const x of [s,...s.parts,...s.fits,...s.hatches])x.crewProfile='automated';const T=C.computeStats(s);
 assert.ok(T.crew<S.crew*.4,`automated ${T.crew} vs manual ${S.crew}`);
 const R=T.crewRoles;assert.equal(R.command.manual,0);assert.ok(R.command.automated>0);
 const back=C.deserialize(C.serialize(s));assert.equal(back.parts.find(p=>p.k==='gen').crewProfile,'automated');assert.equal(back.fits[0].crewProfile,'automated');assert.equal(back.hatches[0].crewProfile,'automated');assert.equal(back.crewProfile,'automated');
 assert.equal(C.computeStats(back).crew,T.crew,'the same crew after saving and reading back');
 const m=U.ship(C);m.parts.find(p=>p.k==='gen').crewProfile='manual';const mb=C.deserialize(C.serialize(m));assert.equal(mb.parts.find(p=>p.k==='gen').crewProfile,undefined,'manual is the default and is not written');
});

test('automation takes posts, never the last AUTO_MIN_HUMAN of them',()=>{
 const s=U.ship(C),g=s.parts.find(p=>p.k==='gen');s.parts.push({id:s.nextId++,k:'automation',c:g.c.slice(),d:400});const T=C.computeStats(s),V=C.partVolume(s.parts.at(-1));
 assert.equal(T.autoCrew,Math.min(Math.floor(V/20),Math.floor(T.crewBase*.95)));assert.equal(T.crew,T.crewBase-T.autoCrew);assert.ok(T.crew>=Math.ceil(T.crewBase*.05)-1);
 assert.ok(T.crewOfficers<=T.crew);
});

test('officers have single rooms first, ratings two to a room, each shortfall reported',()=>{
 assert.equal(C.officerVolume(),92.5)/* 2026-12-16 #117 expectation changed (user「1人あたりの容積に加算」: mess 1.5 m³ and recreation 1.0 m³ a head added); was 90. The fixtures below scale with it */;
 {const h=C.crewHousing(92.5*5+47.5*10/* #117 was 900 = 90·5+45·10 */,5,10);assert.equal(h.officersHoused,5);assert.equal(h.ratingsHoused,10);assert.equal(h.officerRooms,5);assert.equal(h.ratingRooms,5);assert.equal(h.officerShort,0);assert.equal(h.ratingShort,0);near(h.freeV,0,1e-9);}
 {const h=C.crewHousing(300,5,10);assert.equal(h.officersHoused,3);assert.equal(h.officerShort,2);assert.equal(h.ratingsHoused,0);assert.equal(h.ratingShort,10);assert.equal(h.capacity,3);}
 {const h=C.crewHousing(1000,2,3);assert.equal(h.officersHoused,2);assert.equal(h.ratingsHoused,3);assert.equal(h.ratingRooms,2);near(h.freeV,1000-185-142.5/* #117 was 1000-180-135 */,1e-9);}
 const {S}=ref(),h=S.crewHousing;assert.ok(h);assert.equal(h.officers,S.crewOfficers);assert.equal(h.officers+h.ratings,S.crew);assert.equal(S.crewAboard,h.aboard);
 // 2026-12-16 #135 expectation changed: the Dreadnought's quarters are given out on its decks for its whole crew, so it has no shortfall to name any more
 // (was: the habitation warning names officers and ratings). The wording of a deck shortfall is checked in crew-room-rule-2026-12-07.cjs.
 assert.equal(h.aboard,S.crew,'everyone is housed on the decks');assert.equal(h.officerShort,0);assert.equal(h.ratingShort,0);assert.ok(!S.warnings.some(w=>w.code==='habitation'));
});

test('the officer ratios of the profiles',()=>{
 assert.deepEqual({...M.officers},{command:.5,control:.3,engineering:.1,guns:.08,tanks:.1,deckCrew:.1,hatches:.15,damageControl:.1,support:.05});
 assert.equal(A.officers.command,.5);assert.equal(A.officers.control,.35);for(const r of ['engineering','guns','tanks','deckCrew','hatches','damageControl','support'])assert.equal(A.officers[r],.15);
 const R=ref().S.crewRoles;rel(R.command.officers,R.command.n*.5,1e-9);rel(R.guns.officers,R.guns.n*.08,1e-9);
});

test('a small craft is crewed by the ships\' roles (2026-12-16 J12-c-0 第3弾)',()=>{
 // 2026-12-16 J12-c-0 第3弾 (expectation changed; user「艦の式で数える」, then「機関要員を炉の大きさに比例」): a craft has the ships' role
 // breakdown and housing now; was: no role breakdown (crewRoles and crewHousing null). An empty craft needs nobody.
 const s=C.newShip({L:12,W:8,H:4},'Craft');const S=C.computeStats(s);assert.ok(S.crewRoles);assert.equal(Math.round(S.crew||0),0);
});

// The embarked air wing (user, second note of 2026-12-11): counted apart from the ship's crew, from the craft alone.
// 2026-12-11 #112 changed (user spec §2: maintenance by squadrons, not by each craft): the per-craft maintCrew of #111 is gone. Was: maintenance = Σ n × maintCrew, and a TIE needing fewer than a Sentinel. Now each type takes ⌈n ÷ 12⌉ squadrons × (100, +20 with a shield, +25 with a hyperdrive) — C.AIR_MAINT; the rest of the test (seats, officers, support) is as before.
test('the air wing: maintenance by squadrons of each type, aircrew by seats, apart from the ship\'s crew',()=>{
 const W=R.airWingPeople([{craft:B.tie_ln,n:10},{craft:B.arc170,n:2}]),tie=R.CRAFT[B.tie_ln],arc=R.CRAFT[B.arc170],M=C.AIR_MAINT;
 assert.equal(W.maintenance,1*M.perSquadron+1*(M.perSquadron+M.shield+M.hyper),'one TIE squadron (no shield, no hyperdrive) and one ARC-170 squadron (both)');assert.equal(W.aircrew,10*tie.crew+2*arc.crew);assert.equal(W.total,W.aircrew+W.maintenance);
 assert.equal(tie.maintCrew,undefined);assert.equal(R.CRAFT.sentinel.maintCrew,undefined);
 assert.equal(W.aircrewOfficers,12,'one pilot\'s seat a craft is an officer\'s, the ARC-170\'s gunners are ratings');near(W.maintenanceOfficers,W.maintenance*.05,1e-9);
 const ov=R.airWingPeople([{craft:B.arc170,n:2,pilotOfficer:false}]);assert.equal(ov.aircrewOfficers,0,'a wing of rating pilots (clones)');
 const T=R.airTotals([{craft:B.tie_ln,n:10}]);assert.equal(T.crew,10*tie.crew+M.perSquadron,'the air wing\'s people');
 const info={crew:1000,mass:0},d0=R.unitDemand(info),d1=R.unitDemand(info,T.crew);
 near(d1.people-d0.people,T.crew*1.2,1e-9,'the air wing and 20% support for it, no damage control');
});
test('the air wing does not depend on the decks, the hatches or any part\'s profile',()=>{
 const W=R.airWingPeople([{craft:B.xwing,n:12}]);const {s}=ref();for(const x of [s,...s.parts,...s.fits,...s.hatches])x.crewProfile='automated';
 assert.deepEqual(R.airWingPeople([{craft:B.xwing,n:12}]),W);for(const x of [s,...s.parts,...s.fits,...s.hatches])delete x.crewProfile;
 assert.equal(C.airWingCrew,undefined,'the design has no air wing count');
});
test('crewHousing: officers single rooms first, ratings two to a room in what is left',()=>{
 const h=C.crewHousing(92.5*4+47.5*6/* 2026-12-16 #117 expectation changed (user「1人あたりの容積に加算」: mess 1.5 m³ and recreation 1.0 m³ a head added); was 90*4+45*6 */,2+2,8+4);assert.equal(h.officersHoused,4);assert.equal(h.ratingsHoused,6);assert.equal(h.ratingShort,6);
});

// Physics review 2026-12-11: the removed per-volume factor must not be called anywhere (the surface report kept one call), and a room the
// design makes itself (a window's command bay: not in ship.parts) follows the ship's profile. (2026-12-25: the line on a bridge body's rooms went with the bridge body itself, #209, user「統合艦橋も廃止。」.)
test('no call is left to the removed per-volume crew factor, and generated rooms follow the ship\'s profile',()=>{
 const src=require('node:fs').readFileSync(path.join(root,'js/core.js'),'utf8');assert.ok(!/internalCrewK\s*\(|(?<![A-Z_])WEAPON_CREW_K\s*[*,;)]|INTERNAL_CREW_K\s*[*=]/.test(src),'no per-volume crew factor is left in code');
 const s={parts:[],fits:[],hatches:[],crewProfile:'automated'},room={id:-100001,k:'command',c:[0,0,0],d:1,boxSize:[10,10,10],windowId:1},own={...room,id:5,windowId:undefined};
 near(C.partCrewBase(s,room).n,1000*A.commandPerM3,1e-9,'a window bay takes the ship\'s (automated) profile');near(C.partCrewBase(s,{...room,id:6,windowId:undefined,host:7}).n,1000*M.commandPerM3,1e-9,'a surface patch\'s part (host only) is a part of its own');
 near(C.partCrewBase(s,own).n,1000*M.commandPerM3,1e-9,'a part of its own keeps its own (manual) profile');
});
