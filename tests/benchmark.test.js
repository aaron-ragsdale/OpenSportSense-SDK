import test from 'node:test';
import assert from 'node:assert/strict';
import {wrists,scoreTrace} from '../src/vision/benchmark.js';
import {createTracker,detector,modelNames} from '../src/vision/index.js';

test('wrist extraction preserves image coordinates, drops weak and invalid detections',()=>{
 const pose=[];pose[15]={x:.2,y:.3,visibility:.6};pose[16]={x:.4,y:.4,visibility:.45};
 assert.deepEqual(wrists([pose]),{left:{x:.2,y:.3,score:.6},right:null});
 pose[15].x=NaN;assert.equal(wrists([pose]).left,null);
});
test('timings exclude first inference and jitter excludes gaps and reach segment',()=>{
 const trace=[0,1,2,3,null,null,12,15,null].map((x,i)=>({left:x===null?null:{x:x/640,y:.5},right:null,ms:i?10:900,at:i*100}));
 const r=scoreTrace(trace,400);
 assert.equal(r.p95Ms,10);
 assert(Math.abs(r.left.jitterPx-1)<1e-9);assert.equal(r.left.stillPairs,3);
 assert.equal(r.left.losses,2);assert.equal(r.left.longestRecoveryMs,200);
 assert.equal(r.left.unrecovered,true);assert.equal(r.right.visible,0);
 assert.equal(r.right.jitterPx,null);assert.equal(r.right.longestRecoveryMs,null);
});
test('review labels report position error and opposite-side matches',()=>{
 const labels={0:{left:{x:0,y:.5},right:{x:1,y:.5}}};
 const {left,right}=scoreTrace([{left:labels[0].right,right:null,at:0,ms:10}],0,labels);
 assert.equal(left.meanErrorPx,640);assert.equal(left.closerToOtherWrist,1);
 assert.equal(right.meanErrorPx,null);assert.equal(right.labelsSeen,0);
});
test('hands can acquire tracking without shoulders and never reuse missing detections',()=>{
 const tracker=createTracker(),p=[],o={model:'hands',point:'wrist'};
 p[16]={x:.7,y:.4,visibility:1};
 tracker.update([p],100,o);assert(tracker.update([p],150,o).ready);
 assert.equal(tracker.update([],200,o).hands.length,0);
});
test('MoveNet rejects unsupported player count before loading runtimes',async()=>{
 for(const model of ['lightning','thunder']){
  assert(modelNames[model]);await assert.rejects(detector({model,players:2}),/one player/);
 }
 await assert.rejects(detector({model:'unknown'}),/Unknown/);
});
