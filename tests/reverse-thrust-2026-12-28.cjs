// 2026-12-28 (user「逆噴射の後退ができるようにして」; docs/reverse-thrust-2026-12-28.md) Reverse thrust as a way astern: in the trial under 0 % of the throttle, and in fleet battles away from an enemy in gun range, the bow to him.
// 2026-12-31 (user「逆噴射なんて全速の数分の一程度しか出ないのでは？」,「10分の1で」; docs/astern-tenth-2026-12-31.md) on a tenth of the thrust ahead: the expected values below are those of that rule. Against an enemy who can follow, backing off wins nothing any more.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v));
const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const unit=(k,team=0)=>{const u=C.fleetUnit(k+team,k,J(data.designs[k].p),team);u.pos=[0,0,0];u.velocity=[0,0,0];u.yaw=0;if(u.shieldMax)u.shield=u.shieldMax;return u;};
function line(k,n){const out=[];for(let i=0;i<n;i++)out.push({design:k});return out;}
// two groups in the menu's fleet battle, D m apart, bows to each other, fields up
function battle(a,na,b,nb,D,seed=7){
 const ds=[...new Set([a,b])].map(k=>({...J(data.designs[k]),key:k})),w=R.createWorld({region:'kuat',sensors:false,seed,designs:ds,sides:[{faction:'empire',ai:true},{faction:'cis',ai:true}],fleets:[line(a,na),line(b,nb)].map(ships=>({ctgs:[{name:'c',tgs:[{name:'g',role:'line',deploy:{sys:8},ships}]}]}))});
 const us=[...w.units.values()],A=us.filter(u=>!u.side),B=us.filter(u=>u.side),mid=l=>l.reduce((n,u)=>n.map((v,i)=>v+u.pos[i]/l.length),[0,0,0]),p=mid(A),q=mid(B),h=A[0].yaw,turn=h+Math.PI-B[0].yaw,c=Math.cos(turn),s=Math.sin(turn);
 for(const u of B){const z=u.pos.map((v,i)=>v-q[i]);u.pos=[p[0]+Math.cos(h)*D+z[0]*c-z[2]*s,p[1]+z[1],p[2]+Math.sin(h)*D+z[0]*s+z[2]*c];u.yaw+=turn;u.velocity=[0,0,0];}
 const g=[...w.groups.values()].find(x=>x.side===1);g.tf=null;g.inbound=null;for(const u of us){u.order={...u.order,stow:'deploy'};delete u.stowed;u.shieldRefill=null;if(u.shieldMax>0)u.shield=u.shieldMax;}
 return {w,A,B,mid,gap:()=>dist(mid(A),mid(B))};
}
const ahead=u=>u.velocity[0]*Math.cos(u.yaw)+u.velocity[2]*Math.sin(u.yaw),bowTo=(u,p)=>{const x=p[0]-u.pos[0],z=p[2]-u.pos[2];return (x*Math.cos(u.yaw)+z*Math.sin(u.yaw))/Math.hypot(x,z);};

