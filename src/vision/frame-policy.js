// Callback identity is independent of mediaTime (some live streams report zero).
export function createFramePolicy(native, adaptive=false){
  let last, next=-Infinity, cap=Infinity, pressure=0, spare=0;
  return {
    fresh(video,meta){
      const key=native?meta?.presentedFrames:video.currentTime;
      if(!Number.isFinite(key))return native;
      if(last===key)return false;
      last=key;
      return true;
    },
    due(at,limit){
      const hz=limit?Math.min(limit,cap):cap;
      if(at<next-2)return false;
      const period=1000/hz;
      // Keep phase across camera jitter but never build up overdue work.
      next=(at-next>period*.25?at:next)+period;
      return true;
    },
    observe(ms,limit){
      if(!adaptive||!limit)return limit;
      const hz=Math.min(limit,cap),budget=1000/hz;
      pressure=ms>budget*1.1?pressure+1:0;
      spare=ms<budget*.65?spare+1:0;
      if(pressure>=10||spare>=45){
        cap=pressure>=10?Math.min(limit,Math.max(10,hz-5)):Math.min(limit,hz+5);
        if(cap===limit)cap=Infinity;
        pressure=spare=0;
      }
      return Math.min(limit,cap);
    }
  };
}

// Same center crop for a mirrored preview and a virtual physics world.
export function cameraMap(vw,vh,width,height){
  const scale=Math.max(width/vw,height/vh),w=vw*scale,h=vh*scale;
  const x=(width-w)/2,y=(height-h)/2;
  return {x,y,w,h,point:p=>({x:x+(1-p.x)*w,y:y+p.y*h})};
}
