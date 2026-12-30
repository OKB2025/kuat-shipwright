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
 havw_a6:{rope:true,room:/^兵員室$/,doors:[['stbd',[2.56,13.02,2.3,4.05,13.99,3.75]],['port',[2.56,13.02,-3.75,4.05,13.99,-2.3]]],leafM:.45}};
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
function openDoor(C,ship,D){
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
 for(const k of keys.length?keys:Object.keys(DOORS)){const f=path.join(dir,k+'.json.gz'),src=JSON.parse(zlib.gunzipSync(fs.readFileSync(f)));if(src.parts.some(p=>p.k==='hangar'&&(p.label||'').includes(BACK.slice(0,-1)))){console.log(k,'has its door');continue;}
  const ship=C.deserialize(JSON.parse(JSON.stringify(src))),{h,o}=openDoor(C,ship,DOORS[k]),made=C.serialize(ship),had=new Set(src.parts.map(p=>p.id));
  /* the file stays the user's: only the rooms that were moved, the new one and the hatch are written into it */
  const strip=p=>JSON.parse(JSON.stringify(p,(q,v)=>q.startsWith('_')?undefined:v)),moved=new Map(ship.parts.map(p=>[p.id,p]));for(const p of src.parts){const q=moved.get(p.id);if(q&&p.k!=='struct'&&JSON.stringify([p.c,p.room])!==JSON.stringify([q.c,q.room])&&(DOORS[k].room.test(p.label||'')||(DOORS[k].move||[]).some(([re])=>re.test(p.label||'')))){p.c=q.c.slice();if(q.room&&p.room){p.room=q.room.slice();p.d=q.d;}}}
  if(DOORS[k].drop)src.parts=src.parts.filter(p=>p.k!=='hangar'||moved.has(p.id));/* the room its doors' rooms took the place of */for(const p of made.parts)if(!had.has(p.id))src.parts.push(strip(p));src.hatches=made.hatches.map(strip);src.nextId=made.nextId;
  const raw=JSON.stringify(src),to=path.join(out||dir,k+'.json.gz');fs.mkdirSync(path.dirname(to),{recursive:true});fs.writeFileSync(to,zlib.gzipSync(raw,{level:9,mtime:0}));
  if(!out){const m=JSON.parse(fs.readFileSync(mf,'utf8')),e=m.designs[k];if(e){const sha=b=>crypto.createHash('sha256').update(b).digest('hex');Object.assign(e,{gzip_sha256:sha(fs.readFileSync(to)),source_sha256:sha(raw),source_bytes:Buffer.byteLength(raw)});fs.writeFileSync(mf,JSON.stringify(m,null,1)+'\n');}}
  console.log(k,h.face,'opening',o.slice(0,6).map(v=>+v.toFixed(2)).join(' '),+C.hatchLeafM2(h).toFixed(2)+' m²');}
}
