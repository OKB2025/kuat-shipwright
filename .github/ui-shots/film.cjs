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

 const fs=require('fs');fs.mkdirSync('frames',{recursive:true});let nf=0;
 const film=async(q)=>{for(let i=0;;i++)try{const b=await q.page.screenshot({type:'jpeg',quality:88,timeout:60000});fs.writeFileSync('frames/'+String(nf++).padStart(4,'0')+'.jpg',b);return;}catch(e){if(i>2)throw e;}};
 const sim=async(q,frames,per)=>{for(let k=0;k<frames;k++){await q.js(per=>{const w=__voy.voy.w;for(let i=0;i<per;i++)Rts.tick(w,.25);return new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));},per);await film(q);}};
 const still=async(q,frames)=>{for(let k=0;k<frames;k++)await film(q);};
 const cam=(q,ph,th,r)=>q.js(([ph,th,r])=>{const v=__yard.view();if(ph!=null)v.cam.ph=ph;if(th!=null)v.cam.th=th;if(r!=null)v.cam.r=r;return new Promise(r=>setTimeout(r,120));},[ph,th,r]);
 const mid=q=>q.js(()=>{const t=__yard.trial,B=t.battle,v=__yard.view(),us=[...__voy.voy.w.units.values()].filter(u=>u.side===0&&u.sys===t.rts.sys&&u.id!==__voy.voy.w.campaign?.base),c=[0,1,2].map(k=>us.reduce((a,u)=>a+u.pos[k],0)/us.length),M=(R,p)=>[0,1,2].map(i=>R[i]*p[0]+R[3+i]*p[1]+R[6+i]*p[2]);const p=v.project(M(B.E,c).map((x,i)=>x+B.O[i]-t.P[i]));return [p[0],p[1],innerHeight];});
 // x,y: shares of the half height of the screen from the fleet's middle (y up)
 const press=async(q,x,y,hold=12)=>{const [cx,cy,H]=await mid(q),X=Math.max(70,Math.min(800,cx+x*H/2)),Y=Math.max(8,Math.min(390,cy-y*H/2));await q.page.mouse.move(X,Y);await q.page.mouse.down();await q.js(([X,Y])=>{const e=document.createElement('i');e.id='fing';e.style.cssText='position:fixed;z-index:99999;width:34px;height:34px;border-radius:50%;background:rgba(255,255,255,.35);border:2px solid rgba(255,255,255,.8);pointer-events:none;left:'+(X-17)+'px;top:'+(Y-17)+'px';document.body.appendChild(e);},[X,Y]);await q.wait(200);await still(q,hold);await q.shot('held-'+nf);await q.page.mouse.up();await q.js(()=>document.querySelector('#fing')?.remove());
  say('ORDER',await q.js(()=>JSON.stringify([...__voy.voy.w.groups.values()].filter(g=>g.side===0).map(g=>[g.name,g.order]))));};
 const state=async q=>say('STATE',await q.js(()=>JSON.stringify([...__voy.voy.w.units.values()].filter(u=>u.side===0).map(u=>[u.name,u.pos.map(x=>Math.round(x/100)/10),+(u.climb||0).toFixed(2),+u.yaw.toFixed(2),Math.round(Math.hypot(...(u.velocity||[0,0,0]))),!!u.lastBump]))));
 const begin=async()=>{const m=await open('land');await camp(m,'dock');await m.until(()=>{const b=document.querySelector('#campBox');return b&&!b.hidden;},240000);await m.wait(2500);await m.js(()=>{for(const s of ['[data-camp-act="talk"]','[data-camp-act="skip"]'])document.querySelector('#campBox '+s)?.click();const b=document.querySelector('#campBox');if(b)b.style.display='none';if(__voy.voy.speed)document.querySelector('[data-spec="pause"]')?.click();});
  await m.wait(1200);await m.js(()=>{const w=__voy.voy.w,us=[...w.units.values()].filter(u=>u.side===0&&u.p.len<9000&&!u.base);for(let i=0;i<120;i++)Rts.tick(w,.25);});await m.js(()=>document.querySelector('[data-deck^="tag:g"]')?.click());await m.wait(1500);say('CAM',await m.js(()=>JSON.stringify([__yard.view().cam.r,__yard.view().cam.ph,__yard.view().cam.th,__voy.voy.speed,[...__voy.voy.w.units.values()].map(u=>[u.name,u.side,u.pos.map(Math.round),Math.round(u.p.len)])])));return m;};
 // the tutorial's box and its arrow are only hidden (closing it opens the campaign's menu); the view goes to the group as its key pressed twice does
 const clean=m=>m.js(()=>{const e=document.createElement('style');e.textContent='#vtut,#vtutHi,.vt-hi{display:none!important}';document.head.appendChild(e);for(let i=0;i<2;i++)document.querySelector('[data-deck^="tag:g"]')?.click();return new Promise(r=>setTimeout(r,2500));});
 const skip=(q,s)=>q.js(s=>{const w=__voy.voy.w;for(let i=0;i<s*4;i++)Rts.tick(w,.25);return new Promise(r=>setTimeout(r,400));},s);
 const run=(name,f)=>async()=>{const m=await begin();await clean(m);await cam(m,.62,null,5200);await m.wait(600);await m.shot('start');say('AT',JSON.stringify(await mid(m)));await m.step(name,async()=>{await still(m,4);await f(m);await state(m);await m.shot('last');});await m.context.close();};
 const G={
  up:run('up',async m=>{const th=await m.js(()=>__yard.view().cam.th);await press(m,.12,.72,10);await sim(m,16,3);for(let k=1;k<=12;k++){await cam(m,.62-k*.035,th+k*.05);await sim(m,1,3);}await sim(m,16,3);}),
  down:run('down',async m=>{const th=await m.js(()=>__yard.view().cam.th);await cam(m,.2);await m.wait(300);await press(m,.3,-.4,2);await press(m,.4,.45,1);await skip(m,70);await cam(m,.16,th+.9,5200);await m.wait(300);await state(m);nf=0;fs.readdirSync('frames').forEach(f=>fs.unlinkSync('frames/'+f));await still(m,4);await press(m,.45,-.4,10);await sim(m,42,3);}),
  turn:run('turn',async m=>{await press(m,.6,.1,8);await sim(m,24,3);await state(m);await press(m,-.1,.72,8);await sim(m,26,3);}),
  view:run('view',async m=>{const th=await m.js(()=>__yard.view().cam.th);await press(m,.1,.3,6);await sim(m,12,3);for(let k=1;k<=18;k++){await cam(m,.62-k*.024,th+k*.06);await sim(m,1,1);}await press(m,-.45,.4,8);await sim(m,26,3);}),
 };
 await G[group]();await browser.close();
})().catch(e=>{console.error(e);process.exit(1);});
