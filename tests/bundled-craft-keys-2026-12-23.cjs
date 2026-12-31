// 2026-12-23 (additional review of #184): the key of a craft bundled with the game is a hash of its figures and changes with them (Core.FLEET_PROFILE_VERSION).
// What a player saved by an earlier version must still name the same craft: the wing of a faction they made, the squadrons of a mission, the craft a design carries.
// Run: node --test tests/bundled-craft-keys-2026-12-23.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),plain=x=>JSON.parse(JSON.stringify(x));
const {C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),NOW=plain(R.exampleCraftKeys);
// The keys of the published versions: the figures of 2026-12-20 (calculation version 82) and of 2026-12-22 (version 84).
const FORMER={
 v82:{a_sf_01_b_wing:'dsnf90h8t_14t129q',a_wing_remodel:'dsn1bhzexj_1i1r31i',tie_d:'dsnlq6fxr_wtzy6a',tie_ln_remodel:'dsn1yogry_6z6zf9',u_wing:'dsntirtto_10btl5t',x_wing_remodel:'dsn10g3g3e_smzdvn'},
 v86:{a_sf_01_b_wing:'dsn1kq7ytx_b15flm',a_wing_remodel:'dsng1vayd_uslvuc',tie_d:'dsn1pq9gtg_zi7lyb',tie_ln_remodel:'dsn19xv0uh_1ipilgu',u_wing:'dsn190ggmd_170isy4',x_wing_remodel:'dsn1uebt7m_1ogyh9p'}/* 2026-12-27: the version published until then */,
 v87:{a_sf_01_b_wing:'dsn1q3fgqi_1hxdl7r',a_wing_remodel:'dsnizmpmh_1fh7d3a',tie_d:'dsn1dji9g8_fukb6d',tie_ln_remodel:'dsnc9zjqp_1rotgyw',u_wing:'dsni63v1o_13t8fzz',x_wing_remodel:'dsn1mqnwuh_162eiky'}/* 2026-12-28: the version published until then */,
 v88:{a_sf_01_b_wing:'dsn1i53izf_1qgn5rc',tie_d:'dsnvake41_vavvkm',tie_ln_remodel:'dsnpiy464_fq033d',u_wing:'dsn1epwo2z_1m3yice',x_wing_remodel:'dsn1vskr18_1gldw0j',a_wing_remodel:'dsn12cg8za_3v8691'}/* 2026-12-28: the version published until the wings were told of (the A-wing has none, its key is the same) */,
 v84:{a_sf_01_b_wing:'dsn1ew6o23_35czak',a_wing_remodel:'dsnh3l5dy_4zzzgz',tie_d:'dsn17sf4cj_1kn52xe',tie_ln_remodel:'dsntmpbws_1chdtgt',u_wing:'dsn1jhz9ub_1q8lgvw',x_wing_remodel:'dsn1b4frpl_1gixqug'}};
const WING=['tie_d','tie_d','u_wing','x_wing_remodel','a_wing_remodel','a_sf_01_b_wing'];
// A bundled craft's record as an earlier version wrote it into a save: its figures of that version, its name (ref), no blueprint.
const older=ref=>{const d=plain(R.CRAFT[NOW[ref]].snapshot);d.craft.powerProfile.profileVersion=84;d.craft.accelG=1;return d;};

