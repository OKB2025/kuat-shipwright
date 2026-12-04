// X-3 one blow per pair (physics review 2026-12-04, point 1): every collision blow (C.hullImpact) on the two ships in the 2 s after the
// emergency stop, in the trial (js/app.js trialEmergencyDeparture → C.fleetTick ×8, the flown ship's push applied as spaceBump does) and in
// the fleet game (Rts orderJump → emergencyDepartureStop → R.tick ×8). hullImpact is wrapped in memory only (the source read by this
// probe), the repo files are not changed. Run: node docs/benchmarks/judgments-2026-12-04/x3-blow-probe.cjs <repo root> > out.json (writes the stripped test harness to a temp folder)
const fs=require('fs'),path=require('path'),vm=require('vm');const root=path.resolve(process.argv[2]||'.');process.env.KS_TEST_ROOT=root;
const read0=fs.readFileSync;fs.readFileSync=function(p,...a){let s=read0.call(fs,p,...a);if(typeof s==='string'&&/js[\\/]core\.js$/.test(String(p))){const k='function hullImpact(inc,u,other,c){';if(!s.includes(k))throw new Error('hullImpact not found');
 s=s.replace(k,'function hullImpact(inc,u,other,c){const __t=hullImpact__0(inc,u,other,c);if(__t>0)(globalThis.__blows||(globalThis.__blows=[])).push({id:u.id,by:other.id,tt:__t,vn:c.vn,hyper:!!c.hyper});return __t;}\nfunction hullImpact__0(inc,u,other,c){');}return s;};
