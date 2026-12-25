'use strict';
/* 2026-12-24 #207 (user「船体の構造物分けについて、細かいトレンチの張り出しは区画に数えない」, with a drawing of a wedge hull's section: the interior ends at the inner wall of the
   trench in the hull's side): the lips over and under such a trench, and the small bodies in it, are in no zone. They stay part of the ship. */
const fs=require('node:fs'),zlib=require('node:zlib'),path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require('../scripts/update-ship-examples.cjs').loadRuntime(root);
const plain=v=>JSON.parse(JSON.stringify(v)),near=(a,b,part,why='')=>assert.ok(Math.abs(a-b)<=Math.abs(b)*part,`${why} ${a} for ${b}`);
const L=400,W=200,DEPTH=10,FROM=.2,TO=.8,RUN=(TO-FROM)*L;
const profile=H=>({plan:'rect',sec:'rect',L,W,H,bowW:1,bowH:1,stern:1,bowFree:true,stations:[[0,1,1],[1,1,1]]}),trench=(o={})=>({id:90,side:'both',from:FROM,to:TO,level:.5,height:6,depth:DEPTH,taper:false,...o});
/* a box hull L × W × H with its underside at y 0 and what is given: trenches, cuts of its own (solidCuts) or of the ship (shipCuts), more structures; old: a hull that is no structure */
function ship(H,{trenches=[],solidCuts=[],parts=[],shipCuts=[],yaw=0,old=false,kind='storage'}={}){
 const s=C.newShip({...profile(H),assembly:!old},'Trench');s.zoning='decks';s.armor={hull:0,cit:0};
 if(old){s.trenches=trenches;s.solidCuts=solidCuts;s.parts=[];}
 else {s.hullStructureVersion=1;s.parts=[{id:1,k:'struct',form:'hull',yaw,pitch:0,roll:0,c:[L/2,H/2,0],s:[L,W,H],hullProfile:{...profile(H),assembly:false},hullData:{cuts:[],trenches,solidCuts,subs:[],hatches:[]}}];}
 s.parts.push(...parts);if(shipCuts.length)s.solidCuts=shipCuts;s.nextId=100;s.zones={version:1,nextId:2,root:{id:1,kind}};return s;
}
/* s: length, width, height, as every structure's */
const box=(id,c,s,o={})=>({id,k:'struct',form:'box',yaw:0,pitch:0,roll:0,c,s,...o}),room=s=>C.zoneReport(s,true).total,zoneAt=(s,q)=>C.zoneMeasure(s,true).zoneAt(q),all=s=>Object.values(room(s)).reduce((a,v)=>a+v,0);
const volume=tris=>Math.abs(C.meshVolume(Float64Array.from(tris))),hullVolume=s=>volume(C.structTriangles(s.parts[0])),drawn=s=>(C.zoneSolidsFitted(s)||[]);
/* the trench's lips on both sides, by the shape: the strip as deep as the trench less the groove itself */
const lips=(s,H)=>2*RUN*DEPTH*H-(L*W*H-hullVolume(s));
/* the farthest from the middle (axis 2) a drawing reaches between two stations */
const reach=(tris,lo=FROM*L+2,hi=TO*L-2)=>{let z=0;for(let i=0;i<tris.length;i+=9){const P=[0,3,6].map(k=>[tris[i+k],tris[i+k+1],tris[i+k+2]]);for(let k=0;k<3;k++){const A=P[k],B=P[(k+1)%3];if(A[0]>=lo&&A[0]<=hi)z=Math.max(z,Math.abs(A[2]));
  for(const at of [lo,hi])if(A[0]<at!==B[0]<at)z=Math.max(z,Math.abs(A[2]+(B[2]-A[2])*(at-A[0])/(B[0]-A[0])));}}return z;};

test('thin lips over and under a side trench are in no zone: its room and its picture end at the trench\'s wall, the ship itself keeps them',()=>{
 const H=12,s=ship(H,{trenches:[trench()]}),hull=hullVolume(s),off=lips(s,H);assert.ok(off>25000&&off<33000,'the lips '+off);
 near(room(s).storage,hull-off,.004,'the zone');
 const o=drawn(s);assert.equal(o.length,1);near(volume(o[0].tris),hull-off,.004,'the drawn zone');const z=reach(o[0].tris);assert.ok(z<=W/2-DEPTH+.001&&z>W/2-DEPTH-.2,'its wall is the trench\'s: '+z);
 assert.ok(reach(o[0].tris,2,FROM*L-2)>W/2-.01,'before the trench the zone reaches the side');
 near(C.habitationSpace(s).volume,hull,.004,'the interior keeps them');assert.equal(C.insideOriginalEnvelope(s,[200,1,95]),true,'a lip is part of the ship');
 assert.equal(zoneAt(s,[200,1,95]),null,'and in no zone');assert.equal(zoneAt(s,[200,1,85])?.kind,'storage');assert.equal(zoneAt(s,[40,1,95])?.kind,'storage','before the trench the side is in the zone');
});

