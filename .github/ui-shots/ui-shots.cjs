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
   shot:async n=>{let b;for(let i=0;!b;i++)try{b=await page.screenshot({type:'jpeg',quality:62,timeout:90000});}catch(e){if(i>2)throw e;say('again',n);}if(group==='rts'){require('fs').mkdirSync(__dirname+'/in',{recursive:true});require('fs').writeFileSync(__dirname+'/in/'+n+'.jpg',b);}const s=b.toString('base64'),N=6000;const name=`${process.env.VER}-${group}-${n}`;for(let i=0,k=0;i<s.length;i+=N,k++)console.log(`@@PIC ${name} ${k} ${Math.ceil(s.length/N)} ${s.slice(i,i+N)}`);say('pic',name,b.length);},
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
 const unseen=async size=>{const m=await open(size);await m.step('unseen-'+size,async()=>{
   // the world of the tutorial, begun in a system nobody lives in, with the enemy in that system too
   await m.js(()=>{const c=Rts.createWorld;Rts.createWorld=o=>{const w=c(o);try{const S=w.sector,sd=w.sides[0],homes=[...sd.home,...w.sides[1].home],nb=i=>S.systems[i].links.map(k=>S.edges[k]).map(e=>e.a===i?e.b:e.a);
      const X=S.systems.filter(s=>!s.inhabited&&!homes.includes(s.id)&&nb(s.id).some(n=>sd.home.includes(n))&&nb(s.id).length>1)[0]??S.systems.filter(s=>!s.inhabited&&!homes.includes(s.id))[0];
      for(const g of w.groups.values())if(g.side===0)g.sys=X.id;for(const u of w.units.values())if(u.side===0)u.sys=X.id;for(const q of w.squads.values())if(q.side===0)q.sys=X.id;sd.start=X.id;window.__X=X.id;}catch(e){console.error(e);}return w;};});
   await m.js(()=>{__voy.tut();});await m.until(()=>{const b=document.querySelector('#vtut');return b&&!b.hidden;},240000);await m.until(()=>__yard.trial.on&&__yard.trial.battle?.spectate,300000);await m.settle();await m.js(()=>document.querySelector('[data-vtut="close"]')?.click());
   const at=(d,s)=>m.js(([d,s])=>{const v=__voy.voy,w=v.w,X=window.__X;v.speed=0;const own=[...w.units.values()].filter(u=>u.side===0),foe=[...w.units.values()].filter(u=>u.side===1);
      for(const g of w.groups.values()){g.order={type:'hold'};if(g.side===1){g.sys=X;g.spool=null;g.waitJump=null;}}for(const x of w.wings.values())if(x.side===1)x.sys=X;
      const p=own[0].pos;foe.forEach((u,i)=>{u.sys=X;delete u.jump;u.pos=[p[0]+d,p[1]+i*300,p[2]+i*3000];u.velocity=[0,0,0];});if(d>1e6){w.sides[0].contacts.clear();w.events.length=0;v.notes=[];}
      for(let i=0;i<s;i++)Rts.step(w,1);return JSON.stringify({t:w.time,sys:w.sector.systems[X].name,contacts:[...w.sides[0].contacts.values()].map(c=>[c.sys,c.ships,c.least,c.exact,c.time]),battle:[...w.battles.keys()],engaged:Rts.engaged?.(w,0,X),ev:w.events.filter(e=>!e.combat).map(e=>e.text).slice(-8),out:[...w.squads.values()].filter(q=>q.side===0&&q.state!=='docked').length});},[d,s]);
   const both=async n=>{await m.wait(2500);await m.shot(n+'-3d');await m.js(()=>{document.querySelector('#trialHud [data-spec=orders]')?.click();});await m.wait(1200);await m.js(()=>{const v=__voy.voy;v.sel.sys=window.__X;v.sel.group=null;v.side=true;__voy.go('fullops');});await m.wait(1200);await m.js(()=>{const v=__voy.voy,w=v.w;__voy.render?.();});await m.wait(2000);await m.shot(n+'-map');say('AT',n,await m.js(()=>JSON.stringify({screen:__voy.voy.screen,hidden:document.querySelector('#voyage').hidden,side:document.querySelector('#voySide')?.innerText.slice(0,500),hud:document.querySelector('#trialHud')?.innerText.slice(0,300)})));await m.js(()=>{__voy.go('3d');});await m.wait(1200);};
   say('FAR',await m.js(()=>{const v=__voy.voy,w=v.w,S=w.sector,X=window.__X;v.speed=0;const homes=[...w.sides[0].home,...w.sides[1].home],Y=S.systems.filter(s=>s.inhabited&&s.id!==X&&!homes.includes(s.id)).sort((a,b)=>Rts.routeCost(S,X,a.id)-Rts.routeCost(S,X,b.id))[2];
      for(const g of w.groups.values()){g.order={type:'hold'};if(g.side===1){g.sys=Y.id;g.spool=null;g.arrivedAt=w.time;}}for(const u of w.units.values())if(u.side===1){u.sys=Y.id;delete u.jump;u.velocity=[0,0,0];}w.sides[0].contacts.clear();w.events.length=0;v.notes=[];
      for(let i=0;i<260;i++)Rts.step(w,1);const gone=[...w.sides[0].contacts.values()].map(c=>[S.systems[c.sys].name,c.ships,c.time]);/* they leave, and what was told stays */for(const g of w.groups.values())if(g.side===1)g.sys=S.systems.find(s=>s.id!==X&&!s.inhabited&&!homes.includes(s.id)&&Rts.routeCost(S,Y.id,s.id)>40).id;for(const u of w.units.values())if(u.side===1)u.sys=w.groups.get(u.group).sys;for(let i=0;i<200;i++)Rts.step(w,1);
      return JSON.stringify({at:Y.name,told:gone,now:[...w.sides[0].contacts.values()].map(c=>[S.systems[c.sys].name,c.ships,Math.round(w.time-c.time)]),ev:w.events.filter(e=>!e.combat).map(e=>e.text).slice(-6)});}));await both('0-far');say('WORLD',await at(4e7,150));await both('1-unseen');say('WORLD',await at(4e4,25));await both('2-found');});await m.context.close();};
 const recon=async size=>{const m=await open(size);await m.step('recon-'+size,async()=>{
   await m.js(()=>{const c=Rts.createWorld;Rts.createWorld=o=>{const w=c(o);window.__w=w;return w;};__voy.tut();});await m.until(()=>{const b=document.querySelector('#vtut');return b&&!b.hidden;},240000);await m.until(()=>__yard.trial.on&&__yard.trial.battle?.spectate,300000);await m.settle();await m.js(()=>document.querySelector('[data-vtut="close"]')?.click());
   const st=()=>m.js(()=>JSON.stringify({t:__voy.voy.w.time,on:!!__voy.voy.w.sides[0].recon,sys:__voy.voy.w.sector.systems.length,raids:[...__voy.voy.w.wings.values()].filter(x=>x.raid).map(x=>[x.name,x.raid.phase,x.raid.to]),groups:[...__voy.voy.w.groups.values()].filter(g=>g.side===0).map(g=>[g.name,g.role,g.sys]),side:document.querySelector('#voySide')?.innerText.slice(0,700)}));
   await m.js(()=>{const v=__voy.voy;v.speed=0;for(const u of v.w.units.values())if(u.side===1){u.sys=null;}document.querySelector('#trialHud [data-spec=orders]')?.click();});await m.wait(1000);
   await m.js(()=>{const v=__voy.voy;v.sel.sys=null;v.sel.group=null;v.sel.ctg=null;v.side=true;__voy.go('fullops');__voy.render?.();});await m.wait(2500);await m.js(()=>document.querySelector('[data-vrecon]')?.scrollIntoView({block:'start'}));await m.wait(400);await m.shot('0-before-'+size);say('A',await st());
   await m.click('[data-vact=recon]');await m.wait(500);await m.js(()=>{const w=__voy.voy.w;for(let i=0;i<60;i++)Rts.step(w,1);__voy.render?.();});await m.wait(2500);await m.js(()=>document.querySelector('[data-vrecon]')?.scrollIntoView({block:'start'}));await m.wait(400);await m.shot('1-out-'+size);say('B',await st());
   await m.click('[data-vact=reconoff]');await m.wait(800);say('C',await st());});await m.context.close();};
 const G={async recon(){await recon('land');await recon('port');},async land(){await unseen('land');},async port(){await unseen('port');},async desk(){await unseen('desk');}
 };
 await G[group]();await browser.close();
})().catch(e=>{console.error(e);process.exit(1);});
