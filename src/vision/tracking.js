// Coordinates are normalized to the preview. Speeds are in 640-wide reference pixels.
const visible = p => p && p.x>=0 && p.x<=1 && p.y>=0 && p.y<=1 &&
  (p.visibility??1)>=.55 && (p.presence??1)>=.5;
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const alpha = (cutoff,dt) => 1/(1+1/(2*Math.PI*cutoff*dt));

export function createTracker(){
  const states=new Map();
  let previous=[], consecutive=0, start, last, ready=false;
  function reset(){
    states.clear();previous=[];consecutive=0;start=last=undefined;ready=false;
  }
  function update(poses,at,options={}){
    const {players=1,hand='both',point='centroid',filter='raw',response=.75,
      mirror=true,aspect=16/9,maxSpeed=0}=options;
    if(last!==undefined && (at<=last || at-last>300)) reset();
    start??=at;last=at;
    const candidates=new Map(), anchors=[];
    for(const pose of poses){
      const [a,b]=[pose[11],pose[12]];
      const torso=visible(a)&&visible(b)&&distance(a,b)>.035;
      const center=torso?{x:(a.x+b.x)/2,y:(a.y+b.y)/2}:null;
      const steady=[];
      for(const [side,id] of [['left',15],['right',16]]){
        if(hand!=='both'&&hand!==side)continue;
        const wrist=pose[id], fingers=[pose[id+2],pose[id+4],pose[id+6]].filter(visible);
        const tips=fingers.length?fingers:visible(wrist)?[wrist]:[];
        if(!tips.length || (point!=='centroid'&&!visible(wrist)))continue;
        const mean=axis=>tips.reduce((s,p)=>s+p[axis],0)/tips.length;
        const base=point==='centroid'?{x:mean('x'),y:mean('y')}:wrist;
        const x=mirror?1-base.x:base.x,y=base.y;
        const player=players===2&&x>=.5?1:0,key=player+':'+side;
        const score=tips.reduce((s,p)=>s+(p.visibility??1),0);
        if(!candidates.has(key)||score>candidates.get(key).score){
          const offset=point==='palm'&&fingers.length===3?
            {x:(mean('x')-wrist.x)*(mirror?-.5:.5),y:(mean('y')-wrist.y)/2}:null;
          candidates.set(key,{key,player,side,x,y,score,offset});
        }
        steady.push({side,x,y});
      }
      if(center&&steady.length)anchors.push({center,steady});
    }
    if(options.model==='hands'){
      const ids=new Set([...candidates.values()].map(p=>p.player));
      consecutive=ids.size===players?consecutive+1:0;
      if(consecutive>=2)ready=true;
    }
    anchors.sort((a,b)=>a.center.x-b.center.x);
    if(!ready&&options.model!=='hands'){
      const stable=anchors.length===players && anchors.every(({center,steady},i)=>{
        const prior=previous[i];
        return prior && distance(prior.center,center)<.065 &&
          steady.some(h=>prior.steady.some(p=>p.side===h.side&&distance(p,h)<.09));
      });
      consecutive=anchors.length!==players?0:stable?consecutive+1:1;
      previous=anchors;
      ready=at-start>=800 && consecutive>=4;
    }
    const hands=[];
    for(const {key,x,y,offset,player,side} of candidates.values()){
      let f=states.get(key);
      if(!f||at-f.at>250){
        f={at,x,y,rawX:x,rawY:y,vx:0,vy:0,ox:offset?.x||0,oy:offset?.y||0};
        states.set(key,f);
      }
      const dt=Math.max(.001,(at-f.at)/1000), k=alpha(2.5,dt);
      if(offset){
        const amount=1-Math.exp(-dt/.11);
        f.ox+=(offset.x-f.ox)*amount;f.oy+=(offset.y-f.oy)*amount;
      }else if(point!=='palm'){f.ox=f.oy=0}
      f.vx+=k*((x-f.rawX)/dt-f.vx);f.vy+=k*((y-f.rawY)/dt-f.vy);
      const speed=640*Math.hypot(f.vx,f.vy/aspect);
      let gain=filter==='raw'?1:filter==='ema'?response:
        alpha(1+response*1.5+(.012+response*.05)*Math.max(0,speed-25),dt);
      const d=640*Math.hypot(x-f.x,(y-f.y)/aspect);
      if(filter==='euro'&&d)gain*=Math.max(0,1-(4-response)*Math.max(0,1-speed/100)/d);
      if(maxSpeed&&d&&filter!=='raw')gain=Math.min(gain,maxSpeed*dt/d);
      f.x+=(x-f.x)*gain;f.y+=(y-f.y)*gain;
      f.at=at;f.rawX=x;f.rawY=y;
      const h={key,player,side,x:f.x+f.ox,y:f.y+f.oy,raw:{x:x+f.ox,y:y+f.oy}};
      if(visible(h)&&(players===1||Number(h.x>=.5)===player))hands.push(h);
    }
    return {at,ready,consecutive,hands};
  }
  return {reset,update};
}

// Compare consecutive visible samples on a fixed 960 x 540 reference surface.
export function summarize(samples){
  let raw=0,filtered=0,pairs=0,missing=0,peak=0;
  samples.forEach((p,i)=>{
    if(!p){missing++;return}
    const prev=samples[i-1];
    if(!prev)return;
    const step=(a,b)=>Math.hypot(960*(a.x-b.x),540*(a.y-b.y));
    raw+=step(p.raw,prev.raw)**2;
    filtered+=step(p,prev)**2;
    peak=Math.max(peak,step(p,prev));pairs++;
  });
  return {samples:samples.length,missing,pairs,peak,
    rawRms:pairs?Math.sqrt(raw/pairs):null,filteredRms:pairs?Math.sqrt(filtered/pairs):null};
}