test('the trench is read off the shape: of the hull\'s form, cut out of the hull or of the ship, baked, in an older hull that is no structure, turned',()=>{
 const H=12,cut=o=>C.normalizeSolidCut({id:91,shape:'box',c:[L*(FROM+TO)/2,H/2,W/2],s:[RUN,2*DEPTH,5.5],mirror:true,...o}),turned=ship(H,{trenches:[trench()],yaw:90});
 const baked=ship(H,{solidCuts:[cut()]}),r=C.bakeStructure(baked,baked.parts[0]);assert.ok(r.ok,r.error);assert.ok(baked.parts[0].bakedMesh);
 const want=L*W*H-2*RUN*DEPTH*H;for(const [name,s]of [['the hull\'s own cut',ship(H,{solidCuts:[cut()]})],['the ship\'s cut',ship(H,{shipCuts:[cut({structures:true})]})],['a hull that is no structure',ship(H,{trenches:[trench()],old:true})],['such a hull, cut',ship(H,{solidCuts:[cut()],old:true})],['baked',baked],['turned by 90°',turned]]){
  near(room(s).storage,want,.006,name);near(drawn(s).reduce((n,o)=>n+volume(o.tris),0),want,.006,name+', drawn');}
});

test('a groove in a high side has no lips: what is over and under it is the hull\'s own room',()=>{
 const H=100,s=ship(H,{trenches:[trench()]});assert.equal(C.zoneBodies(s).lips.length,0);assert.equal(room(s).storage,C.habitationSpace(s).volume);assert.ok(reach(drawn(s)[0].tris)>W/2-.01);assert.equal(zoneAt(s,[200,20,95])?.kind,'storage');
});

test('each lip is judged by itself: a trench near the top has one',()=>{
 const H=40,s=ship(H,{trenches:[trench({level:.8})]});assert.equal(C.zoneBodies(s).lips.length,2,'one body a side');
 const off=C.habitationSpace(s).volume-room(s).storage;near(off,2*RUN*DEPTH*5.83,.02,'the upper lips alone');near(volume(drawn(s)[0].tris),hullVolume(s)-off,.004,'the drawn zone');
 assert.equal(zoneAt(s,[200,37,95]),null);assert.equal(zoneAt(s,[200,20,95])?.kind,'storage');assert.equal(zoneAt(s,[200,3,99])?.kind,'storage');
});

test('a deep opening is a bay and no trench: the rooms over and under it stay zones; a side without a trench is asked as before',()=>{
 const s=ship(24,{trenches:[trench({depth:60,height:14})]});assert.equal(C.zoneBodies(s).lips.length,0);assert.equal(room(s).storage,C.habitationSpace(s).volume);
 const p=ship(12),B=C.zoneBodies(p);assert.equal(B.lips.length,0);assert.equal(B.inShip,B.inBody,'the same question as before');assert.equal(C.zoneSpace(p).lips.length,0);assert.equal(room(p).storage,C.habitationSpace(p).volume);
});

