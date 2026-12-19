'use strict';
/* 2026-12-19 #153 (user, on an Imperial I design whose bridge roof, antenna, sensor domes and reactor casing were given deck rooms:
   「何故反応炉がある張り出しやアンテナなどのパーツ上に甲板が作られるのか」, then「一部が重なってるなら部屋化するのではなく、部屋が入りきらないところは
   部屋が作られず、確実に入り切るところのみで作って」「各マスの交差点で判断して」).
   A deck slot is a room only where the whole slot fits: its eight corners (the grid's crossing points) all lie inside the ship, no corner lies in another
   zone, and no part reaches into it (a route, capsule or sphere measured against the slot's box; a structure by its faces against the box; any other
   shape at the slot's centre, corners and a lattice over the overlap; a part smaller than the slot). Before, the slot's centre alone decided. */
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const mk=extra=>{const s=C.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'Deck slot fixture');s.parts=[{id:1,k:'gen',c:[60,40,0],d:14},{id:2,k:'command',c:[250,40,0],d:10},{id:3,k:'engine',c:[15,40,0],d:12,dir:[-1,0,0]},...(extra||[])];s.nextId=20;C.syncCompartments(s);return s;};
const slotCorners=(D,id)=>{const hs=D.hs,ns=D.ns,k=id%ns[2],j=((id-k)/ns[2])%ns[1],i=(id-k-j*ns[2])/(ns[1]*ns[2]),e=hs.cell.map(v=>v*1e-3),o=[];
 for(const a of [0,1])for(const b of [0,1])for(const c of [0,1])o.push([hs.b[0]+i*hs.cell[0]+(a?hs.cell[0]-e[0]:e[0]),hs.b[1]+j*hs.cell[1]+(b?hs.cell[1]-e[1]:e[1]),hs.b[2]+k*hs.cell[2]+(c?hs.cell[2]-e[2]:e[2])]);return o;};

test('every room slot fits whole: its eight corners are inside the ship',()=>{
 const s=mk(),D=C.deckCells(s),inShip=C.zoneSpace(s).bodies.inShip;let rooms=0;
 for(let id=0;id<D.N;id++){if(D.deck[id]<0)continue;rooms++;for(const q of slotCorners(D,id))assert.ok(inShip(q),`slot ${id} has a corner outside the ship at ${q.map(v=>v.toFixed(2))}`);}
 assert.ok(rooms>0,'the plain hull still has its decks');
});

test('a thin plate on the hull gets no deck room (thinner than a deck slot)',()=>{
 const plate={id:10,k:'struct',form:'box',c:[150,81.5,0],s:[100,100,3],label:'thin plate'};
 const s=mk([plate]),D=C.deckCells(s),top=80-1e-6;let above=0;
 for(let id=0;id<D.N;id++){if(D.deck[id]<0)continue;const j=Math.floor(((id-id%D.ns[2])/D.ns[2])%D.ns[1]);const y0=D.hs.b[1]+j*D.hs.cell[1];if(y0+D.hs.cell[1]>top+1e-3)above++;}
 assert.equal(above,0,'no slot reaching above the hull top (into the 3 m plate) is a room');
});

test('a slot that a part only touches at a corner is the part\'s, not a room',()=>{
 const s=mk(),D=C.deckCells(s),parts=s.parts.filter(p=>p.k==='gen'||p.k==='engine');let checked=0;
 for(let id=0;id<D.N;id++){if(D.deck[id]<0||D.kind[id]!==1||D.occ[id])continue;for(const q of slotCorners(D,id))for(const p of parts){checked++;assert.ok(!C.inPart(p,q),`free slot ${id} has a corner inside part ${p.id}`);}}
 assert.ok(checked>0);
 // and the reactor (d 14 m) takes more slots than those whose centre it holds
 const hs=D.hs,ns=D.ns,gen=s.parts.find(p=>p.k==='gen');let byCentre=0,taken=0;
 for(let id=0;id<D.N;id++){if(D.deck[id]<0)continue;const k=id%ns[2],j=((id-k)/ns[2])%ns[1],i=(id-k-j*ns[2])/(ns[1]*ns[2]),q=[hs.b[0]+(i+.5)*hs.cell[0],hs.b[1]+(j+.5)*hs.cell[1],hs.b[2]+(k+.5)*hs.cell[2]];if(C.inPart(gen,q))byCentre++;if(D.occ[id]&&slotCorners(D,id).concat([q]).some(x=>C.inPart(gen,x)))taken++;}
 assert.ok(taken>byCentre,`the reactor takes ${taken} slots, more than the ${byCentre} whose centre it holds`);
});

