// 2026-12-31 (user「合言葉コピー押すとリンクになって合言葉入れるとこからいけないのは治した方がいい」) Whatever a player copies in a room, or gets from the friend, opens the room when it is put into the field of 合言葉で入る.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),app=read('js/app.js'),a=app.indexOf('// ---------- 2026-12-28 対戦部屋'),b=app.indexOf('// ---------- the clock and the main loop',a),section=app.slice(a,b);assert.ok(a>0&&b>a);
const CODE='ABCDEFGHJKLM',WORD='ABCD-EFGH-JKLM',KEY='a1b2c3'.repeat(8),BASE='https://okb2025.github.io/kuat-shipwright/',LINK=BASE+'#room='+CODE,SEAT=LINK+'.0.'+KEY,rest=()=>new Promise(f=>setTimeout(f,5)),plain=v=>JSON.parse(JSON.stringify(v));
function device(kept=[]){
 const el=()=>({hidden:true,innerHTML:'',dataset:{},classList:{toggle(){},add(){},remove(){}},appendChild(){},querySelector:()=>null}),els={},on={},store={'yard.rooms.v1':JSON.stringify(kept)},asked=[],copied=[],said=[];
 const view=(seat,friend)=>({seat,cfg:{turn:10,wait:24},friend,fleets:[false,false],t:0,mine:false,theirs:false,ready:false,has:[],last:null,result:null,miss:[0,0],skipAt:null,now:1});
 const x=vm.createContext({console:{log(){},warn(){},error(){}},setTimeout,clearTimeout,setInterval(){},AbortController,location:{origin:'https://okb2025.github.io',pathname:'/kuat-shipwright/',hash:'',search:''},history:{replaceState(){}},navigator:{clipboard:{writeText:async t=>{copied.push(t);}}},
  document:{getElementById:i=>els[i]||null,createElement:el,body:el(),activeElement:null,addEventListener:(t,f)=>{on[t]=f;},querySelector:()=>null,hidden:false},addEventListener(){},LS:{get:k=>store[k]??null,set(k,v){store[k]=v;return true;}},esc:t=>String(t),$:()=>({appendChild(e){if(e.id)els[e.id]=e;}}),toast:t=>said.push(t),R:{FACTIONS:{empire:{name:'E'}}},voySortieShips:()=>[],
  voy:{w:null,open:true,screen:'setup',setup:{own:'empire'}},voyDoctrineApply(){},voyRenderSetup(){},voyOpen(){},hideTitle(){},WebSocket:class{close(){}},
  fetch:async(url,o)=>{const p=url.replace('http://srv/rooms','');asked.push(o.method+' '+p);const r=o.method==='POST'&&p===''?{code:CODE,key:KEY,seat:0,room:view(0,false)}:p.endsWith('/join')?{code:p.slice(1,13),key:KEY,seat:1,room:view(1,true)}:view(0,false);return {ok:true,status:200,json:async()=>r};}});
 x.window=x;x.__ksRooms='http://srv';vm.runInContext(section,x);const run=s=>vm.runInContext(s,x);run('bindRoom()');
 return {run,asked,copied,said,sheet:()=>els.roomSheet?.innerHTML||'',st:()=>plain(run('({tab:room.tab,code:room.code,err:room.err,cur:room.cur&&[room.cur.code,room.cur.seat,room.cur.key]})')),
  async paste(t){await run(`roomPress('enter')`);const i={value:t,dataset:{roomcode:''},closest:()=>null};on.input({target:i});await rest();return i.value;},async enter(){await run(`roomPress('join').catch(roomFail)`);await rest();}};
}
const reads=t=>plain((reads.d||=device()).run(`roomRead(${JSON.stringify(t)})`));

