'use strict';
/* 2026-12-27 (docs/many-guns-2026-12-27.md; user「続けて直す」): a fortress with very many guns. The hull was written out as text and cut up anew for each gun, and each gun's
   fire arcs boxed every other gun again (400 guns: 31 s to lay out, 9.7 s for each set of figures after that). Both are done once for all guns now, with the same figures. */
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),plain=x=>JSON.parse(JSON.stringify(x));
const KINDS=['oct70','twin40','quad40'].filter(k=>C.FITS[k]);
function station(N,L=1600){
 const s=C.newShip({...C.HULLS.sphere,L,W:L,H:L},'station','station');s.fits=[];C.ensurePrimaryHull(s,{newDesign:true});s.parts.push({id:101,k:'gen',c:[L/2,L/2,0],d:L*.1},{id:102,k:'command',c:[L*.7,L/2,0],d:L*.02});s.nextId=110;
 for(let i=0;i<N;i++){const a=i*2.399963,y=.2+.6*(i+.5)/N,r=Math.sqrt(1-y*y),d=[r*Math.cos(a),y,r*Math.sin(a)],q=C.placeFit(s,KINDS[i%KINDS.length],[L/2+L/2*d[0],L/2+L/2*d[1],L/2*d[2]],d,0,false);assert.ok(!q.err,q.err);}
 return s;
}
const copyOf=s=>C.deserialize(plain(C.serialize(s)));

test('the guns measured in one go have the figures each has when it is measured alone',()=>{
 const s=station(12),t=copyOf(s),all=C.turretCompartmentProjections(s,s.fits);assert.equal(all.length,12);assert.ok(all.some(g=>g.embeddedVolume>0));
 for(const [i,f] of s.fits.entries()){const one=copyOf(t),g=one.fits.find(q=>q.id===f.id);one.fits=[g];assert.deepEqual(plain(C.turretCompartmentProjection(one,g)),plain(all[i]),f.k+' '+f.id);assert.equal(C.turretCompartmentProjection(s,f),all[i],'and it is kept');}
});
test('so have guns beside bodies that no solid can be made of (an open sheet), which are joined for several guns at once',()=>{
 const s=station(12);for(const i of [0,1,2,3,4,5,6]){const p=s.fits[i].p;s.parts.push({id:s.nextId++,k:'struct',form:'mesh',c:p.slice(),s:[80,80,80],mesh:{v:[[-.5,-.5,-.5],[.5,-.4,-.5],[.5,.5,.5],[-.5,.4,.5]],f:[[0,1,2],[0,2,3]]}});}
 const all=C.turretCompartmentProjections(s,s.fits);for(const f of s.fits){const one=copyOf(s),g=one.fits.find(q=>q.id===f.id);one.fits=[g];assert.deepEqual(plain(C.turretCompartmentProjection(one,g)),plain(all[s.fits.indexOf(f)]),f.k+' '+f.id);}
});
test('the shape of the hull is written out as often for many guns as for few',()=>{
 const writes=N=>{const s=station(N);let n=0;Object.defineProperty(s.hull,'toJSON',{configurable:true,enumerable:false,value(){n++;return {...this};}});C.weaponCapacitors(s);return n;},few=writes(3),many=writes(18);assert.equal(many,few,`${few} for 3 guns, ${many} for 18`);
});
test('a changed hull is seen by the next measurement (the text is held for one step only)',()=>{
 const s=station(3),old=C.turretCompartmentProjections(s,s.fits),h=s.parts.find(p=>C.isHullStructure(p));assert.ok(h);h.c=[h.c[0],h.c[1]+4,h.c[2]];const next=C.turretCompartmentProjections(s,s.fits);assert.ok(next.some((g,i)=>g.embeddedVolume!==old[i].embeddedVolume));
});
test('the fire arcs of a gun do not depend on who has boxed the other guns',()=>{
 const s=station(9),hf=C.heightfield(s),boxes=C.obstacles(s);for(const f of s.fits)assert.deepEqual(plain(C.fireArcs(s,f,hf,boxes)),plain(C.fireArcs(s,f)));
});
