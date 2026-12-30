// The game's own page for filming: js/app.js gets one line that lets the director reach what it keeps to itself. Nothing in the repo changes.
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const root=process.env.KS_ROOT||path.join(__dirname,'../..'),port=+process.env.PORT||8791;
let app=fs.readFileSync(root+'/js/app.js','utf8');const at='window.__yard = {';if(!app.includes(at))throw Error('no place for the hook');
app=app.replace(at,'window.__ev=s=>eval(s);'+at);const appB=Buffer.from(app),h=crypto.createHash('sha256').update(appB).digest('hex');
const page=()=>{let html=fs.readFileSync(root+'/index.html','utf8').replace(/("js\/app\.js":)\d+/,'$1'+appB.length).replace(/("js\/app\.js":")[a-f0-9]{64}/,'$1'+h).replace(/<!-- Cloudflare[\s\S]*?End Cloudflare Web Analytics -->/,'');
for(const f of [...new Set([...html.matchAll(/"((?:js|data)\/[^"]+\.(?:js|css|json))":"[a-f0-9]{64}"/g)].map(m=>m[1]))]){if(f==='js/app.js'||!fs.existsSync(root+'/'+f))continue;const b=fs.readFileSync(root+'/'+f),q=f.replace(/[./]/g,'\\$&');html=html.replace(RegExp('("'+q+'":)\\d+'),'$1'+b.length).replace(RegExp('("'+q+'":")[a-f0-9]{64}'),'$1'+crypto.createHash('sha256').update(b).digest('hex'));}
return html;};
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.gz':'application/octet-stream','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.wasm':'application/wasm','.mp4':'video/mp4','.webm':'video/webm'};
http.createServer((q,r)=>{const u=decodeURIComponent(new URL(q.url,'http://x').pathname);const f=path.normalize(root+(u==='/'?'/index.html':u));if(!f.startsWith(root))return r.writeHead(403).end();
 const b=u==='/'||u==='/index.html'?Buffer.from(page()):u==='/js/app.js'?appB:null;if(b)return r.writeHead(200,{'content-type':T[path.extname(f)],'cache-control':'no-cache'}).end(b);
 fs.stat(f,(e,s)=>{if(e||!s.isFile())return r.writeHead(404).end();const m=/bytes=(\d+)-(\d*)/.exec(q.headers.range||''),H={'content-type':T[path.extname(f)]||'application/octet-stream','cache-control':'no-cache','accept-ranges':'bytes'};
  if(m){const a=+m[1],z=m[2]?+m[2]:s.size-1;r.writeHead(206,{...H,'content-range':`bytes ${a}-${z}/${s.size}`,'content-length':z-a+1});fs.createReadStream(f,{start:a,end:z}).pipe(r);}else{r.writeHead(200,{...H,'content-length':s.size});fs.createReadStream(f).pipe(r);}});}).listen(port,'127.0.0.1',()=>console.log('up',port));
