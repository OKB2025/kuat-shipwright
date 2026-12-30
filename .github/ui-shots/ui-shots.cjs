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
  page.on('console',m=>{if(['error','warning'].includes(m.type()))say('CONSOLE',m.type(),m.text().slice(0,300));});page.on('worker',w=>say('WORKER',w.url().slice(-60)));page.on('crash',()=>say('CRASH'));page.on('pageerror',e=>say('PAGEERROR',e.message.slice(0,300)));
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



 const m=await open(group.startsWith('phone')?'land':'desk');
 const ready=async()=>{await m.until(()=>{const y=__yard,e=y.eng;return y.ship?._geoProxy&&y.meshStore.bounds&&e.geoGen>=e.gen&&!e.uploading;},600000);await m.until(()=>__yard.stats,300000);await m.settle();};
 const cam=(th,ph,k=1)=>m.js(([th,ph,k])=>{const c=__yard.view().cam;c.th=th;c.ph=ph;if(!window.__r0||k===0)window.__r0=c.r||c.dist||0;const f=c.r!=null?'r':'dist';if(k>0&&c[f])c[f]=window.__r0*k;dispatchEvent(new Event('resize'));},[th,ph,k]);
 const mem=()=>m.js(()=>{const p=performance.memory;return p?Math.round(p.usedJSHeapSize/1e6)+' MB':'?';});
 const openIt=async k=>{const t=Date.now();await m.js(k=>__yard.openExample(k),k);await m.js(()=>__yard.title.hide());await m.until(()=>{const y=__yard,e=y.eng;return y.ship?._geoProxy&&y.meshStore.bounds&&e.geoGen>=e.gen&&!e.uploading;},600000);const a=Date.now()-t;await m.until(()=>__yard.stats,300000);await m.settle();say('OPEN',k,'shown',(a/1000).toFixed(1),'s all',((Date.now()-t)/1000).toFixed(1),'s',await mem());};
 const state=()=>m.js(()=>{const y=__yard,e=y.eng,o={};for(const [k,v] of Object.entries(e||{}))if(typeof v!=='object'&&typeof v!=='function')o[k]=v;else if(v&&typeof v==='object')o[k]='{'+(v.size??Object.keys(v).length)+'}';return JSON.stringify({eng:o,ship:y.ship?.name,proxy:!!y.ship?._geoProxy,bounds:!!y.meshStore.bounds,stats:!!y.stats,mem:performance.memory&&Math.round(performance.memory.usedJSHeapSize/1e6),load:document.querySelector('#splash,.load,.loading')?.className}).slice(0,1500);});
 const slow=async(k)=>{let on=true;const t=Date.now();const p=openIt(k).finally(()=>{on=false;});p.catch(()=>{});while(on&&Date.now()-t<420000){await new Promise(r=>setTimeout(r,30000));if(on)say('STATE',k,await state().catch(e=>String(e.message).slice(0,200)));}if(on)throw Error('stuck '+k);await p;};
 if(group==='phone')await m.step('venator',()=>slow('venator'));
 await m.step('endurance',()=>slow('endurance'));await m.shot('endurance');
 if(group==='phoneb')await m.step('again',async()=>{await slow('imperial2');await slow('endurance');});
 await m.step('trial',async()=>{await m.js(()=>__yard.trialStart({}));await m.until(()=>__yard.trial.on,300000);await m.settle();await m.wait(5000);await m.shot('trial');say('TRIAL',await mem());});
 await browser.close();
})().catch(e=>{say('FAILED all',String(e.message).slice(0,500));process.exit(1);});
