// After the review fixes: Esc closes the command window; the result sheet with the window open comes with the full map and can be pressed. usage: node probe-esc.cjs <url> <outdir>
const {chromium}=require('playwright'),fs=require('fs');const [url,out]=process.argv.slice(2);
(async()=>{const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']}),page=await browser.newPage({viewport:{width:1400,height:800},deviceScaleFactor:1}),r={errors:[],steps:[]};page.on('pageerror',e=>r.errors.push(String(e.message).slice(0,200)));
 await page.addInitScript(()=>{localStorage.clear();localStorage.setItem('yard.language','ja');});
 const read=()=>page.evaluate(()=>{const V=window.__voy,voy=V.voy,el=document.querySelector('#voyage'),sh=document.querySelector('#voySheet');return {orders:!!voy.orders,over3d:!!voy.over3d,cls:el.className,hidden:el.hidden,screen:voy.screen,sheet:!sh.hidden,sheetPE:getComputedStyle(sh).pointerEvents,mapShown:getComputedStyle(document.querySelector('#voyMap')).display,specCam:window.__yard.trial.specCam,result:!!voy.result};});
 try{await page.goto(url+'?splash=',{waitUntil:'domcontentloaded'});await page.waitForSelector('#splash.ready .splash-start',{timeout:300000});await page.evaluate(()=>document.querySelector('#splash.ready .splash-start').click());
  await page.waitForFunction(()=>window.__yard?.eng?.ready,null,{timeout:300000});await page.evaluate(async()=>{window.__yard.title.hide();await window.__voy.tut();});
  for(let i=0;i<150;i++){const busy=await page.evaluate(()=>[...document.querySelectorAll('body *')].some(e=>e.children.length===0&&/3D視点の準備中/.test(e.textContent||'')&&e.offsetParent!==null));if(!busy)break;await page.waitForTimeout(2000);}
  await page.waitForTimeout(2500);await page.keyboard.press('KeyM');await page.waitForTimeout(1000);r.steps.push({at:'M',...await read()});
  await page.keyboard.press('Escape');await page.waitForTimeout(800);r.steps.push({at:'Esc',...await read()});
  await page.keyboard.press('KeyM');await page.waitForTimeout(800);r.steps.push({at:'M again',...await read()});
  // the battle is decided with the window open: every enemy ship of the world is lost
  await page.evaluate(()=>{const V=window.__voy,w=V.voy.w;w.result={winner:0,reason:'test',text:'試験：勝利'};});await page.waitForTimeout(1500);r.steps.push({at:'result set',...await read()});await page.screenshot({path:out+'/result-with-window.png'});
  const btn=await page.evaluate(()=>{const b=document.querySelector('#voySheet button');if(!b)return null;const q=b.getBoundingClientRect(),top=document.elementFromPoint(q.x+q.width/2,q.y+q.height/2);return {text:b.textContent.trim().slice(0,20),reachable:top===b||b.contains(top)};});r.steps.push({at:'sheet button',btn});
 }catch(e){r.errors.push('script: '+String(e.message).slice(0,300));}
 fs.writeFileSync(out+'/result-esc.json',JSON.stringify(r,null,1));console.log(JSON.stringify(r,null,0));await browser.close();})();
