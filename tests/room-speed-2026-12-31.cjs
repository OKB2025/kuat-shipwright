// 2026-12-31 (user「PVPの時はマッチング時に進むスピードを統一して」) A battle room runs at one speed of time on both devices: the one its maker picked. The friend sees it as he comes in, and nothing on either device changes or stops it.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),app=read('js/app.js'),a=app.indexOf('// ---------- 2026-12-28 対戦部屋'),b=app.indexOf('// ---------- the clock and the main loop',a),section=app.slice(a,b);assert.ok(a>0&&b>a);
const CODE='ABCDEFGHJKLM',WORD='ABCD-EFGH-JKLM',KEYS=['a1b2c3'.repeat(8),'d4e5f6'.repeat(8)],BASE='https://okb2025.github.io/kuat-shipwright/',rest=(ms=5)=>new Promise(f=>setTimeout(f,ms)),plain=v=>JSON.parse(JSON.stringify(v));
// The whole of a function of the game, from its name to the brace that closes it at the start of a line.
const whole=name=>{const i=app.indexOf('\nfunction '+name+'(')+1;assert.ok(i>0,name);return app.slice(i,app.indexOf('\n}',i)+2);};
// The room as the server keeps it. It knows only the turn's length and the waiting time.
function server(){const s={friend:false,fleets:[null,null],orders:[null,null],t:0,last:null,clock:1,made:null,view:i=>({seat:i,cfg:{turn:10,wait:24},friend:s.friend,fleets:[!!s.fleets[i],!!s.fleets[1-i]],t:s.t,mine:!!s.orders[i],theirs:!!s.orders[1-i],ready:!!s.orders[0]&&!!s.orders[1],has:[],last:s.last,result:null,miss:[0,0],skipAt:null,now:++s.clock})};
 s.ask=(how,p,body,key,h)=>{const i=KEYS.indexOf(key);if(how==='POST'&&p===''){s.made=JSON.parse(body);return {code:CODE,key:KEYS[0],seat:0,room:s.view(0)};}const q=p.split('/').slice(2);if(q[0]==='join'){s.friend=true;return {code:CODE,key:KEYS[1],seat:1,room:s.view(1)};}
  if(q[0]==='fleet'){if(how==='PUT')s.fleets[i]=body;else return s.fleets[+q[1]];}if(q[0]==='orders'){if(how==='PUT')s.orders[i]=body;else return `[${s.played||s.orders}]`;}
  if(q[0]==='state'){if(s.last)return {first:false,same:true,room:s.view(i)};s.played=`${s.orders}`;s.last={t:1,by:i,hash:h['x-hash']};s.t=1;s.orders=[null,null];return {first:true,same:true,room:s.view(i)};}return s.view(i);};return s;}
