// Men who ride, fly, walk and run, filmed (temporary, not part of the game). GROUP=republic|empire|cis node ride.cjs URL
const pw=require('playwright'),url=process.argv[2],group=process.env.GROUP||'after',T0=Date.now(),say=(...a)=>console.log(`[${((Date.now()-T0)/1000).toFixed(0)}s]`,...a);
// each scene: until (JS over b, gives what is followed, or null), n frames of dt s of battle, r: m to the camera
const S={faction:'republic',foe:'empire',foeArmy:'empireArmy',mission:'assault',scenes:[
 {cap:group==='before'?'今のLAAT/i：シールドが撃たれた分を受け止め、そのまま降りる':'シールドを外し、装甲を艦隊戦とそろえたLAAT/i：強い弾が当たると落ちる',n:90,dt:.25,r:150,ph:1.12,th:2.1,until:`(()=>{const l=b.landers.filter(l=>l.side===0&&l.lost==null&&!l.pick&&/laat_i/.test(l.ref)&&b.time>=l.t1-15&&b.time<l.t1-6);return l.length>=6?{id:l[Math.floor(l.length/2)].id,h:l[0].heading}:null;})()`}]};
(async()=>{
 const browser=await pw.chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']}),page=await(await browser.newContext({viewport:{width:960,height:540},locale:'ja-JP'})).newPage();
 page.on('pageerror',e=>say('PAGEERROR',e.message.slice(0,300)));await page.goto(url);const wait=ms=>page.waitForTimeout(ms),until=(f,ms)=>page.waitForFunction(f,null,{timeout:ms,polling:400}),g=s=>page.evaluate(q=>{const v=window.__gd(q);return typeof v==='object'?JSON.parse(JSON.stringify(v??null)):v;},s);
 let n=0;const shot=async cap=>{const nm=String(n++).padStart(4,'0'),s=(await page.screenshot({type:'jpeg',quality:72,timeout:300000})).toString('base64'),N=6000;for(let i=0,k=0;i<s.length;i+=N,k++)console.log(`@@PIC ${group}-${nm} ${k} ${Math.ceil(s.length/N)} ${s.slice(i,i+N)}`);console.log(`@@CAP ${nm} 1 ${Buffer.from(cap).toString('base64')}`);};
 await until(()=>{const s=document.querySelector('#splash'),b=s?.querySelector('.splash-start');return !s||s.classList.contains('out')||b&&!b.hidden;},240000);await page.evaluate(()=>document.querySelector('.splash-start')?.click());await until(()=>window.__yard?.eng?.ready,180000);await wait(1000);
 await g(`gdDrillSetup({game:'clash',faction:'${S.faction}',kind:2});Object.assign(GV.setup,{foe:'${S.foe}',mission:'${S.mission}',seed:3,kind:2,planet:'',place:'',lead:'ai',army:null,foeArmy:'${S.foeArmy}'});gdSetupRender();0`);await wait(300);
 await page.evaluate(()=>document.querySelector('[data-gdsx="play"]').click());await until(()=>window.__gd('!!GV.b&&GV.mode!=="setup"&&!!gs&&gs.on'),180000);await wait(3000);say('open');
 await g('gdLoop=()=>{};gsEase=()=>{};trialAdaptScale=()=>{};GV.b.sides[0].ai=true;GD.start(GV.b);GV.speed=1;0');
 await page.evaluate(()=>{const c=document.createElement('style');const el=window.__gd('GV.el');el.id=el.id||'gvroot';c.textContent=`#${el.id} *{visibility:hidden!important} #${el.id} canvas{visibility:visible!important}`;document.head.append(c);});
 for(const q of S.scenes){
  const f=await g(`(()=>{const b=GV.b;const t0=performance.now();while(!b.result&&b.time<14000&&performance.now()-t0<400000){GD.step(b,1);const f=${q.until};if(f){globalThis.__f=f;return {...f,t:b.time};}}return {none:true,t:b.time,r:b.result&&b.result.winner};})()`);say('SCENE',q.cap,JSON.stringify(f));if(f.none)continue;
  const aim=`(()=>{const f=__f,b=GV.b,L=f.L||(f.L=b.landers.find(l=>l.id===f.id));if(L&&L.lost==null){const w=GD.craftWay(L,b.time,gsGround);f.p=[w.x,w.y];}gs.touched=1;gs.follow=null;gs.focus=[...f.p];view.cam.r=${q.r};view.cam.ph=${q.ph};view.cam.th=(f.h||0)+${q.th};GV.sel?.clear?.();return [L?.lost,b.falls.filter(x=>x.k==='lander').length];})()`;
  await g(`gs.time=GV.b.time;${aim}`);for(let k=0;k<4;k++){for(let i=0;i<8;i++){await g('view.renderScale=1;gs.cap=700;gs.coarse=1;gsFrame(performance.now(),.05,0);0');await wait(900);}await page.evaluate(()=>Promise.race([window.__gd('Promise.allSettled([...gsKept.values()]).then(()=>1)'),new Promise(y=>setTimeout(()=>y(0),60000))]));}say('models',await g('[...gsKept.keys()].join()'));
  for(let i=0;i<q.n;i++){await g(`(()=>{GD.step(GV.b,${q.dt});${aim};gsFrame(performance.now(),${q.dt},1);return 1;})()`);await shot(q.cap);}say('done scene',n,JSON.stringify(await g(aim)));
 }
 await browser.close();say('done');
})().catch(e=>{console.error(e);process.exit(1);});
