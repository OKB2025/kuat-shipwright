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
