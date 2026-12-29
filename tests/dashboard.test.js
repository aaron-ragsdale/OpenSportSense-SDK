import test from 'node:test';
import assert from 'node:assert/strict';
import {createDataVis} from '../src/datavis.mjs';

const vis=await createDataVis({enabled:true});
const event=(event,outcome,extra={})=>({
  event,elapsed_ms:1000*event,target_x:event%2?160:780,target_y:250,hand:event%2?'left':'right',
  outcome,reaction_ms:outcome==='miss_green'?'':event*200,...extra
});
const hits=[event(1,'hit_green'),event(2,'hit_green')];
const wrong=event(3,'hit_red');
const classic=[...hits,wrong,event(4,'miss_green')];
const metric=(d,key)=>d.metrics.find(m=>m.label===key)?.value;
const renderAll=d=>{
  assert(d.views.length);
  for(const {id} of d.views){
    const svg=d.renderSVG(id);
    assert.match(svg,/^<svg /);
    assert.doesNotMatch(svg,/NaN|Infinity|undefined/);
  }
};

test('automatic, preset and explicit charts with controls',()=>{
  const data=[{player:'A',time:1,speed:8},{player:'B',time:2,speed:12}];
  const auto=vis.createDashboard({data});
  assert.equal(metric(auto,'Mean speed'),10);
  assert.equal(auto.views[0].id,'trend');
  renderAll(auto);
  const custom=vis.createDashboard({data,preset:'custom',allowExport:false,allowCustomization:false,
    charts:[{id:'top',kind:'number',value:'speed',metric:'max',title:'Fastest',filter:r=>r.player==='A'}]});
  assert.equal(custom.views.length,1);
  assert.match(custom.renderSVG('top',{title:'Ignored'}),/Fastest/);
  assert.match(custom.renderSVG('top'),/Maximum · 8/);
  const host={set innerHTML(svg){this.firstElementChild={outerHTML:svg}}};
  assert.throws(()=>custom.mount(host).exportSVG(),/disabled/);
  assert.equal(vis.createDashboard({data:[]}).views.length,0);
  assert.throws(()=>vis.createDashboard({data,preset:'invented'}));
});

test('reaction modes respect outcomes and sparse logs',()=>{
  assert.equal(vis.dashboardPresets.length,7);
  const d=vis.createDashboard({data:classic});
  assert.equal(metric(d,'Green hit rate'),66.7);
  assert.equal(metric(d,'Median time'),300);
  assert.equal(d.views[0].id,'targets');
  renderAll(d);
  for(const mode of ['green','single']){
    const game=vis.createDashboard({data:hits.map(r=>({...r,game_mode:mode}))});
    assert.equal(game.mode,mode);
    assert.equal(metric(game,'Fastest'),200);
    assert.equal(metric(game,'Time spread (SD)'),141);
    assert.match(game.renderSVG('pace'),/Seconds played/);
    renderAll(game);
  }
  renderAll(vis.createDashboard({mode:'classic',data:[classic[3]]}));
  renderAll(vis.createDashboard({mode:'classic',data:[wrong]}));
  assert.throws(()=>vis.createDashboard({data:[{game_mode:'memory'},{game_mode:'switch'}]}),/one matching/);
});

test('form, reach side and missing observations',()=>{
  const data=hits.map((r,i)=>({...r,form_penalty:10*i,form_reason:i?'Lean':'',torso_lean_deg:5+i,body_scale_ratio:1+i/10,full_pose_fraction:0.9}));
  for(const mode of ['fullclassic','shuffle']){
    const d=vis.createDashboard({data,preset:'reaction-'+mode});
    assert.equal(metric(d,'Form points lost'),10);
    assert.match(d.renderSVG('lean'),/Degrees from calibration/);
    renderAll(d);
    if(mode==='shuffle'){
      assert.match(d.renderSVG('sides'),/Left · 200/);
      assert.match(d.renderSVG('sides'),/Right · 400/);
      assert(!d.views.some(v=>['rate','misses'].includes(v.id)));
    }
  }
});

test('memory includes retries, counts completed lengths only and maps wrong taps',()=>{
  const data=[...hits,wrong].map((r,i)=>({...r,game_mode:'memory',sequence_step:i+1,selected_dot:i+1,sequence_length:i===2?4:3,sequence_complete:i===1?'1':'0'}));
  const d=vis.createDashboard({data});
  assert.equal(metric(d,'Selection accuracy'),66.7);
  assert.equal(metric(d,'Longest completed'),3);
  assert.match(d.renderSVG('length'),/4 · 0/);
  assert.match(d.renderSVG('errors'),/3 · 1/);
  assert.match(d.renderSVG('targets'),/Wrong/);
  assert.equal(data[2].outcome,'hit_red');
  renderAll(d);
  const emptyHits=vis.createDashboard({data:data.slice(2)});
  assert.equal(metric(emptyHits,'Selection accuracy'),0);
  assert(!emptyHits.views.some(v=>v.id==='median'));
  renderAll(emptyHits);
});

test('switch accuracy counts wrong answers, timing excludes them',()=>{
  const data=[...hits,wrong].map((r,i)=>({...r,switch_rule:'HIT <BLUE>',rule_complexity:2,switch_streak:[1,2,0][i]}));
  const d=vis.createDashboard({data,preset:'reaction-switch'});
  assert.equal(metric(d,'Best streak'),2);
  assert.match(d.renderSVG('rules'),/HIT &lt;BLUE&gt; · 66.67/);
  assert.match(d.renderSVG('complexity'),/2 · 300/);
  assert.match(d.renderSVG('rate'),/correct ÷ selections/);
  assert.equal(metric(d,'Median time'),300);
  renderAll(d);
});