test('a ship is pushed astern with a tenth of its thrust ahead and is a tenth as fast; what takes its way ahead off it is all of it, as before; a craft has all of it both ways',()=>{
 const run=(k,s,on=true)=>{const u=unit(k);if(s<0)u.astern=true;u.yaw=.3;const n=[Math.cos(.3),0,Math.sin(.3)];for(let i=0;i<400;i++){const a=C.propulsionMotion(u).acc0,want=n.map(x=>x*s*1e5),q=C.propulsionTargetAcceleration(u,u.velocity,want,.25),l=C.len(q),p=q.map(x=>x*Math.min(1,a/l)),m=C.integratePropulsionMotion(u,u.velocity,on?C.asternLimit(u,u.velocity,p,a,.25):p,.25);u.velocity=m.velocity;}return ahead(u);};
 for(const k of['imperial2','cr90']){const f=run(k,1),b=run(k,-1);assert.ok(f>100);assert.ok(Math.abs(b/f+.1)<.002,`${k} ${f} ${b}`);}
 const u=unit('imperial2'),a=C.propulsionMotion(u).acc0;assert.deepEqual([...C.asternLimit(u,[900,0,0],[-a,0,0],a,1)],[-a,0,0],'braking');assert.deepEqual([...C.asternLimit(u,[0,0,0],[a,0,0],a,1)],[a,0,0]);
 // its way ahead ends halfway through the step: the rest of it is on the tenth
 const h=C.asternLimit(u,[a/2,0,0],[-a,0,0],a,1);assert.ok(Math.abs(h[0]+a*.55)<1e-6*a);assert.ok(Math.abs(C.asternLimit(u,[-5,0,0],[-a,3,0],a,1)[0]+a*.1)<1e-9*a);assert.equal(C.asternLimit(u,[-5,0,0],[-a,3,0],a,1)[1],3);
 u.p={...u.p,cls:{...u.p.cls,craft:true}};assert.ok(C.craftUnit(u));assert.deepEqual([...C.asternLimit(u,[0,0,0],[-a,0,0],a,1)],[-a,0,0]);
});
test('one with way astern that turns keeps going the way of its stern; without the mark its way comes round to its bow as before',()=>{
 const u=unit('imperial2'),v=[-500,0,0],y=.4;u.yaw=y;const back=C.integratePropulsionMotion({...u,astern:true},v,[0,0,0],2).velocity,old=C.integratePropulsionMotion(u,v,[0,0,0],2).velocity,stern=[-Math.cos(y),0,-Math.sin(y)],cos=(a,b)=>(a[0]*b[0]+a[2]*b[2])/Math.hypot(a[0],a[2]);
 assert.ok(cos(back,stern)>cos(v,stern));assert.ok(cos(old,stern)<=cos(v,stern)+1e-12);
});
test('the trial: under 0 the throttle is astern, and one touch or key press never goes through 0',()=>{
 const pick=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i);assert.ok(i>=0&&j>i,a);return app.slice(i,j);},cx=vm.createContext({C,trial:{keys:new Set(),tele:3,ground:false},TRIAL_TELEGRAPH:[[],[],[],['x',0]]});
 vm.runInContext(pick('function trialThrottleCommand()','// 2026-12-26 (user「地上兵器は').replace(/const /g,'var '),cx);const run=s=>vm.runInContext(s,cx);
 run('trialSetThrottle(.4);trial.keys.add("KeyS");for(let i=0;i<20;i++)trialThrottleKeys(.1)');assert.equal(run('trialThrottleCommand()'),0);
 run('trial.keys.clear();trialThrottleKeys(.1);trial.keys.add("KeyS");for(let i=0;i<10;i++)trialThrottleKeys(.1)');assert.ok(Math.abs(run('trialThrottleCommand()')+.35)<1e-9);assert.equal(run('trialThrottleText(trialThrottleCommand())'),'後進 35%');
 run('trial.keys.clear();trialThrottleKeys(.1);trial.keys.add("KeyW");for(let i=0;i<40;i++)trialThrottleKeys(.1)');assert.equal(run('trialThrottleCommand()'),0);
 run('trialSetThrottle(-1,.2)');assert.equal(run('trialThrottleCommand()'),0);run('trialSetThrottle(1,-.2)');assert.equal(run('trialThrottleCommand()'),0);
 assert.equal(run('trialLeverOf(1)'),100);assert.equal(run('trialLeverOf(-1)'),-50);run('trial.ground=true;trialSetThrottle(-1)');assert.equal(run('trialThrottleCommand()'),0);
});
test('a ship at rest shows 0 m/s, not -0, and one going astern a minus',()=>{const cx=vm.createContext({num:v=>v.toLocaleString('en-US'),Math});vm.runInContext(app.match(/const trialSpeedText=.*/)[0].replace('const ','var '),cx);assert.deepEqual([-.3,.3,-512].map(v=>cx.trialSpeedText(v)),['0 m/s','0 m/s','-512 m/s']);});
test('the judgement: nobody backs off from an enemy who can follow, for he is ten times as fast; from one who can not, a group that is behind does',()=>{
 const at=(k,n,x,sh,s,still)=>Array.from({length:n},(_,i)=>{const u=unit(k,s);u.id=k+s+i;u.pos=[x,0,(i-(n-1)/2)*2500];u.shield=u.shieldMax*sh;if(still)u.p={...u.p,maxSpeed:0,accel:0};return u;}),look=(A,Z,open=true)=>C.fleetGroupFight(A,Z,{damage:R.RULES?.damage??.7,open,mark:[0,0,0]});
 const A=at('recusant',2,3000,.85,0),Z=at('venator',2,0,1,1),S=at('venator',2,0,1,1,true);assert.ok(C.fightLosing(A,Z));assert.equal(look(A,Z).open,false);const r=look(A,S);assert.equal(r.open,true);assert.ok(r.d>9000);assert.equal(look(A,S,false).open,false);
 assert.equal(C.fightLosing(at('recusant',2,3000,1,0),Z),false);assert.equal(look(at('imperial2',2,3000,.7,0),at('imperial2',2,0,1,1)).open,false);
});
test('it goes back astern only as far as it is there well before it would have come about; farther, it comes about and runs',()=>{
 const u=unit('imperial2'),foe=[{p:unit('venator',1).p,pos:[7000,0,0]}];assert.ok(C.goesAstern(u,9000));assert.equal(C.goesAstern(u,20000),false);assert.ok(C.backingYaw(u,foe,[-9000,0,0])!=null);assert.equal(C.backingYaw(u,foe,[-20000,0,0]),null);u.drawn={};assert.equal(C.backingYaw(u,foe,[-28000,0,0]),null,'nor one that falls back with its shield down');
});
test('fleet battle: of four Venators that withdraw from two Imperial II some stand, bow to them and firing, while the others come about and run; then they change over',()=>{
 const {w,A,B,mid}=battle('venator',4,'imperial2',2,9500),g=w.groups.get(A[0].group);for(let i=0;i<220;i++)R.tick(w,.25);A[0].shield*=.6;const sys=A[0].sys;for(let i=0;i<40&&g.relief?.st!=='leave';i++){R.withdraw(w,sys,0,[g]);R.tick(w,.25);}assert.equal(g.relief.st,'leave');let both=0,turned=false,fast=0,fired=0,took=0,n0=null;const first=new Set();
 while(w.time<260&&!w.result){R.tick(w,.25);const l=A.filter(u=>!u.dead&&!u.out),st=l.filter(u=>u.standing),go=l.filter(u=>!u.standing);if(st.length&&go.length){both++;n0??=st[0].standing.n;for(const u of st)if(u.standing.n===n0){first.add(u.id);assert.ok(bowTo(u,mid(B))>.8,`${bowTo(u,mid(B))}`);if(u.firingAt&&u.gunFiredTT>0)fired++;}else took++;for(const u of go)if(bowTo(u,mid(B))<-.5)fast=Math.max(fast,ahead(u));}
  for(const u of l)assert.ok(ahead(u)>-200,'nobody backs out of it');}
 assert.ok(both>100,`${both}`);assert.equal(first.has(A[0].id),false,'the hurt one goes first');assert.ok(fired>100,`${fired}`);assert.ok(fast>600,`${fast}`);assert.ok(took>0,'and those that are clear come round to take over');
});
test('a ship ordered back out of an enemy\'s reach goes astern; with nobody near it comes about',()=>{
 for(const near of[true,false]){const {w,A}=battle('imperial2',1,'venator',1,near?7000:9e5),u=A[0],y=u.yaw;u.order={...u.order,type:'move',point:[u.pos[0]-Math.cos(y)*9000,u.pos[1],u.pos[2]-Math.sin(y)*9000],stow:'deploy'};let low=0,turned=0;for(let i=0;i<100;i++){R.tick(w,.25);low=Math.min(low,ahead(u));turned=Math.max(turned,Math.abs(Math.atan2(Math.sin(u.yaw-y),Math.cos(u.yaw-y))));}
  if(near){assert.ok(low<-90&&low>-140,`${low}`);assert.ok(turned<.35,`${turned}`);}else{assert.ok(low>-60,`${low}`);assert.ok(turned>.3,`${turned}`);}}
});
test('going astern it slows for and passes a ship of its own behind it',()=>{
 const {w,A}=battle('imperial2',2,'venator',1,8000),[u,x]=A,y=u.yaw;x.pos=[u.pos[0]-Math.cos(y)*3000,u.pos[1],u.pos[2]-Math.sin(y)*3000];x.yaw=y;x.velocity=[0,0,0];x.order={...x.order,type:'hold'};u.order={...u.order,type:'move',point:[u.pos[0]-Math.cos(y)*9000,u.pos[1],u.pos[2]-Math.sin(y)*9000],stow:'deploy'};
 let low=0;for(let i=0;i<280;i++){R.tick(w,.25);low=Math.min(low,ahead(u));}assert.ok(low<-90,`${low}`);assert.equal(u.lastBump,undefined);assert.equal(x.lastBump,undefined);
});
test('the words are in English',()=>{const cx=vm.createContext({console});cx.window=cx;for(const f of['js/lang-en.js','js/i18n.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx);vm.runInContext("KSI18n.setLanguage('en')",cx);
 for(const s of['スロットル（下の4分の1は後退）','下げると0%で止まり、離してもう一度下げると後退','後退 35%','前進 100%','W/S スロットル（0%で離してもう一度Sで後退） · A/D 舵','第1群：残る艦が撃って援護し、ほかの艦が回頭して離脱','第1群：援護を交代'])assert.doesNotMatch(vm.runInContext('KSI18n.t('+JSON.stringify(s)+')',cx).replace('第1群',''),/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u,s);});
test('it backs only with its bow nearer the enemy than its way, never on its way to the ship it attacks, and goes on for a smaller gain once it backs',()=>{
 const u=unit('imperial2'),foe=[{p:unit('venator',1).p,pos:[7000,0,0]}];assert.ok(Math.abs(C.backingYaw(u,foe,[-9000,0,0]))<1e-9);u.yaw=Math.PI;assert.equal(C.backingYaw(u,foe,[-9000,0,0]),null,'its bow lies that way already');u.yaw=0;assert.equal(C.backingYaw(u,foe,[9000,0,0]),null);assert.equal(C.backingYaw(u,[],[-9000,0,0]),null);
 u.velocity=[-900,0,0];assert.equal(C.backingYaw(u,foe,[-9000,0,0]),null,'under way already');u.astern=true;assert.ok(C.backingYaw(u,foe,[-9000,0,0])!=null);
 // a corvette behind a group that closes on its target does not have it come on stern first
 const {w,A,B}=battle('imperial2',1,'venator',2,14000),a=A[0],y=a.yaw;B[1].pos=[a.pos[0]-Math.cos(y)*5000,a.pos[1]+1500,a.pos[2]-Math.sin(y)*5000];const g=w.groups.get(a.group);g.order={type:'attack',target:B[0].id};let astern=false;for(let i=0;i<60;i++){R.tick(w,.25);g.order={type:'attack',target:B[0].id};if(ahead(a)<-50)astern=true;}assert.equal(astern,false);
});
test('the trial: the lever under 0 pushes a ship with a tenth of its thrust once its way ahead is off it, a craft with all of it',()=>{
 assert.match(app,/main=Math\.abs\(command\)\*\(command<0&&!cr&&!trial\.ground&&!\(tv\.dot\(trial\.V,a\.f\)>0\)&&typeof C\.asternShare==='function'\?C\.asternShare\(activeUnit\):1\)/);assert.equal(C.asternShare(unit('imperial2')),.1);
});
