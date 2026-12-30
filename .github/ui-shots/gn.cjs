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
 const open=async(own,tab='orbat')=>{await ev(`(()=>{hideTitle();voyOpen('setup');voyEnsureExamples();const s=voy.setup=voyNewSetup();Object.assign(s,{seed:5,seedFixed:true,region:'naboo',siege:null,own:'${own}',foe:'${own==='empire'?'rebel':'empire'}',scale:'standard',tab:'${tab}'});const ob=voyAutoOrbat('${own}','standard',R.rng(3),{cap:48});if(s.own===voyEdFac(s)){const o=voyOb(s.own);o.ctgs=ob.ctgs;}voySetupFix(s);voyRenderSetup();})()`);await until('!voy.pending.size',180000,'pending');await wait(2500);await ev('voyRenderSetup()');await wait(800);};
 const names=()=>ev("JSON.stringify(voyEdOb(voy.setup).ctgs.map(c=>[c.name,c.tgs.map(t=>t.name+' '+(voyTgShort(t.name))+' '+t.ships.length)]))");
 try{
  await ev("window.KSPreload?.stop?.()");
  for(const f of ['rebel','empire']){await open(f);say('NAMES',f,await names());await shot(f+'-1');
   await ev("(()=>{const e=document.querySelector('[data-ob=fltpick]');e?.click();})()");await wait(700);await ev("document.querySelector('.obq-flts')?.scrollIntoView({block:'center'})");await wait(500);await shot(f+'-2');
   if(f==='rebel'){await ev("document.querySelector('[data-flt=guard]')?.click()");await wait(4000);await ev("[...document.querySelectorAll('.obq-flts')].pop()?.scrollIntoView({block:'center'})");await shot(f+'-3');say('ADDED',await names());}}
  // the battle: the names on the groups and on the map
  await ev("(()=>{voy.setup.tab='sortie';window.__started=voyStartBattle().then(()=>'began',e=>{console.error('START '+e.stack);});})()");
  await until("OPR.open||voy.w?.time>0||!!trial.opening",240000,'the plan');await wait(2500);await shot('plan');if(await ev("OPR.open"))await ev("oprPress('start')");
  const t0=Date.now();for(;;){const s=JSON.parse(await state());if(s.t!=null||(!s.load&&s.on===false&&(s.time??0)>0))break;await wait(200);if(Date.now()-t0>420000)throw Error('no opening');}
  await ev("trial.opening?openingSkip():0");await wait(4000);await shot('battle');
  say('W',await ev("JSON.stringify([...voy.w.ctgs.values()].map(c=>[c.side,c.name,c.tgs.map(i=>voy.w.groups.get(i)?.name)]))"));
  await ev("voyOrdersOpen('ops')");await wait(3000);await shot('ops');
 }catch(e){bad++;say('FAILED',String(e.stack).slice(0,700));await shot('failed').catch(()=>{});}
 say('DONE bad',bad);await browser.close();
})().catch(e=>{say('ERROR',e.stack);process.exit(1);});
