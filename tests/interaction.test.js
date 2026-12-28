import test from 'node:test';
import assert from 'node:assert/strict';
import {tolerance,contactGeometry,eligible,evaluate,preferCandidate} from '../src/interaction.mjs';
const sample=(fps,age)=>({pose_fps:fps,frame_age_p95_ms:age,tracking_ready:true});
test('timing tiers, high frame age and loss',()=>{
 assert.deepEqual([30,23,15,12,8].map(f=>tolerance([sample(f,40)])),[1,1.15,1.3,1.5,1.7]);
 assert.equal(tolerance([sample(14.8,40),sample(15.1,40)]),1.3);
 assert.equal(tolerance([sample(30,130)]),1.5);
 assert.equal(tolerance([{...sample(10,100),tracking_ready:false}]),1);
});
test('fixed geometry, bounded adaptive assistance, conservative penalties',()=>{
 const g=contactGeometry(true,2),h={x:45,y:0},t={kind:'red',x:0,y:0};
 assert.equal(g.green_radius_px,37);
 assert.deepEqual(contactGeometry(false,1.7),contactGeometry(false,1));
 assert.equal(eligible(h,t,50,g,35),false);
 assert.equal(eligible({...h,x:42},t,50,g,35),true);
 t.kind='green';
 assert.equal(eligible(h,t,161,g,35),false);
 assert.equal(eligible({...h,source:'predicted'},t,50,g,35),false);
});
test('visibility alone never qualifies a jumping tracker',()=>{
 const check=(step,ms)=>evaluate([{hand_step_p95_px:step,inference_median_ms:ms}],
 {stable:true,frames:45,coverage:1,age:55,fps:15,gaps:0});
 const bad=check(50,12),good=check(6,32);
 assert.equal(preferCandidate(good,bad)[0],false);
 assert.equal(preferCandidate(bad,good)[0],true);
 assert.equal(preferCandidate(good,check(8,24))[0],true);
 assert.equal(check(null,10).viable,false);
});
