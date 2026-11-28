// The closed-door armoured-area record in the page (regression review 2026-11-28): an Imperial-class draft without a record is opened;
// the Worker's figures bring the record, the page keeps it and autosaves it; the page is reloaded and the draft opened again (the
// record is used: the figures come back sooner and equal); a structure is moved (another closed-door shape: a new record), then moved
// back (the first record's key again). usage: node browser-armored-record.cjs <root> <outdir>
const fs=require('fs'),path=require('path'),http=require('http'),zlib=require('zlib');const root=path.resolve(process.argv[2]),out=path.resolve(process.argv[3]);fs.mkdirSync(out,{recursive:true});
const raw0=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/imperial/design.json.gz'))).toString('utf8'));const stored=raw0.armoredMaterial;delete raw0.armoredMaterial;
const R={storedExampleRecord:stored,stages:[],errors:[]};const save=()=>fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(R,null,1));
const types={'.html':'text/html','.js':'text/javascript','.json':'application/json','.gz':'application/gzip','.png':'image/png','.jpg':'image/jpeg','.css':'text/css','.svg':'image/svg+xml','.wasm':'application/wasm','.webp':'image/webp','.ogg':'audio/ogg','.mp3':'audio/mpeg'};
const server=http.createServer((req,res)=>{const p=decodeURIComponent(new URL(req.url,'http://l').pathname),f=path.resolve(root,'.'+(p==='/'?'/index.html':p));if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404).end();return;}res.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const {chromium}=require('playwright');const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist']});
 const ctx=await browser.newContext({viewport:{width:1200,height:850},locale:'ja-JP'}),page=await ctx.newPage();page.setDefaultTimeout(900000);page.on('pageerror',e=>R.errors.push(String(e)));
 const t0=Date.now(),stage=(s,x={})=>{R.stages.push({s,t:(Date.now()-t0)/1000,...x});console.log(s,JSON.stringify(x));save();};
 // seed the draft once (the reload keeps what the page saved)
 await page.addInitScript(seed=>{if(!sessionStorage.getItem('seeded')){sessionStorage.setItem('seeded','1');localStorage.clear();localStorage.setItem('yard.language','ja');localStorage.setItem('yard.draft3',JSON.stringify(seed));}},raw0);
 const url='http://127.0.0.1:'+server.address().port+'/?splash';
 const open=async()=>{await page.goto(url,{waitUntil:'domcontentloaded'});await page.locator('#splash.ready .splash-start').waitFor();await page.evaluate(()=>document.querySelector('#splash .splash-start').click());await page.waitForFunction(()=>window.__yard?.eng.ready);
  await page.locator('.tbig[data-title-mode="sandbox"]').click();await page.locator('.tbig[data-title-mode="design"]').click();const t=Date.now();await page.locator('[data-title="continue"]').click({noWaitAfter:true});await idle();return (Date.now()-t)/1000;};
 const idle=()=>page.waitForFunction(()=>{const Y=window.__yard;return Y.ship&&Y.stats&&Y.eng.gen>0&&!Y.eng.waiting&&Y.eng.statsGen>=Y.eng.gen&&document.querySelector('#title')?.hidden;});
 const state=()=>page.evaluate(()=>{const Y=window.__yard,d=localStorage.getItem('yard.draft3')||'',m=/"armoredMaterial":(\{[^}]*\})/.exec(d);return {record:Y.ship?._armoredRecord||null,draftRecord:m?JSON.parse(m[1]):null,openDoors:(Y.ship?.hatches||[]).filter(h=>(h.open??0)!==0).length,figures:{mass:Y.stats?.mass,armorMass:Y.stats?.armorMass,armorHull:Y.stats?.armorHull,area:Y.stats?.area,hp:Y.stats?.hp}};});
 const settle=()=>page.waitForTimeout(2500)/* autosave runs 1.2 s after the figures */;
 let s=await open();await settle();stage('opened without a record',{seconds:s,...(await state())});
 const first=await state();
 await page.reload({waitUntil:'domcontentloaded'});s=await (async()=>{await page.locator('#splash.ready .splash-start').waitFor();await page.evaluate(()=>document.querySelector('#splash .splash-start').click());await page.waitForFunction(()=>window.__yard?.eng.ready);await page.locator('.tbig[data-title-mode="sandbox"]').click();await page.locator('.tbig[data-title-mode="design"]').click();const t=Date.now();await page.locator('[data-title="continue"]').click({noWaitAfter:true});await idle();return (Date.now()-t)/1000;})();
 await settle();const second=await state();stage('reloaded with the saved record',{seconds:s,...second,sameFigures:JSON.stringify(first.figures)===JSON.stringify(second.figures),sameKey:first.record?.key===second.record?.key});
 // move an outer structure 2 m up (another closed-door shape), then back
 const move=dy=>page.evaluate(dy=>{const Y=window.__yard,p=Y.ship.parts.find(q=>q.id===670);p.c=[p.c[0],p.c[1]+dy,p.c[2]];Y.touch('parts');},dy);
 await move(2);await idle();await settle();const moved=await state();stage('structure 670 moved 2 m',{...moved,keyChanged:moved.record?.key!==second.record?.key});
 await move(-2);await idle();await settle();const back=await state();stage('moved back',{...back,keyBack:back.record?.key===second.record?.key,areaBack:back.record?.area===second.record?.area,figuresBack:JSON.stringify(back.figures)===JSON.stringify(second.figures)});
 save();await browser.close();server.close();})().catch(e=>{R.errors.push('script: '+e.stack);save();console.error(e);process.exit(1);});
