import test from 'node:test';
import assert from 'node:assert/strict';
import {fingerCenter,placementPoint} from '../src/placement.mjs';
test('missing finger never switches the control point to the wrist',()=>{
 const p=[{x:50,y:10},{x:1,y:3},{x:2,y:4},{x:3,y:5}];
 assert.deepEqual(fingerCenter(p,[1,2,3],Boolean),{x:2,y:4});
 p.pop();assert.equal(fingerCenter(p,[1,2,3],Boolean),null);
});
test('steady point absorbs noise, quick movement passes immediately',()=>{
 const step=placementPoint();step(100,200,0);
 for(let i=1;i<25;i++)assert.deepEqual(step(100+(i%2?4:-4),200,i*33),{x:100,y:200});
 assert.deepEqual(step(155,170,900),{x:155,y:170});
});
test('a deliberate small adjustment is retained',()=>{
 const step=placementPoint();step(10,20,0);step(14,20,33);
 assert.deepEqual(step(14,20,135),{x:14,y:20});
});

import {partialCenter} from '../src/placement.mjs';
test('partial tracking requires two agreeing tips and a recent complete reference',()=>{
 const base=[{x:.2,y:.2},{x:.3,y:.3},{x:.4,y:.4}];
 const next=[{x:.25,y:.25},null,{x:.45,y:.45}];
 const read=t=>partialCenter(base,next,[0,1,2],Boolean,t,1000,650);
 assert.ok(Math.abs(read(80).x-.35)<1e-8);
 assert.equal(read(181),null);
 next[2].x=.6;assert.equal(read(50),null);
 next[2]=null;assert.equal(read(40),null);
});

import {createPlacementFilter,precisionFilter} from '../src/placement.mjs';
test('adaptive hands are the placement default and the slider changes their response',()=>{
 assert.equal(precisionFilter,'adaptive');
 const step=r=>{const f=createPlacementFilter();f(0,0,0);return f(40,0,33,r).x};
 assert.ok(step(.1)<step(.85));
});
for(const mode of ['adaptive','kalman'])test(mode+' attenuates noise, settles on a fine correction and resets after loss',()=>{
 for(const fps of [15,30,60]){
   const f=createPlacementFilter(mode);
   let p;
   for(let i=0;i<fps*2;i++){
     p=f(100+(i%2?4:-4),50,i*1000/fps);
     if(i>=fps)assert.ok(Math.abs(p.x-100)<3);
   }
   for(let i=0;i<fps*2;i++)p=f(103,50,2000+i*1000/fps);
   assert.ok(Math.abs(p.x-103)<.05);
   assert.deepEqual(f(210,120,4500),{x:210,y:120});
 }
});
