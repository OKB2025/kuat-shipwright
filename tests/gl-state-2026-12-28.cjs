// 2026-12-28 (user「そのような根本的解決を行い軽くできるところを探して」) WebGL is told only what changes (js/gfx.js thriftyGL). A context that keeps its state as WebGL does is driven twice with the same calls,
// once through thriftyGL and once without it: at every drawing both must stand in the same state, whatever the order of the calls.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..'));
class WebGLRenderingContext{
 constructor(){this.ARRAY_BUFFER=34962;this.ELEMENT_ARRAY_BUFFER=34963;this.TEXTURE0=33984;this.TEXTURE_2D=3553;this.TRIANGLES=4;this.n={};this.drawn=[];this.uploaded=[];this.lose();}
 lose(){this.s={prog:null,uni:new Map(),buf:new Map(),attr:[],on:[],unit:33984,tex:[],caps:{},misc:{}};}
 count(k){this.n[k]=(this.n[k]||0)+1;}
 snap(){const s=this.s,at=[];for(let i=0;i<8;i++)at.push(s.on[i]?s.attr[i]||'none':0);return JSON.stringify([s.prog,[...s.uni].sort((a,b)=>a[0]<b[0]?-1:1),s.buf.get(34963)??null,at,[0,1,2,3].map(i=>s.tex[i]?.get(3553)??null),Object.entries(s.caps).filter(x=>x[1]).map(x=>x[0]).sort(),Object.entries(s.misc).sort()],(k,v)=>Object.is(v,-0)?'-0':v===Infinity?'inf':v);}
}
const P=WebGLRenderingContext.prototype,def=(k,f)=>{P[k]=function(...a){this.count(k);return f.call(this,...a);};};
def('useProgram',function(p){this.s.prog=p?.id??null;});def('linkProgram',function(){});def('deleteProgram',function(){});
for(const t of ['f','i'])for(const n of [1,2,3,4]){def('uniform'+n+t,function(l,...v){if(l)this.s.uni.set(l.id,v);});def('uniform'+n+t+'v',function(l,v){if(l)this.s.uni.set(l.id,Array.from(v));});}
for(const n of [2,3,4])def('uniformMatrix'+n+'fv',function(l,t,v){if(l)this.s.uni.set(l.id,Array.from(v));});
def('bindBuffer',function(t,b){this.s.buf.set(t,b?.id??null);});def('deleteBuffer',function(b){if(!b)return;for(const [t,x] of this.s.buf)if(x===b.id)this.s.buf.set(t,null);this.s.attr=this.s.attr.map(a=>a&&a[0]===b.id?null:a);});
def('vertexAttribPointer',function(l,...a){this.s.attr[l]=[this.s.buf.get(34962)??null,...a];});def('enableVertexAttribArray',function(l){this.s.on[l]=true;});def('disableVertexAttribArray',function(l){this.s.on[l]=false;});
def('activeTexture',function(u){this.s.unit=u;});def('bindTexture',function(t,x){(this.s.tex[this.s.unit-33984]||=new Map()).set(t,x?.id??null);});def('deleteTexture',function(x){for(const U of this.s.tex)if(U)for(const [t,y] of U)if(y===x.id)U.set(t,null);});
for(const k of ['texImage2D','texSubImage2D','texParameteri','texParameterf','generateMipmap','copyTexImage2D','copyTexSubImage2D','compressedTexImage2D','compressedTexSubImage2D','getTexParameter'])def(k,function(t){this.uploaded.push([k,this.s.tex[this.s.unit-33984]?.get(t)??null]);});
def('enable',function(c){this.s.caps[c]=true;});def('disable',function(c){this.s.caps[c]=false;});for(const k of ['blendFunc','depthMask','depthFunc'])def(k,function(...a){this.s.misc[k==='blendFunc'?'blend':k]=a.length===2?[a[0],a[1],a[0],a[1]]:a;});def('blendFuncSeparate',function(...a){this.s.misc.blend=a;});
for(const k of ['drawArrays','drawElements'])def(k,function(...a){this.drawn.push(this.snap()+JSON.stringify(a));});
P.getExtension=function(name){return name!=='ANGLE_instanced_arrays'?null:this.x||=(g=>({drawArraysInstancedANGLE(...a){g.drawn.push(g.snap()+'i'+JSON.stringify(a));},drawElementsInstancedANGLE(...a){g.drawn.push(g.snap()+'I'+JSON.stringify(a));},vertexAttribDivisorANGLE(){}}))(this);};
const context=vm.createContext({console,performance:{now:()=>0},WebGLRenderingContext,queueMicrotask});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
const G=vm.runInContext('Gfx',context),pair=()=>[new WebGLRenderingContext(),G.thriftyGL(new WebGLRenderingContext())];
const both=(p,k,...a)=>{for(const g of p)g[k](...a);};

