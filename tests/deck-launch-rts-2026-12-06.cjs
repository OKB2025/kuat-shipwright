'use strict';
// 2026-12-06 operations decks on the strategic map (user「下面のサイズで発艦待機の機体数」「運用甲板は待機だけ」「格納区画と甲板がどれだけ接してるかで
// 格納から待機の速度が変わる」): a carrier's squadron goes out with the craft standing ready on its decks (Rts.deckStand: the design's deckReady,
// filled again from the hangar zones at deckFeed), the rest as they come up; a deck too small for one craft, or one nothing comes up to, keeps the
// squadron aboard (wait 'deck') without opening a door. A design without the figures launches as before.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
let made=null;const profile=()=>{if(made)return made;const raw=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/user-examples-2026-12-02/nebulonb.json.gz')))),ship=C.deserialize(raw.design||raw);return made=C.fleetProfile(C.computeStats(ship),'nebulonb',ship);};
// A carrier with one open mouth (no door) of 2 craft/s, so only the deck limits the launch.
function world(deck){
 const p=JSON.parse(JSON.stringify(profile())),w=R.createWorld({region:'kuat',seed:13,designs:[{key:'own',name:'Own',p,info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'own',air:[{craft:'xwing',n:6,wingNo:1}],ground:[],troops:0}],[]]});
 const u=[...w.units.values()][0],s=[...w.squads.values()][0];u.warp=null;u.velocity=[0,0,0];u.order={type:'hold',fire:false};
 u.p={...u.p,slidingHatches:0,mouths:[{p:[0,20,0],n:[0,1,0],ax:[1,0,0],o:[60,40],r:2,in:[0,0,0],d:10}],...deck};if(!deck)delete u.p.deckReady;
 s.state='docked';s.ops=null;s.t=0;u.mq=[];return {w,u,s};
}
const Z=()=>R.CRAFT.xwing.size;/* slots a craft takes (the decks are counted in slots, as the fleet battle's u.ready) */
test('a design without deck figures launches at the mouth rate, as before',()=>{
 const {w,u,s}=world(null);delete u.p.deckReady;assert.equal(R.deckStand(w,u),null);assert.equal(R.launchSquad(w,u,s),true);assert.ok(Math.abs(s.ops.per-Z()/2)<1e-9,'a craft per its slots over the mouth rate (2 slots/s)');
});
test('the decks start full as far as craft are aboard, and fill again at deckFeed up to deckReady',()=>{
 const {w,u}=world({deckReady:4,deckFeed:.5});const d=R.deckStand(w,u);assert.equal(d.n,4,'the decks start full (4 slots of the 8.64 aboard)');
 d.n=1;w.time+=2;assert.equal(R.deckStand(w,u).n,2,'half a slot a second comes up');w.time+=100;assert.equal(R.deckStand(w,u).n,4,'never beyond what the decks hold');
 const {w:w2,u:u2}=world({deckReady:20,deckFeed:1});assert.ok(Math.abs(R.deckStand(w2,u2).n-6*Z())<1e-9,'never beyond what is aboard');
});
test('the craft standing go at the mouth rate, the rest as they come up; the deck is empty after',()=>{
 const {w,u,s}=world({deckReady:3,deckFeed:.25});assert.equal(R.launchSquad(w,u,s),true);
 const z=Z(),per=z/2,slow=z/.25,want=(2*per+4*slow)/6/* 3 slots hold 2 craft of 1.44 */;assert.ok(Math.abs(s.ops.per-want)<1e-9,`per ${s.ops.per} want ${want}`);
 const d=R.deckStand(w,u);assert.equal(d.n,0,'the deck is taken');assert.ok(d.t>=w.time+4*slow-1e-9,'what comes up meanwhile is this squadron\'s');
});
test('a deck too small for one craft, or one nothing comes up to, keeps the squadron aboard without opening a door',()=>{
 for(const deck of [{deckReady:1,deckFeed:1},{deckReady:3,deckFeed:0}]){const {w,u,s}=world(deck);assert.equal(R.launchSquad(w,u,s),false,JSON.stringify(deck));assert.equal(s.wait,'deck');assert.equal(s.state,'docked');assert.deepEqual([...u.mq],[],'no mouth was taken');}
 const {w,u,s}=world({deckReady:9,deckFeed:0});assert.equal(R.launchSquad(w,u,s),true,'a full deck sends the whole squadron even with nothing coming up');assert.ok(Math.abs(R.deckStand(w,u).n-0)<1e-9);
});
