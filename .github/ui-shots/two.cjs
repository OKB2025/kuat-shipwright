// Two players, two browsers, one room server on this machine: the room's speed on both, the same battle on both. Pictures go into the job's log as base64. Not part of the game.
const pw=require('playwright'),URL_A=process.argv[2],URL_B=process.argv[3]||URL_A,GROUP=process.env.GROUP,T0=Date.now(),say=(...a)=>console.log(`[${((Date.now()-T0)/1000).toFixed(0)}s]`,...a);
const [SPEED,SIZE,LANG]={x1:[1,'port','ja-JP'],x4:[4,'port','ja-JP'],x16:[16,'desk','ja-JP'],land:[4,'land','ja-JP'],en:[4,'port','en-US'],old:[4,'port','ja-JP']}[GROUP];
const S={port:[402,874,[62,0,34,0],1],land:[874,402,[0,62,20,62],1],desk:[1440,900,[0,0,0,0],0]}[SIZE],wait=ms=>new Promise(f=>setTimeout(f,ms));
(async()=>{
 const browser=await pw.chromium.launch({channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--disable-renderer-backgrounding','--disable-background-timer-throttling','--disable-backgrounding-occluded-windows']});
 const open=async(url,n)=>{const [width,height,sa,touch]=S,c=await browser.newContext({viewport:{width,height},deviceScaleFactor:touch?1.5:1,isMobile:!!touch,hasTouch:!!touch,locale:LANG,permissions:['clipboard-read','clipboard-write']});await c.addInitScript(()=>{window.__ksRooms='http://127.0.0.1:8787';});const p=await c.newPage();p.on('pageerror',e=>say(n,'PAGEERROR',e.message.slice(0,300)));p.on('console',m=>{if(/room/.test(m.text()))say(n,'CONSOLE',m.text().slice(0,300));});
  try{const cdp=await c.newCDPSession(p),[top,right,bottom,left]=sa;await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top,right,bottom,left,topMax:top,rightMax:right,bottomMax:bottom,leftMax:left}});}catch(e){}
  await p.goto(url,{waitUntil:'domcontentloaded'});p.n=n;return p;};
 const shot=async(p,k)=>{const b=(await p.screenshot({type:'jpeg',quality:72,timeout:120000})).toString('base64'),m=Math.ceil(b.length/6000);for(let i=0;i<m;i++)console.log(`@@PIC ${GROUP}-${k} ${i} ${m} ${b.slice(i*6000,i*6000+6000)}`);say('shot',k);};
 const press=(p,d)=>p.evaluate(d=>{const b=[...document.querySelectorAll(`[data-room="${d}"]`)].find(e=>e.getClientRects().length&&!e.disabled);b?.click();return !!b;},d);
 const st=p=>p.evaluate(()=>{const {room:r,voy:v}=window.__yard.rooms,g=r.game;return {t:r.view?.t,last:r.view?.last?.hash,mine:r.view?.mine,ready:r.view?.ready,busy:r.busy,err:r.err,n:g?.b.n,mode:g?.b.mode,kept:g?.b.kept.hash,room:g?.speed,speed:v.speed,time:g?.b.w.time,over:!!r.view?.result,load:!!v.loading,apart:r.apart||0};});
 const until=async(p,f,what,ms=300000)=>{const t=Date.now();for(;;){const s=await st(p);if(f(s))return s;if(Date.now()-t>ms)throw new Error(p.n+' waited for '+what+' '+JSON.stringify(s));await wait(250);}};
 const [A,B]=await Promise.all([open(URL_A,'A'),open(URL_B,'B')]);await Promise.all([A,B].map(p=>p.waitForFunction(()=>window.__yard?.eng?.ready&&window.__yard.rooms,null,{timeout:300000,polling:400})));say('both up');
 // a small fleet of each: the first two ships
 const ready=p=>p.evaluate(async()=>{location.hash='#room=ABCDEFGHJKLM';for(let i=0;i<240;i++){await new Promise(f=>setTimeout(f,500));const s=window.__yard.rooms.voy.setup;if(s&&document.querySelector('#roomSheet')&&!document.querySelector('#roomSheet').hidden)break;}const s=window.__yard.rooms.voy.setup;return [Object.keys(s),s.own];});
 for(const p of [A,B])say(p.n,JSON.stringify(await ready(p)));
 const small=p=>p.evaluate(()=>{const s=window.__yard.rooms.voy.setup,obs=Object.values(s.obs||s.orbats||{}).concat(s.ob||[]).filter(o=>o?.ctgs);let kept=0;for(const o of obs){kept=0;for(const c of o.ctgs)for(const t of c.tgs)t.ships=t.ships.filter(()=>kept++<2);}return [obs.length,obs.map(o=>o.ctgs.flatMap(c=>c.tgs.flatMap(t=>t.ships.map(x=>x.key))))];});
 for(const p of [A,B])say(p.n,'FLEET',JSON.stringify(await small(p)).slice(0,600));
 if(!await press(A,'new'))await A.evaluate(()=>{const b=document.createElement('button');b.dataset.room='new';document.body.appendChild(b);b.click();b.remove();});await wait(400);
 say('turn',await press(A,'turn:'+(SPEED===16?20:SPEED===4?10:5)),'speed',SPEED===1||await press(A,'speed:'+SPEED));await wait(400);await shot(A,'1make');await press(A,'make');await wait(1200);await shot(A,'2made');
 await press(A,'copyword');await wait(300);const word=await A.evaluate(()=>navigator.clipboard.readText());say('WORD',word.replace(/^[^-]+-[^-]+/,'…'));
 await B.evaluate(()=>{const b=document.createElement('button');b.dataset.room='enter';document.body.appendChild(b);b.click();b.remove();});await wait(400);await B.fill('[data-roomcode]',GROUP==='old'?word.slice(0,14):word);await wait(300);await shot(B,'3enter');say('join',await press(B,'join'));await wait(1200);await shot(B,'4joined');
 for(const p of [B,A]){say(p.n,'sends',await press(p,'fleet'));await until(p,s=>!s.busy,'the fleet sent');}await wait(800);for(const p of [A,B])say(p.n,JSON.stringify(await st(p)));
 await Promise.all([A,B].map(p=>press(p,'play')));for(const p of [A,B])await until(p,s=>s.mode==='plan'&&!s.load,'the first turn');for(const p of [A,B])say(p.n,'APART km',await p.evaluate(()=>{const w=window.__yard.rooms.room.game.b.w,c=[0,1].map(i=>{const l=[...w.units.values()].filter(u=>u.side===i&&u.sys!=null);return [l.length,...[0,1,2].map(k=>l.reduce((n,u)=>n+u.pos[k],0)/l.length)];});return [c[0][0],c[1][0],Math.round(Math.hypot(c[0][1]-c[1][1],c[0][2]-c[1][2],c[0][3]-c[1][3])/1000)];}));await wait(4000);await Promise.all([shot(A,'5plan-A'),shot(B,'5plan-B')]);
 const TURNS=4,rows=[];let shown=false;
 for(let n=0;n<TURNS;n++){
  // each sees how the clock of the battle goes, picture by picture
  await Promise.all([A,B].map(p=>p.evaluate(()=>{const {room:r,voy:v}=window.__yard.rooms,L=window.__seen=[];const f=()=>{const g=r.game;if(g?.b.mode==='run')L.push([performance.now(),g.b.w.time,v.speed]);if(!window.__stopSeen)requestAnimationFrame(f);};window.__stopSeen=false;f();})));
  if(n===1){for(const p of [A,B])await p.evaluate(()=>{voyStop3D();voy.orders=false;voyOver3D(false);voyShow('ops');});await wait(800);await shot(A,'5map-A');}
  for(const p of [A,B])await press(p,'send');await Promise.all([A,B].map(p=>until(p,s=>s.mode==='run'||s.n>n,'running',60000).catch(e=>say(e.message))));
  if(!shown){shown=true;await Promise.all([shot(A,'6run-A'),shot(B,'6run-B')]);}
  // everything that would stop or change the clock, on one of the two (not on an old game's page)
  if(GROUP!=='old'||n){const p=GROUP==='old'?A:B;for(const k of ['Space','Digit1','Digit5']){await p.keyboard.press(k);await wait(60);}const s=await p.evaluate(()=>{for(const q of ['[data-vspeed="0"]','[data-spec="pause"]','[data-spec="faster"]','[data-spec="speed:64"]','[data-shot="pause"]'])document.querySelector(q)?.click();return {buttons:document.querySelectorAll('#voyHud [data-vspeed],#trialHud [data-spec^="speed:"],#trialHud [data-spec="pause"]').length,toast:document.querySelector('#toast')?.textContent,pace:[...document.querySelectorAll('.vh-pace,.dk-pace')].map(e=>e.textContent)};});say(p.n,'PRESSED ALL',JSON.stringify(s),JSON.stringify(await st(p)));if(n===0||n===1)await shot(p,'7told-'+n);}
  const e=await Promise.all([A,B].map(p=>until(p,s=>s.t>n&&s.n>n&&(s.mode==='plan'||s.over)&&!s.busy,'the next turn')));
  const pace=await Promise.all([A,B].map(p=>p.evaluate(()=>{window.__stopSeen=true;const L=window.__seen,a=L[0],b=L.at(-1);return L.length>1?{speeds:[...new Set(L.map(x=>x[2]))],pictures:L.length,seconds:+((b[0]-a[0])/1000).toFixed(1),battle:+(b[1]-a[1]).toFixed(1)}:{pictures:L.length};})));
  rows.push([n+1,e[0].kept===e[1].kept&&e[0].kept===e[0].last,e[0].kept,e[1].kept,e[0].apart+e[1].apart]);say('TURN',n+1,'SAME',e[0].kept===e[1].kept,e[0].kept,e[1].kept,'apart',e[0].apart,e[1].apart,'A',JSON.stringify(pace[0]),'B',JSON.stringify(pace[1]));if(e[0].over)break;
 }
 // the room's sheet in the battle, and the maps with the 3D view shut
 await press(A,'show');await wait(600);await shot(A,'8sheet');say('RESULT',rows.every(r=>r[1])?'ALL SAME':'NOT THE SAME',JSON.stringify(rows));await browser.close();say('end');
})().catch(e=>{console.error(e);process.exit(1);});
