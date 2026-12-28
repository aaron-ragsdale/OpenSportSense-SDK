import test from 'node:test';
import assert from 'node:assert/strict';
import {createDataVis} from '../src/datavis.mjs';
test('DataVis must be explicitly enabled',async()=>{
  assert.equal(await createDataVis(),null);
  assert.equal(await createDataVis({enabled:'true'}),null);
  const vis=await createDataVis({enabled:true});
  assert.match(vis.renderSVG([{x:0,y:0},{x:.8,y:.3}],{kind:'basketHeat'}),/2 rows/);
});
