// The galaxy map and a battle's star map as one (docs/galaxy-join-2026-12-30.md): places, scales, the way in, and what is given back.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8'),app=read('js/app.js');
const cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i);assert.ok(i>=0&&j>i,a);return app.slice(i,j);};
const core=()=>{const c=vm.createContext({console});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(read(f),c);return c;};

test('every world opens onto its battle area, which lies on the world at its true size',()=>{
 const c=core();vm.runInContext('const GM_U=10;'+cut('function gmAreaAt(S)','\n')+';this.o=JSON.stringify(Galaxy.SYSTEMS.map(s=>{const S=Rts.makeSector(s.key,13),a=gmAreaAt(S);return [s.key,S.gal,s.at,a.x,a.y,a.w,S.size,S.gmap.span,S.systems.filter(q=>q.gal===s.key||q.name===s.name).map(q=>[a.x+q.pos[0]*a.u,a.y+q.pos[1]*a.u])];}));',c);
 for(const [key,gal,at,x,y,w,size,span,own] of JSON.parse(c.o)){assert.equal(gal,key);assert.equal(size,500);assert.ok(Math.abs(w-span*10)<1e-9);assert.ok(at[0]*10>=x&&at[0]*10<=x+w&&at[1]*10>=y&&at[1]*10<=y+w,key);assert.ok(own.some(p=>Math.hypot(p[0]-at[0]*10,p[1]-at[1]*10)<1e-6),key+' stands where the galaxy has it');}
});
test('a glide ends where it was sent, stops under a finger, and does not run for one who wants less motion',()=>{
 let now=0,q=[],still=false,applied=0;const st={cx:0,cy:0,z:1,root:{isConnected:true}},cx=vm.createContext({Math,Object,GMAP:{t:st},performance:{now:()=>now},requestAnimationFrame:f=>{q.push(f);return q.length;},cancelAnimationFrame(){},gmApply(){applied++;},gmEase:t=>t,gmStill:()=>still});
 vm.runInContext(cut('function gmGlide(ctx,to,ms,done){','// A world is chosen')+';this.g={gmGlide,gmGlideEnd};',cx);const step=ms=>{now+=ms;const l=q;q=[];for(const f of l)f(now);};
 let done=0;cx.g.gmGlide('t',{cx:50,cy:20,z:40},1000,()=>done++);step(500);assert.ok(st.z>5&&st.z<8,'the zoom goes evenly: '+st.z);assert.equal(done,0);step(600);assert.deepEqual([st.cx,st.cy,st.z,done,st.glide],[50,20,40,1,null]);
 cx.g.gmGlide('t',{cx:0,cy:0,z:1},1000,()=>done++);step(300);const z=st.z;cx.g.gmGlideEnd('t');step(900);assert.equal(st.z,z);assert.equal(done,2,'whoever waits for it is told');
 still=true;cx.g.gmGlide('t',{z:9},1000,()=>done++);assert.deepEqual([st.z,done],[9,3]);
});
test('the way to the battle is drawn once, ends by itself or at a touch, and gives its pictures back',()=>{
 for(const how of ['itself','touch','error','late']){
  const timers=[],els=[];let now=0,built=0;const el=t=>{const e={tag:t,style:{},children:[],on:{},setAttribute(){},appendChild(c){e.children.push(c);return c;},remove(){e.gone=true;},addEventListener(k,f){e.on[k]=f;},animate(){const a={};setTimeout2(()=>a.onfinish?.(),260);return a;},querySelectorAll:()=>e.children.filter(c=>c.tag==='canvas'),clientWidth:844,clientHeight:390};els.push(e);return e;},setTimeout2=(f,ms)=>{timers.push([now+ms,f]);return timers.length;};
  const on=new Set(),pic={ok:false},cx=vm.createContext({Math,Object,Set,Array,console:{warn(){}},window:{},document:{body:Object.assign(el('body'),{}),createElement:el,hidden:false},setTimeout:setTimeout2,clearTimeout:i=>{if(i)timers[i-1][1]=null;},GM_PIC:pic,gmSkyOn:on,gmPicLoad:()=>Promise.resolve(),gmPicDrop(){},gmStill:()=>false,T:x=>x,C:{clamp:(v,a,b)=>Math.max(a,Math.min(b,v))},made:[]});
  vm.runInContext('const DIVE={ms:2500};let diveLayers;'+cut('function diveStart(S,sysId){','// ---- the star map in flight')+';this.d={DIVE,diveStart,diveEnd,set:f=>{diveLayers=f;}};',cx);
  cx.d.set(()=>{built++;if(how==='error')throw Error('no canvas');return [1,40,900].map(ppu=>{const c=el('canvas');c.width=1000;c.height=400;return {c,ppu};});});
  const run=to=>{for(;;){const n=timers.map((t,i)=>[t[0],i]).filter(([t,i])=>timers[i][1]&&t<=to).sort((a,b)=>a[0]-b[0])[0];if(!n)break;now=n[0];const f=timers[n[1]][1];timers[n[1]][1]=null;f();}now=to;};
  const me=cx.d.diveStart({gmap:{},name:'宙域',systems:[{name:'星'}]},0);let ready=0;me.ready(()=>ready++);if(how!=='late'){run(120);pic.ok=true;for(const f of [...on])f();}run(500);assert.equal(built,1,how);
  if(how==='touch'){assert.equal(ready,0);els.find(e=>e.className==='gm-dive').on.pointerdown({preventDefault(){},stopPropagation(){}});assert.equal(ready,1);}
  run(9000);assert.equal(built,1,how);assert.equal(ready,1,how);assert.equal(cx.d.DIVE.now,null);const top=els.find(e=>e.className==='gm-dive');assert.ok(top.gone,how);for(const c of els.filter(e=>e.tag==='canvas'))assert.equal(c.width,0,how);
 }
});
test('the operations map shows of the enemy only what is known, and never loads the 3D view',()=>{
 const far=cut('function opsFarMark(','\n// ');assert.ok(far.includes('me=w.sides[0]')&&far.includes('of me.contacts.values()'));assert.ok(/for\(const g of w\.groups\.values\(\)\)if\(g\.side===0/.test(far));assert.ok(!/side===1|sides\[1\]/.test(far));
 const f=cut('function opsThrough(','function tacThrough(');assert.ok(f.includes('if(voy3D())'));assert.ok(f.includes('voy.tac2D=true'));
});
test('with a panel over the map, the galaxy and a chosen world stand in the middle of what is left free',()=>{
 const cx=vm.createContext({Math,Object,Set,GM_BOX:[22,4,196,212],GM_SIDE:106});vm.runInContext(cut('const gmPad=st=>','function gmFilter(')+cut('function gmFit(st){','\n')+';this.f={gmFit,gmAim};',cx);const {gmFit,gmAim}=cx.f;
 const st={cw:844,ch:390,pad:{r:330,t:50}},at=(v,x,y)=>{const s=Math.max(174/st.cw,208/st.ch)/v.z;return [(x-v.cx)/s+st.cw/2,(y-v.cy)/s+st.ch/2];};
 const v=gmFit(st),[x0,y0]=at(v,22,4),[x1,y1]=at(v,196,212);assert.ok(x0>=-1&&x1<=515&&y0>=49&&y1<=391,[x0,y0,x1,y1].join());
 const [x,y]=at(gmAim(st,60,70,5),60,70);assert.ok(Math.abs(x-(844-330)/2)<1e-6&&Math.abs(y-(50+340/2))<1e-6);
 assert.deepEqual({...gmFit({cw:300,ch:390})},{z:1,cx:109,cy:108},'without a panel as before');
});
