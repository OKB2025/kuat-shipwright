'use strict';
// 2026-12-23 #197: how deep a structure placed upright (水平配置) or on a wall (垂直配置) is let into the body it was tapped on. docs/design-placement-v1.2.md, 「置く時の高さ」.
const assert=require('node:assert/strict'),path=require('node:path'),{test}=require('node:test');
const {C}=require('../scripts/update-ship-examples.cjs').loadRuntime(path.resolve(__dirname,'..'));
const near=(a,b,e=1e-6,m='')=>assert.ok(Math.abs(a-b)<=e,`${m}: ${a} is not ${b}`);
const box=(id,c,s,x={})=>({id,k:'struct',form:'box',c,s,yaw:0,pitch:0,roll:0,taper:0,...x});
const tower=(sides,x={})=>box(1,[0,15,0],[14,14,30],{form:'taper',angles:[sides,sides,sides,sides],...x});
const yard=(...parts)=>{const s=C.newShip({L:300,W:300,H:300,assembly:true},'t');s.parts=parts;s.fits=[];s.nextId=50;return s;};
const sunk=(parent,part,hit,mode='horizontal')=>{const r=C.solvePlacement(yard(parent),part,{mode,contactFit:'cut',position:part.c.slice(),parentStructureId:parent.id,hit});assert.equal(r.ok,true,r.error);assert.equal(r.contact.connected,true);return C.sub(r.part.c,part.c);};
const tap=(parent,o,d)=>{const h=C.rayPart(o,d,parent);assert.ok(h,'the tap meets the body');return {p:h.p,n:h.n};};
// one body with a step: 20 m wide, the left half 2 m higher than the right one
function stepped(H=12){
 const profile=[[-10,0],[10,0],[10,10],[0,10],[0,H],[-10,H]],n=profile.length,v=[-10,10].flatMap(z=>profile.map(([x,y])=>[x/20,(y-H/2)/H,z/20])),f=[[...profile.keys()],[...profile.keys()].map(i=>i+n),...profile.map((_,i)=>[i,(i+1)%n,(i+1)%n+n,i+n])];
 const out=face=>{const P=face.map(i=>v[i].map((x,a)=>x*[20,H,20][a])),m=C.norm(C.cross(C.sub(P[1],P[0]),C.sub(P[2],P[1])));return {P,m};};
 const faces=f.map((face,i)=>{const {P,m}=out(face),want=i===0?[0,0,-1]:i===1?[0,0,1]:(()=>{const [a,b]=[profile[i-2],profile[(i-1)%n]];return C.norm([b[1]-a[1],-(b[0]-a[0]),0]);})();return C.dot(m,want)>0?face:face.slice().reverse();});
 return {id:1,k:'struct',form:'mesh',c:[0,H/2,0],s:[20,20,H],yaw:0,pitch:0,roll:0,mesh:{v,f:faces}};
}

