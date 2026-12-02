// The fleet view and the command window when the followed ship jumps, when it is lost, and when a ship is flown from the window.
// usage: node probe-jump.cjs <url> <outdir> <scenario: jump-window | jump-closed | sunk | pilot>
const {chromium}=require('playwright'),fs=require('fs');const [url,out,scn]=process.argv.slice(2);
(async()=>{const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']}),page=await browser.newPage({viewport:{width:1400,height:800},deviceScaleFactor:1}),r={scenario:scn,errors:[],steps:[]};page.on('pageerror',e=>r.errors.push(String(e.message).slice(0,200)));
 await page.addInitScript(()=>{localStorage.clear();localStorage.setItem('yard.language','ja');});
 const read=()=>page.evaluate(()=>{const Y=window.__yard,t=Y.trial,V=window.__voy,voy=V.voy,el=document.querySelector('#voyage'),B=t.battle;return {time:+voy.w.time.toFixed(1),on:t.on,spectate:t.spectate,specCam:t.specCam,r:Math.round(Y.view().cam.r),rtsSys:t.rts?.sys??null,follow:B?.follow??null,jump:t.jump?(t.jump.phase||'follow'):null,orders:!!voy.orders,over3d:!!voy.over3d,cls:el.className,hidden:el.hidden,screen:voy.screen,tacSys:voy.tac?.sys??null,manual:!!(t.rts&&!t.rts.spectate)};});
 const step=async at=>{r.steps.push({at,...await read()});};
 try{await page.goto(url+'?splash=',{waitUntil:'domcontentloaded'});await page.waitForSelector('#splash.ready .splash-start',{timeout:300000});await page.evaluate(()=>document.querySelector('#splash.ready .splash-start').click());
  await page.waitForFunction(()=>window.__yard?.eng?.ready,null,{timeout:300000});await page.evaluate(async()=>{window.__yard.title.hide();await window.__voy.tut();});
  for(let i=0;i<150;i++){const busy=await page.evaluate(()=>[...document.querySelectorAll('body *')].some(e=>e.children.length===0&&/3D視点の準備中/.test(e.textContent||'')&&e.offsetParent!==null));if(!busy)break;await page.waitForTimeout(2000);}
  await page.waitForTimeout(2500);await step('3D');
  if(scn==='jump-window'||scn==='jump-closed'){
   if(scn==='jump-window'){await page.keyboard.press('KeyM');await page.waitForTimeout(800);await step('window open');}
   const ord=await page.evaluate(()=>{const V=window.__voy,voy=V.voy,w=voy.w,R=V.R,t=window.__yard.trial,f=w.units.get(t.battle.follow),g=w.groups.get(f.group),S=w.sector,dest=S.systems[f.sys].links.map(i=>S.edges[i]).map(q=>q.a===f.sys?q.b:q.a)[0];for(const q of w.groups.values())if(q.side===0&&q.sys===f.sys&&q!==g)R.orderJump(w,q.id,dest);const x=R.orderJump(w,g.id,dest);voy.speed=16;return {ok:x.ok,why:x.why||null,dest,from:f.sys};});r.order=ord;
   let seen={};for(let i=0;i<90;i++){await page.waitForTimeout(2000);const s=await read();const k=(s.jump||'none')+'/'+s.rtsSys;if(!seen[k]){seen[k]=1;r.steps.push({at:'t'+i,...s});}if(s.rtsSys===ord.dest&&!s.jump)break;}
   await step('after');await page.screenshot({path:out+'/'+scn+'.png'});
   await page.keyboard.press('KeyM');await page.waitForTimeout(1000);await step('M after arrival');
  }else if(scn==='sunk'){
   await page.evaluate(()=>{const V=window.__voy,w=V.voy.w,t=window.__yard.trial,f=w.units.get(t.battle.follow);window.__old=f.id;f.dead=true;f.fate='test';});
   for(let i=0;i<8;i++){await page.waitForTimeout(1500);await step('s'+i);if(r.steps.at(-1).follow!==r.steps[0].follow)break;}
   await page.screenshot({path:out+'/sunk.png'});
  }else if(scn==='pilot'){
   await page.keyboard.press('KeyM');await page.waitForTimeout(800);await step('window open');
   await page.evaluate(()=>{const m=document.querySelector('.th-tmark[data-tmark^="u"]');if(m)m.click();});await page.waitForTimeout(500);
   const b=await page.evaluate(()=>{const b=document.querySelector('#voySide [data-vpilot]');if(b)b.click();return b?b.textContent.trim():null;});r.pilotButton=b;
   for(let i=0;i<60;i++){await page.waitForTimeout(2000);const s=await read();if(s.manual&&s.on)break;}
   await page.waitForTimeout(3000);await step('flying');
   await page.evaluate(()=>window.__yard.trialCommand('exit'));
   for(let i=0;i<60;i++){await page.waitForTimeout(2000);const s=await read();if(s.spectate&&s.on)break;}
   await page.waitForTimeout(2000);await step('back');await page.keyboard.press('KeyM');await page.waitForTimeout(1000);await step('M again');await page.screenshot({path:out+'/pilot-back.png'});
  }
 }catch(e){r.errors.push('script: '+String(e.message).slice(0,300));}
 fs.writeFileSync(out+'/result-'+scn+'.json',JSON.stringify(r,null,1));console.log(JSON.stringify(r));await browser.close();})();
