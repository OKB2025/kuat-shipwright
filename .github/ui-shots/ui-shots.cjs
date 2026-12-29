#!/usr/bin/env node
// Pictures of the game's screens at an iPhone's size, written into the job's log as base64 (one line a piece). Not part of the game.
// GROUP=help node ui-shots.cjs URL
const pw=require('playwright');const url=process.argv[2],group=process.env.GROUP||'help',kind=process.env.BROWSER||'chromium',T0=Date.now();
const say=(...a)=>console.log(`[${((Date.now()-T0)/1000).toFixed(0)}s]`,...a);
const SIZE={se:{width:667,height:375},se1:{width:568,height:320},wide:{width:932,height:430},land:{width:874,height:402},port:{width:402,height:874},desk:{width:1440,height:900}};
(async()=>{
 const browser=await pw[kind].launch(kind==='chromium'?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']}:{});
 const open=async(size='land',store={})=>{
  const desk=size==='desk',context=await browser.newContext({viewport:SIZE[size],deviceScaleFactor:desk?1:2,isMobile:!desk,hasTouch:!desk,locale:'ja-JP'}),page=await context.newPage();
  await page.addInitScript(({size,store})=>{for(const [k,v] of Object.entries(store))try{if(localStorage.getItem(k)==null)localStorage.setItem(k,v);}catch(e){}
   const css=size.startsWith('se')?'':size==='land'||size==='wide'?'html:root{--sa-left:62px!important;--sa-right:62px!important;--sa-top:0px!important;--sa-bottom:20px!important}':size==='port'?'html:root{--sa-top:62px!important;--sa-bottom:34px!important;--sa-left:0px!important;--sa-right:0px!important} html:root.ks-rot{--sa-left:62px!important;--sa-right:34px!important;--sa-top:0px!important;--sa-bottom:0px!important}':'';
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
  async astern(){const m=await open('land');await m.step('astern',async()=>{
    await m.js(async()=>{__yard.title.hide();await __yard.openExample('imperial2');});await m.until(()=>!!__yard.ship&&!!__yard.stats,240000);await m.wait(3000);await m.settle(120000);await m.js(()=>__yard.trialStart({}));await m.until(()=>__yard.trial.on&&!__yard.trial.busy&&document.querySelector('[data-th-side]'),240000);await m.wait(4000);await m.settle(60000);
    const lever=v=>m.js(v=>{const e=document.querySelector('[data-th-throttle]');e.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:9}));e.value=String(v);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:9}));},v);
    const go=s=>m.js(s=>{for(let i=0;i<s*20;i++)__yard.trialStep(.05);const t=__yard.trial;return [t.vf|0,t.throttle,t.still,t.mode];},s);
    let k=0;const pic=async()=>{await m.wait(120);let b=await m.page.screenshot({type:'jpeg',quality:58,scale:'css',timeout:90000});const x=b.toString('base64'),N=6000,name=`after-astern-${String(k++).padStart(2,'0')}`;for(let i=0,j=0;i<x.length;i+=N,j++)console.log(`@@PIC ${name} ${j} ${Math.ceil(x.length/N)} ${x.slice(i,i+N)}`);};
    say('at',await go(0));await pic();await pic();
    await lever(100);for(let i=0;i<14;i++){say('ahead',await go(1.2));await pic();}
    await lever(-50);for(let i=0;i<4;i++){say('one pull',await go(1));await pic();}
    await lever(-50);for(let i=0;i<20;i++){say('astern',await go(1.2));await pic();}
    await lever(0);for(let i=0;i<3;i++){say('0',await go(1));await pic();}
    await lever(60);for(let i=0;i<8;i++){say('up',await go(1));await pic();}
   });await m.context.close();},
  async arev(){const m=await open('land');await m.step('arev',async()=>{
    await m.js(async()=>{__yard.title.hide();await __yard.openExample('imperial2');});await m.until(()=>!!__yard.ship&&!!__yard.stats,240000);await m.wait(3000);await m.settle(120000);await m.js(()=>__yard.trialStart({}));await m.until(()=>__yard.trial.on&&!__yard.trial.busy&&document.querySelector('[data-th-lever]'),240000);await m.wait(4000);await m.settle(60000);
    await m.js(()=>{for(const c of ['laser-toggle','pd-auto'])document.querySelector(`#thMenu [data-trial-cmd="${c}"]`)?.click();__yard.trialStep(.05);});await m.wait(300);say('guns',await m.js(()=>[...document.querySelectorAll('#thMenu .th-gmode')].map(b=>b.textContent).join('|')));
    const drag=(a,b)=>m.js(([a,b])=>{const e=document.querySelector('[data-th-lever]'),r=e.getBoundingClientRect(),y=k=>r.bottom-10-k*(r.height-20);e.setPointerCapture=()=>{};const ev=(t,k)=>e.dispatchEvent(new PointerEvent(t,{bubbles:true,cancelable:true,pointerId:9,clientX:r.left+20,clientY:y(k)}));ev('pointerdown',a);for(let i=1;i<=6;i++)ev('pointermove',a+(b-a)*i/6);ev('pointerup',b);return [__yard.trial.throttle];},[a,b]);
    const go=s=>m.js(s=>{for(let i=0;i<s*20;i++)__yard.trialStep(.05);const t=__yard.trial;return [t.vf|0,t.throttle];},s);
    let k=0;const pic=async()=>{await m.wait(120);let b=await m.page.screenshot({type:'jpeg',quality:58,scale:'css',timeout:90000});const x=b.toString('base64'),N=6000,name=`after-arev-${String(k++).padStart(2,'0')}`;for(let i=0,j=0;i<x.length;i+=N,j++)console.log(`@@PIC ${name} ${j} ${Math.ceil(x.length/N)} ${x.slice(i,i+N)}`);};
    await pic();await pic();say('ahead',await drag(.25,1));for(let i=0;i<10;i++){say(await go(1.5));await pic();}
    say('pulled down in one go',await drag(1,0));for(let i=0;i<14;i++){say(await go(1.5));await pic();}
    say('and once more',await drag(.2,0));for(let i=0;i<14;i++){say(await go(1.5));await pic();}
   });await m.context.close();},
  async sizes(){for(const size of ['wide','se','se1','port']){const m=await open(size);await m.step('sizes-'+size,async()=>{
    await m.js(async()=>{__yard.title.hide();await __yard.openExample('imperial2');});await m.until(()=>!!__yard.ship&&!!__yard.stats,240000);await m.wait(2000);await m.settle(120000);await m.js(()=>__yard.trialStart({}));await m.until(()=>__yard.trial.on&&!__yard.trial.busy&&document.querySelector('[data-th-lever]'),240000);await m.wait(3000);await m.settle(60000);
    await m.js(()=>{__yard.trial.sideHold=1;for(let i=0;i<100;i++)__yard.trialStep(.05);});await m.wait(400);await m.shot(size);
    say('BOX',size,await m.js(()=>JSON.stringify(['.th-lever','.th-stick','.th-above','[data-th-side="-1"]','[data-th-side="1"]','.th-own','.th-chips','.th-bar','.th-corner'].map(q=>{const r=document.querySelector('#trialHud '+q)?.getBoundingClientRect();return [q,r&&[r.left,r.top,r.right,r.bottom].map(Math.round)];}))));});await m.context.close();}
   const m=await open('desk');await m.step('sizes-desk',async()=>{await m.js(async()=>{__yard.title.hide();await __yard.openExample('imperial2');});await m.until(()=>!!__yard.ship&&!!__yard.stats,240000);await m.wait(2000);await m.settle(120000);await m.js(()=>__yard.trialStart({}));await m.until(()=>__yard.trial.on&&!__yard.trial.busy,240000);await m.wait(3000);await m.shot('desk');});await m.context.close();},
  async aside(){const m=await open('land');await m.step('aside',async()=>{
    await m.js(async()=>{__yard.title.hide();await __yard.openExample('imperial2');});await m.until(()=>!!__yard.ship&&!!__yard.stats,240000);await m.wait(3000);await m.settle(120000);await m.js(()=>__yard.trialStart({}));await m.until(()=>__yard.trial.on&&!__yard.trial.busy&&document.querySelector('[data-th-side]'),240000);await m.wait(4000);await m.settle(60000);
    const lever=v=>m.js(v=>{const e=document.querySelector('[data-th-throttle]');e.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:9}));e.value=String(v);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:9}));},v);
    await m.js(()=>{for(const c of ['laser-toggle','pd-auto'])document.querySelector(`#thMenu [data-trial-cmd="${c}"]`)?.click();__yard.trialStep(.05);});await m.wait(300);say('guns',await m.js(()=>[...document.querySelectorAll('#thMenu .th-gmode')].map(b=>b.textContent).join('|')));
    const go=s=>m.js(s=>{for(let i=0;i<s*20;i++)__yard.trialStep(.05);const t=__yard.trial;return [t.vf|0,t.throttle,t.still,t.mode];},s);
    let k=0;const pic=async()=>{await m.wait(120);let b=await m.page.screenshot({type:'jpeg',quality:58,scale:'css',timeout:90000});const x=b.toString('base64'),N=6000,name=`after-aside-${String(k++).padStart(2,'0')}`;for(let i=0,j=0;i<x.length;i+=N,j++)console.log(`@@PIC ${name} ${j} ${Math.ceil(x.length/N)} ${x.slice(i,i+N)}`);};
    const hold=(way,on)=>m.js(([way,on])=>{const b=document.querySelector(`[data-th-side="${way}"]`);b.setPointerCapture=()=>{};b.dispatchEvent(new PointerEvent(on?'pointerdown':'pointerup',{bubbles:true,pointerId:11}));},[way,on]);
    say('at',await go(0));await pic();await pic();
    await hold(1,true);for(let i=0;i<14;i++){await go(1);say('right',await m.js(()=>[__yard.trial.sideWay,__yard.trial.turnUse]));await pic();}
    await hold(1,false);for(let i=0;i<14;i++){await go(1);say('let go',await m.js(()=>[__yard.trial.sideWay,__yard.trial.turnUse]));await pic();}
    await hold(-1,true);for(let i=0;i<10;i++){await go(1);await pic();}await hold(-1,false);
   });await m.context.close();},
  async ring(){for(const size of ['land','port']){const m=await open(size);await m.step('ring-'+size,async()=>{
    await camp(m,'dock');await m.until(()=>{const b=document.querySelector('#campBox');return b&&!b.hidden;},240000);await m.wait(3000);await m.js(()=>{document.querySelector('[data-spec="pause"]')?.click();});await m.wait(1500);if(size==='land')await m.shot('1-talk');
    const eye=(e,ph,th,at)=>m.js(([e,ph,th,at])=>{const t=__yard.trial,B=t.battle,v=__yard.view(),d=__voy.deck.state,s=Math.sin(ph),dir=[s*Math.cos(th),Math.cos(ph),s*Math.sin(th)],M=(R,q)=>[R[0]*q[0]+R[3]*q[1]+R[6]*q[2],R[1]*q[0]+R[4]*q[1]+R[7]*q[2],R[2]*q[0]+R[5]*q[1]+R[8]*q[2]],Mt=(R,q)=>[R[0]*q[0]+R[1]*q[1]+R[2]*q[2],R[3]*q[0]+R[4]*q[1]+R[5]*q[2],R[6]*q[0]+R[7]*q[1]+R[8]*q[2]],l=Mt(t.camF,M(B.E,dir)),us=[...__voy.voy.w.units.values()].filter(u=>u.side===0);
      v.cam.ph=Math.acos(l[1]);v.cam.th=Math.atan2(l[2],l[0]);d.off=[0,0];d.at=at?[us.find(u=>u.name===at).id]:null;
      if(typeof e==='number'){v.cam.r=e;return 'r';}const k=e[1]/dir[1],p=[e[0]-dir[0]*k,0,e[2]-dir[2]*k];v.cam.r=k;return new Promise(r=>setTimeout(()=>{const c=d.c0;d.off=[p[0]-c[0],p[2]-c[2]];r(JSON.stringify({k,p,c,us:us.map(u=>[u.name,...u.pos.map(Math.round)])}));},900));},[e,ph,th,at]);
    const U=[[-28906.7,7588,-16379],.785,4.347,null];say('EYE',await eye(...U));await m.wait(1200);
    await m.js(()=>document.querySelector('#trialHud,canvas')&&document.dispatchEvent(new WheelEvent('wheel',{bubbles:true})));await m.wait(1500);await m.shot('2-user-'+size);
    say('RINGS',await m.js(()=>JSON.stringify([...document.querySelectorAll('.th-tmark')].filter(e=>!e.hidden).map(e=>[e.querySelector('b').textContent,e.className,e.style.transform,e.querySelector('i').style.cssText]))));
    if(size==='port')return;
    await eye(1800,.9,3.9,'アクィラ');await m.wait(1800);await m.shot('3-near-ship');await eye(5200,.9,3.9,'クワット軌道基地');await m.wait(1800);await m.shot('4-near-base');
    await eye(2600,1.4,5.4,'アクィラ');await m.wait(1800);await m.shot('5-low-ship');await eye(9000,1.35,5.4,'クワット軌道基地');await m.wait(1800);await m.shot('6-low-base');await eye(42000,.8,4.347,null);await m.wait(1800);await m.shot('7-far');
    await eye(...U);await m.wait(1200);await m.js(()=>document.querySelector('[data-deck^="tag:g"]')?.click());await m.wait(1500);await m.shot('8-selected');await m.js(()=>document.querySelector('[data-spec="orders"]')?.click());await m.wait(1500);await m.shot('9-window');});await m.context.close();}},
  async gate(){const m=await open('land');await m.step('gate',async()=>{
    await camp(m,'dock');await m.until(()=>{const b=document.querySelector('#campBox');return b&&!b.hidden;},240000);await m.wait(3000);await m.shot('0-first');
    await m.js(()=>{const w=__voy.voy.w;for(let i=0;i<17;i++)Rts.step(w,1);});await m.js(()=>{document.querySelector('[data-spec="pause"]')?.click();});await m.wait(1500);
    const eye=(e,ph,th,at)=>m.js(([e,ph,th,at])=>{const t=__yard.trial,B=t.battle,v=__yard.view(),d=__voy.deck.state,s=Math.sin(ph),dir=[s*Math.cos(th),Math.cos(ph),s*Math.sin(th)],M=(R,q)=>[R[0]*q[0]+R[3]*q[1]+R[6]*q[2],R[1]*q[0]+R[4]*q[1]+R[7]*q[2],R[2]*q[0]+R[5]*q[1]+R[8]*q[2]],Mt=(R,q)=>[R[0]*q[0]+R[1]*q[1]+R[2]*q[2],R[3]*q[0]+R[4]*q[1]+R[5]*q[2],R[6]*q[0]+R[7]*q[1]+R[8]*q[2]],l=Mt(t.camF,M(B.E,dir)),us=[...__voy.voy.w.units.values()].filter(u=>u.side===0);
      v.cam.ph=Math.acos(l[1]);v.cam.th=Math.atan2(l[2],l[0]);d.off=[0,0];d.at=at?[us.find(u=>u.name===at).id]:null;
      if(typeof e==='number'){v.cam.r=e;return 'r';}const k=e[1]/dir[1],p=[e[0]-dir[0]*k,0,e[2]-dir[2]*k];v.cam.r=k;return new Promise(r=>setTimeout(()=>{const c=d.c0;d.off=[p[0]-c[0],p[2]-c[2]];r(JSON.stringify({k,p,c}));},900));},[e,ph,th,at]);
    const where=async n=>say('GATE',n,await m.js(()=>{const t=__yard.trial,B=t.battle,{w,sys}=t.rts,v=__yard.view(),M=(R,q)=>[0,1,2].map(i=>R[i]*q[0]+R[3+i]*q[1]+R[6+i]*q[2]),W=Rts.skyShieldWall(w,sys),g=W.gates[0],b=w.units.get(w.skyShields[sys].gates[0].unit),r=v.canvas.getBoundingClientRect(),see=p=>{const q=v.project(M(B.E,p).map((x,i)=>x+B.O[i]-t.P[i]));return q&&q.slice(0,2).map(x=>+x.toFixed(1));};return JSON.stringify({time:w.time,base:b.pos.map(Math.round),gate:[g.x,W.y,g.z].map(Math.round),open:g.open,seeBase:see(b.pos),seeGate:see([g.x,W.y,g.z]),ships:[...w.units.values()].filter(u=>u.side===0).map(u=>[u.name,see(u.pos)])});}));
    await eye([-28906.7,7588,-16379],.785,4.347,null);await m.wait(2700);await m.shot('1-user');await where('user');
    const B='クワット軌道基地';for(const [n,r,ph,th] of [['2-near',3600,.7,4.347],['3-near2',2600,.35,1.2],['4-low',5200,1.3,.6],['5-far',30000,.8,4.347],['6-side',14000,1.1,2.8]]){await eye(r,ph,th,B);await m.wait(2200);await m.shot(n);await where(n);}
    await m.js(()=>{const w=__voy.voy.w,f=[...w.units.values()].find(u=>u.name==='インヴィクタ');Rts.orderDock(w,f.id,w.campaign.base);for(let i=0;i<120;i++)Rts.step(w,.25);});await eye(3600,.7,4.347,B);await m.wait(2200);await m.shot('7-docked');await where('docked');
   });await m.context.close();
   const p=await open('port');await p.step('gate-port',async()=>{await camp(p,'dock');await p.until(()=>{const b=document.querySelector('#campBox');return b&&!b.hidden;},240000);await p.wait(3000);await p.shot('8-port-first');});await p.context.close();},
  async fight(){const m=await open('land');await m.step('fight',async()=>{await camp(m,'mock');await m.until(()=>{const b=document.querySelector('#campBox');return b&&!b.hidden;},240000);await m.wait(2500);await m.js(()=>{document.querySelector('[data-camp-act="talk"]')?.click();document.querySelector('#campBox [data-camp-act="skip"]')?.click();});await m.wait(2000);
    await m.js(()=>{const t=__yard.trial,w=t.rts.w,us=[...w.units.values()],own=us.filter(u=>u.side===0),foe=us.filter(u=>u.side===1),mean=[0,1,2].map(k=>own.reduce((a,u)=>a+u.pos[k],0)/own.length),y=own[0].yaw,f=[Math.cos(y),Math.sin(y)];foe.forEach((u,i)=>{const x=1500+400*i,z=2200+500*(i%2);u.pos=[mean[0]+f[0]*x-f[1]*z,mean[1],mean[2]+f[1]*x+f[0]*z];u.yaw=y+Math.PI*.6;});});await m.wait(1500);await m.tap(450,150);await m.wait(500);await m.js(()=>document.querySelector('[data-deck^="tag:g"]')?.click());await m.wait(1200);await m.shot('1');
    await m.js(()=>document.querySelector('[data-spec="speed:1"]')?.click());await m.wait(9000);await m.shot('2-run');
    say('COST',JSON.stringify(await m.js(()=>{const v=__yard.view(),t=__yard.trial;return {marks:document.querySelectorAll('.th-tmark').length,frame:t.frameMs,scale:v.renderScale};})));});await m.context.close();}
 };
 await G[group]();await browser.close();
})().catch(e=>{console.error(e);process.exit(1);});
