'use strict';
/* 2026-12-19 #154. #153 (user「部屋が入りきらないところは部屋が作られず、確実に入り切るところのみで作って」「各マスの交差点で判断して」) left the ISD with
   23.4M m³ of deck rooms at its ~27 m slots, 1,200 ratings without quarters and no troop quarters; the user accepted that with finer slots (~9 m) as the next task.
   The interior grid's columns are split into slots no wider than DECK_SLOT_MAX (10 m); a split slot's centre is tested on the ship's own bodies, as its corners
   are. A ship whose columns are already that narrow keeps its slots as they were. */
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
// 4000 m long: zoneSpace's columns along the keel are 4000/140 = 28.6 m wide (as the ISD's 27 m), split in three (9.5 m); across the beam they are narrower than 10 m.
const long=extra=>{const s=C.newShip({L:4000,W:100,H:40,sec:'rect',plan:'rect'},'Long deck fixture');s.parts=[{id:1,k:'gen',c:[2005,20,0],d:14},{id:2,k:'command',c:[3800,20,0],d:10},{id:3,k:'engine',c:[30,20,0],d:12,dir:[-1,0,0]},...(extra||[])];s.nextId=20;C.syncCompartments(s);return s;};
const short=()=>{const s=C.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'Short deck fixture');s.parts=[{id:1,k:'gen',c:[60,40,0],d:14},{id:2,k:'command',c:[250,40,0],d:10},{id:3,k:'engine',c:[15,40,0],d:12,dir:[-1,0,0]}];s.nextId=20;C.syncCompartments(s);return s;};
const ijk=(D,id)=>{const ns=D.ns,k=id%ns[2],j=((id-k)/ns[2])%ns[1],i=(id-k-j*ns[2])/(ns[1]*ns[2]);return [i,j,k];};
const corners=(D,id)=>{const hs=D.hs,[i,j,k]=ijk(D,id),e=hs.cell.map(v=>v*1e-3),o=[];for(const a of [0,1])for(const b of [0,1])for(const c of [0,1])o.push([hs.b[0]+i*hs.cell[0]+(a?hs.cell[0]-e[0]:e[0]),hs.b[1]+j*hs.cell[1]+(b?hs.cell[1]-e[1]:e[1]),hs.b[2]+k*hs.cell[2]+(c?hs.cell[2]-e[2]:e[2])]);return o;};

test('deck slots are no wider than DECK_SLOT_MAX: zoneSpace\'s wider columns are split',()=>{
 const s=long(),Z=C.zoneSpace(s),D=C.deckCells(s);
 assert.ok(Z.cell[0]>10,`the fixture's columns are wider than 10 m (${Z.cell[0]})`);
 assert.ok(D.hs.cell[0]<=10+1e-9&&D.hs.cell[2]<=10+1e-9,`slot ${D.hs.cell[0]} × ${D.hs.cell[2]} m`);
 assert.deepEqual([...D.hs.split],[Math.ceil(Z.cell[0]/10-1e-9),Math.max(1,Math.ceil(Z.cell[2]/10-1e-9))]);
 assert.equal(D.ns[0],Z.ns[0]*D.hs.split[0]);assert.equal(D.ns[2],Z.ns[2]*D.hs.split[1]);
 for(const a of [0,2])assert.ok(Math.abs(D.hs.b[a]+D.ns[a]*D.hs.cell[a]-(Z.b[a]+Z.ns[a]*Z.cell[a]))<1e-6,'the slots span the same interior');
});

test('a ship whose columns are no wider than 10 m keeps its slots as before (not split)',()=>{
 const s=short(),Z=C.zoneSpace(s),D=C.deckCells(s);assert.ok(Z.cell[0]<=10&&Z.cell[2]<=10);
 assert.deepEqual([...D.hs.split],[1,1]);assert.equal(D.ns[0],Z.ns[0]);assert.equal(D.ns[2],Z.ns[2]);assert.deepEqual([...D.hs.cell],[Z.cell[0],D.F.pitch,Z.cell[2]]);
});

test('split slots keep #153\'s rule: every room fits whole and no part reaches into a free room',()=>{
 const s=long(),D=C.deckCells(s),inShip=C.zoneSpace(s).bodies.inShip,parts=s.parts.filter(p=>p.k==='gen'||p.k==='engine');let rooms=0;
 for(let id=0;id<D.N;id++){if(D.deck[id]<0||D.kind[id]!==1||D.occ[id])continue;rooms++;for(const q of corners(D,id)){assert.ok(inShip(q),`room ${id} has a corner outside the ship`);for(const p of parts)assert.ok(!C.inPart(p,q),`room ${id} has a corner in part ${p.id}`);}}
 assert.ok(rooms>0);
});

test('finer slots give back the room around a part: the slots a reactor takes span about its own width, not two 28.6 m columns',()=>{
 const s=long(),D=C.deckCells(s),hs=D.hs,gen=s.parts.find(p=>p.k==='gen');let lo=Infinity,hi=-Infinity;
 for(let id=0;id<D.N;id++){if(D.deck[id]<0||!D.occ[id])continue;const [i]=ijk(D,id),x0=hs.b[0]+i*hs.cell[0];if(x0+hs.cell[0]<gen.c[0]-50||x0>gen.c[0]+50)continue;lo=Math.min(lo,x0);hi=Math.max(hi,x0+hs.cell[0]);}
 assert.ok(hi-lo<=14+2*10+1e-6,`the reactor's slots span ${hi-lo} m along the keel (its diameter 14 m, slot ${hs.cell[0]} m)`);
});

