#!/usr/bin/env node
// Pictures of the game's screens at an iPhone's size, written into the job's log as base64 (one line a piece). Not part of the game.
// GROUP=help node ui-shots.cjs URL
const pw=require('playwright');const url=process.argv[2],group=process.env.GROUP||'help',kind=process.env.BROWSER||'chromium',T0=Date.now();
const say=(...a)=>console.log(`[${((Date.now()-T0)/1000).toFixed(0)}s]`,...a);
const SIZE={land:{width:874,height:402},port:{width:402,height:874},desk:{width:1440,height:900},se:{width:667,height:375}};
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
   shot:async n=>{let b;for(let i=0;!b;i++)try{b=await page.screenshot({type:'jpeg',quality:62,timeout:90000});}catch(e){if(i>2)throw e;say('again',n);}if(group==='rts'){require('fs').mkdirSync(__dirname+'/in',{recursive:true});require('fs').writeFileSync(__dirname+'/in/'+n+'.jpg',b);}const s=b.toString('base64'),N=6000;const name=`${group}-${n}`;for(let i=0,k=0;i<s.length;i+=N,k++)console.log(`@@PIC ${name} ${k} ${Math.ceil(s.length/N)} ${s.slice(i,i+N)}`);say('pic',name,b.length);},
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
 const MOCK=()=>require('fs').readFileSync(__dirname+'/mock.js','utf8');
 const RTS=()=>require('fs').readFileSync(__dirname+'/rts.js','utf8');
 const fm=async size=>{const d=await open(size);const home=()=>d.js(()=>{__yard.title.show();document.querySelector('[data-title-mode="top"]').click();});
  await d.step('home',async()=>{await d.js(()=>__yard.openExample('imperial2'));await d.until(()=>__yard.ship&&__yard.stats&&/Imperial II/.test(__yard.ship.name),240000);await d.settle();await home();await d.until(()=>!!__yard.view()._lastDrawOptions?.holo,60000).catch(()=>say('no hologram'));await d.wait(2500);await d.js(()=>{const s=document.createElement('style');s.textContent='.app *{visibility:hidden!important}.app #cv{visibility:visible!important}';document.head.appendChild(s);});await d.js(()=>{const b=document.querySelector('.thome [data-title="sortie"]');b.querySelector('b').textContent='サンドボックス';b.querySelector('svg').innerHTML='<path d="M4 8l8-4 8 4-8 4zM4 8v8l8 4 8-4V8M12 12v8"/>';});await d.wait(300);await d.shot('m0');
   await d.js(()=>{document.querySelector('.thome').hidden=true;const g=document.createElement('div');g.className='tmenu-group';g.innerHTML='<button type="button" class="tmenu tback"><b>← サンドボックス</b><span>最初の画面に戻る</span></button><button type="button" class="tmenu"><b>編成</b><span>任務群、航空隊、地上部隊を作る</span></button><button type="button" class="tmenu"><b>艦隊戦</b><span>編成を組み合わせて戦う</span></button>';document.querySelector('#titleMenu').appendChild(g);});await d.wait(400);await d.shot('m1');});
  await d.step('mock',async()=>{const fs=require('fs');await d.js(([js,data])=>{window.__fmData=data;const s=document.createElement('script');s.textContent=js;document.head.appendChild(s);},[fs.readFileSync(__dirname+'/mock-form.js','utf8'),JSON.parse(fs.readFileSync(__dirname+'/data.json','utf8'))]);
   if(size==='port')await d.js(()=>{document.body.classList.add('gnd-up');window.KSRotate?.update();});await d.wait(800);say('SIZE',await d.js(()=>[innerWidth,innerHeight,!!KSRotate.on]));for(const k of ['tg','air','gnd','fit','battle']){await d.js(([k,p])=>__fm(k,p),[k,size==='port']);await d.wait(1500);await d.shot(k);say('OVER',k,JSON.stringify(await d.js(()=>[...document.querySelectorAll('#fm *')].filter(e=>(e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+2)&&getComputedStyle(e).overflowX!=='visible'&&e.clientWidth).map(e=>e.className+' '+(e.scrollWidth-e.clientWidth)+'/'+(e.scrollHeight-e.clientHeight)+':'+e.textContent.slice(0,24)).slice(0,20))),JSON.stringify(await d.js(()=>[...document.querySelectorAll('#fm img')].filter(i=>!i.naturalWidth).map(i=>i.src.split('/').slice(-2)[0]))));}});
  await d.context.close();};
 const G={fmPort:()=>fm('port'),fmLand:()=>fm('land')};
 await G[group]();await browser.close();
})().catch(e=>{console.error(e);process.exit(1);});
