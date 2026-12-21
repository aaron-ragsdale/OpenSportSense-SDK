import test from 'node:test';
import assert from 'node:assert/strict';
import {constraints,createTracker,defaults,summarize,createVision} from '../src/vision/index.js';

function pose(x=.3){
  const p=[];
  for(const i of [11,12,16,18,20,22])p[i]={x,y:.4,visibility:.95};
  p[11].x=x-.08;p[12].x=x+.08;p[16].y=.6;
  return p;
}
test('auto resolution, camera selection and audio off',()=>{
  assert.equal(constraints(defaults).video.width.ideal,640);
  const c=constraints({...defaults,model:'full',device:'rear'});
  assert.equal(c.video.height.ideal,540);
  assert.equal(c.video.deviceId.exact,'rear');assert.equal(c.audio,false);
});
test('startup requires four steady frames and at least 800 ms, then resets after gaps',()=>{
  const t=createTracker();
  for(const at of [0,200,400,600])assert.equal(t.update([pose()],at).ready,false);
  assert.equal(t.update([pose()],800).ready,true);
  assert.equal(t.update([pose()],1200).ready,false);
  assert.equal(t.update([],1300).hands.length,0);
});
test('motion during warmup resets the steady count',()=>{
  const t=createTracker();
  for(let i=0;i<10;i++)assert.equal(t.update([pose(i%2?.7:.3)],i*100).ready,false);
});
test('mirror once, filter sides and skip absent wrists when required',()=>{
  const t=createTracker(),p=pose();
  assert.equal(t.update([p],0).hands[0].x,.7);
  assert.equal(t.update([p],30,{hand:'left'}).hands.length,0);
  for(const i of [18,20,22])p[i].visibility=0;
  assert.equal(t.update([p],60).hands[0].y,.6);
  p[16].visibility=.1;
  assert.equal(t.update([p],90,{point:'wrist'}).hands.length,0);
});
test('split screen keeps both players with reversed pose order',()=>{
  const t=createTracker();
  for(const at of [0,200,400,600,800]){
    const f=t.update(at%400?[pose(.3),pose(.7)]:[pose(.7),pose(.3)],at,{players:2});
    assert.deepEqual(f.hands.map(h=>h.player).sort(),[0,1]);
    assert.equal(f.ready,at===800);
  }
});
test('adaptive smoothing suppresses noise but permits a reach',()=>{
  const t=createTracker(),o={filter:'euro'};
  const points=Array.from({length:60},(_,i)=>t.update([pose(.3+(i%2)*.002)],i*33,o).hands[0]);
  const result=summarize(points);
  assert(result.filteredRms<result.rawRms);
  assert(t.update([pose(.7)],2000,o).hands[0].x<.4);
  assert.equal(summarize([points[0],null,points[1]]).rawRms,null);
});
test('stop during permission prompt releases the late stream',async()=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  let grant,stopped=false;
  globalThis.document={createElement:()=>({getContext:()=>({})})};
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{mediaDevices:{getUserMedia:()=>new Promise(r=>grant=r)}}});
  try{
    const v=createVision({}),loading=v.start();v.stop();
    grant({getTracks:()=>[{stop:()=>stopped=true}]});await loading;
    assert(stopped);
  }finally{delete globalThis.document;Object.defineProperty(globalThis,'navigator',old)}
});