test('a head wider than the top of a tapered tower stays on the top: the steep sides beyond the edge are no ground',()=>{
 for(const sides of [2,4,8])for(const width of [6,11,12,14,18,24])for(const up of [1,-1]){
  const t=tower(sides),d=C.structTriangles(t);let top=0;for(let i=1;i<d.length;i+=3)top=Math.max(top,d[i]);
  const y=up>0?top:0,part=box(9,[0,y+up*1.8,0],[width,width,6]),move=sunk(t,part,tap(t,[.3,up*200,.2],[0,-up,0]));
  assert.deepEqual(Array.from(move),[0,0,0],`sides ${sides} degrees, head ${width} m, from ${up>0?'above':'below'}`);}
});
test('a foot under a leaning leg stays at the end of the leg',()=>{
 for(const lean of [0,4.5,20,35,44]){const leg=box(1,[0,9,0],[1.3,.8,7],{form:'taper',angles:[0,0,0,0],pitch:lean}),T=C.structTriangles(leg);let low=[0,Infinity,0];for(let i=0;i<T.length;i+=3)if(T[i+1]<low[1])low=[T[i],T[i+1],T[i+2]];
  const f=C.structFrame(leg),end=C.sub(leg.c,C.mul(f.up,3.5)),hit=tap(leg,[end[0],-50,.05],[0,1,0]),foot=box(9,[end[0],hit.p[1]-.3,0],[4,2.4,1.6]),move=sunk(leg,foot,hit);
  assert.ok(Math.abs(move[1])<.7*1.3/2+1e-6,`leaning ${lean} degrees the foot moves ${move[1]} m`);if(lean<1)assert.equal(move[1],0);}
});
test('every face turned toward the part still counts: a step, a roof ridge, a gentle slope',()=>{
 // tapped on the upper step, the base comes down to the lower one; tapped on the lower one it stays
 const s=stepped(),on=tap(s,[-5,100,.2],[0,-1,0]);near(on.p[1],12,1e-4,'the upper step');near(sunk(s,box(9,[0,14.9,0],[12,12,6]),on)[1],-1.9,1e-3,'down to the lower step');
 // a base 6 m above the body's floor sits on a slope of 30 degrees with its lowest side
 const slope=box(1,[0,0,0],[60,60,10],{pitch:30}),h=tap(slope,[0,100,0],[0,-1,0]),part=box(9,[0,h.p[1]+3,0],[10,10,6]),lowest=C.rayPart([-5+1e-3,100,0],[0,-1,0],slope).p[1],other=C.rayPart([5-1e-3,100,0],[0,-1,0],slope).p[1];
 near(part.c[1]-3+sunk(slope,part,h)[1],Math.min(lowest,other),.02,'the base at the lowest skin under it');
});
test('a curved skin goes on without an edge: the base reaches its lowest point under it, also where it is steep',()=>{
 const pipe=box(1,[0,0,0],[20,20,60],{form:'cylinder',pitch:90}),h=tap(pipe,[0,100,.1],[0,-1,0]),part=box(9,[0,h.p[1]+1,0],[6,17,2]),skin=C.rayPart([0,100,8.5-2e-3],[0,-1,0],pipe);
 assert.ok(skin&&skin.n[1]<Math.SQRT1_2,'the skin under the base is steeper than 45 degrees there');near(h.p[1]+sunk(pipe,part,h)[1],skin.p[1],.05,'the base');
});
test('a part dragged over a steep flank holds on to it where it is and does not slide to its foot; a head on a thin mast reaches its top',()=>{
 // sides of 40 degrees: 60 m wide at the foot, 26.4 m at the top, 20 m high
 const hill=box(1,[0,0,0],[60,60,20],{form:'taper',angles:[40,40,40,40]}),s=yard(hill),first=C.solvePlacement(s,box(9,[0,11.5,0],[6,6,4]),{mode:'horizontal',contactFit:'cut',position:[0,11.5,0],parentStructureId:1,hit:tap(hill,[.3,100,.2],[0,-1,0])});assert.equal(first.ok,true,first.error);s.parts.push(first.part);
 const x=22,skin=v=>C.rayPart([v,100,.1],[0,-1,0],hill).p[1],r=C.solvePlacement(s,first.part,{position:[x,skin(x-3)+3,0]});assert.equal(r.ok,true,r.error);near(r.part.c[1]-2,skin(x-3+1e-3)-4*.2,.02,'let down to the flank, a fifth of its height into it');assert.equal(r.contact.connected,true);
 for(const into of [.5,3]){const w=[x,skin(x-3)+2-into,0],q=C.solvePlacement(s,first.part,{position:w});assert.equal(q.ok,true,q.error);assert.deepEqual(Array.from(q.part.c),w,'put '+into+' m into it, it stays');}
 // 0.4 m wide at the top: none of the samples of a 20 m head meets it
 const mast=box(1,[0,15,0],[6,6,30],{form:'taper',angles:[5.33,5.33,5.33,5.33]}),top=C.rayPart([.05,100,.07],[0,-1,0],mast);near(top.p[1],30,1e-3,'the tap is on the top');const m=yard(mast),h=C.solvePlacement(m,box(9,[1.1,34,.9],[20,20,6]),{mode:'horizontal',contactFit:'cut',position:[1.1,34,.9],parentStructureId:1,hit:{p:top.p,n:top.n}});
 assert.equal(h.ok,true,h.error);near(h.part.c[1]-3,30,1e-3,'the base');
});
test('left and right twins come to rest at mirrored places',()=>{
 let seed=11;const rnd=()=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed/0x7fffffff;},u=(a,b)=>a+(b-a)*rnd();let moved=0;
 for(let i=0;i<60;i++){const form=['taper','cylinder','dome','box','wedge'][i%5],parent=box(1,[0,0,0],[u(10,60),u(10,60),u(6,40)],{form,yaw:i%2?u(-90,90):0,pitch:i%3?0:u(-30,30),roll:i%4?0:u(-25,25),...(form==='taper'?{angles:[u(0,25),u(0,25),u(0,25),u(0,25)]}:{})});
  const at=C.rayPart([u(-.3,.3)*parent.s[0],200,u(-.3,.3)*parent.s[1]],[0,-1,0],parent);if(!at)continue;const part=box(9,[at.p[0],at.p[1]+2,at.p[2]],[u(3,40),u(3,40),u(3,12)],{yaw:i%3?0:u(-60,60)});
  const flip=p=>({...p,c:[p.c[0],p.c[1],-p.c[2]],yaw:-p.yaw,roll:-p.roll,...(p.angles?{angles:[p.angles[0],p.angles[1],p.angles[3],p.angles[2]]}:{})}),z=v=>[v[0],v[1],-v[2]],a=sunk(parent,part,{p:at.p,n:at.n}),b=sunk(flip(parent),flip(part),{p:z(at.p),n:z(at.n)});
  near(a[1],b[1],1e-4,`${form} ${i}`);if(a[1]<-.01)moved++;}
 assert.ok(moved>10,`${moved} of the bodies let the base in`);
});
test('after a delete, what stood on the removed structure drops onto the top of a tapered tower, not down its sides',()=>{
 const t=tower(4),block=box(2,[0,32,0],[6,6,4.4]),head=box(3,[0,36.9,0],[13,13,6]),s=yard(t);
 for(const [part,parent,hit] of [[block,t,{p:[.3,30,.2],n:[0,1,0]}],[head,block,{p:[.3,34.2,.2],n:[0,1,0]}]]){const r=C.preparePlacementDraft(s,{...part},{part:{...part},partId:part.id,placementModelVersion:C.PLACEMENT_MODEL_VERSION,mode:'horizontal',parentStructureId:parent.id,hostId:parent.id,hit,contactFit:'cut',position:part.c.slice(),geometryRevision:1,parentGeometryRevision:0});assert.equal(r.ok,true,r.error);s.parts.push(r.part);assert.equal(C.refreshPlacementGeometry(s).ok,true);}
 assert.equal(s.parts.length,3);C.removeParts(s,[2]);const left=s.parts.find(p=>p.id===3);assert.ok(left);const S={warnings:[]};C.groundingStats(s,S);
 assert.deepEqual(Array.from(S.ungrounded?.parts||[]),[],'it stands on the tower');near(left.c[1]-3,30,1e-3,'its base');
});
test('a part tapped on the leaning side of a tower stays at that height, and so does a move along the side',()=>{
 // the default slants of a new structure are 10 and 15 degrees; every such tap slid down to the foot of the side
 for(const sides of [0,2,4,10,15,30,44]){const t=box(1,[0,15,0],[40,40,30],{form:'taper',angles:[sides,sides,sides,sides]}),h=C.rayPart([200,15,.2],[-1,0,0],t),part=box(9,[h.p[0],h.p[1]+.6,0],[6,6,2]),s=yard(t);
  const r=C.solvePlacement(s,part,{mode:'horizontal',contactFit:'cut',position:part.c.slice(),parentStructureId:1,hit:{p:h.p,n:h.n}});assert.equal(r.ok,true,r.error);assert.deepEqual(Array.from(r.part.c),part.c,`sides ${sides} degrees`);s.parts.push(r.part);
  for(const up of [.5,3,-4]){const x=C.rayPart([200,15+up,.2],[-1,0,0],t).p[0],to=[x,r.part.c[1]+up,0],m=C.solvePlacement(s,r.part,{position:to});assert.equal(m.ok,true,m.error);assert.deepEqual(Array.from(m.part.c),to,`sides ${sides} degrees, moved ${up} m`);}
  // asked for higher, its base is let down to a fifth of its height below the tapped point, without a jump anywhere; asked for lower, it stays
  for(const up of [-1.5,-.5,-.4,-.3,-1e-9,0,1e-9,.3,3]){const from=h.p[1]+up,move=sunk(t,box(9,[h.p[0],from+1,0],[6,6,2]),{p:h.p,n:h.n});near(from+move[1],Math.min(from,h.p[1]-.4),1e-6,`sides ${sides} degrees, base asked ${up} m above the tapped point`);}}
});
test('a part put on a wall close above a deck stays there when it is moved a little; one put on the deck goes back to the deck',()=>{
 // a wall 6 m high over the lower deck at 10 m; a part 4 m high put 2.2 m above that deck
 const b=stepped(16),s=yard(b),r=C.solvePlacement(s,box(9,[0,14.2,0],[6,6,4]),{mode:'horizontal',contactFit:'cut',position:[0,14.2,0],parentStructureId:1,hit:tap(b,[100,13,.2],[-1,0,0])});assert.equal(r.ok,true,r.error);assert.deepEqual(Array.from(r.part.c),[0,14.2,0]);s.parts.push(r.part);
 for(const to of [[0,14.2,1],[.4,14.6,0],[0,12.7,-2]]){const m=C.solvePlacement(s,r.part,{position:to});assert.equal(m.ok,true,m.error);assert.deepEqual(Array.from(m.part.c),to,String(to));}
 const d=yard(b),on=C.solvePlacement(d,box(9,[3.2,12,0],[6,6,4]),{mode:'horizontal',contactFit:'cut',position:[3.2,12,0],parentStructureId:1,hit:tap(b,[5,100,.2],[0,-1,0])});assert.equal(on.ok,true,on.error);near(on.part.c[1],12,1e-6,'on the deck');d.parts.push(on.part);
 const back=C.solvePlacement(d,on.part,{position:[2.9,14.2,0]});assert.equal(back.ok,true,back.error);near(back.part.c[1],12,1e-6,'against the wall and still on the deck');
});
test('sides of exactly 45 degrees are ground, on the left and on the right',()=>{
 const hill=box(1,[0,4,0],[30,30,8],{form:'trap',angles:[45,45,45,45]}),[l,r]=[6,-6].map(z=>sunk(hill,box(9,[4.5,8.9,z],[4,6,3]),tap(hill,[4.5,100,z],[0,-1,0]))[1]);near(l,r,1e-6,'the twins');assert.ok(l<-1,'the base reaches down the slope: '+l);
});
test('a hatch in the skin is no edge: the base comes as low beside it as without it',()=>{
 const [plain,cut]=[0,1].map(open=>{const b=box(1,[50,0,0],[100,20,20],{form:'roundloft'});if(open)b._apertures=[{b:[45,8,-3,55,12,3],open:1,axis:1}];return sunk(b,box(9,[20,10.6,0],[6,17,2]),tap(b,[20,100,.01],[0,-1,0]))[1];});assert.ok(plain<-4,plain+' m');near(cut,plain,1e-6,'with a hatch 25 m off');
});
test('a step in the body is as before: the base comes down to the lower level, however deep it is',()=>{
 for(const deep of [2,4,6.1,30]){const b=stepped(10+deep),h=tap(b,[-5,100,.2],[0,-1,0]);near(sunk(b,box(9,[-5,10+deep+3-.1,0],[12,12,6]),h)[1],.1-deep,1e-3,`a step of ${deep} m`);}
});
test('a strip of deck under the very edge of the base holds the part',()=>{
 // a taper pitched by a quarter of a degree: the base met its top along one line and was refused
 const t=box(1,[0,0,0],[20.5655,32.7917,14.9965],{form:'taper',angles:[6.4538,36.8781,6.4386,35.4094],pitch:-.2326}),h=tap(t,[4.0667,300,-11.1443],[0,-1,0]),s=yard(t),a=C.solvePlacement(s,box(9,[4.0667,h.p[1]+.68,-11.1443],[3.0934,19.082,3.3981]),{mode:'horizontal',contactFit:'cut',position:[4.0667,h.p[1]+.68,-11.1443],parentStructureId:1,hit:h});assert.equal(a.ok,true,a.error);s.parts.push(a.part);
 const b=C.solvePlacement(s,a.part,{position:[.1356,9.2586,-.6606]});assert.equal(b.ok,true,b.error);assert.equal(b.contact.connected,true);assert.ok(b.part.c[1]>9.2586-.06-3.3981*.2-.01,'no deeper than a fifth of its height: '+b.part.c[1]);
});
