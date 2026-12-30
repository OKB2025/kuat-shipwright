#!/usr/bin/env node
// Pictures of the game's screens at an iPhone's size, written into the job's log as base64 (one line a piece). Not part of the game.
// GROUP=help node ui-shots.cjs URL
const pw=require('playwright');const url=process.argv[2],group=process.env.GROUP||'help',kind=process.env.BROWSER||'chromium',T0=Date.now();
const say=(...a)=>console.log(`[${((Date.now()-T0)/1000).toFixed(0)}s]`,...a);
const SIZE={land:{width:874,height:402},port:{width:402,height:874},desk:{width:1440,height:900},se:{width:667,height:375}};
(async()=>{
 const browser=await pw[kind].launch(kind==='chromium'?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']}:{});
 const open=async(size='land',store={})=>{const browser=await pw[kind].launch(kind==='chromium'?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']}:{});
  const desk=size==='desk',context=await browser.newContext({viewport:SIZE[size],deviceScaleFactor:desk?1:2,isMobile:!desk,hasTouch:!desk,locale:'ja-JP'}),page=await context.newPage();
  await page.addInitScript(()=>{const L=window.__wl=[],W=Worker;let n=0;const T=()=>Math.round(performance.now())/1000,put=(i,d,m)=>{L.push([T(),i,d,m?.type??String(m).slice(0,60),m?.gen??'',m?.id??'',m?.ok??'',m?.next??m?.step??m?.stage??'']);if(L.length>400)L.splice(0,100);};
   window.Worker=class extends W{constructor(...a){super(...a);this.__i=++n;(window.__ws||=[]).push(this);put(this.__i,'new',{type:'new'});this.addEventListener('message',e=>put(this.__i,'<',e.data));this.addEventListener('error',e=>put(this.__i,'ERR',{type:e.message}));this.addEventListener('messageerror',()=>put(this.__i,'MERR',{type:'messageerror'}));}postMessage(m,t){put(this.__i,'>',m);return super.postMessage(m,t);}terminate(){put(this.__i,'end',{type:'terminate'});return super.terminate();}};});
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




 // Many openings at an iPhone's size, side by side: which ship, which step, which Worker stands still. GROUP=ship|before|run
 const [ship,before]=group.split('+'),END=Date.now()+(+process.env.MIN||22)*60000,GIVE=1020000;
 const NAME={endurance:'Endurance',starhawk:'Starhawk',imperial2:'Imperial II',venator:'Venator'},LANESETTLE=[1500,1500,0];
 const one=async lane=>{for(let r=0;Date.now()<END;r++){let m;const tag=ship+' lane'+lane+' #'+r;try{m=await open('land');
   const go=async(k,limit)=>{const t=Date.now();await m.js(k=>{window.__wl.push([Math.round(performance.now())/1000,0,'open',k]);__yard.openExample(k);},k);await m.js(()=>__yard.title.hide());let ok=false;while(Date.now()-t<limit){ok=await m.js(n=>{const y=__yard,e=y.eng;return !!(y.ship?.name?.startsWith(n)&&y.ship?._geoProxy&&y.meshStore.bounds&&e.geoGen>=e.gen&&!e.uploading&&!e.waiting&&y.stats);},NAME[k]);if(ok)break;await m.wait(500);}return [ok,((Date.now()-t)/1000).toFixed(1)];};
   if(before){const [b,bs]=await go(before,240000);if(!b)say('HANG-BEFORE',tag,bs);await m.wait(LANESETTLE[(lane+r)%3]);}
   const cdp=await m.context.newCDPSession(m.page);const mem=async()=>{const u0=await cdp.send('Runtime.getHeapUsage').catch(()=>({}));await cdp.send('HeapProfiler.collectGarbage').catch(()=>{});const how=await m.js(()=>JSON.stringify({mode:YardEngineClient?.mode,of:__yard.eng?.mode,failed:!!__yard.eng?.failed,err:String(__yard.eng?.error||''),made:window.__wl.filter(e=>e[3]==='new'||e[2]==='new').length,at:window.__wl.filter(e=>e[5]==='apart'||JSON.stringify(e).includes('apart')).length})).catch(e=>e.message);const u=await cdp.send('Runtime.getHeapUsage').catch(()=>({}));const ws=[];for(const w of m.page.workers())ws.push(await Promise.race([w.evaluate(()=>Math.round((performance.memory?.usedJSHeapSize||0)/1e6)).catch(()=>'gone'),new Promise(r=>setTimeout(()=>r('busy'),4000))]));return how+' before gc '+Math.round((u0.usedSize||0)/1e6)+' page '+Math.round((u.usedSize||0)/1e6)+' MB workers '+JSON.stringify(ws);};
   const [ok,s]=await go(ship,GIVE);say(ok?'OK':'HANG',tag,s+' s',await mem(),require('os').loadavg()[0].toFixed(1),Math.round(require('os').freemem()/1e6)+' MB free');
   if(!ok){say('HANGEVENTS',tag,JSON.stringify(await m.js(()=>window.__wl.slice(-60))).slice(0,6000));say('HANGSTATE',tag,await m.js(()=>{const y=__yard,e=y.eng,o={};for(const [k,v] of Object.entries(e||{}))if(typeof v!=='object'&&typeof v!=='function')o[k]=v;return JSON.stringify({o,pace:e.pace,failed:!!e.failed,error:String(e.error||''),proxy:!!y.ship?._geoProxy,bounds:!!y.meshStore.bounds,stats:!!y.stats,mode:YardEngineClient?.mode});}).catch(e=>e.message));
    await m.shot('hang-'+ship+'-'+lane+'-'+r).catch(()=>{});
    // the Worker's own stack, if it is at work
    try{const got=[];cdp.on('Target.attachedToTarget',e=>got.push(e));const from={};cdp.on('Target.receivedMessageFromTarget',e=>{const q=JSON.parse(e.message);if(q.method==='Debugger.paused')say('STACK',tag,JSON.stringify(q.params.callFrames.slice(0,14).map(f=>f.functionName+':'+f.location.lineNumber)));});await cdp.send('Target.setAutoAttach',{autoAttach:true,waitForDebuggerOnStart:false,flatten:false});await m.wait(1500);for(const g of got){let id=0;for(const method of ['Debugger.enable','Debugger.pause'])await cdp.send('Target.sendMessageToTarget',{sessionId:g.sessionId,message:JSON.stringify({id:++id,method})});}await m.wait(15000);say('ATTACHED',got.length);}catch(e){say('CDP',e.message.slice(0,200));}
    await m.wait(60000);say('LATER',tag,JSON.stringify(await m.js(()=>window.__wl.slice(-6))));}
  }catch(e){say('BROKE',tag,String(e.message).slice(0,300));}finally{await m?.context.browser()?.close().catch(()=>{});}}};
 await Promise.all([1,2,3].slice(0,+process.env.LANES||2).map(one));
 await browser.close();
})().catch(e=>{say('FAILED all',String(e.message).slice(0,500));process.exit(1);});
