// 2026-12-26 (user「ゴザンティを作って実際にAT-ATやTIEを吊るせるように」; docs/docking-clamps-2026-12-26.md): a structure as a docking clamp, what it takes and where it hangs (Core), and hanging, carrying and letting go in the trial (js/app.js, run
// whole without a page: tests/helpers/trial-page.cjs).
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{x,run}=require('./helpers/trial-page.cjs')(root),C=run('C'),J=v=>JSON.parse(JSON.stringify(v)),near=(a,b,e,m)=>assert.ok(a.length===b.length&&a.every((v,i)=>Math.abs(v-b[i])<=e),`${m||''} ${a.map(v=>+v.toFixed(3))} ≠ ${b}`);
const design=k=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,`data/examples/${k}/design.json.gz`))));
const ATAT=[27.4,10.72,22.72],TIE=[7.24,6.7,8.82],box=[29,18.7,24];

test('a clamp holds as many side by side as its jaws and its free room take; nothing is turned, nothing is behind another',()=>{
 const c={jaws:2,box};assert.equal(C.clampFit(c,ATAT).n,1,'an AT-AT takes the whole clamp');assert.equal(C.clampFit(c,TIE).n,2);assert.equal(C.clampFit({jaws:1,box},TIE).n,1,'one jaw, one load');
 assert.equal(C.clampFit(c,[27.4,10.72,24.5]).n,0,'too tall');assert.equal(C.clampFit(c,[10,27.4,20]).n,0,'too wide: it is not turned to fit');assert.equal(C.clampFit({jaws:8,box},[2,2,2]).n,6,'by the width');
 near([...C.clampPlace(c,TIE,0)],[0,-3.75],1e-9);near([...C.clampPlace(c,TIE,1)],[0,3.75],1e-9);assert.equal(C.clampPlace(c,TIE,2),null);
 // the room lies ahead of the clamp: a short load hangs under it, a long one where the room allows
 near([...C.clampPlace({...c,off:10.55},TIE,0)],[-10.55,-3.75],1e-9,'under the clamp itself');near([...C.clampPlace({...c,off:10.55},ATAT,0)],[-.8,0],1e-9,'as far back as the room goes');
});

test('the setting is kept in the file, only on a structure, and cleaned; a design without it is saved as before',()=>{
 const s=C.newShip({...C.HULLS.block,L:80,W:20,H:16},'t','corvette');C.ensurePrimaryHull(s,{newDesign:true});const before=JSON.stringify(C.serialize(s));assert.ok(!before.includes('clamp'));
 const id=s.nextId++;s.parts.push({id,k:'struct',c:[40,-1,0],s:[4,10,2],taper:0,form:'box',yaw:0,offsetX:0,offsetZ:0});
 assert.equal(C.setPartClamp(s,s.parts[0].id,{}).ok,false,'the hull itself is none');assert.equal(C.setPartClamp(s,id,{jaws:99,box:[29,0,24],off:400}).ok,true);
 const t=C.deserialize(J(C.serialize(s))),p=t.parts.find(p=>p.id===id);assert.deepEqual(J(p.clamp),{jaws:C.CLAMP.jaws,box:[29,C.CLAMP.box[1],24],off:14.5},'jaws, room and its shift within their limits');
 const l=C.clampList(t);assert.equal(l.length,1);assert.equal(l[0].at[1],-2,'its lowest face');assert.equal(l[0].limitT,4*10*C.CLAMP.tPerM2);
 assert.equal(C.setPartClamp(t,id,null).ok,true);assert.equal(C.clampList(t).length,0);
});