function device(srv,kept=[]){
 const el=()=>({hidden:true,innerHTML:'',dataset:{},classList:{toggle(){},add(){},remove(){}},appendChild(){},querySelector:()=>null}),els={},on={},store={'yard.rooms.v1':JSON.stringify(kept)},copied=[],said=[];
 const x=vm.createContext({console:{log(){},warn(){},error(){}},setTimeout,clearTimeout,setInterval(){},AbortController,performance,location:{origin:'https://okb2025.github.io',pathname:'/kuat-shipwright/',hash:'',search:''},history:{replaceState(){}},navigator:{clipboard:{writeText:async t=>{copied.push(t);}}},
  document:{getElementById:i=>els[i]||null,createElement:el,body:el(),activeElement:null,addEventListener:(t,f)=>{on[t]=f;},querySelector:()=>null,hidden:false},addEventListener(){},LS:{get:k=>store[k]??null,set(k,v){store[k]=v;return true;}},esc:t=>String(t),$:()=>({appendChild(e){if(e.id)els[e.id]=e;}}),toast:t=>said.push(t),
  R:{FACTIONS:{empire:{name:'E'}},REGIONS:{}},C:{clamp:(v,l,h)=>Math.min(h,Math.max(l,v))},VOY_SIM_MS:14,VOY_SPEEDS:[0,1,4,16,64,256,1024],voySortieShips:()=>[1],voySortieTgs:()=>[],voyChallengeExport:async()=>({text:'fleet',left:0}),voyOnHit(){},hideTitle(){},
  voy:{w:null,speed:0,lastSpeed:64,open:true,screen:'setup',setup:{own:'empire',region:'kuat'},sel:{},ops:{},tac:{}},voyDoctrineApply(){},voyStop3D(){},voyOver3D(){},voyOpen(){},voyShow(){},voyRenderHud(){},voyRenderSide(){},voyRenderSetup(){},voy3D:()=>false,voyCan3D:()=>false,voySpectateHudUpdate(){},shotBarRender(){},shot:{on:false},deck:{pop:null},
  trial:{on:true,spectate:true,paused:false,battle:{spectate:true}},pack:async t=>t,unpackCapped:async t=>t,WebSocket:class{close(){}},
  fetch:async(url,o)=>{const r=srv.ask(o.method,url.replace('http://srv/rooms',''),o.body,String(o.headers.authorization||'').slice(7),o.headers);return {ok:true,status:200,json:async()=>typeof r==='string'?JSON.parse(r):r,text:async()=>r};}});
 x.window=x;x.__ksRooms='http://srv';x.trial.rts={w:{}};vm.runInContext(section+'\n'+whole('voySpectateCmd')+'\n'+whole('voySim')+'\n'+/\nfunction trialPause\(on\).*\n/.exec(app)[0],x);const run=s=>vm.runInContext(s,x);
 // A battle of steps of a quarter second that writes down how much of it each picture asked for.
 run(`var asked=[],RoomPlay={hash:t=>'h'+t,Battle:class{constructor(w,seat,s){Object.assign(this,{w,seat,seconds:s,n:0,mode:'still',list:[],kept:{text:'S',hash:'hS'}});}take(n){this.n=n;this.mode='still';}still(){this.mode='still';}show(){}plan(){this.mode='plan';}run(){this.mode='run';this.end=10;}get over(){return this.mode==='run'&&this.w.time>=this.end;}step(dt){asked.push(dt);this.w.time+=dt;return 1;}done(){this.n++;this.mode='still';return {n:this.n,text:'T',hash:'hT',result:null};}listen(){}hush(){}}};roomWorld=async()=>({ctgs:new Map(),events:[],time:0});bindRoom();`);
 return {x,run,copied,said,sheet:()=>els.roomSheet?.innerHTML||'',bar:()=>els.roomBar?.innerHTML||'',press:async k=>{await run(`roomPress(${JSON.stringify(k)},{dataset:{}}).catch(roomFail)`);await rest();},async paste(t){await run(`roomPress('enter')`);const i={value:t,dataset:{roomcode:''},closest:()=>null};on.input({target:i});await rest();return i.value;}};
}
const look=async(...ds)=>{for(const d of ds)await d.run(`roomAsk('GET',roomPath()).then(v=>roomTake(v))`);await rest(15);};
async function met(speed,how=c=>c[0]){
 const s=server(),A=device(s),B=device(s);await A.press('new');if(speed!==1)await A.press('speed:'+speed);await A.press('make');await A.press('copyword');await A.press('copy');await B.paste(how(A.copied));await B.press('join');return {s,A,B};
}
async function begun(speed,how){const m=await met(speed,how);await m.B.press('fleet');await m.A.press('fleet');await look(m.A,m.B);await m.A.press('play');await m.B.press('play');await rest(15);return m;}
const go=async({s,A,B})=>{s.orders=['[]','[]'];await look(A,B);};

