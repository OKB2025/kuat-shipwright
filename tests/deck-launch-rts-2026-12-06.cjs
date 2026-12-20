'use strict';
// 2026-12-06 operations decks on the strategic map (user「下面のサイズで発艦待機の機体数」「運用甲板は待機だけ」「格納区画と甲板がどれだけ接してるかで
// 格納から待機の速度が変わる」): a carrier's squadron goes out with the craft standing ready on its decks (Rts.deckStand: the design's deckReady,
// filled again from the hangar zones at deckFeed), the rest as they come up; a deck too small for one craft, or one nothing comes up to, keeps the
// squadron aboard (wait 'deck') without opening a door. A design without the figures launches as before.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
// 2026-12-20 #163 C: the built-in xwing type is retired; the squadron flies the bundled X-wing design (tests/helpers/bundled-craft.cjs).
const B=require('./helpers/bundled-craft.cjs');
let made=null;const profile=()=>{if(made)return made;/* 2026-12-08: the Dreadnought-class the user rebuilt (tests/helpers/user-dreadnought.cjs), in place of the old example (user「旧作例を使った試験はやめて」) */const ship=require('./helpers/user-dreadnought.cjs').ship(C);return made=C.fleetProfile(C.computeStats(ship),'nebulonb',ship);};
// A carrier with one open mouth (no door) of 2 craft/s, so only the deck limits the launch.
function world(deck){
 const p=JSON.parse(JSON.stringify(profile())),w=R.createWorld({region:'kuat',seed:13,designs:[{key:'own',name:'Own',p,info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'own',air:[{craft:B.xwing,n:6,wingNo:1}],ground:[],troops:0}],[]]});
 const u=[...w.units.values()][0],s=[...w.squads.values()][0];u.warp=null;u.velocity=[0,0,0];u.order={type:'hold',fire:false};
 u.p={...u.p,slidingHatches:0,mouths:[{p:[0,20,0],n:[0,1,0],ax:[1,0,0],o:[60,40],r:2,in:[0,0,0],d:10}],...deck};if(!deck)delete u.p.deckReady;
 s.state='docked';s.ops=null;s.t=0;u.mq=[];return {w,u,s};
}
const Z=()=>R.CRAFT[B.xwing].size;/* slots a craft takes at a mouth (the mouth's rate is in slots a second, as before) */
// Physics review 2026-12-06: the decks are counted in craft, as the fleet battle's u.ready (deckReady counts craft by their footprints; deckFeed is
// craft a second). This test first counted them in slots (craft × CRAFT.size), which divided by the craft's size twice.
test('a design without deck figures launches at the mouth rate, as before',()=>{
 const {w,u,s}=world(null);delete u.p.deckReady;assert.equal(R.deckStand(w,u),null);assert.equal(R.launchSquad(w,u,s),true);assert.ok(Math.abs(s.ops.per-Z()/2)<1e-9,'a craft per its slots over the mouth rate (2 slots/s)');
});
test('the decks start full as far as craft are aboard, and fill again at deckFeed up to deckReady (in craft)',()=>{
 const {w,u}=world({deckReady:4,deckFeed:.5});const d=R.deckStand(w,u);assert.equal(d.n,4,'the decks start full (4 of the 6 craft aboard)');
 d.n=1;w.time+=2;assert.equal(R.deckStand(w,u).n,2,'half a craft a second comes up');w.time+=100;assert.equal(R.deckStand(w,u).n,4,'never beyond what the decks hold');
 const {w:w2,u:u2}=world({deckReady:20,deckFeed:1});assert.equal(R.deckStand(w2,u2).n,6,'never beyond the craft aboard');
});
test('the craft standing go at the mouth rate, the rest as they come up; the deck is empty after',()=>{
 const {w,u,s}=world({deckReady:3,deckFeed:.25});assert.equal(R.launchSquad(w,u,s),true);
 const per=Z()/2,slow=1/.25,want=(3*per+3*slow)/6/* 3 craft stand, as the fleet battle's u.ready 3 */;assert.ok(Math.abs(s.ops.per-want)<1e-9,`per ${s.ops.per} want ${want}`);
 const d=R.deckStand(w,u);assert.equal(d.n,0,'the deck is taken');assert.ok(d.t>=w.time+3*slow-1e-9,'what comes up meanwhile is this squadron\'s');
});
test('a deck with room for less than one craft, or one nothing comes up to, keeps the squadron aboard without opening a door',()=>{
 for(const deck of [{deckReady:.5,deckFeed:1},{deckReady:3,deckFeed:0}]){const {w,u,s}=world(deck);assert.equal(R.launchSquad(w,u,s),false,JSON.stringify(deck));assert.equal(s.wait,'deck');assert.equal(s.state,'docked');assert.deepEqual([...u.mq],[],'no mouth was taken');}
 {const {w,u,s}=world({deckReady:1,deckFeed:1});assert.equal(R.launchSquad(w,u,s),true,'one craft standing, the rest coming up: it goes (the review: a B-wing squadron with deckReady 1 never left)');}
 const {w,u,s}=world({deckReady:6,deckFeed:0});assert.equal(R.launchSquad(w,u,s),true,'a full deck sends the whole squadron even with nothing coming up');assert.ok(Math.abs(R.deckStand(w,u).n-0)<1e-9);
});
// 2026-12-07 #68: raids now launch with the hangar condition (raidTick passes C.fleetSystems(home).hangar as k, as the RTS launch already did); a
// hangar knocked out (k 0) brings nothing up, so a squadron the deck alone cannot hold waits aboard, and a half-working hangar halves the feed.
test('the hangar condition k scales what comes up to the deck; a hangar knocked out keeps a squadron the deck cannot hold aboard',()=>{
 {const {w,u,s}=world({deckReady:3,deckFeed:1});assert.equal(R.launchSquad(w,u,s,0),false);assert.equal(s.wait,'deck');assert.deepEqual([...u.mq],[]);}
 {const {w,u}=world({deckReady:4,deckFeed:.5});const d=R.deckStand(w,u,.5);d.n=1;w.time+=2;assert.equal(R.deckStand(w,u,.5).n,1.5,'a quarter craft a second at half the hangar');}
 const src=fs.readFileSync(path.join(root,'js/core.js'),'utf8');assert.match(src,/launchSquad\(w, home, s, C\.fleetSystems\(home\)\.hangar \?\? 1/,'raidTick passes the hangar condition');
});
