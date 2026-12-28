// 2026-12-28 (user「シャトルの翼をたたむ機能が地上戦の降下で呼ばれていない」「内部に入るはずのビーグルも吊るされて描かれてる」; docs/ground-landing-wings-2026-12-28.md): the craft of a ground battle's landing as they are drawn
// (js/app.js gsLanders): wings that fold to land do so, the hull comes down on the ground and not on their tips, and what is held by the clamps of a design is where those clamps are, inside its walls or under them.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),trialOf=require('./helpers/walker-trial.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),flight=trialOf(root),{C,G,run,x,trial,view}=flight,app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),plain=v=>JSON.parse(JSON.stringify(v));
const cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return app.slice(i,j)+'\n';};
run(`var R=Rts,GD=Ground,gdUnitVisible=()=>true,fxCount={},voy={w:null},GV={sel:new Set(),speed:1,paused:false},innerWidth=1200,innerHeight=800,renderHealth={lost:false},renderRetryTimer=0;for(const [k,v] of Object.entries({DEATH:{most:10},VOY_BOLT:{empire:[1,2,3],rebel:[3,2,1],cis:[2,2,2],republic:[1,1,1],neutral:[0,0,0]},wreckForget(){},deathStep(){}}))globalThis[k]??=v;
 for(const n of ['fxGreat','fxBlast','fxHit','fxLight','fxPuff'])globalThis[n]=()=>{fxCount[n]=(fxCount[n]||0)+1;};`);
if(!run('typeof landRiseAt==="function"'))run(cut('function landRiseAt(','const trialFoilRise='));
run(cut('// The ground battle in 3D (2026-12-26','// v26 PLAN-007 ground combat').replace(/\/\/ =+\s*$/,''));
Object.assign(view,{gl:{},drawLand(){},land:null,setFigures(){},dropWorld(){},setPuffs(){},setShocks(){},renderScale:.8,fleetCache:new Map(),pruneFleet(){}});view.canvas.getBoundingClientRect=()=>({left:0,top:0,width:900,height:600});view.cam={target:[1,2,3],th:.4,ph:1.2,r:500,fov:.7};
Object.assign(run('SYSTEMS'),{endor:{key:'endor',planet:{kind:8,radius:flight.RADIUS},sun:[.8,.4,.4],floor:0}});
const near=(a,b,e,t)=>assert.ok(Math.abs(a-b)<=e,`${t||''}: ${a} ≠ ${b}`),AT=[1500,1700];
// A design as the scene has it, under a key that says nothing of what it is.
const made=new Map(),model=k=>{if(!made.has(k)){x.j=zlib.gunzipSync(fs.readFileSync(path.join(root,`data/examples/${k}/design.json.gz`))).toString();const design=run('Core.deserialize(JSON.parse(j))'),geometry=G.fleetGeometry(design);made.set(k,{key:'m:'+made.size,design,geometry,p:null,stats:null});}return made.get(k);};
// One landing craft on its way: at(t) → what is drawn of it, l: Core's own record.
function landing(k,{veh=0,o={},geometry=null}={}){
 const b=x.b=run(`(()=>{const land=gsLand(8,24);return GD.createBattle({seed:24,planet:{kind:8,name:'試験'},land,sides:[{faction:'empire',ai:false,role:'attack',forces:[{kind:'veh',key:'atat',n:${Math.max(1,veh)}},{kind:'inf',name:'歩兵中隊',troops:144}],air:{sorties:0},lift:null},{faction:'rebel',ai:true,role:'defend',forces:GD.garrison('rebel',2)}]});})()`);
 run('GD.start(b);gsOpen(b)');const gs=run('gs'),a={...model(k),...(geometry?{geometry}:{})},B=a.geometry.bounds,size=[B[3]-B[0],B[5]-B[2],B[4]-B[1]],u=b.units.find(q=>q.side===0&&q.kind===(veh?'veh':'inf'));gs.assets.set('mine',a);view.fleetCache.set(a.key,{bounds:B});
 const l={id:'l1',side:0,key:'x',ref:'mine',dims:size,at:[...AT],heading:-Math.PI/2,t0:b.time+1,t1:b.time+41,t2:b.time+49,t3:b.time+80,t4:b.time+110,lost:null,...(veh?{hung:true}:{}),cargo:[{u:u.id,m:veh||u.n,out:0}],...o};b.landers=[l];const g=run(`gsGround(${AT})`);
 const at=t=>{gs.time=t;x.put=run('gsPut');x.seen=[];const out=run('(()=>{gsPut=(k,p,f,up,S)=>{seen.push({k,p,S});};try{return gsLanders(.1);}finally{gsPut=put;}})()'),d=out.find(q=>q.id==='ll1');return {d,L:gs.landers.get('l1'),h:d&&C.len(gs.landers.get('l1').P)-flight.RADIUS-g/* its middle over the ground */,load:[...x.seen].map(q=>({h:C.len(q.p)-flight.RADIUS-g,at:plain(run(`gsMap([${q.p}])`)),H:q.S[1]}))};};
 return {b,l,a,u,g,gs,at,low:a.geometry.center[1]-B[1],rise:run('landRiseAt')(a.geometry.landRise?.y,1)};
}
const lowest=(q,h,out)=>h-q.low+run('landRiseAt')(q.a.geometry.landRise.y,1-out);// the lowest point over the ground, with the wings that far out

