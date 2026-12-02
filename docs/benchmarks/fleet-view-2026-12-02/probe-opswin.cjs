// The operational map as a window over the 3D view: opened from the command window, a tap on a task group moves the view, a jump is ordered in it and the window stays.
// usage: node probe-opswin.cjs <url> <outdir>
const {chromium}=require('playwright'),fs=require('fs');const [url,out]=process.argv.slice(2);
(async()=>{const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']}),page=await browser.newPage({viewport:{width:1400,height:800},deviceScaleFactor:1}),r={errors:[],steps:[]};page.on('pageerror',e=>r.errors.push(String(e.message).slice(0,200)));
 await page.addInitScript(()=>{localStorage.clear();localStorage.setItem('yard.language','ja');});
 const read=()=>page.evaluate(()=>{const Y=window.__yard,t=Y.trial,V=window.__voy,voy=V.voy,el=document.querySelector('#voyage'),c=document.querySelector('#voyMap'),q=c.getBoundingClientRect(),B=t.battle;return {time:+voy.w.time.toFixed(1),frames:Y.renderHealth.frames,specCam:t.specCam,rtsSys:t.rts?.sys??null,follow:B?.follow??null,jump:t.jump?(t.jump.phase||'follow'):null,orders:!!voy.orders,over3d:!!voy.over3d,opsWin:!!voy.opsWin,cls:el.className,hidden:el.hidden,screen:voy.screen,map:getComputedStyle(c).display==='none'?null:[Math.round(q.x),Math.round(q.y),Math.round(q.width),Math.round(q.height)],bar:(document.querySelector('.vs-winbar')?.innerText||'').replace(/\s+/g,' '),selGroup:voy.sel.group,selSys:voy.sel.sys,dest:voy.sel.dest};});
 const step=async at=>{r.steps.push({at,...await read()});};
 try{await page.goto(url+'?splash=',{waitUntil:'domcontentloaded'});await page.waitForSelector('#splash.ready .splash-start',{timeout:300000});await page.evaluate(()=>document.querySelector('#splash.ready .splash-start').click());
  await page.waitForFunction(()=>window.__yard?.eng?.ready,null,{timeout:300000});await page.evaluate(async()=>{window.__yard.title.hide();await window.__voy.tut();});
  for(let i=0;i<150;i++){const busy=await page.evaluate(()=>[...document.querySelectorAll('body *')].some(e=>e.children.length===0&&/3D視点の準備中/.test(e.textContent||'')&&e.offsetParent!==null));if(!busy)break;await page.waitForTimeout(2000);}
  await page.waitForTimeout(2500);await page.keyboard.press('KeyM');await page.waitForTimeout(800);await step('command window');
  await page.evaluate(()=>document.querySelector('#voySide .vs-winbar [data-vgo="ops"]').click());await page.waitForTimeout(1500);await step('map window');await page.screenshot({path:out+'/opswin.png'});
  await page.waitForTimeout(2000);await step('2 s later');
  // a tap on another of the player's task groups: it is selected and the view moves to its flagship
  const mark=await page.evaluate(()=>{const V=window.__voy,voy=V.voy,w=voy.w,t=window.__yard.trial,cur=w.units.get(t.battle.follow).group,c=document.querySelector('#voyMap').getBoundingClientRect(),m=(voy.opsMarks||[]).find(m=>{const g=w.groups.get(m.g);return g&&g.side===0&&m.g!==cur;});return m?{g:m.g,x:c.x+m.x,y:c.y+m.y,all:(voy.opsMarks||[]).length}:{all:(voy.opsMarks||[]).length};});r.mark=mark;
  if(mark.g){await page.mouse.click(mark.x,mark.y);await page.waitForTimeout(1500);await step('group tapped');}
  // a jump ordered in the window: the selected group, a neighbouring system
  const ord=await page.evaluate(()=>{const V=window.__voy,voy=V.voy,w=voy.w,g=w.groups.get(voy.sel.group)||[...w.groups.values()].find(q=>q.side===0&&q.sys!=null),S=w.sector,dest=S.systems[g.sys].links.map(i=>S.edges[i]).map(q=>q.a===g.sys?q.b:q.a)[0];voy.sel.group=g.id;voy.sel.ctg=null;voy.sel.dest=dest;return {g:g.id,dest,from:g.sys};});r.order=ord;await page.waitForTimeout(600);
  const jb=await page.evaluate(()=>{const b=document.querySelector('#voySide [data-vact="jump"]');if(b)b.click();return b?b.textContent.trim().slice(0,30):null;});r.jumpButton=jb;await page.evaluate(()=>{window.__voy.voy.speed=16;});
  let seen={};for(let i=0;i<90;i++){await page.waitForTimeout(2000);const s=await read();const k=(s.jump||'none')+'/'+s.rtsSys+'/'+s.over3d;if(!seen[k]){seen[k]=1;r.steps.push({at:'t'+i,...s});}if(s.rtsSys===ord.dest&&!s.jump)break;}
  await step('arrived');await page.screenshot({path:out+'/opswin-arrived.png'});
  await page.evaluate(()=>{const b=document.querySelector('#voySide .vs-winbar [data-vgo="cmdwin"]');if(b)b.click();});await page.waitForTimeout(1000);await step('command window again');
  await page.keyboard.press('Escape');await page.waitForTimeout(600);await step('Esc');
 }catch(e){r.errors.push('script: '+String(e.message).slice(0,300));}
 fs.writeFileSync(out+'/result-opswin.json',JSON.stringify(r,null,1));console.log(JSON.stringify(r));await browser.close();})();
