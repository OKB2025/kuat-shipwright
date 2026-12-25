// 2026-12-24 (user「実際にこうやって動かされるAT-ATとできるように各パーツを実装して」「武装は上のレーザーと下のレーザーで別に撃て、この映像と同様の撃ち方、動き方が出来る別パーツ。もしくは砲旋回用の
// パーツを作って」「武装を選んで射撃できる仕組みも作って」): a small walking vehicle of ordinary parts for the tests of joints, gun mounts, the walk and the choice of weapon. No player's design is read
// for them. Its measures are round, so that a test can work out by hand where a part goes: hips 4.9 m up at x 6.6 and 1.4, the knee 2 m below the hip, the ankle 2.15 m below the knee, the sole .75 m
// below the ankle, feet at z ±2.2; a head on a mount of its own at x 8.15 with the seat, a pair of heavy guns that recoil below it and a pair of light ones on the second trigger at its sides, each gun on
// a mount of its own. groups: what a joint moves is said by the edit group they share, or (false) by its list (motion.members).
function smallWalker(C,{groups=true}={}){
 const s=C.newShip({...C.HULLS.block,L:8,W:3,H:2.4},'小さな歩行車','vehicle');s.zoning='parts';s.zoningVersion=1;C.ensurePrimaryHull(s,{newDesign:true}).c=[4,5.2,0];let id=s.nextId;
 const round=(k,c,size,n,more={})=>{s.parts.push({id:id++,k,c,s:size,form:'cylinder',taper:0,exterior:true,surfaceNormal:n,...more});return id-1;},room=(k,c,d)=>{s.parts.push({id:id++,k,c,d,room:[d,d,d]});return id-1;};
 const box=(c,[x,y,z])=>{s.parts.push({id:id++,k:'struct',c,s:[x,z,y]/* length, width, height */,form:'box',taper:0,exterior:true});return id-1;};
 room('chargeStore',[3,5.2,0],1);(s.zoneContents||(s.zoneContents={}))[50000000+room('cargo',[5.4,5.2,0],.8)]={gas:1};room('firecontrol',[4.4,5.2,0],.3);room('hdis',[1.6,5.2,0],.8);const seat=room('cockpit',[9.3,5.4,0],1.2);
 // Front starboard, front port, hind starboard, hind port.
 const legs=[[6.6,1],[6.6,-1],[1.4,1],[1.4,-1]].map(([x,z])=>{const n=[0,0,z],hip=round('actuator',[x,4.9,z*1.75],[1.2,1.2,.5],n),thigh=box([x,3.9,z*2.2],[.6,2.2,.4]),knee=round('actuator',[x,2.9,z*2.6],[.9,.9,.4],n),shin=box([x,1.9,z*2.2],[.5,2.2,.4]),ankle=round('actuator',[x,.75,z*2.2],[.6,.6,.45],n),foot=box([x,.25,z*2.2],[1.3,.5,1.3]);return {hip,thigh,knee,shin,ankle,foot};});
 const neck=round('traverse',[8.15,5.4,0],[1.4,1.4,.3],[1,0,0]),head=box([9.3,5.4,0],[2,1.6,1.8]),chin=[1,-1].map(z=>round('traverse',[9.6,4.5,z*.5],[.4,.4,.25],[0,-1,0])),cheek=[1,-1].map(z=>round('traverse',[9.4,5.4,z],[.4,.4,.2],[0,0,z]));
 const gun=(p,n,barrelM,boreM,fire)=>{s.fits.push({id:id++,k:'claser',p,a:n[1]<0?3:2,ped:0,base:0,low:0,slope:0,n,boreM,barrelM,rateHz:2,localMount:true,frameForward:[1,0,0],fire});return id-1;};
 const low=[1,-1].map(z=>gun([9.8,4.375,z*.5],[0,-1,0],2.6,.24,{hz:1.7,recoil:true,color:'red'})),up=[1,-1].map(z=>gun([9.5,5.4,z],[0,1,0],1.4,.05,{group:2,together:true,color:'red'})),part=i=>s.parts.find(p=>p.id===i),fit=i=>s.fits.find(f=>f.id===i);
 for(const [a,b]of [low,up]){fit(a).tw=b;fit(b).tw=a;}
 const own=(m,parts,fits,range={})=>{part(m).motion={...range,members:{parts,fits}};};own(neck,[head,seat,...chin,...cheek],[],{left:40,right:40,up:15,down:15});chin.forEach((m,i)=>own(m,[],[low[i]],{left:20,right:20,up:15,down:20}));cheek.forEach((m,i)=>own(m,[],[up[i]],{left:15,right:15,up:35,down:20}));
 const turns=legs.flatMap(l=>[[l.hip,l.thigh],[l.knee,l.shin],[l.ankle,l.foot]]);if(groups)s.groups=turns.map(parts=>({id:id++,parts,fits:[],groups:[]}));else for(const [joint,moved]of turns)own(joint,[moved],[]);
 s.nextId=id;return {s,legs,neck,head,seat,chin,cheek,low,up,part,fit};
}
// As a design stands once it is opened: its guns seated and its rooms worked out.
function settled(C,s){C.remount(s,{keepFitPose:true});C.syncCompartments(s);return s;}
module.exports={smallWalker,settled};
