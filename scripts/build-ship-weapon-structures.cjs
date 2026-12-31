#!/usr/bin/env node
// 2026-12-27 (user「足りないターボレーザーなども構造で作った上でそのメッシュを使い武装として実装して」): the guns the catalogue had no form for, built from ordinary
// structures. This script writes them as one design of the game (assets/source/ship-weapons/ship-weapon-structures.json.gz): every piece is a mesh
// structure with its own label and paint, and each gun is a group of three levels, named as the user's R24 sheet names them:
//   「W01　name」          its own parts: the round base that sinks into the hull (never turns)
//   └「W01 砲塔本体」      the parts that turn
//      └「W01 俯仰部」     the parts that also elevate: the axle (横軸), the cradle and the barrels
// scripts/build-ship-weapons.py reads that design and makes the weapons' models of it. A player can open the design and change it as any other.
//   node scripts/build-ship-weapon-structures.cjs [--out FILE.json.gz] [--check]
// Metres; x forward (the barrels), y up from the mount plane, z to starboard. The shapes are our own.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const ROOT=path.resolve(__dirname,'..'),OUT=path.join(ROOT,'assets/source/ship-weapons/ship-weapon-structures.json.gz');
// The light greys (luminance 0.6 and up) are drawn with the structures' skin and take the player's paint; the dark ones keep their colour.
const P={hull:'#b7bdc1',plate:'#a8b0b9',pale:'#d1d3d0',mid:'#737d87',dark:'#39424f',deep:'#1c2430',steel:'#56616d',coil:'#5c6f86',glow:'#7fb4d8'};
const D=Math.PI/180,sub=(a,b)=>a.map((v,i)=>v-b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
function solid(V,F){let v=0;for(const f of F)for(let i=1;i+1<f.length;i++)v+=dot(V[f[0]],cross(V[f[i]],V[f[i+1]]))/6;return {V,F:v<0?F.map(f=>f.slice().reverse()):F};}
// A body turned on an axis ('x', 'y' or 'z') through o: profile [distance along the axis, radius]; radius 0 is a point on the axis.
function lathe(axis,o,profile,seg=20,phase=0){if(axis!=='y')seg=Math.min(seg,axis==='x'?14:20);/* a barrel of 14 sides: the facets are under a pixel at any distance a whole gun is seen from */const k={x:[0,1,2],y:[1,2,0],z:[2,0,1]}[axis],V=[],F=[],rows=profile.map(([t,r])=>{const n=r>1e-9?seg:1,at=V.length;for(let i=0;i<n;i++){const a=2*Math.PI*(i+phase)/seg,q=[0,0,0];q[k[0]]=t;q[k[1]]=r*Math.cos(a);q[k[2]]=r*Math.sin(a);V.push(q.map((v,j)=>v+o[j]));}return {at,n};});
 for(let j=0;j+1<rows.length;j++){const a=rows[j],b=rows[j+1];if(a.n===1&&b.n===1)continue;for(let i=0;i<seg;i++){const m=(i+1)%seg;if(a.n===1)F.push([a.at,b.at+m,b.at+i]);else if(b.n===1)F.push([a.at+i,a.at+m,b.at]);else F.push([a.at+i,a.at+m,b.at+m,b.at+i]);}}
 return solid(V,F);}
const cyl=(axis,o,t0,t1,r,seg=20,ch=0)=>lathe(axis,o,ch>0?[[t0,0],[t0,r-ch],[t0+ch,r],[t1-ch,r],[t1,r-ch],[t1,0]]:[[t0,0],[t0,r],[t1,r],[t1,0]],seg);
// A skin over rings of equal length (each flat), closed at both ends.
function loft(rings){const n=rings[0].length,V=rings.flat(),F=[rings[0].map((_,i)=>i).reverse(),rings.at(-1).map((_,i)=>(rings.length-1)*n+i)];
 for(let j=0;j+1<rings.length;j++)for(let i=0;i<n;i++){const m=(i+1)%n,a=j*n+i,b=j*n+m,c=(j+1)*n+m,d=(j+1)*n+i;F.push([a,b,c],[a,c,d]);}
 return solid(V,F);}
// Plan rings: half outline [x,z] from the front to the back at z>0, mirrored to port.
const plan=(y,half)=>half.map(([x,z])=>[x,y,z]).concat(half.slice().reverse().map(([x,z])=>[x,y,-z]));
const tower=(...rows)=>loft(rows.map(([y,half])=>plan(y,half)));
// A side outline [x,y] drawn out from z0 to z1; `inset` draws the two ends in (a bevel).
function slab(poly,z0,z1,bevel=0){if(!(bevel>0))return loft([poly.map(([x,y])=>[x,y,z0]),poly.map(([x,y])=>[x,y,z1])]);
 const cx=poly.reduce((n,p)=>n+p[0],0)/poly.length,cy=poly.reduce((n,p)=>n+p[1],0)/poly.length,sx=Math.max(...poly.map(p=>Math.abs(p[0]-cx))),sy=Math.max(...poly.map(p=>Math.abs(p[1]-cy))),ins=poly.map(([x,y])=>[cx+(x-cx)*(1-bevel/sx),cy+(y-cy)*(1-bevel/sy)]),s=Math.sign(z1-z0)*bevel;
 return loft([ins.map(([x,y])=>[x,y,z0]),poly.map(([x,y])=>[x,y,z0+s]),poly.map(([x,y])=>[x,y,z1-s]),ins.map(([x,y])=>[x,y,z1])]);}
const box=(x0,x1,y0,y1,z0,z1,ch=0)=>slab([[x0,y0],[x1,y0],[x1,y1],[x0,y1]],z0,z1,ch);
const mirror=m=>solid(m.V.map(([x,y,z])=>[x,y,-z]),m.F);
// The barrel: from its root (inside the cradle) to the muzzle at x1, one turned tube with its bore open for `deep` metres.
function tube(x0,x1,y,z,r,{bore=.6,seg=18,muzzle=1.18,muzzleL=2.2,taper=.12,root=1.12,rootL=.3,deep=3}={}){const L=x1-x0,rm=r*(1-taper),mu=Math.min(L*.2,r*muzzleL);
 return lathe('x',[0,y,z],[[x0,0],[x0,r*root],[x0+L*rootL,r*root],[x0+L*rootL+r*.4,r],[x1-mu-r*.3,rm],[x1-mu,rm*muzzle],[x1-r*.15,rm*muzzle],[x1,rm*muzzle*.92],[x1,rm*bore*1.1],[x1-r*deep,rm*bore],[x1-r*deep,0]],seg);}
const bore=(x1,y,z,r,{deep=3,bore=.6,taper=.12}={})=>cyl('x',[0,y,z],x1-r*deep+.002*r,x1-r*(deep-.25),r*(1-taper)*bore*.97,12);
const jacket=(x0,x1,y,z,r,seg=18)=>lathe('x',[0,y,z],[[x0,0],[x0,r*.92],[x0+r*.12,r],[x1-r*.25,r],[x1,r*.84],[x1,0]],seg);
const ringOn=(x,y,z,r,w,seg=18)=>lathe('x',[0,y,z],[[x-w/2,0],[x-w/2,r*.9],[x-w*.28,r],[x+w*.28,r],[x+w/2,r*.9],[x+w/2,0]],seg);
// An ion barrel: a slim core with fat coil rings and a flared mouth.
function coilTube(x0,x1,y,z,r,{seg=18,flare=1.9,bore=1.15,deep=2.4}={}){const L=x1-x0;
 return lathe('x',[0,y,z],[[x0,0],[x0,r*1.25],[x0+L*.22,r*1.25],[x0+L*.25,r],[x1-r*3.2,r],[x1-r*1.1,r*flare],[x1-r*.2,r*flare],[x1,r*flare*.9],[x1,r*bore*1.12],[x1-r*deep,r*bore*.75],[x1-r*deep,0]],seg);}
class Gun{constructor(no,name){this.no=no;this.name=name;this.fixed=[];this.trav=[];this.elev=[];}
 put(level,label,paint,m){this[level].push({label,paint,m});return this;}
 pair(level,label,paint,m){return this.put(level,label+'・右',paint,m).put(level,label+'・左',paint,mirror(m));}
 base(r,deep,seg=32){return this.put('fixed','円台',P.dark,lathe('y',[0,0,0],[[-deep,0],[-deep,r*.94],[-deep*.12,r*.94],[-deep*.06,r],[.02,r],[.02,0]],seg));}
 ring(r,h,seg=32,paint=P.steel){return this.put('trav','旋回環',paint,lathe('y',[0,0,0],[[0,0],[0,r],[h*.7,r],[h,r*.965],[h,0]],seg));}
 axle(px,py,w,r){return this.put('elev','横軸',P.steel,cyl('z',[px,py,0],-w,w,r,16));}
 barrels(rows,L,r,make,opt={}){rows.forEach(([x0,y,z],i)=>{this.put('elev','砲身'+(i+1),opt.paint||P.plate,make(x0,x0+L,y,z,r,opt));if(opt.hole!==false)this.put('elev','砲口の奥'+(i+1),opt.ion?P.glow:P.deep,opt.ion?cyl('x',[0,y,z],x0+L-r*2.39,x0+L-r*2.2,r*.8,12):bore(x0+L,y,z,r,opt));});return this;}
}
const GUNS=[];const gun=(no,name,f)=>{const g=new Gun(no,name);f(g);GUNS.push(g);};

// ---------- small ships: 200 MT to 20 GT ----------
gun('W01','200MT×4',g=>{ // a round pedestal, a narrow eight-sided body, and a pod on each side with two barrels one over the other
 g.base(2.1,1.6).ring(2.2,.45);const px=.3,py=3.1;
 g.put('trav','旋回胴',P.hull,tower([.4,[[1.7,.75],[1.2,1.35],[-1.5,1.35],[-2.1,.75]]],[2.2,[[1.75,.8],[1.25,1.4],[-1.7,1.4],[-2.4,.8]]],[4.1,[[1.1,.65],[.75,1.05],[-1.5,1.05],[-2.1,.6]]],[4.6,[[.5,.45],[.3,.65],[-1.1,.65],[-1.5,.4]]]));
 g.put('trav','照準窓の枠',P.dark,box(1.2,1.62,3.15,3.75,-.42,.42,.06));g.put('trav','照準窓',P.glow,box(1.6,1.66,3.27,3.63,-.3,.3));
 g.put('trav','後部機器箱',P.mid,box(-2.75,-1.9,1.1,2.9,-.7,.7,.12));g.pair('trav','後部の放熱板',P.deep,box(-2.82,-2.74,1.3,2.7,.12,.55));
 g.put('trav','頂部の探知器',P.steel,cyl('y',[-.6,0,0],4.5,5.05,.34,14,.08));
 g.axle(px,py,2.75,.42);
 for(const s of [1,-1]){const m=x=>s>0?x:mirror(x),n=s>0?'・右':'・左';
  g.put('elev','砲架'+n,P.plate,m(slab([[-1.5,2.35],[1.2,2.25],[1.75,2.6],[1.75,3.6],[1.2,3.95],[-1.1,3.95],[-1.7,3.5]],1.55,2.55,.14)));
  g.put('elev','砲架の側板'+n,P.steel,m(slab([[-1.0,2.65],[.9,2.6],[1.15,2.8],[1.15,3.4],[.9,3.6],[-.8,3.6],[-1.1,3.3]],2.5,2.68,.05)));
  g.put('elev','給電筒'+n,P.mid,m(cyl('x',[0,3.1,2.05],-2.3,-1.4,.42,14,.08)));
  for(const y of [2.72,3.5])g.put('elev','砲身の根元'+n,P.steel,m(jacket(1.5,2.75,y,2.05,.27,14)));}
 g.barrels([[1.2,2.72,2.05],[1.2,3.5,2.05],[1.2,2.72,-2.05],[1.2,3.5,-2.05]],4.6,.155,tube,{seg:12,muzzle:1.35,muzzleL:3.2,deep:2});
});
gun('W02','500MT×2',g=>{ // a low round shield like an upturned dish, two long barrels close together
 g.base(3.1,2).ring(3.3,.5);const px=.9,py=1.95;
 g.put('trav','円形の防盾',P.hull,loft([.45,1.1,1.9,2.6,3.0].map((y,i)=>{const r=[3.15,3.35,3.0,2.1,1.1][i],f=[.8,.62,.02,.02,.02][i];return plan(y,Array.from({length:11},(_,j)=>{const a=(j*18)*D;return [Math.min(r*f,r*Math.cos(a)),j===0||j===10?.35*r/3:r*Math.sin(a)];}).map(([x,z],j,A)=>j&&Math.abs(x-A[j-1][0])<1e-9&&Math.abs(z-A[j-1][1])<1e-9?[x,z+1e-3]:[x,z]));})));
 g.pair('trav','頬当て',P.plate,slab([[-.2,.5],[2.35,.5],[2.6,1.1],[2.3,2.2],[1.2,2.85],[-.2,2.95]],1.42,2.2,.12));
 g.put('trav','天蓋の点検蓋',P.mid,cyl('y',[-.75,0,0],2.95,3.12,.55,16,.05));g.pair('trav','測距儀',P.steel,box(-.9,-.3,2.1,2.5,2.35,2.95,.08));g.pair('trav','測距窓',P.glow,box(-.31,-.27,2.2,2.4,2.5,2.8));
 g.put('trav','後部の排熱口',P.dark,box(-3.4,-2.75,.9,1.7,-1.1,1.1,.08));for(let i=0;i<4;i++)g.put('trav','排熱口の羽'+(i+1),P.deep,box(-3.46,-3.38,1.02,1.58,-.9+i*.5,-.6+i*.5));
 g.axle(px,py,1.6,.55);g.put('elev','砲鞍',P.plate,slab([[.15,py-.45],[.75,py-.72],[1.75,py-.55],[2.1,py-.3],[2.1,py+.4],[1.6,py+.62],[.6,py+.66],[.15,py+.4]],-1.3,1.3,.12));
 for(const z of [.62,-.62]){g.put('elev','砲身の筒',P.steel,jacket(1.9,4.3,py,z,.4,16));g.put('elev','復座器',P.mid,cyl('x',[0,py+.52,z],1.9,3.6,.16,10,.03));}
 g.barrels([[1.5,py,.62],[1.5,py,-.62]],8.2,.23,tube,{seg:14,muzzle:1.4,muzzleL:3,deep:2.5});
});
gun('W03','500MT×1',g=>{ // a half drum on its side between two cheeks, one barrel
 g.base(1.75,1.2,28).ring(1.85,.35,28);const px=.25,py=1.6;
 g.pair('trav','側板',P.hull,slab([[-1.75,.3],[1.2,.3],[1.55,.8],[1.35,1.75],[.65,2.5],[-.7,2.6],[-1.55,2.0],[-1.85,1.1]],.82,1.38,.1));
 g.put('trav','背面の機器箱',P.plate,box(-2.15,-.95,.35,1.95,-.84,.84,.12));g.put('trav','背面の放熱板',P.deep,box(-2.22,-2.13,.7,1.6,-.6,.6));
 g.put('trav','床板',P.steel,box(-1.3,1.2,.3,.55,-.83,.83));g.put('trav','照準器',P.steel,box(-.55,.35,2.5,2.85,.9,1.25,.06));g.put('trav','照準器の窓',P.glow,box(.34,.38,2.58,2.77,.98,1.17));
 g.axle(px,py,1.5,.3);g.put('elev','円筒の砲鞍',P.plate,cyl('z',[px,py,0],-.78,.78,.92,20,.08));
 g.put('elev','砲身の筒',P.steel,jacket(.9,2.7,py,0,.38,16));g.put('elev','復座器',P.mid,cyl('x',[0,py+.5,0],.7,2.2,.14,10,.03));
 g.barrels([[.6,py,0]],6.4,.215,tube,{seg:14,muzzle:1.4,muzzleL:3,deep:2.5});
});
gun('W04','20GT×2',g=>{ // a sloped splinter shield open at the back, the breeches in sight
 g.base(3.4,2.4).ring(3.6,.55);const px=.5,py=2.7;
 g.put('trav','砲床',P.steel,tower([.5,[[2.9,1.5],[1.6,3.0],[-2.8,3.0],[-3.7,1.8]]],[.95,[[2.9,1.5],[1.6,3.0],[-2.8,3.0],[-3.7,1.8]]]));
 g.pair('trav','斜めの側盾',P.hull,loft([[.9,3.05],[2.9,2.95],[4.6,2.1]].map(([y,z],i)=>{const f=[2.6,1.9,.2][i],b=[-2.6,-2.9,-2.4][i],t=.4;return [[f,y,z-[.8,.7,.3][i]],[f-.9,y,z],[b,y,z],[b,y,z-t],[f-1.05,y,z-t],[f-.15,y,z-[1.2,1.05,.55][i]]];})));
 g.put('trav','天板',P.hull,tower([4.5,[[.1,1.0],[-.6,2.05],[-2.4,2.05],[-2.7,1.7]]],[4.85,[[-.1,.9],[-.75,1.85],[-2.2,1.85],[-2.5,1.5]]]));
 g.pair('trav','砲耳の支え',P.plate,slab([[-1.3,.9],[1.5,.9],[1.1,3.0],[.5,3.45],[-.2,3.3]],1.72,2.05,.06));
 g.put('trav','後部の給電箱',P.mid,box(-3.5,-2.3,.95,2.5,-1.3,1.3,.12));g.pair('trav','給電箱の灯',P.glow,box(-3.54,-3.48,1.9,2.1,.5,.9));
 g.put('trav','測距儀',P.steel,cyl('z',[-1.5,5.1,0],-1.7,1.7,.3,14,.06));g.pair('trav','測距儀の目',P.glow,box(-1.22,-1.18,5.0,5.2,1.3,1.6));
 g.axle(px,py,1.75,.42);
 for(const z of [.85,-.85]){g.put('elev','尾栓',P.dark,box(-1.35,.2,py-.5,py+.5,z-.48,z+.48,.1));g.put('elev','砲鞍',P.plate,jacket(-.3,2.6,py,z,.62,18));g.put('elev','砲身の筒',P.steel,jacket(2.2,5.0,py,z,.42,18));g.put('elev','復座器',P.mid,cyl('x',[0,py+.72,z],-.3,2.4,.18,10,.04));}
 g.put('elev','連結板',P.steel,box(.2,1.7,py-.35,py+.35,-.6,.6,.06));
 g.barrels([[1.9,py,.85],[1.9,py,-.85]],10.4,.27,tube,{seg:16,muzzle:1.35,muzzleL:3,deep:2.5});
});
// ---------- ion cannon ----------
const coils=(g,rows,xs,r,w,seg=18)=>rows.forEach(([y,z],i)=>xs.forEach((x,j)=>g.put('elev',`線輪${i+1}-${j+1}`,P.coil,ringOn(x,y,z,r,w,seg))));
gun('W05','500MTion×2',g=>{ // a round drum that elevates whole between two arms
 g.base(2.0,1.4,28).ring(2.1,.4,28);const px=0,py=2.35;
 g.pair('trav','腕',P.hull,slab([[-1.5,.35],[1.5,.35],[1.2,1.6],[.75,2.9],[-.75,2.9],[-1.2,1.6]],1.55,2.1,.1));g.put('trav','台座',P.steel,tower([.35,[[1.7,.9],[1.1,1.6],[-1.1,1.6],[-1.7,.9]]],[.8,[[1.5,.8],[.95,1.5],[-.95,1.5],[-1.5,.8]]]));
 g.pair('trav','軸の蓋',P.mid,cyl('z',[px,py,0],2.05,2.28,.55,18,.06));
 g.axle(px,py,1.7,.4);g.put('elev','砲室の胴',P.plate,cyl('z',[px,py,0],-1.45,1.45,1.25,24,.16));g.put('elev','背の蓄電筒',P.mid,cyl('z',[-1.15,py+.2,0],-1.0,1.0,.5,16,.08));
 for(const z of [.7,-.7])g.put('elev','砲身の根元',P.steel,jacket(.7,1.9,py,z,.48,16));
 coils(g,[[py,.7],[py,-.7]],[2.4,3.1,3.8],.4,.34,16);
 g.barrels([[.9,py,.7],[.9,py,-.7]],4.6,.2,coilTube,{seg:16,ion:true,paint:P.plate});
});
gun('W06','200GTion×2',g=>{ // a broad low house with a rounded back; the coil barrels ride outside its cheeks
 g.base(4.2,2.8).ring(4.4,.7);const px=1.2,py=3.2;
 g.put('trav','砲室',P.hull,tower([.7,[[3.4,1.5],[2.3,2.4],[-2.6,2.7],[-4.1,1.9],[-4.8,.8]]],[2.4,[[3.7,1.5],[2.6,2.5],[-2.8,2.8],[-4.5,2.0],[-5.2,.8]]],[4.9,[[2.0,1.3],[1.2,2.1],[-2.6,2.3],[-3.9,1.6],[-4.4,.7]]],[5.5,[[.9,.9],[.4,1.5],[-2.2,1.6],[-3.1,1.1],[-3.4,.5]]]));
 g.put('trav','前面の装甲板',P.plate,slab([[3.35,1.0],[3.95,2.4],[2.55,4.7],[2.2,4.6],[3.5,2.4],[3.0,1.0]],-1.15,1.15,.08));g.put('trav','照準窓',P.glow,box(2.62,2.9,4.05,4.35,-.6,.6));
 g.put('trav','屋根の蓄電筒',P.mid,cyl('x',[0,5.55,0],-2.9,.2,.62,18,.1));for(let i=0;i<3;i++)g.put('trav','蓄電筒の帯'+(i+1),P.coil,ringOn(-2.4+i*1.0,5.55,0,.72,.24,18));
 g.pair('trav','後部の放熱器',P.dark,box(-4.6,-3.2,1.2,3.4,1.7,2.35,.08));
 g.axle(px,py,4.1,.62);
 for(const s of [1,-1]){const m=x=>s>0?x:mirror(x),n=s>0?'・右':'・左';g.put('elev','砲架'+n,P.plate,m(cyl('z',[px,py,0],2.75,4.35,1.35,22,.16)));g.put('elev','砲架の蓋'+n,P.steel,m(cyl('z',[px,py,0],4.3,4.55,.8,18,.08)));g.put('elev','後ろの釣合い'+n,P.mid,m(box(-.75,.4,py-.7,py+.7,2.95,4.15,.14)));g.put('elev','砲身の根元'+n,P.steel,m(jacket(2.1,4.0,py,3.55,.82,18)));}
 coils(g,[[py,3.55],[py,-3.55]],[4.9,6.1,7.3,8.5],.72,.6);
 g.barrels([[2.3,py,3.55],[2.3,py,-3.55]],9.8,.36,coilTube,{seg:18,ion:true,paint:P.plate});
});
gun('W07','70TTion×2',g=>{ // a stepped house with a bank of storage cylinders behind it
 g.base(8.2,5).ring(8.6,1.2,32);const px=3.4,py=5.6;
 g.put('trav','砲室の下段',P.hull,tower([1.1,[[6.2,3.6],[4.6,6.0],[-5.4,6.6],[-7.6,4.6]]],[4.2,[[7.2,3.8],[5.4,6.6],[-6.0,7.2],[-8.4,5.0]]],[5.0,[[6.6,3.6],[5.0,6.2],[-5.6,6.8],[-7.9,4.7]]]));
 g.put('trav','砲室の上段',P.plate,tower([4.9,[[1.6,3.4],[.6,5.4],[-5.2,5.8],[-7.0,4.0]]],[8.2,[[.4,2.8],[-.5,4.4],[-4.8,4.8],[-6.2,3.3]]],[9.0,[[-.6,2.2],[-1.3,3.5],[-4.3,3.8],[-5.4,2.6]]]));
 g.pair('trav','頬の装甲',P.hull,slab([[-1,4.8],[5.2,4.8],[6.0,5.6],[5.2,7.3],[2.6,8.4],[-1,8.6]],5.1,6.3,.25));
 for(const z of [-3.2,-1.07,1.07,3.2]){g.put('trav','蓄電筒',P.mid,lathe('x',[0,6.0,z],[[-10.8,0],[-10.8,.5],[-10.4,.95],[-6.2,.95],[-6.0,.7],[-6.0,0]],18));for(const x of [-9.7,-8.5,-7.3])g.put('trav','蓄電筒の帯',P.coil,ringOn(x,6.0,z,1.08,.36,18));}
 g.put('trav','蓄電筒の台',P.steel,box(-10.2,-6.8,3.6,5.1,-4.1,4.1,.2));
 g.pair('trav','屋根の測距塔',P.steel,cyl('y',[-3.2,0,2.2],8.6,10.0,.8,16,.12));g.pair('trav','測距塔の窓',P.glow,box(-2.42,-2.36,9.2,9.6,1.8,2.6));
 g.axle(px,py,5.0,1.1);g.put('elev','砲鞍',P.plate,cyl('z',[px,py,0],-4.8,4.8,2.3,26,.25));
 for(const z of [2.6,-2.6]){g.put('elev','砲身の根元',P.steel,jacket(4.8,8.6,py,z,1.6,22));g.put('elev','根元の継手',P.dark,ringOn(8.3,py,z,1.78,.9,22));}
 coils(g,[[py,2.6],[py,-2.6]],[10.2,12.2,14.2,16.2,18.2],1.3,1.05,20);
 g.barrels([[5.0,py,2.6],[5.0,py,-2.6]],16.4,.66,coilTube,{seg:20,ion:true,paint:P.plate});
});
// ---------- medium and heavy turbolasers ----------
gun('W08','1TT×2',g=>{ // an eight-sided tower with the guns in round trunnion housings outside it
 g.base(4.6,3.2).ring(4.8,.8);const px=.8,py=3.9;
 g.put('trav','八角の砲室',P.hull,tower([.7,[[3.8,1.3],[2.4,2.6],[-2.6,2.6],[-4.2,1.3]]],[3.0,[[4.3,1.4],[2.8,2.9],[-3.0,2.9],[-4.8,1.4]]],[5.6,[[3.0,1.2],[1.9,2.3],[-2.6,2.3],[-4.0,1.2]]],[6.5,[[1.7,.8],[1.0,1.5],[-2.0,1.5],[-3.0,.8]]]));
 g.put('trav','前面の楔形装甲',P.plate,slab([[4.0,1.0],[4.75,3.0],[3.35,5.5],[2.95,5.4],[4.2,3.0],[3.55,1.0]],-1.0,1.0,.08));
 g.put('trav','屋根の射撃指揮器',P.mid,box(-1.8,.6,6.4,7.2,-.9,.9,.15));g.put('trav','射撃指揮器の窓',P.glow,box(.58,.64,6.65,7.0,-.6,.6));
 g.put('trav','後部の張出し',P.plate,box(-6.4,-4.2,1.6,4.4,-1.8,1.8,.25));g.pair('trav','張出しの放熱板',P.deep,box(-6.48,-6.38,2.0,4.0,.3,1.45));
 g.pair('trav','側面の点検扉',P.steel,box(-2.4,-1.0,1.4,3.0,2.65,2.98,.04));
 g.axle(px,py,5.3,.75);
 for(const s of [1,-1]){const m=x=>s>0?x:mirror(x),n=s>0?'・右':'・左';g.put('elev','砲耳の円盤'+n,P.plate,m(cyl('z',[px,py,0],3.05,5.0,1.75,24,.18)));g.put('elev','円盤の蓋'+n,P.steel,m(cyl('z',[px,py,0],4.95,5.25,1.05,20,.08)));g.put('elev','砲鞍'+n,P.hull,m(slab([[-1.6,py-.95],[3.2,py-1.0],[4.0,py-.6],[4.0,py+.6],[3.2,py+1.0],[-1.3,py+.95],[-1.9,py]],3.3,4.75,.18)));
  g.put('elev','砲身の筒'+n,P.steel,m(jacket(3.8,8.2,py,4.02,.68,20)));g.put('elev','筒の継手'+n,P.dark,m(ringOn(5.9,py,4.02,.78,.4,20)));}
 g.barrels([[3.4,py,4.02],[3.4,py,-4.02]],14.2,.42,tube,{seg:18,muzzle:1.3,muzzleL:3,deep:2.5});
});
gun('W09','10TT×3',g=>{ // a wide low wedge, three barrels in one mantlet
 g.base(6.6,4.2,32).ring(6.9,1,32);const px=2.6,py=3.7;
 g.put('trav','楔形の砲室',P.hull,tower([.9,[[4.8,4.3],[3.4,6.0],[-5.6,5.4],[-7.4,3.0]]],[1.8,[[5.4,4.4],[4.0,6.7],[-6.4,6.0],[-8.6,3.2]]],[2.3,[[.9,4.2],[.4,6.5],[-6.4,5.9],[-8.5,3.2]]],[5.6,[[-.2,3.6],[-.8,5.0],[-6.0,4.6],[-7.6,2.5]]],[6.3,[[-1.4,2.8],[-2.0,4.0],[-5.4,3.7],[-6.6,2.0]]]));
 g.pair('trav','砲耳の頬板',P.plate,slab([[-.6,2.3],[4.6,2.3],[5.2,3.2],[4.3,4.8],[2.0,5.6],[-.6,5.7]],4.5,5.7,.2));
 g.put('trav','屋根の装甲板',P.plate,tower([6.25,[[-1.9,1.5],[-2.3,2.6],[-5.2,2.5],[-5.9,1.4]]],[6.6,[[-2.1,1.4],[-2.5,2.4],[-5.0,2.3],[-5.7,1.3]]]));
 g.pair('trav','測距儀の腕',P.steel,cyl('z',[-4.0,5.1,0],4.3,6.7,.5,16,.08));g.pair('trav','測距儀の頭',P.mid,box(-4.8,-3.2,4.5,5.7,6.5,7.5,.14));g.pair('trav','測距儀の窓',P.glow,box(-3.22,-3.16,4.85,5.35,6.75,7.25));
 g.put('trav','後部の機器箱',P.mid,box(-9.4,-7.6,1.6,3.9,-2.4,2.4,.2));for(let i=0;i<5;i++)g.put('trav','放熱の羽'+(i+1),P.deep,box(-9.48,-9.38,1.9,3.6,-2.0+i*.85,-1.5+i*.85));
 g.axle(px,py,4.45,.85);g.put('elev','砲鞍',P.plate,cyl('z',[px,py,0],-4.25,4.25,1.75,24,.2));
 for(const z of [2.7,0,-2.7]){g.put('elev','砲身の根元',P.hull,box(3.0,5.4,py-1.0,py+1.0,z-1.05,z+1.05,.22));g.put('elev','砲身の筒',P.steel,jacket(5.2,10.4,py,z,.78,20));}
 g.barrels([[4.6,py,2.7],[4.6,py,0],[4.6,py,-2.7]],18.2,.5,tube,{seg:18,muzzle:1.28,muzzleL:3,deep:2.5});
});
gun('W10','70TT×8',g=>{ // two gun blocks either side of a narrow spine, each with two rows of two
 g.base(13.5,7.5,32).ring(14,1.8,32);const px=4.0,py=8.4;
 g.put('trav','背骨の砲室',P.hull,tower([1.7,[[9.5,1.8],[7.0,3.6],[-10.5,3.9],[-14.0,2.4]]],[6.0,[[9.8,1.7],[7.4,3.7],[-11.4,4.1],[-15.4,2.5]]],[13.2,[[5.6,1.5],[3.8,3.2],[-9.8,3.6],[-12.8,2.0]]],[15.0,[[3.4,1.0],[2.2,2.4],[-8.4,2.7],[-10.8,1.4]]]));
 g.pair('trav','外側の壁',P.hull,slab([[-9.8,1.7],[4.5,1.7],[7.2,4.4],[7.0,8.0],[4.8,11.6],[-3.0,12.4],[-10.6,9.6],[-11.6,5.0]],12.6,14.6,.45));
 g.pair('trav','後ろの壁',P.plate,box(-11.6,-1.9,2.0,10.4,3.4,13.0,.4));g.pair('trav','砲床',P.steel,box(-6,8.6,1.75,2.7,3.4,13.0));
 g.pair('trav','後ろ壁の放熱器',P.dark,box(-12.3,-11.4,3.4,8.8,5.0,11.6,.12));for(let i=0;i<5;i++)g.pair('trav','放熱の羽'+(i+1),P.deep,box(-12.5,-12.2,3.8,8.4,5.4+i*1.2,6.1+i*1.2));
 g.put('trav','背骨の頂部',P.mid,box(-7.5,-1.5,14.7,16.3,-1.5,1.5,.3));g.put('trav','照準の窓',P.glow,box(-1.55,-1.44,15.1,15.9,-1.0,1.0));g.put('trav','背骨の前面板',P.plate,slab([[9.3,2.4],[10.2,6.0],[6.0,13.0],[5.4,12.8],[9.4,6.0],[8.6,2.4]],-1.3,1.3,.12));
 g.axle(px,py,13.2,1.3);
 for(const s of [1,-1]){const m=x=>s>0?x:mirror(x),n=s>0?'・右':'・左';
  g.put('elev','砲塊'+n,P.plate,m(slab([[-.2,py-2.7],[2.0,py-3.6],[5.2,py-3.7],[8.2,py-3.1],[8.2,py+3.1],[5.2,py+3.7],[2.0,py+3.6],[-.2,py+2.9]],4.5,12.2,.4)));
  g.put('elev','砲塊の帯'+n,P.steel,m(slab([[6.0,py-3.95],[7.4,py-3.7],[7.4,py+3.7],[6.0,py+3.95]],4.3,12.4,.1)));
  for(const y of [py-1.75,py+1.75])for(const z of [6.4,10.3]){g.put('elev','砲身の根元'+n,P.steel,m(jacket(7.6,13.6,y,z,1.3,20)));g.put('elev','根元の継手'+n,P.dark,m(ringOn(11.2,y,z,1.44,.8,20)));}}
 g.barrels([1,-1].flatMap(s=>[py-1.75,py+1.75].flatMap(y=>[6.4,10.3].map(z=>[7.0,y,s*z]))),19.5,.8,tube,{seg:16,muzzle:1.24,muzzleL:2.6,deep:2.2});
});
const battleship=(g,{n,gap,hw,r,L})=>{ // a long faceted house with a stepped roof and a heavy tail
 const w=hw,px=7.2,py=9.0;g.base(w*1.0,w*.6,32).ring(w*1.05,2.2,32);const zs=Array.from({length:n},(_,i)=>(i-(n-1)/2)*gap).reverse();
 g.put('trav','砲室の下段',P.hull,tower([2.0,[[12.4,w*.62],[9.4,w*.98],[-13.0,w*1.02],[-19.0,w*.6]]],[5.2,[[14.6,w*.66],[11.4,w*1.12],[-14.6,w*1.14],[-22.0,w*.66]]],[6.1,[[2.2,w*.7],[1.6,w*1.08],[-14.4,w*1.1],[-21.6,w*.64]]],[13.2,[[.2,w*.62],[-.6,w*.92],[-13.6,w*.94],[-19.6,w*.54]]],[14.6,[[-2.2,w*.5],[-3.0,w*.76],[-12.6,w*.78],[-17.6,w*.44]]]));
 g.pair('trav','頬の装甲',P.plate,slab([[-2.0,6.2],[11.4,6.2],[12.8,8.0],[11.2,12.0],[5.6,14.6],[-2.0,14.9]],w*.82,w*1.0,.4));
 g.put('trav','屋根の増加装甲',P.plate,tower([14.5,[[-3.4,w*.34],[-4.2,w*.6],[-11.6,w*.62],[-15.4,w*.34]]],[15.6,[[-4.0,w*.3],[-4.8,w*.54],[-11.0,w*.56],[-14.6,w*.3]]]));
 g.pair('trav','測距儀の腕',P.steel,cyl('z',[-9.4,11.6,0],w*.8,w*1.24,1.05,20,.15));g.pair('trav','測距儀の頭',P.mid,box(-11.4,-7.4,10.3,12.9,w*1.2,w*1.2+2.2,.3));g.pair('trav','測距儀の窓',P.glow,box(-7.45,-7.3,11.0,12.2,w*1.2+.5,w*1.2+1.7));
 g.put('trav','尾部の釣合い',P.plate,tower([4.6,[[-20.4,w*.44],[-20.4,w*.56],[-24.6,w*.5],[-26.0,w*.3]]],[11.4,[[-18.6,w*.4],[-18.6,w*.5],[-23.2,w*.44],[-24.4,w*.26]]]));
 for(let i=0;i<5;i++)g.put('trav','尾部の放熱溝'+(i+1),P.deep,box(-26.2+i*.02,-24.6,5.6+i*1.05,6.2+i*1.05,-w*.26,w*.26));
 g.pair('trav','側面の点検扉',P.steel,box(-8.2,-4.4,2.8,5.6,w*1.02,w*1.13,.08));g.pair('trav','屋根の小塔',P.mid,cyl('y',[-6.6,0,w*.32],15.2,17.4,1.3,18,.2));g.pair('trav','小塔の窓',P.glow,box(-5.36,-5.24,16.2,16.8,w*.32-.7,w*.32+.7));
 g.axle(px,py,w*.8,2.0);g.put('elev','砲鞍',P.plate,cyl('z',[px,py,0],-w*.79,w*.79,4.1,28,.4));
 for(const z of zs){g.put('elev','防盾の箱',P.hull,slab([[8.4,py-2.6],[13.0,py-2.2],[14.2,py-1.4],[14.2,py+1.4],[13.0,py+2.2],[8.4,py+2.6]],z-2.45,z+2.45,.3));g.put('elev','砲身の筒',P.steel,jacket(13.6,24.5,py,z,r*1.75,24));g.put('elev','筒の継手',P.dark,ringOn(18.6,py,z,r*1.95,1.2,24));g.put('elev','筒の先の継手',P.mid,ringOn(24.0,py,z,r*1.6,1.0,24));}
 g.barrels(zs.map(z=>[12.0,py,z]),L,r,tube,{seg:22,muzzle:1.26,muzzleL:2.8,deep:2.4});
};
gun('W11','240TT×2',g=>battleship(g,{n:2,gap:9.6,hw:12.5,r:1.12,L:32}));
gun('W12','240TT×3',g=>battleship(g,{n:3,gap:7.6,hw:15.0,r:1.12,L:32}));
gun('W13','320TT×3',g=>{ // a tall round citadel cut open in front; three barrels in girder cradles
 g.base(20.5,12,36).ring(21.5,3,36);const px=6.0,py=13.6,arc=(r,f)=>Array.from({length:10},(_,i)=>{const a=(i===0?f:f+(180-f)*i/9)*D;return [r*Math.cos(a),Math.max(r*Math.sin(a),i===9?r*.12:0)];});
 g.put('trav','円い砲室の下段',P.hull,tower([2.8,arc(20,40)],[6.0,arc(21.4,40)],[8.2,arc(20.8,42)]));
 g.put('trav','円い砲室の上段',P.hull,tower([8.1,arc(19.6,98)],[17.0,arc(18.4,98)],[21.0,arc(14.6,100)],[22.4,arc(11.4,102)]));
 g.pair('trav','頬の柱',P.plate,slab([[-3,8],[12.5,8],[14.6,10.5],[13.0,16.5],[7.0,21.0],[-3,22.0]],14.2,17.6,.6));
 g.put('trav','屋根の装甲',P.plate,tower([22.3,arc(9.8,104)],[24.0,arc(8.6,104)]));g.put('trav','指揮塔',P.mid,lathe('y',[-5.2,0,0],[[23.8,0],[23.8,3.2],[26.6,3.0],[27.6,2.2],[27.6,0]],20));g.put('trav','指揮塔の窓',P.glow,box(-2.3,-2.12,25.0,26.0,-1.4,1.4));
 g.pair('trav','側面の蓄電筒',P.mid,cyl('x',[0,12.2,19.4],-9.5,2.6,2.1,20,.3));for(const x of [-7.4,-3.6,.2])g.pair('trav','蓄電筒の帯',P.coil,ringOn(x,12.2,19.4,2.36,.9,20));
 g.put('trav','後部の放熱塔',P.dark,box(-22.6,-17.6,6.4,18.4,-6.0,6.0,.4));for(let i=0;i<7;i++)g.put('trav','放熱の羽'+(i+1),P.deep,box(-22.9,-22.5,7.2+i*1.55,8.1+i*1.55,-5.2,5.2));
 g.axle(px,py,14.0,2.6);g.put('elev','砲鞍',P.plate,cyl('z',[px,py,0],-13.6,13.6,5.2,30,.5));
 for(const z of [8.6,0,-8.6]){g.put('elev','防盾の箱',P.hull,slab([[7.6,py-3.5],[13.8,py-3.1],[15.6,py-2.0],[15.6,py+2.0],[13.8,py+3.1],[7.6,py+3.5]],z-3.4,z+3.4,.4));g.put('elev','砲身の筒',P.steel,jacket(15.0,28.0,py,z,2.55,24));
  for(const s of [1,-1])g.put('elev','支えの桁',P.mid,slab([[15.0,py-.7],[34.0,py-.45],[34.0,py+.45],[15.0,py+.7]],z+s*2.35,z+s*2.95,.08));for(const x of [19.5,25.0,33.0])g.put('elev','桁の継手',P.dark,ringOn(x,py,z,x>30?2.7:3.1,1.0,24));}
 g.barrels([[13,py,8.6],[13,py,0],[13,py,-8.6]],43,1.5,tube,{seg:22,muzzle:1.3,muzzleL:2.8,deep:2.4});
});
// ---------- side batteries (x out of the wall, y up it) ----------
const sideBattery=(g,{n,gap,h,d,r,L,x})=>{const w=(n-1)*gap/2,zs=Array.from({length:n},(_,i)=>(i-(n-1)/2)*gap).reverse(),e=gap*.62,px=x,frame=(z0,z1,y0,y1,label,paint)=>g.put('trav',label,paint,box(0,d,y0,y1,z0,z1,h*.05));
 g.wall=true;
 g.put('trav','壁の座板',P.steel,box(0,d*.16,-h*.62,h*.62,-w-e*1.5,w+e*1.5,h*.03));
 g.put('trav','上の庇',P.hull,slab([[0,h*.36],[d*1.12,h*.42],[d*1.2,h*.5],[d*.7,h*.64],[0,h*.66]],-w-e*1.25,w+e*1.25,h*.04));
 g.put('trav','下の庇',P.hull,slab([[0,-h*.36],[0,-h*.66],[d*.7,-h*.64],[d*1.06,-h*.5],[d*.98,-h*.42]],-w-e*1.25,w+e*1.25,h*.04));
 for(const s of [1,-1])frame(s*(w+e)-(s<0?e*.4:0),s*(w+e)+(s>0?e*.4:0),-h*.42,h*.42,'端の壁'+(s>0?'・前':'・後'),P.hull);
 for(let i=0;i+1<n;i++){const z=(zs[i]+zs[i+1])/2;g.put('trav','上の庇の補強'+(i+1),P.plate,slab([[d*.2,h*.6],[d*.72,h*.6],[d*.62,h*.74],[d*.2,h*.76]],z-gap*.12,z+gap*.12,h*.02));}
 g.put('trav','奥の壁',P.dark,box(d*.12,d*.22,-h*.38,h*.38,-w-e,w+e));
 for(const s of [1,-1])g.put('trav','端の灯'+(s>0?'・前':'・後'),P.glow,box(d*.98,d*1.02,h*.05,h*.16,s*(w+e*1.2)-e*.1,s*(w+e*1.2)+e*.1));
 g.axle(px,0,w+e*.95,h*.12);g.put('elev','砲鞍の胴',P.plate,cyl('z',[px,0,0],-(w+e*.9),w+e*.9,h*.3,22,h*.03));
 for(const z of zs){g.put('elev','砲身の根元',P.steel,jacket(px+h*.18,px+h*.78,0,z,h*.2,18));g.put('elev','根元の継手',P.dark,ringOn(px+h*.62,0,z,h*.225,h*.1,18));}
 g.barrels(zs.map(z=>[px+h*.15,0,z]),L,r,tube,{seg:16,muzzle:1.3,muzzleL:3,deep:2.5});
};
gun('W14','200GT×4 舷側',g=>sideBattery(g,{n:4,gap:3.1,h:4.4,d:2.6,r:.27,L:9.2,x:1.5}));
gun('W15','5TT×3 舷側',g=>sideBattery(g,{n:3,gap:6.4,h:9.0,d:5.4,r:.52,L:16.5,x:3.1}));
// ---------- close defence ----------
gun('W16','点防御×8',g=>{ // two clusters of four short barrels on a ball-topped post, a search dish behind
 g.base(1.7,1.3,28).ring(1.8,.4,28);const px=.2,py=2.9;
 g.put('trav','支柱',P.hull,tower([.35,[[1.2,.5],[.7,1.05],[-1.0,1.05],[-1.5,.5]]],[1.9,[[.9,.45],[.5,.85],[-1.0,.85],[-1.5,.45]]],[3.6,[[.55,.4],[.3,.7],[-1.0,.7],[-1.4,.4]]],[4.1,[[.2,.3],[0,.5],[-.8,.5],[-1.1,.3]]]));
 g.put('trav','捜索器の台',P.steel,cyl('y',[-.5,0,0],4.0,4.5,.3,14,.05));g.put('trav','捜索器',P.mid,slab([[-.65,4.45],[-.2,4.45],[.05,5.0],[-.2,5.5],[-.6,5.5]],-1.0,1.0,.1));g.put('trav','捜索器の面',P.glow,slab([[-.12,4.62],[.02,5.0],[-.14,5.32],[-.2,5.3],[-.06,5.0],[-.18,4.64]],-.8,.8));
 g.put('trav','背面の給電箱',P.mid,box(-2.1,-1.35,.9,2.9,-.6,.6,.1));
 g.axle(px,py,2.2,.36);
 for(const s of [1,-1]){const m=x=>s>0?x:mirror(x),n=s>0?'・右':'・左';g.put('elev','回転砲の胴'+n,P.plate,m(lathe('x',[0,py,1.65],[[-1.35,0],[-1.35,.5],[-1.1,.72],[.9,.72],[1.15,.62],[1.15,0]],20)));g.put('elev','胴の帯'+n,P.steel,m(ringOn(.3,py,1.65,.8,.35,20)));g.put('elev','弾帯の箱'+n,P.dark,m(box(-1.0,.3,py-1.25,py-.55,1.25,2.05,.08)));g.put('elev','砲身の束ね'+n,P.dark,m(ringOn(2.7,py,1.65,.5,.2,18)));}
 g.barrels([1,-1].flatMap(s=>[[.27,.27],[.27,-.27],[-.27,.27],[-.27,-.27]].map(([a,b])=>[.95,py+a,s*1.65+b])),2.75,.095,tube,{seg:10,muzzle:1.3,muzzleL:3,deep:2});
});
// ---------- a casemate in the hull (2026-12-31 user「スターホーク級の武装をこれに変更」: 9 x 1 x 720TT bow casemates) ----------
// Its armoured room and breech lie behind the hull's face (x < 0); only the round shield, the ball mount and the end of the barrel show. The barrel is the 720TT twin turret's (18.44 m, 1.3 m).
gun('W17','720TT×1 ケースメイト',g=>{const px=-2.2;g.wall=true;
 g.put('trav','砲室',P.mid,box(-34,-1.2,-8.2,8.2,-8.2,8.2,1.2));
 g.put('trav','正面の防盾',P.hull,lathe('x',[0,0,0],[[-1.4,5.25],[-1.4,9],[.7,9],[2.1,7.6],[2.1,5.7],[1.3,5.25],[-1.4,5.25]],24));
 for(let i=0;i<8;i++){const a=(i+.5)*Math.PI/4;g.put('trav','防盾の締め具'+(i+1),P.steel,cyl('x',[0,8.1*Math.cos(a),8.1*Math.sin(a)],.4,1.7,.5,10,.08));}
 g.axle(px,0,4.2,.8);g.put('elev','球形の砲鞍',P.plate,lathe('x',[px,0,0],Array.from({length:13},(_,i)=>{const a=Math.PI*(1-i/12);return [5.1*Math.cos(a),i===0||i===12?0:5.1*Math.sin(a)];}),24));
 g.put('elev','尾栓',P.dark,cyl('x',[0,0,0],-13.5,-6,2.9,18,.3));
 g.put('elev','砲身の根元',P.steel,jacket(2.1,5.1,0,0,2.15,20));g.put('elev','根元の継手',P.dark,ringOn(4.4,0,0,2.4,.8,20));
 g.barrels([[-8.84,0,0]],18.444,1.3,tube,{seg:20,muzzle:1.25,muzzleL:2.6,deep:2.4});
});

// ---------- the design ----------
function build(){
 const parts=[],groups=[];let id=1;const round=v=>+v.toFixed(6);
 // One row of guns, each in its own cell of the drawing.
 let x=0;const cells=GUNS.map(g=>{const all=[...g.fixed,...g.trav,...g.elev].flatMap(p=>p.m.V),lo=Math.min(...all.map(p=>p[0])),hi=Math.max(...all.map(p=>p[0])),at=x-lo;x+=hi-lo+8;return at;});
 GUNS.forEach((g,i)=>{const put=level=>g[level].map(({label,paint,m})=>{let V=m.V;if(g.wall)V=V.map(([a,b,c])=>[-b,a,c]);/* a wall gun is drawn lying on its wall, as the sheet's 29 */
   const lo=[0,1,2].map(k=>Math.min(...V.map(p=>p[k]))),hi=[0,1,2].map(k=>Math.max(...V.map(p=>p[k]))),c=lo.map((v,k)=>(v+hi[k])/2),sz=lo.map((v,k)=>Math.max(1e-6,hi[k]-v)),n={id:id++,k:'struct',c:[round(c[0]+cells[i]),round(c[1]),round(c[2])],s:[round(sz[0]),round(sz[2]),round(sz[1])],form:'mesh',label:g.no+' '+label,mesh:{v:V.map(p=>p.map((v,k)=>+((v-c[k])/sz[k]).toFixed(7))),f:m.F},paint};parts.push(n);return n.id;});
  const e=put('elev'),t=put('trav'),b=put('fixed'),G=()=>id++;const ge={id:G(),name:g.no+' 俯仰部',parts:e,groups:[],fits:[]},gt={id:G(),name:g.no+' 砲塔本体',parts:t,groups:[ge.id],fits:[]},top={id:G(),name:g.no+'\u3000'+g.name,parts:b,groups:[gt.id],fits:[]};groups.push(top,gt,ge);});
 // A design with no hull of its own (an assembly), as the user's R24 sheet is.
 const L=Math.ceil(x);
 return {format:'starship-yard',v:3,name:'構造から作った砲の原本',hull:{plan:'rect',sec:'warship',L,W:70,H:60,bowW:1,bowH:1,stern:1,stations:[[0,1,1,0,.98,.98,.98,.5],[1,1,1,0,.98,.98,.98,.5]],assembly:true,bowFree:true},hullStructureVersion:1,partRoleVersion:1,systemsVersion:1,designEnvelope:{L,W:70,H:60},parts,groups,fits:[],autoHabitation:false,hullLocked:false,nextId:id};}
module.exports={GUNS,build};
if(require.main===module){const arg=process.argv.slice(2),out=arg.includes('--out')?path.resolve(arg[arg.indexOf('--out')+1]):OUT,text=JSON.stringify(build());
 if(arg.includes('--check')){const now=fs.existsSync(out)?zlib.gunzipSync(fs.readFileSync(out)).toString('utf8'):'';if(now!==text){console.error('the design on disk differs from this script: '+out);process.exit(1);}console.log('構造の原本は一致');}
 else{fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,zlib.gzipSync(text,{level:9}));console.log(out,GUNS.length+' guns',(text.length/1e6).toFixed(2)+' MB');}}
