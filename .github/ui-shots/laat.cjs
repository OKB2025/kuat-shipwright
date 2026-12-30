// Men who ride, fly, walk and run, filmed (temporary, not part of the game). GROUP=republic|empire|cis node ride.cjs URL
const pw=require('playwright'),url=process.argv[2],group=process.env.GROUP||'after',T0=Date.now(),say=(...a)=>console.log(`[${((Date.now()-T0)/1000).toFixed(0)}s]`,...a);
// each scene: until (JS over b, gives what is followed, or null), n frames of dt s of battle, r: m to the camera
const S={faction:'republic',foe:'empire',foeArmy:'empireArmy',mission:'assault',scenes:[
 {cap:group==='before'?'今のLAAT/i：シールドが撃たれた分を受け止め、そのまま降りる':'シールドを外し、装甲を艦隊戦とそろえたLAAT/i：強い弾が当たると落ちる',n:84,dt:.125,r:285,d:195,ph:1.33,th:1.1,until:`MID`}]};
(async()=>{
 const browser=await pw.chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']}),page=await(await browser.newContext({viewport:{width:960,height:540},locale:'ja-JP'})).newPage();
 page.on('pageerror',e=>say('PAGEERROR',e.message.slice(0,300)));await page.goto(url);const wait=ms=>page.waitForTimeout(ms),until=(f,ms)=>page.waitForFunction(f,null,{timeout:ms,polling:400}),g=s=>page.evaluate(q=>{const v=window.__gd(q);return typeof v==='object'?JSON.parse(JSON.stringify(v??null)):v;},s);
 let n=0;const shot=async cap=>{const nm=String(n++).padStart(4,'0'),s=(await page.screenshot({type:'jpeg',quality:72,timeout:300000})).toString('base64'),N=6000;for(let i=0,k=0;i<s.length;i+=N,k++)console.log(`@@PIC ${group}-${nm} ${k} ${Math.ceil(s.length/N)} ${s.slice(i,i+N)}`);console.log(`@@CAP ${nm} 1 ${Buffer.from(cap).toString('base64')}`);};
 await until(()=>{const s=document.querySelector('#splash'),b=s?.querySelector('.splash-start');return !s||s.classList.contains('out')||b&&!b.hidden;},240000);await page.evaluate(()=>document.querySelector('.splash-start')?.click());await until(()=>window.__yard?.eng?.ready,180000);await wait(1000);
 const boot=async()=>{await until(()=>{const s=document.querySelector('#splash'),b=s?.querySelector('.splash-start');return !s||s.classList.contains('out')||b&&!b.hidden;},240000);await page.evaluate(()=>document.querySelector('.splash-start')?.click());await until(()=>window.__yard?.eng?.ready,180000);await wait(1000);};
 const open=async()=>{
 await g(`gdDrillSetup({game:'clash',faction:'${S.faction}',kind:2});Object.assign(GV.setup,{foe:'${S.foe}',mission:'${S.mission}',seed:3,kind:2,planet:'',place:'',lead:'ai',army:null,foeArmy:'${S.foeArmy}'});gdSetupRender();0`);await wait(300);
 await page.evaluate(()=>document.querySelector('[data-gdsx="play"]').click());await until(()=>window.__gd('!!GV.b&&GV.mode!=="setup"&&!!gs&&gs.on'),180000);await wait(3000);say('open',JSON.stringify(await g('[GV.b.time,GV.b.acc,GV.b.landers.length]')));
 await g('gdLoop=()=>{};gsEase=()=>{};trialAdaptScale=()=>{};GV.b.sides[0].ai=true;GD.start(GV.b);GV.speed=1;0');say('start',JSON.stringify(await g('[GV.b.time,GV.b.acc]')));
 await page.evaluate(()=>{const c=document.createElement('style');const el=window.__gd('GV.el');el.id=el.id||'gvroot';c.textContent=`#${el.id} *{visibility:hidden!important} #${el.id} canvas{visibility:visible!important}`;document.head.append(c);});
 };
 await open();
 const want=await g(`(()=>{const b=GV.b,by=new Map(),t0=performance.now();while(!b.result&&b.time<1500&&performance.now()-t0<400000){GD.step(b,1);const fx=b.fx.filter(f=>f.k==='y'&&f.t>b.time-1.01&&f.side===1);for(const l of b.landers){if(l.side!==0||l.pick||!/laat_i/.test(l.ref))continue;const q=by.get(l.id)||{id:l.id,n:0,top:0,at:0};by.set(l.id,q);q.l=l;if(b.time<l.t0+8||b.time>l.t4-8)continue;const p=GD.craftWay(l,b.time,(x,y)=>0),n=fx.reduce((m,f)=>m+(Math.hypot(f.up[0]-p.x,f.up[1]-p.y)<60?f.n:0),0);q.n+=n;if(n>q.top){q.top=n;q.at=b.time;}}}
  const l=[...by.values()].map(q=>({id:q.id,n:q.n,top:q.top,at:q.at,lost:q.l.lost,t0:q.l.t0,t1:q.l.t1,t3:q.l.t3,t4:q.l.t4,h:q.l.heading})),fell=l.filter(q=>q.lost!=null&&q.lost>q.t0+12&&q.lost<q.t4-10).sort((p,q)=>q.n-p.n),live=l.filter(q=>q.lost==null).sort((p,q)=>q.top-p.top);
  return {n:l.length,fell:fell.length,all:l.filter(q=>q.lost!=null).length,pick:'${group}'==='before'?live[0]:fell[0]||live[0]};})()`);say('SCAN',JSON.stringify(want));
 const mid=group==='before'?want.pick.at:want.pick.lost;await page.reload();await boot();await open();
 for(const q of S.scenes){
  q.until=`(()=>{const l=b.time>=${mid}-6&&b.landers.find(l=>l.id==='${want.pick.id}');return l?{id:l.id,h:l.heading}:null;})()`;const f=await g(`(()=>{const b=GV.b;const t0=performance.now();while(!b.result&&b.time<14000&&performance.now()-t0<400000){GD.step(b,1);const f=${q.until};if(f){globalThis.__f=f;return {...f,t:b.time};}}return {none:true,t:b.time,r:b.result&&b.result.winner};})()`);say('SCENE',q.cap,JSON.stringify(f));if(f.none)continue;
  const aim=`(()=>{const f=__f,b=GV.b,L=f.L||(f.L=b.landers.find(l=>l.id===f.id));const T=gs.time||b.time;if(L&&(L.lost==null||T<L.lost)){const w=GD.craftWay(L,T,gsGround);f.p=[w.x,w.y];}const A=(f.h||0)+${q.th};gs.touched=1;gs.follow=null;gs.focus=[f.p[0]-Math.cos(A)*${q.d},f.p[1]-Math.sin(A)*${q.d}];view.cam.r=${q.r};view.cam.ph=${q.ph};view.cam.th=(f.h||0)+${q.th};GV.sel?.clear?.();return [L?.lost,b.falls.filter(x=>x.k==='lander').length];})()`;
  await g(`gs.time=GV.b.time;${aim}`);for(let k=0;k<4;k++){for(let i=0;i<8;i++){await g('view.renderScale=1;gs.cap=700;gs.coarse=1;gsFrame(performance.now(),.05,0);0');await wait(900);}await page.evaluate(()=>Promise.race([window.__gd('Promise.allSettled([...gsKept.values()]).then(()=>1)'),new Promise(y=>setTimeout(()=>y(0),60000))]));}say('models',await g('[...gsKept.keys()].join()'));
  for(let i=0;i<q.n;i++){await g(`(()=>{GD.step(GV.b,${q.dt});${aim};gsFrame(performance.now(),${q.dt},1);return 1;})()`);await shot(q.cap);}say('done scene',n,JSON.stringify(await g(aim)));
 }
 await browser.close();say('done');
})().catch(e=>{console.error(e);process.exit(1);});
