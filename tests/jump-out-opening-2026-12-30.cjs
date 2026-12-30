// A fleet battle opens on our ships coming out of hyperspace, and the same eye draws back into the usual view (docs/jump-out-opening-2026-12-30.md).
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const app=fs.readFileSync(path.join(__dirname,'..','js','app.js'),'utf8'),cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i+1);assert.ok(i>=0&&j>i,a);return app.slice(i,j);};
const tv={add:(a,b,k=1)=>a.map((v,i)=>v+b[i]*k),sub:(a,b)=>a.map((v,i)=>v-b[i]),scale:(a,k)=>a.map(v=>v*k),dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],len:a=>Math.hypot(...a)};
const ship=(id,len,pos,o={})=>({id,side:0,key:'k'+id[0],design:'d'+id[0],p:{len},pos,yaw:0,...o});
// A battle on a flat frame: world = battle, the camera's frame is the identity.
function rig(units,{still=false,time=0,camp=null,assets=null,asp=[874,402]}={}){
 let now=0,timers=[],n=0;const cls=new Set(),el=()=>({on:{},setAttribute(){},addEventListener(k,f){this.on[k]=f;},remove(){this.gone=true;}}),hud={classList:{add:(...l)=>l.forEach(k=>cls.add(k)),remove:(...l)=>l.forEach(k=>cls.delete(k)),contains:k=>cls.has(k)},inert:false,after(e){hud.skip=e;}},sounds=[],asked=[];
 const w={time,result:null,units:new Map(units.map(u=>[u.id,u]))},voy={w,camp},view={canvas:{clientWidth:asp[0],clientHeight:asp[1]},cam:{r:60000,ph:.8,th:Math.PI,target:[9000,-2000,500],far:9e5}},trial={opening:null,P:[0,0,0],camF:[1,0,0,0,1,0,0,0,1],rts:{w,sys:4},battle:{E:null,arrive:new Map()}};
 const cx=vm.createContext({Math,Object,Map,Set,Array,Promise,console:{warn(){}},voy,view,trial,tv,C:{clamp:(v,a,b)=>Math.max(a,Math.min(b,v))},R:{systemUnits:()=>units,alive:u=>!u.dead},gmStill:()=>still,voyCan3D:()=>true,T:x=>x,load:{on:true},loadShare(){},loadHideSoon(){cx.load.on=false;cx.hidden=(cx.hidden||0)+1;},LITE:{},fleet:{assets:new Map((assets??units.map(u=>u.key)).map(k=>[k,1]))},fleetAsset:k=>{asked.push(k);return assets?new Promise(()=>{}):Promise.resolve();},
  $:q=>q==='#trialHud'?hud:q==='#openingSkip'?hud.skip:null,document:{createElement:el},performance:{now:()=>now},setTimeout:(f,ms)=>{timers.push([now+ms,++n,f]);},sndAt:(...a)=>sounds.push(a),spaceWorld:u=>u.pos,spaceRotU:()=>[1,0,0,0,1,0,0,0,1],trialCol:(R,i)=>[R[i*3],R[i*3+1],R[i*3+2]],trialApply:(R,v)=>v,trialApplyT:(R,v)=>v,trialSys:()=>({sun:[0,.5,.8]}),voySpectateHudUpdate(){}});
 vm.runInContext(cut('const OPENING = {','function voySpectateCmd(c)')+';this.o={openingArm,openingBegin,openingRun,openingStep,openingEye,openingEnd,openingSkip,openingArrive,OPENING};',cx);
 const flush=async ms=>{const to=now+ms;for(let g=0;g<4000;g++){for(let i=0;i<6;i++)await null;timers.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);if(trial.opening?.on&&trial.opening.t==null)trial.opening.frames++;if(!timers.length||timers[0][0]>to)break;const q=timers.shift();now=Math.max(now,q[0]);q[2]();}now=to;for(let i=0;i<6;i++)await null;};
 const frame=dt=>{const o=trial.opening;if(o?.end)Object.assign(view.cam,o.end);const c=view.cam,usual={r:c.r,ph:c.ph,th:c.th,target:c.target};if(o?.on)cx.o.openingStep(dt);if(trial.opening?.on)cx.o.openingEye(c);return {cam:{...c},usual};};
 return {w,voy,view,trial,cls,hud,sounds,asked,cx,...cx.o,flush,frame};
}
const line=(n,len=1600)=>Array.from({length:n},(_,i)=>ship((i%3?'b':'a')+i,i%3?len*.4:len,[-(i%3)*2500,0,(i-(n-1)/2)*3200]));
async function play(units,o={}){const r=rig(units,o);r.openingArm(r.w);r.openingBegin(units[0]);let told=0;const run=r.openingRun(null,()=>told++);r.frame(.03);await r.flush(30000);await run;const f=[];let s=0;while(r.trial.opening&&s<30){f.push({t:r.trial.opening.t,...r.frame(1/30),here:units.filter(u=>!r.openingArrive(u)||r.openingArrive(u).t>=0).length});s+=1/30;}return {r,f,s,told:()=>told};}

