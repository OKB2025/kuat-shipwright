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
 await page.evaluate(async()=>{window.__yard.title.hide();await window.__voy.tut();});
 for(let i=0;i<150;i++){const busy=await page.evaluate(()=>[...document.querySelectorAll('body *')].some(e=>e.children.length===0&&/3D視点の準備中/.test(e.textContent||'')&&e.offsetParent!==null));if(!busy)break;await page.waitForTimeout(2000);}
 await page.keyboard.press('KeyM');await page.waitForTimeout(1200);
 const st=await page.evaluate(()=>{const V=window.__voy,voy=V.voy,R=V.R,w=voy.w;V.go('ops');const g=[...w.groups.values()].find(q=>q.side===0&&q.sys!=null),dest=w.sector.systems[g.sys].links.map(i=>w.sector.edges[i]).map(q=>q.a===g.sys?q.b:q.a)[0];voy.sel.group=g.id;voy.sel.ctg=null;voy.sel.dest=dest;return {g:g.id,dest,name:w.sector.systems[dest].name};});
 await page.evaluate(()=>{const b=document.querySelector('[data-vgroup]');if(b)b.click();});await page.waitForTimeout(500);
 await page.evaluate(d=>{window.__voy.voy.sel.dest=d;const b=document.querySelector('[data-vgroup="'+window.__voy.voy.sel.group+'"]');},st.dest);
 const has=async()=>page.evaluate(()=>({panel:!!document.querySelector('.vs-arrive'),buttons:document.querySelectorAll('[data-varr]').length,text:document.querySelector('.vs-arrive')?.innerText.slice(0,400)}));
 log.push({st,before:await has()});save();
 if(!(await has()).panel){await page.evaluate(()=>{const s=document.querySelector('#voySide');window.__sideHtml=s?s.innerText.slice(0,600):null;});log.push({side:await page.evaluate(()=>window.__sideHtml)});save();}
 for(const sel of ['[data-varr^="stop:1000000"]','[data-varr="off:1000000"]','[data-varr="form:column"],[data-varr^="form:"]']){await page.evaluate(sel=>{const b=document.querySelector(sel);if(b)b.click();},sel);await page.waitForTimeout(400);}
 await page.evaluate(()=>{const b=[...document.querySelectorAll('[data-varr]')].find(x=>x.dataset.varr==='stop:1000000');if(b)b.click();});await page.waitForTimeout(400);
 log.push({after:await has(),arrive:await page.evaluate(()=>{const V=window.__voy,g=V.voy.w.groups.get(V.voy.sel.group);return g.arrive||null;})});save();
 await page.screenshot({path:path.join(out,'arrival-panel.png')});log.push({errors});save();
 await browser.close();server.close();log.push({done:true});save();
})().catch(e=>{log.push({fatal:String(e).slice(0,500)});save();process.exit(1);});
