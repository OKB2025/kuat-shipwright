'use strict';
// 2026-12-23: a block whose top is shifted (上面 前後・左右) by more than its own length counted up to twice its volume and mass, because its centre lies outside its sides then.
const assert=require('node:assert/strict'),path=require('node:path'),{test}=require('node:test');
const {C}=require('../scripts/update-ship-examples.cjs').loadRuntime(path.resolve(__dirname,'..'));
const near=(a,b,e,m)=>assert.ok(Math.abs(a-b)<=e,`${m}: ${a} is not ${b}`);
const box=(id,c,s,x={})=>({id,k:'struct',form:'box',c,s,yaw:0,pitch:0,roll:0,taper:0,...x});
test('a block keeps its volume when its top is shifted, however far',()=>{
 for(const form of ['box','trap','cylinder','cone','dome','wedge','chamfer'])for(const shift of [0,1,1.31,2.4,9,-9]){const p=box(1,[3,4,5],[1.3,.8,7],{form,offsetX:shift,offsetZ:shift/3}),v=C.meshVolume(C.structTriangles(p)),plain=C.meshVolume(C.structTriangles({...box(1,[3,4,5],[1.3,.8,7],{form})}));near(v,plain,2e-4*plain,`${form} shifted by ${shift} m`);}
});
