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
   shot:async n=>{let b;for(let i=0;!b;i++)try{b=await page.screenshot({type:'jpeg',quality:62,timeout:90000});}catch(e){if(i>2)throw e;say('again',n);}if(false){require('fs').mkdirSync(__dirname+'/in',{recursive:true});require('fs').writeFileSync(__dirname+'/in/'+n+'.jpg',b);}const s=b.toString('base64'),N=6000;const name=`${group}-${n}`;for(let i=0,k=0;i<s.length;i+=N,k++)console.log(`@@PIC ${name} ${k} ${Math.ceil(s.length/N)} ${s.slice(i,i+N)}`);say('pic',name,b.length);},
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
 const G={
  async siege(){const m=await open('land');
   await m.step('start',async()=>{await m.js(()=>{const c=Rts.createWorld;Rts.scenarioWorld=(sc,_d,mk)=>{const designs=['imperial2','procursator','recusant','munificent'].map(k=>{const d=mk({key:k});return {...d,p:!d.p||d.p.catalogOnly?Core.emptyDesignProfile(Core.referenceSpeedProfile(YardFleetData.designs[k].p,k)):d.p};});
      const K=Rts.exampleCraftKeys;
      const force=(f,n)=>{const out=[];while(n>0){const r=Rts.makeRegiment(f,`第${out.length+1}連隊`);r.battalions=r.battalions.map(b=>({...b,companies:b.companies.filter(()=>n-->0)})).filter(b=>b.companies.length);out.push(r);}return out;};
      const S=(design,name,q={})=>({design,name,air:q.air||[],ground:q.ground||[],troops:0,landers:[]}),F=(l,n)=>({ctgs:[{name:n,tgs:[{name:n,ships:l}]}]});
      const A=['アヴェンジャー','デヴァステイター','チャイメラ'].map(n=>S('imperial2',n,{air:[[K.tie_ln_remodel,12],[K.tie_ln_remodel,12],[K.tie_ln_remodel,12],[K.tie_ln_remodel,12],[K.tie_in_remodel,12],[K.tie_sa,12]].map(([craft,n])=>({craft,n}))})).concat(['ブレイザー','ガーディアン'].map(n=>S('procursator',n,{ground:force('empire',12),air:[{craft:K.zeta_carryall,n:12},{craft:K.gamma_transport,n:2}]})));
      const w=c({region:'kuat',seed:4,designs,siege:{attacker:0,fort:3},sides:[{faction:'empire',ai:false},{faction:'cis',ai:true}],fleets:[F(A,'第1艦隊'),F([S('recusant','シナジー'),S('munificent','レバレッジ')],'守備艦隊')]});window.__ws={w};return w;};
     __yard.title.show();document.querySelector('[data-title-mode="top"]').click();});
    await m.js(()=>document.querySelector('[data-title-mode="voyage"]')?.click());await m.wait(2500);say('BTN',JSON.stringify(await m.js(()=>[...document.querySelectorAll('button')].filter(b=>b.getClientRects().length).map(b=>JSON.stringify(b.dataset)+b.textContent.trim().slice(0,16)).slice(0,40))));if(await m.js(()=>!!document.querySelector('[data-title="fleetbattle"]')))await m.click('[data-title="fleetbattle"]');await m.wait(3000);if(await m.js(()=>!!document.querySelector('[data-mm-fleet="go"]')))await m.click('[data-mm-fleet="go"]',60000);await m.wait(4000);say('BTN2',JSON.stringify(await m.js(()=>[...document.querySelectorAll('button')].filter(b=>b.getClientRects().length).map(b=>JSON.stringify(b.dataset)+b.textContent.trim().slice(0,12)+(b.disabled?'×':'')).slice(0,60))));await m.shot('0-setup');await m.click('[data-voy="start"]',240000);await m.wait(2500);if(await m.js(()=>!!document.querySelector('[data-opr="none"]'))){await m.shot('0-plan');await m.click('[data-opr="none"]');}await m.until(()=>window.__ws,240000);say('world');
    await m.until(()=>__yard.trial.on&&__yard.trial.battle?.spectate,300000);await m.js(()=>document.querySelector('[data-spec="speed:0"],[data-spec="pause"]')?.click());await m.settle();await m.wait(800);await m.shot('0-start');});
   const info=()=>m.js(()=>{const {w}=window.__ws,L=w.siege.landing,sys=w.siege.sys;return JSON.stringify({t:w.time,land:L?.b.time,fly:Rts.groundHooks.landers(w,sys).length,wing:Rts.siegeInfo(w)?.wing,shots:w.skyGuns?.[0]?.shots,ships:[...w.units.values()].map(u=>u.name+' '+u.sys+' '+u.pos.map(v=>Math.round(v/1000))+(u.out?' out':'')+(u.dead?' dead':'')),res:w.result});});
   const run=(s)=>m.js(s=>{const {w}=window.__ws;for(let i=0;i<s*4&&!w.result;i++)Rts.step(w,.25);},s);
   const follow=n=>m.js(n=>{const t=__yard.trial,u=[...window.__ws.w.units.values()].find(u=>u.name===n);for(let i=0;i<9&&t.battle.follow!==u.id;i++)document.querySelector('[data-spec="next"]')?.click();return [t.battle.follow,u.id,t.specCam].join();},n);
   await m.step('landing',async()=>{say('INFO',await info());await run(60);const q=await m.js(()=>{const {w}=window.__ws,g=[...w.groups.values()].find(g=>g.side===0),r=Ground.orderLanding(w,g.id);return r.landing?'ok':JSON.stringify(r);});say('LAND',q);
     await m.js(()=>document.querySelector('[data-spec="speed:0"]')?.click());await run(26);say('INFO',await info());say('FOLLOW',await follow('ブレイザー'));await m.js(()=>document.querySelector('[data-spec="cam:chase"]')?.click());await m.wait(6000);await m.shot('1-leave');await m.js(()=>document.querySelector('[data-spec="cam:fleet"]')?.click());await m.wait(4000);await m.shot('2-fleet');await m.audit('fleet');});
   await m.step('down',async()=>{await m.js(()=>{const v=__yard.view();__yard.title;window.__cam=setInterval(()=>{v.cam.ph=.02;v.cam.r=9000;v.cam.fov=.72;},16);const st=document.createElement('style');st.id='hid';st.textContent='body>*:not(canvas):not(:has(canvas)){visibility:hidden!important}';document.head.appendChild(st);});await run(60);await m.wait(9000);await m.shot('2a-down-after');
     await m.js(()=>{const w=window.__ws.w;window.__over=w.over;w.over=null;});await m.wait(9000);await m.shot('2b-down-before');await m.js(()=>{const w=window.__ws.w;w.over=window.__over;clearInterval(window.__cam);document.querySelector('#hid').remove();});await m.wait(3000);await m.shot('2c-again');});
   await m.step('map',async()=>{await m.js(()=>document.querySelector('[data-spec="orders"],[data-deck="map"],[data-deck="cmd:map"]')?.click());await m.wait(2500);await m.shot('3-map');say('BTN',JSON.stringify(await m.js(()=>[...document.querySelectorAll('button')].filter(b=>b.getClientRects().length).map(b=>JSON.stringify(b.dataset)+b.textContent.trim().slice(0,12)).slice(0,60))));
     await m.js(()=>document.querySelector('[data-vtab="wings"],[data-vgo="fulltac"]')?.click());await m.wait(1500);await m.shot('4-map2');});
   await m.step('mid',async()=>{await run(150);say('INFO',await info());await m.wait(3000);await m.shot('5-mid');});
   await m.step('ground',async()=>{await m.js(()=>document.querySelector('[data-spec="siege"]')?.click());await m.wait(2500);await m.shot('6-siege');await m.settle();await m.wait(20000);await m.shot('7-ground');say('BTN',JSON.stringify(await m.js(()=>[...document.querySelectorAll('button')].filter(b=>b.getClientRects().length).map(b=>JSON.stringify(b.dataset)+b.textContent.trim().slice(0,12)).slice(0,50))));});
   await m.context.close();},
 };
 await G[group]();await browser.close();
})().catch(e=>{console.error(e);process.exit(1);});
