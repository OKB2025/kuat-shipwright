// The hologram of one ship over its projector, by the game's own Renderer.drawHolo: one full turn of the light, a turn of the ship. On black: the page lays it on with a screen blend.
(()=>{const H=window.H={};
// (from: a design file still on its way into the examples, as served, gzipped or not)
H.open=async (key,from)=>{H.key=key;if(from){const r=await fetch(from),b=await(/\.gz$/.test(from)?new Response(r.body.pipeThrough(new DecompressionStream('gzip'))):r).text();setShip(JSON.parse(b));}else await __yard.openExample(key);for(let i=0;i<2400&&!(ship&&ship._geoProxy&&view.holoBox?.());i++)await new Promise(r=>setTimeout(r,100));return !!view.holoBox();};
H.wide={victory:1.16};/* its sensor wings reach past the picture as they swing by */
H.black=()=>{if(view._ksBlack)return;const f=view.drawHolo;view._ksBlack=true;view.drawHolo=function(m,o){const g=this.gl;g.bindFramebuffer(g.FRAMEBUFFER,null);g.clearColor(0,0,0,1);g.clear(g.COLOR_BUFFER_BIT);return f.call(this,m,o);};};
H.stop=()=>{window.requestAnimationFrame=()=>0;};
H.draw=(t,T,W,Hh,S)=>{if(view.canvas.width!==W*S||view.canvas.height!==Hh*S||!view._captureSize){view._captureSize={width:W*S,height:Hh*S};view.resize();}
 H.black();const X=view.holoBox(),c=view.cam;c.frame=null;c.ortho=false;c.fov=.72;c.ph=1.24;c.th=.72+t/T*2*Math.PI;c.near=c.far=undefined;const tt=Math.tan(c.fov/2),asp=W/Hh,top=X.b[4],low=X.y-X.rim,h=top-low,half=Math.max(X.A*X.table,(X.b[3]-X.b[0])/2)*1.04*(H.wide[H.key]||1),w=asp*tt*.97;
 const d=Math.max(half*Math.sqrt(1+1/(w*w)),(h*.97+2*X.A*X.table*.34)/2/(.97*tt)+half*.5);c.r=d;c.target=[X.x,(top+low)/2,X.z];c.shift=null;
 return view.draw({mode:'solid',clip:null,paint:ship.paint,lights:C.hullLights(ship),engineGlow:ship.engineGlow,hullLength:ship.hull.L,reference:ship.reference,hidden:null,meshScale:null,holo:{t,still:false},noStars:true});};
return 'holo';})()
