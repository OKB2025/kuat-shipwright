#!/usr/bin/env node
'use strict';
/* 2026-12-30 Doors that were only drawn become flap doors (docs/doors-that-open-2026-12-30.md). The troop room is brought to the door in two pieces, as on the T2: a small
   one right behind the door, outside the inner hull, and the room itself, with as many seats as before. Nothing of the outside is touched. Runs again on a newer design:
   rooms are found by their names, and a design that already has its door is left alone.
   node scripts/open-drawn-doors.cjs [key …] [--out DIR]   (without --out: assets/source/examples and its manifest) */
const fs=require('fs'),path=require('path'),zlib=require('zlib'),crypto=require('crypto');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..'));
const BACK='（乗降口）';
/* box: [x0,y0,z0,x1,y1,z1] m. room: the troop room's name; lobby: the piece behind the door; to: where the room itself begins (its other end moves until the seats are as before);
   leafM: how thick the drawn door is; move: other rooms that make way (name: how far, m). */
const BROADSWORD={room:/^兵員室（8席）$/,face:'aft',lobby:[.2,.78,-1.38,1.14,2.64,1.38],to:1.15,leafM:.5};
/* the ride's doors slide open side by side (docs): .76 m wide, .1 m of wall between them, so each runs aft in two leaves, one over the other */
const SLATS={slats:2,slatPark:.09};
const STARSPEEDER={halls:[2.05,2.91,3.77,4.63,5.49].flatMap((x,i)=>[['stbd','右'],['port','左']].map(([face,n])=>[`搭乗扉 ${i+1}（${n}）`,face,[x+.005,1.13,face==='stbd'?2.66:-3.16,(i===4?6.29:x+.8)-.005,2.84,face==='stbd'?3.16:-2.66],.3,'slide',.5,SLATS]))};
const DOORS={broadsword_mavr:BROADSWORD,broadsword_mavr_aa:BROADSWORD,broadsword_mavr_howitzer:BROADSWORD,broadsword_mavr_missile:BROADSWORD,broadsword_mavr_rail:BROADSWORD,
 chariot_lavr_apc:{room:/^兵員室$/,face:'aft',lobby:[.17,1.05,-.86,.99,2.65,.86],to:1,leafM:.55},
 chariot_lavr_turret:{room:/^兵員室（6席）$/,face:'aft',lobby:[.17,1.05,-.86,.99,2.65,.86],to:1,leafM:.55,move:[[/^エネルギーセル$/,[1.15,0,0]]]},
 scythe_havr:{room:/^兵員室（24席）$/,face:'aft',lobby:[1.33,2.46,-4.66,2.09,4.34,-1.94],to:2.1,leafM:.36/* with the dark plate behind the leaf, which shows round its corners */},
 scythe_havr_rail:{room:/^兵員室（24席）$/,face:'aft',lobby:[1.33,2.46,-4.66,2.09,4.34,-1.94],to:2.1,leafM:.36/* with the dark plate behind the leaf, which shows round its corners */},
 /* 2026-12-30 (user「ロープで降りる」) those that stand high: their doors part and the men go down ropes. doors: [face, box behind it, what is its own]; also: a door no man goes down by; room: the one that gives up seats for them, from its end `cut` */
 at_te:{rope:true,room:/^後部兵員室（10席）$/,drop:/^前部兵員室（10席）$/,doors:[['stbd',[11.05,3.7,2.35,12.95,6.45,4.24]],['port',[11.05,3.7,-4.24,12.95,6.45,-2.35]],['aft',[.05,5.24,-.95,1.9,6.42,.95],{door:'flap',leafM:.5,of:'room',name:'後ろ'}]],leafM:1.35},
 spha_t:{rope:true,room:/^兵員室（20席）$/,doors:[['port',[32.2,5.9,-7.9,33.3,8.2,-6.45]]],leafM:.95},
 spha_rail:{rope:true,room:/^兵員室（20席）$/,doors:[['port',[32.2,5.9,-7.9,33.3,8.2,-6.45]]],leafM:.95},
 /* 2026-12-30 (user「ATATが降りるのは横の扉では？」) by the square door in the middle of either side; the one astern is the speeder bikes' */
 at_at:{rope:true,room:/^上部兵員室（24席）$/,drop:/^下部兵員室（16席）$/,doors:[['stbd',[8.5,17.25,1.97,12.6,20.2,3.25]],['port',[8.5,17.25,-3.25,12.6,20.2,-1.97]]],leafM:1,also:['aft',[1.35,17.05,-1.72,2.95,19.08,1.72],{leafM:1.25,label:'スピーダーバイク格納庫（後ろの扉）'}]},
 havw_a6:{rope:true,room:/^兵員室$/,doors:[['stbd',[2.56,13.02,2.3,4.05,13.99,3.75]],['port',[2.56,13.02,-3.75,4.05,13.99,-2.3]]],leafM:.45},
 /* 2026-12-30 ships: the rooms the men sit in stay as they are; a hold behind each drawn door and the passages from it to them are added, floor to walk over with no seats (seatMax 0). hold: where the cargo room goes. halls: [name, face or null for a passage, box, leafM, door]; move: equipment that makes way (by how far, m; its new size) */
 /* the ST-70's cargo room stood right across its side doors: it gives them its two ends and takes as much floor abaft */
 st70:{halls:[['後部船倉','aft',[.7,3.12,-1.68,3.4,5.88,1.68],.75],['船倉から搭乗口への通路',null,[3.42,2.5,1.91,12,4,2.55]],['側面搭乗口（右）','stbd',[12.02,2.62,1.95,13.58,5.38,3.2],.35],['側面搭乗口（左）','port',[12.02,2.62,-3.2,13.58,5.38,-1.95],.35],['搭乗口から兵員室への通路',null,[13.6,2.5,-2.6,14.78,4.45,2.6]]],hold:[/^貨物室$/,[10.33,2.7,-1.9,13.4,5.1,1.9]]},
 yt1300:{halls:[['乗降用斜路','bottom',[14.02,1.3,6.02,17.38,3.5,7.58],1.2],['斜路から客室への通路',null,[14.7,2.9,2.42,16.3,4.8,6]]]},
 yt2400:{halls:[['艦首貨物口','fore',[17,2.62,-3.05,18.97,4.58,3.05],.45],['貨物口から客室への通路',null,[14.32,2.65,.4,16.98,4.55,2.4]]]},
 vcx100:{halls:[['腹部船倉','bottom',[17.42,2.55,-1.98,22.98,5.4,1.98],.5],['船倉から客室への階段',null,[23,3.3,-.8,26.18,7.3,.8]]]},
 /* the HWK-290's cargo room stood across the front of its belly door: the cabin moves up to the door and the cargo room ahead of the cabin; its heat converter and shield generator go to either side of the cabin */
 hwk290:{halls:[['腹部船倉','bottom',[9.02,.94,-1.28,13.98,2.88,1.28],.4]],move:[[/^熱変換器$/,[5.2,.55,-1]],[/^シールド発生器$/,[5.2,.45,.6]],[/^客室/,[-1.97,0,0],[1.9,2,1.8]]],hold:[/^貨物室$/,[16.06,1.6,-2,18.62,3.5,2]]},
 interior_shuttle:{halls:[['後部乗降口','aft',[2.25,3.72,-1.38,3.5,6.78,1.38],.75],['乗降口から客席への通路',null,[3.52,3.3,-1.55,10.03,4.88,1.55]],['客席の間の通路',null,[12.27,4.9,-.7,13.08,6.5,.7]]]},
 starspeeder_1000:STARSPEEDER,starspeeder_3000:STARSPEEDER,
 ground_shield_gate:{halls:[['前の大扉の広間','fore',[136,.25,-14.35,154.2,27.95,14.35],4.4,'lr',.01],['後の大扉の広間','aft',[-154.2,.25,-14.35,-136,27.95,14.35],4.4,'lr',.99]]}};
