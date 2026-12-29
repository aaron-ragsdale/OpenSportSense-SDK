import test from 'node:test';
import assert from 'node:assert/strict';
import {createDataVis} from '../src/datavis.mjs';
test('DataVis must be explicitly enabled',async()=>{
  assert.equal(await createDataVis(),null);
  assert.equal(await createDataVis({enabled:'true'}),null);
  const vis=await createDataVis({enabled:true});
  assert.match(vis.renderSVG([{x:0,y:0},{x:.8,y:.3}],{kind:'basketHeat'}),/2 rows/);
});
test('numbers and multivariate charts',async()=>{
  const vis=await createDataVis({enabled:true});
  assert.equal(vis.stats([1,2,3]).sd,1);
  const rows=[{day:'Mon',score:1,goal:4},{day:'Tue',score:3,goal:5}];
  assert.match(vis.renderSVG(rows,{kind:'number',metric:'mean',value:'score'}),/Mean · 2/);
  assert.match(vis.renderSVG(rows,{kind:'multiLine',category:'day',fields:['score','goal']}),/Tue · goal · 5/);
});
test('reaction views use game events directly',async()=>{
  const vis=await createDataVis({enabled:true});
  const rows=[{target_x:80,target_y:20,outcome:'hit_green',reaction_ms:500},
    {target_x:330,target_y:300,outcome:'hit_green',reaction_ms:800},
    {target_x:500,target_y:400,outcome:'miss_green'},
    {target_x:180,target_y:10,outcome:'hit_red',reaction_ms:40}];
  const {all}=vis.reachSummary(rows);
  assert.equal(all.median,650);
  assert.equal(all.misses,1);
  for(const reachMetric of Object.keys(vis.reachMeasures)){
    assert.match(vis.renderSVG(rows,{kind:'reach',reachMetric}),/2 hits\s+·\s+1 misses/);
  }
});
