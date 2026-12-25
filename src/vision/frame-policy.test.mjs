import test from 'node:test';
import assert from 'node:assert/strict';
import {createFramePolicy,cameraMap} from './frame-policy.js';
test('iPad clock, duplicates, gaps and polling fallback',()=>{
 const p=createFramePolicy(true),v={currentTime:0};
 for(let i=362;i<=661;i++){
   const meta={mediaTime:0,presentedFrames:i};
   assert.ok(p.fresh(v,meta));assert.ok(!p.fresh(v,meta));
 }
 assert.ok(p.fresh(v,{presentedFrames:700}));assert.ok(p.fresh(v,{}));
 const fallback=createFramePolicy(false);
 assert.ok(fallback.fresh(v));assert.ok(!fallback.fresh(v));
});
test('rate ceiling tolerates camera jitter and recovers from sustained pressure',()=>{
 const p=createFramePolicy(true,true);
 for(let i=0;i<300;i++)assert.ok(p.due(i*1000/30+(i%2),30));
 let hz;
 for(let i=0;i<10;i++)hz=p.observe(45,30);
 assert.equal(hz,25);
 for(let i=0;i<45;i++)hz=p.observe(15,30);
 assert.equal(hz,30);
 assert.ok(p.due(20000,30));assert.ok(!p.due(20001,30));
});
test('mirrored overlay agrees with world for landscape and portrait',()=>{
 for(const [w,h] of [[640,360],[480,640],[640,480]]){
  const m=cameraMap(w,h,1000,650);
  for(const x of [0,.25,.5,1]){
   const p=m.point({x,y:.5});
   assert.ok(Math.abs(p.x-(1000-m.x-x*m.w))<1e-6);
   assert.equal(p.y,325);
  }
 }
});