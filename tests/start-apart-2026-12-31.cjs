// 2026-12-31 (docs/start-apart-2026-12-31.md) Two fleets that begin in one system stand across from each other, whatever their factions: a battle room of one faction against itself began with both in the very same place and was over in 4 s.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),plain=v=>JSON.parse(JSON.stringify(v)),app=read('js/app.js');
const x=vm.createContext({console:{...console,warn(){}},structuredClone,performance,navigator:{language:'ja-JP'}});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(read(f),x,{filename:f});
x.PREP=Object.fromEntries(['victory','venator'].map(k=>[k,JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',k,'prepared.json.gz')))).profile]));
const run=s=>vm.runInContext(s,x);
run(`var R=Rts,D=YardFleetData.designs,des=Object.keys(PREP).map(k=>({key:k,name:k,p:PREP[k],info:D[k].info})),fleet=(n,l,deploy)=>({ctgs:[{name:n,tgs:l.map((s,i)=>({name:n+i,...(deploy?{deploy}:{}),ships:s.map((k,j)=>({design:k,name:k+i+j}))}))}]}),
 made=(o)=>{const l=R.makeSector(o.region,o.seed).routes[0].nodes,st=l[l.length>>1];return R.createWorld({seed:o.seed,region:o.region,designs:des,sides:[0,1].map(i=>({faction:o.f[i],ai:false,...(o.apart?{}:{start:st})})),fleets:[fleet('甲',o.a||[['victory']],o.deploy?.[0]),fleet('乙',o.b||o.a||[['victory']],o.deploy?.[1])]});},
 of=(w,i)=>[...w.units.values()].filter(u=>u.side===i),mid=l=>[0,1,2].map(k=>l.reduce((n,u)=>n+u.pos[k],0)/l.length),
 // the nearest two ships of the two sides, and how each side's bows point to the other (1: straight at it)
 look=w=>{const a=of(w,0),b=of(w,1),p=mid(a),q=mid(b),d=Math.hypot(q[0]-p[0],q[2]-p[2])||1,to=[(q[0]-p[0])/d,(q[2]-p[2])/d];return {near:Math.min(...a.flatMap(u=>b.map(v=>Math.hypot(...u.pos.map((c,i)=>c-v.pos[i]))))),bows:Math.min(...a.map(u=>Math.cos(u.yaw)*to[0]+Math.sin(u.yaw)*to[1]),...b.map(u=>-Math.cos(u.yaw)*to[0]-Math.sin(u.yaw)*to[1]))};};`);
const FACTIONS=['empire','republic','cis','rebel'];

test('every two factions in every area, begun in one system: at least 40 km between them, bows to each other',()=>{
 const l=plain(run(`(()=>{const out=[];let seed=77;for(const region of Object.keys(R.REGIONS))for(const a of ${JSON.stringify(FACTIONS)})for(const b of ${JSON.stringify(FACTIONS)}){const q=look(made({region,seed:seed++,f:[a,b]}));out.push([region,a,b,q.near,q.bows]);}return out;})()`));
 assert.ok(l.length>=1000,String(l.length));assert.deepEqual(l.filter(q=>q[3]<40000),[],'too near');assert.deepEqual(l.filter(q=>q[4]<.7),[],'bows elsewhere');
});
test('with several groups a side, and with two like fleets as with two unlike',()=>{
 for(const f of [['empire','empire'],['empire','republic'],['republic','cis']])for(const b of [null,[['venator','victory']]])for(let seed=1;seed<6;seed++){x.o_={region:'coruscant',seed,f,a:[['victory','victory'],['venator'],['victory']],b};const q=run('look(made(o_))');assert.ok(q.near>30000,`${f} ${seed} ${q.near}`);}
});
test('two that come from different ways stay where they stood, and so does a side begun elsewhere or facing where its player said',()=>{
 const at=(o,i)=>{x.o_=o;return plain(run(`mid(of(made(o_),${i}))`));};
 const o={region:'corellia',seed:5,f:['empire','rebel']},p=at(o,0),q=at(o,1);assert.ok(p[0]*q[0]+p[2]*q[2]<0);assert.ok(Math.abs(p[0]+q[0])>1||Math.abs(p[2]+q[2])>1,'its own way, not the mirror of the other’s');
 const h={...o,f:['empire','empire'],deploy:[{heading:90},{heading:90}]};const s=at(h,0),t=at(h,1);assert.ok(Math.hypot(...s.map((v,i)=>v-t[i]))<300,'a heading that was chosen is kept');
 x.o_={region:'corellia',seed:5,f:['empire','empire'],apart:true};assert.notEqual(run('(()=>{const w=made(o_);return of(w,0)[0].sys===of(w,1)[0].sys;})()'),true);
});
test('a battle room: two like fleets of one faction are 120 km apart, bows to each other',()=>{
 const i=app.indexOf('function roomApart(w) {');assert.ok(i>0);run(app.slice(i,app.indexOf('\n}',i)+2)+';var ROOM_STAND='+/ROOM_STAND = (\d+)/.exec(app)[1]);
 for(const f of FACTIONS)for(let seed=1;seed<9;seed++){x.o_={region:'kuat',seed,f:[f,f],a:[['victory','victory'],['venator']]};const d=run(`(()=>{const w=made(o_);roomApart(w);const p=mid(of(w,0)),q=mid(of(w,1));return [Math.hypot(q[0]-p[0],q[2]-p[2]),look(w).bows];})()`);assert.ok(Math.abs(d[0]-120000)<1&&d[1]>.7,`${f} ${seed} ${d}`);}
});
// Both devices work out the start by themselves. A page from before this says nothing of its rules in the fleet it sends: then the newer page starts the battle as that one does.
test('a room under way, or whose other player has an older page open, starts by the older rule on both; two new ones by the new',async()=>{
 const i=app.indexOf('const ROOM_RULES = '),j=app.indexOf('function roomApart(w) {'),end=app.indexOf('\n}',j)+2;assert.ok(i>0&&j>i);const y=vm.createContext({console:{...console,warn(){}},structuredClone,performance,navigator:{language:'ja-JP'}});
 for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/room.js'])vm.runInContext(read(f),y,{filename:f});y.PREP=x.PREP;const go=s=>vm.runInContext(s,y);
 go(`var ROOM_STAND=${/ROOM_STAND = (\d+)/.exec(app)[1]},room={},RoomError=Error,D=YardFleetData.designs,des=Object.keys(PREP).map(k=>({key:k,base:k,name:k,src:'example',p:PREP[k],info:D[k].info})),C={EXAMPLE_DOCTRINES:{},cleanDoctrine:d=>d},voy={designs:new Map(des.map(d=>[d.key,d]))},voyEnsureExamples=()=>{},voyExampleKey=k=>!!PREP[k],voyProfileKeys=()=>[],voyConvoyProfileKeys=()=>[],voyProfilesStale=()=>false,voyShipDesign=null,unpackCapped=async t=>t,fleetHash=()=>'',
  R={...Rts,setCraftDuty(){},setVehicleDuty(){},challengeHead:t=>({data:t}),challengeDesigns:()=>[],challengeIn:raw=>({faction:raw.f,ai:{},formations:[],fleet:Rts.normalizeFleet({ctgs:[{name:'甲',tgs:[{name:'甲1',ships:[{key:'victory',name:'甲'}]}]}]})})};`+app.slice(i,end));
 const texts=(f,rules)=>rules.map(n=>JSON.stringify({v:1,file:JSON.stringify({f}),region:'kuat',...(n==null?{}:{rules:n})})),start=async(f,rules)=>{y.t_=texts(f,rules);return plain(await go(`roomWorld(t_,'LYFSSX3BUXSN').then(w=>{const l=[0,1].map(s=>[...w.units.values()].find(u=>u.side===s));return [RoomPlay.save(w).hash,l.map(u=>u.yaw)];})`));};
 for(const f of ['empire','cis']){
  const old=await start(f,[null,null]),now=await start(f,[2,2]);assert.ok(Math.cos(old[1][0]-old[1][1])>.99,'as before: both face one way');assert.ok(Math.cos(now[1][0]-now[1][1])<-.99,'face to face');
  for(const r of [[null,2],[2,null],[1,2],[2,'9'],[2,-1]])assert.deepEqual(await start(f,r),old,JSON.stringify(r));assert.deepEqual(await start(f,[2,7]),now,'a page newer than this one comes down to it');
 }
 assert.match(app,/JSON\.stringify\(\{v: 1, file: x\.text, doctrine, region: s\.region,[^)]*rules: ROOM_RULES/,'every fleet sent says it');
});
