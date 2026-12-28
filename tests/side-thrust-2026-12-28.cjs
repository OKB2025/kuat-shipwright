// 2026-12-28 (user「スラスターによる横移動もできるようにしたら拿捕がやりやすいのでは？」; docs/side-thrust-2026-12-28.md) A ship moves sideways on its manoeuvring thrusters, its bow kept, and boards by lying parallel first, then coming in sideways.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v)),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),near=(a,b,e,m)=>assert.ok(Math.abs(a-b)<=e,`${m||''} ${a} ${b}`);
const unit=k=>{const u=C.fleetUnit(k,k,J(data.designs[k].p),0);u.pos=[0,0,0];u.velocity=[0,0,0];u.yaw=0;u.pw={...u.pw,fixedFed:1};return u;};
function scene(a,b,deg,D=6000){
 const w=R.createWorld({region:'kuat',sensors:false,seed:3,designs:[...new Set([a,b])].map(k=>({...J(data.designs[k]),key:k})),sides:[{faction:'empire',ai:false},{faction:'republic',ai:false}],fleets:[a,b].map(k=>({ctgs:[{name:'c',tgs:[{name:'g',role:'line',deploy:{sys:8},ships:[{design:k}]}]}]}))}),[u,t]=[...w.units.values()],r=deg*Math.PI/180;
 t.pos=[0,0,0];t.yaw=0;u.pos=[Math.cos(r)*D,0,Math.sin(r)*D];u.yaw=r+Math.PI;for(const x of[u,t]){x.velocity=[0,0,0];x.order={type:'hold',fire:false,stow:'deploy',power:'auto',aim:'auto'};delete x.stowed;x.shieldRefill=null;x.shield=x.shieldMax;}
 t.shield=0;t.out='電源喪失';t.mods=t.mods.map((m,i)=>['engine','shield','weapon'].includes(t.p.modules[i].k)?0:m);for(const g of w.groups.values()){g.tf=null;g.inbound=null;g.order={type:'hold'};}
 return {w,u,t};
}
test('the push follows from the turn: at the two ends the thrusters make the couple that turns the hull, and it takes their power',()=>{
 for(const k of['imperial2','venator','cr90']){const u=unit(k),L=u.p.len,tau=C.clamp(C.STEER.tau*Math.sqrt(L/1600),C.STEER.least,C.STEER.most),a=C.sideThrustAccel(u);near(a,L*C.steerRate(u)/(6*tau)*C.attitudeFed(u),1e-9,k);assert.ok(a>0&&a<.12*C.propulsionMotion(u).acc0,`${k} ${a}`);}
 assert.equal(C.sideThrustAccel({...unit('imperial2'),out:'航行不能'}),0);
});
test('it gathers way to the side at that rate, takes it off when nothing is asked, and never more than it had',()=>{
 const u=unit('imperial2'),a=C.sideThrustAccel(u);let v=0,x=0;for(let i=0;i<20;i++){const q=C.sideStep(u,v,1e6,.25);v=q.v;x+=q.gone;assert.equal(q.use,1);}assert.ok(v>0&&v<=a*5+1e-9);assert.ok(x>0);
 for(let i=0;i<40;i++)v=C.sideStep(u,v,0,.25).v;near(v,0,1e-9);assert.equal(C.sideLeft({sideV:5},[0,0,-3],[0,0,1]),0);assert.equal(C.sideLeft({sideV:5},[0,0,3],[0,0,1]),3);
});
test('an Imperial boards a ship without way from any bearing: parallel, slowly, neither hull hurt',()=>{
 for(const deg of[0,45,90,135,180]){const {w,u,t}=scene('imperial2','venator',deg);assert.equal(R.orderBoard(w,u.id,t.id).ok,true);let lock=null,slid=0,turned=0;
  while(w.time<240&&lock==null){const y=u.yaw;R.tick(w,.25);assert.equal(t.dead,false,`${deg}° at ${w.time} s`);if(u.sideV){slid=Math.max(slid,Math.abs(u.sideV));turned=Math.max(turned,Math.abs(u.yaw-y));}if(u.tractor?.lock)lock=w.time;}
  assert.ok(lock!=null&&lock<150,`${deg}°: ${lock}`);assert.ok(Math.hypot(...u.velocity)<30,`${deg}°: ${Math.hypot(...u.velocity)} m/s`);assert.ok(Math.abs(Math.sin(u.yaw-t.yaw))<.1);assert.ok(slid>5&&turned<.01);assert.ok(!u.lastBump&&!t.lastBump);}
});
test('the trial: a held button or key pushes the ship, a vehicle and a craft have none of it, and let go it stops',()=>{
 const i=app.indexOf('function trialSideInput()'),j=app.indexOf('function trialStickInput()',i),cx=vm.createContext({C,trial:{keys:new Set(),V:[300,0,0]}}),u=unit('imperial2');cx.u=u;vm.runInContext(app.slice(i,j),cx);const run=s=>vm.runInContext(s,cx);
 assert.equal(run('trialSideInput()'),0);assert.equal(run('trialSideStep(u,[0,0,1],.1)'),null);run('trial.keys.add("Period")');assert.equal(run('trialSideInput()'),1);
 run('for(let i=0;i<50;i++){const q=trialSideStep(u,[0,0,1],.1);trial.V=[300,0,q.v];}');assert.ok(run('trial.sideWay')>5);run('trial.keys.clear();for(let i=0;i<120;i++){const q=trialSideStep(u,[0,0,1],.1);trial.V=[300,0,q?q.v:0];}');assert.equal(run('trial.sideWay'),0);
 run('trial.sideHold=-1');assert.equal(run('trialSideInput()'),-1);run('trial.craft=true');assert.equal(run('trialSideInput()'),0);run('trial.craft=false;trial.ground=true');assert.equal(run('trialSideInput()'),0);
});