test('one ship or sixty: all of them come out, the first by the eye, within a few seconds',async()=>{
 for(const n of [1,2,10,60]){const units=line(n),{r,f,s,told}=await play(units);assert.ok(s>2.5&&s<9,n+' ships took '+s.toFixed(1)+' s');assert.equal(f[0].here,0,'none is there at first');assert.equal(f.at(-1).here,n);assert.equal(told(),1);assert.ok(r.sounds.length>=1&&r.sounds.length<=n);assert.equal(r.trial.opening,null);assert.ok(r.hud.skip.gone);}
});
test('the eye goes back without a jump and ends exactly in the usual view',async()=>{
 for(const asp of [[874,402],[402,874]])for(const n of [1,10,60]){const {r,f}=await play(line(n),{asp}),eye=c=>{const s=Math.sin(c.ph);return [c.target[0]+c.r*s*Math.cos(c.th),c.target[1]+c.r*Math.cos(c.ph),c.target[2]+c.r*s*Math.sin(c.th)];};
  for(let i=1;i<f.length;i++){const a=f[i-1].cam,b=f[i].cam;assert.ok(b.r>=a.r*.999,'it only draws back');assert.ok(Math.hypot(...eye(b).map((v,j)=>v-eye(a)[j]))<.12*Math.max(a.r,1500),'no jump at '+f[i].t);}
  const z=f.at(-1),u=z.usual;assert.ok(Math.abs(z.cam.r/u.r-1)<.01&&Math.abs(z.cam.ph-u.ph)<.01&&Math.abs(z.cam.th-u.th)<.01);const c=r.view.cam;assert.deepEqual([c.r,c.ph,c.th],[60000,.8,Math.PI],'the usual view is given back as it was');}
});
test('nothing of the battle is touched, and its clock stands until the opening is over',async()=>{
 const units=line(12),before=JSON.stringify(units),{r}=await play(units);assert.equal(JSON.stringify(units),before);assert.equal(r.w.time,0);assert.deepEqual(Object.keys(r.w),['time','result','units']);
 let ran=0;const cx=vm.createContext({trial:{},voy:{w:{},speed:1},voySim(){ran++;},voyEvents(){},voyRideOn:()=>false/* 2026-12-31 no ship is on its way in */,DIVE:{now:null}});vm.runInContext(cut('function voyTick(real) {','// The world advances')+';this.voyTick=voyTick;',cx);cx.trial.opening={w:cx.voy.w};cx.voyTick(.1);assert.equal(ran,0);cx.trial.opening=null;cx.voyTick(.1);assert.equal(ran,1);
});
test('a tap or a key ends it at once, with every ship in its place and the controls up',async()=>{
 const units=line(10),r=rig(units);r.openingArm(r.w);r.openingBegin(units[0]);assert.ok(r.cls.has('opening')&&r.hud.inert);let told=0;const run=r.openingRun(null,()=>told++);r.frame(.03);await r.flush(30000);await run;for(let i=0;i<20;i++)r.frame(1/30);
 r.hud.skip.on.pointerdown({preventDefault(){},stopPropagation(){}});assert.equal(r.trial.opening,null);assert.equal(told,1);assert.ok(!r.cls.has('opening')&&!r.hud.inert);assert.equal(r.view.cam.r,60000);assert.ok(units.every(u=>r.openingArrive(u)===null));
 assert.ok(/function voySpectateKey\(e\) \{\n if \(trial\.opening\?\.on\) \{ openingSkip\(\);return true; \}/.test(app));assert.ok(/if\(!trial\.on\)return;if\(trial\.battle\?\.me\)delete trial\.battle\.me\.trackId;[^;]*if\(trial\.opening\)openingEnd\(false\);/.test(app),'leaving the view drops it');
});
test('under the cover a key does nothing, and leaving the battle there takes the cover away with it',async()=>{
 const units=line(3),r=rig(units,{assets:[]});r.openingArm(r.w);r.openingBegin(units[0]);const run=r.openingRun(null,()=>{});r.openingSkip();assert.ok(r.trial.opening,'still to come');assert.ok(r.cx.load.on);
 r.openingEnd(false);await r.flush(40000);await run;assert.equal(r.cx.hidden,1);assert.equal(r.cx.load.on,false);assert.ok(!r.hud.skip);
 assert.ok(cut("if (ctx === 'spectate') {","const cmd = ").includes('if (trial.opening?.on) { if (!repeat) openingSkip(); return true; }'));
});
test('where it does not belong there is none: a battle under way, the campaign, a device that asks for less motion, no ship of ours that could come',()=>{
 for(const o of [{time:5},{camp:{}},{still:true}]){const r=rig(line(3),o);r.openingArm(r.w);assert.equal(r.trial.opening,null);}
 const base=[ship('a0',5000,[0,0,0],{fixed:true}),ship('b1',900,[0,0,900],{moored:{host:'a0'}}),ship('c2',900,[0,0,900],{side:1})],r=rig(base);r.openingArm(r.w);r.openingBegin(base[0]);assert.equal(r.trial.opening,null);assert.ok(!r.cls.has('opening'));
});
test('a ship held by another comes with it; the base and the enemy stand where they are',async()=>{
 const units=[ship('a0',1600,[0,0,0]),ship('b1',150,[0,-80,0],{docked:{host:'a0'}}),ship('c2',900,[0,0,5000]),ship('d3',900,[0,0,5400],{towedBy:'c2'}),ship('e4',9000,[4e4,0,0],{fixed:true}),ship('f5',900,[2e5,0,0],{side:1})],r=rig(units);r.openingArm(r.w);r.openingBegin(units[0]);const o=r.trial.opening;
 assert.deepEqual(o.ships.map(u=>u.id),['a0','c2']);assert.equal(o.at.get('b1'),o.at.get('a0'));assert.equal(o.at.get('d3'),o.at.get('c2'));assert.equal(o.at.has('e4')||o.at.has('f5'),false);
});
test('the models of those seen close up are waited for, but not for ever; then the eye goes to a ship that is ready',async()=>{
 const units=[ship('a0',1600,[0,0,0]),ship('b1',1600,[0,0,4000]),ship('c2',1600,[0,0,9000])],r=rig(units,{assets:['kc']});r.openingArm(r.w);r.openingBegin(units[0]);r.frame(.03);assert.ok(units.every(u=>r.openingArrive(u)===null),'under the cover they are drawn, so that the first pictures are ready');
 const run=r.openingRun(null,()=>{});await r.flush(OPEN_WAIT-500);assert.equal(r.trial.opening.t,null);assert.equal(r.asked[0],'da');await r.flush(6000);await run;assert.equal(r.trial.opening.t,0);assert.equal(r.trial.opening.lead.id,'c2');
});
test('ships the world itself has arriving at the start (a siege) come out once: here',()=>{
 const units=line(4).map((u,i)=>({...u,warp:{t:-i*.8,run:3e6}})),before=JSON.stringify(units),r=rig(units);r.trial.battle.arrive.set('a0',{t:0,run:3e6});r.openingArm(r.w);r.openingBegin(units[0]);assert.equal(r.trial.opening.ships.length,4);assert.deepEqual([...r.trial.battle.came],units.map(u=>u.id));assert.equal(r.trial.battle.arrive.size,0);assert.equal(JSON.stringify(units),before);
 assert.ok(app.includes("if(B.rts&&u.warp&&u.warp.t<0&&!B.came?.has(u.id))continue;"));assert.ok(cut('function voyWarpFx(','function voySpectateStep(').includes('!B.came?.has(u.id)'));assert.ok(cut('function voyFleetView(','function voyFleetCam(').includes('B.came?.has(u.id)'));
});
const OPEN_WAIT=+/wait: (\d+)/.exec(app.slice(app.indexOf('const OPENING = {')))[1];
test('both ways a battle begins go through it, under the loading cover',()=>{
 const a=cut('async function voyStartBattle()','const LITE = {lite: true};');assert.ok(a.includes('openingArm(w)')&&a.includes('openingRun(dive, say)'));assert.equal(app.split('openingArm(w)').length-1,3);assert.ok(app.includes("if(!trial.opening?.on)loadHideSoon();"));
});
