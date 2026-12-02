// The command window over the 3D view: opens with M, the view keeps running, a move order is given by a tap in the view. usage: node probe-window.cjs <url> <outdir>
const {chromium}=require('playwright'),fs=require('fs');const [url,out]=process.argv.slice(2);
(async()=>{const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']}),page=await browser.newPage({viewport:{width:1400,height:800},deviceScaleFactor:1}),r={errors:[],steps:[]};page.on('pageerror',e=>r.errors.push(String(e.message).slice(0,200)));
 await page.addInitScript(()=>{localStorage.clear();localStorage.setItem('yard.language','ja');});
 const read=()=>page.evaluate(()=>{const Y=window.__yard,t=Y.trial,V=window.__voy,voy=V.voy,w=voy.w,g=w.groups.get(voy.sel.group),el=document.querySelector('#voyage');return {time:+w.time.toFixed(1),orders:!!voy.orders,over3d:!!voy.over3d,cls:el.className,hidden:el.hidden,screen:voy.screen,side:(document.querySelector('#voySide')?.innerText||'').replace(/\s+/g,' ').slice(0,140),mapShown:getComputedStyle(document.querySelector('#voyMap')).display,cmd:voy.cmd?.type||null,sel:voy.sel.group,units:voy.sel.units.length,order:g?JSON.stringify(g.order).slice(0,120):null,specCam:t.specCam,frames:Y.renderHealth.frames};});
 try{await page.goto(url+'?splash=',{waitUntil:'domcontentloaded'});await page.waitForSelector('#splash.ready .splash-start',{timeout:300000});await page.evaluate(()=>document.querySelector('#splash.ready .splash-start').click());
  await page.waitForFunction(()=>window.__yard?.eng?.ready,null,{timeout:300000});await page.evaluate(async()=>{window.__yard.title.hide();await window.__voy.tut();});
  for(let i=0;i<150;i++){const busy=await page.evaluate(()=>[...document.querySelectorAll('body *')].some(e=>e.children.length===0&&/3D視点の準備中/.test(e.textContent||'')&&e.offsetParent!==null));if(!busy)break;await page.waitForTimeout(2000);}
  await page.waitForTimeout(2500);r.steps.push({at:'3D',...await read()});
  await page.keyboard.press('KeyM');await page.waitForTimeout(1500);r.steps.push({at:'M',...await read()});await page.screenshot({path:out+'/window-open.png'});
  await page.waitForTimeout(2000);r.steps.push({at:'2 s later',...await read()});
  // a friendly ship's mark: picks its task group
  const mark=await page.evaluate(()=>{const m=document.querySelector('.th-tmark[data-tmark^="u"]');if(!m)return null;const b=m.getBoundingClientRect();m.click();return {id:m.dataset.tmark,x:b.x,y:b.y};});await page.waitForTimeout(600);r.steps.push({at:'mark tap',mark,...await read()});
  // move: the button in the window, then a tap on the view
  const btn=await page.evaluate(()=>{const b=document.querySelector('#voySide [data-vact="cmd:move"]');if(b)b.click();return !!b;});await page.waitForTimeout(500);r.steps.push({at:'move button',btn,...await read()});
  await page.mouse.click(520,520);await page.waitForTimeout(800);r.steps.push({at:'tap on the view',...await read()});await page.screenshot({path:out+'/window-move.png'});
  await page.evaluate(()=>{const b=document.querySelector('#voySide [data-vgo="3d"]');if(b)b.click();});await page.waitForTimeout(800);r.steps.push({at:'closed',...await read()});
 }catch(e){r.errors.push('script: '+String(e.message).slice(0,300));}
 fs.writeFileSync(out+'/result-window.json',JSON.stringify(r,null,1));console.log(JSON.stringify(r,null,0));await browser.close();})();
