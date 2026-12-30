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



 const m=await open(group==='phone'?'land':'desk');
 const ready=async()=>{await m.until(()=>{const y=__yard,e=y.eng;return y.ship?._geoProxy&&y.meshStore.bounds&&e.geoGen>=e.gen&&!e.uploading;},600000);await m.until(()=>__yard.stats,300000);await m.settle();};
 const cam=(th,ph,k=1)=>m.js(([th,ph,k])=>{const c=__yard.view().cam;c.th=th;c.ph=ph;if(!window.__r0||k===0)window.__r0=c.r||c.dist||0;const f=c.r!=null?'r':'dist';if(k>0&&c[f])c[f]=window.__r0*k;dispatchEvent(new Event('resize'));},[th,ph,k]);
 const K='defender_cruiser',look=async(n,at,th,ph,r)=>{await m.js(([at,th,ph,r])=>{const c=__yard.view().cam,b=__yard.meshStore.bounds;window.__b=JSON.stringify(b).slice(0,300);window.__c=JSON.stringify(c).slice(0,300);c.th=th;c.ph=ph;c.r=r;c.target=at;dispatchEvent(new Event('resize'));},[at,th,ph,r]);await m.wait(2500);await m.shot(n);say('cam',n,await m.js(()=>window.__b+' '+window.__c));};
 await m.step(K,async()=>{await m.js(k=>__yard.openExample(k),K);await m.js(()=>__yard.title.hide());await ready();await m.js(()=>{window.__r0=0;});say('ERR',K,await m.js(()=>JSON.stringify({n:__yard.ship.name,air:(__yard.ship.plannedAir||[]).map(r=>r.name+' '+r.count),w:(__yard.stats?.warnings||[]).map(w=>w.lv+' '+w.text.slice(0,50))})));
  for(const [n,th,ph,z] of group==='phone'?[['front',.65,1.05,1]]:[['front',.65,1.05,1],['near',.75,.95,.55],['stern',2.7,1.0,1],['belly',.7,2.2,1],['side',1.57,1.45,1]]){await cam(th,ph,z);await m.wait(2500);await m.shot(K+'-'+n);}});
 if(group==='desk')await m.step('mouth',async()=>{const at=await m.js(()=>{const b=__yard.meshStore.bounds,c=b.center||b.c||(b.min?b.min.map((v,i)=>(v+b.max[i])/2):[0,0,0]);return [560-Number(c[0]),45.2-Number(c[1]),95-Number(c[2])];});say('at',at);
  for(const v of ['after','before']){if(v==='before'){await m.js(async()=>{const d=await (await fetch('.github/ui-shots/before.json')).json();__yard.setShip(__yard.C.deserialize(d));});await ready();}
   await look('mouth-'+v,at,1.35,1.4,110);await look('mouth-'+v+'-raw',[560,45.2,95],1.35,1.4,110);}});
 if(group==='desk')await m.js(k=>__yard.openExample(k),K).then(ready);
 await m.step('trial',async()=>{await m.js(()=>__yard.trialStart({}));await m.until(()=>__yard.trial.on,300000);await m.settle();await m.wait(4000);await m.shot('trial');await m.wait(6000);await m.shot('trial-1');});
 await browser.close();
})().catch(e=>{say('FAILED all',String(e.message).slice(0,500));process.exit(1);});
