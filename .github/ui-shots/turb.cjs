// Pictures of the new example in the game (temporary, not part of the game). PART=design|trial|phone node turb.cjs URL
const pw=require('playwright'),url=process.argv[2],part=process.env.PART,T0=Date.now(),say=(...a)=>console.log(`[${((Date.now()-T0)/1000).toFixed(0)}s]`,...a);
const put=(nm,b)=>{const s=b.toString('base64'),N=6000;for(let i=0,k=0;i<s.length;i+=N,k++)console.log(`@@PIC ${nm} ${k} ${Math.ceil(s.length/N)} ${s.slice(i,i+N)}`);};
(async()=>{
 const browser=await pw.chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']}),phone=part==='phone',ctx=await browser.newContext(phone?{viewport:{width:844,height:390},hasTouch:true,isMobile:true,deviceScaleFactor:2,locale:'ja-JP'}:{viewport:{width:1280,height:720},locale:'ja-JP'}),page=await ctx.newPage();
 page.on('pageerror',e=>say('PAGEERROR',e.message.slice(0,300)));page.on('console',m=>{if(m.type()==='error')say('CONSOLE',m.text().slice(0,200));});await page.goto(url);const wait=ms=>page.waitForTimeout(ms),until=(f,ms,a)=>page.waitForFunction(f,a??null,{timeout:ms,polling:400});
 const shot=async nm=>{await wait(1200);put(part+'-'+nm,await page.screenshot({type:'jpeg',quality:80,timeout:180000}));say('shot',nm);};
 await until(()=>{const s=document.querySelector('#splash'),b=s?.querySelector('.splash-start');return !s||s.classList.contains('out')||b&&!b.hidden;},240000);await page.evaluate(()=>document.querySelector('.splash-start')?.click());await until(()=>window.__yard?.eng?.ready,180000);await page.evaluate(()=>window.KSPreload?.stop());await wait(800);
 for(const key of process.env.KEYS.split(',')){const t=Date.now();await page.evaluate(async k=>{await __yard.openExample(k);__yard.title.hide();},key);await until(()=>{const y=__yard,e=y.eng;return y.ship?._geoProxy&&y.meshStore.bounds&&e.geoGen>=e.gen&&!e.uploading;},900000);say('open',key,'s',((Date.now()-t)/1000).toFixed(1),'heap MB',await page.evaluate(()=>Math.round((performance.memory?.usedJSHeapSize||0)/1e6)));
  await until(()=>__yard.eng.statsGen>=__yard.eng.gen,900000);say('figures',key,((Date.now()-t)/1000).toFixed(1),await page.evaluate(()=>JSON.stringify({w:(__yard.stats?.warnings||[]).map(w=>w.lv+' '+w.text).slice(0,8),G:__yard.stats?.accelG,mass:__yard.stats?.mass})));}
 if(part==='time'){await browser.close();return;}
 if(part==='design'){const u=await page.evaluate(()=>{const v=__yard.view(),no=v.noShadow;try{v.noShadow=false;return __yard.picture();}finally{v.noShadow=no;__yard.draw();}});put('pic',Buffer.from(u.split(',')[1],'base64'));say(u.slice(0,30));
  const cam=await page.evaluate(()=>JSON.stringify(__yard.view().cam));say('cam',cam);
  await page.evaluate(()=>{__yard.designUI?.();}).catch(()=>{});await page.evaluate(()=>{const c=document.createElement('style');c.textContent='body *{visibility:hidden!important} canvas{visibility:visible!important}';document.head.append(c);});
  for(const [nm,th,ph,r] of [['bow',.7,1.12,.78],['stern',2.5,1.2,.78],['side',1.57,1.45,.8],['bridge',.75,1.2,.35]])await page.evaluate(([th,ph,r])=>{const v=__yard.view();v.cam.th=th;v.cam.ph=ph;v.cam.__r??=v.cam.r;v.cam.r=v.cam.__r*r;__yard.draw();},[th,ph,r]).then(()=>shot(nm));}
 if(part==='trial'){await page.evaluate(()=>{__yard.trialStart({});});await until(()=>__yard.trial.on&&!__yard.trial.busy,600000);say('trial on');await wait(6000);await shot('start');
  for(const k of ['KeyW','ShiftLeft']){await page.keyboard.down(k);}await wait(15000);for(const k of ['KeyW','ShiftLeft'])await page.keyboard.up(k);
  say(await page.evaluate(()=>{const t=__yard.trial;return JSON.stringify({mode:t.mode,v:Array.isArray(t.V)?Math.hypot(...t.V):t.v,targets:t.targets?.length,keys:Object.keys(t).slice(0,80)});}));await shot('run');await page.mouse.move(700,330);await page.mouse.down();await wait(4000);await shot('fire');await page.mouse.up();}
 if(phone)await shot('open');
 await browser.close();say('done');
})().catch(e=>{console.error(e);process.exit(1);});