test('any order of calls leaves WebGL in the same state at every drawing',()=>{
 let seed=7;const R=n=>{seed=(seed*1103515245+12345)&0x7fffffff;return Math.floor(seed/65536)%n;},val=()=>[0,-0,1,.5,-3,NaN,1e9][R(7)];
 for(let run=0;run<40;run++){
  // each has its own objects of the same names, as two contexts have
  const p=pair(),mk=(n,pre)=>[0,1].map(()=>Array.from({length:n},(_,i)=>({id:pre+i}))),prog=mk(3,'p'),buf=mk(5,'b'),tex=mk(5,'t'),loc=[0,1].map(()=>prog[0].map(q=>Array.from({length:4},(_,i)=>({id:q.id+'u'+i}))));let cur=0;
  const on=(k,f)=>p.forEach((g,i)=>g[k](...f(i)));on('useProgram',i=>[prog[i][0]]);
  for(let step=0;step<400;step++)switch(R(16)){
   case 0:{cur=R(3);on('useProgram',i=>[prog[i][cur]]);break;}
   case 1:{const u=R(5),v=val();on('uniform1f',i=>[loc[i][cur][u]||null,v]);break;}
   case 2:{const v=[val(),val(),val()];on('uniform3fv',i=>[loc[i][cur][1],v]);break;}
   case 3:{const v=[val(),val(),val()];on('uniform3f',i=>[loc[i][cur][1],...v]);break;}
   case 4:{const v=Array.from({length:16},val);on('uniformMatrix4fv',i=>[loc[i][cur][2],false,v]);break;}
   case 5:{const t=34962+R(2),b=R(6);on('bindBuffer',i=>[t,buf[i][b]||null]);break;}
   case 6:{const a=[R(4),3,5126,false,0,R(2)*8];on('vertexAttribPointer',()=>a);break;}
   case 7:{const l=R(4);on('enableVertexAttribArray',()=>[l]);break;}
   case 8:{const l=R(4);on('disableVertexAttribArray',()=>[l]);break;}
   case 9:{const u=33984+R(4);on('activeTexture',()=>[u]);break;}
   case 10:{const t=R(6);on('bindTexture',i=>[3553,tex[i][t]||null]);break;}
   case 11:{const c=3000+R(3);on(R(2)?'enable':'disable',()=>[c]);break;}
   case 12:{const a=[R(3),R(3)];on('blendFunc',()=>a);if(!R(4))on('blendFuncSeparate',()=>[...a,1,2]);break;}
   case 13:{const x=!!R(2);on('depthMask',()=>[x]);on('depthFunc',()=>[500+R(1)]);break;}
   case 14:{const k=R(6);if(k===0){const b=R(5);on('deleteBuffer',i=>[buf[i][b]]);}else if(k===1){const t=R(5);on('deleteTexture',i=>[tex[i][t]]);}else on(['texImage2D','texParameteri','generateMipmap','texSubImage2D'][k-2],()=>[3553]);break;}
   case 15:{const k=R(4);if(k>1)p.forEach(g=>{const X=g.getExtension('ANGLE_instanced_arrays');k>2?X.drawArraysInstancedANGLE(4,0,3,9):X.drawElementsInstancedANGLE(4,3,5125,0,9);});else on(k?'drawArrays':'drawElements',()=>k?[4,0,3]:[4,3,5125,0]);break;}
  }
  assert.ok(p[0].drawn.length>5);assert.deepEqual(p[1].drawn,p[0].drawn,'run '+run);assert.deepEqual(p[1].uploaded,p[0].uploaded,'what is done to a texture is done to the same one');
 }
});

