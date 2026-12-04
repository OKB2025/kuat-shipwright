// A battle with an enemy in the watched system: what the 3D view shows of it by its contact stage, the marks, the lines. The enemy group is brought in from
// elsewhere in the tutorial's world (placed 400 km off, then 30 km off). usage: node probe-foe.cjs <url> <outdir>
const {chromium}=require('playwright'),fs=require('fs');const [url,out]=process.argv.slice(2);
(async()=>{const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']}),page=await browser.newPage({viewport:{width:1400,height:800},deviceScaleFactor:1}),r={errors:[],steps:[]};page.on('pageerror',e=>r.errors.push(String(e.message).slice(0,200)));
 await page.addInitScript(()=>{localStorage.clear();localStorage.setItem('yard.language','ja');});
 const read=()=>page.evaluate(()=>{const Y=window.__yard,t=Y.trial,V=window.__voy,voy=V.voy,w=voy.w,R=V.R,sys=t.rts.sys,us=R.systemUnits(w,sys).filter(R.alive),foes=us.filter(u=>u.side!==0);
  const marks=[...document.querySelectorAll('.th-tmark')].filter(m=>!m.hidden).map(m=>m.dataset.tmark+':'+(m.querySelector('b')?.textContent||'').slice(0,26));
  const c=document.querySelector('#trialHud canvas.th-ord');let ink=null;if(c&&!c.hidden){const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;ink=0;for(let i=3;i<d.length;i+=4)if(d[i]>40)ink++;}
  return {time:+w.time.toFixed(1),sensors:w.sensors,battle:w.battles.has(sys),own:us.length-foes.length,foes:foes.map(u=>({id:u.id,stage:R.contactStage(w,0,u),dist:Math.round(Math.hypot(...u.pos.map((x,i)=>x-us.find(q=>q.side===0).pos[i]))/1000)})),marks,ink,specCam:t.specCam,result:!!w.result};});
 try{await page.goto(url+'?splash=',{waitUntil:'domcontentloaded'});await page.waitForSelector('#splash.ready .splash-start',{timeout:300000});await page.evaluate(()=>document.querySelector('#splash.ready .splash-start').click());
  await page.waitForFunction(()=>window.__yard?.eng?.ready,null,{timeout:300000});await page.evaluate(async()=>{window.__yard.title.hide();await window.__voy.tut();});
  for(let i=0;i<150;i++){const busy=await page.evaluate(()=>[...document.querySelectorAll('body *')].some(e=>e.children.length===0&&/3D視点の準備中/.test(e.textContent||'')&&e.offsetParent!==null));if(!busy)break;await page.waitForTimeout(2000);}
  await page.waitForTimeout(2500);r.steps.push({at:'before',...await read()});
  const put=d=>page.evaluate(d=>{const V=window.__voy,voy=V.voy,w=voy.w,R=V.R,t=window.__yard.trial,sys=t.rts.sys,me=R.systemUnits(w,sys).find(u=>u.side===0),g=[...w.groups.values()].find(q=>q.side!==0&&q.units.some(id=>R.alive(w.units.get(id))));if(!g)return null;g.sys=sys;g.inbound=null;g.transit=null;g.order={type:'hold'};let k=0;for(const id of g.units){const u=w.units.get(id);if(!u)continue;Object.assign(u,{sys,pos:[me.pos[0]+d,0,me.pos[2]+k*1500],velocity:[0,0,0],warp:null,jump:null});k++;}return {g:g.id,n:k};},d);
  r.placed=await put(4e5);await page.waitForTimeout(6000);r.steps.push({at:'enemy 400 km off, 6 s',...await read()});await page.screenshot({path:out+'/foe-far.png'});
  r.placed2=await put(3e4);await page.waitForTimeout(8000);r.steps.push({at:'enemy 30 km off, 8 s',...await read()});await page.screenshot({path:out+'/foe-near.png'});
  await page.evaluate(()=>{const v=window.__yard.view();v.cam.r=90000;v.cam.ph=.5;window.__yard.trial.fleetSpan=40000;});await page.waitForTimeout(1500);r.steps.push({at:'pulled back to 90 km',...await read()});await page.screenshot({path:out+'/foe-wide.png'});
  await page.keyboard.press('KeyM');await page.waitForTimeout(1500);r.steps.push({at:'window',...await read()});
  // attack: the order button, then the enemy's mark
  const b=await page.evaluate(()=>{const b=document.querySelector('#voySide [data-vact="cmd:attack"]');if(b)b.click();return !!b;});await page.waitForTimeout(400);
  const m=await page.evaluate(()=>{const V=window.__voy,w=V.voy.w,ms=[...document.querySelectorAll('.th-tmark')].filter(m=>!m.hidden&&/^u/.test(m.dataset.tmark)),foe=ms.find(m=>{const u=w.units.get(m.dataset.tmark.slice(1));return u&&u.side!==0;});if(foe)foe.click();return foe?foe.dataset.tmark:null;});await page.waitForTimeout(1500);
  r.attack={button:b,mark:m,order:await page.evaluate(()=>{const V=window.__voy,voy=V.voy,g=voy.w.groups.get(voy.sel.group);return g?JSON.stringify(g.order).slice(0,100):null;})};r.steps.push({at:'attack ordered',...await read()});await page.screenshot({path:out+'/foe-attack.png'});
 }catch(e){r.errors.push('script: '+String(e.message).slice(0,300));}
 fs.writeFileSync(out+'/result-foe.json',JSON.stringify(r,null,1));console.log(JSON.stringify(r));await browser.close();})();
