// Entering 3D fails when the tactical map is asked for from the full-screen maps: one try, then the 2D map; nothing left set.
// The failure is forced by giving one ship of the system a design key that cannot be loaded, for the length of the try. usage: node probe-enter-fail.cjs <url> <outdir>
const {chromium}=require('playwright'),fs=require('fs');const [url,out]=process.argv.slice(2);
(async()=>{const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']}),page=await browser.newPage({viewport:{width:1400,height:800},deviceScaleFactor:1}),r={errors:[],console:[],steps:[]};page.on('pageerror',e=>r.errors.push(String(e.message).slice(0,200)));page.on('console',m=>{if(m.type()==='error')r.console.push(m.text().slice(0,160));});
 await page.addInitScript(()=>{localStorage.clear();localStorage.setItem('yard.language','ja');});
 const read=at=>page.evaluate(at=>{const Y=window.__yard,V=window.__voy,voy=V.voy;return {at,trialOn:!!Y.trial.on,spectate:!!Y.trial.rts?.spectate,orders:!!voy.orders,over3d:!!voy.over3d,opsWin:!!voy.opsWin,screen:voy.screen,tacSys:voy.tac.sys,tac2D:!!voy.tac2D,loading:!!voy.loading,voyageHidden:document.querySelector('#voyage').hidden,mapShown:getComputedStyle(document.querySelector('#voyMap')).display,toast:(document.querySelector('.toast,#toast')?.textContent||'').slice(0,60),tries:window.__tries||0};},at).then(x=>r.steps.push(x));
 try{await page.goto(url+'?splash=',{waitUntil:'domcontentloaded'});await page.waitForSelector('#splash.ready .splash-start',{timeout:300000});await page.evaluate(()=>document.querySelector('#splash.ready .splash-start').click());
  await page.waitForFunction(()=>window.__yard?.eng?.ready,null,{timeout:300000});
  // the tutorial's world, started where 3D cannot be shown: it stays on the 2D maps
  await page.evaluate(async()=>{const Y=window.__yard;Y.title.hide();Y.renderHealth.lost=true;await window.__voy.tut();});await page.waitForTimeout(2500);await read('started with the renderer lost (2D)');
  await page.evaluate(()=>{window.__yard.renderHealth.lost=false;});await page.waitForTimeout(500);
  await page.evaluate(()=>{const V=window.__voy,w=V.voy.w,u=[...w.units.values()].find(x=>x.side===0);window.__sys=u.sys;window.__bad=[...w.units.values()].filter(x=>x.sys===u.sys).map(x=>[x,x.design]);for(const [x] of window.__bad)x.design='__cannot_load__';
   const err=console.error;window.__tries=0;console.error=function(...a){window.__tries++;return err.apply(this,a);};V.go('tac:'+u.sys);});
  await read('just after asking (try under way)');
  for(let i=0;i<240;i++){if(!await page.evaluate(()=>!!window.__voy.voy.loading))break;await page.waitForTimeout(500);}
  await page.waitForTimeout(1500);await read('after the failed try');await page.screenshot({path:out+'/enter-fail.png'});
  await page.evaluate(()=>{for(const [x,d] of window.__bad)x.design=d;});
  // with the designs back, the same button enters 3D and opens the window
  await page.evaluate(()=>{window.__voy.go('ops');});await page.waitForTimeout(500);await page.evaluate(()=>{window.__voy.go('tac:'+window.__sys);});
  for(let i=0;i<120;i++){await page.waitForTimeout(1000);if(!await page.evaluate(()=>!!window.__voy.voy.loading))break;}
  await page.waitForTimeout(2500);await read('designs back: asked again');await page.screenshot({path:out+'/enter-ok.png'});
 }catch(e){r.errors.push('probe: '+String(e.message).slice(0,300));}
 fs.writeFileSync(out+'/result-enter-fail.json',JSON.stringify(r,null,1));console.log(JSON.stringify(r,null,1));await browser.close();})();