test('the small bodies in the trench are in no zone, also where they reach past the edge; a body higher than its mouth or on top of a lip keeps its room',()=>{
 /* two masts at the stern hold the box of the ship, and with it the counting grid, the same in every design */
 const H=12,masts=[box(8,[3,10,0],[4,280,2]),box(9,[3,10,0],[2,2,40])],at=(...b)=>ship(H,{trenches:[trench()],parts:[...masts,...b]}),bare=all(at()),put=b=>{const s=at(b);return {s,more:all(s)-bare,tris:drawn(s).flatMap(o=>Array.from(o.tris))};};
 const gun=put(box(2,[200,6,97],[160,14,9])),inside=C.habitationSpace(gun.s).volume-C.habitationSpace(at()).volume;assert.ok(inside>9000,'a gallery of guns is room of the ship: '+inside);assert.ok(Math.abs(gun.more)<inside*.12,'and adds nothing to the zones (but the coarseness of the count): '+gun.more);assert.ok(reach(gun.tris)<=W/2-DEPTH+.001,'and is not drawn: '+reach(gun.tris));
 for(const z of [96,101])assert.equal(zoneAt(gun.s,[200,6,z]),null);assert.equal(C.insideOriginalEnvelope(gun.s,[200,6,101]),true,'it is part of the ship');
 /* a face of the picture across z at the hull's edge, between two stations */const mouth=tris=>{let a=0;for(let i=0;i<tris.length;i+=9)if([2,5,8].every(k=>Math.abs(tris[i+k]-W/2)<.2)&&[0,3,6].every(k=>tris[i+k]>179&&tris[i+k]<221))a+=Math.abs((tris[i+3]-tris[i])*(tris[i+7]-tris[i+1])-(tris[i+6]-tris[i])*(tris[i+4]-tris[i+1]))/2;return a;};
 const pod=put(box(2,[200,10,111],[40,40,30]));near(pod.more,40*40*30-40*9*H,.15,'a pod on the side keeps what stands outside the trench');assert.ok(reach(pod.tris)>130.9);assert.equal(zoneAt(pod.s,[200,20,120])?.kind,'storage');assert.equal(zoneAt(pod.s,[200,6,95]),null);
 near(mouth(pod.tris),40*H,.03,'its zone is closed at the trench\'s mouth');assert.equal(mouth(gun.tris),0);
 const dome=put(box(2,[200,17,95],[40,8,10]));let top=0;for(let i=0;i<dome.tris.length;i+=3)if(dome.tris[i]>100)top=Math.max(top,dome.tris[i+1]);near(top,22,1e-6,'a body on the lip is drawn');near(dome.more,40*8*10,.35,'and counted');assert.equal(zoneAt(dome.s,[200,18,95])?.kind,'storage');
});

test('a partition\'s plate ends at the trench\'s wall, in weight and in picture',()=>{
 const H=12,s=ship(H,{trenches:[trench()]}),q=ship(H),cut=d=>{const z=C.zoneSplit(d,1,0,200);assert.ok(z.cut,z.error);assert.equal(C.zoneSetCutArmor(d,z.cut,2,100).ok,true);return C.zonePartitionArmor(d).rows[0];},a=cut(s),b=cut(q),want=(W-2*DEPTH)*H;
 near(b.area,W*H,1e-6,'without a trench');near(a.area,want,.03,'its area');near(a.volume,2*want,.03);const plate=C.zoneArmorSolids(s);assert.equal(plate.length,1);assert.ok(reach(plate[0].tris,100,300)<=W/2-DEPTH+.001);near(volume(plate[0].tris),2*want,.02,'the drawn plate');
 near(all(s),hullVolume(s)-lips(s,H),.004,'both zones together');
});

test('no deck room reaches into a lip',()=>{
 const H=24,s=ship(H,{trenches:[trench({height:12})],kind:'empty'});assert.equal(C.zoneBodies(s).lips.length,2);const D=C.deckCells(s),hs=D.hs,[nx,ny,nz]=D.ns;let rooms=0;
 for(let i=0;i<nx;i++)for(let j=0;j<ny;j++)for(let k=0;k<nz;k++){const n=(i*ny+j)*nz+k;if(D.deck[n]<0||D.kind[n]!==C.DECK_CELL.free)continue;rooms++;const x=hs.b[0]+(i+.5)*hs.cell[0],z=Math.max(Math.abs(hs.b[2]+k*hs.cell[2]),Math.abs(hs.b[2]+(k+1)*hs.cell[2]));if(x>FROM*L+hs.cell[0]&&x<TO*L-hs.cell[0])assert.ok(z<=W/2-DEPTH+hs.cell[2]*.002,`a room at x ${x} reaches ${z}`);}
 assert.ok(rooms>1000,'rooms '+rooms);
});

test('it does not matter which is asked first, the interior or the zones',()=>{
 const make=()=>ship(12,{trenches:[trench()]}),a=make(),b=make(),ha=C.habitationSpace(a).volume,za=plain(room(a)),zb=plain(room(b)),hb=C.habitationSpace(b).volume;assert.equal(ha,hb);assert.deepEqual(za,zb);
});

test('a design without zones has no lips either',()=>{const s=ship(12,{trenches:[trench()]});s.zoning='parts';s.zoningVersion=1;assert.equal(C.zoneBodies(s).lips.length,0);});

