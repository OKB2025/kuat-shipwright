// Open the Imperial II example in the editor and follow #178's readiness over time; screenshot the selection outline.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{chromium}=require('playwright');
const root='/home/user/kuat-shipwright',out=process.argv[2];fs.mkdirSync(out,{recursive:true});
const types={'.js':'text/javascript','.html':'text/html','.json':'application/json','.gz':'application/gzip','.css':'text/css','.png':'image/png','.wasm':'application/wasm'};
const server=http.createServer((req,res)=>{const p=decodeURIComponent(new URL(req.url,'http://x').pathname).replace(/^\//,'')||'index.html';try{const b=fs.readFileSync(path.join(root,p));res.setHeader('Content-Type',types[path.extname(p)]||'application/octet-stream');res.end(b);}catch(e){res.statusCode=404;res.end();}});
const log=[];const save=()=>fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(log,null,1));
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1400,height:800},deviceScaleFactor:1});const errors=[];page.on('pageerror',e=>errors.push(String(e).slice(0,300)));
 await page.addInitScript(()=>{localStorage.clear();localStorage.setItem('yard.language','ja');});
 await page.goto('http://127.0.0.1:'+server.address().port+'/?splash=',{waitUntil:'domcontentloaded'});await page.waitForSelector('#splash.ready .splash-start',{timeout:300000});await page.evaluate(()=>document.querySelector('#splash.ready .splash-start').click());
 await page.waitForFunction(()=>window.__yard?.eng?.ready,null,{timeout:300000});
 await page.evaluate(()=>window.__yard.title.hide());await page.evaluate(()=>window.__yard.openExample('imperial2'));
 const t0=Date.now();
 const probe=()=>page.evaluate(()=>{const Y=window.__yard,p=Y.ship?.parts.find(q=>q.id===178);return {name:Y.ship?.name,gen:Y.eng.gen,geo:Y.eng.geoGen,stats:Y.eng.statsGen,ready:Y.editorAuthoringReady(),baked:!!p?.bakedMesh,hullShip:!!p?._hullShip,profileSame:p?._hullShip?._hullProfile===p?.hullProfile,dataSame:p?._hullShip?._hullData===p?.hullData,cutsGetter:typeof Object.getOwnPropertyDescriptor(p?._hullShip||{},'cuts')?.get,geoCache:!!p?._hullShip?._cache?.geo,titleVisible:Y.title.visible};});
 for(let i=0;i<90;i++){const s=await probe();s.t=Math.round((Date.now()-t0)/1000);log.push(s);save();if(s.stats===s.gen&&s.geo===s.gen&&i>3)break;await page.waitForTimeout(10000);}
 const toasts=[];await page.exposeFunction('__toast',t=>toasts.push(t));
 await page.evaluate(()=>{const o=document.querySelector('#toast');if(o)new MutationObserver(()=>window.__toast(o.textContent)).observe(o,{childList:true,subtree:true,characterData:true});});
 const res=await page.evaluate(async()=>{const Y=window.__yard,C=Y.C,v=Y.view(),s=Y.ship,n0=s.fits.length;
  Object.assign(v.cam,{ortho:true,th:-Math.PI/2,ph:Math.PI/2-.0001,r:1200,target:C.add([900,170,150],v.off)});Y.eng.fitOnGeometry=false;Y.draw();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  Y.st.tab='arm';Y.st.fitTool='place';Y.st.fit='pd';Y.renderPanel();try{Y.designUIArm();}catch(e){window.__armErr=String(e);}await new Promise(r=>setTimeout(r,300));const hit=C.rayEnv(s,[900,400,150],[0,-1,0],{structOnly:true});const xy=v.project(hit.p),rect=v.canvas.getBoundingClientRect();
  const diag={armErr:window.__armErr,tool:Y.tool(),drawer:Y.designUI.drawer,details:Y.designUI.details,pickParent:Y.designUI.pickParent,pick:(h=>h&&{part:h.part?.id,fit:h.fit?.id,kind:h.kind,p:h.p?.map(x=>+x.toFixed(1))})(Y.pick(xy[0],xy[1],{parts:true,fits:true}))};window.__diag=diag;Y.onTap(xy[0],xy[1],false,'mouse');await new Promise(r=>setTimeout(r,500));return {diag:window.__diag,toastNow:document.querySelector('#toast')?.textContent,n0,n1:s.fits.length,last:s.fits.slice(-1).map(f=>({id:f.id,k:f.k,p:f.p.map(x=>+x.toFixed(1))})),hit:hit.p.map(x=>+x.toFixed(1)),xy:xy.slice(0,2)};});
 log.push({placement:res,toasts:toasts.slice()});save();
 {const t1=Date.now();let back=null;for(let i=0;i<120;i++){const r=await page.evaluate(()=>({ready:window.__yard.editorAuthoringReady(),gen:window.__yard.eng.gen,geo:window.__yard.eng.geoGen}));if(r.ready){back={...r,seconds:(Date.now()-t1)/1000};break;}await page.waitForTimeout(1000);}log.push({readyAgain:back});save();
  const second=await page.evaluate(async()=>{const Y=window.__yard,C=Y.C,v=Y.view(),s=Y.ship,n0=s.fits.length,hit=C.rayEnv(s,[1000,400,120],[0,-1,0],{structOnly:true}),xy=v.project(hit.p);const before={tool:Y.tool(),tab:Y.st.tab,fitTool:Y.st.fitTool,pick:(h=>h&&{part:h.part?.id,fit:h.fit?.id,p:h.p?.map(x=>+x.toFixed(1))})(Y.pick(xy[0],xy[1],{parts:true,fits:true}))};Y.onTap(xy[0],xy[1],false,'mouse');await new Promise(r=>setTimeout(r,500));const n1=s.fits.length;let n2=n1;if(n1===n0){Y.st.tab='arm';Y.st.fitTool='place';Y.st.fit='pd';Y.renderPanel();Y.designUIArm();await new Promise(r=>setTimeout(r,300));Y.onTap(xy[0],xy[1],false,'mouse');await new Promise(r=>setTimeout(r,500));n2=s.fits.length;}return {n0,n1,n2,before,toast:document.querySelector('#toast')?.textContent};});log.push({second});save();}
 const rt=await page.evaluate(()=>{const Y=window.__yard,C=Y.C,o=JSON.parse(JSON.stringify(C.serialize(Y.ship))),t=C.deserialize(o);return {fits:t.fits.length,hull178:!!t.parts.find(p=>p.id===178)?.bakedMesh,fc:t.parts.filter(p=>p.fireControl).map(p=>p.id+':'+p.fireControl)};});
 log.push({roundtrip:rt});save();
 // select #178 and draw
 await page.evaluate(()=>{const Y=window.__yard;Y.st.sel={list:'parts',id:178};Y.st.tab='mod';Y.renderPanel();Y.draw();});await page.waitForTimeout(3000);
 const sel=await page.evaluate(()=>{const Y=window.__yard;return {sel:Y.st.sel,ready:Y.editorAuthoringReady(),tab:Y.st.tab};});log.push({selected:sel,errors});save();
 await page.evaluate(()=>{const Y=window.__yard,v=Y.view();Object.assign(v.cam,{ortho:false});Y.draw();});await page.waitForTimeout(2000);await page.screenshot({path:path.join(out,'imperial2-178-selected.png')});
 await browser.close();server.close();log.push({done:true});save();
})().catch(e=>{log.push({fatal:String(e).slice(0,500)});save();process.exit(1);});
