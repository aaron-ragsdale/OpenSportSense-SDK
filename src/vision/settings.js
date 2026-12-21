// Parent supplies layout and visual styling. No document-wide IDs.
const fields={
  device:['Camera',['','Default camera']],
  model:['Tracking model',['lite','Lite'],['full','Full'],['heavy','Heavy'],['hands','Hands · wrist'],['lightning','MoveNet Lightning'],['thunder','MoveNet Thunder']],
  engine:['Inference',['auto','Prefer worker'],['main','Main thread']],
  processor:['Processor',['GPU','GPU → CPU'],['CPU','CPU']],
  resolution:['Resolution',[0,'Auto'],360,480,720,1080],
  fps:['Camera FPS',30,15,60],limit:['Inference FPS',30,15,20,60,[0,'Unlimited']],
  light:['Low light',['off','Off'],['auto','Adaptive'],['on','On']],
  confidence:['Min. confidence',.5,.35,.65,.8],
  point:['Hand center',['centroid','Fingers · ReactionTimeCV'],['palm','Palm estimate'],['wrist','Wrist']],
  filter:['Tracking filter',['raw','Raw'],['euro','One Euro'],['ema','EMA']],
  hand:['Hands',['both','Both'],['right','Right'],['left','Left']],
  players:['Players',1,2],mirror:['Mirror',['yes','On'],['no','Off']],
  duration:['Round length',[30,'30 s'],[60,'60 s'],[90,'90 s'],[120,'120 s'],[0,'Practice']],
  countdown:['Countdown',[3,'3 s'],[5,'5 s'],[0,'Off']],
  radius:['Circle size',[1,'Standard'],[.75,'Small'],[1.4,'Large']]
};
export function mountSettings(container,{keys=Object.keys(fields),values={},change=()=>{}}={}){
  const controls={};
  for(const key of keys){
    const [title,...choices]=fields[key],label=document.createElement('label');
    const select=document.createElement('select');controls[key]=select;select.name=key;
    for(const choice of choices){
      const [v,text]=Array.isArray(choice)?choice:[choice,key==='resolution'?choice+'p':choice];
      select.add(new Option(text,v));
    }
    if(key in values)select.value=key==='mirror'?(values[key]?'yes':'no'):values[key];
    label.append(title,select);container.append(label);
    select.onchange=()=>change(read(),key);
  }
  function read(){
    return Object.fromEntries(Object.entries(controls).map(([key,{value}])=>
      [key,key==='mirror'?value==='yes':['resolution','fps','limit','confidence','players','duration','countdown','radius'].includes(key)?Number(value):value]));
  }
  async function cameras(){
    if(!controls.device||!navigator.mediaDevices?.enumerateDevices)return;
    const list=await navigator.mediaDevices.enumerateDevices(),s=controls.device,selected=s.value;
    s.length=1;
    for(const d of list)if(d.kind==='videoinput'&&d.deviceId)s.add(new Option(d.label||'Camera '+s.length,d.deviceId));
    if([...s.options].some(o=>o.value===selected))s.value=selected;
  }
  return {read,cameras,disable(value){for(const c of Object.values(controls))c.disabled=value}};
}
