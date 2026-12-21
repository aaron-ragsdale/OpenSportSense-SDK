// Classic worker supports the MediaPipe WASM loader's importScripts call.
let model;
self.onmessage=async ({data:{options,bitmap,at,boost}})=>{
  try{
    if(options){
      const {detector}=await import('./model.js');
      model=await detector(options);
      self.postMessage({processor:model.processor});
    }else self.postMessage(await model.detect(bitmap,at,boost));
  }catch(e){self.postMessage({error:String(e)})}
  finally{bitmap?.close()}
};
