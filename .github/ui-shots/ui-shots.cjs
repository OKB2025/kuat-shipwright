// Pictures of the game's screens at an iPhone's size, with where the 3D canvas lies on the window. Not part of the game.
const pw=require('playwright');const url=process.argv[2],group=process.env.GROUP,kind=process.env.BROWSER||'chromium',ver=process.env.VER,T0=Date.now();
const say=(...a)=>console.log(`[${((Date.now()-T0)/1000).toFixed(0)}s]`,...a);
const SIZE={land:{width:874,height:402},port:{width:402,height:874}};
(async()=>{
 const browser=await pw[kind].launch(kind==='chromium'?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']}:{});
 const open=async(size='land')=>{
  const context=await browser.newContext({viewport:SIZE[size],deviceScaleFactor:3,isMobile:true,hasTouch:true,locale:'ja-JP'}),page=await context.newPage();
  await page.addInitScript(()=>{const css='@media (orientation:landscape){html:root{--sa-left:62px!important;--sa-right:62px!important;--sa-top:0px!important;--sa-bottom:20px!important}}@media (orientation:portrait){html:root{--sa-top:62px!important;--sa-bottom:34px!important;--sa-left:0px!important;--sa-right:0px!important}html:root.ks-rot{--sa-left:62px!important;--sa-right:34px!important;--sa-top:0px!important;--sa-bottom:0px!important}}';
   addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent=css;document.head.appendChild(s);});});
  page.on('pageerror',e=>say('PAGEERROR',e.message.slice(0,300)));await page.goto(url);
  const q={page,context,js:(f,a)=>page.evaluate(f,a),wait:ms=>page.waitForTimeout(ms),until:(f,ms=60000,a=null)=>page.waitForFunction(f,a,{timeout:ms,polling:400}),
   click:async(s,ms=20000)=>{await page.waitForFunction(s=>!![...document.querySelectorAll(s)].find(e=>e.getClientRects().length&&!e.disabled),s,{timeout:ms,polling:200});await page.evaluate(s=>[...document.querySelectorAll(s)].find(e=>e.getClientRects().length&&!e.disabled).click(),s);await page.waitForTimeout(300);},
   turn:async s=>{await page.setViewportSize(SIZE[s]);await page.waitForTimeout(1500);},
   shot:async n=>{let b;for(let i=0;!b;i++)try{b=await page.screenshot({type:'jpeg',quality:78,timeout:90000});}catch(e){if(i>2)throw e;say('again',n);}const s=b.toString('base64'),N=6000;const name=`${ver}-${kind}-${n}`;for(let i=0,k=0;i<s.length;i+=N,k++)console.log(`@@PIC ${name} ${k} ${Math.ceil(s.length/N)} ${s.slice(i,i+N)}`);say('pic',name,b.length);},
   where:async n=>say('WHERE',n,await page.evaluate(()=>{const R=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect(),c=getComputedStyle(e);return [r.left,r.top,r.width,r.height].map(x=>+x.toFixed(1)).join(',')+' '+c.position+' '+c.visibility+' '+c.display;},cv=document.querySelector('#cv');return JSON.stringify({win:[innerWidth,innerHeight,!!window.KSRotate?.on],cls:document.body.className,vp:R('#viewport'),cv:R('#cv'),px:[cv.width,cv.height],main:R('.main'),topbar:R('.topbar'),banner:R('.gnd-banner'),pill:R('.gnd-drill'),top:R('.gnd-top')});})),
   step:async(n,f)=>{try{say('step',n);await f();}catch(e){say('FAILED',n,String(e.message).slice(0,400).replace(/\n/g,' '));await q.shot('failed-'+n).catch(()=>{});}}};
  await q.until(()=>{const s=document.querySelector('#splash'),b=s?.querySelector('.splash-start');return !s||s.classList.contains('out')||b&&!b.hidden;},240000);
  if(await page.locator('.splash-start:visible').count())await page.evaluate(()=>document.querySelector('.splash-start').click());
  await q.until(()=>window.__yard?.eng?.ready&&(!document.querySelector('#splash')||document.querySelector('#splash').classList.contains('out')),180000);await q.wait(1500);
  say('ready',size,await page.evaluate(()=>[innerWidth,innerHeight,!!window.KSRotate?.on,matchMedia('(pointer: coarse)').matches,__yard.view?.()?.kind]));return q;};
 const look=async(q,n,pic=true)=>{await q.where(n);if(pic)await q.shot(n);};
 const drill=async q=>{await q.js(()=>{__yard.title.show();document.querySelector('[data-title-mode="top"]').click();});await q.click('[data-gnd="drill"]');await q.wait(800);await q.click('[data-gdsx="play"]');await q.until(()=>__gnd.GV.mode==='battle',60000);await q.wait(5000);};
 const ship=async q=>{await q.js(()=>__yard.openExample('dreadnaught_vwing'));await q.until(()=>__yard.ship&&__yard.stats,240000);await q.wait(4000);await q.js(()=>__yard.title.hide());await q.wait(2500);};
 const G={
  async fold(l){for(const s of l){const q=await open(s);await q.step('fold-'+s,async()=>{await ship(q);await drill(q);await q.js(()=>{__gnd.GV.drillMin=true;});await q.wait(1500);await look(q,s+'-f-folded');await q.js(()=>__gnd.close());await q.wait(800);});await q.context.close();}},
  async fleet(l){for(const s of l){const q=await open(s);await q.step('fleet-'+s,async()=>{await ship(q);await q.js(()=>{__yard.title.show();document.querySelector('[data-title-mode="top"]').click();});await q.click('[data-title-mode="learn"]');await q.click('[data-vtut="start"]');await q.until(()=>__yard.trial.on,240000);await q.wait(6000);await look(q,s+'-g-fleet');await q.turn(s==='land'?'port':'land');await look(q,s+'-g-fleet-turned',false);});await q.context.close();}},
  async ground(l){for(const s of l){const q=await open(s);await q.step('ground-'+s,async()=>{await q.js(()=>__yard.openExample('dreadnaught_vwing'));await q.until(()=>__yard.ship&&__yard.stats,240000);await q.wait(4000);await q.js(()=>__yard.title.hide());await q.wait(2500);await look(q,s+'-a-design',false);await q.js(()=>__yard.title.show());await q.wait(3500);await look(q,s+'-0-title');await drill(q);await look(q,s+'-1-ground');await q.turn(s==='land'?'port':'land');await look(q,s+'-2-turned');await q.turn(s);await look(q,s+'-3-back');
    await q.js(()=>__gnd.close());await q.wait(1500);await look(q,s+'-4-closed');if(s==='land'){await q.js(()=>__yard.title.hide());await q.wait(2500);await look(q,s+'-5-design');await q.js(()=>__gnd.drill({game:'drill',faction:'republic'}));await q.click('[data-gdsx="play"]');await q.wait(6000);await look(q,s+'-6-ground-from-design');}});await q.context.close();}},
  async others(l){for(const s of l){const q=await open(s);await q.step('others-'+s,async()=>{await q.js(()=>__yard.openExample('dreadnaught_vwing'));await q.until(()=>__yard.ship&&__yard.stats,240000);await q.wait(4000);await q.js(()=>__yard.title.hide());await q.wait(2500);await look(q,s+'-7-design');await q.turn(s==='land'?'port':'land');await look(q,s+'-7-design-turned',false);await q.turn(s);
    await q.click('#btnTrialQuick');await q.until(()=>__yard.trial.on,120000);await q.wait(3000);await look(q,s+'-8-trial');await q.turn(s==='land'?'port':'land');await look(q,s+'-8-trial-turned',false);await q.turn(s);
    await q.js(()=>__yard.title.show());await q.wait(2500);await look(q,s+'-9-title-after-trial');});await q.context.close();}}
 };
 await G[group.replace(/Land|Port/,'')]([/Land/.test(group)?'land':'port']);await browser.close();
})().catch(e=>{console.error(e);process.exit(1);});
