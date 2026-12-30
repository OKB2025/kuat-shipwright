// The film of the title. Each scene: {T: seconds, begin(), step(dt, t), at(t) → what D.draw takes}. All of it is worked out from t and a seeded chance, so any piece can be drawn anew.
(()=>{const V=D.V;
D.seed=n=>{let a=n>>>0;Math.random=()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};};
D.unit=(key,p,o={})=>({key,pos:p,rot:D.rot(o.yaw||0,o.pitch||0,o.roll||0),glow:o.glow??.22,hatchOpen:0,stretch:1,plume:o.plume??1,...(o.more||{})});
// the light of the drives as one soft bar each, in place of the game's row of dots
D.plumes=F=>{const out=[];for(const u of F){const a=view.fleetCache.get(u.key);if(!a||!(u.plume>0))continue;const rgb=C.engineGlowRGB(a.engine),R=u.rot,aft=[-R[0],-R[1],-R[2]];const g=a.glow||[];for(let i=0;i<g.length;i+=4){const x=g[i]-a.center[0],y=g[i+1]-a.center[1],z=g[i+2]-a.center[2],p=[0,1,2].map(k=>u.pos[k]+R[k]*x+R[k+3]*y+R[k+6]*z),s=g[i+3];
  out.push({a:p,b:V.add(p,aft,s*9*u.plume),ra:s*1.05,rb:s*.35,ka:.62*Math.min(1,u.plume),kb:0,col:rgb},{a:V.add(p,aft,s*.1),b:V.add(p,aft,s*3.4*u.plume),ra:s*.55,rb:s*.2,ka:.8*Math.min(1,u.plume),kb:0,col:[225,242,255]});}}return out;};
D.quiet=()=>{Object.assign(trial,{fx:[],puffs:[],blasts:[],shocks:[],booms:[],scraps:[],bolts:[],missiles:[],turrets:[],vbolts:[],cbolts:[],craftGhosts:[],standing:[],craftBeams:[],cord:[],ownCraft:[],foeCraft:[],foeMissiles:[],drones:[],targets:[],ground:false,landUV:null,battle:null,air0:0,ruins:null,frameMs:16,frameS:1/24,puffCut:1,t:0});};
D.fxStep=dt=>{trialFxStep(dt);trialPuffStep(dt);fxGreatStep(dt);};
D.sets=(F,bolts=[])=>{trialRenderSets();view.setBars('trialBars',[...D.plumes(F),...bolts]);};
const S=D.scenes={};
// 1 The fleet under way at dawn over a world of seas
S.dawn={T:6.5,at(t){const pl=D.planet('naboo',D.sun(177,10.5),330000),F=[],v=62*t;
 F.push(D.unit('imperial2',[v,0,0]),D.unit('imperial',[-2250+v,-210,-1500]),D.unit('imperial',[-2650+v,190,1650]),D.unit('gladiator',[-700+v,-330,1150]),D.unit('victory',[-3900+v,-120,-200]),D.unit('raider_ii',[900+v,-150,-820]),D.unit('raider_ii',[-300+v,170,820]));
 return {planet:pl,fleet:F,cam:{eye:[2130-46*t,235+13*t,1270-22*t],look:[-520+14*t,100+3*t,-60],fov:38}};}};
// 2 The ring of yards about Kuat
S.ring={T:6.5,warm:14,at(t){const s=SYSTEMS.kuat,r0=s.planet.radius*1.205,pl=D.planet('kuat',D.sun(52,17),0,{yard:1,axis:[0,0,1],P:[0,r0,0]});const F=[];
 const c={eye:[560000-17000*t,470000-7000*t,690000-17000*t],look:[-800000,-560000,20000],fov:46,far:6e6,near:300};
 return {planet:pl,fleet:F,cam:c};}};
// 3 Out from the docks: near the ring, a new destroyer goes by
S.docks={T:5.5,warm:14,at(t){const s=SYSTEMS.kuat,r0=s.planet.radius*1.205,pl=D.planet('kuat',D.sun(136,13),0,{yard:1,axis:[0,0,1],P:[0,r0+110000,130000]});const F=[],v=46*t;
 F.push(D.unit('imperial',[-300+v,-40,-300],{yaw:14}),D.unit('gladiator',[-1500+v,160,-1200],{yaw:14}),D.unit('lambda_shuttle',[620+v*1.7,52,330],{yaw:14}));
 return {planet:pl,fleet:F,cam:{eye:[1330-30*t,205-10*t,740+6*t],look:[-480+6*t,-70,-380],fov:42,far:6e6,near:2}};}};
// 4 A line of the Republic and one of the Separatists
const blue=[110,170,255],red=[255,74,52];
S.guns={T:7,pre:3.2,begin(){D.quiet();D.seed(77);const B=this.B={bolts:[],t:0,A:[],Z:[]};
  B.A=[['venator',[0,0,0]],['victory_republic',[350,-260,-1500]],['venator',[-1500,240,-2300]],['arquitens_republic',[900,170,620]]];B.Z=[['munificent',[1750,110,-900]],['munificent',[2300,-210,-2300]],['munificent',[2050,340,-2150]],['munificent',[2700,20,-300]]];
  this.big=[{at:5.35,k:1}];},
 fleet(t){const v=16*t;return [...this.B.A.map(([k,p],i)=>D.unit(k,[p[0]+v,p[1],p[2]],{yaw:-6+3*i,roll:1.5*Math.sin(t*.3+i)})),...this.B.Z.map(([k,p],i)=>D.unit(k,[p[0]-v,p[1],p[2]],{yaw:180+10-6*i}))];},
 step(dt,t){const B=this.B,F=this.fleet(t),nA=B.A.length;B.F=F;
  for(let i=0;i<F.length;i++){const own=i<nA,rate=own?5.2:6;let n=rate*dt*(.4+1.2*Math.max(0,Math.sin(t*2.1+i*1.7)));while(Math.random()<n){n--;const u=F[i],foes=own?F.slice(nA):F.slice(0,nA),e=foes[Math.floor(Math.pow(Math.random(),1.6)*foes.length)],a=view.fleetCache.get(u.key),L=a.length,R=u.rot;
    const T=(a.turrets||[]).filter(q=>q.pivot),q=T.length?T[Math.floor(Math.random()*T.length)].pivot:[L*.6,60,0],x=q[0]-a.center[0],y=q[1]-a.center[1]+6,z=q[2]-a.center[2],p=[0,1,2].map(k=>u.pos[k]+R[k]*x+R[k+3]*y+R[k+6]*z);
    const EL=view.fleetCache.get(e.key).length,to=[e.pos[0]+(Math.random()-.5)*EL*.7,e.pos[1]+(Math.random()-.4)*110,e.pos[2]+(Math.random()-.5)*150],hit=Math.random()<.72;if(!hit){to[1]+=(Math.random()-.5)*900;to[2]+=(Math.random()-.5)*900;}
    const d=V.sub(to,p),l=V.len(d),sp=5200;for(const o of[-7,7])B.bolts.push({p:V.add(p,[R[6],R[7],R[8]],o),d:V.mul(d,1/l),l:hit?l-70:l*1.9,s:0,sp,col:own?blue:red,hit:hit&&o>0});
    trial.fx.push({pos:V.add(trial.P,p),vel:[0,0,0],life:.12,max:.12,size:70,col:own?[190,215,255]:[255,190,160]});}}
  for(const b of B.bolts){b.s+=b.sp*dt;if(b.s>=b.l){b.dead=1;if(b.hit){const at=V.add(trial.P,V.add(b.p,b.d,b.l));fxBlast(at,[0,0,0],45+60*Math.random(),{small:true});(trial.shocks||(trial.shocks=[])).push({kind:0,pos:at,vel:[0,0,0],t:0,T:.2,R:120,seed:Math.random()});}}}
  B.bolts=B.bolts.filter(b=>!b.dead);
  for(const g of this.big)if(t>=g.at&&t-dt<g.at){const e=F[nA+2];fxGreat(V.add(trial.P,e.pos),[0,0,0],900,{chain:14,flash:1.2,spread:.45});trial.shocks=trial.shocks.filter(q=>q.kind!==2);this.gone=t;}
  D.fxStep(dt);},
 at(t){const pl=D.planet('geonosis',D.sun(-128,13),300000);const B=this.B,F=(B.F||this.fleet(t));const bars=B.bolts.map(b=>{const h=V.add(b.p,b.d,b.s),q=V.add(b.p,b.d,Math.max(0,b.s-210));return {a:h,b:q,ra:9,rb:6,ka:1,kb:.75,col:b.col};});
  const E=this.gone!=null?t-this.gone:-1,fl=E>.35?F.filter((_,i)=>i!==B.A.length+2):F;
  return {planet:pl,fleet:fl,bolts:bars,blast:fxBlastLight(),cam:{eye:[-1080+58*t,360-13*t,1040-26*t],look:[1130,20+4*t,-760],fov:42}};}};
// 5 Down through the evening air
S.landing={T:6.5,warm:6,at(t){const key='tatooine',sun=D.sun(196,5.5),G=D.air(key,2100-14*t,sun,[42000+70*t,18000]),F=[],v=22*t;
 F.push(D.unit('acclamator',[0+v,40,0],{yaw:8,pitch:-2.5,glow:.12,plume:.5}),D.unit('acclamator',[-2600+v,420,-2900],{yaw:8,pitch:-2,glow:.12,plume:.5}),D.unit('acclamator',[-5200+v,900,1500],{yaw:8,pitch:-2,glow:.12,plume:.5}));
 for(let i=0;i<9;i++){const w=i%3,r=Math.floor(i/3);F.push(D.unit('laat_i_gunship',[560+w*-52-r*150+62*t,-130-w*7+r*16-3*t+3*Math.sin(t*.9+i),470+(w-1)*46+r*86],{yaw:10,pitch:-5,roll:3*Math.sin(t*.6+i),glow:.2,plume:.6}));}
 return {planet:{center:V.mul(G.P,-1),radius:G.R,sun,kind:G.kind,axis:G.axis,ring:null,yard:0,look:null},fleet:F,opt:{ground:G},cam:{eye:[960+12*t,-60-7*t,830-10*t],look:[-60+16*t,10,-40],fov:40,far:4e5,near:2}};}};
// 6 The New Republic: fighters go by, the cruisers behind them, the sun over the edge of a green moon
S.wings={T:6,at(t){const pl=D.planet('endor',D.sun(166,13),95000),F=[],v=26*t;F.push(D.unit('mc70',[v,0,0],{yaw:4}),D.unit('nebulon_b',[-900+v,-190,700],{yaw:4}),D.unit('mc70',[-2500+v,260,-1700],{yaw:4}),D.unit('nebulon_b',[-1500+v,-160,-1500],{yaw:4}));
 for(let i=0;i<5;i++){const k=Math.abs(i-2),z=(i-2)*30;F.push(D.unit('x_wing_remodel',[1212-k*13+21*t+.8*Math.sin(t*.8+i),47+k*2.5+.7*Math.sin(t*1.1+i*2),722+z*.5],{yaw:3,roll:5*Math.sin(t*.7+i*1.3),glow:.3,plume:1.1,more:{foils:Object.fromEntries((view.fleetCache.get('x_wing_remodel')?.foils||[]).map(f=>[f.id,1]))}}));}
 return {planet:pl,fleet:F,cam:{eye:[1395+3*t,56+2*t,772-3*t],look:[-300,-70+3*t,-60],fov:38}};}};
D.air=(key,h,sun,uv,o={})=>{const s=SYSTEMS[key],R=s.planet.radius,P=[0,R+h,0];trial.sysKey=key;trial.P=P;return {P,R,sun,star:null,twins:null,kind:s.planet.kind,a:[1,0,0],b:[0,0,1],uv,air:o.air??1,now:0,axis:s.planet.axis,yard:0,land:null};};
// run a scene to t (a scene with steps goes through all that came before) and draw it
D.fps=24;D.to=(name,t)=>{const s=S[name];if(D.cur!==name||D.tt>t+1e-6||D.tt==null){D.cur=name;D.quiet();s.gone=null;s.begin?.();D.tt=-(s.pre||0);const o=s.at(0);for(let i=0;i<(s.warm||0);i++)D.draw(0,o);}
 const dt=1/D.fps;if(s.step)while(D.tt<t-1e-6){D.tt+=dt;s.step(dt,D.tt);}else D.tt=t;const o=s.at(t);D.camera(o.cam);trial.t=t;D.sets(o.fleet,o.bolts||[]);return D.draw(t,o);};
})();'film'
