// While the design screen is open on a phone the background preparation of the other ships waits; on a desktop it runs after the idle time.
// usage: node browser-phone-preload.cjs <root> <outdir>
const fs=require('fs'),path=require('path'),http=require('http');const root=path.resolve(process.argv[2]),out=path.resolve(process.argv[3]);fs.mkdirSync(out,{recursive:true});
const {C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),raw0=JSON.parse(require('zlib').gunzipSync(fs.readFileSync(path.join(root,'data/examples/cr90/design.json.gz'))).toString('utf8')),blueprint=C.serialize(C.deserialize(raw0.design||raw0));
const result={runs:{}},save=()=>fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(result,null,1));
const server=http.createServer((req,res)=>{const pathname=decodeURIComponent(new URL(req.url,'http://local').pathname),file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}res.writeHead(200,{'content-type':{'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'}[path.extname(file)]||'application/octet-stream','cache-control':'no-cache'});fs.createReadStream(file).pipe(res);});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const {chromium,devices}=require('playwright');const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist']});
 for(const [name,ctxOpt] of [['phone',{...devices['iPhone 13'],locale:'ja-JP'}],['desktop',{viewport:{width:1200,height:850},locale:'ja-JP'}]]){const r={errors:[],samples:[]};result.runs[name]=r;
  try{const ctx=await browser.newContext(ctxOpt),page=await ctx.newPage();page.setDefaultTimeout(600000);page.on('pageerror',e=>r.errors.push(String(e)));page.on('console',m=>{if(['warning','error'].includes(m.type()))(r.console=r.console||[]).push(m.type()+': '+m.text().slice(0,300));});
   await page.addInitScript(seed=>{localStorage.clear();localStorage.setItem('yard.language','ja');localStorage.setItem('yard.draft3',JSON.stringify(seed));},blueprint);
   await page.goto('http://127.0.0.1:'+server.address().port+'/?splash',{waitUntil:'domcontentloaded'});await page.locator('#splash.ready .splash-start').waitFor();await page.evaluate(()=>document.querySelector('#splash .splash-start').click());await page.waitForFunction(()=>window.__yard?.eng.ready);
   r.coarse=await page.evaluate(()=>matchMedia('(pointer: coarse)').matches);
   await page.evaluate(()=>document.querySelector('.tbig[data-title-mode="sandbox"]').click());await page.evaluate(()=>document.querySelector('.tbig[data-title-mode="design"]').click());await page.evaluate(()=>document.querySelector('[data-title="continue"]').click());
   await page.waitForFunction(()=>{const Y=window.__yard;return Y.ship&&Y.stats&&Y.eng.gen>0&&Y.eng.statsGen>=Y.eng.gen&&Y.eng.geoGen>=Y.eng.gen&&!Y.eng.uploading&&document.querySelector('#title')?.hidden;});
   const sample=async label=>{const st=await page.evaluate(()=>({diag:{cache:typeof window.KSAssetCache,boot:!!window.KSBoot?.createBackgroundWorker,mode:window.__yard.eng.mode,pre:typeof window.KSPreload,dl:window.KSAssetDownloads?.state?.phase??typeof window.KSAssetDownloads},preload:window.KSPreload?.state||null,title:!document.querySelector('#title')?.hidden,mode:window.__yard.fleet?.mode}));r.samples.push({label,...st});return st;};
   for(let i=0;i<6;i++){await page.waitForTimeout(5000);await sample('design open, idle '+(i+1)*5+' s');}
   await page.screenshot({path:path.join(out,name+'-design.png')});
   // back to the title: the phone's preparation resumes
   await page.evaluate(()=>window.__yard.title?.show?window.__yard.title.show():document.querySelector('#title')&&(document.querySelector('#title').hidden=false));
   for(let i=0;i<4;i++){await page.waitForTimeout(5000);await sample('title shown '+(i+1)*5+' s');}
   await ctx.close();}catch(e){r.errors.push(String(e.stack||e));}save();}
 await browser.close();server.close();})();
