// One sampled clip, one model at a time. Input pixels never leave this browser.
import {workerEngine} from './index.js';
import {detector,modelNames} from './model.js';

export function wrists(poses,threshold=.55){
 const output={left:null,right:null};
 for(const pose of poses)for(const [side,id] of [['left',15],['right',16]]){
  const p=pose[id],score=p?.visibility??1;
  if(!p||score<threshold||(p.presence??1)<.5||!(p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1))continue;
  if(!output[side]||score>output[side].score)output[side]={x:p.x,y:p.y,score};
 }
 return output;
}
const distance=(a,b)=>Math.hypot(640*(a.x-b.x),360*(a.y-b.y));
export function scoreTrace(trace,stillMs=3000,labels={}){
 const times=trace.slice(1).map(p=>p.ms).sort((a,b)=>a-b);
 const percentile=q=>times.length?times[Math.ceil(q*times.length)-1]:null;
 const metrics={medianMs:percentile(.5),p95Ms:percentile(.95),frames:trace.length};
 for(const side of ['left','right']){
  let visible=0,pairs=0,sum=0,start=null,gap=0,labelsSeen=0,error=0,swaps=0,annotations=0,pairedLabels=0,losses=0;
  const other=side==='left'?'right':'left';
  trace.forEach((f,i)=>{
   const p=f[side],previous=trace[i-1]?.[side],label=labels[i]?.[side];
   if(label)annotations++;
   if(!p){
    if(previous){start=f.at;losses++}
    return;
   }
   visible++;
   if(start!==null){gap=Math.max(gap,f.at-start);start=null}
   if(previous&&f.at<stillMs){pairs++;sum+=distance(p,previous)**2}
   if(label){
    labelsSeen++;error+=distance(p,label);
    const opposite=labels[i][other];
    if(opposite)pairedLabels++;if(opposite&&distance(p,opposite)<distance(p,label))swaps++;
   }
  });
  metrics[side]={visible,missing:trace.length-visible,losses,unrecovered:start!==null,
   longestRecoveryMs:losses>Number(start!==null)?gap:null,stillPairs:pairs,
   jitterPx:pairs>=3?Math.sqrt(sum/pairs):null,annotations,labelsSeen,
   pairedLabels,meanErrorPx:labelsSeen?error/labelsSeen:null,closerToOtherWrist:swaps};
 }
 return metrics;
}

export async function benchmark(frames,{model,processor='CPU',threshold=.55,signal,progress=()=>{}}){
 if(!Object.hasOwn(modelNames,model)||!frames.length)throw Error('Select a model and a nonempty clip.');
 const options={model,processor,players:1,confidence:.5};
 let runner,engine='main',actual;
 const cancel=()=>{if(engine==='worker')runner?.close()};
 signal?.throwIfAborted();signal?.addEventListener('abort',cancel);
 try{
  if(globalThis.Worker&&globalThis.OffscreenCanvas&&globalThis.createImageBitmap){
   try{
    runner=workerEngine();engine='worker';
    actual=(await runner.init(options)).processor;
   }catch(e){runner?.close();runner=null;engine='main';signal?.throwIfAborted()}
  }
  if(!runner){runner=await detector(options);actual=runner.processor}
  const trace=[];
  for(const [index,f] of frames.entries()){
   signal?.throwIfAborted();
   const bitmap=await createImageBitmap(f.blob);
   try{
    const result=await runner.detect(bitmap,f.at+1,false);
    trace.push({at:f.at,ms:result.inference,...wrists(result.landmarks,threshold)});
   }finally{bitmap.close()}
   progress(index+1);
  }
  return {model,engine,processor:actual,threshold,trace};
 }finally{signal?.removeEventListener('abort',cancel);runner?.close()}
}
