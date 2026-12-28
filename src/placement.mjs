// Precision placement uses a fixed contact point, never a larger hit radius.
export const placementProfile=Object.freeze({holdMs:250,restPx:5,movePx:12});

export function fingerCenter(landmarks,ids,valid){
  const tips=ids.map(id=>landmarks?.[id]);
  if(tips.length!==3||!tips.every(p=>valid(p)))return null;
  return {x:(tips[0].x+tips[1].x+tips[2].x)/3,
          y:(tips[0].y+tips[1].y+tips[2].y)/3};
}

// One instance per hand. Ignore small excursions around a fixed point.
// Sustained fine adjustments pass even when individual steps are tiny.
export function placementPoint(profile=placementProfile){
  let anchor=null,pending=null;
  return (x,y,t)=>{
    const p={x,y};
    if(!anchor){anchor=p;return p}
    const d=Math.hypot(x-anchor.x,y-anchor.y);
    if(d>=profile.movePx){pending=null;return anchor=p}
    if(d<=profile.restPx){
      if(d<=2){pending=null;return anchor}
      if(!pending||Math.hypot(x-pending.x,y-pending.y)>2)pending={x,y,t};
      if(t-pending.t<100)return anchor;
      pending=null;return anchor=p;
    }
    pending=null;
    // Subtract a shrinking noise margin. Fast moves have no averaging delay.
    const margin=profile.restPx*(profile.movePx-d)/(profile.movePx-profile.restPx);
    return anchor={x:x+(anchor.x-x)*margin/d,y:y+(anchor.y-y)*margin/d};
  };
}

// Estimate translation only from matching observed tips. Never average a
// changing set of fingers, use the wrist, or feed estimates back as evidence.
export function partialCenter(reference,landmarks,ids,valid,elapsed,width,height){
  if(!reference||elapsed<0||elapsed>180)return null;
  const shifts=[];
  for(let i=0;i<ids.length;i++){
    const p=landmarks?.[ids[i]],base=reference[i];
    if(valid(p)&&base)shifts.push({x:p.x-base.x,y:p.y-base.y});
  }
  if(shifts.length!==2)return null;
  const [a,b]=shifts;
  if(Math.hypot((a.x-b.x)*width,(a.y-b.y)*height)>18)return null;
  const c=fingerCenter(reference,[0,1,2],Boolean);
  if(!c)return null;
  const x=c.x+(a.x+b.x)/2,y=c.y+(a.y+b.y)/2;
  return x>=0&&x<=1&&y>=0&&y<=1?{x,y}:null;
}
