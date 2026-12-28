// 2026-12-28 The way in through the planet's shield is in the opening of the station that keeps it up (user, of a picture of the game: 「シールドステーションの位置が惑星シールドの輪=入り口からズレてる」): in the campaign's return to the base the station had been set at the
// fleet's height, 6 km over the shield and its gate, until the first order. docs/shield-gate-2026-12-27.md. The real battles, the real drawing's figures (trialSkyFind), the real camera.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),app=read('js/app.js'),cx=vm.createContext({console,navigator:{language:'ja'},performance,structuredClone});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(read(f),cx,{filename:f});
function fn(name){const m=new RegExp('function '+name+'\\s*\\(').exec(app);assert.ok(m,name);for(let i=app.indexOf('}',m.index);i>=0;i=app.indexOf('}',i+1)){const s=app.slice(m.index,i+1);try{new vm.Script(s);return s;}catch{}}assert.fail(name);}
const line=a=>{const i=app.indexOf('\n'+a);assert.ok(i>=0,a);return app.slice(i+1,app.indexOf('\n',i+1));};
vm.runInContext(`
 const C=Core,R=Rts,sys={key:1,noBody:false},trialSys=()=>sys;let trial=null;
 ${line('const tv=')}
 ${line('const trialCol=')}
 ${['trialApply','trialApplyT'].map(n=>{const m=new RegExp('\\n(?:const '+n+'=.*|function '+n+'\\(.*)').exec(app);assert.ok(m,n);return m[0];}).join('\n')}
 const spaceRot=(E,yaw)=>{const c=Math.cos(yaw),s=Math.sin(yaw);return [0,1,2].map(i=>i===1?trialApply(E,[0,1,0]):trialApply(E,i?[-s,0,c]:[c,0,s])).flat();};
 ${['trialSky','trialSkyFind','trialSkyView','trialFrame'].map(fn).join('\n')}
 const Rd=Gfx.Renderer.prototype,view={off:[0,0,0],canvas:{width:874,height:402,getBoundingClientRect:()=>({left:0,top:0,width:874,height:402})},cam:{th:0,ph:.8,r:12000,target:[0,0,0],fov:.72,far:4e5},eye:Rd.eye,matrices:Rd.matrices,project:Rd.project};
 globalThis.K={C,R,tv,spaceRot,trialApply,trialFrame,view,set:t=>{trial=t;},sky:()=>trialSky(),picture:()=>trialSkyView(),designs:YardFleetData.designs};
`,cx,{filename:'gate'});
const {K}=cx,{C,R,tv,designs:D}=K,plain=v=>JSON.parse(JSON.stringify(v)),near=(a,b,e,m)=>a.forEach((v,i)=>assert.ok(Math.abs(v-b[i])<=e,`${m||''} ${a} ≠ ${b}`));
const row=k=>({key:k,name:k,faction:D[k].faction,p:C.emptyDesignProfile(C.referenceSpeedProfile(D[k].p,k)),info:D[k].info});
const dock=()=>R.campaignWorld(R.campaignNew(1),'dock',r=>{const k=r.key||r.design||r.src;return {key:k,name:D[k].name,p:D[k].p,info:D[k].info};});
// the middle of the mouth in the station's design, set where the station stands
const mouth=u=>{const [x,y,z]=u.p.skyGate.gate.at,c=Math.cos(u.yaw),s=Math.sin(u.yaw);return [u.pos[0]+x*c-z*s,u.pos[1]+y,u.pos[2]+x*s+z*c];};
const inPlace=(w,u,m)=>{const W=R.skyShieldWall(w,u.sys),g=W.gates[w.skyShields[u.sys].gates.findIndex(g=>g.unit===u.id)];near([g.x,R.skyShieldY(w.skyShields[u.sys],g.x,g.z)/* 2026-12-28: the shield is a ball about the planet's centre (docs/one-space-2026-12-28.md); it was level at W.y */,g.z],mouth(u),1e-6,m);assert.equal(g.yaw,u.yaw,m);};
const golan=(at=D.golan_m3185.p.skyGate.gate.at,key='golan')=>{const d=row('golan_m3185');return {...d,key,name:key,p:{...d.p,skyGate:{...plain(d.p.skyGate),gate:{...plain(d.p.skyGate.gate),at}}}};};
const ship=(design,name)=>({design,name,air:[],ground:[],troops:0,landers:[]}),fleet=(l,n)=>({ctgs:l.length?[{name:n,tgs:[{name:n,ships:l}]}]:[]});
const world=(own,ds)=>{const w=R.createWorld({region:'kuat',seed:7,designs:ds,siege:null,sides:[{faction:'republic',ai:false},{faction:'cis',ai:false}],fleets:[fleet(own,'甲'),fleet([ship('munificent','敵')],'乙')]});for(const u of w.units.values())delete u.warp;const foe=[...w.units.values()].find(u=>u.side===1);foe.sys=w.groups.get(foe.group).sys=([...w.units.values()].find(u=>u.side===0).sys+1)%w.sector.systems.length;return w;};
const named=(w,n)=>[...w.units.values()].find(u=>u.name===n);

