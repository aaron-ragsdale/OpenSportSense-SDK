// OpenSportSense motion inference. All time values are monotonic milliseconds.
// Each model owns its labels and feature order. Scores are experimental.
export function windowInput(frames, spec) {
  const {steps,period,channels}=spec;
  const last=frames.at(-1)?.[0];
  if(!Number.isFinite(last)||last-frames[0][0]<(steps-1)*period)return null;
  const out=[];
  let j=0;
  for(let i=0;i<steps;i++){
    const t=last-(steps-1-i)*period;
    while(j+1<frames.length && frames[j+1][0]<t)j++;
    const a=frames[j], b=frames[j+1]||a;
    if(b[0]-a[0]>spec.maxGap)return null;
    const f=(t-a[0])/(b[0]-a[0]||1);
    const row=channels.map((_,k)=>a[k+1]*(1-f)+b[k+1]*f);
    if(!row.every(Number.isFinite))return null;
    out.push(row);
  }
  return out;
}
export function summary(x){
  return x[0].flatMap((_,k)=>{
    const v=x.map(r=>r[k]);
    const mean=v.reduce((s,a)=>s+a,0)/v.length;
    return [Math.min(...v),Math.max(...v),mean,Math.sqrt(v.reduce((s,a)=>s+(a-mean)**2,0)/v.length)];
  });
}
const dot=(a,b)=>a.reduce((s,v,k)=>s+v*b[k],0);
export function infer(x,model){
  const features=summary(x);
  const forest=model.labels.map(()=>0);
  for(const tree of model.forest){
    let node=tree[0];
    while(node.length===4 && typeof node[0]==='number'){
      const [feature,threshold,left,right]=node;
      node=tree[features[feature]<=threshold?left:right];
    }
    node[0].forEach((v,i)=>forest[i]+=v/model.forest.length);
  }
  let z=x;
  for(const {weights,bias,dilation} of model.layers){
    const input=z;
    z=input.map((row,i)=>{
      const past=input[i-dilation]||row.map(()=>0);
      const pair=row.concat(past);
      return weights.map((w,k)=>Math.tanh(dot(w,pair)+bias[k]));
    });
  }
  const avg=z[0].map((_,i)=>z.reduce((s,r)=>s+r[i],0)/z.length);
  const logits=model.head.weights.map((w,i)=>dot(w,avg)+model.head.bias[i]);
  const e=logits.map(v=>Math.exp(v-Math.max(...logits)));
  const sum=e.reduce((s,v)=>s+v,0);
  return {forest,tcn:e.map(v=>v/sum)};
}
export function createStream(model){
  const frames=[];
  let next=-Infinity;
  return function push({time,values,id}){
    if(!Number.isFinite(time)||values.length!==model.channels.length||!values.every(Number.isFinite))throw Error('Invalid motion sample');
    const gap=time-(frames.at(-1)?.[0]??time);
    if(gap<0||gap>model.maxGap){frames.length=0;next=-Infinity}
    frames.push([time,...values]);
    const first=time-(model.steps-1)*model.period;
    while(frames.length>2&&frames[1][0]<=first)frames.shift();
    if(id==null&&time<next)return;
    next=time+model.stride;
    const x=windowInput(frames,model);
    if(!x)return id==null?undefined:{id,time,status:'insufficient tracking'};
    const scores=infer(x,model);
    const best=v=>model.labels[v.indexOf(Math.max(...v))];
    return {id,time,status:'ok',forest:best(scores.forest),tcn:best(scores.tcn),scores};
  };
}
// Dedicated module worker, served on the application's origin.
if(typeof DedicatedWorkerGlobalScope!=='undefined'&&globalThis instanceof DedicatedWorkerGlobalScope){
  let push;
  globalThis.onmessage=({data})=>{
    if(data.type==='init'){push=createStream(data.model);postMessage({type:'ready'});return}
    if(data.type==='reset'){push=createStream(data.model);return}
    const result=push(data);
    if(result)postMessage(result);
  };
}
export function createMotionEngine(model,onResult,onFailure){
  const worker=new Worker(new URL(import.meta.url),{type:'module',name:'oss-motion'});
  worker.onerror=onFailure;
  worker.onmessage=e=>onResult(e.data);
  worker.postMessage({type:'init',model});
  return {
    sample(time,values,id){worker.postMessage({time,values,id})},
    reset(){worker.postMessage({type:'reset',model})},
    close(){worker.terminate()}
  };
}
