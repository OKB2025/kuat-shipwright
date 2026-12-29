// 2026-12-28 (user「Cloudflareの登録ができた」, docs/online-rooms-2026-12-28.md) A fleet battle by turns on two devices (js/room.js): from the same fleets and the same two lists of orders both come to the same battle to the last figure,
// also when one of them has read the battle back from its text; what comes from the other device is data and nothing more.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),plain=v=>JSON.parse(JSON.stringify(v));
const files=['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/room.js'].map(f=>new vm.Script(read(f),{filename:f})),KEYS=['venator','munificent','providence','victory'];
const PREP=Object.fromEntries(KEYS.map(k=>[k,JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',k,'prepared.json.gz')))).profile]));
function device(seat,seconds=5){
 const x=vm.createContext({console:{...console,warn(){}},structuredClone,performance,navigator:{language:'ja-JP'}});for(const s of files)s.runInContext(x);const run=s=>vm.runInContext(s,x);x.PREP=PREP;x.seat_=seat;x.sec_=seconds;
 run(`var C=Core,R=Rts,D=YardFleetData.designs,air=(k,f)=>R.defaultAir(D[k].info,f,[]).slice(0,2),side=(n,f,l)=>({ctgs:[{name:n,tgs:l.map((s,i)=>({name:n+i,ships:s.map((k,j)=>({design:k,name:k+i+j,troops:400,air:air(k,f)}))}))}]});
  function made(){const w=R.createWorld({seed:11,region:'corellia',designs:Object.keys(PREP).map(k=>({key:k,name:k,p:PREP[k],info:D[k].info})),victory:{breakAt:.25,timeLimit:0},sides:[{faction:'republic',ai:false,start:2},{faction:'cis',ai:false,start:2}],fleets:[side('甲','republic',[['venator'],['victory']]),side('乙','cis',[['providence'],['munificent']])]});w.rand=RoomPlay.chance(77);w.duel=true;w.onHit=()=>{};return w;}
  var B=new RoomPlay.Battle(made(),seat_,sec_);B.listen();var mine=()=>[...B.w.groups.values()].filter(g=>g.side===0),foes=()=>[...B.w.units.values()].filter(u=>u.side===1&&R.alive(u));`);
 return {x,run,go(both,chunk=1,max=8){x.both_=both;run('B.run(both_)');for(let i=0;i<999&&!run('B.over');i++)run(`B.step(${chunk},${max})`);return plain(run('B.done()'));}};
}
const A=device(0),B=device(1);let text2;
const planA=()=>{A.run('B.plan()');A.run(`R.orderGroup(B.w,mine()[0].id,{type:'attack',target:foes()[0].id});R.orderUnit(B.w,mine()[1].units[0],{fire:false,power:'shields'})`);return plain(A.run('B.list'));};
const planB=()=>{B.run('B.plan()');B.run(`R.orderGroup(B.w,mine()[1].id,{type:'move',point:[1000,0,2000]});for(const g of B.w.wings.values())if(g.side===0)R.orderWing(B.w,g.id,{type:'strike',target:foes()[0].id})`);return plain(B.run('B.list'));};

test('two devices, each with its own screen: the same turns to the last figure, whatever the pace they run at',()=>{
 assert.equal(A.run('B.kept.hash'),B.run('B.kept.hash'),'the same battle at the start');assert.deepEqual(plain(A.run('RoomPlay.save(B.w).lost')),[]);
 for(let n=0;n<4;n++){const both=[planA(),planB()];assert.ok(both[0].length&&both[1].length);const a=A.go(both,.1,1),b=B.go(both,3,99);assert.equal(a.hash,b.hash,'turn '+n);assert.equal(a.n,n+1);assert.equal(a.text,b.text);if(n===1)text2=a.text;}
 assert.equal(A.run('B.w.time'),20);assert.ok(A.run('B.w.battles.size')>0);
});
test('orders given and thought better of leave no trace: only what is handed in counts',()=>{
 const was=A.run('B.kept.hash');planA();A.run(`B.w.groups.forEach(g=>R.splitGroup(B.w,g.id,g.units.slice(0,1)))`);A.run('B.still()');assert.equal(A.run('RoomPlay.save(B.w).hash'),was);
 A.run('B.plan()');const id=A.run('[...B.w.units.values()][0]');A.run('B.plan()');assert.equal(A.run('[...B.w.units.values()][0]'),id,'the screen goes on holding the same ships');A.run('B.still()');
});
test('a battle read back from its text goes on as the one that never stopped',()=>{
 const C=device(1);C.x.text_=text2;C.run('B.take(2,text_)');assert.equal(C.run('B.kept.text')===text2,true);assert.equal(C.run('B.w.time'),10);
 const E=device(0);E.x.text_=text2;E.run('B.take(2,text_)');const both=[[],[]],c=C.go(both),e=E.go(both);assert.equal(c.hash,e.hash);assert.equal(c.n,3);
});
test('the side a device sees is its own: 0 is the player, the enemy is only what he has found',()=>{
 A.run('B.plan()');B.run('B.plan()');assert.equal(A.run('B.w.sides[0].faction'),'republic');assert.equal(B.run('B.w.sides[0].faction'),'cis');assert.equal(B.run('B.w.sides[0].id'),0);assert.deepEqual(plain(B.run('foes().map(u=>u.design)')),['venator','victory']);
 const seen=plain(B.run(`[...B.w.battles.values()][0].log.filter(e=>e.sq&&e.side===1).map(e=>e.seen)`));assert.ok(seen.every(v=>v!=null),'the other side’s squadrons are told of as an enemy’s');A.run('B.still()');B.run('B.still()');assert.equal(B.run('RoomPlay.save(B.w).hash'),A.run('RoomPlay.save(B.w).hash'));
});
test('a player orders his own fleet only, and only between the turns',()=>{
 A.run('B.plan()');assert.equal(A.run('R.orderGroup(B.w,[...B.w.groups.values()].find(g=>g.side===1).id,{type:"hold"})'),false);assert.match(A.run('R.orderScuttle(B.w,foes()[0].id).why'),/命令できません/);assert.deepEqual(plain(A.run('B.list')),[]);
 A.run('B.run([[],[]])');assert.equal(A.run('R.orderGroup(B.w,mine()[0].id,{type:"hold"})'),false);assert.match(A.run('R.orderTractor(B.w,mine()[0].units[0],"release").why'),/ターンの始め/);A.run('B.still()');
 // the lists come from another person: orders for ships not his, calls that are none, things of another kind
 const evil=[['orderGroup',[A.run('mine()[0].id'),{type:'hold'}]],['constructor',['x']],['step',[1]],['__proto__',[]],['orderUnit',null],7,null,['orderGroup',[{}]],['orderWing',['nope',{type:'auto'}]]];
 const quiet=device(0),heard=device(0);quiet.run('B.run([[],[]])');heard.x.e_=evil;heard.run('B.run([[],e_])');assert.equal(heard.run('RoomPlay.save(B.w).hash'),quiet.run('RoomPlay.save(B.w).hash'));
});
test('a group split off by both at once: each list goes on with its own new group',()=>{
 const mk=s=>{const d=device(s);d.run('B.plan();B.w.groups.forEach(g=>{if(g.side===0)R.mergeGroups(B.w,mine()[0].id,g.id)});var h=R.splitGroup(B.w,mine()[0].id,[mine()[0].units[1]],"別働隊");R.orderGroup(B.w,h.id,{type:"course",hdg:1})');return d;},P=mk(0),Q=mk(1),both=[plain(P.run('B.list')),plain(Q.run('B.list'))];
 assert.equal(both[1].at(-2)[0],'splitGroup');for(const d of [P,Q])for(const l of [0,1]){d.x.both_=both;d.run('B.run(both_)');const got=plain(d.run(`(()=>{B.show(false);const r=[...B.w.groups.values()].filter(g=>g.name==='別働隊').map(g=>[g.side,g.order.type,g.units.length]);B.show();return r;})()`));assert.deepEqual(got.sort(),[[0,'course',1],[1,'course',1]]);}
 assert.equal(P.go(both).hash,Q.go(both).hash);
});
test('a list of orders nested without end stops nobody: it is passed over on both',()=>{
 A.run('B.plan()');const deep='['.repeat(60000)+']'.repeat(60000);A.x.deep_=deep;assert.equal(A.run(`RoomPlay.carryOut(B.w,0,[['orderGroup',[mine()[0].id,JSON.parse(deep_)]],['orderGroup',JSON.parse(deep_)]])`)<=1,true);A.run('B.still()');
});

test('a text that is no battle, one cut short, of ways that lead nowhere or with markup in it',()=>{
 const D=device(0),no=(t,why)=>{D.x.t_=t;assert.throws(()=>D.run('B.take(2,t_)'),why);assert.equal(D.run('B.w===B.base'),true);};
 no('',/JSON/);no(text2.slice(0,-9),/JSON/);no('{}',/format/);no('{"v":1,"xs":[],"nodes":[]}',/format/);no('{"v":1,"xs":[["designs","constructor"]],"nodes":[[0,{}]]}',/version/);no('{"v":1,"xs":[["craft","__proto__"]],"nodes":[[0,{}]]}',/version/);no('{"v":1,"xs":[],"nodes":[[0,{"a":[9,2]}]]}',/broken/);no('{"v":1,"xs":[],"nodes":[[4,"Function",[1]]]}',/broken/);no('{"v":1,"xs":[],"nodes":[[0,{"a":{"b":1}}]]}',/broken/);no('{"v":1,"xs":[],"nodes":[[0,{"__proto__":[0,2]}]]}',/broken|undefined|units/);
 D.x.t_=text2.replace(/venator00/g,'<img src=x>');D.run('B.take(2,t_)');assert.doesNotMatch(D.run('RoomPlay.save(B.w).text'),/</);assert.equal(D.run('({}).units'),undefined);
});
test('other battles are left as they were: the orders are the game’s own again, and a battle against the AI is not turned',()=>{
 const f=A.run('B.hush();R.orderGroup');A.run('B.listen()');assert.notEqual(A.run('R.orderGroup'),f);A.run('var v=made();v.sides[1].ai=true;R.orderGroup(v,[...v.groups.keys()][0],{type:"hold"})');assert.equal(A.run('[...v.groups.values()][0].order.type'),'hold');A.run('RoomPlay.hush()');assert.equal(A.run('R.orderGroup'),f);
});
