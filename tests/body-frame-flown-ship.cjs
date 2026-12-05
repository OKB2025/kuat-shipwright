'use strict';
// X-2 (judgment audit 2026-12-04, fixed 2026-12-05): the flown ship's docks, hangar mouths, shield shell and the side a shot
// strikes are judged in its full rotation (the axes the trial passes each step, swFrame), a craft's in its 3D attitude (u.att, as
// G-4), a ship in the fleet battle by its yaw as before. They were turned by the yaw alone, so a pitched or rolled flown ship's
// shell, docked craft and mouths stayed level (the trial's own shell test, spaceInShell, used the full rotation).
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const near=(a,b,tol=1e-9,m='')=>assert.ok(a.length===b.length&&a.every((v,i)=>Math.abs(v-b[i])<=tol),m+' '+JSON.stringify(a)+' vs '+JSON.stringify(b));
const old={toWorld:(h,v)=>{const c=Math.cos(h.yaw||0),s=Math.sin(h.yaw||0);return [h.pos[0]+v[0]*c-v[2]*s,h.pos[1]+v[1],h.pos[2]+v[0]*s+v[2]*c];},
 toLocal:(h,w)=>{const c=Math.cos(h.yaw||0),s=Math.sin(h.yaw||0),d=[w[0]-h.pos[0],w[1]-h.pos[1],w[2]-h.pos[2]];return [d[0]*c+d[2]*s,d[1],-d[0]*s+d[2]*c];}};
const p={len:300,height:60,width:120};
test('a ship in the fleet battle (yaw alone) is turned as before',()=>{
 for(const yaw of [0,.7,-2.4]){const h={pos:[100,-20,40],yaw,p};for(const v of [[10,0,0],[3,-4,5],[-120,30,7]]){near(C.dockLocalToWorld(h,v),old.toWorld(h,v),1e-9,'to world');near(C.dockWorldToLocal(h,v),old.toLocal(h,v),1e-9,'to local');}}
});
test('the flown ship pitched nose-up: its frame, its shell and its mouths turn with it',()=>{
 // Nose straight up: forward = +y, up = -x, starboard = forward × up = +z. The trial passes these as swFrame.axes.
 const f=[0,1,0],up=[-1,0,0],z=[0,0,1],h={pos:[0,0,0],yaw:Math.PI/2*0,manual:true,swFrame:{origin:[0,0,0],axes:[f,up,z]},p,shield:1};
 near(C.dockLocalToWorld(h,[10,0,0]),[0,10,0],1e-9,'ten metres ahead is ten metres up');near(C.dockWorldToLocal(h,[0,10,0]),[10,0,0],1e-9,'and back');
 near(C.bodyToWorld(h,[0,0,1]),[0,0,1],1e-9,'starboard stays');
 const s=C.shieldShellSemi(p),ahead=[0,s[0]*.95,0],level=[s[0]*.95,0,0];
 assert.equal(C.shieldShellInside(h,ahead),true,'a point just inside the bow of the shell, which now points up');
 assert.equal(C.shieldShellInside(h,level),false,'the level point at the same distance is outside: there the shell is its height ('+s[1].toFixed(1)+' m) across');
 // Without the manual mark (a ship of the fleet battle) the same unit is turned by its yaw alone, as before.
 const fleet={...h,manual:false};assert.equal(C.shieldShellInside(fleet,level),true);assert.equal(C.shieldShellInside(fleet,ahead),false);
});
test('a craft in its 3D attitude: a climbing craft\'s frame climbs',()=>{
 const a=Math.PI/4,k={pos:[5,5,5],yaw:0,att:{f:[Math.cos(a),Math.sin(a),0],up:[-Math.sin(a),Math.cos(a),0]},p:{len:12,height:3,width:11}};
 near(C.dockLocalToWorld(k,[10,0,0]),[5+10*Math.cos(a),5+10*Math.sin(a),5],1e-9);near(C.worldToBody(k,[Math.cos(a),Math.sin(a),0]),[1,0,0],1e-9);
});
test('the sources: docks, the hatch exit, the section struck, the module positions and the ion area read the unit\'s own frame',()=>{
 const src=fs.readFileSync(path.join(root,'js/core.js'),'utf8');
 assert.ok(/function dockLocalToWorld\(host,v\)\{return add\(host\.pos,bodyToWorld\(host,v\)\);\}/.test(src));
 assert.ok(/out=bodyToWorld\(home,m\.n\)/.test(src),'the fleet battle\'s hatch exit');
 assert.ok(/\[v0,v1,v2\]=worldToBody\(t,d\)/.test(src),'the section struck');
 assert.ok(/function modWorld\(t,m\)\{[^}]*bodyToWorld\(t,\[lx,ly,lz\]\)/.test(src),'module positions');
 assert.ok(/function ionArea\(t,dir\)\{const b=worldToBody\(t,dir\)/.test(src),'the ion area');
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');assert.ok(/out=C\.bodyToWorld\(me,m\.n\)/.test(app),'the trial\'s own wing exit');
});
