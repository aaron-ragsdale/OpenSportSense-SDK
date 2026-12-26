import test from 'node:test';
import assert from 'node:assert/strict';
import {windowInput,createStream,summary} from '../src/motion.mjs';
const spec={steps:3,period:50,stride:100,maxGap:100,channels:['x'],
  labels:['a','b'],forest:[[[0,1,1,2],[[1,0]],[[0,1]]]],
  layers:[{weights:[[1,0]],bias:[0],dilation:1}],head:{weights:[[-1],[1]],bias:[0,0]}};
test('resamples by time and rejects gaps',()=>{
  assert.deepEqual(windowInput([[10,1],[110,3]],spec),[[1],[2],[3]]);
  assert.equal(windowInput([[0,1],[110,3]],spec),null);
  assert.deepEqual(summary([[1],[3]]),[1,3,2,1]);
});
test('events force a prediction, invalid and stale samples do not score',()=>{
  const push=createStream(spec);
  assert.equal(push({time:10,values:[2],id:0}).status,'insufficient tracking');
  assert.equal(push({time:60,values:[2]}),undefined);
  const result=push({time:110,values:[2],id:1});
  assert.equal(result.forest,'b');assert.equal(result.tcn,'b');
  assert.equal(push({time:130,values:[2],id:2}).id,2);
  assert.equal(push({time:400,values:[2],id:3}).status,'insufficient tracking');
  assert.throws(()=>push({time:420,values:[NaN]}));
});
