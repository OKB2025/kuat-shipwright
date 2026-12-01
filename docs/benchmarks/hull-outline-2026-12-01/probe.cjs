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
 // select #178 and draw
 await page.evaluate(()=>{const Y=window.__yard;Y.st.sel={list:'parts',id:178};Y.st.tab='mod';Y.renderPanel();Y.draw();});await page.waitForTimeout(3000);
 const sel=await page.evaluate(()=>{const Y=window.__yard;return {sel:Y.st.sel,ready:Y.editorAuthoringReady(),tab:Y.st.tab};});log.push({selected:sel,errors});save();
 await page.evaluate(()=>{const Y=window.__yard,v=Y.view();Object.assign(v.cam,{ortho:false});Y.draw();});await page.waitForTimeout(2000);await page.screenshot({path:path.join(out,'imperial2-178-selected.png')});
 await browser.close();server.close();log.push({done:true});save();
})().catch(e=>{log.push({fatal:String(e).slice(0,500)});save();process.exit(1);});
