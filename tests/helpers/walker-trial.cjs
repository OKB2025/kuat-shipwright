// 2026-12-24 (user「実際にこうやって動かされるAT-ATとできるように各パーツを実装して。また武装は上のレーザーと下のレーザーで別に撃て、この映像と同様の撃ち方、動き方が出来る別パーツ。もしくは砲旋回用の
// パーツを作って」「武装を選んで射撃できる仕組みも作って」): the trial's own functions (js/app.js) without a page, for the tests of the walk, the gun mounts and the choice of weapon. They are cut out of
// js/app.js from one marker to the next, as the other tests of the trial do, and run with Core and Gfx in one context: starting and ending a trial, its step (trialStep with the walk, the mounts, the guns and
// the missiles), the camera and the lines of fire. Left out: the page (its elements answer nothing), sounds (kept in a list), the practice targets and craft, the reactor's power step, and what holds a ship in space (traffic control, the edge of the system).
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const RADIUS=6.12e6;/* m, the ground of the trial */
module.exports=function walkerTrial(root){
 const read=f=>fs.readFileSync(path.join(root,f),'utf8'),app=read('js/app.js'),x=vm.createContext({console,structuredClone,setTimeout,clearTimeout,performance:{now:()=>0}}),run=code=>vm.runInContext(code,x);
 for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(read(f),x,{filename:f});
 const cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return app.slice(i,j)+'\n';},line=a=>cut(a,'\n');
 run(`Math.random=()=>.5;
 const C=Core,TT_J=C.TT,notes=[],sounds=[],asked=[],SYSTEMS={coruscant:{planet:{radius:${RADIUS}},sun:[.787,.407,.463],floor:0}},toast=s=>notes.push(s),esc=String,num=(v,d=0)=>v.toLocaleString('en-US',{maximumFractionDigits:d}),sourceText=e=>e.textContent,nothing=()=>{};
 let ship=null,S=null,dragSnap=null,eng={},fleet={mode:'design'},shot={on:false},answer=()=>new Promise(nothing),page=null;const none={add:nothing,remove:nothing,toggle:nothing,contains:()=>false},blank={hidden:true,innerHTML:'',classList:none,style:{}},$=s=>page?page.find(s):blank,document={body:{classList:none},querySelector:s=>page?page.find(s):null};
 const view={canvas:{clientWidth:900,clientHeight:600},off:[0,0,0],cam:{target:[0,0,0],th:Math.PI,ph:1.54,r:30},look:null,eye(){return this.look?C.sub(this.cam.target,C.mul(this.look,this.cam.r)):[-this.cam.r,0,0];},loadFleet:nothing,setLines:nothing,setPoints:nothing};
 const sndAt=(name,pos,o)=>sounds.push({name,pos,...o}),sndGun=t=>'gun',sndPilotGun=()=>'gun',sndFac=()=>'',YardEngineClient={request:(job,o)=>{asked.push({job,...o});return Promise.resolve(answer(job,o));},post:nothing},requestAnimationFrame=nothing;
 const trialTargetsBattle=nothing,trialDronesStep=nothing,escortsInit=nothing,escortsFire=nothing,trialPilotThreats=()=>[],trialSalvoPlan=()=>null,trialPowerStep=(dt,demand)=>{trial.demand=demand;},trialFoilReset=nothing,trialFoilDeployments=()=>({}),trialFoilUnit=()=>null,spaceImpact=nothing,trialFast=()=>false,trialControlAccel=(unit,acc)=>acc,trialSpaceHold=nothing;
 const trialHudHTML=()=>'',trialBindHud=nothing,trialHudUpdate=nothing,trialHudRemount=nothing,voySpectateHudHTML=()=>'',loadShow=nothing,loadHide=nothing,loadHideSoon=nothing,hideBusyOverlay=nothing,closeSheet=nothing,hideInspect=nothing,clearHover=nothing,endDrag=nothing,requestDraw=nothing,shotSet=nothing,fleetPrune=nothing,renderPanel=nothing,renderSpecTargets=nothing,syncHud=nothing,msPatrolCollect=()=>null,fleetHash=s=>String(s.length),trialStowUpdate=nothing;`);
 run([cut('const TRIAL_TELEGRAPH=','// 2026-12-22 #181 The card of a design begun as a vehicle'),line('const trialCamPad='),line('const trialCamRange='),cut('function trialFoilBase(','function trialPoseFoilMounts('),cut('function trialCraftSystemsSpec()','// Target buoys sit ahead'),cut('const TRIAL_PILOT_CYCLE=','// Small craft and missiles a pilot'),
  cut('function trialShotGeometry(','function trialRenderSets('),cut('const TRIAL_CAMS=','// The middle of the player\'s ships in the watched system'),cut('const TRIAL_GUN_SWITCH_NAME=','function trialDefenseEnabled('),cut('function trialMissileHudState(','function trialHudHTML()'),cut('function trialCommand(','\n}\n')+'}\n',line('const trialSys='),
  cut('const TRIAL_AIR=','function trialDust(')/* 2026-12-25 from the air, the land and the city on, which the walk now asks for its ground */,line('function trialDust('),line('function trialAirAt('),line('function trialPull('),line('const spaceAtt=new WeakMap(),m3Mul='),cut('function spaceAmmo(','// The enemy\'s arrival'),cut('function trialTrackBolt(','// Fixed barrels never turn toward a target.')].join('\n'));
 const o=run('({C,G:Gfx,trial,view,notes,sounds,asked})'),near=(a,b,e,text='')=>{const p=[...a];assert.ok(p.length===b.length&&p.every((v,i)=>Math.abs(v-b[i])<=e),`${text} ${p.map(v=>+v.toFixed(5))} ≠ ${[...b].map(v=>+v.toFixed(5))}`);};
 // Starts the trial of a design as the page does (trialStart), with the figures given: by default those of a vehicle without a drive of its own.
 async function start(ship,p={}){
  if(o.trial.on)run('trialStop()');x.given={ship,p:{name:ship.name,len:10,width:5.7,accel:0,maxSpeed:0,turnRate:0,...p},stats:{}};
  run(`ship=given.ship;S={power:1e12};eng={};answer=(job,o)=>job==='fleet'?{design:given.ship,profile:given.p,stats:given.stats,geometry:Gfx.fleetGeometry(given.ship,{trial:true})}:{clear:[]};notes.length=sounds.length=asked.length=0;`);await run('trialStart()');assert.equal(o.trial.on,true,o.notes.join(' '));
  // Nothing of the ship stands before its guns, and there is power for every shot; a test that asks for the lines of fire takes them from the engine.
  run('answer=()=>new Promise(nothing);trial.energy={E:1e9,cap:1e9};trial.swSolo={p:{modules:[]},order:{}};trial.rays={busy:true,last:0};for(const t of trial.turrets){t.clear=true;t.charge=1;}');return o.trial;
 }
 // The camera looks along a direction given in the vehicle's level frame (forward, up, starboard); without one it follows the page's own rule.
 function look(way){x.way=way;run('view.look=way?C.norm(trialApply(trial.walk?.F||trial.R,way)):null');}
 function step(seconds,{dt=1/30,each}={}){const n=Math.round(seconds/dt);for(let i=0;i<n;i++){run(`for(const t of trial.turrets)t.clearDir=trialBarrel(t,t.yaw,t.el).map(v=>v*1.3)/* longer than 1: the line is one step old, and a gun on its way must not be held by that but by its mount alone */;trialStep(${dt})`);each?.(i);}}
 return {...o,x,run,start,look,step,near,RADIUS,stop:()=>run('trialStop()'),call:(f,...a)=>{x.args=a;return run(`${f}(...args)`);}};
};
