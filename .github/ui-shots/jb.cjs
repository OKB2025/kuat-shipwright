// The start of a fleet battle, from the button to the controls: a film and measures. Not part of the game.
const pw=require('playwright'),fs=require('fs'),cp=require('child_process'),url=process.argv[2],KIND=process.env.KIND||'land',T0=Date.now(),say=(...a)=>console.log(`[${((Date.now()-T0)/1000).toFixed(0)}s]`,...a);
const out=(n,b)=>{const s=b.toString('base64'),N=6000;for(let i=0,k=0;i<s.length;i+=N,k++)console.log(`@@PIC ${n} ${k} ${Math.ceil(s.length/N)} ${s.slice(i,i+N)}`);say('pic',n,b.length);};
const PORT=KIND==='port',VP=PORT?[402,874]:[874,402];
(async()=>{
 const browser=await pw.chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']});
 const c=await browser.newContext({viewport:{width:VP[0],height:VP[1]},deviceScaleFactor:1.5,isMobile:true,hasTouch:true,locale:'ja-JP',timezoneId:'Asia/Tokyo'}),page=await c.newPage(),wait=ms=>page.waitForTimeout(ms),ev=s=>page.evaluate(s=>window.__ev(s),s),until=async(s,ms,n)=>{const t=Date.now();for(;;){if(await ev(s))return true;if(Date.now()-t>ms)throw Error('too long: '+n);await wait(200);}};
 page.on('pageerror',e=>say('PAGEERROR',e.stack.slice(0,600)));page.on('console',m=>{if(m.type()==='error')say('CONSOLE',m.text().slice(0,300));});
 await c.addInitScript(fs.readFileSync(__dirname+'/fake.js','utf8'));
 await page.addInitScript(p=>addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent=p?'html:root{--sa-top:59px!important;--sa-bottom:34px!important}':'html:root{--sa-left:62px!important;--sa-right:62px!important;--sa-top:0px!important;--sa-bottom:20px!important}';document.head.appendChild(s);}),PORT);
 await page.goto(url);await page.waitForFunction(()=>{const s=document.querySelector('#splash'),b=s?.querySelector('.splash-start');return !s||s.classList.contains('out')||b&&!b.hidden;},null,{timeout:240000,polling:200});await page.evaluate(()=>document.querySelector('.splash-start')?.click());await page.waitForFunction(()=>window.__yard?.eng?.ready&&window.__ev,null,{timeout:240000,polling:200});await wait(1500);say('ready');
 const shot=async n=>out(n,await page.screenshot({type:'jpeg',quality:84,timeout:120000}));let fr=0;fs.mkdirSync('/tmp/film',{recursive:true});
 const frame=async()=>{const b=await page.screenshot({type:'jpeg',quality:88,timeout:120000});fs.writeFileSync(`/tmp/film/${String(fr++).padStart(5,'0')}.jpg`,b);return b;},tick=ms=>page.evaluate(ms=>{__fk.tick(ms);},ms),state=()=>ev("(()=>{const o=trial.opening,h=document.querySelector('#trialHud'),r=e=>e?[e.className,e.hidden,!!e.inert]:null;return JSON.stringify({on:!!o?.on,t:o?.t==null?null:+o.t.toFixed(2),t2:o?.t2??null,ready:!!o?.ready,n:o?.ships?.length,plain:!!o?.plain,load:!!load.on,time:voy.w?.time??null,speed:voy.speed,hud:r(h),skip:!!document.querySelector('#openingSkip')});})()");
 let bad=0;
 const SETUP=`(()=>{const w=voy.w,B=trial.battle,L=globalThis.JB={};const f=w.units.get(B.follow)&&w.units.get(B.follow).side===0?w.units.get(B.follow):[...w.units.values()].filter(u=>u.side===0).sort((a,b)=>b.p.len-a.p.len)[0];const e=[...w.units.values()].filter(u=>u.side===1).sort((a,b)=>/^imperial/.test(b.design)-/^imperial/.test(a.design)||b.p.len-a.p.len)[0],g=w.groups.get(f.group),h=w.groups.get(e.group),S=w.sector.systems,home=f.sys,other=S[home].links.map(i=>w.sector.edges[i]).map(q=>q.a===home?q.b:q.a)[0],a=S[home].pos,b=S[other].pos,v=C.norm([b[0]-a[0],0,b[1]-a[1]]),r=[-v[2],0,v[0]];
  Object.assign(L,{w,f,e,g,h,home,other,v,r,at:(t,o,y)=>[v[0]*t+r[0]*o,y||0,v[2]*t+r[2]*o]});
  L.put=(q,flag,p,yaw)=>{const d=q.units.map(id=>w.units.get(id)),o=flag.pos.slice();d.forEach((u,i)=>{const k=u===flag?[0,0,0]:[(i%2?1:-1)*(2500+1500*i),(i%3-1)*600,-2500-900*i];Object.assign(u,{sys:home,pos:[p[0]+r[0]*k[0]+v[0]*-k[2],p[1]+k[1],p[2]+r[2]*k[0]+v[2]*-k[2]],velocity:[0,0,0],warp:null,jump:null,yaw});for(const id of u.squads){const s=w.squads.get(id);if(s&&s.state==='docked'){s.sys=home;s.pos=u.pos.slice();}}});q.sys=home;q.transit=null;q.inbound=null;q.tf=null;q.holdPos=null;};
  // the others far away and quiet: the scene has two groups
  const away=S.map((x,i)=>i).filter(i=>i!==home&&i!==other);for(const q of w.groups.values())if(q!==g&&q!==h&&q.sys===home){const z=away[q.side*3%away.length];q.sys=z;q.tf=null;q.order={type:'hold'};for(const id of q.units){const u=w.units.get(id);u.sys=z;u.velocity=[0,0,0];for(const k of u.squads){const s=w.squads.get(k);if(s){s.sys=z;}}}}voy.speed=1;
  L.put(h,e,L.at(-3e7,3e7),0);h.order={type:'hold'};w.sides[0].tc=new Map();
  return [f.name,f.design,f.p.len,e.name,e.design,e.p.len,g.units.length,h.units.length,home,other].join();})()`;
 const info=()=>ev("(()=>{const {w,f,e}=JB,h=C.heatOf(f),d=f.sys===e.sys&&f.sys!=null?Math.hypot(...f.pos.map((q,i)=>q-e.pos[i])):null;return JSON.stringify({t:+w.time.toFixed(2),sys:f.sys,v:Math.round(C.len(f.velocity)),sh:+(f.shield/f.shieldMax).toFixed(2),stow:!!f.stowed,heat:+(h.qJ/h.capacityJ).toFixed(2),stop:f.emergencyStop??null,burst:f.hyperBurst?.t??null,d,dead:!!f.dead,out:f.out||null,jump:trial.jump?.phase||null,follow:trial.battle?.follow===f.id,speed:voy.speed,paused:voy.paused??null,n:JB.g.units.map(id=>w.units.get(id)).filter(u=>u&&u.emergencyStop!=null).length});})()");
 try{
  await ev(`(()=>{window.KSPreload?.stop?.();hideTitle();voyOpen('setup');voyEnsureExamples();const s=voy.setup=voyNewSetup();Object.assign(s,{seed:5,seedFixed:true,region:'naboo',siege:null,own:'rebel',foe:'empire'});voyOb(s.own);voySetupFix(s);voyRenderSetup?.();window.__started=voyStartBattle().then(()=>'began',e=>{console.error('START '+e.stack);});})()`);
  await until("OPR.open||voy.w?.time>0||!!trial.opening",240000,'the plan');await wait(1500);if(await ev("OPR.open"))await ev("oprPress('start')");
  const t0=Date.now();for(;;){const s=JSON.parse(await state());if(s.t!=null||(!s.load&&s.on===false&&(s.time??0)>0))break;await wait(200);if(Date.now()-t0>420000)throw Error('no opening '+JSON.stringify(s));}
  say('OPENED',((Date.now()-t0)/1000).toFixed(0));await ev("trial.opening?openingSkip():0");await wait(800);
  await page.evaluate(()=>__fk.start());say('SETUP',await ev(SETUP));
  if(KIND==='leave'){
   await ev("(()=>{const {w,f,g,other,v}=JB;JB.put(g,f,[0,0,0],Math.atan2(v[2],v[0]));f.pos;for(const id of g.units){const u=w.units.get(id);u.hyperE=C.hyperUnitNeedJ(u);}voySpectateFollow?.(f,true);globalThis.JBo=R.orderJump(w,g.id,other);if(g.spool)g.spool.t=g.spool.need-1.5;})()");say('ORDER',await ev("JSON.stringify(JBo)"));
  }else{
   await ev("(()=>{const {w,f,g,e,h,home,other}=JB;const out=()=>{g.sys=null;g.order={type:'hold'};for(const id of g.units){const u=w.units.get(id);u.sys=null;u.velocity=[0,0,0];}};out();g.transit={to:home,from:other,path:[other,home]};R.arriveGroup(w,g);const {v,r}=JB,lat=C.dot(f.pos,r),y=f.pos[1];JB.lat=lat;out();g.transit={to:home,from:other,path:[other,home],t0:w.time-60,t1:w.time+4};delete g.arriveVel;JB.put(h,e,JB.at(2.2e6,lat+1500,y),Math.atan2(r[2],r[0]));w.sides[0].tc=new Map();voySpectateFollow?.(f,true);})()");
  }
  let shown=0,stopAt=null;for(let i=0;i<700;i++){
   if(KIND==='leave')await ev("(()=>{const {w,f,e,h,v,r}=JB;if(!JB.came&&f.hyperBurst&&f.hyperBurst.t>.4){JB.came=1;const p=C.dot(f.pos,v)+2.5e7;JB.put(h,e,JB.at(p,1500+C.dot(f.pos,r),f.pos[1]),Math.atan2(r[2],r[0]));}})()");
   await tick(33.34);await frame();if(i%10===0||shown<3){const q=JSON.parse(await info());if(q.stop!=null&&stopAt==null){stopAt=i;}if(stopAt!=null&&shown<3)shown++;say('AT',i,JSON.stringify(q));}
   if(stopAt!=null&&[2,60,150,300].includes(i-stopAt))await shot('s'+(i-stopAt));if(stopAt!=null&&i-stopAt>420)break;if(Date.now()-T0>1080000){say('TIME');break;}}
  await shot('9-last');say('EVENTS',await ev("JSON.stringify(voy.w.events.slice(-12).map(e=>e.text))"));
 }catch(e){bad++;say('FAILED',String(e.stack).slice(0,700),await state().catch(()=>''));await shot('failed').catch(()=>{});}
 if(fr>20){const f='/tmp/film.mp4';cp.execFileSync('ffmpeg',['-y','-loglevel','error','-framerate','30','-i','/tmp/film/%05d.jpg','-vf','scale=trunc(iw/2)*2:trunc(ih/2)*2','-c:v','libx264','-crf','21','-pix_fmt','yuv420p','-movflags','+faststart',f]);const b=fs.readFileSync(f);say('film',fr,b.length);out('film',b);}
 say('DONE bad',bad);await browser.close();
})().catch(e=>{say('ERROR',e.stack);process.exit(1);});
