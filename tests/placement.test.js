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
