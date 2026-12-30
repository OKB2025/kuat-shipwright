// 2026-12-28 (docs/online-rooms-2026-12-28.md) The rooms' section of js/app.js with a server, a battle and a page of its own making: what the section does when a line drops, a friend gives up in the middle of a turn,
// or the player goes elsewhere while something is under way. (The battle itself: tests/online-rooms-2026-12-28.cjs; the server: server/online-rooms/try.mjs.)
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),a=app.indexOf('// ---------- 2026-12-28 対戦部屋'),b=app.indexOf('// ---------- the clock and the main loop',a),section=app.slice(a,b);
assert.ok(a>0&&b>a);const CODE='ABCDEFGHJKLM',OTHER='MNPQRSTUVWXY',KEY='a'.repeat(48),rest=(ms=0)=>new Promise(f=>setTimeout(f,ms)),plain=v=>JSON.parse(JSON.stringify(v));
// One room on a server that keeps what it is given. down: the requests that fail as on a dropped line.
function server(){
 const s={t:0,orders:[null,null],states:{},last:null,result:null,clock:1,log:[],down:null,hold:null,
  view(seat){return {seat,cfg:{turn:10,wait:24},friend:true,fleets:[true,true],t:s.t,mine:!!s.orders[seat],theirs:!!s.orders[1-seat],ready:!!s.orders[0]&&!!s.orders[1],has:Object.keys(s.states).map(Number),last:s.last,result:s.result,miss:[0,0],skipAt:null,now:++s.clock};},
  async ask(seat,how,p,body,h={}){s.log.push(how+' '+p);if(s.hold)await s.hold;const [q,n]=p.split('/').filter(Boolean),ok=o=>({status:200,o}),no=(status,why)=>({status,o:{why}});if(s.down?.(how,q))return null;
   if(!q&&how==='GET')return ok(s.view(seat));if(q==='fleet')return ok('{}');
   if(q==='orders'&&how==='PUT'){s.orders[seat]=body;return ok(s.view(seat));}if(q==='orders'&&how==='GET')return ok(`[${s.played?.[n]||s.orders}]`);
   if(q==='state'&&how==='PUT'){if(s.last?.t===+n)return ok({first:false,same:s.last.hash===h['x-hash'],room:s.view(seat)});if(+n!==s.t+1||s.result)return no(409,'turn');(s.played||={})[s.t]=`${s.orders}`;s.states[n]=body;s.last={t:+n,by:seat,hash:h['x-hash']};s.t=+n;s.orders=[null,null];return ok({first:true,same:true,room:s.view(seat)});}
   if(q==='state')return ok(s.states[n]);if(q==='leave'){s.result={winner:1-seat,why:'left'};return ok(s.view(seat));}return no(404,'path');}};
 return s;
}
function device(rooms,seat=0){
 const el=()=>({hidden:true,innerHTML:'',dataset:{},classList:{toggle(){},add(){},remove(){}},appendChild(){},querySelector:()=>null,addEventListener(){}}),els={},said=[],store={};
 const x=vm.createContext({console:{log(){},warn(){},error(){}},setTimeout,clearTimeout,setInterval(){},AbortController,performance,location:{origin:'http://x',pathname:'/',hash:'',search:''},history:{replaceState(){}},navigator:{},
  document:{getElementById:i=>els[i]||null,createElement:el,body:el(),activeElement:null,addEventListener(){},querySelector:()=>null,hidden:false},addEventListener(){},
  LS:{get:k=>store[k]??null,set(k,v){store[k]=v;return true;}},esc:t=>String(t),$:()=>({appendChild(e){if(e.id)els[e.id]=e;}}),toast:t=>said.push(t),R:{FACTIONS:{empire:{name:'E'}},REGIONS:{}},C:{clamp:(v,l,h)=>Math.min(h,Math.max(l,v))},VOY_SIM_MS:14,voyOnHit(){},
  voy:{w:null,speed:0,lastSpeed:1,open:true,screen:'setup',setup:null,sel:{},ops:{},tac:{}},voyDoctrineApply(){x.duties=(x.duties||0)+1;},voyStop3D(){},voyOver3D(){},voyOpen(){},voyShow(){},voyRenderHud(){},voyRenderSide(){},voy3D:()=>false,voyCan3D:()=>false,
  pack:async t=>JSON.stringify(t),unpackCapped:async t=>t,fetch:async(url,o)=>{const m=/\/rooms\/([A-Z0-9]{12})(.*)$/.exec(url),r=await rooms[m[1]].ask(seat,o.method,m[2],o.body,o.headers);if(!r)throw new Error('down');return {ok:r.status<400,status:r.status,json:async()=>typeof r.o==='string'?JSON.parse(r.o):r.o,text:async()=>typeof r.o==='string'?r.o:JSON.stringify(r.o)};},WebSocket:class{close(){}}});
 x.window=x;x.__ksRooms='http://srv';vm.runInContext(section,x);const run=s=>vm.runInContext(s,x);
 // A battle that writes down what was carried out: its state is the list of all of it.
 run(`var ran=0,RoomPlay={SET:'set',NOW:'now',hash:t=>'h'+t,Battle:class{constructor(w,seat,s){Object.assign(this,{w,seat,seconds:s,n:0,mode:'still',list:[]});this.kept={text:'S',hash:'hS'};}take(n,t){this.w={ctgs:new Map(),events:[],time:n*this.seconds,did:t};this.kept={text:t,hash:'h'+t};this.n=n;this.mode='still';return this.w;}still(){this.mode='still';this.w.did=this.kept.text;}show(){}plan(l=[]){this.still();this.mode='plan';this.list=l.slice();}run(l){ran++;this.still();this.w.did+='|'+l.map(q=>q.join('+')).join('/');this.mode='run';this.end=(this.n+1)*this.seconds;}get over(){return this.mode==='run'&&this.w.time>=this.end;}step(dt){this.w.time=this.end;return 1;}done(){this.kept={text:this.w.did,hash:'h'+this.w.did};this.n++;this.mode='still';return {n:this.n,text:this.kept.text,hash:this.kept.hash,result:null};}listen(){}hush(){}}};
  roomWorld=async()=>{if(typeof slow!=='undefined')await slow;return {ctgs:new Map(),events:[],time:0,did:'S'};};`);
 return {x,run,said,open:async(c=CODE)=>{x.r_={code:c,key:KEY,seat,seen:0};await run('roomOpen(r_)');await rest(5);},play:async()=>{await run(`roomPress('play')`);await rest(10);},tick:async()=>{run('if(room.game){voy.speed=1;roomSim(.1,1);}');await rest(10);},st:()=>plain(run(`({play:!!room.play,busy:room.busy,err:room.err,n:room.game?.b.n,mode:room.game?.b.mode,did:room.game?.b.w.did,ran,speed:voy.speed,shown:!!voy.w,t:room.view?.t,code:room.cur?.code})`))};
}
const begun=async(s=server())=>{const d=device({[CODE]:s,[OTHER]:server()});await d.open();await d.play();return {s,d};};

