// Lazy-loaded so MediaPipe games and storage users pay no TensorFlow startup cost.
const cdn='https://cdn.jsdelivr.net/npm/';
const wasm=cdn+'@tensorflow/tfjs-backend-wasm@4.22.0/dist/';
async function script(url){
 if(typeof importScripts==='function'){importScripts(url);return}
 await new Promise((resolve,reject)=>{
  const el=document.createElement('script');
  el.crossOrigin='anonymous';el.src=url;el.onload=resolve;
  el.onerror=()=>reject(Error('Could not load '+url));document.head.append(el);
 });
}
export async function moveNet({model,processor}){
 if(!globalThis.tf)await script(cdn+'@tensorflow/tfjs@4.22.0/dist/tf.min.js');
 const tf=globalThis.tf;
 if(!globalThis.poseDetection)await script(cdn+'@tensorflow-models/pose-detection@2.1.3/dist/pose-detection.min.js');
 const pd=globalThis.poseDetection;
 let gpu=false;
 if(processor==='GPU'){
  try{gpu=await tf.setBackend('webgl')}catch{}
 }
 if(!gpu){
  try{
   if(!tf.wasm)await script(wasm+'tf-backend-wasm.min.js');
   if(tf.getBackend()!=='wasm'){
    tf.wasm.setWasmPaths(wasm);
    if(!await tf.setBackend('wasm'))throw Error('WASM unavailable');
   }
  }catch{await tf.setBackend('cpu')}
 }
 await tf.ready();
 const pose=await pd.createDetector(pd.SupportedModels.MoveNet,{
   modelType:model==='lightning'?pd.movenet.modelType.SINGLEPOSE_LIGHTNING:pd.movenet.modelType.SINGLEPOSE_THUNDER,
   enableSmoothing:false
 });
 return {
  processor:gpu?'GPU':'CPU',
  async detectForVideo(input,at){
   const w=input.videoWidth||input.width,h=input.videoHeight||input.height;
   const frame=tf.browser.fromPixels(input);
   try{
    const poses=await pose.estimatePoses(frame,{flipHorizontal:false},at);
    return {landmarks:poses.map(pose=>{
     const points=Array(33).fill(null);
     for(const [from,to] of [[5,11],[6,12],[9,15],[10,16]]){
      const k=pose.keypoints[from];
      if(k)points[to]={x:k.x/w,y:k.y/h,visibility:k.score??0};
     }
     return points;
    })};
   }finally{frame.dispose()}
  },
  close(){pose.dispose()}
 };
}
