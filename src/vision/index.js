import {createFramePolicy} from './frame-policy.js';
export {cameraMap} from './frame-policy.js';
import {detector,isMoveNet} from './model.js';
import {createTracker} from './tracking.js';
export {createTracker,summarize} from './tracking.js';
export {modelNames,isMoveNet,detector} from './model.js';
export {mountSettings} from './settings.js';

export const defaults={model:'lite',processor:'GPU',engine:'auto',resolution:0,
  fps:30,limit:30,light:'off',confidence:.5,players:1,mirror:true,point:'centroid',filter:'raw'};

export function constraints(opts){
  const h=+opts.resolution||(opts.model==='lite'?360:540);
  return {audio:false,video:{width:{ideal:Math.round(h*16/9)},height:{ideal:h},
    frameRate:{ideal:+opts.fps},...(opts.device?{deviceId:{exact:opts.device}}:{facingMode:'user'})}};
}
export function workerEngine(){
  const worker=new Worker(new URL('./worker.js',import.meta.url));
  let pending,closed=false,first=true;
  function close(){
    closed=true;worker.terminate();pending?.reject(Error('Worker stopped'));
  }
  function send(data,transfer=[],timeout=3000){
    if(closed)return Promise.reject(Error('Worker closed'));
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Vision worker timed out')),timeout);
      pending={resolve,reject,timer};
      worker.postMessage(data,transfer);
    }).finally(()=>{clearTimeout(pending.timer);pending=null});
  }
  worker.onerror=e=>pending?.reject(Error(e.message||'Worker failed'));
  worker.onmessage=({data})=>data.error?pending?.reject(Error(data.error)):pending?.resolve(data);
  return {close,init:options=>send({options},[],20000),
    async detect(input,at,boost){
      const bitmap=await createImageBitmap(input);
      if(closed){bitmap.close();throw Error('Worker stopped')}
      return send({bitmap,at,boost},[bitmap],first?15000:3000).finally(()=>{first=false});
    }};
}

// One session owns its stream, model and camera callbacks. Create a new session after stop.
export function createVision(video,options={},onFrame=()=>{},onError=console.error,tracker=createTracker()){
  const opts={...defaults,...options};
  if(isMoveNet(opts.model)||opts.model==='hands')opts.point='wrist';
  let stream,model,closed=false,started=false,busy=false,callback,watchdog;
  let submitted=-Infinity,sampled=-Infinity,enhanced=false,epoch=0;
  let since=0,captured=0,processed=0;
  const stats={engine:'starting',processor:'',cameraFPS:0,fps:0,frames:0,skipped:0,stale:0,
    inference:0,age:0,luma:0,enhanced:false,width:0,height:0};
  const meter=document.createElement('canvas');
  meter.width=64;meter.height=36;
  const ctx=meter.getContext('2d',{willReadFrequently:true});
  const native=typeof video.requestVideoFrameCallback==='function';
  const policy=createFramePolicy(native,opts.adaptiveRate);
  function stop(){
    if(closed)return;
    closed=true;clearInterval(watchdog);
    if(callback!=null){
      if(native)video.cancelVideoFrameCallback(callback);else cancelAnimationFrame(callback);
    }
    stream?.getTracks().forEach(t=>t.stop());
    if(video.srcObject===stream)video.srcObject=null;
    model?.close();tracker.reset();
  }
  function fail(error){if(!closed){stop();onError(error)}}
  async function main(){
    const next=await detector(opts);
    if(closed){next.close();return}
    model=next;stats.engine='main';stats.processor=model.processor;
  }
  let staleRun=0;
  async function initialize(){
    if(opts.engine==='auto'&&globalThis.Worker&&globalThis.OffscreenCanvas&&globalThis.createImageBitmap){
      try{
        model=workerEngine();
        const info=await model.init(opts);
        stats.engine='worker';stats.processor=info.processor;
        return;
      }catch(e){model?.close();model=null;stats.fallback=String(e)}
    }
    if(!closed)await main();
  }
  async function recover(e){
    stats.fallback=String(e);model.close();model=null;tracker.reset();staleRun=0;
    // A GPU that initializes successfully may still stall on its first frame.
    if(stats.processor==='GPU'){
      opts.processor='CPU';await initialize();
    }else if(stats.engine==='worker')await main();
    else throw e;
  }
  async function start(){
    if(closed||started)throw Error('Create a new camera session to restart.');
    if(isMoveNet(opts.model)&&opts.players!==1)throw Error('Select one player for MoveNet.');
    started=true;
    try{
      stream=await navigator.mediaDevices.getUserMedia(constraints(opts));
      if(closed){stream.getTracks().forEach(t=>t.stop());return}
      stream.getVideoTracks()[0].onended=()=>fail(Error('Camera disconnected'));
      video.muted=true;video.playsInline=true;video.srcObject=stream;await video.play();
      if(closed)return;
      stats.width=video.videoWidth;stats.height=video.videoHeight;
      await initialize();
      if(closed)return;
      tracker.reset();since=performance.now();
      watchdog=setInterval(()=>{
        if(!document.hidden&&performance.now()-Math.max(since,submitted)>6000&&!busy)fail(Error('No camera frames'));
      },1000);
      schedule();
    }catch(e){if(!closed){stop();throw e}}
  }
  function schedule(){
    if(!closed)callback=native?video.requestVideoFrameCallback(tick):requestAnimationFrame(tick);
  }
  function tick(timestamp,meta){
    if(closed)return;
    schedule();
    if(video.readyState<2||!policy.fresh(video,meta))return;
    captured++;stats.frames++;
    const at=Math.max(timestamp,submitted+.01);
    if(at-since>=1000){
      stats.cameraFPS=Math.round(captured*1000/(at-since));stats.fps=Math.round(processed*1000/(at-since));
      since=at;captured=processed=0;
    }
    if(busy||!policy.due(at,opts.limit)){stats.skipped++;return}
    busy=true;submitted=at;
    processFrame(at,epoch).catch(fail).finally(()=>{busy=false});
  }
  async function processFrame(at,generation){
    if(at-sampled>=500){
      sampled=at;ctx.drawImage(video,0,0,64,36);
      const d=ctx.getImageData(0,0,64,36).data;
      let sum=0;
      for(let i=0;i<d.length;i+=4)sum+=.2126*d[i]+.7152*d[i+1]+.0722*d[i+2];
      stats.luma=Math.round(sum/(64*36));
    }
    enhanced=opts.light==='on'||(opts.light==='auto'&&stats.luma<(enhanced?100:75));
    stats.enhanced=enhanced;
    let result;
    try{result=await model.detect(video,at,enhanced)}
    catch(e){
      if(closed)return;
      await recover(e);return;
    }
    if(closed||generation!==epoch)return;
    stats.age=Math.round(performance.now()-at);stats.inference=Math.round(result.inference);
    stats.rateLimit=policy.observe(stats.age,opts.limit);
    if(stats.age>250){
      stats.stale++;tracker.reset();onFrame({at,ready:false,hands:[],consecutive:0,stale:true},stats);
      if(!closed&&++staleRun===3)await recover(Error('Tracking is too slow. Try Lite at 360p.'));
      return;
    }
    staleRun=0;processed++;
    onFrame(tracker.update(result.landmarks,at,opts),stats);
  }
  return {start,stop,stats,setLimit(fps){if(Number.isFinite(fps)&&fps>0)opts.limit=fps},reset(){epoch++;tracker.reset()}};
}
