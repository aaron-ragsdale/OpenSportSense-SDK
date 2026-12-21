import {createVision,mountSettings,summarize} from '../src/vision/index.js';
const $=s=>document.querySelector(s),canvas=$('canvas'),g=canvas.getContext('2d'),video=$('video');
const panels=[mountSettings($('#settings'),{keys:['device','resolution','model','filter','point','hand','light','mirror']}),
  mountSettings($('#advanced'),{keys:['engine','processor','fps','limit','confidence','players','radius']})];
const modelControl=$('[name=model]');
function adjustModel(){
 const single=['lightning','thunder'].includes(modelControl.value);
 const wrist=single||modelControl.value==='hands';
 const players=$('[name=players]');
 if(single)players.value='1';
 players.querySelector('[value="2"]').disabled=single;
 $('[name=point]').closest('label').hidden=wrist;
 $('[name=confidence]').closest('label').hidden=single;
}
modelControl.addEventListener('change',adjustModel);
const reports=[];
let session,opts,frame,trial,lastPaint=0,render=0,renderFPS=0;
const metrics=['Camera','Capture FPS','Tracking FPS','Render FPS','Inference','Result age','Engine','Processor','Skipped','Stale','Luma / 255','Hands'];
const cells=metrics.map(label=>{
  const cell=document.createElement('div'),value=document.createElement('b');
  cell.append(label,value);$('#metrics').append(cell);return value;
});
function message(text){if($('#status').textContent!==text)$('#status').textContent=text}
function lock(busy){
  for(const panel of panels)panel.disable(busy);
  $('#start').disabled=busy;$('#stop').disabled=!busy;$('#test').disabled=true;
}
function stop(reason='Camera stopped.'){
  session?.stop();session=frame=trial=null;lock(false);g.clearRect(0,0,960,540);
  $('#empty').hidden=false;message(reason);
}
$('#stop').onclick=()=>stop();
window.addEventListener('pagehide',()=>stop());
$('#start').onclick=async()=>{
  opts=Object.assign({},...panels.map(p=>p.read()));
  if(['hands','lightning','thunder'].includes(opts.model))opts.point='wrist';
  lock(true);message('Opening camera and loading model…');
  const current=createVision(video,opts,receive,e=>stop(e.message));session=current;
  try{
    await current.start();
    if(session!==current)return;
    panels[0].cameras().catch(()=>{});
    $('#empty').hidden=true;lastPaint=performance.now();render=0;
    message('Hold still with shoulders and hands visible.');
  }catch(e){if(session===current)stop(e.message)}
};
function draw(){
  requestAnimationFrame(draw);
  if(!session||$('#empty').hidden===false||video.readyState<2)return;
  render++;g.save();if(opts.mirror){g.translate(960,0);g.scale(-1,1)}
  g.drawImage(video,0,0,960,540);g.restore();
  if(!frame||performance.now()-frame.at>250){$('#test').disabled=true;return}
  for(const p of frame.hands){
    g.beginPath();g.arc(p.x*960,p.y*540,18*opts.radius,0,Math.PI*2);
    g.lineWidth=4;g.strokeStyle='#caff72';g.stroke();
    g.beginPath();g.arc(p.raw.x*960,p.raw.y*540,6,0,Math.PI*2);g.fillStyle='#ff9d63';g.fill();
  }
}
requestAnimationFrame(draw);
function receive(f,s){
  frame=f;
  const now=performance.now();
  if(now-lastPaint>=1000){
    renderFPS=Math.round(render*1000/(now-lastPaint));render=0;lastPaint=now;
    [s.width+'×'+s.height,s.cameraFPS,s.fps,renderFPS,s.inference+' ms',s.age+' ms',s.engine,s.processor,s.skipped,s.stale,s.luma+(s.enhanced?' ↑':''),f.hands.length]
      .forEach((v,i)=>cells[i].textContent=v);
  }
  const ready=f.ready&&f.hands.length>0;
  $('#test').disabled=!!trial||!ready;
  if(!trial){
    message(f.stale?'Result over 250 ms old. Try Lite or lower the resolution.':ready?'Ready. Hold still to begin a benchmark.':opts.model==='hands'?'Show your selected hand to the camera.':'Keep your shoulders and selected hand in view. Hold still briefly.');
    return;
  }
  const elapsed=f.at-trial.at,h=f.hands.find(p=>p.key===trial.key);
  if(elapsed<0)return;
  if(elapsed<8000){
    const still=elapsed<3000;
    trial[still?'still':'reach'].push(h||null);
    message(trial.label+' · '+(still?'Hold still':'Reach left and right')+' · '+Math.ceil(((still?3000:8000)-elapsed)/1000)+' s'+(h?'':' · Hand lost'));
    return;
  }
  const still=summarize(trial.still),reach=summarize(trial.reach);
  const xs=trial.reach.filter(Boolean).map(h=>h.x);
  const span=xs.length?Math.round((Math.max(...xs)-Math.min(...xs))*100):0;
  const {device,...settings}=opts;
  const {fallback,...stats}=s;
  reports.push({settings,stats,renderFPS,hand:trial.key,still,reach,spanPercent:span});
  const row=document.createElement('p'),title=document.createElement('strong');
  title.textContent='#'+reports.length+' · '+opts.model+' / '+opts.point+' / '+opts.filter+' · '+trial.label;
  const valid=still.pairs>=10&&still.missing<=still.samples*.2;
  row.append(title,document.createElement('br'),valid?
    'Still jitter (RMS step at 960 × 540) · raw '+still.rawRms.toFixed(2)+' px · cursor '+still.filteredRms.toFixed(2)+' px':
    'Too few stable samples. Repeat the test with the hand in view.',
    document.createElement('br'),'Reach span '+span+'% of screen · '+(still.missing+reach.missing)+' missing hand samples');
  $('#results').prepend(row);$('#export').disabled=false;trial=null;
}
$('#test').onclick=()=>{
  const h=frame?.hands[0];if(!h||performance.now()-frame.at>250)return;
  trial={at:performance.now(),key:h.key,label:'P'+(h.player+1)+' '+h.side+' hand',still:[],reach:[]};
  $('#test').disabled=true;
};
$('#export').onclick=()=>{
  const a=document.createElement('a');a.download='oss-vision.json';
  a.href=URL.createObjectURL(new Blob([JSON.stringify(reports,null,2)],{type:'application/json'}));
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
