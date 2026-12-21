import {modelNames} from '../src/vision/model.js';
import {benchmark,scoreTrace} from '../src/vision/benchmark.js';

const $=s=>document.querySelector(s),video=$('video'),canvas=$('canvas'),g=canvas.getContext('2d');
const timeline=$('#timeline'),progress=$('#progress'),options=$('#options');
const colors={full:'#ffb13c',lite:'#5cedc9',heavy:'#ff739b',lightning:'#41c5ff',thunder:'#cd94ff',hands:'#d3ff56'};
let frames=[],runs=[],labels={},job=null,stream=null,url=null,drawId=0,stillMs=3000;
const selected=()=>Array.from(options.querySelectorAll('input:checked'),el=>el.value);
for(const [model,name] of Object.entries(modelNames)){
 const label=document.createElement('label'),input=document.createElement('input');
 input.type='checkbox';input.value=model;input.checked=['full','lightning','thunder'].includes(model);
 label.append(input,name);options.append(label);
}
function status(s){$('#status').textContent=s}
function controls(){
 const busy=!!job;
 for(const id of ['record','upload','config','undo'])$('#'+id).disabled=busy;
 $('#cancel').hidden=!busy;
 $('#run').disabled=busy||frames.length<2||!selected().length;
 $('#clear').disabled=busy||!frames.length;timeline.disabled=busy||!frames.length;
 $('#save').disabled=busy||!runs.length;
 progress.hidden=!busy;
}
options.onchange=controls;
if(!navigator.mediaDevices?.getUserMedia)$("#record").title="Recording requires HTTPS or localhost";
function stopSource(){
 stream?.getTracks().forEach(t=>t.stop());stream=null;
 video.pause();video.srcObject=null;video.removeAttribute('src');video.load();
 if(url)URL.revokeObjectURL(url);url=null;
}
function clear(){
 ++drawId;frames=[];runs=[];labels={};timeline.value=timeline.max=0;
 $('#empty').hidden=false;$('#errors').textContent=$('#current').textContent='';
 g.clearRect(0,0,640,360);renderResults();controls();
}
$('#clear').onclick=()=>{clear();status('Clip and results cleared.')};
$('#cancel').onclick=()=>{job?.abort();status('Cancelling…')};
window.addEventListener('pagehide',()=>{job?.abort();stopSource();clear()});
async function task(fn){
 if(job)return;
 job=new AbortController();const signal=job.signal;
 controls();progress.max=1;progress.value=0;$('#errors').textContent='';
 try{await fn(signal);signal.throwIfAborted()}
 catch(e){status(signal.aborted?'Cancelled.':e.message||String(e))}
 finally{
  stopSource();job=null;controls();
  if(frames.length){
   timeline.max=frames.length-1;
   await review();
  }else $('#empty').hidden=false;
 }
}
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function waitEvent(name,signal){
 return new Promise((resolve,reject)=>{
  const done=err=>{
   clearTimeout(timer);video.removeEventListener(name,ok);video.removeEventListener('error',bad);
   signal.removeEventListener('abort',bad);err?reject(err):resolve();
  };
  const ok=()=>done(),bad=()=>done(Error('Cannot decode this video. Try another local file.'));
  const timer=setTimeout(bad,12000);
  video.addEventListener(name,ok);video.addEventListener('error',bad);signal.addEventListener('abort',bad);
 });
}
function showFrame(){
 const scale=Math.min(640/video.videoWidth,360/video.videoHeight);
 const w=video.videoWidth*scale,h=video.videoHeight*scale;
 g.fillStyle='#101c20';g.fillRect(0,0,640,360);g.drawImage(video,(640-w)/2,(360-h)/2,w,h);
}
async function sample(at){
 showFrame();
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.94));
 if(!blob)throw Error('Unable to sample video');
 frames.push({blob,at});progress.value=frames.length/80;
}
function ready(){
 if(frames.length<2)throw Error('Please choose a longer clip.');
 status(frames.length+' frames ready. Select models and run the comparison.');
}
$('#upload').onclick=()=>$('#file').click();
$('#file').onchange=()=>{
 const file=$('#file').files[0];$('#file').value='';if(!file)return;
 task(async signal=>{
  clear();status('Sampling your local video…');url=URL.createObjectURL(file);
  const loaded=waitEvent('loadeddata',signal);video.src=url;await loaded;
  $('#empty').hidden=true;
  for(let i=0;i<80&&i/10<video.duration;i++){
   signal.throwIfAborted();
   const seek=waitEvent('seeked',signal);video.currentTime=i/10;await seek
   await sample(i*100);
  }
  ready();
 });
};
$('#record').onclick=()=>task(async signal=>{
 clear();$('#still').value='3000';status('Allow camera access…');
 stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{width:{ideal:640},height:{ideal:360},facingMode:'user'}});
 signal.throwIfAborted();video.srcObject=stream;await video.play();$('#empty').hidden=true;
 const start=performance.now()+3000;
 while(performance.now()<start){
  signal.throwIfAborted();showFrame();status('Get ready · '+Math.ceil((start-performance.now())/1000));await delay(40);
 }
 let last=-1;
 for(let i=0;i<80;i++){
  await delay(Math.max(0,start+i*100-performance.now()));signal.throwIfAborted();
  const elapsed=Math.round(performance.now()-start);
  if(elapsed>=8000)break;
  if(video.currentTime===last||elapsed>i*100+80)continue;
  last=video.currentTime;
  const remaining=Math.ceil(((elapsed<3000?3000:8000)-elapsed)/1000);
  const cue=elapsed<3000?'Hold still':'Reach and cross';
  status(cue+' · '+remaining+' s');await sample(elapsed);
  g.fillStyle='#10282a';g.fillRect(8,8,235,37);g.fillStyle='#caff72';g.font='bold 21px system-ui';g.fillText(cue+' · '+remaining,18,34);
 }
 ready();
});
$('#run').onclick=()=>task(async signal=>{
 runs=[];renderResults();stillMs=Number($('#still').value);
 const models=selected(),processor=$('#processor').value;
 for(const [index,model] of models.entries()){
  signal.throwIfAborted();status('Loading '+modelNames[model]+'…');
  try{
   const run=await benchmark(frames,{model,processor,signal,progress:n=>{
    progress.value=(index+n/frames.length)/models.length;
    status(modelNames[model]+' · frame '+n+' of '+frames.length);
   }});
   runs.push(run);renderResults();
  }catch(e){
   signal.throwIfAborted();
   const line=document.createElement('p');line.textContent=modelNames[model]+' · '+e.message;$('#errors').append(line);
  }
 }
 status(runs.length+' of '+models.length+' models completed. Scrub the clip to compare wrist positions.');
});
function results(){
 return runs.map(r=>({...r,metrics:scoreTrace(r.trace,stillMs,labels)}));
}
function renderResults(){
 const tbody=$('tbody'),legend=$('#legend');tbody.replaceChildren();legend.replaceChildren();
 const fmt=(n,unit)=>n==null?'—':n.toFixed(1)+' '+unit;
 for(const {model,metrics,processor} of results()){
  const tag=document.createElement('span');tag.style.borderColor=colors[model];tag.textContent=modelNames[model];legend.append(tag);
  for(const side of ['left','right']){
   const m=metrics[side],row=tbody.insertRow();
   const values=[modelNames[model]+' · '+processor,side,m.visible+'/'+metrics.frames,fmt(m.jitterPx,'px'),m.losses,
    fmt(m.longestRecoveryMs,'ms')+(m.unrecovered?' *':''),fmt(metrics.medianMs,'ms'),fmt(metrics.p95Ms,'ms'),
    fmt(m.meanErrorPx,'px'),m.pairedLabels?m.closerToOtherWrist+'/'+m.pairedLabels:'—'];
   for(const v of values)row.insertCell().textContent=v;
   row.cells[0].style.borderLeft='4px solid '+colors[model];
  }
 }
}
async function review(){
 const id=++drawId,i=Number(timeline.value),frame=frames[i];if(!frame)return;
 const bitmap=await createImageBitmap(frame.blob);
 if(id!==drawId){bitmap.close();return}
 g.drawImage(bitmap,0,0);bitmap.close();$('#current').textContent=(frame.at/1000).toFixed(2)+' s';
 for(const side of ['left','right']){
  runs.forEach(({trace,model},j)=>{
   const p=trace[i]?.[side];if(!p)return;
   g.lineWidth=2;g.strokeStyle=colors[model];g.beginPath();g.arc(p.x*640,p.y*360,5+3*j,0,2*Math.PI);g.stroke();
  });
  const p=labels[i]?.[side];if(!p)continue;
  const x=p.x*640,y=p.y*360;
  g.strokeStyle='white';g.lineWidth=3;g.beginPath();g.moveTo(x-7,y);g.lineTo(x+7,y);g.moveTo(x,y-7);g.lineTo(x,y+7);g.stroke();
 }
}
timeline.oninput=review;
$('#still').onchange=()=>{stillMs=Number($('#still').value);renderResults()};
canvas.onclick=e=>{
 if(job||!frames.length||!$('#labelTools').open)return;
 const box=canvas.getBoundingClientRect(),i=timeline.value;
 (labels[i]??={})[$('#tag').value]={x:(e.clientX-box.left)/box.width,y:(e.clientY-box.top)/box.height};
 renderResults();review();
};
$('#undo').onclick=()=>{delete labels[timeline.value];renderResults();review()};
$('#save').onclick=()=>{
 const data={version:1,width:640,height:360,stillMs,labels,results:results()};
 const a=document.createElement('a');a.download='wrist-comparison.json';
 a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
controls();
if($("#file").files.length)$("#file").onchange();
