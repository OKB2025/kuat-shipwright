// 2026-12-28 (user「キャンペーンのクアットの基地は軌道リングに係留ポイントを作って」…「この形で作る」): the campaign's home lies in Kuat's ring of shipyards: a naval harbour behind four shield gates, a tower of berths in its room, and a yard of its own. docs/kuat-ring-berths-2026-12-28.md.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const cx=vm.createContext({console,performance,navigator:{language:'ja'}});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js','js/i18n.js','js/lang-en.js'])vm.runInContext(read(f),cx,{filename:f});
const {C,R,G,D}=vm.runInContext('({C:Core,R:Rts,G:Gfx,D:YardFleetData.designs})',cx),plain=v=>JSON.parse(JSON.stringify(v)),P=G.YARD_PORT,Q=R.RING,T=R.RING_PORT;
const RINGFRONT=Q.mid;
const memo=new Map(),design=row=>{const k=String(row.key||row.src).split('#')[0];if(!memo.has(k)){const f=path.join(root,'data/examples',k),z=path.join(f,'prepared.json.gz');memo.set(k,{key:k,name:D[k].name,p:fs.existsSync(z)?JSON.parse(zlib.gunzipSync(fs.readFileSync(z))).profile:JSON.parse(fs.readFileSync(path.join(f,'combat.json'),'utf8')).p,info:D[k].info});}return memo.get(k);};
const at=stage=>{const st=R.campaignNew(1);while(st.stage!==stage)R.campaignAdvance(st,st.stage);return st;},home=(()=>{const M=R.campaignMap(),p=M.sector.systems[M.home].planet;return {radius:p.radius,axis:p.axis||[0,1,0],yard:(p.ring[0]+p.ring[1])/2};})();

