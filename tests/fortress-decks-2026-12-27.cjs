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
test('every class but the station keeps a layer a deck, whatever is built on it',()=>{
 const s=C.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'p'),D=C.deckCells(s);assert.equal(D.per,1);assert.equal(D.ns[1],D.F.n);assert.ok(D.rows.every(r=>!('numberTo'in r)));
 const Z={ns:[33,33,33]},F={y0:0,n:40000,pitch:4};assert.equal(C.deckLayers({shipClass:'dreadnought'},Z,F).per,1);assert.equal(C.deckLayers({},Z,F).per,1);assert.ok(C.deckLayers({shipClass:'station'},Z,F).per>1);
 assert.equal(C.deckLayers({shipClass:'station'},Z,{y0:0,n:2000,pitch:4}).per,1,'a small station is counted deck by deck');
});
test('a tall thin station has few slots and still too many decks: its layers are held too, up to the top',()=>{
 const s=C.newShip({L:2000,W:2000,H:160000,sec:'rect',plan:'rect'},'thin','station'),D=C.deckCells(s);assert.equal(D.F.n,40000);assert.ok(D.rows.length<=600,`${D.rows.length} layers`);
 assert.ok(D.rows.slice(5,-5).every(r=>r.cells>0),'no layer is empty');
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
test('a typed deck number counts from the top; an empty or impossible one changes nothing',()=>{
 const a=app.indexOf("    if(('deckBase'in t.dataset"),b=app.indexOf("\n    if('partlabel'in t.dataset)",a),block=app.slice(a,b);assert.ok(a>0&&b>a);
 const n=C.deckFrame(S160).n,type=(dataset,value)=>{const p={deckBase:100,deckSpan:10};let edits=0;vm.runInContext(block,vm.createContext({t:{dataset,value,tagName:'INPUT'},ship:S160,p,C:{deckFrame:C.deckFrame,deckFitOf:C.deckFitOf,snapDeckParts(){}},mutate:(_,f)=>{edits++;f();},editSel:f=>f(p),renderPanel(){}}));return [p.deckBase,p.deckSpan,edits];};
 const B={deckBase:'',deckNumber:''},K={deckSpan:''};assert.deepEqual(type(B,'39000'),[n-39000,10,1]);assert.deepEqual(type(B,''),[100,10,0]);assert.deepEqual(type(B,'0'),[100,10,0]);assert.deepEqual(type(B,'-5'),[100,10,0]);assert.deepEqual(type(B,'99999'),[0,10,1]);
 assert.deepEqual(type(K,'25'),[100,25,1]);assert.deepEqual(type(K,''),[100,10,0]);
});
test('the new lines have their English',()=>{
 const w=vm.createContext({navigator:{language:'en-US'}});for(const f of ['js/lang-en.js','js/i18n.js'])vm.runInContext('var window=globalThis;'+fs.readFileSync(path.join(root,f),'utf8'),w);
 const en=x=>vm.runInContext('KSI18n.english('+JSON.stringify(x)+')',w);
 assert.equal(en('第 1〜64 甲板'),'Decks 1–64');assert.equal(en('第 1〜64 甲板の平面'),'Decks 1–64 plan');assert.equal(en('第 3 甲板'),'Deck 3');
 for(const x of ['熱変換室（第 1〜78 甲板・前部）','居住区画（第 1〜78 甲板・中央前部）','兵員の居住区画（第 1〜78 甲板・後部）','甲板の数が多いので、表と図は 78 層ずつまとめて出しています。床と容積はまとめた甲板の合計です。'])assert.doesNotMatch(en(x),/[ぁ-んァ-ヶ一-龠]/,x);
});