test('a slot half in a structure filled with command zone is not a room',()=>{
 const tower={id:11,k:'struct',form:'box',c:[200,40,0],s:[30,30,30],zoneFill:'command',label:'command box'};
 const s=mk([tower]),D=C.deckCells(s),inT=q=>q[0]>=185&&q[0]<=215&&q[1]>=25&&q[1]<=55&&q[2]>=-15&&q[2]<=15;
 for(let id=0;id<D.N;id++){if(D.deck[id]<0||D.kind[id]!==1)continue;for(const q of slotCorners(D,id))assert.ok(!inT(q),`free slot ${id} reaches into the command structure`);}
});

test('a hangar snapped to deck boundaries takes only the decks it spans, not the slots above and below',()=>{
 // A snapped part's floor and roof lie exactly on slot boundaries; touching a slot there must not take it (physics review of #153).
 const s=mk([{id:12,k:'hangar',c:[150,40,0],room:[40,30,8]}]),p=s.parts.find(q=>q.id===12);Object.assign(p,C.deckFitOf(s,p));C.snapDeckParts(s);C.syncCompartments(s);
 const D=C.deckCells(s),D0=C.deckCells(mk()),hs=D.hs,ns=D.ns,lo=p.c[1]-p.room[2]/2,hi=p.c[1]+p.room[2]/2,onB=y=>Math.abs((y-hs.b[1])/hs.cell[1]-Math.round((y-hs.b[1])/hs.cell[1]))<1e-9;
 assert.deepEqual(D.ns,D0.ns);assert.ok(onB(lo)&&onB(hi),`the snapped hangar (${lo}..${hi} m) stands on slot boundaries`);let within=0;
 for(let id=0;id<D.N;id++){const k=id%ns[2],j=((id-k)/ns[2])%ns[1],y0=hs.b[1]+j*hs.cell[1];if(Math.min(y0+hs.cell[1],hi)-Math.max(y0,lo)>1e-6){if(D.occ[id]&&!D0.occ[id])within++;continue;}
  assert.equal(!!D.occ[id],!!D0.occ[id],`slot ${id} (deck layer ${j}) outside the hangar's height changed occupancy`);}
 assert.ok(within>0,'the hangar does take the slots of the decks it spans');
});

test('no part reaches into a room slot anywhere, not only at its centre and corners (large slots)',()=>{
 // physics review of #153: on a large ship (slots tens of metres wide) a sphere could dip into a slot between the ten test points and leave a room there.
 const s=C.newShip({L:1600,W:600,H:200,sec:'rect',plan:'rect'},'Large deck slot fixture');
 s.parts=[{id:1,k:'gen',c:[400,100,0],d:30},{id:2,k:'command',c:[1500,100,0],d:20},{id:3,k:'engine',c:[40,100,0],d:40,dir:[-1,0,0]},{id:4,k:'gen',c:[800,37,113],d:18},{id:5,k:'gen',c:[1100,151,-171],d:16}];s.nextId=20;C.syncCompartments(s);
 const D=C.deckCells(s),hs=D.hs,ns=D.ns,parts=C.allOccupied(s).filter(p=>!p._zone&&!C.zoneBoxKind(p)).map(p=>({p,b:C.partAABB(p)}));let rooms=0,looked=0;
 /* expectation changed 2026-12-19 (#154; #153's accepted consequence, user「このまま進める（推奨）」 with finer ~9 m slots as the next task): deck slots are no
    longer as wide as zoneSpace's columns. The check stays on a ship whose columns are large; its slots are those columns split to no more than DECK_SLOT_MAX. */
 const Z=C.zoneSpace(s);assert.ok(Z.cell[0]>15,`the interior grid's columns are large (${Z.cell[0].toFixed(1)} m)`);assert.ok(hs.cell[0]<=10+1e-9&&hs.split[0]>1,`split into slots of ${hs.cell[0].toFixed(1)} m`);
 for(let id=0;id<D.N;id++){if(D.deck[id]<0||D.kind[id]!==1||D.occ[id])continue;rooms++;const k=id%ns[2],j=((id-k)/ns[2])%ns[1],i=(id-k-j*ns[2])/(ns[1]*ns[2]),lo=[hs.b[0]+i*hs.cell[0],hs.b[1]+j*hs.cell[1],hs.b[2]+k*hs.cell[2]];
  for(const {p,b} of parts){const L=[0,1,2].map(a=>Math.max(lo[a],b[a])),H=[0,1,2].map(a=>Math.min(lo[a]+hs.cell[a],b[a+3]));if(L.some((v,a)=>H[a]-v<=hs.cell[a]*1e-3))continue;looked++;
   for(let x=0;x<7;x++)for(let y=0;y<3;y++)for(let z=0;z<7;z++){const q=[L[0]+(H[0]-L[0])*(x+.5)/7,L[1]+(H[1]-L[1])*(y+.5)/3,L[2]+(H[2]-L[2])*(z+.5)/7];assert.ok(!C.inPart(p,q),`room slot ${id} has part ${p.id} (${p.k}) reaching into it at ${q.map(v=>v.toFixed(1))}`);}}}
 assert.ok(rooms>0&&looked>0,`${rooms} room slots, ${looked} next to a part's box`);
});
