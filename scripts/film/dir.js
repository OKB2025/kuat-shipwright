// The director: scenes drawn by the game's own renderer, one picture at a time. World: the planet's middle at 0; the picture's middle at trial.P.
window.__dir=String.raw`(()=>{
const D=window.D={};D.S=1;
D.begin=()=>{window.requestAnimationFrame=()=>0;document.querySelectorAll('body>*').forEach(e=>{if(!e.contains(view.canvas))e.style.display='none';});trial.fx=[];trial.puffs=[];trial.blasts=[];trial.bolts=[];trial.missiles=[];trial.turrets=[];trial.battle=null;trial.sysKey='coruscant';view.fx={bloom:true,sun:true,blur:false};trial.frameMs=16;};
const V=D.V={add:(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],sub:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],mul:(a,k)=>[a[0]*k,a[1]*k,a[2]*k],dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],len:a=>Math.hypot(...a),norm:a=>{const l=Math.hypot(...a)||1;return a.map(v=>v/l);},mix:(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t)};
D.ease=t=>t*t*(3-2*t);D.smooth=(a,b,t)=>D.ease(Math.max(0,Math.min(1,(t-a)/(b-a))));
D.sun=(az,el)=>{az*=Math.PI/180;el*=Math.PI/180;return [Math.cos(el)*Math.cos(az),Math.sin(el),Math.cos(el)*Math.sin(az)];};
// rot for a ship: bow direction (yaw degrees from +x toward +z), pitch up, roll to starboard
D.rot=(yaw=0,pitch=0,roll=0)=>{const r=Math.PI/180,y=yaw*r,p=pitch*r,q=roll*r,f=[Math.cos(p)*Math.cos(y),Math.sin(p),Math.cos(p)*Math.sin(y)];let s=V.norm(V.cross(f,[0,1,0])),u=V.cross(s,f);const u2=V.add(V.mul(u,Math.cos(q)),s,Math.sin(q)),s2=V.cross(f,u2);return [...f,...u2,...s2];};
D.camera=({eye,look,fov=30,up=[0,1,0],roll=0,near,far})=>{const c=view.cam,f=V.norm(V.sub(look,eye));let s=V.norm(V.cross(f,up)),u=V.cross(s,f);if(roll){const q=roll*Math.PI/180;u=V.add(V.mul(u,Math.cos(q)),s,Math.sin(q));s=V.cross(f,u);}
 const F=[...V.mul(f,-1),...u,...V.cross(V.mul(f,-1),u)];c.frame=F;c.th=0;c.ph=Math.PI/2;c.r=V.len(V.sub(look,eye));c.target=[...look];c.fov=fov*Math.PI/180;c.ortho=false;c.shift=null;c.near=near||Math.max(1,c.r*.004);c.far=far||4e5;};
D.size=(w,h)=>{view._captureSize={width:w,height:h};view.resize();};
D.planet=(key,sun,alt,o={})=>{const s=SYSTEMS[key];trial.sysKey=key;trial.P=[0,s.planet.radius+alt,0];if(o.P)trial.P=o.P;return {center:V.mul(trial.P,-1),radius:s.planet.radius,sun,kind:s.planet.kind,axis:o.axis||s.planet.axis,ring:s.planet.ring,yard:o.yard?trialYardR(s):0,look:s.planet.look||null,world:s.planet.world??null,...(o.turn?{turn:o.turn}:{}),star:s.star?{dir:sun,ang:s.star.ang,color:s.star.color}:null,twins:o.twins?s.twins:null};};
// a: {n: seconds, set(t) -> {cam, fleet, planet, bodies, blast …}}
D.draw=(t,o)=>{D.camera(o.cam);view._captureTime=o.time??t;const ok=view.draw({mode:'trial',lod:false,hyper:null,noDust:true,sky:{dir:o.streak||[1,0,0],s:0,k:1,stars:.75},motion:null,blast:o.blast||null,...o.opt,fleet:o.fleet,planet:o.planet||null,bodies:o.bodies||null});return ok;};
D.png=(q=.95)=>{const c=document.createElement('canvas');c.width=view.canvas.width/D.S;c.height=view.canvas.height/D.S;const g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(view.canvas,0,0,c.width,c.height);return c.toDataURL('image/jpeg',q);};
return 'ok';})()`;