test('the return to the base: the gate is in the opening of the base from the first picture on, and no order moves the base',()=>{
 const w=dock(),b=R.campaignBase(w),f=[...w.units.values()].filter(u=>u.side===0&&u!==b),at=b.pos.slice();inPlace(w,b,'before anything moves');
 const d=Math.hypot(b.pos[0]-f[0].pos[0],b.pos[2]-f[0].pos[2]);assert.ok(Math.abs(d-R.CAMPAIGN_DOCK.stand-b.p.len/2)<1,'as far before the bows as before');assert.ok(f.every(u=>u.pos[1]-(u.p.height||u.p.len*.2)/2>R.skyShieldWall(w,b.sys).y),'the ships are over the shield');assert.ok(Math.abs(b.pos[1]-f[0].pos[1])<800,'and it lies before the bows, not deep under the ships');
 for(let i=0;i<20;i++)R.step(w,1);assert.deepEqual(plain(b.pos),plain(at),'while all is quiet');inPlace(w,b);
 assert.equal(R.orderDock(w,f[0].id,b.id).ok,true);for(let i=0;i<4000&&f[0].moored?.phase!=='held';i++){R.step(w,.25);assert.deepEqual(plain(b.pos),plain(at));inPlace(w,b);}
 assert.equal(f[0].moored?.phase,'held');for(let i=0;i<20;i++)R.step(w,1);assert.ok(C.len(C.sub(f[0].pos,b.pos))<b.p.len,'and the ship lies at it');
});
test('put elsewhere or turned, the station has its gate with it; what was put at another height stands in the shield again, quiet or not',()=>{
 const w=world([ship('golan','門')],[golan(),row('munificent')]),u=named(w,'門');inPlace(w,u);
 for(const [p,yaw] of [[[4000,-6000,900],.7],[[-30000,17,12000],2.9],[[0,-9000,0],-1.4]]){u.pos=p.slice();u.yaw=yaw;R.step(w,1);near([u.pos[0],u.pos[2]],[p[0],p[2]],1e-6);inPlace(w,u,'quiet');}
 const far=[...w.units.values()].find(x=>x.side===1);far.sys=w.groups.get(far.group).sys=u.sys;far.pos=[60000,0,0];u.pos=[500,17,0];for(let i=0;i<5;i++){R.step(w,.5);inPlace(w,u,'in a battle');}
});
test('other stations: a mouth off the middle, two stations with their mouths at different heights, a dish',()=>{
 const w=world([ship('a','甲門'),ship('b','乙門')],[golan([310,-94,-120],'a'),golan([-40,55,200],'b'),row('munificent')]);
 for(const n of ['甲門','乙門']){const u=named(w,n);u.yaw=n==='甲門'?1.1:-2;R.step(w,.25);/* 2026-12-28: turned, its mouth is over another place of the ball */inPlace(w,u,n);}for(let i=0;i<5;i++)R.step(w,1);for(const n of ['甲門','乙門'])inPlace(w,named(w,n),n+' later');
 {const [a,b]=['甲門','乙門'].map(n=>named(w,n)),low=u=>{const m=mouth(u);return R.skyShieldY(w.skyShields[u.sys])-R.skyShieldY(w.skyShields[u.sys],m[0],m[2]);};assert.ok(low(b)>100&&low(b)<300,'40 km off the ball lies lower');assert.ok(Math.abs(a.pos[1]+low(a)-b.pos[1]-low(b)-149)<1e-6,'each stands as high as its own mouth asks');}
 const q=golan([250,-180,60],'c');Object.assign(q.p.skyGate.gate,{dish:9,dir:[0,-1,0]});delete q.p.skyGate.gate.edges;const v=world([ship('c','皿')],[q,row('munificent')]),u=named(v,'皿');u.yaw=.6;R.step(v,1);inPlace(v,u,'a dish');
});
test('a gate from the ground stays where it was put, over the same shield, beside a station\'s',()=>{
 const w=world([ship('golan','門')],[golan(),row('munificent')]),u=named(w,'門');assert.ok(R.skyShieldGround(w,u.sys,0,{id:'g',name:'地上',gate:{d:230,rim:Array(48).fill(115)},x:300,z:20000}));for(let i=0;i<5;i++)R.step(w,1);
 const W=R.skyShieldWall(w,u.sys),g=W.gates[w.skyShields[u.sys].gates.findIndex(g=>g.unit==='g')];near([g.x,g.z],[300,20000],1e-9);inPlace(w,u);
});
test('in the picture: the gate is drawn in the opening of the station wherever the battle is on the planet and from wherever it is looked at, also when the clock stands',()=>{
 const w=dock(),b=R.campaignBase(w),radius=6.4e6;for(let i=0;i<3;i++)R.step(w,1);
 for(const up of [[0,1,0],[.3,.8,-.5],[-.7,-.2,.6]]){
  const E=K.trialFrame([.9,.1,.4],tv.norm(up)),O=tv.scale(tv.norm(up),radius+4e5),B={O,E};K.set({rts:{w,sys:b.sys,uid:null},battle:B,P:tv.add(O,[1200,-300,800])});/* the clock is the same for all three */
  const G=K.sky().gates[0],rot=K.spaceRot(E,b.yaw),base=tv.add(O,K.trialApply(E,b.pos)),want=tv.add(base,K.trialApply(rot,b.p.skyGate.gate.at));near(G.at,want,1e-3);near(G.a,rot.slice(0,3),1e-9);near(G.b,rot.slice(6),1e-9);
  const P=tv.add(O,[1200,-300,800]),p=K.picture().gates[0].p;for(const [ph,th,r] of [[.785,4.347,16000],[1.35,.4,9000],[.2,2,42000],[1.1,-1,3000]]){Object.assign(K.view.cam,{ph,th,r,target:tv.sub(base,P)});const a=K.view.project(p),c=K.view.project(tv.sub(want,P));assert.ok(Math.hypot(a[0]-c[0],a[1]-c[1])<.05);
   assert.ok(Math.hypot(a[0]-437,a[1]-201)<=60,`by the middle of the station: ${a}`);}
 }
});
test('the trial of a station: the gate goes where the station is, at the mouth the design has',()=>{
 for(const dish of [false,true]){const p=golan([210,-94,-80]).p;if(dish)Object.assign(p.skyGate.gate,{dish:9,dir:[0,-1,0]});assert.ok(p.cls.station&&!p.cls.ground);
  const t={p,t:5,P:[0,7e6,0],R:K.trialFrame([.6,0,.8],[0,1,0])};K.set(t);const at=()=>tv.add(t.P,K.trialApply(t.R,p.skyGate.gate.at));near(K.sky().gates[0].at,at(),1e-6);t.P=[900,7e6,-400];near(K.sky().gates[0].at,at(),1e-6,'moved while the clock stands');}
});
