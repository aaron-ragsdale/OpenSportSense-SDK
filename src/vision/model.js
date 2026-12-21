const cdn='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21';
export const modelNames={lite:'Pose Lite',full:'Pose Full',heavy:'Pose Heavy',hands:'MediaPipe Hands',lightning:'MoveNet Lightning',thunder:'MoveNet Thunder'};
export const isMoveNet=model=>model==='lightning'||model==='thunder';
export async function detector({model,processor,players=1,confidence=.5}){
  if(!Object.hasOwn(modelNames,model))throw Error('Unknown tracking model');
  let pose,ctx;
  if(isMoveNet(model)){
    if(players!==1)throw Error('MoveNet SinglePose needs one player.');
    const {moveNet}=await import('./movenet.js');
    pose=await moveNet({model,processor});
    processor=pose.processor;
  }else{
    const {PoseLandmarker,HandLandmarker,FilesetResolver}=await import(cdn+'/vision_bundle.mjs');
    const wasm=await FilesetResolver.forVisionTasks(cdn+'/wasm');
    const hands=model==='hands';
    const path=hands?'hand_landmarker':'pose_landmarker';
    const name=hands?path:path+'_'+model;
    const modelAssetPath='https://storage.googleapis.com/mediapipe-models/'+path+'/'+name+'/float16/1/'+name+'.task';
    const load=delegate=>(hands?HandLandmarker:PoseLandmarker).createFromOptions(wasm,{
      baseOptions:{modelAssetPath,delegate},runningMode:'VIDEO',minTrackingConfidence:confidence,
      ...(hands?{numHands:players*2,minHandDetectionConfidence:confidence,minHandPresenceConfidence:confidence}:
       {numPoses:players,minPoseDetectionConfidence:confidence,minPosePresenceConfidence:confidence})
    });
    try{pose=await load(processor)}
    catch(error){if(processor==='CPU')throw error;processor='CPU';pose=await load(processor)}
  }
  const gamma=Uint8Array.from({length:256},(_,i)=>Math.round(255*(i/255)**.65));
  async function detect(input,at,boost){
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
    const t=performance.now(),result=await pose.detectForVideo(input,at);
    let landmarks=result.landmarks;
    if(model==='hands'){
      landmarks=result.landmarks.map((hand,i)=>{
        const p=Array(33).fill(null),cat=result.handedness?.[i]?.[0]??result.handednesses?.[i]?.[0];
        if(cat&&hand[0])p[cat.categoryName==='Left'?15:16]={...hand[0],visibility:1};
        return p;
      });
    }
    return {landmarks,inference:performance.now()-t};
  }
  return {processor,detect,close:()=>pose.close()};
}
