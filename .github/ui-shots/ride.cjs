// Men who ride, fly, walk and run, filmed (temporary, not part of the game). GROUP=republic|empire|cis node ride.cjs URL
const pw=require('playwright'),url=process.argv[2],group=process.env.GROUP||'republic',T0=Date.now(),say=(...a)=>console.log(`[${((Date.now()-T0)/1000).toFixed(0)}s]`,...a);
// each scene: until (JS over b, gives the place and what is followed, or null), n frames of dt s of battle, r: m to the camera
const men=`b.units.filter(u=>u.side===0&&u.kind==='inf'&&u.n>0&&u.landed&&!u.in)`,gone=`u.ran?Math.hypot(...u.ran):0`;
const S={
 republic:{faction:'republic',foe:'cis',mission:'sweep',scenes:[
  {cap:'LAAT/iで降りた兵は、次の目標まで乗って飛ぶ',n:44,dt:.7,r:60,ph:1.0,th:.9,until:`(()=>{const L=b.landers.find(l=>l.side===0&&l.lost==null&&l.pick&&/laat_i/.test(l.ref)&&b.time>=l.t2-9&&b.time<l.t2);return L&&{at:L.at,h:L.heading,id:L.pick[0].u};})()`},
  {cap:'着いた先で降りる',n:40,dt:.7,r:56,ph:1.05,th:.7,until:`(()=>{const L=b.landers.find(l=>l.side===0&&l.lost==null&&!l.pick&&l.cargo.some(c=>b.units.find(u=>u.id===c.u)?.hop)&&b.time>=l.t1-7&&b.time<l.t1);return L&&{at:L.at,h:L.heading};})()`},
  {cap:'敵が遠い時は、秒速1.4 mで歩く',n:44,dt:.22,r:30,ph:1.2,th:1.1,fol:true,until:`(()=>{const u=${men}.find(u=>u.n>=9&&u.moving&&!u.jog&&(${gone})>1&&(${gone})<1.5);return u&&{at:u.pos,h:u.heading,id:u.id};})()`},
  {cap:'敵が近い時と突撃の時だけ走る',n:44,dt:.22,r:30,ph:1.2,th:1.1,fol:true,until:`(()=>{const u=${men}.find(u=>u.n>=9&&u.moving&&u.jog&&(${gone})>1.8);return u&&{at:u.pos,h:u.heading,id:u.id};})()`}]},
 empire:{faction:'empire',foe:'cis',mission:'assault',scenes:[
  {cap:'ストームトルーパーは、AT-ATに乗ったまま前進する',n:36,dt:.5,r:62,ph:1.3,th:1,fol:true,until:`(()=>{const m=b.units.find(u=>u.side===0&&u.kind==='inf'&&u.n>0&&u.in&&b.units.find(v=>v.id===u.in&&v.key==='atat'&&v.moving&&v.landed));const v=m&&b.time>200&&b.units.find(x=>x.id===m.in);return v&&{at:v.pos,h:v.heading,id:v.id};})()`},
  {cap:'目標の手前で降りて戦う',n:44,dt:.6,r:60,ph:1.34,th:1.2,until:`(()=>{const now=b.units.filter(u=>u.side===0&&u.kind==='inf'&&u.n>0&&u.in).map(u=>u.id),was=globalThis.__in||[];globalThis.__in=now;const u=was.map(i=>b.units.find(x=>x.id===i)).find(u=>u&&!u.in&&u.n>=9&&u.landed&&b.units.some(e=>e.side===1&&e.n>0&&Math.hypot(e.pos[0]-u.pos[0],e.pos[1]-u.pos[1])<2600));return u&&{at:u.pos,h:u.heading,id:u.id};})()`}]},
 cis:{faction:'cis',foe:'republic',mission:'',scenes:[
  {cap:'バトル・ドロイドは、MTTの中で戦列の後ろを進む',n:34,dt:.7,r:60,ph:1.34,th:1,fol:true,until:`(()=>{const m=b.units.find(u=>u.side===0&&u.kind==='inf'&&u.n>0&&u.in&&b.units.find(v=>v.id===u.in&&v.key==='mtt'&&v.moving&&v.landed));const v=m&&b.time>240&&b.units.find(x=>x.id===m.in);return v&&{at:v.pos,h:v.heading,id:v.id};})()`},
  {cap:'撃ち合いの前に降りて並ぶ',n:44,dt:.7,r:60,ph:1.32,th:1.1,until:`(()=>{const now=b.units.filter(u=>u.side===0&&u.kind==='inf'&&u.n>0&&u.in).map(u=>u.id),was=globalThis.__in||[];globalThis.__in=now;const u=was.map(i=>b.units.find(x=>x.id===i)).find(u=>u&&!u.in&&u.n>=9&&u.landed);return u&&{at:u.pos,h:u.heading,id:u.id};})()`}]}}[group];