test('what is already there is not sent again, and an array between two meshes stays on',()=>{
 const g=G.thriftyGL(new WebGLRenderingContext()),p={id:'p'},l={id:'u'},b={id:'b'},t={id:'t'};
 for(let i=0;i<50;i++){g.useProgram(p);g.uniform3fv(l,[1,2,3]);g.uniform1f(null,i);g.activeTexture(33985);g.bindTexture(3553,t);g.bindBuffer(34962,b);g.enableVertexAttribArray(0);g.vertexAttribPointer(0,3,5126,false,0,0);g.enable(7);g.drawArrays(4,0,3);g.disableVertexAttribArray(0);}
 for(const k of ['useProgram','uniform3fv','activeTexture','bindTexture','bindBuffer','enableVertexAttribArray','vertexAttribPointer','enable'])assert.equal(g.n[k],1,k);assert.equal(g.n.uniform1f,undefined,'a uniform the program does not have');assert.equal(g.n.disableVertexAttribArray,undefined);assert.equal(g.n.drawArrays,50);
});

test('many of one thing drawn at once (trees, soldiers) have their arrays switched on',()=>{
 const g=G.thriftyGL(new WebGLRenderingContext()),b={id:'b'},X=g.getExtension('ANGLE_instanced_arrays');assert.equal(g.getExtension('ANGLE_instanced_arrays'),X);assert.equal(g.getExtension('none'),null);
 g.bindBuffer(34962,b);g.enableVertexAttribArray(0);g.vertexAttribPointer(0,3,5126,false,0,0);X.drawArraysInstancedANGLE(4,0,3,5);assert.equal(g.s.on[0],true);g.disableVertexAttribArray(0);X.drawElementsInstancedANGLE(4,3,5123,0,5);assert.equal(g.s.on[0],false);assert.equal(g.drawn.length,2);
});

test('after the context is lost and comes back, everything is told anew',()=>{
 const g=G.thriftyGL(new WebGLRenderingContext()),p={id:'p'},l={id:'u'};g.useProgram(p);g.uniform1f(l,4);g.enable(7);g.lose();
 assert.equal(G.thriftyGL(g),g,'the same context, not wrapped twice');g.useProgram(p);g.uniform1f(l,4);g.enable(7);assert.equal(g.s.prog,'p');assert.deepEqual(g.s.uni.get('u'),[4]);assert.equal(g.s.caps[7],true);
});

test('a relinked program loses its values, and a stand-in that is no WebGL context is left alone',()=>{
 const g=G.thriftyGL(new WebGLRenderingContext()),p={id:'p'},l={id:'u'};g.useProgram(p);g.uniform1f(l,4);g.linkProgram(p);g.uniform1f(l,4);assert.equal(g.n.uniform1f,2);
 const o={useProgram(){}},f=o.useProgram;assert.equal(G.thriftyGL(o),o);assert.equal(o.useProgram,f);assert.equal(G.thriftyGL(null),null);
});

test('the place of the picture on the page is asked once for all the points of one run',async()=>{
 let asked=0,left=10;const r=Object.create(G.Renderer.prototype);Object.assign(r,{off:[0,0,0],matrices:()=>({VP:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}),canvas:{getBoundingClientRect(){asked++;return {left,top:20,width:200,height:100};}}});
 assert.deepEqual([...r.project([0,0,0])],[110,70,0]);for(let i=0;i<30;i++)r.project([.1*i,0,0]);assert.equal(asked,1);await null;await null;left=50;assert.deepEqual([...r.project([0,0,0])],[150,70,0],'the next run asks anew');assert.equal(asked,2);
});
