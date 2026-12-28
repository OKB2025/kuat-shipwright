#!/usr/bin/env node
// Pictures of the game's screens at an iPhone's size, written into the job's log as base64 (one line a piece). Not part of the game.
// GROUP=help node ui-shots.cjs URL
const pw=require('playwright');const url=process.argv[2],group=process.env.GROUP||'help',kind=process.env.BROWSER||'chromium',T0=Date.now();
const say=(...a)=>console.log(`[${((Date.now()-T0)/1000).toFixed(0)}s]`,...a);
const SIZE={land:{width:874,height:402},port:{width:402,height:874},desk:{width:1440,height:900}};
(async()=>{
 const browser=await pw[kind].launch(kind==='chromium'?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']}:{});
 const open=async(size='land',store={})=>{
  const desk=size==='desk',context=await browser.newContext({viewport:SIZE[size],deviceScaleFactor:desk?1:2,isMobile:!desk,hasTouch:!desk,locale:'ja-JP'}),page=await context.newPage();
  await page.addInitScript(({size,store})=>{for(const [k,v] of Object.entries(store))try{if(localStorage.getItem(k)==null)localStorage.setItem(k,v);}catch(e){}
   const css=size==='land'?'html:root{--sa-left:62px!important;--sa-right:62px!important;--sa-top:0px!important;--sa-bottom:20px!important}':size==='port'?'html:root{--sa-top:62px!important;--sa-bottom:34px!important;--sa-left:0px!important;--sa-right:0px!important} html:root.ks-rot{--sa-left:62px!important;--sa-right:34px!important;--sa-top:0px!important;--sa-bottom:0px!important}':'';
   addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent=css+(size==='land'?'':'');document.head.appendChild(s);});},{size,store});
  page.on('pageerror',e=>say('PAGEERROR',e.message.slice(0,300)));
  await page.goto(url);
  const q={page,context,
   js:(f,a)=>page.evaluate(f,a),wait:ms=>page.waitForTimeout(ms),until:(f,ms=60000,a=null)=>page.waitForFunction(f,a,{timeout:ms,polling:400}),
   click:async(s,ms=20000)=>{await page.waitForFunction(s=>{const e=[...document.querySelectorAll(s)].find(e=>e.getClientRects().length&&!e.disabled);return !!e;},s,{timeout:ms,polling:200});await page.evaluate(s=>{const e=[...document.querySelectorAll(s)].find(e=>e.getClientRects().length&&!e.disabled);e.click();},s);await page.waitForTimeout(250);},
   tap:async(x,y)=>{if(desk)await page.mouse.click(x,y);else await page.touchscreen.tap(x,y);await page.waitForTimeout(500);},
   settle:async(ms=240000)=>{await q.until(()=>{const e=[...document.querySelectorAll('body *')].find(e=>/準備中…/.test(e.textContent)&&e.children.length===0&&e.checkVisibility?.({opacityProperty:true,visibilityProperty:true})&&e.getClientRects().length);return !e;},ms).catch(()=>say('still loading'));await page.waitForTimeout(1500);},
   shot:async n=>{let b;for(let i=0;!b;i++)try{b=await page.screenshot({type:'jpeg',quality:80,timeout:90000});}catch(e){if(i>2)throw e;say('again',n);}const s=b.toString('base64'),N=6000;const name=`${process.env.VER}-${group}-${n}`;for(let i=0,k=0;i<s.length;i+=N,k++)console.log(`@@PIC ${name} ${k} ${Math.ceil(s.length/N)} ${s.slice(i,i+N)}`);say('pic',name,b.length);},
   step:async(n,f)=>{try{say('step',n);await f();}catch(e){say('FAILED',n,String(e.message).slice(0,400).replace(/\n/g,' '));await q.shot('failed-'+n).catch(()=>{});}},
   // what covers what: every visible box of the page over the field, with small targets counted
   audit:async n=>say('AUDIT',n,JSON.stringify(await page.evaluate(()=>{const W=innerWidth,H=innerHeight,vis=e=>{const r=e.getBoundingClientRect();if(r.width<2||r.height<2||r.right<0||r.bottom<0||r.left>W||r.top>H)return null;const c=getComputedStyle(e);return c.visibility==='hidden'||c.opacity==='0'?null:r;};
     const b=[...document.querySelectorAll('button,select,input,[role=button],a[href]')].map(e=>[e,vis(e)]).filter(x=>x[1]&&x[0].checkVisibility?.()!==false);const small=b.filter(([e,r])=>Math.min(r.width,r.height)<40),tiny=b.filter(([e,r])=>Math.min(r.width,r.height)<30);
     return {W,H,buttons:b.length,under40:small.length,under30:tiny.length,tiny:tiny.slice(0,14).map(([e,r])=>(e.textContent||e.getAttribute('aria-label')||e.className).trim().slice(0,14)+' '+Math.round(r.width)+'x'+Math.round(r.height))};})))};
  await q.until(()=>{const s=document.querySelector('#splash'),b=s?.querySelector('.splash-start');return !s||s.classList.contains('out')||b&&!b.hidden;},240000);
  if(await page.locator('.splash-start:visible').count())await page.evaluate(()=>document.querySelector('.splash-start').click());
  await q.until(()=>window.__yard?.eng?.ready&&(!document.querySelector('#splash')||document.querySelector('#splash').classList.contains('out')),180000);await q.wait(1200);say('ready',size,await page.evaluate(()=>[innerWidth,innerHeight,!!window.KSRotate?.on,matchMedia('(pointer: coarse)').matches,!!__yard.view?.()]));
  return q;};

 const SIZES={land:'land',port:'port',desk:'desk'};
 const KEY={ship:'imperial2',craft:'x_wing_remodel',ground:'sabre_tank',walker:'at_at'};
 const one=async(kind,size)=>{const m=await open(size);const T=kind+'-'+size;await m.step(T,async()=>{
   await m.js(k=>__yard.openExample(k),KEY[kind]);await m.until(()=>__yard.ship&&__yard.stats,300000);say('opened',T);
   await m.js(()=>{__yard.title.hide();return __yard.trialStart({});});await m.until(()=>__yard.trial.on,300000);await m.settle();await m.wait(1500);
   await m.shot(T+'-1-start');await m.audit(T);
   say('SIZES',T,JSON.stringify(await m.js(()=>[...document.querySelectorAll('#trialHud button,#trialHud input,#trialHud [role=slider],#trialHud .th-card,#trialHud .th-guns,#trialHud .th-reticle,#trialHud .th-warn')].filter(e=>e.getClientRects().length).map(e=>{const r=e.getBoundingClientRect();return [(e.getAttribute('aria-label')||e.textContent||e.className).replace(/\s+/g,' ').trim().slice(0,22),e.className.slice(0,24),Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)];}))));
   // move: straight, then a turn, by the game's own step
   await m.js(kind=>{const t=__yard.trial,run=(s,f)=>{for(let i=0;i<s*20;i++){f&&f();__yard.trialStep(.05);}};
     if(kind==='ship'){t.throttle=.8;t.rudder=0;run(40);t.rudder=2;run(14);}
     if(kind==='craft'){t.throttle=.7;run(6);t.stick={x:.5,y:.6};run(1.2);t.stick={x:0,y:0};}
     if(kind==='ground'||kind==='walker'){t.pedal={go:1};run(6);t.pedal={go:1,steer:.5};run(.8);t.pedal={go:.6};run(.4);}
     const B=t.battle,u=B&&B.b.units.filter(u=>u.trialTarget!=null&&!u.dead).sort((a,b)=>Math.hypot(...a.pos.map((x,i)=>x-B.me.pos[i]))-Math.hypot(...b.pos.map((x,i)=>x-B.me.pos[i])))[0];if(u)t.lookAt=u;},kind);
   await m.wait(2500);await m.shot(T+'-2-move');
   const state=n=>m.js(()=>{const t=__yard.trial,v=__yard.view(),p=x=>{const q=v.project(x);return q?q.map(z=>+z.toFixed(3)):null;},f=[t.R[0],t.R[1],t.R[2]],L=Math.hypot(...t.V)||1,k=2e5,e=v.eye();
     return JSON.stringify({V:t.V,vf:t.vf,speed:L,f,nose:p(f.map((x,i)=>e[i]+x*k)),drift:p(t.V.map((x,i)=>e[i]+x/L*k)),angle:Math.acos(Math.max(-1,Math.min(1,f.reduce((a,x,i)=>a+x*t.V[i],0)/L)))*57.3,targets:t.targets.map(q=>[p(q.pos.map((x,i)=>x-t.P[i])),Math.round(Math.hypot(...q.pos.map((x,i)=>x-t.P[i]))),q.radius,q.ally]),lead:t.lead&&p(t.lead),aim:t.aim&&{dist:t.aim.dist,lock:!!t.aim.lock},throttle:t.throttle,rudder:t.rudder,paused:t.paused,warn:t.warn,guns:document.querySelector('[data-th=guns]')?.innerText});});
   say('STATE',T,await state());
   await m.js(()=>{__yard.trialCommand('pause');});await m.wait(400);
   await m.js(()=>{const s=document.createElement('style');s.id='mockhide';s.textContent='#trialHud,#toast,.toast{visibility:hidden!important}#trialHud *{visibility:hidden!important}';document.head.appendChild(s);});await m.wait(600);await m.shot(T+'-3-clean');say('STATE3',T,await state());
   await m.js(()=>document.querySelector('#mockhide').remove());
   if(size!=='desk'){await m.click('[data-trial-cmd="menu"]').catch(()=>{});await m.wait(500);await m.shot(T+'-4-menu');await m.js(()=>{document.querySelector('#thMenu').hidden=true;});
     await m.click('[data-trial-cmd="weapons"]',3000).catch(()=>{});await m.wait(500);await m.shot(T+'-5-weapons');}
  });await m.context.close();};
 const G={async shipL(){await one('ship','land');},async craftL(){await one('craft','land');},async groundL(){await one('ground','land');await one('walker','land');},
  async port(){await one('ground','port');await one('craft','port');await one('ship','port');},async desk(){await one('ground','desk');await one('craft','desk');await one('ship','desk');}};
 await G[group]();await browser.close();
})().catch(e=>{console.error(e);process.exit(1);});
