// Stage 3 b in the browser: the tutorial's world, the enemy group brought 40 km off, every wing ordered to patrol a point 3 km off our flagship. Waits until a squadron
// flies craft by craft (s.ind) and checks that the 3D view draws each of its craft where the battle has it. usage: node probe-run.cjs <url> <outdir>
const {chromium}=require('playwright'),fs=require('fs');const [url,out]=process.argv.slice(2);
(async()=>{const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']}),page=await browser.newPage({viewport:{width:1400,height:800},deviceScaleFactor:1}),r={errors:[],steps:[]};page.on('pageerror',e=>r.errors.push('page: '+String(e.message).slice(0,300)));page.on('console',m=>{if(m.type()==='error')r.errors.push('console: '+m.text().slice(0,200));});
 await page.addInitScript(()=>{localStorage.clear();localStorage.setItem('yard.language','ja');});
 const read=()=>page.evaluate(()=>{const Y=window.__yard,t=Y.trial,V=window.__voy,voy=V.voy,w=voy.w,R=V.R,sys=t.rts.sys,B=t.battle,cf=B&&B.cf;
  const sq=[...w.squads.values()].filter(s=>s.sys===sys).map(s=>{const st=cf?.sq?.get(s.id);let worst=null,drawn=0;
   if(s.ind&&st?.list?.length){worst=0;const by=new Map(s.ind.map(x=>[x.id,x]));for(const q of st.list){const c=by.get(q.cid);if(!c)continue;drawn++;const p=c.pos,wp=[0,1,2].map(i=>B.O[i]+B.E[i]*p[0]+B.E[3+i]*p[1]+B.E[6+i]*p[2]),d=Math.hypot(q.pos[0]-wp[0],q.pos[1]-wp[1],q.pos[2]-wp[2]),v=Math.hypot(...c.vel);worst=Math.max(worst,d-v*.25);}}
   return {id:s.id,side:s.side,craft:s.craft,state:s.state,n:s.n,ind:s.ind?s.ind.length:0,indRun:s.indRun||null,join:s.ind&&s.indJoin!=null?+s.indJoin.toFixed(1):null,far:s.joinFar==null?null:+s.joinFar.toFixed(0),runs:s.runs||0,dmg:+(s.dmg||0).toFixed(0),drawn,worstOffBeyondOneTickM:worst==null?null:+worst.toFixed(1),downs:(s.downs||[]).map(d=>d.why).join(',')};});
  return {time:+w.time.toFixed(1),battle:w.battles.has(sys),hasCf:!!cf,sq};});
 try{await page.goto(url+'?splash=',{waitUntil:'domcontentloaded'});await page.waitForSelector('#splash.ready .splash-start',{timeout:300000});await page.evaluate(()=>document.querySelector('#splash.ready .splash-start').click());
  await page.waitForFunction(()=>window.__yard?.eng?.ready,null,{timeout:300000});await page.evaluate(async()=>{window.__yard.title.hide();await window.__voy.tut();});
  for(let i=0;i<150;i++){const busy=await page.evaluate(()=>[...document.querySelectorAll('body *')].some(e=>e.children.length===0&&/3D視点の準備中/.test(e.textContent||'')&&e.offsetParent!==null));if(!busy)break;await page.waitForTimeout(2000);}
  await page.waitForTimeout(2500);r.steps.push({at:'before',...await read()});
  r.placed=await page.evaluate(d=>{const V=window.__voy,voy=V.voy,w=voy.w,R=V.R,t=window.__yard.trial,sys=t.rts.sys,me=R.systemUnits(w,sys).find(u=>u.side===0),g=[...w.groups.values()].find(q=>q.side!==0&&q.units.some(id=>R.alive(w.units.get(id))&&w.units.get(id).squads?.length))||[...w.groups.values()].find(q=>q.side!==0&&q.units.some(id=>R.alive(w.units.get(id))));if(!g)return null;g.sys=sys;g.inbound=null;g.transit=null;g.order={type:'hold'};let k=0;
   for(const id of g.units){const u=w.units.get(id);if(!u)continue;Object.assign(u,{sys,pos:[me.pos[0]+d,0,me.pos[2]+k*1500],velocity:[0,0,0],warp:null,jump:null});for(const sid of u.squads||[]){const s=w.squads.get(sid);if(s){s.sys=sys;s.pos=u.pos.slice();}}k++;}
   const eu=w.units.get(g.units[0]);const added=null;
   const point=[me.pos[0]+3000,me.pos[1]+800,me.pos[2]+2500],orders=[];for(const wg of w.wings.values()){const h=w.units.get(wg.home);if(!h||h.sys!==sys)continue;if(wg.side!==0)continue;orders.push(wg.id+':'+R.orderWing(w,wg.id,{type:'strike',target:eu.id,approach:'bow'}));}
   return {g:g.id,n:k,orders,added:added&&added.id,dump:typeof window.__yard.trial.battle?.cf};},18000);
  let seen=null;for(let i=0;i<200&&!seen;i++){await page.waitForTimeout(2000);const s=await read();if(s.sq.some(q=>q.ind>0&&q.drawn>0&&q.indRun)){seen=s;r.steps.push({at:'craft by craft, drawn',...s});await page.screenshot({path:out+'/run-1.png'});}else if(i%10===9){r.steps.push({at:'waiting '+(i*2+2)+' s',...s});fs.writeFileSync(out+'/partial.json',JSON.stringify(r,null,1));}}
  if(seen){await page.waitForTimeout(4000);r.steps.push({at:'4 s later',...await read()});await page.screenshot({path:out+'/run-2.png'});
   for(let i=0;i<60;i++){await page.waitForTimeout(2000);const s=await read();if(!s.sq.some(q=>q.ind>0)){r.steps.push({at:'formations again',...s});await page.screenshot({path:out+'/run-3.png'});break;}}}
 }catch(e){r.errors.push('script: '+String(e.message).slice(0,300));}
 fs.writeFileSync(out+'/result-run.json',JSON.stringify(r,null,1));console.log(JSON.stringify(r).slice(0,6000));await browser.close();})();
