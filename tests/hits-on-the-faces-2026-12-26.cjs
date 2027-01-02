// 2026-12-26 #231 (the order of the calculation work, put into words by Claude in another chat and allowed by the user: 「ミサイルなどの当たり判定を、方向ごとの距離の表やだ円体から、砲と同じ外面の三角形にそろえる。」,
// docs/hits-on-the-faces-2026-12-26.md): missiles and torpedoes strike a ship where they meet its faces, and fly to the place the guns are laid on, not to the middle of its box, which is open space on a wedge.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console});for(const f of ['data/reference.js','data/imperial2.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx),load=k=>vm.runInContext('('+zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',k,'prepared.json.gz'))).toString()+')',cx).profile;
const P=Object.fromEntries(['victory','venator','munificent'].map(k=>[k,load(k)]));
// 26 ways round the ship, level ones too, a little off the axes
const WAYS=[];for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++)if(x||y||z)WAYS.push(C.norm([x+.03,y+.02,z+.01]));
// one round from each way, 4 km off, let go towards the ship as it stands; no point defence
const fly=(p,kind,v=[0,0,0])=>{
 const own=C.fleetUnit('own','own',{...p},0),foe=C.fleetUnit('foe','foe',{...p},1);own.pos=[0,0,0];foe.pos=[0,60000,0];own.velocity=v.slice();for(const u of [own,foe])u.order={...u.order,type:'hold',fire:false,autoPointDefense:false};if(C.len(v))own.order={...own.order,type:'move',point:C.mul(v,1e3),through:true};
 const b=C.fleetBattle([own,foe],true);b.missiles=WAYS.map((d,i)=>({id:'m'+i,salvo:'m'+i,team:1,side:foe.side,from:'foe',target:'own',n:1,tt:1e-6/* the ship lives through them all */,kind,pos:C.mul(d,4000),vel:C.mul(d,-300),s:300,life:60,range:60000,traveled:0}));
 const all=b.missiles.slice();for(let i=0;i<4*40&&all.some(m=>m.n>0);i++)C.fleetTick(b,.25,{});return {all,own};};
// how far a place lies from the nearest of the ship's triangles
const off=(T,q)=>{let best=Infinity;for(let i=0;i<T.length;i+=9){const A=[T[i],T[i+1],T[i+2]],B=[T[i+3],T[i+4],T[i+5]],D=[T[i+6],T[i+7],T[i+8]],n=C.cross(C.sub(B,A),C.sub(D,A)),l=C.len(n);if(!(l>0))continue;const h=C.dot(C.sub(q,A),n)/l;if(Math.abs(h)>=best)continue;const w=C.sub(q,C.mul(n,h/l));let ok=true;for(const [a,b] of [[A,B],[B,D],[D,A]])if(C.dot(C.cross(C.sub(b,a),C.sub(w,a)),n)<-1e-6*l*l){ok=false;break;}if(ok)best=Math.abs(h);}return best;};