test('what is drawn and what ships under orders go by are one harbour',()=>{
 for(const [a,b] of [[P.hub,Q.hub],[P.x,Q.x],[P.y,Q.y],[P.lip,Q.lip],[P.half,Q.half],[P.high,Q.high],[P.hall,Q.hall],[P.end,Q.end],[-P.room.z,Q.mid],[P.room.r,Q.room],[P.room.high,Q.tall]])assert.equal(a,b);assert.deepEqual(plain(P.mouths),plain(Q.mouths));
 const own=T.tiers.find(q=>R.RING_UNITS.includes(q));assert.deepEqual(P.tiers.map(t=>t[0]).sort((a,b)=>a-b),T.tiers.filter(q=>q!==own).map(q=>q.at[1]).sort((a,b)=>a-b),'the tiers that are only seen stand where they are felt');
 assert.equal(R.RING_UNITS.length+R.RING_SCENE.length,T.tiers.length+T.gates.length+1);for(const q of [...R.RING_UNITS,...R.RING_SCENE])assert.ok(D[q.design],q.design);
 for(const [k,[l]] of Object.entries(R.RING_HULLS))assert.equal(G.YARD_HULLS[k][0],l,k);for(const q of T.tiers)for(const k of [...q.hull.peace,...q.hull.war])assert.ok(R.RING_HULLS[k],k);
});
test('the four mouths and the way round the tower are open, the walls are not, and the yard has a way in of its own',()=>{
 const Y=G.yardOf({...home,port:'war'}),F=p=>G.yardOut(Y,P.hub,[P.x+p[0],P.y+p[1],P.lip+p[2]]),met=(a,b)=>G.yardStruck(Y,F(a),F(b),true);
 for(const x of P.mouths)for(const [u,v] of [[0,0],[1500,1200],[-1500,-1200]])assert.equal(met([x+u,v,20000],[x+u,v,-6000]),null,'mouth '+x);
 for(let k=0;k<6;k++){const p=t=>[Math.sin(t*Math.PI/3)*Q.lane,0,P.room.z+Math.cos(t*Math.PI/3)*Q.lane];assert.equal(met(p(k),p(k+1)),null,'round the tower '+k);}
 assert.ok(met([0,1000,P.room.z+3000],[9000,1000,-22000]),'its back wall');const gate=met([P.works.x+1000,P.works.y,9000],[P.works.x+1000,P.works.y,-9000]);assert.ok(gate&&Math.abs(9000-gate.t*18000-P.works.z+200)<100,'before the yard only its own shield stands, which stays shut');assert.equal(met([P.works.x+1000,P.works.y,-1200],[P.works.x+1000,P.works.y,-9000]),null,'and behind it the way between the slipways is open');
 const l=Y.port.list.filter(q=>q.s>=9).length;assert.ok(l>=25,l+' hulls on the slipways, at the stores and on patrol');
});
test('the ring of every other scene stands as it was: nothing of the harbour is in it',()=>{
 const Y=G.yardOf(home);G.yardParts(Y,P.hub);assert.equal(Y.port,undefined);const n=G.yardParts(Y,P.hub).length;const W=G.yardOf({...home,port:'peace'});G.yardParts(W,P.hub);assert.ok(W.port.list.length>800);const Z=G.yardOf({...home});assert.equal(G.yardParts(Z,P.hub).length,n);assert.equal(Z.port,undefined);
});
test('the return: in by an outer gate, round the tower to a berth, out by an inner gate, touching nothing',{timeout:240000},()=>{
 const w=R.campaignWorld(at('dock'),'dock',design),b=R.campaignBase(w),own=[...w.units.values()].filter(u=>u.side===0&&!u.fixed),fixed=[...w.units.values()].filter(u=>u.fixed),stood=fixed.map(u=>[...u.pos]),doors=fixed.filter(u=>u!==b);
 assert.equal(own.length,4);assert.equal(b.name,'クワット軍港');assert.equal(doors.length,4);assert.ok(own.every(u=>!R.ringInside(w,u)),'they come to a stop before the gates');
 const met=new Map(),used={in:new Set(),out:new Set()};let way='in';const run=(s,done)=>{const t=w.time+s;while(w.time<t){R.step(w,.25);for(const u of own)if(u.lastBump?.t===w.time)met.set(u.name,w.units.get(u.lastBump.a===u.id?u.lastBump.z:u.lastBump.a)?.name);
  for(const u of own)if(u.pos&&Math.abs(R.ringDepth(u.pos))<60)used[way].add(R.ringMouth(u.pos));if(done())return true;}return false;};
 for(const u of own)assert.equal(R.orderDock(w,u.id,b.id).ok,true);assert.ok(run(700,()=>own.every(u=>u.moored?.phase==='held')),'all four lie at their berths');assert.equal(new Set(own.map(u=>u.moored.i)).size,4);
 for(const u of own)assert.ok(!b.kept.has(u.moored.i),'at a berth no other ship holds');assert.ok([...used.in].every(i=>i===0||i===3),'in by the outer mouths: '+[...used.in]);assert.ok(own.every(u=>R.ringIn(u.pos)));
 way='out';for(const u of own)u.hyperE=1e40;assert.equal(R.orderJump(w,own[0].group,w.campaign.stop).ok,true);assert.ok(run(900,()=>own.every(u=>u.sys!==w.campaign.home||u.warp)),'and away');assert.ok([...used.out].every(i=>i===1||i===2),'out by the inner mouths: '+[...used.out]);
 assert.deepEqual([...met],[],'nobody touched anything');assert.deepEqual(plain(fixed.map(u=>u.pos)),plain(stood));
});
// Found by the review of 2026-12-29: each of these stood still, was thrown kilometres, or went through what is shut.
const dock=()=>{const w=R.campaignWorld(at('dock'),'dock',design),own=[...w.units.values()].filter(u=>u.side===0&&!u.fixed);return {w,b:R.campaignBase(w),own,g:w.groups.get(own[0].group),run:(s,done=()=>false)=>{const t=w.time+s;while(w.time<t){R.step(w,.25);if(done())return true;}return false;}};};
const aside=(own)=>own.slice(1).forEach((u,i)=>{u.pos=[30000+i*3000,0,-60000];u.order={type:'hold'};});
test('a ship at rest before a gate is let in, and one let go by the hand that flew it goes on from where it is',{timeout:240000},()=>{
 for(const [p,hand] of [[[-8457,0,-14500],false],[[-9523,476,-14736],false],[[-2800,0,-3000],true]]){const {w,b,own,run}=dock(),u=own[0];aside(own);u.pos=p.slice();u.velocity=[0,0,0];if(hand){u.manual=true;R.step(w,.25);u.manual=false;u.order={type:'hold'};run(10);assert.ok(C.len(C.sub(u.pos,p))<50,'it is not carried off');}assert.equal(R.orderDock(w,u.id,b.id).ok,true);assert.ok(run(260,()=>u.moored?.phase==='held'),p+': '+u.pos.map(Math.round));}
});
test('a gate that is shut holds a ship that comes at it, and one it shuts on is put out',()=>{
 for(const z of [-13700-600,-13700-290,-13700-100]){const {w,own,run}=dock(),u=own[0];aside(own);for(const h of w.units.values())if(h.door)R.orderGate(w,h.id,'shut');u.pos=[-8457,0,z];u.yaw=Math.PI/2;u.velocity=[0,0,0];R.orderUnit(w,u.id,{type:'move',point:[-5600,0,0]});run(60);assert.ok(R.ringDepth(u.pos)<=-u.p.len/2+1,z+' → '+Math.round(R.ringDepth(u.pos)));}
});
test('ordered away as a group, the moored ones too come to the place; a place at the tower or in the solid of the ring is taken as one that is free',{timeout:240000},()=>{
 const {w,own,g,run}=dock();R.campaignMoor(w);assert.ok(own.every(u=>u.moored));R.orderGroup(w,g.id,{type:'move',point:[0,0,-40000]});assert.ok(run(420,()=>own.every(u=>u.pos[2]<-37000)),own.map(u=>u.pos.map(Math.round)).join(' | '));assert.ok(own.every(u=>u.order.type==='group'));
 let far=0;for(const [to,near] of [[[-22000,0,-17200],null],[[0,0,0],3000]]){R.orderGroup(w,g.id,{type:'move',point:to});run(200,()=>{for(const u of own){const v=C.len(u.velocity);far=Math.max(far,C.len(C.sub(u.pos,u._was||u.pos))-Math.max(v,u._v||0)*.3);u._was=u.pos.slice();u._v=v;}return false;});if(near)assert.ok(own.every(u=>Math.hypot(u.pos[0],u.pos[2])>near),'not in the tower');}assert.ok(far<300,'nobody is thrown: '+Math.round(far)+' m');
});
test('from whichever system it comes, a group comes out on the open side of the ring and touches nothing',{timeout:240000},()=>{
 const S=R.campaignMap().sector,h=R.campaignMap().home,from=S.systems[h].links.map(i=>S.edges[i]).map(e=>e.a===h?e.b:e.a);assert.ok(from.length>=2);
 for(const f of from){const {w,own,g,run}=dock();for(const u of own){u.order={type:'group'};u.hyperE=1e40;u.sys=f;}g.sys=f;own.forEach((u,i)=>u.pos=[i*2000,0,0]);R.step(w,1);assert.equal(R.orderJump(w,g.id,h).ok,true);const t=w.time;while(w.time<t+2500&&!own.every(u=>u.sys===h&&!u.warp))R.step(w,1);assert.ok(own.every(u=>u.sys===h),'home from '+f);let hit=0;run(120,()=>{for(const u of own)if(u.lastBump?.t===w.time)hit++;return false;});assert.equal(hit,0);assert.ok(own.every(u=>u.pos[2]<-RINGFRONT),own.map(u=>u.pos.map(Math.round)).join(' | '));}
});
test('the ships that lie there have the shape of their designs: flat plating, closed to the outside, the whole length and height, at no more faces than before',()=>{
 for(const k of Object.keys(G.YARD_HULLS))for(const s of [0,1,2,3]){const f=G.yardForm(G.yardHullForm(k,s)),n=f.length/18,lo=[9,9,9],hi=[-9,-9,-9];assert.ok(f.every(Number.isFinite));let v=0,flat=new Set();for(let i=0;i<f.length;i+=18){const p=[0,6,12].map(j=>[...f.subarray(i+j,i+j+3)]);for(const q of p)for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],q[j]);hi[j]=Math.max(hi[j],q[j]);}v+=C.dot(p[0],[p[1][1]*p[2][2]-p[1][2]*p[2][1],p[1][2]*p[2][0]-p[1][0]*p[2][2],p[1][0]*p[2][1]-p[1][1]*p[2][0]])/6;}
  assert.ok(lo.every(x=>x>-1.06)&&hi.every(x=>x<1.06),k+s);if(s===0){assert.ok(n<=900,k+' '+n);assert.ok(v>.3,k+' faces out: '+v);assert.ok(hi[2]-lo[2]>1.9&&hi[1]-lo[1]>1.4&&hi[0]>.85,k+' '+lo+' '+hi);}else assert.ok(n<7000,k+s+' '+n);}
});
test('the harbour is no part of the fleet: neither its strength nor its losses, and the berths that ships of the garrison hold are not given away',()=>{
 for(const war of [false,true]){const st=at('dock');if(war)st.war=true;const w=R.campaignWorld(st,'dock',design),b=R.campaignBase(w);assert.equal(w.port.war,war);assert.ok(w.port.held.length>50);assert.equal(R.campaignRecord(w).sides[0].ships,4);const u=[...w.units.values()].find(u=>u.side===0&&!u.fixed),r=R.orderDock(w,u.id,b.id);assert.equal(r.ok,true);assert.ok(!b.kept.has(r.berth));}
});
test('the ring crane is a part anyone can take from the list: a ring of closed bodies',()=>{
 const p=C.listPresetPart('ringCrane');assert.equal(p.form,'mesh');assert.ok(p.mesh.f.length>100);let V=0;const edge=new Map();for(const f of p.mesh.f)for(let k=0;k<f.length;k++){const a=f[k],b=f[(k+1)%f.length],q=a<b?a+','+b:b+','+a;edge.set(q,(edge.get(q)||0)+(a<b?1:-1));if(k>0&&k<f.length-1){const [x,y,z]=[f[0],f[k],f[k+1]].map(i=>p.mesh.v[i]);V+=(x[0]*(y[1]*z[2]-y[2]*z[1])-x[1]*(y[0]*z[2]-y[2]*z[0])+x[2]*(y[0]*z[1]-y[1]*z[0]))/6;}}
 assert.ok([...edge.values()].every(n=>n===0),'every edge has its two faces');assert.ok(V>0);
});
test('its names and lines have an English form',()=>{
 const l=[...R.RING_UNITS,...R.RING_SCENE].map(q=>q.name).concat([...new Set([...R.RING_UNITS,...R.RING_SCENE].map(q=>q.design))].map(k=>D[k].name),['リング型クレーン','シールドゲートに接触','シールドゲート（入港）東：シールドゲートを開いた']);for(const s of l)assert.doesNotMatch(cx.KSI18n.english(s),/[ぁ-んァ-ヶ一-龥]/,s);
});