test('the bundled ships: the Imperial and the Venator have such trenches in their sides, the Munificent and the Dreadnaught none',()=>{
 for(const [key,sides]of [['imperial',2],['venator',2],['munificent',0],['dreadnaught',0]]){const raw=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',key,'design.json.gz'))).toString('utf8')),s=C.deserialize(raw.design||raw);C.syncCompartments(s);
  assert.equal(C.zoneBodies(s).lips.filter(m=>m.T.length).length,sides,key);if(!sides)continue;const hs=C.zoneSpace(s);let m3=0;for(let i=3;i<hs.lips.length;i+=4)m3+=hs.lips[i];assert.ok(m3>hs.volume*.002&&m3<hs.volume*.01,key+': '+m3+' of '+hs.volume);}
});

// 2026-12-25 #209 (user, KUAT_Fleet_R69.zip:「作例はこれを使って」): the delivered Venator's large hangar is 492.7 × 336.5 × 100 m, 4.71 million m³ (543.7 m long and over 5 million before); the three craft fit in it.
test('the craft the bundled Venator carries still find their place in its hangar zone beside the trench',()=>{
 const raw=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/venator/design.json.gz'))).toString('utf8')),s=C.deserialize(raw.design||raw);C.syncCompartments(s);C.remount(s,{keepFitPose:true});C.syncCompartments(s);
 const bays=Array.from(C.aviationBays(s)),big=bays.reduce((a,b)=>b.capacity>a.capacity?b:a);assert.ok(big.vol>4.5e6&&big.dims[0]>480,`${bays.length} bays, ${big.vol} m³`);
 // ARC-170, LAAT/i and LAAT/c, each with 2 m clear all round: they fitted at one of the places tried alone, in the corner that the lips took.
 for(const d of [[12.71,20.43,3.77],[17.69,17,6.94],[28.82,17,8]])assert.equal(C.aircraftFitsBay(big.part,1,d.map(v=>v+2)),true,d.join(' × '));
 assert.equal(C.aircraftFitsBay(big.part,1,[300,300,20]),false,'a box wider than the wedge has room for does not fit');
});
// 2026-12-24, after a second review: of two trenches one above the other the whole side between them was taken for a lip.
test('two trenches one above the other: the lips go, a thick side between them stays in the zone, a thin rib goes with the lips',()=>{
 const H=60,two=ship(H,{trenches:[trench({level:.1}),trench({id:91,level:.9})]}),at=y=>zoneAt(two,[200,y,95])?.kind??null;for(const y of [1,2.5,57.5,59])assert.equal(at(y),null,'the lip at '+y);for(const y of [12,20,30,40,48])assert.equal(at(y),'storage','the side at '+y);assert.equal(zoneAt(two,[200,30,99])?.kind,'storage','out to the skin');
 const hull=hullVolume(two),off=2*RUN*DEPTH*2*3;near(all(two),hull-off,.004,'the two lips, 3 m thick');near(volume(drawn(two)[0].tris),hull-off,.006,'the drawn zone');assert.ok(reach(drawn(two)[0].tris)>W/2-.01,'the drawn side reaches the skin');
 const tall=ship(100,{trenches:[trench({level:.45,height:4,mode:'split'}),trench({id:91,level:.55,height:4,mode:'split'})]}),rib=y=>zoneAt(tall,[200,y,95])?.kind??null;for(const y of [48,50,52])assert.equal(rib(y),null,'the rib at '+y);for(const y of [20,37,63,80])assert.equal(rib(y),'storage','the side at '+y);const o=drawn(tall)[0].tris,out=(y0,y1)=>{let z=0;for(let i=0;i<o.length;i+=3)if(o[i]>FROM*L+2&&o[i]<TO*L-2&&o[i+1]>y0&&o[i+1]<y1)z=Math.max(z,Math.abs(o[i+2]));return z;};assert.ok(out(46,54)<W/2-DEPTH+.2,'the drawn zone ends at the trench\'s wall there: '+out(46,54));assert.ok(out(10,30)>W/2-.01&&out(70,90)>W/2-.01,'and at the skin below and above');
 // the second begins later and ends later: each stretch by the trenches it has
 const late=ship(100,{trenches:[trench({level:.45,height:4,to:.6}),trench({id:91,level:.55,height:4,from:.4})]});assert.equal(zoneAt(late,[120,50,95])?.kind,'storage','one trench: no rib');assert.equal(zoneAt(late,[200,50,95]),null);assert.equal(zoneAt(late,[280,50,95])?.kind,'storage');
});
test('where a trench ends inside the hull the drawn zone has its wall across the lip at both ends',()=>{
 // all triangles that look along the ship, but for the hull's own bow and stern
 for(const [name,H,t,high] of [['a trench in the middle of the side',12,trench(),12],['one near the underside, with straight walls',60,trench({level:.1,mode:'split'}),9]]){const o=drawn(ship(H,{trenches:[t]}))[0].tris,across={fore:0,aft:0};for(let i=0;i<o.length;i+=9){const u=[o[i+3]-o[i],o[i+4]-o[i+1],o[i+5]-o[i+2]],v=[o[i+6]-o[i],o[i+7]-o[i+1],o[i+8]-o[i+2]],n=[(u[1]*v[2]-u[2]*v[1])/2,(u[2]*v[0]-u[0]*v[2])/2,(u[0]*v[1]-u[1]*v[0])/2];if(!(Math.abs(n[0])>Math.max(1e-3,.9*Math.hypot(...n)))||o[i]<1||o[i]>L-1)continue;
  if(Math.abs(o[i]-FROM*L)<1&&n[0]>0)across.fore+=n[0];else if(Math.abs(o[i]-TO*L)<1&&n[0]<0)across.aft-=n[0];else assert.fail('a wall across the ship at '+o[i]);}
 // the strip as deep as the trench, on both sides, from the hull's underside to its roof or over the trench (its own end wall may lie some centimetres behind)
 for(const k of ['fore','aft'])assert.ok(across[k]>2*DEPTH*high*.99&&across[k]<2*DEPTH*high*1.25,name+', '+k+' '+across[k]);}
});
// 2026-12-25, after a third review: beside two trenches of different depth the drawn zone had an open slot behind the shallower one; of three trenches only the last rib was taken for the ribs' thickness.
test('trenches of different depth, and three of them: the drawn zone is closed and holds what is measured',()=>{
 for(const [name,H,trenches] of [['4 and 12 m deep',100,[trench({level:.45,height:4,depth:4}),trench({id:91,level:.55,height:4,depth:12})]],['8 and 12 m deep',100,[trench({level:.45,height:4,depth:8}),trench({id:91,level:.55,height:4,depth:12})]],['in a low hull',40,[trench({level:.35,height:4,depth:4}),trench({id:91,level:.65,height:4,depth:12})]],
  ['three',60,[trench({level:.3,height:4}),trench({id:91,level:.5,height:4}),trench({id:92,level:.7,height:4})]]]){const s=ship(H,{trenches}),T=drawn(s)[0].tris,net=[0,0,0];
  for(let i=0;i<T.length;i+=9){const u=[T[i+3]-T[i],T[i+4]-T[i+1],T[i+5]-T[i+2]],v=[T[i+6]-T[i],T[i+7]-T[i+1],T[i+8]-T[i+2]];net[0]+=(u[1]*v[2]-u[2]*v[1])/2;net[1]+=(u[2]*v[0]-u[0]*v[2])/2;net[2]+=(u[0]*v[1]-u[1]*v[0])/2;}
  // the faces of a closed body cancel; a slot of 8 m along the 240 m on both sides would leave 3,840 m²
  for(const v of net)assert.ok(Math.abs(v)<120,`${name}: open by ${net.map(v=>v.toFixed(0))} m²`);near(volume(T),all(s),.004,name);}
});
// The same day: where a second trench begins or ends beside a longer one, the zone's end over the rib between them was open.
test('where a second trench begins beside the first the drawn zone ends with a wall over the rib between them',()=>{
 for(const [name,deep] of [['both 10 m deep',[10,10]],['the short one deeper',[4,12]],['the short one less deep',[12,4]]]){const s=ship(100,{trenches:[trench({level:.45,height:4,depth:deep[0]}),trench({id:91,level:.55,height:4,depth:deep[1],from:.4,to:.6})]}),T=drawn(s)[0].tris,z=C.zoneMeasure(s,true),end={160:0,240:0};
  for(let i=0;i<T.length;i+=9)for(const x of [160,240])if([0,3,6].every(k=>Math.abs(T[i+k]-x)<5.5)){const u=[T[i+4]-T[i+1],T[i+5]-T[i+2]],v=[T[i+7]-T[i+1],T[i+8]-T[i+2]];end[x]+=(u[0]*v[1]-u[1]*v[0])/2;}
  const section=x=>{let m=0;for(let q=80.1;q<100;q+=.2)for(let y=30.1;y<70;y+=.2)if(z.zoneAt([x,y,q]))m+=.08;return m;}/* both sides */;
  for(const [x,sign] of [[160,1],[240,-1]]){const want=section(x-sign*6)-section(x+sign*6);assert.ok(want>150&&end[x]*sign>want*.6&&end[x]*sign<want*1.1,`${name}, x ${x}: ${end[x]*sign} of ${want} m²`);}}
});
