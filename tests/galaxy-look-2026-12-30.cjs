'use strict';
// 2026-12-30 (user「全体の銀河地図の見た目もリアルに変えて」; docs/galaxy-look-2026-12-30.md): the sky under the galaxy map. How it looks needs a real browser; here: the picture and the code agree on its square,
// the drawn stars are the same every time and bounded in number, a small move draws nothing anew, and a map off the screen keeps nothing.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),app=read('js/app.js');
const cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i);assert.ok(i>=0&&j>i,a);return app.slice(i,j);};
const made=[];let drawn=0,rects=0,pics=0;
const canvas=()=>{const c={width:300,height:150,style:{},className:'',getContext:()=>new Proxy({},{get:(o,k)=>k in o?o[k]:k==='createRadialGradient'?()=>({addColorStop(){}}):k==='fillRect'?()=>{rects++;}:k==='drawImage'?i=>{if(i.pic)pics++;else drawn++;}:k==='getImageData'?(x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4).fill(120)}):()=>{},set:(o,k,v)=>{o[k]=v;return true;}})};made.push(c);return c;};
class Image{constructor(){this.pic=true;this.naturalWidth=1280;}decode(){return this.src.includes('missing')?Promise.reject(Error('no')):Promise.resolve();}}
const timers=[];const cx=vm.createContext({console,Image,Float32Array,Math,Map,Set,Array,Object,Promise,window:{devicePixelRatio:3},document:{createElement:canvas},setTimeout:f=>{timers.push(f);return timers.length;},clearTimeout:i=>{if(i)timers[i-1]=null;}});
vm.runInContext('const GMAP={};'+cut('const GM_PIC=','function gmCR(')+';this.x={GMAP,GM_PIC,GM_SKY,gmSkyOn,gmStars,gmSky,gmSkyFree,gmSkyPaint};',cx);
const X=cx.x,cv=canvas(),cls={},st=X.GMAP.t={root:{querySelector:()=>cv,classList:{toggle:(k,v)=>{cls[k]=v;}}},vb:[22,4,174,208],cw:430,ch:514};

test('the picture is the one the code names, and lies on the square it was made for',()=>{
 const m=/galaxy-map\.webp\?v=([0-9a-f]{10})/.exec(app),b=fs.readFileSync(path.join(root,'data/galaxy-map.webp'));assert.equal(m[1],crypto.createHash('sha256').update(b).digest('hex').slice(0,10));assert.ok(b.length<300000,'a light download: '+b.length);
 const py=read('scripts/build-galaxy-map.py'),[,x,y]=/CX, CY = ([\d.]+), ([\d.]+)/.exec(py).map(Number),h=+/HALF = ([\d.]+)/.exec(py)[1];assert.deepEqual([X.GM_PIC.x,X.GM_PIC.y,X.GM_PIC.w],[x-h,y-h,2*h]);
 const c=vm.createContext({console});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(read(f),c);const at=JSON.parse(vm.runInContext('JSON.stringify([Galaxy.BANDS.c,Galaxy.SYSTEMS.map(s=>s.at)])',c));
 assert.deepEqual([x,y],at[0].map(v=>v*10),'the core of the picture is the core of the map');for(const [a,b] of at[1])assert.ok(Math.hypot(a*10-x,b*10-y)<h,'every world lies on the picture');
});
test('a map shows its sky, moves it without drawing it anew, and gives everything back off the screen',async()=>{
 X.gmSky('t');assert.equal(cls.nopic,false);await X.GM_PIC.wait;assert.equal(X.GM_PIC.ok,true);assert.ok(pics>=1);assert.equal(cv.width,Math.round(430*1.3)*2,'two device pixels a css pixel at the most, and a rim');
 const n=rects+drawn;assert.ok(n>200&&n<9000,'stars '+n);st.vb=[30,10,174,208];X.gmSky('t');assert.equal(rects+drawn,n,'a small move');assert.match(cv.style.transform,/^translate\(-?[\d.]+px,-?[\d.]+px\) scale\(1\.0+\)$/);
 st.vb=[100,80,174/9,208/9];const a=rects+drawn;X.gmSky('t');const near=rects+drawn-a;assert.ok(near>200&&near<6000,'stars near '+near);
 const s=JSON.stringify(X.gmStars(3,30,30));X.GM_PIC.cells.clear();assert.equal(JSON.stringify(X.gmStars(3,30,30)),s,'the same stars every time');
 X.gmSkyFree('t');timers.at(-1)();assert.deepEqual([cv.width,cv.height,X.GM_PIC.img,X.GM_PIC.cells.size,X.gmSkyOn.size],[1,1,null,0,0]);
});
test('without the picture the map stands on its region bands',async()=>{X.GM_PIC.src='missing';X.gmSky('t');await X.GM_PIC.wait;assert.equal(cls.nopic,true);X.gmSkyFree('t');});
test('the lanes as drawn go through every world, and the way shown is the way drawn',()=>{
 const s=cut('function gmStatic(){','return gmStaticSVG=h;}');assert.ok(s.includes('class="gm-lanes"'),'the lanes of the map without its sky');
 const c=vm.createContext({console});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(read(f),c);vm.runInContext(cut('const gmLaneKept=','// The layers that never change')+';this.L={gmRouteLine,gmLegLine,gmWayPts,G:Galaxy};',c);const {gmRouteLine,gmLegLine,gmWayPts,G}=c.L,near=(a,b,m)=>assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1])<1e-9,m);
 for(const e of G.EDGES)for(const from of [e.a,e.b]){const p=gmLegLine(e,from),to=from===e.a?e.b:e.a;near(p[0],G.BY[from].at,e.a+e.b);near(p[p.length-1],G.BY[to].at,e.a+e.b);}
 // Smoothing keeps a route where it was: nowhere more than a third of a square from the points it was read off at.
 for(const r of G.ROUTES)for(const q of gmRouteLine(r).pts){let d=9;for(let i=1;i<r.pts.length;i++){const a=r.pts[i-1],b=r.pts[i],x=b[0]-a[0],y=b[1]-a[1],t=Math.max(0,Math.min(1,((q[0]-a[0])*x+(q[1]-a[1])*y)/(x*x+y*y)));d=Math.min(d,Math.hypot(q[0]-a[0]-x*t,q[1]-a[1]-y*t));}assert.ok(d<.34,r.key+' '+d);}
 const p=G.path('coruscant','tatooine'),w=gmWayPts(p);near(w[0],G.BY.coruscant.at);near(w[w.length-1],G.BY.tatooine.at);
});
test('the names lie over the stars, in a layer of their own, each with its star',()=>{
 const s=cut('function galMapHTML(ctx){','// The view: centre'),i=s.indexOf('class="gm-sys"'),j=s.indexOf('class="gm-names"');assert.ok(i>0&&j>i);assert.match(s,/class="gm-k gn t\$\{s\.tier\|\|3\}" data-k="\$\{s\.key\}"/);
 const css=read('index.html');for(const c of ['.gn.sel .gs-n','.gn.here .gs-n','.gn.t1 .gs-n'])assert.ok(css.includes(c),c);assert.ok(!/\.gs\.(sel|here|t1) \.gs-n/.test(css),'no rule for names left on the stars');
});
