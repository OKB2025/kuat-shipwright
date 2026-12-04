// The fleet view of the watched battle: the tutorial's battle opens on it; V cycles the views. usage: node probe.cjs <url> <outdir>
const {chromium}=require('playwright'),fs=require('fs');const [url,out]=process.argv.slice(2);
(async()=>{const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']}),page=await browser.newPage({viewport:{width:1400,height:800},deviceScaleFactor:1}),r={errors:[],steps:[]};page.on('pageerror',e=>r.errors.push(String(e.message).slice(0,200)));
 await page.addInitScript(()=>{localStorage.clear();localStorage.setItem('yard.language','ja');});
 const read=()=>page.evaluate(()=>{const Y=window.__yard,t=Y.trial,v=Y.view(),V=window.__voy,w=V.voy.w,us=t.rts?V.R.systemUnits(w,t.rts.sys).filter(V.R.alive):[];return {on:t.on,spectate:t.spectate,specCam:t.specCam,r:Math.round(v.cam.r),ph:+v.cam.ph.toFixed(2),far:Math.round(v.cam.far),span:Math.round(t.fleetSpan||0),target:v.cam.target.map(x=>Math.round(x)),own:us.filter(u=>u.side===0).length,foe:us.filter(u=>u.side!==0).length,camBtn:document.querySelector('[data-sp="cam"]')?.textContent||null,marks:document.querySelectorAll('.th-tmark').length,speed:V.voy.speed};});
 try{await page.goto(url+'?splash=',{waitUntil:'domcontentloaded'});await page.waitForSelector('#splash.ready .splash-start',{timeout:300000});await page.evaluate(()=>document.querySelector('#splash.ready .splash-start').click());
  await page.waitForFunction(()=>window.__yard?.eng?.ready,null,{timeout:300000});await page.evaluate(async()=>{window.__yard.title.hide();await window.__voy.tut();});
  for(let i=0;i<150;i++){const busy=await page.evaluate(()=>[...document.querySelectorAll('body *')].some(e=>e.children.length===0&&/3D視点の準備中/.test(e.textContent||'')&&e.offsetParent!==null));if(!busy)break;await page.waitForTimeout(2000);}
  await page.waitForTimeout(3000);r.steps.push({at:'open',...await read()});await page.screenshot({path:out+'/fleet-open.png'});
  for(const name of ['chase','free','fleet']){await page.keyboard.press('KeyV');await page.waitForTimeout(1500);r.steps.push({at:'V→'+name,...await read()});await page.screenshot({path:out+'/cam-'+name+'.png'});}
  await page.mouse.move(700,400);await page.mouse.wheel(0,2400);await page.waitForTimeout(1200);r.steps.push({at:'wheel out',...await read()});await page.screenshot({path:out+'/fleet-far.png'});
 }catch(e){r.errors.push('script: '+String(e.message).slice(0,300));}
 fs.writeFileSync(out+'/result.json',JSON.stringify(r,null,1));console.log(JSON.stringify(r,null,0));await browser.close();})();
