// The landing places of a siege, pictured (temporary, not part of the game). GROUP=land|port|desk|en|film node sg.cjs URL
const pw=require('playwright'),url=process.argv[2],group=process.env.GROUP||'land',T0=Date.now(),say=(...a)=>console.log(`[${((Date.now()-T0)/1000).toFixed(0)}s]`,...a);
const SIZE={land:{width:874,height:402},en:{width:874,height:402},port:{width:402,height:874},desk:{width:1280,height:720},film:{width:1280,height:720}}[group],desk=SIZE.width===1280;
(async()=>{
 const browser=await pw.chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']}),context=await browser.newContext({viewport:SIZE,deviceScaleFactor:desk?1:1.5,isMobile:!desk,hasTouch:!desk,locale:'ja-JP'}),page=await context.newPage();
 await page.addInitScript(({en,desk,port})=>{if(en)try{localStorage.setItem('yard.language','en');}catch(e){}const css=desk?'':port?'html:root{--sa-top:62px!important;--sa-bottom:34px!important;--sa-left:0px!important;--sa-right:0px!important} html:root.ks-rot{--sa-left:62px!important;--sa-right:34px!important;--sa-top:0px!important;--sa-bottom:0px!important}':'html:root{--sa-left:62px!important;--sa-right:62px!important;--sa-top:0px!important;--sa-bottom:20px!important}';addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent=css;document.head.appendChild(s);});},{en:group==='en',desk,port:group==='port'});
 page.on('pageerror',e=>say('PAGEERROR',e.message.slice(0,300)));await page.goto(url);
 const until=(f,ms=60000,a=null)=>page.waitForFunction(f,a,{timeout:ms,polling:400}),wait=ms=>page.waitForTimeout(ms),ev=(f,a)=>page.evaluate(([s,a])=>window.__gd('('+s+')')(a),[f.toString(),a]);
 const shot=async(n,q=62)=>{const s=(await page.screenshot({type:'jpeg',quality:q,timeout:90000})).toString('base64'),N=6000;for(let i=0,k=0;i<s.length;i+=N,k++)console.log(`@@PIC ${group}-${n} ${k} ${Math.ceil(s.length/N)} ${s.slice(i,i+N)}`);};
 await until(()=>{const s=document.querySelector('#splash'),b=s?.querySelector('.splash-start');return !s||s.classList.contains('out')||b&&!b.hidden;},240000);await page.evaluate(()=>document.querySelector('.splash-start')?.click());await until(()=>window.__yard?.eng?.ready,180000);await wait(1200);
 say('world',await ev(()=>{const C=Core,D=YardFleetData.designs,design=k=>({key:k,name:k,faction:D[k].faction,p:C.emptyDesignProfile(C.referenceSpeedProfile(D[k].p,k)),info:D[k].info});
  const key=e=>Object.keys(R.CRAFT).find(k=>R.CRAFT[k].example===e),men=n=>Array.from({length:n},(_,i)=>R.makeRegiment('empire',`第${i+1}連隊`,{...R.STORM_REGIMENT})),ship=(key_,name,g)=>({design:key_,name,air:[{craft:key('theta_barge'),n:4},{craft:key('zeta_carryall'),n:4},{craft:key('gamma_transport'),n:4}].filter(q=>q.craft),ground:g||[],troops:0,landers:[]});
  const come=[ship('imperial2','キメラ',men(2)),ship('imperial2','アヴェンジャー',men(1)),ship('imperial2','ストームホーク',men(1))];
  const w=R.createWorld({region:'kuat',seed:7,designs:['imperial2','munificent'].map(design),siege:{attacker:0,fort:2},sides:['empire','cis'].map((faction,i)=>({faction,ai:!!i})),fleets:[{ctgs:come.map((s,i)=>({name:`第${i+1}任務部隊`,tgs:[{name:`第${i+1}任務群`,ships:[s]}]}))},{ctgs:[{name:'乙',tgs:[{name:'乙群',ships:[{design:'munificent',name:'M',air:[],ground:[],troops:0,landers:[]}]}]}]}]});
  for(const u of w.units.values())delete u.warp;let i=0;for(const g of w.groups.values())if(g.side===0){g.transit=null;g.sys=w.siege.sys;for(const id of g.units){const u=w.units.get(id);u.sys=w.siege.sys;u.pos=[i*4e5,0,i*1.5e5];i++;}}else for(const id of g.units){w.units.get(id).sys=null;}
  hideTitle();voy.w=w;voy.open=true;voy.speed=0;voy.setup=voyNewSetup();document.querySelector('#voyage').hidden=false;try{voyShow('ops');}catch(e){return 'show '+e.message;}return JSON.stringify([sgCan(w),sgShips(w).length,w.siege.sys,w.sector.systems[w.siege.sys].name]);}));
 const settle=async()=>{await page.waitForFunction(()=>window.__gd('SG.step>=SG_STEPS.length'),null,{timeout:60000}).catch(()=>say('not painted'));await wait(200);};
 const over=async n=>say('OVER',n,await page.evaluate(()=>JSON.stringify([...document.querySelectorAll('.sg *')].filter(e=>e.scrollWidth>e.clientWidth+2&&e.clientWidth>0&&!e.closest('svg,select')).map(e=>e.className+':'+e.textContent.trim().slice(0,20)+' '+e.scrollWidth+'>'+e.clientWidth).slice(0,8))));
 const small=async()=>say('SMALL',await page.evaluate(()=>JSON.stringify([...document.querySelectorAll('.sg button')].map(e=>[e.textContent.trim().slice(0,12)||e.getAttribute('aria-label'),e.getBoundingClientRect()]).filter(q=>q[1].width&&Math.min(q[1].width,q[1].height)<40).map(q=>q[0]+' '+Math.round(q[1].width)+'x'+Math.round(q[1].height)))));
 const press=async(x,y)=>{if(desk)await page.mouse.click(x,y);else await page.touchscreen.tap(x,y);await wait(400);};
 const adv=s=>ev(s=>{const w=voy.w;for(let i=0;i<s/2;i++){w.time+=2;R.groundHooks.landing(w,2);}voy.sgK=null;sgSay();voyRenderHud();},s);
 if(group!=='film'){
  await wait(1500);await shot('0-ops');await ev(()=>{sgOpen();});await settle();await shot('1-open');await over('1');await small();
  say('TAKE',await ev(()=>{const cv=$('#sgCv'),b=cv.getBoundingClientRect(),e=[...document.querySelectorAll('#sgPins button')].find(e=>!e.hidden),r=e?.getBoundingClientRect();return JSON.stringify([b.x,b.y,b.width,b.height,r&&[r.x+r.width/2,r.y+r.height/2],[...document.querySelectorAll('#sgPins button')].filter(e=>!e.hidden).length]);}));
  const at=JSON.parse(await ev(()=>{const e=[...document.querySelectorAll('#sgPins button')].find(e=>!e.hidden),r=e?.getBoundingClientRect(),b=$('#sgCv').getBoundingClientRect();return JSON.stringify({p:r&&[r.x+r.width/2,r.y+r.height/2],b:[b.x,b.y,b.width,b.height],rot:!!window.KSRotate?.on,f:window.KSRotate?.flipped});}));
  const phys=([x,y])=>at.rot?(at.f?[y,SIZE.height-x]:[SIZE.width-y,x]):[x,y];
  if(at.p){await press(...phys(at.p));say('PIN',await ev(()=>JSON.stringify([SG.pins.findIndex(q=>sgSame(q.n,SG.n)),SG.look?.why,SG.look?.name])));await settle();await shot('2-pin');await over('2');}
  await press(...phys([at.b[0]+at.b[2]*.62,at.b[1]+at.b[3]*.3]));say('FREE',await ev(()=>JSON.stringify([SG.n,SG.look?.why,SG.look?.name,SG.look?.d])));await settle();await shot('3-free');
  await ev(()=>{sgPress('fort');sgPress('in');});await settle();await shot('4-fort');
  await ev(()=>{SG.off=new Set(sgRegs(voy.w).slice(2).map(r=>r.key));sgSay();sgGo();});for(let i=0;i<14;i++){await adv(300);if(await ev(()=>!!voy.w.siege.far?.known))break;}say('FAR',await ev(()=>JSON.stringify([voy.w.time,voy.w.siege.far?.known,voy.w.siege.far?.shots])));
  await ev(()=>{SG.off=new Set();sgPress('far');});await settle();await shot('5-battery');await over('5');
 }

 if(group==='film'){
  let n=0;const frame=async(text,k=1)=>{const nm=String(n).padStart(4,'0');await shot(nm,72);console.log(`@@CAP ${nm} ${k} ${Buffer.from(text).toString('base64')}`);n++;},paint=()=>settle();
  const pick=t=>ev(t=>{const w=voy.w,F=GD.farGun(w);if(t==='fort')sgPress('fort');else if(t==='far')sgPress('far');else{const n=sgUnit(w.over[w.siege.sys]),A=Globe.axes(n),W=World.of(sgPlanet());for(let i=0;i<72;i++){const a=2.2+i*.2,s=1.25e6/sgPlanet().radius,d=n.map((v,j)=>v*Math.cos(s)+(A.a[j]*Math.cos(a)+A.b[j]*Math.sin(a))*Math.sin(s));if(World.feel(W,d).e>.05){sgTake(d);break;}}}sgSay();},t),only=l=>ev(l=>{SG.off=new Set(sgRegs(voy.w).map(r=>r.key).filter((k,i)=>!l.includes(i)));sgSay();},l),go=()=>ev(()=>{sgGo();sgSay();});
  await ev(()=>{sgOpen();});await paint();await frame('惑星の好きな場所へ、連隊ごとに降ろす',12);
  for(let i=0;i<10;i++){await ev(i=>{sgTurn(-26,i<5?-6:6);},i);await paint();await frame('惑星を回して、降りる場所を探す',1);}
  await pick('fort');await only([0,1]);await paint();await frame('要塞へ2個連隊を降ろす',12);await go();
  await pick('else');await only([2]);await paint();await frame('要塞から離れた所へも、同時に1個連隊を降ろす',12);await go();await paint();
  let landed=false;for(let i=0;i<260;i++){await adv(180);const [sh,kn,g,win]=await ev(()=>{const w=voy.w,F=w.siege.far;return [F.shots,F.known,F.guns,w.landings.map(L=>L.done?L.b.result.winner:null)];});
   if(kn&&!landed){landed=true;await paint();await frame('敵の遠距離砲台が撃ち始め、砲弾の落ち方から位置が分かった',14);await pick('far');await only([3]);await paint();await frame('砲台のある場所へ、残りの1個連隊を降ろす',14);await go();await paint();}
   if(i%(i<40?2:6)===0||win[0]!=null)await frame(!sh?'揚陸艇が降りていく':!landed?'遠距離砲台が、降りた部隊を撃つ':g>0?'3か所で同時に戦う。砲台は自分の身を守って戦い、ほかを撃てない':win[0]===0?'要塞が落ちた':win[2]===0?'砲台を取った。残りは要塞':'要塞と、離れた場所で戦い続ける',1);
   if(i%15===0)say(i,JSON.stringify([sh,kn,g,win]));if(win[0]!=null)break;}
  say('END',await ev(()=>JSON.stringify([voy.w.time,voy.w.landings.map(L=>[L.front?.name||'fort',L.b.result])])));const over=await ev(()=>{const L=voy.w.landings[0];return [L.b.result?.winner??null,voy.w.result?.winner??null];});say('OVER',JSON.stringify(over));await frame(over[0]===0?'要塞を落とし、惑星を取った':over[0]===1?'要塞の守備隊に撃退された':'要塞の戦いは続く',14);say('frames',n);
 }
 await browser.close();say('done');
})().catch(e=>{console.error(e);process.exit(1);});
