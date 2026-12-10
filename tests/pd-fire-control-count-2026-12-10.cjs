// 2026-12-10 (user「管制非管制の砲に点防御は数えないで」): the point defence is counted neither among the directed guns nor among the guns
// fired by eye. Core assignFireControl already left it out of the count; the trial (app.js trialFireControlState) marked it directed, so the
// Dreadnought's 20 point-defence turrets stood among its "40 directed guns". The trial now gives a point-defence turret no mark at all, and keeps
// the ion and manual-fire switches of every gun outside the count.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),cut=name=>{const i=app.indexOf('function '+name+'(');assert.ok(i>=0,name);const j=app.indexOf('\nfunction ',i+1);return app.slice(i,j);};
const trialContext=(p,u)=>{const X=vm.createContext({C,u,trial:{p,craft:false}});vm.runInContext(cut('trialFireControlState')+'\n'+cut('trialFireControlRefresh')+'\nfunction trialSystemsUnit(){return u;}',X);return (t,spec)=>vm.runInContext('trialFireControlState',X)(t,spec,false);};

test('the Dreadnought\'s trial marks its 20 guns, not its 20 point-defence turrets',()=>{
 const ship=require(path.join(root,'tests/helpers/user-dreadnought.cjs')).ship(C),S=C.computeStats(ship),p=C.fleetProfile(S,'dn',ship),state=trialContext(p,{p});
 const guns=ship.fits.filter(f=>{const d=C.FITS[f.k];return d&&((d.tt||0)>0||(d.aa||0)>0||(d.ion||0)>0)&&!(d.msl>0);});
 let directed=0,eye=0,none=0;for(const f of guns){const fc=state({id:f.id,k:f.k},C.FITS[f.k]);if(!('controlled' in fc))none++;else if(fc.controlled)directed++;else eye++;
  if(C.weaponRoles(C.FITS[f.k]).pointDefense){assert.ok(!('controlled' in fc),f.k+': point defence has no mark');assert.equal(fc.eyeM,undefined,'and no sight limit');}}
 assert.equal(none,20,'the 20 point-defence turrets are outside the count');assert.equal(directed+eye,20,'the 6 single and 14 quadruple guns are counted');
});

test('a mount outside the count (point defence, launcher) keeps its switches but has no mark',()=>{
 const p={name:'fixture',modules:[{k:'weapon',pd:true}],surface:{mounts:[{id:'pd1',module:0,pd:true,controlled:null},{id:'l1',module:1,controlled:null,manualFire:true},{id:'g1',module:2,controlled:true}]}},u={p,mods:[1,1,1]};
 const state=trialContext(p,u);const ion={ion:5,aa:0,tt:0};
 const a=state({id:'pd1'},{tt:1}),b=state({id:'l1'},ion);assert.ok(!('controlled' in a));assert.ok(!('controlled' in b));
 assert.equal(b.ionOnly,true,'the ion switch stays');assert.equal(b.ionAny,true);assert.equal(b.manualFire,true,'the manual-fire switch stays');
 const pdSpec=Object.values(C.FITS).find(d=>C.weaponRoles(d).pointDefense);assert.ok(pdSpec,'a point-defence fit exists');assert.ok(!('controlled' in state({id:'g1'},pdSpec)),'a point-defence fit is outside the count even on a counted mount');
});

test('the trial\'s re-marking leaves a point-defence turret unmarked and its reach as it was',()=>{
 const pdKey=Object.keys(C.FITS).find(k=>C.weaponRoles(C.FITS[k]).pointDefense),gunKey=Object.keys(C.FITS).find(k=>{const d=C.FITS[k];return (d.tt||0)>0&&!C.weaponRoles(d).pointDefense&&!(d.ion>0)&&!(d.msl>0);});
 const p={name:'fixture',modules:[],surface:{mounts:[]}},u={p,mods:[]},X=vm.createContext({C,u,trial:null});vm.runInContext(cut('trialFireControlState')+'\n'+cut('trialFireControlRefresh')+'\nfunction trialSystemsUnit(){return u;}',X);
 const pd={id:'a',k:pdKey,reach0:3000,reach:3000},gun={id:'b',k:gunKey,reach0:5000,reach:5000};X.trial={p,craft:false,turrets:[pd,gun]};vm.runInContext('trialFireControlRefresh()',X);
 assert.ok(!('controlled' in pd),'point defence unmarked');assert.equal(pd.reach,3000);assert.equal(pd.eyeM,undefined);assert.equal(gun.controlled,true,'a gun is still marked');
});
