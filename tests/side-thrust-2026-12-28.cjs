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
// until the beam holds it: when, how fast against the other, and whether a hull was hurt
function board(a,b,deg,o={}){const {w,u,t}=scene(a,b,deg,o.D);if(o.crew){t.out=null;t.velocity=[o.crew,0,0];t.crew=1;t.mods=t.mods.map(()=>1);}if(o.uyaw!=null)u.yaw=o.uyaw;assert.equal(R.orderBoard(w,u.id,t.id).ok,true);let lock=null,slid=0,turned=0,at=t.pos;
 for(let i=0;i<4*(o.T||240)&&lock==null&&!t.dead;i++){if(o.v)t.velocity=[...o.v];const y=u.yaw;at=t.pos;R.tick(w,.25);if(u.sideV){slid=Math.max(slid,Math.abs(u.sideV));turned=Math.max(turned,Math.abs(u.yaw-y));}if(u.tractor?.lock)lock=w.time;o.each?.(w,u,t);}
 return {lock,slid,turned,dead:t.dead,bump:u.lastBump?.vn||t.lastBump?.vn||0,v:Math.hypot(...u.velocity.map((v,i)=>v-(t.pos[i]-at[i])*4)),off:Math.abs(Math.sin(u.yaw-t.yaw))};}
const clean=(r,name,most=150)=>{assert.ok(!r.dead&&!r.bump,`${name}: ${JSON.stringify(r)}`);assert.ok(r.lock!=null&&r.lock<most,`${name}: ${r.lock}`);assert.ok(r.off<.1,`${name}: ${r.off}`);};
test('an Imperial boards a ship without way from any bearing: parallel, slowly, neither hull hurt',()=>{
 for(const deg of[0,45,90,135,180]){const r=board('imperial2','venator',deg);clean(r,deg+'°');assert.ok(r.v<30,`${deg}°: ${r.v} m/s`);assert.ok(r.slid>5&&r.turned<.01,`${deg}°: ${r.slid} ${r.turned}`);}
});
test('so does a long narrow ship, one that boards a drifting target, and one whose target lost its crew under way',()=>{
 clean(board('invisible_hand','venator',90),'a long hull');for(const v of[20,-20,45])clean(board('imperial2','venator',60,{v:[0,0,v]}),`drift ${v}`);for(const deg of[90,135])clean(board('imperial2','venator',deg,{crew:294}),`crew ${deg}°`);
});
test('begun right before its bow or stern it goes out to the side first; one only stopped by ions is boarded as before, at once',()=>{
 for(const D of[1600,2000])for(const deg of[0,180])clean(board('imperial2','venator',deg,{D}),`${D} m ${deg}°`,200);
 const {w,u,t}=scene('imperial2','venator',90),i=t.p.modules.findIndex(m=>m.k==='engine');t.out=null;t.mods=t.mods.map(()=>1);t.shield=t.shieldMax*.6;t.ionOff=[{i,at:0,tw:0,work:0,until:35,was:1}];t.mods[i]=0;assert.equal(R.orderBoard(w,u.id,t.id).ok,true);while(w.time<30&&!u.tractor?.lock)R.tick(w,.25);assert.ok(u.tractor?.lock,`${w.time}`);
});
test('moved away from beside its target it goes round to it again, not through it',()=>{
 let moved=false;const r=board('imperial2','venator',90,{T:300,each:(w,u,t)=>{if(!moved&&u.tractor?.last){moved=true;u.pos=[5000,0,0];u.yaw=0;u.velocity=[0,0,0];}}});assert.ok(moved);clean(r,'moved',300);
});
test('the trial: a held button or key pushes the ship, a vehicle and a craft have none of it, and let go it stops',()=>{
 const i=app.indexOf('function trialSideInput()'),j=app.indexOf('function trialStickInput()',i),cx=vm.createContext({C,trial:{keys:new Set(),V:[300,0,0]}}),u=unit('imperial2');cx.u=u;vm.runInContext(app.slice(i,j),cx);const run=s=>vm.runInContext(s,cx);
 assert.equal(run('trialSideInput()'),0);assert.equal(run('trialSideStep(u,[0,0,1],.1)'),null);run('trial.keys.add("Period")');assert.equal(run('trialSideInput()'),1);
 run('for(let i=0;i<50;i++){const q=trialSideStep(u,[0,0,1],.1);trial.V=[300,0,q.v];}');assert.ok(run('trial.sideWay')>5);run('trial.keys.clear();for(let i=0;i<120;i++){const q=trialSideStep(u,[0,0,1],.1);trial.V=[300,0,q?q.v:0];}');assert.equal(run('trial.sideWay'),0);
 run('trial.sideHold=-1');assert.equal(run('trialSideInput()'),-1);run('trial.craft=true');assert.equal(run('trialSideInput()'),0);run('trial.craft=false;trial.ground=true');assert.equal(run('trialSideInput()'),0);
});
