#!/usr/bin/env node
// Films the trial at an iPhone's size with a clock of its own (20 pictures a second of the game), into the job's log as base64. Not part of the game.
const {chromium}=require('playwright'),fs=require('fs'),{execFileSync}=require('child_process'),url=process.argv[2],group=process.env.GROUP,out=process.env.OUT+'/'+group,T0=Date.now();fs.mkdirSync(out,{recursive:true});
const say=(...a)=>console.log(`[${((Date.now()-T0)/1000).toFixed(0)}s]`,...a);
const send=(name,b)=>{const s=b.toString('base64'),N=6000;for(let i=0,k=0;i<s.length;i+=N,k++)console.log(`@@PIC ${name} ${k} ${Math.ceil(s.length/N)} ${s.slice(i,i+N)}`);say('sent',name,b.length);};
(async()=>{
 const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']}),context=await browser.newContext({viewport:{width:874,height:402},deviceScaleFactor:1.5,isMobile:true,hasTouch:true,locale:'ja-JP'}),page=await context.newPage();
 await page.addInitScript(()=>{addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent='html:root{--sa-left:62px!important;--sa-right:62px!important;--sa-top:0px!important;--sa-bottom:20px!important}';document.head.appendChild(s);});});
 page.on('pageerror',e=>say('PAGEERROR',e.message.slice(0,300)));await page.goto(url);
 const js=(f,a)=>page.evaluate(f,a),until=(f,ms)=>page.waitForFunction(f,null,{timeout:ms,polling:400}),wait=ms=>page.waitForTimeout(ms),pic=async n=>send(group+'-'+n,await page.screenshot({type:'jpeg',quality:80,timeout:90000}));
 await until(()=>{const s=document.querySelector('#splash'),b=s?.querySelector('.splash-start');return !s||s.classList.contains('out')||b&&!b.hidden;},240000);
 if(await page.locator('.splash-start:visible').count())await js(()=>document.querySelector('.splash-start').click());
 await until(()=>window.__yard?.eng?.ready&&(!document.querySelector('#splash')||document.querySelector('#splash').classList.contains('out')),180000);await wait(1500);
 const key=group==='xwing'?'x_wing_remodel':'imperial';await js(k=>__yard.openExample(k),key);await until(()=>__yard.ship&&__yard.stats,300000);await wait(4000);
 await js(()=>{const t=__yard.trial;t.sysKey='naboo';t.start='air';__yard.title.hide();return __yard.trialStart({system:'naboo'});});
 await until(()=>__yard.trial.on&&!document.querySelector('body.trial-on .load:not([hidden])'),300000);await wait(12000);
 // to 1,500 m over the ground (the ship: 9,000 m), at speed, the foils shut; targets ahead for the fighter
 say('SET',await js(craft=>{const t=__yard.trial,l=Math.hypot(...t.P),h0=l-(t._R||0);const up=t.P.map(x=>x/l);
   const u=(t.battle?.me)||t.systemsUnit,A=u?.inAir;const R=A?A.radius:null,to=craft?2000:9000;if(R)t.P=up.map(x=>x*(R+to));const f=[t.R[0],t.R[1],t.R[2]];t.V=f.map(x=>x*(craft?285:270));t.throttle=1;t.level=true;for(const q of t.targets||[]){}if(craft)__yard.trialCommand('foil:close');if(!t.ownOpen)__yard.trialCommand('own');
   return JSON.stringify({R,to,sys:t.sysKey,targets:t.targets.length,air:t.air0,fo:u?.fo?.d,own:t.ownOpen});},group==='xwing'));
 await wait(6000);await pic('first');
 // the game's clock in our hand
 await js(()=>{let Q=[],id=1e6;window.__vt=performance.now();performance.now=()=>__vt;window.requestAnimationFrame=f=>{Q.push([++id,f]);return id;};window.cancelAnimationFrame=i=>{Q=Q.filter(q=>q[0]!==i);};window.__tick=()=>{__vt+=50;const q=Q;Q=[];for(const [,f]of q)try{f(__vt);}catch(e){console.error(e);}return q.length;};});
 await wait(1500);
 const N=300,rows=[];
 for(let i=0;i<N;i++){
  if(Date.now()-T0>25*60e3){say('no more time at',i);break;}
  const r=await js(([i,craft])=>{const t=__yard.trial,u=(t.battle?.me)||t.systemsUnit,v=Math.hypot(...t.V)*3.6,d=t.foilUnit?.fo?.d||u?.fo?.d||[];
   __yard.view().renderScale=1;t.scaleAt=1e15;const d1=d.length&&d.every(x=>x>.99);
   if(i===50)t.throttle=-1;if(i>50&&!window.__open&&v<730){window.__open=i;__yard.trialCommand('foil:open');}if(window.__open&&!window.__fire)t.throttle=v<700?.2:0;
   if(window.__open&&d1&&!window.__fire&&i>window.__open+50){window.__fire=i;t.throttle=.1;}if(window.__fire){const a=t.targets.filter(q=>q.alive).map(q=>[Math.hypot(...q.pos.map((x,k)=>x-t.P[k])),q]).sort((a,b)=>a[0]-b[0])[0]?.[1];if(a&&i===window.__fire){const f=a.pos.map((x,k)=>x-t.P[k]),l=Math.hypot(...f);window.__aim=[l,f];__yard.trialCommand('target');}t.fire=i>window.__fire+15&&i<window.__fire+100;}
   const n=__tick();return [i,Math.round(v),d.map(x=>+x.toFixed(2)),u?.borne&&[+u.borne.wing.toFixed(2),+u.borne.lift.toFixed(2)],u?.sinks||0,t.throttle,!!t.fire,t.bolts.length,t.targets.filter(q=>q.alive).length,Math.round(u?.inAir?.up||0),n,t.warn];},[i,group==='xwing']);
  if(i%10===0){rows.push(r);say('F',JSON.stringify(r));}await page.screenshot({path:`${out}/${String(i).padStart(4,'0')}.jpg`,type:'jpeg',quality:88,timeout:90000});}
 await browser.close();
 execFileSync('ffmpeg',['-y','-loglevel','error','-framerate','20','-i',out+'/%04d.jpg','-c:v','libx264','-crf','24','-preset','slow','-pix_fmt','yuv420p','-vf','scale=1310:602','-movflags','+faststart',out+'.mp4']);send(group+'.mp4',fs.readFileSync(out+'.mp4'));
})().catch(e=>{console.error(e);process.exit(1);});
