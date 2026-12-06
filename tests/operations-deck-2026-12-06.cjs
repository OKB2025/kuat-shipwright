'use strict';
/* 2026-12-06 (user「航空区画を運用甲板に改名した上でこの機能にする」「ハッチを作れる区画は運用甲板、下面は滑走路のスキンになり外見的に切り抜かれ、上面、左右前後面にシールド、開放のスライド扉有り無しの発艦口を作ることが
   できる。下面のサイズで発艦待機の機体数、ハッチのサイズで発艦可能機体が決まる」): the hangar part is the operations deck; its floor gives how many craft stand ready. */
const test=require('node:test'),assert=require('node:assert/strict'),path=require('path');
const root=path.resolve(__dirname,'..'),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const mk=(room,opt={})=>{const s=C.newShip({L:600,W:200,H:120},'Operations deck');s.parts=[];s.fits=[];s.hatches=[];C.placePart(s,'hangar',[300,0,0],30,{room,...opt},false);return {s,p:s.parts.find(p=>p.k==='hangar')};};
test('the part is named the operations deck; a saved design keeps its kind and its own names',()=>{
 assert.equal(C.PARTS.hangar.name,'運用甲板');const {s,p}=mk([100,60,12]);assert.equal(C.partLabel(p),'運用甲板');
 const back=C.deserialize(JSON.parse(JSON.stringify(C.serialize(s))));assert.equal(back.parts.find(q=>q.k==='hangar').room.join(),'100,60,12');
 p.label='第一格納庫';assert.equal(C.partLabel(p),'第一格納庫','a name the user gave stays');
});
test('the floor is the deck\'s lower face: length by width, and the height over it',()=>{
 const {p}=mk([100,60,12]),f=C.deckFloor(p);assert.ok(Math.abs(f.length-100)<1e-6&&Math.abs(f.width-60)<1e-6&&Math.abs(f.height-12)<1e-6&&Math.abs(f.area-6000)<1e-3,JSON.stringify(f));
 assert.equal(C.deckFloor({k:'cargo'}),null);
});
test('the waiting craft: rows on the floor with the stowing gap, either way round, none when taller than the deck',()=>{
 const {p}=mk([100,60,12]),g=C.STOW_GAP;
 /* 12.5 × 11.4 m craft: along 100 m floor((100+2)/14.5)=7, across 60 m floor(62/13.4)=4 → 28; turned: floor(102/13.4)=7, floor(62/14.5)=4 → 28 */
 assert.equal(C.deckWaiting(p,[12.5,11.4,2.4]),Math.floor((100+g)/(12.5+g))*Math.floor((60+g)/(11.4+g)));assert.equal(C.deckWaiting(p,[12.5,11.4,2.4]),28);
 assert.equal(C.deckWaiting(p,[58,20,5]),Math.max(Math.floor(102/60)*Math.floor(62/22),Math.floor(102/22)*Math.floor(62/60)),'turned round when that stands more');
 assert.equal(C.deckWaiting(p,[12,10,10.5]),0,'10.5 m + the gap is over the 12 m deck');assert.equal(C.deckWaiting(p,[120,70,3]),0,'larger than the floor');
 const big=mk([200,60,12]).p;assert.equal(C.deckWaiting(big,[12.5,11.4,2.4]),Math.max(Math.floor(202/14.5)*Math.floor(62/13.4),Math.floor(202/13.4)*Math.floor(62/14.5)),'a floor twice as long holds about twice as many');assert.equal(C.deckWaiting(big,[12.5,11.4,2.4]),60);
});
test('the design\'s figures carry the decks\' floor area',()=>{const {s}=mk([100,60,12]),S=C.computeStats(s);assert.equal(S.deckCount,1);assert.ok(Math.abs(S.deckFloorArea-6000)<1);});
