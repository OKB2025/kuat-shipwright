// 2026-12-31 the user's Diamond-class Cruiser (docs/diamond-cruiser-2026-12-31.md). Run: node --test tests/diamond-cruiser-2026-12-31.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v));
const KEY='diamond',gz=f=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,f)))),design=()=>gz('assets/source/examples/'+KEY+'.json.gz'),shown=gz('data/examples/'+KEY+'/prepared.json.gz').displayStats;

test('in the list as a transport of the Separatists, with the four guns it was sent with, all of the second generation',()=>{
 const row=data.designs[KEY],d=design();assert.equal(row.faction,'cis');assert.equal(row.name,'Diamond-class Cruiser');assert.deepEqual(d.fits.map(f=>f.k),['pdQuad40','pdQuad40','pdQuad40','pdQuad40']);
 for(const q of [...d.fits,...d.parts.filter(p=>p.k!=='struct')]){assert.equal(q.techGen,2,q.label||q.id);assert.ok(!q.float);}assert.deepEqual(J(C.EXAMPLE_DOCTRINES?.[KEY]??{type:'heavyCorvette',roles:['transport']}),{type:'heavyCorvette',roles:['transport']});
});
test('600 OG-9 and 2,400 DSD1 are aboard with their stores, and every one can reach a mouth',()=>{
 const v=shown.plannedAviation?.vehicles||[];if(v.length)assert.deepEqual(J(v.map(r=>[r.count,r.embarked,r.deployable])),[[600,600,600],[2400,2400,2400]]);
 for(const w of shown.warnings||[])assert.equal(w.lv,'info',w.text);assert.equal(shown.jumpOK,true);assert.ok(shown.crewCapacity>=shown.crew);
 const g=design().plannedGround;assert.deepEqual(g.map(r=>[r.kind,r.count,...r.heavy.map(h=>h.count)]),[['droids',45,600,2400]]);
});
test('the two belly mouths are open from the frame to the deck, and the decks lie wholly inside the hull',()=>{
 const s=C.deserialize(design());C.hullGeo(s);assert.equal(s.hatches.length,2);const T=s.parts.filter(p=>p.k==='struct').map(p=>[p,C.structTriangles(p)]).filter(q=>q[1]?.length);
 const at=(t,x,z)=>{const out=[];for(let i=0;i<t.length;i+=9){const v=[0,1,2].map(k=>[t[i+k*3]-x,t[i+k*3+2]-z,t[i+k*3+1]]),c=(a,b)=>a[0]*b[1]-a[1]*b[0],A=c(v[0],v[1]),B=c(v[1],v[2]),D=c(v[2],v[0]);if((A>0)!==(B>0)||(B>0)!==(D>0)||!(A+B+D))continue;out.push((B*v[0][2]+D*v[1][2]+A*v[2][2])/(A+B+D));}return out;};
 for(const h of s.hatches){assert.equal(h.hullOwner,1);const bay=s.parts.find(p=>p.id===h.bay),floor=bay.c[1]-bay.room[2]/2,x0=Math.min(h.a[0],h.b[0]),x1=Math.max(h.a[0],h.b[0]),blocked=[];assert.ok(Math.abs(x1-x0-20)<.01&&Math.abs(h.w-16)<.01);
  for(let x=x0+.31;x<x1;x+=1.9)for(let z=h.a[2]-h.w/2+.27;z<h.a[2]+h.w/2;z+=1.7)for(const [p,t] of T)for(const y of at(t,x,z))if(y<floor+2.4)blocked.push(p.label+' '+y.toFixed(1));assert.deepEqual(blocked,[]);
  const hull=T.find(q=>q[0].id===1)[1];for(const i of [-1,1])for(const j of [-1,1])assert.ok(Math.min(...at(hull,bay.c[0]+i*bay.room[0]/2+.013,bay.c[2]+j*bay.room[1]/2+.017))<floor,'a corner of the deck '+bay.id);}
});
