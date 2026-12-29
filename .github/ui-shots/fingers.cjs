#!/usr/bin/env node
// Real touches (CDP) on the design screen and a test flight. Not part of the game.
const {chromium}=require('playwright');const url=process.argv[2],T0=Date.now(),say=(...a)=>console.log(`[${((Date.now()-T0)/1000).toFixed(0)}s]`,...a);
(async()=>{
 const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']});
 const context=await browser.newContext({viewport:{width:874,height:402},deviceScaleFactor:1,isMobile:true,hasTouch:true,locale:'ja-JP'}),page=await context.newPage(),cdp=await context.newCDPSession(page);
 await page.addInitScript(()=>{window.__log=[];window.__mute=null;const on=k=>addEventListener(k,e=>{if(window.__mute&&window.__mute.includes(k)){e.stopImmediatePropagation();__log.push('MUTED '+k);return;}if(k!=='pointermove')__log.push(k+(e.pointerId?` #${e.pointerId}${e.isPrimary?'*':''}`:'')+(e.touches?` t${e.touches.length}`:''));},true);
  for(const k of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture','touchstart','touchend','touchcancel'])on(k);});
 page.on('pageerror',e=>say('PAGEERROR',e.message.slice(0,300)));await page.goto(url);
 const until=(f,ms=180000)=>page.waitForFunction(f,null,{timeout:ms,polling:300});
 await until(()=>{const s=document.querySelector('#splash'),b=s?.querySelector('.splash-start');return !s||s.classList.contains('out')||b&&!b.hidden;});
 await page.evaluate(()=>document.querySelector('.splash-start')?.click());await until(()=>window.__yard?.eng?.ready);await page.waitForTimeout(1500);
 await page.evaluate(()=>{__yard.title.hide();return __yard.openExample('a_wing_remodel').then(()=>1,e=>String(e));}).then(r=>say('open',r));await page.waitForTimeout(4000);
 const pts=new Map();const T=async type=>{await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:[...pts].map(([id,p])=>({x:p[0],y:p[1],id}))});await page.waitForTimeout(40);};
 const down=async(id,x,y)=>{pts.set(id,[x,y]);await T('touchStart');},move=async(id,x,y)=>{pts.set(id,[x,y]);await T('touchMove');},up=async id=>{const p=pts.get(id);pts.delete(id);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:pts.size?[{x:p[0],y:p[1],id}]:[]});await page.waitForTimeout(40);};/* the points of a touchEnd are the ones that leave */
 const cam=()=>page.evaluate(()=>{const c=__yard.view().cam;return {th:c.th,ph:c.ph,r:c.r};});
 const drag=async(id,x,y)=>{const a=await cam();await down(id,x,y);for(let i=1;i<=5;i++)await move(id,x+i*14,y+i*5);const b=await cam();await up(id);return `turned ${(b.th-a.th).toFixed(3)} zoom x${(b.r/a.r).toFixed(3)}`;};
 const spot=()=>page.evaluate(()=>{const cv=document.querySelector('#cv');for(const [fx,fy] of [[.42,.42],[.4,.6],[.5,.3],[.3,.4],[.6,.5],[.5,.7]]){const r=cv.getBoundingClientRect(),x=r.left+r.width*fx,y=r.top+r.height*fy;if([0,40,80].every(d=>document.elementFromPoint(x+d,y+d*.36)===cv))return [x,y];}return null;});
 const mute=l=>page.evaluate(l=>{window.__mute=l;},l),log=async()=>page.evaluate(()=>__log.splice(0).join(' | '));
 const run=async name=>{const p=await spot();say('==',name,'at',JSON.stringify(p));if(!p){say('no spot');return;}const [x,y]=p;await log();
  say('one finger:',await drag(0,x,y));say('  events',await log());
  let a=await cam();await down(0,x,y);await down(1,x+60,y+20);for(let i=1;i<=5;i++)await move(1,x+60+i*8,y+20);let b=await cam();say(`two fingers: zoom x${(b.r/a.r).toFixed(3)}`);await up(1);a=await cam();for(let i=1;i<=5;i++)await move(0,x+i*8,y+i*3);b=await cam();say(`one of two left: turned ${(b.th-a.th).toFixed(3)} zoom x${(b.r/a.r).toFixed(3)}`);await up(0);say('  events',await log());
  for(const [why,l] of [['nothing comes',['pointerup','touchend','lostpointercapture']],['only touchend',['pointerup','lostpointercapture']],['only the lost capture',['pointerup','touchend']]]){await down(0,x,y);await move(0,x+20,y+4);await mute(l);await up(0);await mute(null);say(`${why}: ${await drag(0,x,y)} ; again ${await drag(0,x,y)}`);say('  events',await log());
   await page.evaluate(()=>{const c=document.querySelector('#cv');c.dispatchEvent(new PointerEvent('pointercancel',{pointerId:-1,bubbles:true}));});}
 };
 await run('design');
 const stick=await page.evaluate(()=>__yard.trialStart().then(()=>1,e=>String(e)));say('trial',stick);await until(()=>__yard.trial.on,90000).catch(()=>say('no trial'));await page.waitForTimeout(3000);
 if(await page.evaluate(()=>__yard.trial.on)){await run('trial');const s=await page.evaluate(()=>{const e=document.querySelector('[data-th-stick]')||document.querySelector('.th-stick');const r=e?.getBoundingClientRect();return r&&r.width?[r.left+r.width/2,r.top+r.height/2]:null;}),p=await spot();say('stick',JSON.stringify(s));
  if(s&&p){await down(5,...s);say('thumb on the stick, other hand:',await drag(0,...p));await down(0,...p);await move(0,p[0]+20,p[1]);await mute(['pointerup','touchend','lostpointercapture']);await up(0);await mute(null);say('and one lost:',await drag(0,...p),'; again',await drag(0,...p));await up(5);say('  events',await log());}}
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1);});
