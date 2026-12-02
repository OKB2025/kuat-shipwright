// Where 3D runs, a system's tactical map is answered by the 3D view and its command window; where it cannot, the 2D map opens. Also: with the map window
// open, a drag outside it turns the 3D view and a drag inside it pans the map. usage: node probe-tac3d.cjs <url> <outdir>
const {chromium}=require('playwright'),fs=require('fs');const [url,out]=process.argv.slice(2);
(async()=>{const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']}),page=await browser.newPage({viewport:{width:1400,height:800},deviceScaleFactor:1}),r={errors:[],steps:[]};page.on('pageerror',e=>r.errors.push(String(e.message).slice(0,200)));
 await page.addInitScript(()=>{localStorage.clear();localStorage.setItem('yard.language','ja');});
 const read=()=>page.evaluate(()=>{const Y=window.__yard,t=Y.trial,V=window.__voy,voy=V.voy,el=document.querySelector('#voyage'),c=document.querySelector('#voyMap'),v=Y.view();return {on:t.on,spectate:t.spectate,rtsSys:t.rts?.sys??null,orders:!!voy.orders,over3d:!!voy.over3d,opsWin:!!voy.opsWin,cls:el.className,hidden:el.hidden,screen:voy.screen,tacSys:voy.tac?.sys??null,mapShown:getComputedStyle(c).display!=='none',th:+v.cam.th.toFixed(3),ph:+v.cam.ph.toFixed(3),opsC:voy.ops?.c?.map(x=>Math.round(x)),bar:(document.querySelector('.vs-winbar')?.innerText||'').replace(/\s+/g,' '),hudTac:document.querySelector('#voyHud .vh-maps button:nth-child(2)')?.textContent||null};});
 const step=async at=>{r.steps.push({at,...await read()});};
 const drag=async(x,y)=>{await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+60,y+10,{steps:6});await page.mouse.move(x+120,y+20,{steps:6});await page.mouse.up();await page.waitForTimeout(500);};
 try{await page.goto(url+'?splash=',{waitUntil:'domcontentloaded'});await page.waitForSelector('#splash.ready .splash-start',{timeout:300000});await page.evaluate(()=>document.querySelector('#splash.ready .splash-start').click());
  await page.waitForFunction(()=>window.__yard?.eng?.ready,null,{timeout:300000});await page.evaluate(async()=>{window.__yard.title.hide();await window.__voy.tut();});
  for(let i=0;i<150;i++){const busy=await page.evaluate(()=>[...document.querySelectorAll('body *')].some(e=>e.children.length===0&&/3D視点の準備中/.test(e.textContent||'')&&e.offsetParent!==null));if(!busy)break;await page.waitForTimeout(2000);}
  await page.waitForTimeout(2500);await page.keyboard.press('KeyM');await page.waitForTimeout(800);await step('command window');
  await page.evaluate(()=>document.querySelector('#voySide .vs-winbar [data-vgo="ops"]').click());await page.waitForTimeout(1200);await step('map window');
  await drag(940,680);await step('drag outside the map window (3D)');
  await drag(300,300);await step('drag inside the map window');
  await page.evaluate(()=>document.querySelector('#voySide .vs-winbar [data-vgo="fullops"]').click());await page.waitForTimeout(1000);await step('full operations map');await page.screenshot({path:out+'/fullops.png'});
  await page.evaluate(()=>{const b=document.querySelector('#voyHud .vh-maps [data-vgo^="tac:"]');if(b)b.click();});await page.waitForTimeout(1500);await step('the HUD\'s second map button');
  await page.keyboard.press('Escape');await page.waitForTimeout(600);await step('Esc');
  // the reserve: 3D cannot be shown
  await page.evaluate(()=>{const Y=window.__yard,V=window.__voy;V.voy.w&&(window.__sys=Y.trial.rts.sys);Y.trialCommand&&0;});
  await page.evaluate(()=>{const Y=window.__yard;Y.renderHealth.lost=true;});await page.waitForTimeout(800);await step('renderer lost');
  await page.keyboard.press('KeyM');await page.waitForTimeout(1200);await step('M with the renderer lost');await page.keyboard.press('KeyM');await page.waitForTimeout(600);await step('M again (closed)');
  await page.evaluate(()=>{const V=window.__voy;document.querySelector('#voyage').hidden=false;V.voy.orders=true;V.go('tac:'+window.__sys);});await page.waitForTimeout(1200);await step('tactical map asked for with the renderer lost');await page.screenshot({path:out+'/reserve-2d.png'});
  await page.evaluate(()=>{window.__yard.renderHealth.lost=false;});
 }catch(e){r.errors.push('script: '+String(e.message).slice(0,300));}
 fs.writeFileSync(out+'/result-tac3d.json',JSON.stringify(r,null,1));console.log(JSON.stringify(r));await browser.close();})();