const D=run('YardFleetData').designs.gozanti;
test('the Gozanti: two clamps, two AT-ATs or four TIEs or AT-STs; its lift is made for the two AT-ATs it plans',()=>{
 assert.ok(D,'bundled');const p=D.p,M=p.mouths.filter(m=>m.clamp);assert.equal(M.length,2);assert.ok(Math.abs(p.len-63.8)<.5&&Math.abs(p.width-32)<.5,'63.8 m by 32 m');
 for(const [d,n] of [[ATAT,1],[TIE,2],[[5.23,5.92,9.09],2],[[7.9,8.9,5.5],2]])for(const m of M)assert.equal(C.clampFit({jaws:m.jaws,box:m.box},d).n,n,d.join('×'));
 assert.equal(p.clamps.planT,35957.2,'two AT-ATs of 17,978.6 t');/* 2026-12-27 (expectation changed): the AT-AT that is bundled now, with the solids of #191; was twice 17,934 t, an earlier AT-AT's */assert.ok(p.clamps.liftT>C.motionMassKg(p)/1000&&p.clamps.liftT<C.motionMassKg(p)/1000*1.2);
 const s=C.deserialize(design('gozanti')),hung=C.clampBays(s);assert.equal(hung.length,2);assert.deepEqual(J(s.plannedGround[0].heavy.map(h=>[h.name,h.count])),[['AT-AT',2]]);
});