test('a faction made by an earlier version keeps the craft chosen for it; a definition now names them too',()=>{
 for(const [v,keys] of Object.entries(FORMER)){
  const d=R.normalizeFactionDef({id:'u_old',name:'Old',base:'rebel',craft:WING.map(k=>keys[k])});assert.deepEqual(plain(d.craft),WING.map(k=>NOW[k]),v);assert.deepEqual(plain(d.craftRef),WING,v+': by name from now on');
  assert.deepEqual(plain(R.normalizeFactionDef(plain(d))),plain(d),v+': the same after a round trip');
 }
 // a later version: keys nobody has written down, but the names beside them
 const later=R.normalizeFactionDef({id:'u_later',name:'Later',base:'rebel',craft:WING.map((k,i)=>'dsnlater_'+i),craftRef:WING});assert.deepEqual(plain(later.craft),WING.map(k=>NOW[k]));
 // a craft taken out leaves its place; names that are no craft, or belong to the language, change nothing
 assert.deepEqual(plain(R.normalizeFactionDef({id:'u_gap',base:'rebel',craft:['',NOW.u_wing],craftRef:['tie_d','u_wing']}).craft),[NOW.u_wing]);
 for(const ref of ['constructor','__proto__','nobody',null,7,{}])assert.deepEqual(plain(R.normalizeFactionDef({id:'u_odd',base:'rebel',craft:['constructor','dsn_nobody'],craftRef:[ref,ref]}).craft),plain(R.CRAFT_MIX.rebel));
 // a made faction without a bundled craft in its wing has no names to keep
 const bare=R.normalizeFactionDef({id:'u_bare',base:'rebel'});assert.equal(bare.craft.length,bare.craftRef.length);
});
test('every key that the published versions gave the eighteen bundled craft leads to the same craft of today',()=>{
 const src=fs.readFileSync(path.join(root,'js/core.js'),'utf8'),m=/const FORMER_CRAFT_KEYS = Object\.freeze\((\{[^}]*\})\)/.exec(src);assert.ok(m);const table=plain(vm.runInNewContext('('+m[1]+')')),names=Object.keys(NOW).filter(k=>!['t70_x_wing','t85_x_wing','e_wing','mg100_starfortress'/* 2026-12-31 the New Republic's four, new as well */,'blade_wing'/* 2026-12-27 the Blade Wing, new as well */,'trade_light_freighter','yt_950','interior_shuttle','k7_nubian','space_yacht'/* 2026-12-27 the civil craft, new as well */,'theta_barge','zeta_carryall','laav_i','sentinel_lander','lambda_shuttle','jv7_shuttle','gamma_transport','laat_i_gunship','laat_c_carrier','nu_shuttle','rho_shuttle','hmp_gunship','kappa_shuttle','droch_boarder','sheathipede_shuttle'/* 2026-12-27 the shuttles and gunships, new as well */,'firespray31','hwk290','skipray','st70','starspeeder_1000','starspeeder_3000','vcx100','yt1300','yt2400'/* 2026-12-27 the small ships (user「KUAT_small_ships」), new as well */,'tie_striker','tie_reaper','tie_rc','zeta_cargo_shuttle'/* 2026-12-30 the four Imperial craft (docs/four-imperial-craft-2026-12-30.md), new as well */].includes(k))/* 2026-12-26 (user「軽く降下用の輸送艇を生成してみて」): the nineteenth bundled craft; no published version gave it a key before */,count={};
 // 2026-12-29 (user「存在しないものなので消した方がいい」; docs/real-landing-craft-2026-12-29.md) The Walker Landing Craft is gone: its keys, the last one too, are known as its own and lead to no craft; Rts.landersNow gives the squadrons real landers.
 {const gone=Object.keys(table).filter(k=>table[k]==='walker_landing_craft');assert.equal(gone.length,4,'86, 86 again, 87 and 88');for(const k of gone){assert.equal(R.craftKeyNow(k),k);assert.equal(R.CRAFT[k],undefined);delete table[k];}assert.ok(!Object.hasOwn(NOW,'walker_landing_craft'));}
 assert.equal(names.length,18);assert.equal(Object.keys(table).length,3*18+17+18+17+49+49-4/* 2026-12-29 without the Walker Landing Craft */+25/* 2026-12-30 those with wings, before the air was told of them (docs/wing-lift-2026-12-28.md) */+7/* those with S-foils, before their hinges were (docs/foils-in-air-2026-12-28.md) */+7/* the landing craft once more, on their newer rooms */,'versions 82, 84 and 86, and the seventeen craft that came with 86; 86 again with the solids (#191), published on 2026-12-27; 87 with all forty-nine; 88 with all forty-nine, before each had its generation (2026-12-28, user「年代どおり」, docs/no-unset-generation-2026-12-28.md)');
 for(const [k,name] of Object.entries(table)){assert.match(k,/^dsn[0-9a-z]+_[0-9a-z]+$/);assert.ok(Object.hasOwn(NOW,name),name);assert.equal(R.CRAFT[k],undefined,k+' is a key of an earlier version');assert.equal(R.craftKeyNow(k),NOW[name],k);count[name]=(count[name]||0)+1;}
 assert.deepEqual(Object.fromEntries(names.map(n=>[n,count[n]])),Object.fromEntries(names.map(n=>[n,(n==='a_wing_remodel'?6:7)+['x_wing_remodel','arc_170','a_sf_01_b_wing','u_wing','v_19_torrent_remodel','v_wing_remodel'].includes(n)/* and with S-foils one more */])),'seven for each craft with wings, six for the one without');assert.ok(Object.entries(count).every(([n,c])=>names.includes(n)||c===4||c===5||c===6/* came with 86, without wings, with wings, with S-foils */||c===2||c===3||c===4/* with 87 */));/* 2026-12-27 (expectation changed; user「基準を決め直す」: the hyperdrive figures and so the keys changed), was two each */for(const keys of Object.values(FORMER))for(const [name,k] of Object.entries(keys))assert.equal(table[k],name);
});
test('a scenario brings such a faction with its wing',()=>{
 const sc=R.normalizeScenario({sides:[{faction:'u_sc'},{faction:'empire'}],factions:[{id:'u_sc',name:'S',base:'rebel',craft:WING.map(k=>FORMER.v84[k])}]});
 assert.deepEqual(plain(sc.factions[0].craft),WING.map(k=>NOW[k]));R.unregisterFaction('u_sc');
});
test('the squadrons of a saved mission are of today’s craft again when it is opened',()=>{
 const a=app.indexOf('function voyCraftNow('),b=app.indexOf('function voyOrbatLoad(',a),o=/const voyObShips = [^\n]+/.exec(app)?.[0];assert.ok(a>0&&b>a&&o);
 const cx=vm.createContext({C,R,console});vm.runInContext(o+'\n'+app.slice(a,b)+';globalThis.go=voyCraftNow;',cx);
 const own={craft:'dsnmine',n:6,design:{ref:'mine',name:'Mine',blueprint:{parts:[]},craft:{role:'fighter',powerProfile:{profileVersion:84}}}},gone={craft:'dsn_nobody',n:3};
 const ob={ctgs:[{tgs:[{ships:[{air:[{craft:FORMER.v84.tie_ln_remodel,n:12,name:'A',design:older('tie_ln_remodel')},{craft:FORMER.v84.u_wing,n:4},own,gone]},{}]}]}]};assert.equal(R.CRAFT[FORMER.v84.tie_ln_remodel],undefined,'the key is unknown to this version');
 cx.go(ob);const air=ob.ctgs[0].tgs[0].ships[0].air;
 assert.equal(air[0].craft,NOW.tie_ln_remodel);assert.equal(air[0].n,12);assert.equal(air[0].name,'A');assert.equal(air[0].design.craft.powerProfile.profileVersion,C.FLEET_PROFILE_VERSION);
 assert.equal(air[1].craft,NOW.u_wing,'a row with a key alone');assert.equal(air[1].design.ref,'u_wing');
 assert.equal(air[2].craft,'dsnmine','a craft of the player’s own, whose figures have to be worked out from its plans, waits for the battle');assert.equal(air[3].craft,'dsn_nobody');
 // both ways a mission is opened run it, before its squadrons are looked at
 for(const [from,to] of [['async function msLoadAsync(','voyDropRetiredAir(MS.ob)'],['function msCloudPull(','voyDropRetiredAir(st.ob)']]){const i=app.indexOf(from),j=app.indexOf(to,i);assert.ok(i>0&&j>i);assert.match(app.slice(i,j),/voyCraftNow\((?:MS|st)\.ob\)/,from);}
});
test('a design that carries a bundled craft keeps that craft’s fuel when an earlier version saved it',()=>{
 const fresh=plain(R.CRAFT[NOW.x_wing_remodel].snapshot),old=older('x_wing_remodel'),lost=plain(old);delete lost.craft.powerProfile;Object.assign(lost,{requiresBlueprint:true,legacyReadOnly:true,sourceProfileVersion:84});
 for(const d of [old,lost]){const c=C.cleanDesignCraft({...d,name:'Red'});assert.equal(c.requiresBlueprint,undefined);assert.equal(c.name,'Red');assert.deepEqual(plain({...c,name:0}),plain({...C.cleanDesignCraft(fresh),name:0}),'today’s figures');assert.equal(R.registerDesignCraft({...d,name:'Red'}),NOW.x_wing_remodel,'and it flies as the bundled craft');}
 const row=d=>({kind:'craft',n:12,design:d}),sortie=d=>C.plannedSortie(row(C.cleanDesignCraft(d)));assert.ok(sortie(fresh).fuel);assert.deepEqual(plain(sortie(old).fuel),plain(sortie(fresh).fuel));
 // a craft of the player’s own is left alone
 const mine={...old,ref:'mine'};assert.equal(C.bundledCraftNow(mine),mine);assert.equal(C.cleanDesignCraft(mine).requiresBlueprint,true);const plans={...old,blueprint:{parts:[]}};assert.equal(C.bundledCraftNow(plans),plans);assert.equal(C.bundledCraftNow(fresh),fresh);
});