test('a turn: orders in, both carried out once, the next one opens; a turn opened with both orders in runs at once',async()=>{
 const {s,d}=await begun();assert.equal(d.st().mode,'plan');d.run(`room.game.b.list=['a']`);d.run('roomSend()');await rest(10);s.orders[1]='["b"]';d.x.v_=s.view(0);d.run('roomTake(v_)');await rest(10);
 assert.deepEqual([d.st().mode,d.st().speed],['run',1]);await d.tick();const e=d.st();assert.deepEqual([e.n,e.t,e.mode,e.did,e.ran],[1,1,'plan','S|a/b',1]);
 const s2=server();s2.orders=['["a"]','["b"]'];const q=await begun(s2);assert.deepEqual([q.d.st().mode,q.d.st().speed],['run',1],'it does not open standing still');
});
test('the line drops as the turn is handed in: handed in again, and never carried out twice',async()=>{
 const {s,d}=await begun();s.orders=['["a"]','["b"]'];d.x.v_=s.view(0);d.run('roomTake(v_)');await rest(10);s.down=(how,q)=>how==='PUT'&&q==='state';await d.tick();let e=d.st();assert.equal(e.n,1);assert.equal(e.t,0);assert.match(e.err,/接続できません/);
 d.x.v_={...s.view(0)};d.run('roomTake(v_)');await rest(10);assert.equal(d.st().ran,1);s.down=null;await d.run(`roomPress('retry')`);await rest(20);e=d.st();assert.deepEqual([e.n,e.t,e.mode,e.ran,e.err],[1,1,'plan',1,'']);assert.equal(s.states[1],'"S|a/b"');
});
test('the friend gives up while the turn runs: it ends once, and stays ended',async()=>{
 const {s,d}=await begun();s.orders=['["a"]','["b"]'];d.x.v_=s.view(0);d.run('roomTake(v_)');await rest(10);s.result={winner:0,why:'left'};d.x.v_=s.view(0);d.run('roomTake(v_)');await d.tick();await rest(60);const e=d.st(),n=s.log.length;assert.deepEqual([e.ran,e.mode],[1,'still']);await rest(60);assert.equal(s.log.length,n,'it asks for nothing more');
 // …and when the answer to the hand-in is what tells of it
 const q=await begun();q.s.orders=['["a"]','["b"]'];q.d.x.v_=q.s.view(0);q.d.run('roomTake(v_)');await rest(10);q.s.result={winner:0,why:'left'};await q.d.tick();await rest(40);assert.deepEqual([q.d.st().ran,q.d.st().mode,q.d.st().err],[1,'still','']);
});
test('the player leaves the battlefield: the friend’s move does not take the screen, and another room does not start by itself',async()=>{
 const {s,d}=await begun();d.run('roomLeaveBattle()');s.orders=['["a"]','["b"]'];d.x.v_=s.view(0);d.run('roomTake(v_)');await rest(20);assert.deepEqual([d.st().shown,d.st().mode],[false,undefined]);await d.open(OTHER);await rest(20);assert.deepEqual([d.st().code,d.st().play,d.st().shown],[OTHER,false,false]);
});
test('another room is opened while the battlefield is made ready: the buttons work, and the duties of the craft are the player’s again',async()=>{
 const d=device({[CODE]:server(),[OTHER]:server()});await d.open();let go;d.x.slow=new Promise(f=>{go=f;});await d.play();assert.match(d.st().busy,/戦場/);await d.open(OTHER);assert.equal(d.st().busy,'');go();await rest(20);const e=d.st();assert.deepEqual([e.busy,e.shown,e.code],['',false,OTHER]);assert.ok(d.x.duties>0);await d.play();assert.equal(d.st().mode,'plan');
});
test('an answer that comes late, or from the room before, is not taken for the newest',async()=>{
 const {s,d}=await begun(),old=s.view(0);s.orders[0]='["a"]';d.x.v_=s.view(0);d.run('roomTake(v_)');d.x.v_=old;d.run('roomTake(v_)');assert.equal(d.run('room.view.mine'),true);await rest(5);const before=d.run('room.cur');await d.open(OTHER);d.x.r0=before;d.x.v_=s.view(0);d.run('roomTake(v_,r0)');assert.equal(d.run('room.view.mine'),false);
});
test('the turn came out otherwise here: the first of the two counts',async()=>{
 const {s,d}=await begun();s.orders=['["a"]','["b"]'];d.x.v_=s.view(0);d.run('roomTake(v_)');await rest(10);await s.ask(1,'PUT','/state/1','"other"',{'x-hash':'hother'});await d.tick();await rest(20);const e=d.st();assert.deepEqual([e.did,e.n,e.t,e.mode],['other',1,1,'plan']);
});
test('no server, no rooms: nothing of them on the screen',()=>{const d=device({});d.x.__ksRooms='';assert.match(section,/const ROOM_SERVER = '(https:\/\/[a-z0-9.-]+)?';/);if(/const ROOM_SERVER = '';/.test(section))assert.equal(d.run('roomCardHTML()'),'');});