test('the passphrase is read however it was written, the link however it was sent',()=>{
 for(const t of [WORD,CODE,'abcd-efgh-jklm','abcd efgh jklm','  ABCD EFGH JKLM\n','ＡＢＣＤ－ＥＦＧＨ－ＪＫＬＭ','ABCDーEFGHーJKLM','ABCD–EFGH–JKLM','合言葉は ABCD-EFGH-JKLM です。','Come and play: abcd-efgh-jklm!','the code is ABCDEFGHJKLM, see you',LINK,LINK+'\n',LINK.toLowerCase(),`遊ぼう！${LINK} で待ってる`,`Join me at ${LINK}.`,`ABCD-EFGH-JKLM ${LINK}`,BASE+'%23room=x '+LINK,LINK.replace('=','%3D'),LINK.replace('#room=','%23room%3D'),'room='+CODE,'My room: ABCD-EFGH-JKLM'])assert.deepEqual(reads(t),{code:CODE},t);
 for(const t of ['','こんにちは','ABCD-EFGH','ABCD-EFGH-JKLMN','ABCD-EFGH-JKL1','I0I0-EFGH-JKLM',BASE,'Come here and play'])assert.deepEqual(reads(t),{},t);
});
test('the link of one’s own seat is read with its key, and never as a mere passphrase when a part of it is missing',()=>{
 for(const t of [SEAT,`自分用 ${SEAT} です`,SEAT.toUpperCase().replace('#ROOM','#room'),SEAT.replace('#','%23'),SEAT.replace('.0.','%2E0%2E'),SEAT.slice(SEAT.indexOf('room=')),`${CODE}.0.${KEY}`])assert.deepEqual(reads(t),{code:CODE,seat:0,key:KEY},t);
 for(const t of [SEAT.slice(0,-1),SEAT.slice(0,-40),LINK+'.0.',LINK+'.1',SEAT+'ab',LINK.slice(0,-2),BASE+'#room=',BASE+'#room',CODE+'.0',`${WORD}.1.abc`])assert.deepEqual(reads(t),{cut:true},t);
});
test('what the two buttons copy opens the room at the friend’s',async()=>{
 const d=device();await d.run(`roomPress('new')`);await d.run(`roomPress('make')`);await rest();assert.match(d.sheet(),/data-room="copyword"[^>]*>合言葉をコピー</);assert.match(d.sheet(),/data-room="copy"[^>]*>招待のリンクをコピー</);
 await d.run(`roomPress('copyword')`);await d.run(`roomPress('copy')`);await rest();assert.deepEqual(d.copied,[WORD,LINK]);assert.deepEqual(d.said,['合言葉をコピーしました','招待のリンクをコピーしました']);
 for(const t of [...d.copied,`ここから→ ${LINK}`]){const f=device();assert.equal(await f.paste(t),WORD);await f.enter();assert.equal(f.asked[0],`POST /${CODE}/join`);assert.deepEqual(f.st().cur,[CODE,1,KEY]);assert.equal(f.st().err,'');}
});
test('what is typed stays as it is typed',async()=>{for(const t of ['a','abcd','abcd-ef','abcdefghjklm','ABCD EFGH JKLM']){const f=device();assert.equal(await f.paste(t),t);assert.equal(f.st().code,t);}});
test('one’s own seat: the room opens at once with that seat, and the key is nowhere on the screen',async()=>{
 const f=device(),left=await f.paste(SEAT);assert.equal(left,'');assert.deepEqual(f.asked,[`GET /${CODE}`],'no second place is asked for');const e=f.st();assert.deepEqual([e.tab,e.code,e.cur],['room','',[CODE,0,KEY]]);assert.ok(!f.sheet().includes(KEY.slice(0,8)));
});
test('a link with a part missing asks for nothing and says so; the next paste is taken',async()=>{
 const f=device();await f.paste(SEAT.slice(0,-9));const e=f.st();assert.deepEqual([e.code,e.cur],['',null]);assert.match(e.err,/欠けています/);assert.ok(!f.sheet().includes(KEY.slice(0,8)));await f.enter();assert.equal(f.asked.length,0);assert.match(f.st().err,/12文字/);
 assert.equal(await f.paste(LINK),WORD);await f.enter();assert.equal(f.asked[0],`POST /${CODE}/join`);
});
test('the player’s own link opens the room that is kept, it takes no second place',async()=>{const f=device([{code:CODE,key:KEY,seat:0,seen:0,at:1,said:''}]);await f.paste(LINK);await f.enter();assert.deepEqual(f.asked,[`GET /${CODE}`]);assert.deepEqual(f.st().cur,[CODE,0,KEY]);});
test('the field takes a whole message, and each new text has its English',()=>{
 assert.ok(+/data-roomcode[^>]*maxlength="(\d+)"/.exec(section)[1]>=1000);const en=read('js/lang-en.js');for(const t of ['合言葉をコピー','合言葉をコピーしました','友だちから届いた合言葉か招待のリンク','届いた文のまま貼れます。ホーム画面に追加したゲームで遊ぶときは、リンクを開かずにここへ貼ってください。','リンクの一部が欠けています。もう一度コピーして貼ってください']){assert.ok(section.includes(t),t);assert.ok(en.includes(`"${t}": "`),t);}
});