// ---- the battle's rules ----
const mouth=(id,at)=>({clamp:id,jaws:2,p:[at,-31.7,0],n:[0,-1,0],ax:[1,0,0],o:[29,18.7],in:[at,-19.7,0],d:12,sl:0,bs:[29,24,18.7],box,limitT:22230,r:1});
const craftP=(len,width,height,mass)=>({name:'c',len,width,height,mass,propulsion:{massKg:mass*1000},cls:{craft:true},modules:[]});
const scene=()=>{const h={id:'h',name:'H',team:0,p:{name:'H',len:64,width:32,height:16,mass:6e4,mouths:[mouth(1,14.6),mouth(2,-15.9)],modules:[]},pos:[0,0,0],yaw:0,velocity:[50,0,0],order:{}};return {h,us:[h],add(id,p,pos=[0,-60,0]){const u={id,name:id,team:0,p,pos,yaw:0,velocity:[50,0,0],order:{type:'dock',target:'h'}};this.us.push(u);return u;}};};
test('one kind at a time, not more than it bears, each on its own jaw; what is let go leaves straight down',()=>{
 const q=scene(),tie=craftP(...TIE,54),w=craftP(...ATAT,17934),a=q.add('a',tie),b=q.add('b',tie),c=q.add('c',tie),big=q.add('w',w),m=q.h.p.mouths[0];
 assert.equal(C.clampTake(q.us,q.h,m,a),true);assert.equal(a.docked.slot,0);assert.equal(C.clampTake(q.us,q.h,m,big),false,'a walker does not go beside a fighter');assert.equal(C.clampTake(q.us,q.h,m,b),true);assert.equal(C.clampTake(q.us,q.h,m,c),false,'both jaws hold something');
 near([...a.docked.local],[14.6,-31.7+24-TIE[2]/2,-3.75],1e-6,'its top is at the plane');assert.deepEqual([...a.velocity],[50,0,0]);
 assert.equal(C.clampRoom(m,{p:craftP(20,8,8,23000)},[]),0,'heavier than the clamp bears');
 assert.equal(C.clampRelease(q.h,a),true);assert.equal(a.docked,undefined);near([...a.velocity],[50,-C.CLAMP_DROP,0],1e-9);assert.equal(C.clampTake(q.us,q.h,m,c),true);assert.equal(c.docked.slot,0,'the jaw that is free');
});
test('it hangs as the ship lies, whatever its attitude',()=>{
 const q=scene(),u=q.add('a',craftP(...TIE,54));C.clampTake(q.us,q.h,q.h.p.mouths[0],u);const local=[...u.docked.local];q.h.yaw=.7;q.h.pos=[100,20,-30];C.dockStep(q.us,{time:0,events:[]},.25);
 near([...C.dockWorldToLocal(q.h,u.pos)],local,1e-6);assert.ok(Math.abs(u.yaw-.7)<1e-9);assert.deepEqual([...C.fleetTargetCandidates(u,[{id:'e',team:1,pos:[1000,0,0],p:u.p}],1e5)],[],'it does not fight there');
});
test('craft that come back near under a clamp hover in, two at a time beside each other, and are held',()=>{
 const q=scene(),tie=craftP(...TIE,54),us=[q.add('a',tie,[60,-70,-20]),q.add('b',tie,[70,-60,30]),q.add('c',tie,[-60,-80,0]),q.add('d',tie,[-70,-70,10])],b={time:0,events:[]};let least=Infinity;
 for(let i=0;i<120&&us.some(u=>!u.docked);i++){
  // the ship flies on at 200 m/s in a turn, and its craft about it do
  const v=[Math.cos(q.h.yaw)*200,0,Math.sin(q.h.yaw)*200];q.h.velocity=v;q.h.pos=C.add(q.h.pos,C.mul(v,.25));q.h.yaw+=.02;for(const u of us)if(!u.clampIn&&!u.docked){u.velocity=v;u.pos=C.add(u.pos,C.mul(v,.25));}
  C.dockStep(q.us,b,.25);for(const u of us)if(u.clampIn)assert.ok(Math.hypot(...C.sub(u.velocity,q.h.velocity))<=C.CLAMP_IN.speed+1e-6,'no faster than it may');for(let k=0;k<us.length;k++)for(let l=0;l<k;l++)least=Math.min(least,Math.hypot(...C.sub(us[k].pos,us[l].pos)));}
 assert.ok(us.every(u=>u.docked?.hung),us.map(u=>u.id+':'+!!u.docked).join(' '));assert.deepEqual(us.map(u=>u.docked.hatch+'.'+u.docked.slot).sort(),['1.0','1.1','2.0','2.1']);assert.ok(least>6.6,'none passes through another: '+least.toFixed(2));assert.equal(b.events.length,4);
});
test('what hangs under a ship that is lost is lost with it, and what hangs under one that jumps away goes and comes with it',()=>{
 // the step sees only the units still there (fleetTick): the ship was lost after the last one
 const q=scene(),u=q.add('a',craftP(...TIE,54)),b={time:3,events:[],units:q.us},step=()=>C.dockStep(b.units.filter(x=>!x.dead&&!x.absent),b,.25);C.clampTake(q.us,q.h,q.h.p.mouths[0],u);
 q.h.absent=true;step();assert.equal(u.absent,true);assert.ok(u.docked.hung);step();q.h.absent=false;step();assert.equal(u.absent,false);step();assert.ok(u.docked.hung&&!u.dead);
 q.h.dead=true;q.h.fate='reactor';step();assert.equal(u.dead,true);assert.equal(u.fate,'reactor');
});
test('a craft that comes back makes for a clamp that has room for it: not one that holds another kind',()=>{
 const q=scene(),w=q.add('w',craftP(...ATAT,17934)),u=q.add('a',craftP(...TIE,54),[40,-60,0]),b={time:0,events:[],units:q.us};C.clampTake(q.us,q.h,q.h.p.mouths[0],w);assert.equal(C.dockState(q.h,u),null,'nothing keeps count of the clamps yet');
 C.dockStep(q.us,b,.25);assert.equal(C.dockState(q.h,u).mouth.clamp,2);for(let i=0;i<160&&!u.docked;i++)C.dockStep(q.us,b,.25);assert.equal(u.docked?.hatch,2);
 assert.deepEqual(J(C.launchMouths(q.h.p).map(m=>m.clamp)),[1,2]);assert.deepEqual(J(C.launchMouths({mouths:[{hatchId:5},mouth(1,0)]})),[{hatchId:5}],'a hangar\'s craft leave by the hangar');
});
test('the planned load: one kind to a clamp, and nothing heavier than it bears',()=>{
 const bays=()=>[{id:1,hung:{jaws:2,limitT:100},capacity:1e3,connected:true,dims:box,vol:0,doors:[[30,20]]}],row=(id,dims,massT,count)=>({id,kind:'vehicle',dims,size:1,massT,count});
 assert.deepEqual(J(C.stowLoad(bays(),[],[row('a',TIE,40,1),row('b',[5,6,9],40,1)]).vehicles.map(r=>r.stowed)),[1,0]);assert.deepEqual(J(C.stowLoad(bays(),[],[row('a',TIE,60,2)]).vehicles.map(r=>r.stowed)),[1]);assert.deepEqual(J(C.stowLoad(bays(),[],[row('a',TIE,160,2)]).vehicles.map(r=>r.stowed)),[0]);
});