(async()=>{
 const browser=await pw.chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']}),page=await(await browser.newContext({viewport:{width:960,height:540},locale:'ja-JP'})).newPage();
 page.on('pageerror',e=>say('PAGEERROR',e.message.slice(0,300)));await page.goto(url);const wait=ms=>page.waitForTimeout(ms),until=(f,ms)=>page.waitForFunction(f,null,{timeout:ms,polling:400}),g=s=>page.evaluate(q=>{const v=window.__gd(q);return typeof v==='object'?JSON.parse(JSON.stringify(v??null)):v;},s);
 let n=0;const shot=async cap=>{const nm=String(n++).padStart(4,'0'),s=(await page.screenshot({type:'jpeg',quality:72,timeout:120000})).toString('base64'),N=6000;for(let i=0,k=0;i<s.length;i+=N,k++)console.log(`@@PIC ${group}-${nm} ${k} ${Math.ceil(s.length/N)} ${s.slice(i,i+N)}`);console.log(`@@CAP ${nm} 1 ${Buffer.from(cap).toString('base64')}`);};
 await until(()=>{const s=document.querySelector('#splash'),b=s?.querySelector('.splash-start');return !s||s.classList.contains('out')||b&&!b.hidden;},240000);await page.evaluate(()=>document.querySelector('.splash-start')?.click());await until(()=>window.__yard?.eng?.ready,180000);await wait(1000);
 await g(`gdDrillSetup({game:'clash',faction:'${S.faction}',kind:2});Object.assign(GV.setup,{foe:'${S.foe}',mission:'${S.mission}',seed:3,kind:2,planet:'',place:'',lead:'ai',army:null,foeArmy:null});gdSetupRender();0`);await wait(300);
 await page.evaluate(()=>document.querySelector('[data-gdsx="play"]').click());await until(()=>window.__gd('!!GV.b&&GV.mode!=="setup"&&!!gs&&gs.on'),180000);await wait(3000);say('open');
 await g('gdLoop=()=>{};gsEase=()=>{};trialAdaptScale=()=>{};GV.b.sides[0].ai=true;GD.start(GV.b);GV.speed=1;0');
 await page.evaluate(()=>{const c=document.createElement('style');const el=window.__gd('GV.el');el.id=el.id||'gvroot';c.textContent=`#${el.id} *{visibility:hidden!important} #${el.id} canvas{visibility:visible!important}`;document.head.append(c);});
 for(const q of S.scenes){
  const f=await g(`(()=>{const b=GV.b;const t0=performance.now();while(!b.result&&b.time<14000&&performance.now()-t0<400000){GD.step(b,1);const f=${q.until};if(f){globalThis.__f=f;return {...f,t:b.time};}}return {none:true,t:b.time,r:b.result&&b.result.winner};})()`);say('SCENE',q.cap,JSON.stringify(f));if(f.none)continue;
  const aim=`(()=>{const f=__f,u=${!!q.fol}&&f.id&&GV.b.units.find(u=>u.id===f.id),F=u&&u.kind==='inf'&&gs.figs.get(u.id)?.list,p=F?.length?[F.reduce((n,q)=>n+q.x,0)/F.length,F.reduce((n,q)=>n+q.y,0)/F.length]:u&&u.n>0?u.pos:f.at;gs.touched=1;gs.follow=null;gs.focus=[...p];view.cam.r=${q.r};view.cam.ph=${q.ph};view.cam.th=(f.h||0)+${q.th};GV.sel?.clear?.();return 1;})()`;
  await g(`gs.time=GV.b.time;${aim}`);for(let k=0;k<4;k++){for(let i=0;i<24;i++){await g('view.renderScale=1;gs.cap=1200;gs.coarse=1;gsFrame(performance.now(),.05,0);0');await wait(200);}await page.evaluate(()=>Promise.race([window.__gd('Promise.allSettled([...gsKept.values()]).then(()=>1)'),new Promise(y=>setTimeout(()=>y(0),60000))]));}say('models',await g('[...gsKept.keys()].join()'));
  for(let i=0;i<q.n;i++){await g(`(()=>{GD.step(GV.b,${q.dt});${aim};gsFrame(performance.now(),${q.dt},1);return 1;})()`);await shot(q.cap);}say('done scene',n);
 }
 await browser.close();say('done');
})().catch(e=>{console.error(e);process.exit(1);});
