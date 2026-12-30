const pw=require('playwright');const url=process.argv[2],group=process.env.GROUP,T0=Date.now();
const say=(...a)=>console.log(`[${((Date.now()-T0)/1000).toFixed(0)}s]`,...a);
const SIZE={land:{width:874,height:402},port:{width:402,height:874},desk:{width:1440,height:900}};
(async()=>{
 const browser=await pw.chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']});
 const open=async(size)=>{
  const desk=size==='desk',context=await browser.newContext({viewport:SIZE[size],deviceScaleFactor:desk?1:1.5,isMobile:!desk,hasTouch:!desk,locale:'ja-JP'}),page=await context.newPage();
  await page.addInitScript(size=>{const css=size==='land'?'html:root{--sa-left:62px!important;--sa-right:62px!important;--sa-top:0px!important;--sa-bottom:20px!important}':size==='port'?'html:root{--sa-top:62px!important;--sa-bottom:34px!important;--sa-left:0px!important;--sa-right:0px!important} html:root.ks-rot{--sa-left:62px!important;--sa-right:34px!important;--sa-top:0px!important;--sa-bottom:0px!important}':'';
   addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent=css;document.head.appendChild(s);});},size);
  page.on('pageerror',e=>say('PAGEERROR',e.message.slice(0,300)));await page.goto(url);
  const q={page,context,js:(f,a)=>page.evaluate(f,a),wait:ms=>page.waitForTimeout(ms),until:(f,ms=60000,a=null)=>page.waitForFunction(f,a,{timeout:ms,polling:400}),
   click:async(s,ms=20000)=>{await page.waitForFunction(s=>[...document.querySelectorAll(s)].some(e=>e.getClientRects().length&&!e.disabled),s,{timeout:ms,polling:200});await page.evaluate(s=>[...document.querySelectorAll(s)].find(e=>e.getClientRects().length&&!e.disabled).click(),s);await page.waitForTimeout(400);},
   shot:async n=>{let b;for(let i=0;!b;i++)try{b=await page.screenshot({type:'jpeg',quality:75,timeout:90000});}catch(e){if(i>2)throw e;}const s=b.toString('base64'),N=6000;const name=`${group}-${size}-${n}`;for(let i=0,k=0;i<s.length;i+=N,k++)console.log(`@@PIC ${name} ${k} ${Math.ceil(s.length/N)} ${s.slice(i,i+N)}`);say('pic',name,b.length);},
   step:async(n,f)=>{try{say('step',n);await f();}catch(e){say('FAILED',n,String(e.message).slice(0,400).replace(/\n/g,' '));await q.shot('failed-'+n).catch(()=>{});}}};
  await q.until(()=>{const s=document.querySelector('#splash'),b=s?.querySelector('.splash-start');return !s||s.classList.contains('out')||b&&!b.hidden;},240000);await q.js(()=>document.querySelector('.splash-start')?.click());
  await q.until(()=>window.__yard?.eng?.ready&&(!document.querySelector('#splash')||document.querySelector('#splash').classList.contains('out')),180000);await q.wait(1200);say('ready',size);return q;};
 const G={
  async design(size){const m=await open(size);await m.step('design',async()=>{
    await m.js(async()=>{await __yard.openExample('dreadnaught_katana');__yard.title.hide();});await m.until(()=>{const y=__yard,e=y.eng;return y.ship?._geoProxy&&y.meshStore.bounds&&e.geoGen>=e.gen&&!e.uploading&&y.stats;},400000);await m.wait(2500);await m.shot('0-ship');
    say('WARN',await m.js(()=>JSON.stringify([...(__yard.stats.warnings||__yard.stats.warn||[])].filter(x=>/circuit|回路/.test(JSON.stringify(x))).slice(0,3))));
    await m.js(()=>document.querySelector('[data-ds-nav="list"]')?.click());await m.wait(1200);await m.js(()=>{for(const d of document.querySelectorAll('#dsBody details'))d.open=true;const e=[...document.querySelectorAll('#dsBody button')].find(e=>/従属回路/.test(e.textContent));e?.scrollIntoView({block:'center'});});await m.wait(600);await m.shot('1-list');
    say('ROW',await m.js(()=>{const e=[...document.querySelectorAll('#dsBody button')].find(e=>/従属回路/.test(e.textContent));if(!e)return [...document.querySelectorAll('#dsBody button')].map(e=>e.textContent.trim().slice(0,12)).slice(0,60).join('|');const h=e.outerHTML.slice(0,300);e.click();return h;}));await m.wait(1500);
    say('AFTER',await m.js(()=>[...document.querySelectorAll('[data-ds]')].filter(e=>e.getClientRects().length).map(e=>e.dataset.ds+':'+e.textContent.trim().slice(0,10)).join(' ')));
    say('IDBOX',await m.js(()=>{const e=document.querySelector('[data-circuit-id]');e?.scrollIntoView({block:'center'});return !!e&&!!e.getClientRects().length;}));await m.wait(700);await m.shot('2-id');
    await m.js(()=>{const e=document.querySelector('[data-circuit-role]');e.value='master';e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));});await m.wait(1500);say('ROLE',await m.js(()=>JSON.stringify(__yard.ship.parts.find(p=>p.k==='slaveCircuit').circuit)));
    await m.js(()=>document.querySelector('[data-ds-nav="performance"]')?.click());await m.wait(1500);say('TABS',await m.js(()=>[...document.querySelectorAll('[data-tab]')].map(e=>e.dataset.tab+':'+e.textContent.trim()).join(' ')));
    say('CREWBTN',await m.js(()=>{for(const d of document.querySelectorAll('details'))d.open=true;const e=[...document.querySelectorAll('[data-crew-kind]')];e[0]?.scrollIntoView({block:'center'});return e.length+' '+e.filter(x=>x.getClientRects().length).length;}));await m.wait(800);await m.shot('3-crew');
    await m.js(()=>document.querySelector('[data-crew-kind="droid"]')?.click());await m.wait(3500);await m.js(()=>document.querySelector('[data-crew-kind]')?.scrollIntoView({block:'center'}));await m.wait(500);say('DROID',await m.js(()=>JSON.stringify([__yard.ship.crewKind,__yard.stats.crew,__yard.stats.crewDroids])));await m.shot('4-droid');
   });await m.context.close();},
  async battle(size){const m=await open(size),R=async()=>{await m.click('[data-voy="tab:sortie"]').catch(()=>{});await m.wait(900);};
   await m.step('setup',async()=>{await m.js(()=>document.querySelector('[data-title-mode="voyage"]')?.click());await m.wait(500);await m.js(()=>document.querySelector('[data-title="fleetbattle"]').click());await m.wait(1500);await m.js(()=>__voy.open('setup'));await m.wait(2500);
    await R();const OB=()=>m.js(()=>{const s=__voy.voy.setup;return JSON.stringify([s.own,s.foe]);});say('OB',await OB());
    say('OPEN',await m.js(()=>[...document.querySelectorAll('[data-obq],[data-voy]')].filter(e=>e.getClientRects().length).slice(0,60).map(e=>e.dataset.obq||e.dataset.voy).join(' ')));
    await m.js(()=>{const s=[...document.querySelectorAll('select')].find(e=>[...e.options].some(o=>o.value==='republic')&&e.getClientRects().length);if(s){s.value='republic';s.dispatchEvent(new Event('input',{bubbles:true}));s.dispatchEvent(new Event('change',{bubbles:true}));}});await m.wait(1500);say('OB',await OB());
    await m.js(()=>{const v=__voy.voy,ob=v.orbat.factions.republic;v.setup.ownOb=null;for(const c of ob.ctgs)for(const t of c.tgs)t.ships=[];});
    await m.js(()=>{document.querySelector('[data-obq="all"][aria-pressed="false"]')?.click();});await R();await m.shot('a-empty');
    say('HAS',await m.js(()=>[...document.querySelectorAll('[data-obq^="add:"]')].map(e=>e.dataset.obq).filter(k=>/katana/.test(k)).join(' ')));
    for(let i=0;i<3;i++){await m.js(()=>[...document.querySelectorAll('[data-obq^="add:"]')].find(e=>/dreadnaught_katana$/.test(e.dataset.obq))?.click());await m.wait(1500);}
    await m.until(()=>{const ob=__voy.voy.orbat.factions.republic;return ob.ctgs.flatMap(c=>c.tgs.flatMap(t=>t.ships)).length===3;},120000);await m.wait(2500);await m.shot('b-slaves-only');say('TEXT',await m.js(()=>[...document.querySelectorAll('*')].filter(e=>!e.children.length&&/従属回路/.test(e.textContent)&&e.getClientRects().length).map(e=>e.textContent).join(' | ')+' START '+[...document.querySelectorAll('[data-voy="start"]')].map(e=>e.disabled).join()));
    await m.js(()=>[...document.querySelectorAll('[data-obq^="add:"]')].find(e=>/add:(example:)?katana$/.test(e.dataset.obq))?.click());await m.until(()=>{const ob=__voy.voy.orbat.factions.republic;return ob.ctgs.flatMap(c=>c.tgs.flatMap(t=>t.ships)).length===4;},120000);await m.wait(2500);await m.shot('c-with-master');say('START',await m.js(()=>[...document.querySelectorAll('[data-voy="start"]')].map(e=>e.disabled).join()));
   });
   await m.step('fight',async()=>{await m.click('[data-voy="start"]',90000);await m.wait(6000);await m.shot('d-plan');say('BTN',await m.js(()=>[...document.querySelectorAll('button')].filter(e=>e.getClientRects().length).map(e=>e.textContent.trim().slice(0,14)+'{'+Object.entries(e.dataset).map(x=>x.join('=')).join()+'}').slice(0,50).join(' ')));
    await m.js(()=>[...document.querySelectorAll('button')].filter(e=>e.getClientRects().length).find(e=>/^(この計画で|始める|作戦開始|開始|出撃|戦闘開始|この作戦で)/.test(e.textContent.trim()))?.click());
    await m.until(()=>__voy.voy.w&&!__voy.voy.loading&&__yard.trial.on&&__yard.trial.battle?.spectate,300000);await m.wait(4000);await m.js(()=>document.querySelector('[data-vtut="close"]')?.click());
    const info=()=>m.js(()=>{const w=__voy.voy.w;return JSON.stringify({t:Math.round(w.time),u:[...w.units.values()].filter(u=>u.side===0).map(u=>[u.name,u.design,u.status,!!u.dead,!!u.linked,!!u.unled,u.lastOrder?.type])});});say('W',await info());await m.shot('e-battle');
    await m.js(()=>{const w=__voy.voy.w,us=[...w.units.values()].filter(u=>u.side===0),k=us.find(u=>/^katana|:katana/.test(u.design))||us.find(u=>u.p.circuits?.some(c=>c.role==='master'));k.dead=true;k.status='dead';k.fate='hull';for(let i=0;i<8;i++)Rts.step(w,.25);});await m.wait(1500);say('W',await info());await m.shot('f-master-lost');
    const id=await m.js(()=>{const w=__voy.voy.w,u=[...w.units.values()].find(u=>u.side===0&&!u.dead);__voy.deck.unit(u);__voy.deck.render();return u.id;});await m.wait(1500);await m.shot('g-unit');
    say('SEEN',await m.js(()=>[...document.querySelectorAll('*')].filter(e=>!e.children.length&&/指揮喪失|停止・自衛|従属回路/.test(e.textContent)&&e.getClientRects().length).map(e=>e.textContent).join(' | ')));
    await m.js(()=>{document.querySelector('[data-spec="orders"]')?.click();});await m.wait(1500);await m.shot('h-orders');
    say('SEEN',await m.js(()=>[...document.querySelectorAll('*')].filter(e=>!e.children.length&&/指揮喪失|停止・自衛|従属回路/.test(e.textContent)&&e.getClientRects().length).map(e=>e.textContent).join(' | ')));
   });await m.context.close();},
 };
 await G[group.split('-')[0]](group.split('-')[1]);await browser.close();})().catch(e=>{say('ERROR',e.stack);process.exit(1);});
