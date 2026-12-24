// 2026-12-23 #198 On the strategic map a run over a ship is over at .45 of her length from her centre, and there a craft lets its bombs go, if they reach her: 4.8 km, measured to her
// centre. Over a ship of more than 10.7 km the run was over before they did, and every bomb stayed aboard, run after run. The reach is measured to her hull now, as that of guns
// (C.fleetFireDistance), and a run with bombs goes on until they reach it: the centre of a star destroyer lies above her deck, so that the way to it meets no hull before.
// Run: node --test tests/map-bombs-long-ship-2026-12-23.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),B=require('./helpers/bundled-craft.cjs');
const {C,R,data}=require(path.join(fs.realpathSync(root+'/scripts'),'update-ship-examples.cjs')).loadRuntime(root),D=data.designs,plain=x=>JSON.parse(JSON.stringify(x)),N=4;
/* the bundled Imperial I, made len metres long */
function imperial(len){const p=plain(D.imperial.p),k=len/p.len;p.len=len;p.width*=k;p.height*=k;p.hf.s=p.hf.s.map(v=>v*k);return p;}
/* a map of her outer surface as the page has for every ship it draws (here from the heights stored in her profile, a box a cell) */
function surface(p){const s=C.hullShape(p),T=[],dx=2*s.hx/s.nx,dz=2*s.hz/s.nz;
 for(let i=0;i<s.nx;i++)for(let j=0;j<s.nz;j++){const k=i*s.nz+j,t=s.top[k],b=s.bot[k];if(!(t>=b))continue;const x=-s.hx+i*dx,z=-s.hz+j*dz,v=[b,t].flatMap(y=>[[x,y,z],[x+dx,y,z],[x+dx,y,z+dz],[x,y,z+dz]]);for(const q of [[0,1,2,3],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]])for(const w of [0,1,2,0,2,3])T.push(...v[q[w]]);}
 return C.hullRadialMap(Float32Array.from(T),[0,0,0],p.len);}
/* four TIE bombers (two torpedoes and four bombs a run each) before their first run on a ship that lies still; what they have let go after two runs. mapped: the ship has a map of her surface */
function strike(len,{mapped=false,approach='bow',formation=false}={}){
 const max=R.RULES.airFightMax;if(formation)R.RULES.airFightMax=0;/* the squadron stays one formation (squadRelease), as when more craft fight than are flown one by one */
 try{const w=R.createWorld({mode:'test',sensors:false,region:'kuat',seed:13,designs:[{key:'home',name:'home',p:plain(D.venator.p)},{key:'his',name:'his',p:imperial(len)}],sides:[{faction:'empire',ai:false},{faction:'rebel',ai:false}],fleets:[[{design:'home',air:[{craft:B.tie_sa,n:N}]}],[{design:'his',air:[]}]]});
  const us=[...w.units.values()],home=us.find(u=>u.side===0),t=us.find(u=>u.side===1),wing=[...w.wings.values()].find(x=>x.side===0),s=w.squads.get(wing.squads[0]);C.setHullRadial(t.key,mapped?surface(t.p):null);
  t.sys=home.sys;w.groups.get(t.group).sys=home.sys;t.pos=[0,0,0];home.pos=[-60000,0,-40000];for(const u of [home,t]){u.yaw=0;u.manual=true;u.velocity=[0,0,0];u.warp=null;u.jump=null;u.out=false;R.orderUnit(w,u.id,{type:'hold'});}
  R.orderWing(w,wing.id,{type:'strike',target:t.id,approach});wing.phase='go';Object.assign(s,{state:'out',ops:null,n:N,n0:N,slots:[0,1,2,3],t:0,runs:0,ran:false,fired:false,laserGas:null,lifeSupport:null,launched:w.time});
  const ap=R.APPROACH[approach],far=12000+len*.6;s.pos=ap.map(x=>x*far);s.h=C.norm(C.mul(ap,-1));s.vel=C.mul(s.h,R.CRAFT[B.tie_sa].speed);
  const bombs=new Map();let one=false;const step=()=>{R.tick(w,.25);if(s.ind)one=true;for(const m of w.missiles)if(m.bomb&&!bombs.has(m.id))bombs.set(m.id,{m,from:C.len(m.pos),hull:C.fleetFireDistance(m,t)});};
  while(w.time<200&&(s.runs||0)<2&&s.state==='out')step();for(let i=0;i<40;i++)step();
  const L=[...bombs.values()];return {runs:s.runs,one,left:s.ammo[s.ldg.findIndex(x=>x.bomb)],n:L.reduce((k,x)=>k+x.m.n0,0),let:L.length,struck:L.filter(x=>x.m.life>0&&!(x.m.n>0)).length,from:Math.max(0,...L.map(x=>x.from)),hull:Math.max(0,...L.map(x=>x.hull))};
 }finally{R.RULES.airFightMax=max;}
}
const all=(r,name)=>{assert.equal(r.runs,2,name+': the case itself, two runs');assert.equal(r.left,0,name+': no bomb is left aboard after them, '+JSON.stringify(r));assert.ok(r.let>=2&&r.struck===r.let,name+': all let go strike, '+JSON.stringify(r));assert.ok(r.hull<=4650,name+': from within their reach of the hull, '+JSON.stringify(r));};

test('bombers drop their bombs on a ship of 12 and of 19 km, craft by craft and as one formation',()=>{
 for(const len of [12000,19000]){const r=strike(len);assert.ok(r.one,'the case itself: they fly their run one by one');all(r,len+' m');}
 const f=strike(19000,{formation:true});assert.ok(!f.one,'the case itself: they stay one formation');all(f,'19000 m, one formation');
});

test('and on one whose centre lies above her deck, as that of a star destroyer: the run goes on until the bombs reach her',()=>{
 for(const len of [12000,19000]){const r=strike(len,{mapped:true});all(r,len+' m');assert.ok(r.from<=4800,'from her centre '+r.from);}
 all(strike(19000,{mapped:true,formation:true}),'19000 m, one formation');
});

test('over a ship of the usual size a run ends where it did, and the bombs go there',()=>{
 const r=strike(1600,{mapped:true});all(r,'1600 m');assert.ok(r.from<900,'as they come within 900 m of her centre: '+r.from.toFixed(0)+' m');
});