test('rounds from every side strike a wedge, from its own level as well, each at a place on its skin or on a part that stands out of it',()=>{
 for(const k of ['victory','venator']){const {all}=fly(P[k],'shipMsl'),T=C.surfaceShell(P[k].surface);assert.ok(T.length>0);
  assert.equal(all.filter(m=>m.hit===1).length,WAYS.length,k+': '+all.filter(m=>!m.hit).map(m=>m.id+' '+WAYS[+m.id.slice(1)].map(v=>v.toFixed(1))).join(' | '));
  // on the skin, or on a part that stands out of it (a turret, a mast): there the damage finds that part
  let skin=0;for(const m of all){if(off(T,m.hitAt)<.01){skin++;continue;}const e=C.fleetUnit('e','e',{...P[k]},0);C.surfaceHit({ev(){},rand:()=>.5,time:0,damage:1,sunk(){},out(){},hit(){}},e,m.hitAt,1e-9,'shot',false,C.norm(m.vel));assert.ok(e.surfaceLastHit?.via>=0,`${k} ${m.id} struck at ${m.hitAt.map(v=>v.toFixed(1))}, where there is nothing`);}
  assert.ok(skin>WAYS.length/2,`${skin} of ${WAYS.length} on the skin`);}
});
test('they strike a ship under way as well',()=>{const {all,own}=fly(P.victory,'shipMsl',[600,0,0]);assert.ok(C.len(own.pos)>1000,'it runs');assert.equal(all.filter(m=>m.hit===1).length,WAYS.length);});
test('the middle of a wedge\'s box is open space: a round that flew there from its own level would pass over the deck, and strikes at the place the guns are laid on',()=>{
 const t={pos:[0,0,0],yaw:0,p:P.victory};let over=0,met=0;for(let i=0;i<72;i++){const g=i*Math.PI/36+.01,a=[3000*Math.cos(g),0,3000*Math.sin(g)],b=C.mul(a,-1);if(C.roundMeetsHull(t,a,b)==null)over++;const q=C.aimPoint(t,null,a),way=C.sub(q,a);if(C.roundMeetsHull(t,a,C.add(a,C.mul(way,2)))!=null)met++;}
 assert.ok(over>36,`past the hull through its box's middle ${over} of 72`);assert.equal(met,72,'towards the guns\' place');
});
test('a ship whose middle lies in the hull is struck as before',()=>{const {all}=fly(P.munificent,'shipMsl');assert.equal(all.filter(m=>m.hit===1).length,WAYS.length);});
// A plate 400 × 6 × 200 m with armoured faces and no engines: whatever speed it is given it keeps.
const plate=()=>{const s=C.newShip({L:400,W:200,H:6,assembly:true},'plate');s.parts=[];s.fits=[];s.nextId=1;s.hullStructureVersion=1;s.armor={hull:0,cit:0,hullDens:4990,citDens:4990};s.zoning='decks';s.zoningVersion=1;C.placePart(s,'struct',[200,3,0],[400,200,6],{form:'box'},false);
 for(const f of ['top','bottom','fore','aft','port','stbd'])C.setPartFaceArmor(s,1,f,.5,4990);return JSON.parse(JSON.stringify(C.fleetProfile(C.computeStats(s),s.name,s)));};
test('a thin plate that crosses the round\'s place within one step is struck, in the fleet battle',()=>{
 const p=plate();assert.ok(p.surface?.patches?.length>0);
 // It moves up 300 m in the step of a quarter of a second, the round 75 m along it. Started 40…260 m under the round it passes it; started 340 m under it, or running down, it does not.
 for(const [under,speed,want] of [[40,1200,1],[150,1200,1],[260,1200,1],[340,1200,0],[150,-1200,0]]){
  const own=C.fleetUnit('own','own',{...p},0),foe=C.fleetUnit('foe','foe',{...p},1);own.pos=[0,-under,0];own.velocity=[0,speed,0];foe.pos=[0,60000,0];for(const u of [own,foe])u.order={...u.order,type:'hold',fire:false,autoPointDefense:false};
  const b=C.fleetBattle([own,foe],true),m={id:'m',salvo:'m',team:1,side:foe.side,from:'foe',target:'own',n:1,tt:1e-6,kind:'shipMsl',unguided:true,pos:[0,0,40],vel:[0,0,-300],s:300,life:60,range:60000,traveled:0};b.missiles=[m];const y=own.pos[1];
  C.fleetTick(b,.25,{});assert.ok(Math.abs(own.pos[1]-y)>200,`the plate has moved ${own.pos[1]-y} m`);assert.equal(m.hit||0,want,`${under} m under it at ${speed} m/s`);if(want)assert.ok(Math.abs(Math.abs(m.hitAt[1])-3)<.01||off(C.surfaceShell(p.surface),m.hitAt)<.01,'on its skin: '+m.hitAt);}
});
// The strategic map judges its rounds itself (battleTick): the same places, from the same function.
const R=vm.runInContext('Rts',cx);
const map=(p,v=[0,0,0])=>{const w=R.createWorld({region:'kuat',seed:5,sensors:false,designs:[{key:'a',name:'A',p:{...p},info:{capital:false,sensor:1}},{key:'b',name:'B',p:{...p},info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'a',air:[],ground:[],troops:0}],[{design:'b',air:[],ground:[],troops:0}]]});
 const [u,e]=[...w.units.values()],home=w.sector.systems.findIndex(s=>s.gal==='kuat');for(const [U,pos] of [[u,[0,0,0]],[e,[0,60000,0]]]){const G=[...w.groups.values()].find(q=>q.units.includes(U.id));G.sys=home;G.transit=null;G.inbound=null;G.order={type:'hold'};Object.assign(U,{sys:home,pos,velocity:[0,0,0],warp:null,jump:null});U.order={...U.order,type:'hold',fire:false,autoPointDefense:false};}
 u.velocity=v.slice();const round=(id,pos,vel,o={unguided:true,top:C.len(vel)/* its speed stays */})=>{const m={id,side:e.side,sys:home,from:e.id,target:u.id,n:1,tt:1e-6,kind:'shipMsl',...o,pos,vel,s:C.len(vel),life:60,range:60000,traveled:0};w.missiles.push(m);return m;};return {w,u,e,round};};