// ---- the trial ----
x.D={gozanti:design('gozanti'),at_at:design('at_at'),tie:design('tie_ln_remodel')};x.said=[];
run(`loadShow=loadHide=loadHideSoon=()=>{};toast=s=>{window.said.push(s);};Math.random=()=>.5;
view=new Proxy({canvas:{clientWidth:900,clientHeight:600},off:[0,0,0],cam:{target:[0,0,0],th:Math.PI,ph:1.4,r:120},look:null,fleetCache:new Map(),city:null,breaks:new Map(),eye(){return [-120,40,0]}},{get(t,k){return k in t?t[k]:k==='gl'||k==='drawLand'||k==='pland'?undefined:()=>null;}});
window.geo=(k,o)=>Gfx.fleetGeometry(C.deserialize(window.D[k]),o);
fleet.assets.set('at_at',{key:'at_at',design:window.D.at_at,p:{name:'AT-AT',len:27.4,width:10.72,height:22.72,mass:17978.6,accel:0,maxSpeed:0,turnRate:0,propulsion:{massKg:17978.6e3},modules:[],cls:{craft:true}},geometry:window.geo('at_at')});
YardEngineClient.request=(job)=>Promise.resolve(job==='fleet'?{design:window.D.gozanti,profile:{...YardFleetData.designs.gozanti.p,catalogOnly:false},stats:{},geometry:window.geo('gozanti',{trial:true})}:{clear:[]});YardEngineClient.post=()=>{};fleet.mode='design';trial.start='air';`);
const step=(sec,dt=1/20)=>{x.n=Math.round(sec/dt);run(`for(let i=0;i<window.n;i++){trialStep(${dt});spaceStep(${dt});}`);},mass=()=>run('C.motionMassKg(trial.p)/1000');
test('trial: two AT-ATs hang, are carried through a turn, are refused from high up, and are set down, stand and walk clear',async()=>{
 await run(`trialStart({design:window.D.gozanti,system:'tatooine'})`);assert.equal(run('trial.on'),true,x.said.join('|'));run('trialSlingField()');assert.equal(run('trialSlingCan()'),true);assert.ok(run('trialHudHTML()').includes('data-trial-cmd="sling"'));step(.5);
 const own=mass(),g0=run('trialPropulsionMotion().acc0');assert.ok(Math.abs(own-(C.motionMassKg(D.p)/1000-35957.2))<1,'with nothing on its clamps it weighs what the design does without the two AT-ATs it plans: '+own);
 const r=J(run(`trialSlingLoad(fleet.assets.get('at_at'))`));assert.equal(r.n,2);assert.ok(Math.abs(mass()-own-35957.2)<1);{const k=run('trialPropulsionMotion().acc0')/g0/(own/(own+35957.2));assert.ok(k>.92&&k<1.001,'the same engines move the greater mass, less the power that turning it takes: '+k);}
 const place=()=>J(run('trialSlingHeld().map(u=>trialApplyT(trial.R,tv.sub(spaceWorld(u),trial.P)))')),was=place();run('trial.rudder=2;trial.throttle=.2;');step(2.13);const now=place();for(let i=0;i<2;i++)near(now[i],was[i],1e-6,'each keeps its place under the turning ship, between the steps of the battle too');
 assert.match(run('trialSlingWhy(trialSlingHeld()[0])'),/高すぎます/);x.said.length=0;run('trialSlingDrop(true)');assert.equal(run('trialSlingHeld().length'),2,'refused');assert.match(x.said[0],/高すぎます/);
 run(`{const up=tv.norm(trial.P);trial.rudder=0;trial.throttle=0;trial.w=[0,0,0];trial.R=trialFrame(trialCol(trial.R,0),up);trial.P=tv.add(trial.P,up,-(trialOver(trial.P)-50));trial.V=tv.scale(up,-10);}`);step(6);
 const feet=run('Math.min(...trialSlingHeld().map(trialSlingHeight))');assert.ok(feet>0&&feet<run('TRIAL_SLING.drop'),'the ship stops with the feet over the ground: '+feet);
 run(`trial.V=tv.scale(trialCol(trial.R,0),40);`);assert.match(run('trialSlingWhy(trialSlingHeld()[0])'),/速すぎます/);run('trial.V=[0,0,0];trialSlingDrop(false);');assert.equal(run('trialSlingHeld().length'),1);assert.ok(Math.abs(mass()-own-17978.6)<1,'lighter by the one that is gone');
 step(3);const s=J(run('trial.battle.b.units.filter(u=>u.sling).map(u=>({state:u.sling.state,h:trialSlingHeight(u),hit:u.sling.hit}))'))[0];assert.ok(['stand','walk'].includes(s.state),s.state);assert.ok(Math.abs(s.h)<.4,'its feet are on the ground: '+s.h);assert.ok(Math.abs(s.hit-Math.sqrt(2*9.8*feet))<1.5,`it came down as things fall from there: ${s.hit}`);
 run('trialSlingDrop(true)');{let least=Infinity;for(let i=0;i<24;i++){step(1);const [p,q]=J(run('trial.battle.b.units.filter(u=>u.sling).map(u=>u.sling.P)'));least=Math.min(least,Math.hypot(...C.sub(p,q)));}assert.ok(least>27.4,'neither walks into the other: '+least);}const w=J(run('trial.battle.b.units.filter(u=>u.sling).map(u=>tv.len(tv.sub(u.sling.P,u.sling.from)))'));assert.equal(w.length,2);assert.ok(w.every(d=>d>5),'they walk clear: '+w);assert.ok(Math.abs(mass()-own)<1);
 assert.ok(run('spaceDrawUnits().filter(q=>q.key==="at_at").every(q=>q.links?.length>0)'),'drawn on their own moving legs');
 // it is set down, and walks, only where its own trial would have it stand (docs/walker-any-terrain-2026-12-26.md)
 const bar=floor=>run(`(()=>{const k=trial.battle.b.units.find(u=>u.sling?.walk).sling.walk,was=k.floor;let x0;k.floor=${floor};try{return trialSlingBar(k);}finally{k.floor=was;}})()`);
 assert.equal(bar('()=>[0,0]'),'');assert.match(bar('()=>[0,20]'),/水が深すぎます/);assert.match(bar('a=>{x0??=a;return [(a-x0)*2,(a-x0)*2];}'),/急すぎます/);
});
test('trial: a design whose lift was not made for the load refuses it, and says what to do',()=>{
 const r=J(run(`(()=>{const h=trial.battle.me,b=trialSlingBase.get(h);trialSlingBase.set(h,{...b,clamps:{...b.clamps,liftT:7e4}});const r=trialSlingLoad(fleet.assets.get('at_at'));trialSlingBase.set(h,b);return r;})()`));assert.equal(r.n,0);assert.match(r.why,/リパルサーリフトが支えられません.*想定搭載/);
 run('trialReset()');assert.equal(run('trial.p===trial.asset.p'),true,'a restart begins with the design as it is');run('trialStop()');
});
