// 2026-12-31 (user 「3隻とも直す」): the launch mouths of the Home One, the two Liberty types and the MC90 stand where the ships of the films have them (docs/mon-cal-launch-mouths-2026-12-31.md).
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v));
const design=k=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',k,'design.json.gz')))),stats=k=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',k,'prepared.json.gz')))).displayStats;
const mouths=d=>d.hatches.map(h=>({face:h.face,x:(h.a[0]+h.b[0])/2,z:(h.a[2]+h.b[2])/2,L:Math.hypot(...h.a.map((v,i)=>v-h.b[i])),w:h.w,bay:h.bay}));

test('Home One: one mouth amidships to starboard, two smaller ones to port, none in the belly',()=>{
 const m=mouths(design('mc80home')),of=f=>m.filter(q=>q.face===f);assert.equal(m.length,3);assert.equal(of('stbd').length,1);assert.equal(of('port').length,2);
 for(const q of m)assert.ok(q.x>.3*1300&&q.x<.6*1300,'amidships '+q.x);const s=of('stbd')[0];assert.ok(Math.abs(s.L-.035*1300)<2,'width .035 of the length');for(const q of of('port'))assert.ok(q.L*q.w<s.L*s.w);
});
test('Liberty: the belly mouth stays, small ones are in the bow; MC90: its mouth is on the port side of the belly',()=>{
 for(const k of ['mc80_liberty_winged','mc80_liberty_wingless']){const m=mouths(design(k)),bow=m.filter(q=>q.x>.8*1198);assert.equal(m.length,4,k);assert.equal(bow.length,3,k);assert.deepEqual(bow.map(q=>q.face).sort(),['port','port','stbd'],k);assert.ok(Math.min(...bow.map(q=>q.L))>=11.8&&Math.min(...bow.map(q=>q.L))<16,'the smallest is just wide enough for a fighter');assert.ok(m.some(q=>q.face==='bottom'&&q.z>0),k);}
 const m=mouths(design('mc90'));assert.equal(m.length,1);assert.equal(m[0].face,'bottom');assert.ok(m[0].z+m[0].w/2<0,'wholly to port');
});
test('every craft planned is embarked and can go out, no gun lost its seat, and the hatches are cut through to their decks',()=>{
 for(const k of ['mc80home','mc80_liberty_winged','mc80_liberty_wingless','mc90']){const S=stats(k),a=S.plannedAviation;assert.equal(a.deployableCount,a.requestedCount,k);assert.ok((S.warnings||[]).every(w=>!/取り付け面|発着口/.test(w.text||w)),k+JSON.stringify(S.warnings));
  const d=design(k),hull=d.parts.find(p=>p.id===1);for(const h of d.hatches){const bay=d.parts.find(p=>p.id===h.bay),cut=hull.hullData.hatches.find(q=>q.id===h.hullHatch).cut,ax=h.n.map(Math.abs).indexOf(Math.max(...h.n.map(Math.abs))),sg=Math.sign(h.n[ax]),org=[hull.c[0]-hull.s[0]/2,hull.c[1]-hull.s[2]/2,hull.c[2]],half=[bay.room[0],bay.room[2],bay.room[1]][ax]/2,inner=(sg>0?cut[ax]:cut[ax+3])+org[ax];assert.ok(sg*inner<=sg*bay.c[ax]+half+1e-6,`${k} ${h.id}: the cut ends short of the deck`);}}
});
test('in a battle all of Home One\'s craft are out within three quarters of a minute',()=>{
 const key=k=>R.exampleCraftKeys[k],d=J(data.designs.mc80home),e=J(data.designs.gr75);d.key='A';e.key='B';const air=[['x_wing_remodel',48],['a_wing_remodel',36],['a_sf_01_b_wing',24],['btl_a4',12],['u_wing',2]].map(([k,n],i)=>({craft:key(k),n,wingNo:i+1}));
 const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[d,e],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'A',air}],[{design:'B',air:[]}]]}),u=[...w.units.values()].find(u=>u.side===0),t=[...w.units.values()].find(u=>u.side===1);t.sys=u.sys;w.groups.get(t.group).sys=u.sys;t.pos=C.add(u.pos,[80000,0,30000]);R.orderGroup(w,t.group,{type:'hold'});R.orderGroup(w,u.group,{type:'hold'});u.p={...u.p,airCtl:999};
 const S=[...w.squads.values()].filter(s=>s.home===u.id);for(const g of w.wings.values())R.orderWing(w,g.id,{type:'auto'});const t0=w.time;while(!S.every(s=>s.state==='out'&&!s.ops)&&w.time-t0<60)R.tick(w,.25);assert.ok(w.time-t0<=45,'out after '+(w.time-t0)+' s');
});