test('the maker picks the speed, the friend sees it before he sends his fleet, by the passphrase as by the link',async()=>{
 for(const how of [c=>c[0],c=>c[1],c=>`遊ぼう！ ${c[0]} です`]){const {s,A,B}=await met(4,how);assert.deepEqual(s.made,{turn:10,wait:24},'the server is asked for nothing new');assert.deepEqual(A.copied,[WORD+'-4X',BASE+'#room='+CODE+'-4X']);for(const d of [A,B])assert.match(d.sheet(),/進む速さ 4×/);assert.equal(s.fleets[1],null);}
 const {A,B}=await met(1);assert.deepEqual(A.copied,[WORD,BASE+'#room='+CODE],'at 1× the passphrase is as before');assert.match(B.sheet(),/進む速さ 1×/);
});
test('both screens run at the room’s speed, and nothing on either changes or stops it',async()=>{
 for(const n of [1,4,16]){
  const m=await begun(n);for(const d of [m.A,m.B])assert.equal(d.run('room.game.b.mode'),'plan');await go(m);
  for(const d of [m.A,m.B]){
   assert.deepEqual([d.run('room.game.b.mode'),d.run('voy.speed')],['run',n]);assert.match(d.bar(),new RegExp(`${n}× で実行中`));
   for(const c of ['pause','faster','speed:0','speed:64','speed:1']){d.run(`voySpectateCmd('${c}')`);assert.equal(d.run('voy.speed'),n,c);}assert.equal(d.said.filter(t=>t.includes(`${n}× で進みます`)).length,1,'told once, not at every press');
   d.run('trialPause()');assert.equal(d.run('trial.paused'),false);
   // a sheet that stops the clock while something is chosen does not stop this one
   for(const v of [0,64]){d.run(`voy.speed=${v};voySim(voy.w,.05,voy.speed)`);assert.equal(d.run('voy.speed'),n);}assert.deepEqual(plain(d.run('asked')),[.05*n,.05*n]);
  }
 }
});
test('while orders are given the clock stands, whatever is pressed',async()=>{
 const {A}=await begun(4);A.run(`voySpectateCmd('speed:16')`);assert.equal(A.run('voy.speed'),0);assert.match(A.said.at(-1),/両方の命令がそろうと/);A.run('voy.speed=16;voySim(voy.w,.05,16)');assert.equal(A.run('voy.speed'),0);assert.deepEqual(plain(A.run('asked')),[]);
});
test('what the maker’s fleet says is what counts: a passphrase sent without its speed, or with another, still gives one speed',async()=>{
 for(const how of [()=>WORD,()=>WORD+'-16X']){const m=await begun(4,how);await go(m);assert.deepEqual([m.A.run('voy.speed'),m.B.run('voy.speed')],[4,4]);assert.match(m.B.said.join(),/4× で進みます/);assert.equal(JSON.parse(m.B.run('LS').get('yard.rooms.v1'))[0].speed,4);}
 const {A,B}=await met(4,()=>WORD);assert.match(B.sheet(),/進む速さ 1×/);await B.paste(A.copied[0]);await B.press('join');assert.match(B.sheet(),/進む速さ 4×/,'named afterwards, it is put right');
});
test('a room made before, or by a game that knows no speed, runs at 1×; so does one with a speed that is none',async()=>{
 for(const speed of [undefined,0,7,1024,'16',null]){const m=await met(16);await m.B.press('fleet');m.s.fleets[0]=JSON.stringify({v:1,file:'x',speed});await look(m.A,m.B);await m.A.press('play');await m.B.press('play');await rest(15);await go(m);assert.deepEqual([m.A.run('voy.speed'),m.B.run('voy.speed')],[1,1],String(speed));}
 const d=device(server(),[{code:CODE,key:KEYS[0],seat:0,seen:0,at:1,said:''}]);await d.press('list');await d.press('open:'+CODE);await rest();assert.match(d.sheet(),/進む速さ 1×/);
});
test('the speed is read however it was written; typing it letter by letter is not disturbed; the player’s own seat takes it along',async()=>{
 const d=device(server()),reads=t=>plain(d.run(`roomRead(${JSON.stringify(t)})`)),LINK=BASE+'#room='+CODE;
 for(const t of [WORD+'-4X',WORD+'-4x',WORD+'-4×',WORD+' 4x',CODE+'4X','abcd efgh jklm 4x','ＡＢＣＤ－ＥＦＧＨ－ＪＫＬＭ－４Ｘ',`合言葉は ${WORD}-4X です`,LINK+'-4X',`${LINK}-4X で待ってる`])assert.deepEqual(reads(t),{code:CODE,speed:4},t);
 assert.deepEqual(reads(WORD+'-16X'),{code:CODE,speed:16});for(const t of [WORD+'-',WORD+'-1',WORD+'-16',WORD+'-7X'])assert.deepEqual(reads(t),{code:CODE},t);for(const t of [`${LINK}.0.${KEYS[0]}-4X`,`${CODE}.0.${KEYS[0]}-4X です`])assert.deepEqual(reads(t),{code:CODE,speed:4,seat:0,key:KEYS[0]},t);assert.deepEqual(reads(`${LINK}.0.abc-4X`),{cut:true});
 for(const t of ['-','-1','-16','-16X','-4X'])assert.equal(await d.paste(WORD+t),WORD+t);assert.equal(await d.paste(`遊ぼう ${LINK}-4X`),WORD+'-4X');
 const {A}=await met(16);await A.press('mykey');assert.equal(A.copied.at(-1),`${LINK}.0.${KEYS[0]}-16X`);const other=device(server());await other.paste(A.copied.at(-1));assert.equal(other.run('room.cur.speed'),16);
 for(const [h,v] of [['-16X',`${WORD}-16X`],['-4x',`${WORD}-4X`],['-4',`${WORD}-4X`],['',WORD]]){const f=device(server());f.x.location.hash='#room='+CODE+h;f.run('roomFromAddress()');assert.equal(f.run('room.code'),v);}
});
test('in a room the speed stands where the buttons were; an ordinary battle keeps its buttons, and every way to them asks the room first',async()=>{
 const hud=whole('voySpectateHudHTML'),m=await begun(16),html=d=>{d.run(hud);return d.run('voySpectateHudHTML()');},h=html(m.A);assert.match(h,/dk-pace[^>]*>.*16×.*固定/);assert.doesNotMatch(h,/data-spec="(pause|faster|speed:)|data-deck="speed"/);
 m.A.run('roomLeaveBattle()');const o=html(m.A);for(const k of ['data-spec="pause"','data-spec="faster"','data-deck="speed"','data-spec="speed:64"'])assert.ok(o.includes(k),k);m.A.run(`voySpectateCmd('speed:16')`);assert.equal(m.A.run('voy.speed'),16);m.A.run('trialPause()');assert.equal(m.A.run('trial.paused'),true);
 const map=whole('voyRenderHud');assert.match(map,/roomOn\(w\) \? `<div class="vh-pace"/);
 assert.match(app,/if \(d\.vspeed != null\) \{ if \([^{]*roomClock\(\)\) return;/);assert.match(app,/if \(\(e\.code === 'Space' \|\| \/\^Digit\[1-7\]\$\/\.test\(e\.code\)\) && [^{]*roomClock\(\)\) e\.preventDefault\(\); else if \(e\.code === 'Space'\)/);
});
test('each new text has its English',()=>{
 const en=read('js/lang-en.js');for(const t of ['時間の進む速さ','時間が進む間は、2人ともこの速さです。途中で変えたり止めたりはできません。','部屋で決めた、時間の進む速さ','固定'])assert.ok(app.includes(t)&&en.includes(`"${t}": "`),t);
 for(const t of ['1ターン {0}秒 · 進む速さ {1}× · 待つ時間 {2}','{0}× で実行中 残り{1}秒','この部屋の時間は {0}× で進みます。途中で変えたり止めたりはできません'])assert.ok(en.includes(`"${t}": "`),t);
});