test('a shuttle comes with its wings out, has them folded when it sets down, and opens them once it is off the ground',()=>{
 const q=landing('lambda_shuttle'),{l}=q,F=q.a.geometry.foils.filter(f=>f.land),out=t=>{const d=q.at(t).d;assert.deepEqual(Object.keys(d.foils).map(Number).sort((a,b)=>a-b),plain(F.map(f=>f.id)).sort((a,b)=>a-b));const v=Object.values(d.foils);for(const w of v)near(w,v[0],1e-9,'together');return v[0];};assert.equal(F.length,2);
 assert.equal(out(l.t0),1);assert.equal(out(l.t1-15),1);assert.equal(out(l.t1),0);assert.equal(out(l.t2),0);assert.equal(out(l.t3),0);assert.equal(out(l.t4),1);
 let was=1;for(let t=l.t0;t<=l.t1;t+=.5){const v=out(t);assert.ok(v<=was+1e-9);was=v;}was=0;for(let t=l.t3;t<=l.t4;t+=.5){const v=out(t);assert.ok(v>=was-1e-9);was=v;}
 near(out(l.t1-3.5)-out(l.t1-2.5),1/F[0].T,1e-6,'as fast as its own actuator');run('gsClose()');
});
test('its hull stands on the ground, no tip of a wing touches the land on the way, and its ramp leads down to it',()=>{
 for(const k of ['lambda_shuttle','sentinel_lander']){const q=landing(k),{l}=q;assert.ok(q.rise>10,k+': its wings hang below it');for(let t=l.t0;t<=l.t4;t+=.25){const p=q.at(t);assert.ok(lowest(q,p.h,Object.values(p.d.foils)[0])>-.02,`${k} at ${t-l.t1}: ${lowest(q,p.h,Object.values(p.d.foils)[0])}`);}
  const on=q.at(l.t2);near(on.h,q.low-q.rise,.02,k);assert.ok(on.L.high<1.5,'the floor of the hold: '+on.L.high);x.L=on.L;near(run(`gsRampAt(L,1500,${1700-on.L.foot+.05})`),run(`gsGround(1500,${1700-on.L.foot})`),.3,'the foot of the ramp');assert.equal(on.d.foilShade,true);run('gsClose()');}
});
test('wings slower than the landing are folded in time all the same; those that open for battle, and craft without any, are left as they are',()=>{
 const g=model('lambda_shuttle').geometry,slow={...g,foils:g.foils.map(f=>({...f,T:300}))},q=landing('lambda_shuttle',{geometry:slow}),v=t=>Object.values(q.at(t).d.foils)[0];assert.ok(v(q.l.t0)>0&&v(q.l.t0)<.2,'it came with them nearly folded');assert.equal(v(q.l.t1),0);run('gsClose()');
 const s={...g,landRise:undefined,foils:g.foils.map(({land,...f})=>f)},r=landing('lambda_shuttle',{geometry:s}),d=r.at(r.l.t1);assert.ok(d.d.foils==null);near(d.h,r.low,.02,'it stands on its lowest point');run('gsClose()');
 // A ship that lands on its own legs is told by the same rule.
 x.l=q.l;x.g=g;const w=run('gsWings(l,g,()=>Infinity)');assert.deepEqual(Object.values(w(q.l.t0)),[1,1]);assert.deepEqual(Object.values(w(q.l.t1)),[0,0]);
});
test('a walker in a barge with walls about it is inside them on the way down; the barge lifts off it before it walks',()=>{
 const q=landing('theta_barge',{veh:1}),{l,a}=q,H=q.u.prof.dims[2],B=a.geometry.bounds,o=a.geometry.center,top=C.clampList(a.design)[0].at[1]-o[1];
 for(let t=l.t0+.5;t<l.t1;t+=1){const p=q.at(t),e=p.load[0];assert.equal(p.load.length,1);assert.ok(e.h-H/2>0,'its feet over the ground');}
 const on=q.at(l.t1-1e-6),e=on.load[0];near(e.h+H/2,on.h+top,.02,'its back against the clamp');const inside=(Math.min(e.h+H/2,on.h+B[4]-o[1])-Math.max(e.h-H/2,on.h+B[1]-o[1]))/H;assert.ok(inside>.9,'between its walls: '+inside);near(Math.hypot(e.at[0]-AT[0],e.at[1]-AT[1]),Math.abs(on.L.load[0].at[0]),.05,'under the clamp');
 near(on.h,q.low+Math.max(0,H/2-on.L.load[0].at[1]+.5-q.low),.02,'as low as its load lets it');assert.ok(on.h-q.low<2,'the barge is down, not a walker’s height up: '+(on.h-q.low));
 const off=q.at(l.t2);near(off.load[0].h+q.g-run(`gsGround(${off.load[0].at})`),H/2,.02,'it stands on the ground');assert.ok(off.h-q.low>H,'the barge is over it: '+(off.h-q.low));
 // It walks from where it stood.
 q.b.time=l.t2+1;q.gs.time=l.t2+1;l.cargo[0].out=1;q.u.landed=true;q.u.pos=[1500,1690];const car=q.u.line?.[0]||null;if(car){car.x=car.px=1500;car.y=car.py=1690;car.h=car.ph=l.heading;car.out=q.b.time;car.l=null;}q.gs.figs.delete(q.u.id);q.gs.cars.clear();run('gsCount()');const f=q.gs.figs.get(q.u.id).list[0],w=plain(run('gsLoadAt')(off.L,off.L.load[0]));near(f.x,w[0],.01);near(f.y,w[1],.01);assert.equal(f.from??null,null,'not out of a hold, down a ramp');assert.equal(q.at(l.t2+1.1).load.length,0,'it is no longer drawn with the barge');run('gsClose()');
});
test('a craft that holds its load outside shows it there: which it is, its clamps say and not its name',()=>{
 for(const k of ['zeta_carryall','laat_c_carrier']){const q=landing(k,{veh:1}),{l,a}=q;q.u.prof={...q.u.prof,dims:k==='zeta_carryall'?q.u.prof.dims:[22,12.9,10.2]};const H=q.u.prof.dims[2],on=q.at(l.t1-1e-6),e=on.load[0],hull=on.h-q.low;assert.ok(e.h-H/2>.4,'clear of the ground');assert.ok(hull-(e.h-H/2)>H*.5,`${k}: more than half of it is under the hull`);near(e.h+H/2,on.h+C.clampList(a.design)[0].at[1]-a.geometry.center[1],.02,'held by the clamp');run('gsClose()');}
});
test('two walkers hang from two clamps, each from its own',()=>{
 const q=landing('chi_dropship',{veh:2}),{l}=q,on=q.at(l.t1-1e-6),z=on.L.load.map(h=>h.at[2]);assert.equal(on.load.length,2);assert.ok(Math.abs(z[0]-z[1])>q.u.prof.dims[1],'side by side');for(const e of on.load)assert.ok(e.h-q.u.prof.dims[2]/2>.4);
 assert.equal(Object.values(on.d.foils).every(v=>v===0),true);for(let t=l.t1-12;t<l.t1;t+=.25){const p=q.at(t);assert.ok(lowest(q,p.h,Object.values(p.d.foils)[0])>-.02);}run('gsClose()');
});
test('legs and claws that come out as it lands are what it stands on',()=>{
 for(const [k,d] of [['sheathipede_shuttle',1],['droch_boarder',.3]]){const q=landing(k),on=q.at(q.l.t1);near(on.h,q.low+d,.05,k);assert.ok(Object.values(on.d.foils).every(v=>v===0));run('gsClose()');}
});