let src=read0(path.join(root,'tests/trial-jump-bar.cjs'),'utf8').replace(/^test\([\s\S]*?^\}\);$/gm,'').replace("{test}=require('node:test')","test=()=>{}");
src+=`
module.exports.trial=function(yawDeg,elevDeg){
 const {run,C}=departure(),e=elevDeg*Math.PI/180,d=[Math.cos(e),Math.sin(e),0];
 run(\`{me=Object.assign(ship('me',0),{manual:true,pos:[0,0,0],velocity:\${JSON.stringify(d.map(x=>x*100))}});trial.P=[0,0,0];trial.V=me.velocity.slice();trial.R=[1,0,0,0,1,0,0,0,1];trial.escorts=[];
  const foe=Object.assign(ship('foe',1),{pos:\${JSON.stringify(d.map(x=>x*3e6))},velocity:[0,0,0],yaw:\${yawDeg*Math.PI/180}});
  trial.battle={b:{units:[foe,me],time:0},me,O:[0,0,0],E:[1,0,0,0,1,0,0,0,1],acc:0};const dir=\${JSON.stringify(d)},j=trial.jump={phase:'enter',t:.5,dir,burst:Core.hyperspaceBurstStart(trial.V,dir,1e6),burstFrom:[0,0,0]};me.hyperBurst=j.burst;j.block=trialDepartureBlock(dir);trial.P=\${JSON.stringify(d.map(x=>x*1e6))};}\`);
 const lat=run('trial.jump.block.foes.get("me").lat');run('globalThis.__blows=[];trialEmergencyDeparture(trial.jump)');const atStop=run('__blows.length');
 run(\`var bb=Object.assign(trial.battle.b,Core.fleetBattle(trial.battle.b.units,false));for(let i=0;i<8;i++){Core.fleetTick(bb,SPACE_RULES.step,{rules:SPACE_RULES,radial:true,gravity:false});
  if(me.bump){me.pos=Core.add(me.pos,me.bump.dp);me.velocity=Core.add(me.velocity,me.bump.dv);me.bump=null;}/* spaceBump */me.pos=Core.add(me.pos,Core.mul(me.velocity,SPACE_RULES.step))/* the flown ship flies on */;}\`);
 return {lat,blowsAtStop:atStop,blows:run('__blows'),bumps:run('bb.bumps'),dmg:run('SPACE_RULES.damage')};
};`;
const tmp=path.join(fs.mkdtempSync(path.join(require('os').tmpdir(),'x3-blow-')),'_trial-harness.cjs');fs.writeFileSync(tmp,src.replace("const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..'))","const root="+JSON.stringify(root)));
const T=require(tmp);
// The fleet game: tests/hyperspace-space-rules.cjs's world, the foe 3,000 km along the jump line, turned yawDeg off it; neither fires.
function rts(yawDeg){
 const cx=vm.createContext({console:{log(){},warn(){},error:console.error}});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
 const {C,R}=vm.runInContext('({C:Core,R:Rts})',cx),copy=x=>JSON.parse(JSON.stringify(x)),P=copy(vm.runInContext('YardFleetData.designs.cr90.p',cx)),INFO=copy(vm.runInContext('YardFleetData.designs.cr90.info',cx));
 const w=R.createWorld({region:'kuat',seed:5,sensors:false,designs:[{key:'a',name:'A',p:copy(P),info:copy(INFO)}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'a',air:[],ground:[],troops:0}],[{design:'a',air:[],ground:[],troops:0}]]});
 const [u,e]=[...w.units.values()],g=[...w.groups.values()].find(q=>q.units.includes(u.id)),h=[...w.groups.values()].find(q=>q.units.includes(e.id)),home=w.sector.systems.findIndex(s=>s.gal==='kuat');
 const put=(g,u,sys,pos)=>{g.sys=sys;g.transit=null;g.inbound=null;g.order={type:'hold'};Object.assign(u,{sys,pos,velocity:[0,0,0],warp:null,jump:null});};
 const other=w.sector.systems[home].links.map(i=>w.sector.edges[i]).map(q=>q.a===home?q.b:q.a)[0],a=w.sector.systems[home].pos,b=w.sector.systems[other].pos,v=C.norm([b[0]-a[0],0,b[1]-a[1]]);
 put(g,u,home,[0,0,0]);u.yaw=Math.atan2(v[2],v[0]);put(h,e,home,[v[0]*3e6,0,v[2]*3e6]);e.yaw=u.yaw+yawDeg*Math.PI/180;h.order={type:'hold',fire:false};g.order={type:'hold',fire:false};
 if(!R.orderJump(w,g.id,other).ok)throw new Error('no jump');let stopped=false;for(let i=0;i<4*900&&!stopped;i++){vm.runInContext('globalThis.__blows=[]',cx);R.tick(w,.25);stopped=u.emergencyStop!=null;}
 const atStop=vm.runInContext('__blows.length',cx);for(let i=0;i<8;i++)R.tick(w,.25);
 return {stopped,blowsAtStop:atStop,blows:vm.runInContext('__blows',cx).map(x=>({...x,id:x.id===u.id?'me':x.id===e.id?'foe':x.id,by:x.by===u.id?'me':x.by===e.id?'foe':x.by})),dmg:R.RULES?.damage};
}
const sum=(bl,id)=>bl.filter(x=>x.id===id).reduce((a,x)=>a+x.tt,0),n=(bl,id)=>bl.filter(x=>x.id===id).length;
const out=[];for(const yaw of [0,45,90]){const r=rts(yaw);for(const elev of [0,30,-30]){const t=T.trial(yaw,elev);
 out.push({foeYawDeg:yaw,jumpElevDeg:elev,trial:{lat:t.lat,blowsGivenAtStop:t.blowsAtStop,blows:t.blows.map(x=>({id:x.id,vn:+x.vn.toFixed(2),hyper:x.hyper,tt:x.tt})),meTT:sum(t.blows,'me'),foeTT:sum(t.blows,'foe'),meBlows:n(t.blows,'me'),foeBlows:n(t.blows,'foe')},
  rts:elev===0?{stopped:r.stopped,blows:r.blows.map(x=>({id:x.id,vn:+x.vn.toFixed(2),hyper:x.hyper,tt:x.tt})),meTT:sum(r.blows,'me'),foeTT:sum(r.blows,'foe'),meBlows:n(r.blows,'me'),foeBlows:n(r.blows,'foe')}:'(the fleet game\'s lines are level: not run)'});}}
console.log(JSON.stringify(out,null,1));
