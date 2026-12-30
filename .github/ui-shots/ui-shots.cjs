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
 const camp=async(q,stage)=>{await q.js(stage=>{const R=Rts;const s=R.campaignNew(Date.now());if(stage!=='assign')R.campaignAdvance(s,'assign');for(const k of ['helm','mock','dock'])if(k===stage)break;else R.campaignAdvance(s,k);s.saved=Date.now();localStorage.setItem('yard.campaign.v1',JSON.stringify(R.storedDesignsOut({version:1,slots:[s,null,null]})));},stage);
  await q.js(()=>{__yard.title.show();document.querySelector('[data-title-mode="top"]').click();});await q.click('[data-title-mode="campaign"]');await q.js(()=>{const b=document.querySelector('[data-camp="continue"]');b.disabled=false;b.click();});await q.click('[data-camp^="load:0"]');};

 const G={
  async mend(){for(const size of ['port','land']){const m=await open(size);await m.step('mend-'+size,async()=>{
    await m.js(()=>{__yard.title.show();document.querySelector('[data-msn="new"]').click();});await m.until(()=>!!window.__msn?.st&&!!document.querySelector('[data-msn="edit-done"]:not([disabled])'),240000);await m.wait(2500);
    await m.js(()=>document.querySelector('[data-msn="edit-done"]').click());await m.until(()=>__msn.st.started,60000);await m.wait(2500);
    say('SHIPS',await m.js(()=>{const st=__msn.st,l=__msn.ships(),out=[];const hit=[u=>{u.sec[1].s*=.55;u.mods.forEach((v,i)=>{if(i%17===5)u.mods[i]=0;});},u=>{u.secLost.push(4);u.sec[4].s=0;for(const i of [1,2,3])u.sec[i].s*=.55;u.mods.forEach((v,i)=>{if(u.secOf[i]===4||i%6===2)u.mods[i]=0;});},u=>{for(const i of [0,4]){u.secLost.push(i);u.sec[i].s=0;}for(const i of [1,2,3])u.sec[i].s*=.45;u.mods.forEach((v,i)=>{if(i%3===1)u.mods[i]=0;});u.crew*=.6;}];
      const pick=[0,1,5,9].map(i=>l[i]).filter(Boolean);pick.forEach((sh,i)=>{const d=__msn.design(sh),u=Core.fleetUnit('x',d.key,d.p,0);hit[(i+1)%3](u);out.push(__msn.mend(st,sh,u));});__msn.save();return JSON.stringify([l.length,out]);}));
    await m.js(()=>{__msn.ui.tab='fleet';__msn.advance(60);});await m.wait(2500);const at=async n=>{await m.js(()=>{const h=[...document.querySelectorAll('h3')].find(e=>/傷んだままの艦/.test(e.textContent)&&e.getClientRects().length);h?.scrollIntoView({block:'start'});});await m.wait(700);await m.shot(n);await m.audit(n);};
    await at(size+'-1-first-aid');await m.js(()=>__msn.advance(6*86400));await m.wait(1200);await at(size+'-2-damaged');await m.js(()=>document.querySelector('[data-msn^="slip:"]').click());await m.wait(1000);await at(size+'-3-one-on-slip');
    await m.js(()=>{window.KSI18n?.setLanguage?.('en');});await m.wait(1500);await m.js(()=>{const e=document.querySelector('.ms-hurt');e?.scrollIntoView({block:'center'});});await m.wait(500);await m.shot(size+'-4-en');});await m.context.close();}}
 };
 await G[group]();await browser.close();
})().catch(e=>{console.error(e);process.exit(1);});
