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
  async live(){const m=await open('land');
   await m.step('fleet',async()=>{await m.js(()=>{const c=Rts.createWorld;Rts.createWorld=o=>{try{if(o.fleets?.[1]?.ctgs?.[0]?.name==='分離主義艦隊'){const q=o.fleets[0].ctgs[0],v=q.tgs[0].ships[0],d=q.tgs[0].ships[1],N=['アクィラ','インヴィクタ','フォルティス','ウィクトリクス','コンスタンス','アドアマス','レグルス','セレニタス','ウァレンス','プロスペル','ヌメン','アウダクス'];let i=0;const S=(x)=>({...x,name:N[i++]});q.tgs=[{name:'第1打撃群',formation:'wedge',ships:[S(v),S(d),S(d)]},{name:'第2打撃群',formation:'wedge',ships:[S(v),S(d),S(d)]},{name:'第3打撃群',formation:'abreast',ships:[S(d),S(d),S(d)]}];const e=o.fleets[1].ctgs[0].tgs[0],f=e.ships[0];e.ships=['シナジー','レバレッジ','アジェンダ','パラダイム','スキーム','マージン'].map(n=>({...f,name:n}));for(const s of o.sides)s.staff=true;}}catch(e){console.log('wrap',e);}return c(o);};__yard.title.show();document.querySelector('[data-title-mode="top"]').click();});
    await m.js(()=>document.querySelector('[data-title-mode="learn"]')?.click());await m.click('[data-vtut="start"]');await m.until(()=>{const b=document.querySelector('#vtut');return b&&!b.hidden;},240000);await m.until(()=>__yard.trial.on&&__yard.trial.battle?.spectate,300000);await m.settle();await m.js(()=>document.querySelector('[data-vtut="close"]')?.click());
    const info=()=>m.js(()=>{const w=__yard.trial.rts.w;return JSON.stringify({t:Math.round(w.time),I:Rts.stanceInfo(w,0)?.groups.map(g=>[g.name,g.act,g.now,g.why]),cards:Rts.cards(w,0).map(c=>[c.name,c.why]),pos:[...w.units.values()].map(u=>[u.name,u.sys,...u.pos.map(v=>Math.round(v/1000))].join(' '))});});
    // the enemy in front, 60 km off; the third group on its way here
    await m.js(()=>{const t=__yard.trial,w=t.rts.w,sys=t.rts.sys,us=[...w.units.values()],own=us.filter(u=>u.side===0),foe=us.filter(u=>u.side===1),mean=[0,1,2].map(k=>own.reduce((a,u)=>a+u.pos[k],0)/own.length),a=own[0].yaw,f=[Math.cos(a),Math.sin(a)];for(const g of w.groups.values())if(g.side===1){g.sys=sys;g.tf=null;}foe.forEach((u,i)=>{u.sys=sys;const x=46000+(i%2)*1200,z=(i-2.5)*2600;u.pos=[mean[0]+f[0]*x-f[1]*z,mean[1]+(i%3-1)*400,mean[2]+f[1]*x+f[0]*z];u.yaw=a+Math.PI;u.velocity=[0,0,0];});
     const g=[...w.groups.values()].filter(g=>g.side===0)[2],S=w.sector.systems[sys],e=w.sector.edges[S.links[0]],from=e.a===sys?e.b:e.a;for(const id of g.units){const u=w.units.get(id);u.sys=null;}g.sys=null;g.tf=null;g.transit={from,to:sys,path:[from,sys],legs:[],t0:w.time,t1:w.time+150};});
    await m.js(()=>document.querySelector('[data-spec="speed:1"]')?.click());await m.wait(9000);await m.js(()=>{const w=__yard.trial.rts.w;for(let i=0;i<14;i++)Rts.step(w,1);});await m.wait(3000);await m.js(()=>document.querySelector('[data-spec="speed:0"]')?.click());await m.wait(1500);await m.js(()=>document.querySelector('[data-spec="cam:fleet"]')?.click());await m.wait(2500);say('INFO',await info());
    await m.shot('1-fleet');await m.js(()=>document.querySelector('[data-deck^="card:"]')?.click());await m.wait(700);await m.shot('2-card');await m.js(()=>document.querySelector('[data-deck^="play:"]')?.click());await m.wait(700);
    await m.js(()=>document.querySelector('[data-deck^="tag:g"]')?.click());await m.wait(900);await m.shot('3-group');await m.js(()=>document.querySelector('[data-deck="cmd:act"]')?.click());await m.wait(700);await m.shot('4-act');await m.js(()=>document.querySelector('[data-deck="none"]')?.click());await m.wait(400);
    await m.js(()=>document.querySelector('[data-deck="cmd:st-doc"]')?.click());await m.wait(700);await m.shot('5-doc');await m.js(()=>document.querySelector('[data-deck="close"]')?.click());await m.js(()=>document.querySelector('[data-deck="cmd:st-to"]')?.click());await m.wait(500);await m.shot('6-target');await m.audit('deck');
   });await m.context.close();},
  async doc(){const m=await open('land');await m.step('doctrine',async()=>{await m.js(()=>{__yard.title.show();document.querySelector('[data-title-mode="top"]').click();});await m.js(()=>{const b=document.querySelector('[data-title-mode="custom"],[data-title-mode="sandbox"]');b?.click();});await m.wait(2500);say('BTN',JSON.stringify(await m.js(()=>[...document.querySelectorAll('button')].filter(b=>b.getClientRects().length).map(b=>(b.dataset.titleMode||b.dataset.voy||'')+':'+b.textContent.trim().slice(0,14)).slice(0,60))));await m.shot('a');});await m.context.close();},
 };
 await G[group]();await browser.close();
})().catch(e=>{console.error(e);process.exit(1);});