test('a ship too large for the split keeps wider slots: the slots inside stay within DECK_SLOT_BUDGET and all of them within DECK_SLOT_TOTAL',()=>{
 /* #154: at 10 m an 8 km box hull would take over 100M slots and the deck pass did not finish (tests/parts-consolidation-2026-12-05.cjs ran past 20 minutes, against under a minute before the split);
    the split stops short of the budget, and the ISD-sized ship above still splits. */
 const s=C.newShip({L:8000,W:2000,H:1000,plan:'rect',sec:'rect',bowW:1,bowH:1,stern:1},'Too large to split');s.parts=[];s.fits=[];
 const Z=C.zoneSpace(s),D=C.deckCells(s),[fx,fz]=D.hs.split;assert.ok(Z.cell[0]>10,'its columns are wider than DECK_SLOT_MAX');
 assert.ok(D.N<=Math.max(C.DECK_SLOT_TOTAL,Z.ns[0]*Z.ns[2]*D.ns[1]),`${D.N} slots`);
 let inside=0;for(let id=0;id<D.N;id++)if(D.deck[id]>=0)inside++;assert.ok(fx*fz===1||inside<=C.DECK_SLOT_BUDGET*1.5,`${inside} slots inside at ${fx}×${fz}`);
 assert.ok(C.DECK_SLOT_BUDGET>0&&C.DECK_SLOT_TOTAL>=C.DECK_SLOT_BUDGET);
 assert.ok(C.deckCells(long()).hs.split[0]>1,'the 4 km test ship still splits along its keel');
});

test('a split slot near the skin is judged on the ship\'s shape: no room reaches into a structure filled with command zone at the hull',()=>{
 /* #154 physics review FAIL: a split slot whose coarse cell has its centre outside the ship read no zone (the coarse mask), so rooms were made inside a
    command structure touching the hull (139 of them in the ISD's bridge structure 50; 48 in this tower). The slot's zone and its corners are now judged on the shape. */
 const tower={id:11,k:'struct',form:'box',c:[1000,55,0],s:[80,30,40],zoneFill:'command',label:'command tower rising from the hull top (y 40)'}/* box s is [length, width, height]: x 960–1040, z ±15, y 35–75 */;
 const s=long([tower]),D=C.deckCells(s),body=s.parts.find(p=>p.id===11),inT=q=>C.inPart(body,q);assert.ok(D.hs.split[0]>1,'the slots are split');
 let free=0,inside=0;for(let id=0;id<D.N;id++){if(D.deck[id]<0)continue;const cs=corners(D,id),c=cs.reduce((a,q)=>a.map((v,i)=>v+q[i]/8),[0,0,0]);if(inT(c))inside++;if(D.kind[id]!==1||D.occ[id])continue;free++;
  for(const q of [c,...cs])assert.ok(!inT(q),`free slot ${id} reaches into the command structure at ${q.map(v=>v.toFixed(1))}`);}
 assert.ok(free>0&&inside>0,'the ship has rooms and slots in the structure');
});

test('a ship too large to split keeps #153\'s large-slot check: no part reaches into a room slot anywhere',()=>{
 /* #154 physics review: the large-slot check of tests/deck-slots-fit-2026-12-19.cjs now meets split slots; a ship past DECK_SLOT_BUDGET keeps slots tens
    of metres wide, so the same lattice check runs on one. */
 const s=C.newShip({L:8000,W:2000,H:1000,plan:'rect',sec:'rect',bowW:1,bowH:1,stern:1},'Large unsplit fixture');
 s.parts=[{id:1,k:'gen',c:[2000,500,0],d:120},{id:4,k:'gen',c:[4100,187,613],d:90},{id:5,k:'gen',c:[5600,751,-371],d:70}];s.fits=[];s.nextId=20;C.syncCompartments(s);
 const D=C.deckCells(s),hs=D.hs,ns=D.ns,parts=C.allOccupied(s).filter(p=>!p._zone&&!C.zoneBoxKind(p)).map(p=>({p,b:C.partAABB(p)}));let rooms=0,looked=0;
 assert.deepEqual([...hs.split],[1,1],'not split');assert.ok(hs.cell[0]>30,`slots ${hs.cell[0].toFixed(1)} m`);
 for(let id=0;id<D.N;id++){if(D.deck[id]<0||D.kind[id]!==1||D.occ[id])continue;rooms++;const [i,j,k]=ijk(D,id),lo=[hs.b[0]+i*hs.cell[0],hs.b[1]+j*hs.cell[1],hs.b[2]+k*hs.cell[2]];
  for(const {p,b} of parts){const L=[0,1,2].map(a=>Math.max(lo[a],b[a])),H=[0,1,2].map(a=>Math.min(lo[a]+hs.cell[a],b[a+3]));if(L.some((v,a)=>H[a]-v<=hs.cell[a]*1e-3))continue;looked++;
   for(let x=0;x<7;x++)for(let y=0;y<3;y++)for(let z=0;z<7;z++){const q=[L[0]+(H[0]-L[0])*(x+.5)/7,L[1]+(H[1]-L[1])*(y+.5)/3,L[2]+(H[2]-L[2])*(z+.5)/7];assert.ok(!C.inPart(p,q),`room slot ${id} has part ${p.id} reaching into it at ${q.map(v=>v.toFixed(1))}`);}}}
 assert.ok(rooms>0&&looked>0,`${rooms} room slots, ${looked} next to a part's box`);
});
