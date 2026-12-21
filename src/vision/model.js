const cdn='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21';
export async function detector({model,processor,players,confidence}){
  const {PoseLandmarker,FilesetResolver}=await import(cdn+'/vision_bundle.mjs');
  const wasm=await FilesetResolver.forVisionTasks(cdn+'/wasm');
  const name='pose_landmarker_'+model;
  const modelAssetPath='https://storage.googleapis.com/mediapipe-models/pose_landmarker/'+name+'/float16/1/'+name+'.task';
  const load=delegate=>PoseLandmarker.createFromOptions(wasm,{
    baseOptions:{modelAssetPath,delegate},runningMode:'VIDEO',numPoses:players,
    minPoseDetectionConfidence:confidence,minPosePresenceConfidence:confidence,minTrackingConfidence:confidence
  });
  let pose,ctx;
  try{pose=await load(processor)}
  catch(error){if(processor==='CPU')throw error;processor='CPU';pose=await load(processor)}
  const gamma=Uint8Array.from({length:256},(_,i)=>Math.round(255*(i/255)**.65));
  function detect(input,at,boost){
    if(boost){
      const w=input.videoWidth||input.width,h=input.videoHeight||input.height;
      if(!ctx||ctx.canvas.width!==w||ctx.canvas.height!==h){
        const canvas=typeof OffscreenCanvas==='function'?new OffscreenCanvas(w,h):document.createElement('canvas');
        canvas.width=w;canvas.height=h;ctx=canvas.getContext('2d',{willReadFrequently:true});
      }
      ctx.drawImage(input,0,0,w,h);
      const image=ctx.getImageData(0,0,w,h),d=image.data;
      for(let i=0;i<d.length;i+=4){d[i]=gamma[d[i]];d[i+1]=gamma[d[i+1]];d[i+2]=gamma[d[i+2]]}
      ctx.putImageData(image,0,0);input=ctx.canvas;
    }
    const t=performance.now(),{landmarks}=pose.detectForVideo(input,at);
    return {landmarks,inference:performance.now()-t};
  }
  return {processor,detect,close:()=>pose.close()};
}