// Core records the local impact on the actual round. A removed round
// remains observable here without patching a second copy of combatBlastAdd.
const strikes=(rounds,fn)=>{fn();return rounds.filter(m=>m.hit>0).map(m=>m.hitAt);};
test('strategic map: rounds from every side strike the wedge at a place on it, standing and under way, and a plate that crosses a round\'s place is struck',()=>{
 for(const v of [[0,0,0],[600,0,0]]){const {w,u,round}=map(P.victory,v),T=C.surfaceShell(P.victory.surface);let n=0,skin=0;
  // each finds its way itself, let go towards where the ship stood
  const rounds=[],got=strikes(rounds,()=>{R.tick(w,.25);assert.ok(w.battles.has(u.sys),'they are in battle');const at=u.pos.slice();for(const [i,d] of WAYS.entries())rounds.push(round('r'+i,C.add(at,C.mul(d,4000)),C.mul(d,-650),{}));for(let i=0;i<4*30&&w.missiles.length;i++){u.velocity=v.slice()/* its orders would bring it to rest */;R.tick(w,.25);}if(v[0])assert.ok(C.len(C.sub(u.pos,at))>500,'it runs: '+C.len(C.sub(u.pos,at)));});
  for(const at of got){assert.ok(Array.isArray(at),'with its place');n++;if(off(T,at)<.01)skin++;}
  assert.equal(n,WAYS.length,`at ${v[0]} m/s: ${w.missiles.length} still flying`);assert.ok(skin>WAYS.length/2,`${skin} of ${n} on the skin`);}
 const q=plate(),p={...P.victory,surface:q.surface,len:q.len,width:q.width,height:q.height}/* with engines: here a ship without any stands still */;for(const [under,want] of [[40,1],[150,1],[260,1],[340,0]]){const {w,u,round}=map(p,[0,1200,0]);R.tick(w,.25);assert.ok(w.battles.has(u.sys));u.velocity=[0,1200,0];const m=round('r',C.add(u.pos,[0,under,40]),[0,0,-300]);const y=u.pos[1],got=strikes([m],()=>R.tick(w,.25));assert.ok(u.pos[1]-y>200,`it has moved ${u.pos[1]-y} m`);assert.equal(got.length,want,`${under} m under the round`);}
});
test('the distance a gun reckons with ends on the hull, along the line it is laid on, from every side of a wedge',()=>{
 for(const k of ['victory','venator','munificent']){const T=C.surfaceShell(P[k].surface);let skin=0,over=0;
  for(let i=0;i<72;i++){const y=1-2*(i+.5)/72,r=Math.sqrt(1-y*y),g=i*Math.PI*(3-Math.sqrt(5)),d=i%2?[r*Math.cos(g),y,r*Math.sin(g)]:C.norm([Math.cos(g),.001,Math.sin(g)]),u={pos:C.mul(d,6000)},t={pos:[0,0,0],yaw:0,p:P[k]};
   const f=C.fleetFireDistance(u,t),to=C.norm(C.sub(C.aimPoint(t,null,u.pos),u.pos)),at=C.add(u.pos,C.mul(to,f));assert.ok(f>1000&&f<6000+P[k].len/2,`${k} ${i}: ${f} m`);
   if(off(T,at)<.01)skin++;else{const e=C.fleetUnit('e','e',{...P[k]},0);C.surfaceHit({ev(){},rand:()=>.5,time:0,damage:1,sunk(){},out(){},hit(){}},e,at,1e-9,'shot',false,to);assert.ok(e.surfaceLastHit?.via>=0,`${k} ${i}: ends at ${at.map(v=>v.toFixed(1))}, where there is nothing`);}
   if(C.roundMeetsHull(t,u.pos,C.mul(u.pos,-1))==null)over++;}
  assert.ok(skin>36,`${k}: ${skin} on the skin`);if(k!=='munificent')assert.ok(over>20,`${k}: past the hull through the middle ${over}`);}
});
