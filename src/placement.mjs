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

// Select a single position estimator per hand. REACH! contact uses none of these.
export const precisionFilter='adaptive';
export function createPlacementFilter(mode=precisionFilter){
  if(mode==='direct')return placementPoint();
  if(!['adaptive','kalman'].includes(mode))throw new RangeError('Unknown placement filter');
  let state;
  const axis=p=>({p,v:0,xx:25,xv:0,vv:40000});
  // Constant velocity covariance with independent acceleration per sample.
  function correct(a,z,dt){
    const q=1500**2,dt2=dt*dt;
    const xx=a.xx+2*dt*a.xv+dt2*a.vv+q*dt2*dt2/4;
    const xv=a.xv+dt*a.vv+q*dt2*dt/2,vv=a.vv+q*dt2;
    const predicted=a.p+dt*a.v,innovation=z-predicted;
    const kp=xx/(xx+25),kv=xv/(xx+25);
    a.p=predicted+kp*innovation;
    a.v+=kv*innovation;
    a.xx=(1-kp)*xx;a.xv=(1-kp)*xv;a.vv=vv-kv*xv;
    return a.p;
  }
  return (x,y,t,responsiveness=.35)=>{
    if(!state||t<=state.t||t-state.t>placementProfile.holdMs){
      state={x:axis(x),y:axis(y),t,lastX:x,lastY:y,vx:0,vy:0};
      return {x,y};
    }
    const dt=Math.max(.001,(t-state.t)/1000);
    state.t=t;
    if(mode==='kalman'){
      const fx=correct(state.x,x,dt),fy=correct(state.y,y,dt);
      return {x:fx,y:fy};
    }
    // One Euro: estimate speed in scene pixels per second, not pixels per frame.
    const gain=hz=>1/(1+1/(2*Math.PI*hz*dt));
    const d=gain(1.5);
    state.vx+=d*((x-state.lastX)/dt-state.vx);
    state.vy+=d*((y-state.lastY)/dt-state.vy);
    state.lastX=x;state.lastY=y;
    const r=Math.min(.85,Math.max(.1,responsiveness));
    const alpha=gain(.65+2*r+.045*r*Math.hypot(state.vx,state.vy));
    state.x.p+=alpha*(x-state.x.p);
    state.y.p+=alpha*(y-state.y.p);
    return {x:state.x.p,y:state.y.p};
  };
}
