#!/usr/bin/env node
// Pictures of the game's screens at an iPhone's size, written into the job's log as base64 (one line a piece). Not part of the game.
// GROUP=help node ui-shots.cjs URL
const pw=require('playwright');const url=process.argv[2],group=process.env.GROUP||'help',kind=process.env.BROWSER||'chromium',T0=Date.now();
const say=(...a)=>console.log(`[${((Date.now()-T0)/1000).toFixed(0)}s]`,...a);
const SIZE={land:{width:874,height:402},port:{width:402,height:874},desk:{width:1440,height:900},se:{width:667,height:375}};
(async()=>{
 const browser=await pw[kind].launch(kind==='chromium'?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']}:{});
 const open=async(size='land',store={})=>{
  const desk=size==='desk',context=await browser.newContext({viewport:SIZE[size],deviceScaleFactor:desk?1:2,isMobile:!desk,hasTouch:!desk,locale:'ja-JP'}),page=await context.newPage();
  await page.addInitScript(({size,store})=>{for(const [k,v] of Object.entries(store))try{if(localStorage.getItem(k)==null)localStorage.setItem(k,v);}catch(e){}
   const css=size==='se'?'':size==='land'?'html:root{--sa-left:62px!important;--sa-right:62px!important;--sa-top:0px!important;--sa-bottom:20px!important}':size==='port'?'html:root{--sa-top:62px!important;--sa-bottom:34px!important;--sa-left:0px!important;--sa-right:0px!important} html:root.ks-rot{--sa-left:62px!important;--sa-right:34px!important;--sa-top:0px!important;--sa-bottom:0px!important}':'';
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


 const KEY={ship:'imperial2',craft:'x_wing_remodel',ground:'sabre_tank',walker:'at_at'};
 const boxes=m=>m.js(()=>{const W=innerWidth,H=innerHeight,l=[...document.querySelectorAll('#trialHud button,#trialHud [role=slider],#trialHud .th-lever,#trialHud .th-read,#trialHud .th-chips span,#trialHud .th-warn,#trialHud .th-records,#trialHud .th-why,#trialHud .th-figures')].filter(e=>e.getClientRects().length&&e.checkVisibility()).map(e=>{const r=e.getBoundingClientRect();return {n:(e.dataset.th||e.dataset.trialCmd||e.className).slice(0,18),e,x:Math.round(r.left),y:Math.round(r.top),w:Math.round(r.width),h:Math.round(r.height)};});
   const over=[];for(let i=0;i<l.length;i++)for(let j=i+1;j<l.length;j++){const a=l[i],b=l[j];if(a.e.contains(b.e)||b.e.contains(a.e))continue;const ox=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x),oy=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y);if(ox>2&&oy>2)over.push(`${a.n}×${b.n} ${ox}x${oy}`);}
   const inner=[...document.querySelectorAll('#trialHud .th-ic,#trialHud .th-tag b,#trialHud .th-tag small,#trialHud .th-bars em,#trialHud .th-pedal,#trialHud .th-fire em')].filter(e=>e.checkVisibility()&&e.scrollWidth>e.clientWidth+1&&e.clientWidth).map(e=>e.textContent.trim().slice(0,16)+' '+e.scrollWidth+'>'+e.clientWidth);
   return JSON.stringify({over,out:l.filter(a=>a.x<-1||a.y<-1||a.x+a.w>W+1||a.y+a.h>H+1).map(a=>a.n),cut:inner,l:l.map(a=>[a.n,a.x,a.y,a.w,a.h].join(' '))});});
 const one=async(kind,size)=>{const m=await open(size);const T=kind+'-'+size;await m.step(T,async()=>{
   await m.js(k=>__yard.openExample(k),KEY[kind]);await m.until(()=>__yard.ship&&__yard.stats,300000);
   await m.js(()=>{__yard.title.hide();return __yard.trialStart({});});await m.until(()=>__yard.trial.on,300000);await m.settle();await m.wait(1500);
   await m.shot(T+'-1-start');say('BOX',T,await boxes(m));
   if(size!=='desk'){const cdp=await m.context.newCDPSession(m.page),mid=s=>m.js(s=>{const r=document.querySelector(s)?.getBoundingClientRect();return r&&r.width?[r.left+r.width/2,r.top+r.height/2,r.width]:null;},s),st=await mid(kind==='ground'||kind==='walker'?'[data-th-handle]':'[data-th-stick]'),f=await mid('[data-th-fire]'),pt=(id,x,y)=>({x,y,id});
     if(st&&f){await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pt(1,st[0],st[1])]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[pt(1,st[0]+st[2]*.3,st[1]+st[2]*(kind==='craft'?.15:0))]});await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pt(1,st[0]+st[2]*.3,st[1]+st[2]*(kind==='craft'?.15:0)),pt(2,f[0],f[1])]});await m.wait(1500);
       const a=await m.js(()=>__yard.view().cam.th);await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[pt(1,st[0]+st[2]*.3,st[1]),pt(2,f[0]-20,f[1]-6)]});await m.wait(700);say('TWO THUMBS',T,await m.js(a=>JSON.stringify({stick:__yard.trial.stick,helm:__yard.trial.helm,pedal:__yard.trial.pedal,fire:__yard.trial.fire,turned:+(__yard.view().cam.th-a).toFixed(3),w:__yard.trial.w,asked:__yard.trial.askedAt}),a));await m.shot(T+'-2-two');await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await m.wait(400);say('LET GO',await m.js(()=>JSON.stringify([__yard.trial.stick,__yard.trial.helm,__yard.trial.fire,__yard.trial.pedal])));}}
   await m.js(kind=>{const t=__yard.trial,run=(s,f)=>{for(let i=0;i<s*20;i++){f&&f();__yard.trialStep(.05);}};
     if(kind==='ship'){t.throttle=.8;run(40);t.helm=1;run(14);t.helm=null;}
     if(kind==='craft'){t.throttle=.7;run(5);t.stick={x:.6,y:0};run(1.6);}
     if(kind==='ground'||kind==='walker'){t.pedal={go:1};run(6);t.pedal={go:1,steer:.5};run(.8);t.pedal={go:.6};run(.4);}
     __yard.trialCommand('pause');},kind);
   await m.js(()=>{const b=document.querySelector('[data-th-target]');if(b)b.click();});await m.wait(500);
   await m.js(()=>{const t=__yard.trial,g=t.gunTarget||t.targets.find(x=>x.alive&&!x.ally);if(g){const v=__yard.view();for(let i=0;i<40;i++){}t.watch=g;}});await m.wait(300);await m.js(()=>{const t=__yard.trial;__yard.trialCommand('pause');});await m.wait(2500);await m.js(()=>{__yard.trialCommand('pause');});await m.wait(500);
   await m.shot(T+'-3-fight');say('BOX3',T,await boxes(m));say('HUD',T,await m.js(()=>JSON.stringify({why:document.querySelector('[data-th=why]')?.innerText,chips:document.querySelector('[data-th=chips]')?.innerText,tags:document.querySelector('[data-th=tags]')?.innerText,warn:document.querySelector('[data-th=warn]')?.innerText,cam:[__yard.view().cam.r,__yard.view().cam.fov],mode:__yard.trial.gunMode,att:[__yard.trial.w,__yard.trial.banked]})));
   await m.js(()=>{__yard.trial.watch=null;__yard.trialCommand('pause');__yard.trialCommand('zoom');});await m.wait(1500);await m.shot(T+'-4-zoom');await m.js(()=>{__yard.trialCommand('zoom');__yard.trialCommand('menu');});await m.wait(700);await m.shot(T+'-5-menu');say('BOX5',T,await boxes(m));
   await m.js(()=>{__yard.trialCommand('menu');const o=document.querySelector('#thOwn');if(o.hidden)__yard.trialCommand('own');});await m.wait(700);await m.shot(T+'-6-figures');say('BOX6',T,await boxes(m));
   if(await m.js(()=>!!document.querySelector('#thWeapons')&&(__yard.trialCommand('weapons'),true))){await m.wait(600);await m.shot(T+'-7-weapons');}
   if(kind==='ship'){await m.js(()=>{const w=document.querySelector('#thWeapons');if(w)w.hidden=true;__yard.trialCommand('course');});await m.wait(2500);await m.shot(T+'-8-course');say('COURSE',await m.js(()=>JSON.stringify([__yard.trial.course,__yard.trial.w])));}
  });await m.context.close();};
 const G={async shipL(){await one('ship','land');},async craftL(){await one('craft','land');},async groundL(){await one('ground','land');await one('walker','land');},async se(){await one('craft','se');await one('ground','se');},
  async port(){await one('ground','port');await one('craft','port');await one('ship','port');},async desk(){await one('ground','desk');await one('craft','desk');await one('ship','desk');}};
 await G[group]();await browser.close();
})().catch(e=>{console.error(e);process.exit(1);});