const r4=v=>+v.toFixed(4),boxOf=p=>[p.c[0]-p.room[0]/2,p.c[1]-p.room[2]/2,p.c[2]-p.room[1]/2,p.c[0]+p.room[0]/2,p.c[1]+p.room[2]/2,p.c[2]+p.room[1]/2];
const put=(p,b)=>{p.c=[0,1,2].map(i=>r4((b[i]+b[i+3])/2));p.room=[r4(b[3]-b[0]),r4(b[5]-b[2]),r4(b[4]-b[1])];p.d=+Math.cbrt(p.room[0]*p.room[1]*p.room[2]).toFixed(6);};
function openRopeDoors(C,ship,D){
 const find=re=>ship.parts.find(p=>p.k==='hangar'&&p.troopSeats&&re.test(p.label||'')),room=find(D.room);if(!room)throw new Error('no troop room');const seats=C.computeStats(ship).seatTroops,name=room.label.replace(/（.*/,''),out=find(D.drop||/^$/);
 const hold=(box,label,troops=true)=>{const p={id:ship.nextId++,k:'hangar',c:[0,0,0],d:1,...(room.techGen!=null?{techGen:room.techGen}:{}),label,room:[1,1,1],airRole:'mixed',...(troops?{troopSeats:true}:{}),corner:0,autoFit:false};put(p,box);ship.parts.push(p);return p;};
 const made=D.doors.map(([face,box,q={}],i)=>[face,hold(box,(out&&q.of!=='room'?out.label.replace(/（.*/,''):name)+BACK.slice(0,-1)+(q.name||D.doors.length>1?'・'+(q.name||(i?'左':'右')):'')+'）'),q]),also=D.also&&[D.also[0],hold(D.also[1],D.also[2].label,false),D.also[2],true];
 if(out)ship.parts=ship.parts.filter(p=>p!==out);
 /* the room gives up what the seats behind the doors take: as long as it has to be for as many seats as before (a seat is TROOP_SEAT_M3 of room) */
 const b=boxOf(room);
 const hs=[...made,...(also?[also]:[])].map(([face,p,q,shut])=>{const h=C.setAviationSurfaceMode(ship,p,face,'open');if(!h)throw new Error('no opening '+face);Object.assign(h,{motion:'slide',door:q.door||'lr',open:0,aperture:.98,sill:.99,crewProfile:'automated',leaf:'parts',leafM:q.leafM||D.leafM,...(shut?{}:{way:'rope'})});return h;});let S=C.computeStats(ship),long=b[3]-b[0];
 for(let i=0;i<4;i++){const vol=p=>S.info[p.id]?.overlap?0:C.partVolume(p),V=ship.parts.filter(p=>p!==room&&p.k==='hangar'&&p.troopSeats).reduce((n,p)=>n+vol(p),0),each=vol(room)/long,need=(seats*C.TROOP_SEAT_M3-V)/each;if(!(need>.4))throw new Error('too much room behind the doors: '+need);if(S.seatTroops===seats&&long-need<.05)break;long=Math.ceil(need*100+.5)/100;put(room,[b[0],b[1],b[2],r4(b[0]+long),b[4],b[5]]);S=C.computeStats(ship);}
 if(S.seatTroops!==seats)throw new Error(`${S.seatTroops} seats, not ${seats}`);
 for(const h of hs){const o=C.openingBounds(ship,h);if(!o||h.hullOwner)throw new Error('the door does not reach the outside');}return {hs,h:hs[0],o:C.openingBounds(ship,hs[0]),seats,S};
}
function openHalls(C,ship,D){
 const seats=C.computeStats(ship).seatTroops,first=ship.parts.find(p=>p.k==='hangar'&&p.troopSeats),hs=[];
 for(const [re,by,size] of D.move||[])for(const p of ship.parts.filter(p=>re.test(p.label||'')&&p.k!=='struct')){p.c=p.c.map((v,i)=>r4(v+by[i]));if(size){p.room=size.slice();p.d=+Math.cbrt(size[0]*size[1]*size[2]).toFixed(6);}}
 if(D.hold){const [re,b]=D.hold,p=ship.parts.find(p=>p.zoneFill&&re.test(p.label||''));if(!p)throw new Error('no cargo room');p.c=[0,1,2].map(i=>r4((b[i]+b[i+3])/2));p.s=[r4(b[3]-b[0]),r4(b[5]-b[2]),r4(b[4]-b[1])];}
 for(const [label,face,box,leafM,door='flap',sill=.5,more={}] of D.halls){const p={id:ship.nextId++,k:'hangar',c:[0,0,0],d:1,...(first?.techGen!=null?{techGen:first.techGen}:{}),label,room:[1,1,1],airRole:'mixed',troopSeats:true,seatMax:0,corner:0,autoFit:false};put(p,box);ship.parts.push(p);if(!face)continue;
  const h=C.setAviationSurfaceMode(ship,p,face,'open',true/* a ramp in the belly, as the Kappa shuttle's: no craft goes out by it */);if(!h)throw new Error('no opening '+label);Object.assign(h,{motion:'slide',door,open:0,aperture:.98,sill,crewProfile:'automated',leaf:'parts',leafM,...more});hs.push(h);}
 const S=C.computeStats(ship);if(S.seatTroops!==seats)throw new Error(`${S.seatTroops} seats, not ${seats}`);for(const h of hs)if(!C.openingBounds(ship,h))throw new Error('the door does not reach the outside: '+h.face);return {hs,h:hs[0],o:C.openingBounds(ship,hs[0]),seats,S};
}
function openDoor(C,ship,D){
 if(D.halls)return openHalls(C,ship,D);
 if(D.rope)return openRopeDoors(C,ship,D);
 const room=ship.parts.find(p=>p.k==='hangar'&&p.troopSeats&&D.room.test(p.label||''));if(!room)throw new Error('no troop room');const seats=C.computeStats(ship).seatTroops,name=room.label.replace(/（.*/,'');
 for(const [re,by] of D.move||[])for(const p of ship.parts.filter(p=>re.test(p.label||'')&&p.k!=='struct'))p.c=p.c.map((v,i)=>r4(v+by[i]));
 const lobby={id:ship.nextId++,k:'hangar',c:[0,0,0],d:1,...(room.techGen!=null?{techGen:room.techGen}:{}),label:name+BACK,room:[1,1,1],airRole:'mixed',troopSeats:true,corner:0,autoFit:false};put(lobby,D.lobby);ship.parts.push(lobby);
 const b=boxOf(room),A=(b[4]-b[1])*(b[5]-b[2]);b[0]=D.to;let end=b[3];const L=D.lobby,V=(L[3]-L[0])*(L[4]-L[1])*(L[5]-L[2]),least=D.to+(A*(boxOf(room)[3]-boxOf(room)[0])-V)/A-.1/* where the seats would be as before if all of both rooms lay inside */;let best=null;
 for(let x=least;x<=end+1.2+1e-9;x+=.05){put(room,[...b.slice(0,3),x,b[4],b[5]]);if(C.computeStats(ship).seatTroops>=seats){best=x;break;}}if(best==null)throw new Error('seats lost');
 const h=C.setAviationSurfaceMode(ship,lobby,D.face,'open');if(!h)throw new Error('no opening');Object.assign(h,{motion:'slide',door:'flap',open:0,aperture:.98,sill:.99,crewProfile:'automated',leaf:'parts',leafM:D.leafM});C.computeStats(ship);
 const o=C.openingBounds(ship,h);if(!o||h.hullOwner)throw new Error('the door does not reach the outside');return {h,o,seats};
}
module.exports={DOORS,openDoor,BACK};
if(require.main===module){
 const {loadRuntime}=require('./update-ship-examples.cjs'),{C}=loadRuntime(root),args=process.argv.slice(2),oi=args.indexOf('--out'),out=oi>=0?path.resolve(args[oi+1]):null,keys=args.filter((a,i)=>!a.startsWith('--')&&(oi<0||i!==oi+1));
 const dir=path.join(root,'assets/source/examples'),mf=path.join(dir,'manifest.json');
 for(const k of keys.length?keys:Object.keys(DOORS)){const f=path.join(dir,k+'.json.gz'),src=JSON.parse(zlib.gunzipSync(fs.readFileSync(f)));if(src.parts.some(p=>p.k==='hangar'&&((p.label||'').includes(BACK.slice(0,-1))||DOORS[k].halls?.some(q=>q[0]===p.label)))){console.log(k,'has its door');continue;}
  const ship=C.deserialize(JSON.parse(JSON.stringify(src))),{h,o}=openDoor(C,ship,DOORS[k]),made=C.serialize(ship),had=new Set(src.parts.map(p=>p.id));
  /* the file stays the user's: only the rooms that were moved, the new one and the hatch are written into it */
  const strip=p=>JSON.parse(JSON.stringify(p,(q,v)=>q.startsWith('_')?undefined:v)),moved=new Map(ship.parts.map(p=>[p.id,p]));for(const p of src.parts){const q=moved.get(p.id);if(q&&p.k!=='struct'&&JSON.stringify([p.c,p.room])!==JSON.stringify([q.c,q.room])&&(DOORS[k].room?.test(p.label||'')||(DOORS[k].move||[]).some(([re])=>re.test(p.label||'')))){p.c=q.c.slice();if(q.room&&p.room){p.room=q.room.slice();p.d=q.d;}}else if(q&&p.zoneFill&&DOORS[k].hold?.[0].test(p.label||'')){p.c=q.c.slice();p.s=q.s.slice();}}
  if(DOORS[k].drop)src.parts=src.parts.filter(p=>p.k!=='hangar'||moved.has(p.id));/* the room its doors' rooms took the place of */for(const p of made.parts)if(!had.has(p.id))src.parts.push(strip(p));src.hatches=made.hatches.map(strip);for(const p of src.parts){const q=made.parts.find(q=>q.id===p.id);if(p.hullData&&q?.hullData?.hatches?.length)p.hullData.hatches=q.hullData.hatches.map(strip);}/* an opening in a hull structure is the hull's own */if(DOORS[k].halls){const read=C.serialize(C.deserialize(JSON.parse(JSON.stringify(src))));src.parts=src.parts.map(p=>p.k==='hangar'?strip(read.parts.find(q=>q.id===p.id)):p);}/* the rooms as the game reads them */src.nextId=made.nextId;
  const raw=JSON.stringify(src),to=path.join(out||dir,k+'.json.gz');fs.mkdirSync(path.dirname(to),{recursive:true});fs.writeFileSync(to,zlib.gzipSync(raw,{level:9,mtime:0}));
  if(!out){const m=JSON.parse(fs.readFileSync(mf,'utf8')),e=m.designs[k];if(e){const sha=b=>crypto.createHash('sha256').update(b).digest('hex');Object.assign(e,{gzip_sha256:sha(fs.readFileSync(to)),source_sha256:sha(raw),source_bytes:Buffer.byteLength(raw)});fs.writeFileSync(mf,JSON.stringify(m,null,1)+'\n');}}
  console.log(k,h.face,'opening',o.slice(0,6).map(v=>+v.toFixed(2)).join(' '),+C.hatchLeafM2(h).toFixed(2)+' m²');}
}
