// 2026-12-28 (user「逆噴射の後退ができるようにして」; docs/reverse-thrust-2026-12-28.md) Reverse thrust as a way astern: in the trial under 0 % of the throttle, and in fleet battles away from an enemy in gun range, the bow to him.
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

test('the same thrust pushes a ship as fast astern as ahead, and its way stays in line with it',()=>{
 for(const k of['imperial2','cr90']){const run=s=>{const u=unit(k);if(s<0)u.astern=true;u.yaw=.3;for(let i=0;i<120;i++){const a=C.propulsionMotion(u).acc0,m=C.integratePropulsionMotion(u,u.velocity,[s*a*Math.cos(.3),0,s*a*Math.sin(.3)],.25);u.velocity=m.velocity;}return u;},f=run(1),b=run(-1);
  assert.ok(ahead(f)>100);assert.ok(Math.abs(ahead(f)+ahead(b))<1e-6*ahead(f),`${k} ${ahead(f)} ${ahead(b)}`);assert.ok(Math.abs(b.velocity[0]*Math.sin(.3)-b.velocity[2]*Math.cos(.3))<1e-6);}
});
test('one with way astern that turns keeps going the way of its stern; without the mark its way comes round to its bow as before',()=>{
 const u=unit('imperial2'),v=[-500,0,0],y=.4;u.yaw=y;const back=C.integratePropulsionMotion({...u,astern:true},v,[0,0,0],2).velocity,old=C.integratePropulsionMotion(u,v,[0,0,0],2).velocity,stern=[-Math.cos(y),0,-Math.sin(y)],cos=(a,b)=>(a[0]*b[0]+a[2]*b[2])/Math.hypot(a[0],a[2]);
 assert.ok(cos(back,stern)>cos(v,stern));assert.ok(cos(old,stern)<=cos(v,stern)+1e-12);
});
test('the trial: under 0 the throttle is astern, and one touch or key press never goes through 0',()=>{
 const pick=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i);assert.ok(i>=0&&j>i,a);return app.slice(i,j);},cx=vm.createContext({C,trial:{keys:new Set(),tele:3,ground:false},TRIAL_TELEGRAPH:[[],[],[],['x',0]]});
 vm.runInContext(pick('function trialThrottleCommand()','// 2026-12-26 (user「地上兵器は').replace(/const /g,'var '),cx);const run=s=>vm.runInContext(s,cx);
 run('trialSetThrottle(.4);trial.keys.add("KeyS");for(let i=0;i<20;i++)trialThrottleKeys(.1)');assert.equal(run('trialThrottleCommand()'),0);
 run('trial.keys.clear();trialThrottleKeys(.1);trial.keys.add("KeyS");for(let i=0;i<10;i++)trialThrottleKeys(.1)');assert.ok(Math.abs(run('trialThrottleCommand()')+.35)<1e-9);assert.equal(run('trialThrottleText(trialThrottleCommand())'),'後退 35%');
 run('trial.keys.clear();trialThrottleKeys(.1);trial.keys.add("KeyW");for(let i=0;i<40;i++)trialThrottleKeys(.1)');assert.equal(run('trialThrottleCommand()'),0);
 run('trialSetThrottle(-1,.2)');assert.equal(run('trialThrottleCommand()'),0);run('trialSetThrottle(1,-.2)');assert.equal(run('trialThrottleCommand()'),0);
 assert.equal(run('trialLeverOf(1)'),100);assert.equal(run('trialLeverOf(-1)'),-50);run('trial.ground=true;trialSetThrottle(-1)');assert.equal(run('trialThrottleCommand()'),0);
});
test('a ship at rest shows 0 m/s, not -0, and one going astern a minus',()=>{const cx=vm.createContext({num:v=>v.toLocaleString('en-US'),Math});vm.runInContext(app.match(/const trialSpeedText=.*/)[0].replace('const ','var '),cx);assert.deepEqual([-.3,.3,-512].map(v=>cx.trialSpeedText(v)),['0 m/s','0 m/s','-512 m/s']);});
test('the judgement has a group back off only where it is behind, outruns the enemy and gains by it',()=>{
 const at=(k,n,x,sh,s)=>Array.from({length:n},(_,i)=>{const u=unit(k,s);u.id=k+s+i;u.pos=[x,0,(i-(n-1)/2)*2500];u.shield=u.shieldMax*sh;return u;}),look=(A,Z,open=true)=>C.fleetGroupFight(A,Z,{damage:R.RULES?.damage??.7,open,mark:[0,0,0]});
 const A=at('recusant',2,3000,.85,0),Z=at('venator',2,0,1,1);assert.ok(C.fightLosing(A,Z));const r=look(A,Z);assert.equal(r.open,true);assert.ok(r.d>9000);assert.equal(look(A,Z,false).open,false);assert.ok(look(A,Z,false).d<3500,`${look(A,Z,false).d}`);
 assert.equal(C.fightLosing(at('recusant',2,3000,1,0),Z),false);assert.equal(C.fightLosing(at('recusant',2,3000,.6,0),at('venator',2,0,.5,1)),false);
 assert.equal(look(at('imperial2',2,3000,.7,0),at('imperial2',2,0,1,1)).open,false,'as fast as he is: nothing to be won');assert.equal(look(at('lucrehulk',1,4000,.5,0),at('venator',2,0,1,1)).open,false,'slower than he is');
});
// 2026-12-30 Measured with the long exchange off (docs/long-battles-2026-12-30.md): in it the Venator does not press in, she draws off herself.
test('fleet battle: a Providence hard pressed by a Venator at 4 km draws off with its bow to her, and lives',()=>{
 const was=R.LONG.on;R.LONG.on=false;try{
 const {w,A,B,mid,gap}=battle('providence',1,'venator',1,4000);let far=0,bow=1,way=0;
 while(w.time<50&&!w.result){R.tick(w,.25);if(gap()>far)far=gap();for(const u of A)if(ahead(u)<-100){way=Math.min(way,ahead(u));bow=Math.min(bow,bowTo(u,mid(B)));}}
 assert.ok(far>9500,`${far}`);assert.ok(way<-300,`${way}`);assert.ok(bow>.9,`${bow}`);assert.ok(A.every(u=>!u.dead&&!u.out&&u.shield>.6*u.shieldMax));
 }finally{R.LONG.on=was;}
});
test('fleet battle: three Venators beaten by three Imperial II withdraw astern, their bows to them while in gun range',()=>{
 const {w,A,B,mid}=battle('venator',3,'imperial2',3,4000);let bow=1,way=0,n=0;
 while(w.time<72&&!w.result){R.tick(w,.25);for(const u of A){const d=dist(u.pos,mid(B));if(!u.dead&&!u.out&&u.astern&&d<14000){n++;way=Math.min(way,ahead(u));bow=Math.min(bow,bowTo(u,mid(B)));}}}
 assert.ok(n>20,`${n}`);assert.ok(way<-700,`${way}`);assert.ok(bow>.85,`${bow}`);
});
test('a ship ordered back out of an enemy\'s reach goes astern; with nobody near it comes about',()=>{
 for(const near of[true,false]){const {w,A}=battle('imperial2',1,'venator',1,near?7000:9e5),u=A[0],y=u.yaw;u.order={...u.order,type:'move',point:[u.pos[0]-Math.cos(y)*9000,u.pos[1],u.pos[2]-Math.sin(y)*9000],stow:'deploy'};let low=0,turned=0;for(let i=0;i<100;i++){R.tick(w,.25);low=Math.min(low,ahead(u));turned=Math.max(turned,Math.abs(Math.atan2(Math.sin(u.yaw-y),Math.cos(u.yaw-y))));}
  if(near){assert.ok(low<-200,`${low}`);assert.ok(turned<.35,`${turned}`);}else{assert.ok(low>-60,`${low}`);assert.ok(turned>.3,`${turned}`);}}
});
test('going astern it slows for and passes a ship of its own behind it',()=>{
 const {w,A}=battle('imperial2',2,'venator',1,8000),[u,x]=A,y=u.yaw;x.pos=[u.pos[0]-Math.cos(y)*5000,u.pos[1],u.pos[2]-Math.sin(y)*5000];x.yaw=y;x.velocity=[0,0,0];x.order={...x.order,type:'hold'};u.order={...u.order,type:'move',point:[u.pos[0]-Math.cos(y)*12000,u.pos[1],u.pos[2]-Math.sin(y)*12000],stow:'deploy'};
 let low=0;for(let i=0;i<200;i++){R.tick(w,.25);low=Math.min(low,ahead(u));}assert.ok(low<-150,`${low}`);assert.equal(u.lastBump,undefined);assert.equal(x.lastBump,undefined);
});
test('the words are in English',()=>{const cx=vm.createContext({console});cx.window=cx;for(const f of['js/lang-en.js','js/i18n.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx);vm.runInContext("KSI18n.setLanguage('en')",cx);
 for(const s of['スロットル（下の4分の1は後退）','下げると0%で止まり、離してもう一度下げると後退','後退 35%','前進 100%','W/S スロットル（0%で離してもう一度Sで後退） · A/D 舵'])assert.doesNotMatch(vm.runInContext('KSI18n.t('+JSON.stringify(s)+')',cx),/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u,s);});
test('it backs only with its bow nearer the enemy than its way, never on its way to the ship it attacks, and goes on for a smaller gain once it backs',()=>{
 const u=unit('imperial2'),foe=[{p:unit('venator',1).p,pos:[7000,0,0]}];assert.ok(Math.abs(C.backingYaw(u,foe,[-9000,0,0]))<1e-9);u.yaw=Math.PI;assert.equal(C.backingYaw(u,foe,[-9000,0,0]),null,'its bow lies that way already');u.yaw=0;assert.equal(C.backingYaw(u,foe,[9000,0,0]),null);assert.equal(C.backingYaw(u,[],[-9000,0,0]),null);
 u.velocity=[-900,0,0];assert.equal(C.backingYaw(u,foe,[-9000,0,0]),null,'under way already');u.astern=true;assert.ok(C.backingYaw(u,foe,[-9000,0,0])!=null);
 // a corvette behind a group that closes on its target does not have it come on stern first
 const {w,A,B}=battle('imperial2',1,'venator',2,14000),a=A[0],y=a.yaw;B[1].pos=[a.pos[0]-Math.cos(y)*5000,a.pos[1]+1500,a.pos[2]-Math.sin(y)*5000];const g=w.groups.get(a.group);g.order={type:'attack',target:B[0].id};let astern=false;for(let i=0;i<60;i++){R.tick(w,.25);g.order={type:'attack',target:B[0].id};if(ahead(a)<-50)astern=true;}assert.equal(astern,false);
});
test('the trial battle: a ship beaten at close quarters by a slower one backs off too',()=>{
 const x=unit('recusant',0),y=unit('venator',1);y.pos=[4000,0,0];y.yaw=Math.PI;x.order={...x.order,type:'attack',target:y.id};y.order={...y.order,type:'attack',target:x.id};const b=C.fleetBattle([x,y],true);b.seed=5;let far=0,bow=1;for(let i=0;i<200;i++){C.fleetTick(b,.25,{});const [p,q]=b.units;far=Math.max(far,dist(p.pos,q.pos));if(ahead(p)<-100)bow=Math.min(bow,bowTo(p,q.pos));}assert.ok(far>9500,`${far}`);assert.ok(bow>.9,`${bow}`);
});
