#!/usr/bin/env node
// Pictures of the game's screens at an iPhone's size, written into the job's log as base64 (one line a piece). Not part of the game.
// GROUP=help node ui-shots.cjs URL
const pw=require('playwright');const url=process.argv[2],group=process.env.GROUP||'help',kind=process.env.BROWSER||'chromium',T0=Date.now();
const say=(...a)=>console.log(`[${((Date.now()-T0)/1000).toFixed(0)}s]`,...a);
const SIZE={land:{width:874,height:402},port:{width:402,height:874},desk:{width:1440,height:900}};
(async()=>{
 const browser=await pw[kind].launch(kind==='chromium'?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']}:{});
 const open=async(size='land',store={})=>{
  const desk=size==='desk',context=await browser.newContext({viewport:SIZE[size],deviceScaleFactor:desk?1:1.5,isMobile:!desk,hasTouch:!desk,locale:'ja-JP'}),page=await context.newPage();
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
   shot:async n=>{const b=await page.screenshot({type:'jpeg',quality:62,timeout:90000}),s=b.toString('base64'),N=6000;const name=`${group}-${n}`;for(let i=0,k=0;i<s.length;i+=N,k++)console.log(`@@PIC ${name} ${k} ${Math.ceil(s.length/N)} ${s.slice(i,i+N)}`);say('pic',name,b.length);},
   step:async(n,f)=>{try{say('step',n);await f();}catch(e){say('FAILED',n,String(e.message).slice(0,400).replace(/\n/g,' '));await q.shot('failed-'+n).catch(()=>{});}},
   // what covers what: every visible box of the page over the field, with small targets counted
   audit:async n=>say('AUDIT',n,JSON.stringify(await page.evaluate(()=>{const W=innerWidth,H=innerHeight,vis=e=>{const r=e.getBoundingClientRect();if(r.width<2||r.height<2||r.right<0||r.bottom<0||r.left>W||r.top>H)return null;const c=getComputedStyle(e);return c.visibility==='hidden'||c.opacity==='0'?null:r;};
     const b=[...document.querySelectorAll('button,select,input,[role=button],a[href]')].map(e=>[e,vis(e)]).filter(x=>x[1]&&x[0].checkVisibility?.()!==false);const small=b.filter(([e,r])=>Math.min(r.width,r.height)<40),tiny=b.filter(([e,r])=>Math.min(r.width,r.height)<30);
     return {W,H,buttons:b.length,under40:small.length,under30:tiny.length,tiny:tiny.slice(0,14).map(([e,r])=>(e.textContent||e.getAttribute('aria-label')||e.className).trim().slice(0,14)+' '+Math.round(r.width)+'x'+Math.round(r.height))};})))};
  await q.until(()=>{const s=document.querySelector('#splash'),b=s?.querySelector('.splash-start');return !s||s.classList.contains('out')||b&&!b.hidden;},240000);
  if(await page.locator('.splash-start:visible').count())await page.evaluate(()=>document.querySelector('.splash-start').click());
  await q.until(()=>window.__yard?.eng?.ready&&(!document.querySelector('#splash')||document.querySelector('#splash').classList.contains('out')),180000);await q.wait(1200);say('ready',size,await page.evaluate(()=>[innerWidth,innerHeight,!!window.KSRotate?.on,matchMedia('(pointer: coarse)').matches,!!__yard.view?.()]));
  return q;};
 const camp=async(q,stage)=>{await q.js(stage=>{const R=Rts;const s=R.campaignNew(Date.now());if(stage!=='assign')R.campaignAdvance(s,'assign');if(stage==='mock')R.campaignAdvance(s,'helm');s.saved=Date.now();localStorage.setItem('yard.campaign.v1',JSON.stringify(R.storedDesignsOut({version:1,slots:[s,null,null]})));},stage);
  await q.js(()=>{__yard.title.show();document.querySelector('[data-title-mode="top"]').click();});await q.click('[data-title-mode="campaign"]');await q.js(()=>{const b=document.querySelector('[data-camp="continue"]');b.disabled=false;b.click();});await q.click('[data-camp^="load:0"]');};
 const G={
  async help(){
   const q=await open('land');
   await q.step('mock',async()=>{await camp(q,'mock');await q.until(()=>{const b=document.querySelector('#campBox');return b&&!b.hidden;},240000);await q.wait(4000);await q.shot('01-mock-talk');await q.tap(560,200);await q.wait(600);await q.shot('02-mock-talk-field-touched');
    await q.js(()=>document.querySelector('[data-camp-act="talk"]')?.click());await q.js(()=>document.querySelector('#campBox [data-camp-act="skip"]')?.click());await q.until(()=>{const b=document.querySelector('#vtut');return b&&!b.hidden;},30000);await q.wait(1500);await q.shot('03-mock-guide');await q.audit('mock guide');await q.tap(620,250);await q.wait(500);await q.shot('04-mock-guide-field-touched');
    await q.click('#trialHud [data-spec="orders"],#trialHud .th-orders,[data-spec=orders]').catch(()=>{});await q.wait(1500);await q.shot('05-mock-orders-open');await q.wait(1500);await q.shot('05b-mock-next-step');});
   await q.step('mock-run',async()=>{for(let i=0;i<4;i++){await q.js(()=>{const b=document.querySelector('[data-vtut="max"]');if(b)b.click();document.querySelector('#vtut [data-vtut="auto"]')?.click();});await q.wait(2500);}await q.shot('06-mock-begun');await q.tap(620,250);await q.wait(8000);await q.shot('07-mock-fighting');});
   await q.context.close();
   const h=await open('land');
   await h.step('helm',async()=>{await camp(h,'helm');await h.until(()=>{const b=document.querySelector('#campBox');return b&&!b.hidden;},240000);await h.wait(3000);await h.shot('10-helm-talk');await h.tap(560,180);await h.shot('11-helm-talk-field-touched');await h.js(()=>document.querySelector('[data-camp-act="talk"]')?.click());await h.js(()=>document.querySelector('#campBox [data-camp-act="skip"]')?.click());await h.until(()=>{const b=document.querySelector('#vtut');return b&&!b.hidden;},30000);await h.wait(1500);await h.shot('12-helm-guide');await h.audit('helm guide');await h.tap(440,120);await h.wait(500);await h.shot('13-helm-guide-field-touched');});
   await h.context.close();
   const d=await open('port');
   await d.step('design-tutorial',async()=>{await d.js(()=>{__yard.title.show();document.querySelector('[data-title-mode="top"]').click();});await d.click('[data-title-mode="sandbox"]');await d.click('[data-title-mode="design"]');await d.click('[data-tut="start"]');await d.wait(9000);await d.shot('20-design-tutorial');await d.js(()=>document.querySelector('#tut [data-tut="next"]').click());await d.wait(2500);await d.shot('21-design-tutorial-2');await d.tap(200,420);await d.wait(1500);await d.shot('22-design-tutorial-field-touched');});
   await d.context.close();
   const g=await open('land');await g.step('ground',async()=>{await g.js(()=>{__yard.title.show();document.querySelector('[data-title-mode="top"]').click();});await g.click('[data-title-mode="sandbox"]');await g.click('[data-gnd="drill"]');await g.wait(3000);await g.js(()=>[...document.querySelectorAll('#gndView button')].find(e=>/始める/.test(e.textContent))?.click());await g.settle();await g.shot('30-ground');await g.tap(300,250);await g.wait(700);await g.shot('31-ground-field-touched');});await g.context.close();
  },
  async helpdesk(){const q=await open('desk');
   await q.step('fleet-tutorial',async()=>{await q.js(()=>{__yard.title.show();document.querySelector('[data-title-mode="top"]').click();});await q.click('[data-title-mode="sandbox"]');await q.click('[data-title-mode="voyage"]');await q.click('[data-vtut="start"]');await q.until(()=>{const b=document.querySelector('#vtut');return b&&!b.hidden;},240000);await q.settle();await q.shot('01-fleet-tutorial');await q.tap(900,420);await q.shot('02-fleet-tutorial-touched');});
   await q.context.close();},
  async title(){for(const s of ['land','port']){const q=await open(s);
   await q.step('title',async()=>{await q.shot(s+'-01-title');await q.audit('title');await q.js(()=>{__yard.title.show();document.querySelector('[data-title-mode="top"]').click();});await q.click('[data-title-mode="sandbox"]');await q.shot(s+'-02-sandbox');await q.click('[data-title-mode="voyage"]');await q.shot(s+'-03-missions');
    await q.click('[data-title="fleetbattle"]');await q.wait(3500);await q.shot(s+'-04-map');await q.audit('map');await q.click('[data-mm-mode="fleet"]');await q.wait(1500);await q.shot(s+'-05-map-fleet');await q.click('[data-mm-fleet="go"]');await q.until(()=>document.querySelector('#voySetup:not([hidden]) [data-voy="tab:orbat"]'),30000);await q.wait(3500);await q.shot(s+'-06-setup');await q.audit('setup');});
   for(const t of ['orbat','sortie','faction'])await q.step('tab-'+t,async()=>{await q.click(`#voySetup [role="tab"][data-voy="tab:${t}"]`,8000);await q.wait(1500);await q.shot(s+'-07-'+t);await q.audit(t);});
   await q.context.close();}},
  async battle(){const q=await open('land');
   await q.step('setup',async()=>{await q.js(()=>{__yard.title.show();document.querySelector('[data-title-mode="top"]').click();});await q.click('[data-title-mode="sandbox"]');await q.click('[data-title-mode="voyage"]');await q.click('[data-vtut="start"]');await q.until(()=>{const b=document.querySelector('#vtut');return b&&!b.hidden;},240000);await q.settle();await q.js(()=>document.querySelector('[data-vtut="close"]')?.click());await q.wait(1000);await q.shot('01-3d-over-ops');await q.audit('3d+ops');});
   await q.step('jump',async()=>{const b=await q.js(()=>[...document.querySelectorAll('#voyage button,#trialHud button')].filter(e=>e.getClientRects().length).map(e=>[...e.attributes].filter(a=>a.name.startsWith('data-')).map(a=>a.name+'='+a.value).join(',')+' '+e.textContent.trim().slice(0,16)));say('BUTTONS',JSON.stringify(b));});
   await q.context.close();
   const m=await open('land');
   await m.step('mock',async()=>{await camp(m,'mock');await m.until(()=>{const b=document.querySelector('#campBox');return b&&!b.hidden;},240000);await m.wait(3000);await m.js(()=>document.querySelector('#campBox [data-camp-act="skip"]')?.click());await m.until(()=>{const b=document.querySelector('#vtut');return b&&!b.hidden;},30000);for(let i=0;i<4;i++){await m.js(()=>{document.querySelector('[data-vtut="max"]')?.click();document.querySelector('#vtut [data-vtut="auto"]')?.click();});await m.wait(2500);}
     await m.js(()=>{document.querySelector('#vtut').style.visibility='hidden';});await m.wait(5000);await m.shot('10-orders-open');await m.audit('orders open');
     await m.js(()=>document.querySelector('#voySide [data-vtab=wings]')?.click());await m.wait(800);await m.shot('11-wings');
     await m.js(()=>document.querySelector('#voySide [data-vtab=ships]')?.click());await m.wait(600);await m.js(()=>document.querySelector('#voySide [data-vunit]')?.click());await m.wait(1200);await m.shot('12-one-ship');await m.audit('one ship');
     await m.js(()=>(document.querySelector('#voySide [data-vgo=fullops]')||document.querySelector('[data-vgo=fulltac]'))?.click());await m.wait(1500);await m.shot('13-full');await m.audit('full');
     say('BUTTONS',JSON.stringify(await m.js(()=>[...document.querySelectorAll('#voyage button,#trialHud button')].filter(e=>e.getClientRects().length).map(e=>[...e.attributes].filter(a=>a.name.startsWith('data-')).map(a=>a.name+'='+a.value).join(',')+' '+e.textContent.trim().slice(0,16)))));});
   await m.step('pilot',async()=>{await m.js(()=>{document.querySelector('#voySide [data-vpilot]')?.click();});await m.wait(12000);await m.shot('14-pilot');await m.audit('pilot');});
   await m.context.close();},
  async design(){for(const s of ['port','land','desk']){const q=await open(s);
   await q.step('open',async()=>{await q.js(()=>__yard.openExample('dreadnaught_vwing'));await q.until(()=>__yard.ship&&__yard.stats,240000);await q.js(()=>__yard.title.hide?.());await q.wait(6000);await q.shot(s+'-01-design');await q.audit('design '+s);
    say('BUTTONS',JSON.stringify(await q.js(()=>[...document.querySelectorAll('#app button')].filter(e=>e.getClientRects().length).map(e=>(e.id?'#'+e.id+' ':'')+[...e.attributes].filter(a=>a.name.startsWith('data-')).map(a=>a.name+'='+a.value).join(',')+' '+e.textContent.trim().slice(0,16)))));});
   for(const w of ['new','edit','zones','list'])await q.step(w,async()=>{await q.js(w=>__yard.designUIOpen(w),w);await q.wait(1800);await q.shot(s+'-02-'+w);await q.audit(w);await q.js(()=>__yard.designUIClose?.());await q.wait(300);});
   await q.step('menu',async()=>{await q.click('#btnMenu',5000);await q.wait(1200);await q.shot(s+'-03-menu');});
   await q.context.close();}},
  async trial(){const q=await open('land');
   await q.step('trial',async()=>{await q.js(()=>__yard.openExample('dreadnaught_vwing'));await q.until(()=>__yard.ship&&__yard.stats,240000);await q.wait(4000);await q.js(()=>{__yard.title.hide();return __yard.trialStart({});});await q.settle();await q.wait(4000);await q.shot('01-trial');await q.audit('trial');});
   await q.context.close();
   for(const s of ['port','land']){const g=await open(s);await g.step('ground',async()=>{await g.js(()=>{__yard.title.show();document.querySelector('[data-title-mode="top"]').click();});await g.click('[data-title-mode="sandbox"]');await g.click('[data-gnd="drill"]');await g.wait(4000);await g.shot(s+'-10-ground-setup');await g.audit('ground setup');const go=await g.js(()=>{const b=[...document.querySelectorAll('#gndView button')].map(e=>[...e.attributes].filter(a=>a.name.startsWith('data-')).map(a=>a.name+'='+a.value).join(',')+' '+e.textContent.trim().slice(0,20));return b;});say('BUTTONS',JSON.stringify(go));await g.js(()=>{const b=[...document.querySelectorAll('#gndView button')].find(e=>/開始|始める|降下/.test(e.textContent)&&e.getClientRects().length);b?.click();});await g.wait(25000);await g.shot(s+'-11-ground');await g.audit('ground');});await g.context.close();}}
 };
 await G[group]();await browser.close();
})().catch(e=>{console.error(e);process.exit(1);});
