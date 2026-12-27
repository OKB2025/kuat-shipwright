'use strict';
/* 2026-12-27 (docs/fortress-decks-2026-12-27.md; user「githubの過去のロードマップにあるインターディクター級などの実装。またまだ行ってない部分など並列的に実装を進めて」):
   a battle station of 160 km has 40,000 decks and one of 2,000 km has 500,000. One layer of slots a deck did not finish (43 million slots and more), and the
   deck numbers ran over an Int16 from 32,768 up, so the top of a 160 km station had no decks at all. A layer now takes several whole decks there; every ship the
   ordinary limits allow keeps a layer a deck. */
const path=require('node:path'),fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
const ball=L=>{const s=C.newShip({...C.HULLS.sphere,L,W:L,H:L},'station','station');s.parts.push({id:1,k:'gen',c:[L/2,L/2,0],d:L*.1},{id:2,k:'command',c:[L*.7,L/2,0],d:100},{id:3,k:'engine',c:[L*.08,L/2,0],d:L*.02,dir:[-1,0,0]},{id:4,k:'zoneHangar',c:[L*.5,L*.3,0],room:[L*.05,L*.05,L*.02]});s.nextId=10;C.syncCompartments(s);C.snapDeckParts(s);return s;};
const S160=ball(160000),D160=C.deckCells(S160);

test('the slots of a 160 km station stay few, and its layers together are all its decks',()=>{
 const D=D160;assert.equal(D.F.n,40000,'4 m apart, as on every ship');assert.equal(D.F.pitch,4);
 assert.ok(D.per>1);assert.ok(D.N<=700000,`${D.N} slots`);assert.equal(D.ns[1],Math.ceil(D.F.n/D.per));
 const rows=D.rows;assert.equal(rows.at(-1).number,1,'the top deck is deck 1');assert.equal(rows[0].numberTo,40000);
 for(let j=1;j<rows.length;j++)assert.equal(rows[j].numberTo,rows[j-1].number-1,'no deck is left out or counted twice');
 assert.ok(Math.abs(D.cellRoomM3-D.areaPerCell*C.DECK_ROOM_H)<=1e-9*D.cellRoomM3,'3 m of room on every deck\'s floor');
});
test('the upper and the lower half of a sphere have the same floor (the deck numbers no longer run over)',()=>{
 const r=C.deckReport(S160,null).decks,n=r.length,half=a=>a.reduce((t,d)=>t+d.areaM2,0),k=n>>1,up=half(r.slice(0,k)),low=half(r.slice(n-k));
 assert.ok(up>0&&Math.abs(up-low)<low*.05,`${up} above, ${low} below`);
});
test('the free room of the layers is that of single decks (15 km: 3,750 decks, counted one by one before the change: 1.20605e12 m³)',()=>{
 const L=15000,s=C.newShip({...C.HULLS.sphere,L,W:L,H:L},'station','station'),D=C.deckCells(s),free=D.rows.reduce((n,r)=>n+r.free,0)*D.cellRoomM3;
 assert.ok(D.per>1);assert.ok(Math.abs(free/1206054498269.8962-1)<.01,`${free} m³`);
});
test('an ordinary ship keeps a layer a deck: the largest hull the limits allow stays under the bound',()=>{
 const s=C.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'p'),D=C.deckCells(s);assert.equal(D.per,1);assert.equal(D.ns[1],D.F.n);assert.ok(D.rows.every(r=>!('numberTo'in r)));
 const Z=C.zoneSpace(C.newShip({L:30000,W:10000,H:5000,sec:'rect',plan:'rect'},'p')),n=Math.ceil(5000/4);assert.equal(C.deckLayers(Z,{y0:0,n,pitch:4}).per,1,`${Z.ns} x ${n}`);
});
test('a box on a station stands on its decks and keeps them through a save',()=>{
 const p=S160.parts.find(p=>p.k==='zoneHangar');assert.ok(p.deckBase>4096);const b=C.deserialize(JSON.parse(JSON.stringify(C.serialize(S160)))).parts.find(q=>q.k==='zoneHangar');
 assert.equal(b.deckBase,p.deckBase);assert.equal(b.deckSpan,p.deckSpan);
 const D=D160,in0=D.rows.filter(r=>r.hangar>0);assert.ok(in0.length>0,'its slots are the hangar\'s');for(const r of in0)assert.ok(r.y[1]>p.c[1]-p.room[2]/2&&r.y[0]<p.c[1]+p.room[2]/2);
});
test('the editor types the deck in on a station (40,000 choices are no list) and keeps the list on a ship',()=>{
 const a=app.indexOf('const DECK_LIST_MAX='),fn=app.slice(a,app.indexOf('\n}',a)+2);
 const html=(ship,p)=>vm.runInContext(fn+';deckFieldsHTML(p)',vm.createContext({ship,p,C,num:v=>String(v)}));
 const p=S160.parts.find(p=>p.k==='zoneHangar'),h=html(S160,p);assert.ok(h.length<2000,`${h.length} characters`);assert.ok(!h.includes('<option'));
 assert.ok(h.includes(`value="${C.deckNumber(C.deckFrame(S160),p.deckBase)}" data-deck-base data-deck-number`));
 const s=C.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'p'),q={id:9,k:'zoneHangar',c:[150,20,0],room:[40,40,8],deckBase:4,deckSpan:2},h2=html(s,q);assert.equal(h2.split('<option').length-1,20+16);assert.ok(!h2.includes('data-deck-number'));
});
test('the new lines have their English',()=>{
 const w=vm.createContext({navigator:{language:'en-US'}});for(const f of ['js/lang-en.js','js/i18n.js'])vm.runInContext('var window=globalThis;'+fs.readFileSync(path.join(root,f),'utf8'),w);
 const en=fs.readFileSync(path.join(root,'js/lang-en.js'),'utf8');for(const k of ['第 {0}〜{1} 甲板','第 {0}〜{1} 甲板の平面','熱変換室（第 {0}〜{1} 甲板・{2}）','居住区画（第 {0}〜{1} 甲板・{2}）','兵員の居住区画（第 {0}〜{1} 甲板・{2}）'])assert.ok(en.includes(JSON.stringify(k)+':'),k);
});
