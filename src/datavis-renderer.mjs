// Pure SVG renderer shared by DataVis and OpenSportSense SDK.
export const catalog={
  'Data charts':{bar:'Bar chart',line:'Line chart',area:'Area chart',scatter:'Scatter plot',bubble:'Bubble plot',histogram:'Histogram',box:'Box plot',donut:'Donut chart',treemap:'Treemap',cloud:'Word cloud',heat:'Heat map'},
  'Basketball':{basketball:'Shot chart',basketHeat:'Court heat map',zones:'Shot accuracy'},
  'Football':{football:'Play locations',fieldHeat:'Field heat map',yards:'Yards per play'},
  'Tennis':{tennis:'Ball placement',tennisHeat:'Court heat map',serve:'Serve placement'},
  'Soccer':{soccer:'Pitch locations',pitchHeat:'Pitch heat map'}
};
export const kinds=Object.assign({},...Object.values(catalog));
export const palettes={
  Lagoon:['#08796b','#ef783d','#477dd8','#9d61bd','#cc4864','#93af39','#2d9fb2'],
  Sunset:['#cc4c36','#f9a13d','#8259ad','#16688c','#a06d44','#1a9883'],
  Indigo:['#5048bc','#24a9a7','#e775ae','#f09b34','#3068a9','#78a53e']
};
export const escapeXML=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const E=escapeXML;
const finite=v=>v!=null&&String(v).trim()!==''&&Number.isFinite(Number(v));
const fmt=x=>Number(x.toPrecision(4)).toLocaleString('en-US',{maximumFractionDigits:5});
const bounds=(a,zero=false)=>{
  let lo=zero?0:Infinity,hi=zero?0:-Infinity;
  for(const x of a){lo=Math.min(lo,x);hi=Math.max(hi,x)}
  return lo===hi?[lo-0.5,hi+0.5]:[lo,hi];
};
const scale=([a,b],p,q)=>x=>p+(q-p)*(x-a)/(b-a);
const groups=(rows,key)=>{
  const m=new Map();
  for(const r of rows){const k=String(r[key]??'').trim()||'(blank)';if(!m.has(k))m.set(k,[]);m.get(k).push(r)}
  return [...m];
};
export function sportOf(kind){
  return Object.keys(catalog).find(k=>Object.hasOwn(catalog[k],kind))||'Data charts';
}
export const spatial=k=>['scatter','bubble','heat','basketball','basketHeat','zones','football','fieldHeat','tennis','tennisHeat','serve','soccer','pitchHeat'].includes(k);
export function infer(rows){
  const cols=Object.keys(rows[0]||{});
  const find=re=>cols.find(c=>re.test(c.replace(/[ _-]/g,'')));
  const nums=cols.filter(c=>rows.slice(0,100).filter(r=>finite(r[c])).length>Math.min(100,rows.length)*.55);
  const x=find(/^(x|locx|shotx|landingx|ballx|startx|xcoord|xcoordinate|xposition|longitude|lon|bounc(e)?x|servex)$/i)||nums[0];
  const y=find(/^(y|locy|shoty|landingy|bally|starty|ycoord|ycoordinate|bouncey|servey|yposition|latitude|lat)$/i)||nums.find(c=>c!==x);
  const category=find(/^(player|team|category|type|stroke|playtype|name|label)$/i)||cols.find(c=>!nums.includes(c))||cols[0];
  return {x,y,category,text:find(/^(text|notes|description|comment|words)$/i)||category,
    group:find(/^(result|outcome|group|team|class|label|type)$/i)||'',value:find(/^(value|speed|points|score|yards|gain|count|weight|size)$/i)||nums.find(c=>c!==x&&c!==y)||y||x,
    made:find(/^(made|shotmadeflag|result|outcome|success)$/i)};
}
function surface(sport,w,h){
  const line=(a,b,c,d)=>`<path d="M${a*w} ${b*h}L${c*w} ${d*h}"/>`;
  const box=(x,y,b,d)=>`<rect x="${x*w}" y="${y*h}" width="${b*w}" height="${d*h}"/>`;
  const circle=(x,y,r)=>`<circle cx="${x*w}" cy="${y*h}" r="${r*w}"/>`;
  let marks='',fill='#ebf3f4',stroke='white';
  if(sport==='Tennis'){
    fill='#296b86';marks=line(0,.125,1,.125)+line(0,.875,1,.875)+line(.5,0,.5,1)+box(18/78,.125,42/78,.75)+line(18/78,.5,60/78,.5);
  }else if(sport==='Basketball'){
    fill='#f1d3a4';stroke='#9b6539';
    const r=23.75/50*w,a=.105*w,b=h/2,c=a+Math.sqrt(r*r-(.44*h)**2);
    marks=box(0,.34,.38,.32)+circle(.38,.5,.12)+circle(.105,.5,.015)+line(.08,.44,.08,.56)+
      `<path d="M0 ${.06*h}H${c}A${r} ${r} 0 0 1 ${c} ${.94*h}H0"/>`;
  }else if(sport==='Soccer'){
    fill='#277559';marks=line(.5,0,.5,1)+circle(.5,.5,.087)+box(0,.203,.157,.594)+box(.843,.203,.157,.594)+box(0,.365,.052,.27)+box(.948,.365,.052,.27);
  }else if(sport==='Football'){
    fill='#226b52';
    for(let i=1;i<24;i++){
      marks+=line(i/24,0,i/24,1);
      if(i%2===0&&i>2&&i<22)marks+=`<text x="${i*w/24}" y="33" stroke="none" fill="white">${Math.min(i-2,22-i)*5}</text>`;
    }
  }
  return '<rect width="'+w+'" height="'+h+'" fill="'+fill+'"/><g stroke="'+stroke+'" stroke-width="2" opacity=".84" fill="none">'+box(0,0,1,1)+marks+'</g>';
}
export function renderSVG(rows,options={}){
  if(!Array.isArray(rows)||!rows.length)throw Error('No rows match. Change the filter or dataset.');
  const o={kind:'bar',bins:14,...infer(rows),...options},k=o.kind;
  if(!Object.hasOwn(kinds,k))throw Error('Unknown chart type');
  const sport=sportOf(k),court=sport!=='Data charts',colors=Object.hasOwn(palettes,o.palette)?palettes[o.palette]:palettes.Lagoon;
  const bins=Math.min(50,Math.max(3,Math.round(+o.bins||14)));
  const categories=[...new Set(rows.map(r=>String(r[o.group]??'')))];
  const index=new Map(categories.map((v,i)=>[v,i]));
  let s='',used=rows.length,notes=[],legend=false;
  const text=(x,y,t,size=14,anchor='middle',fill='#465d66')=>`<text x="${x}" y="${y}" font-size="${size}" text-anchor="${anchor}" fill="${fill}">${E(t)}</text>`;
  const tip=(t,shape)=>`<g tabindex="0" role="img" aria-label="${E(t)}" data-tip="${E(t)}"><title>${E(t)}</title>${shape}</g>`;
  const color=r=>o.group?colors[index.get(String(r[o.group]??''))%colors.length]:colors[0];
  const rect=(x,y,w,h,c,rx=3)=>`<rect x="${x}" y="${y}" width="${Math.max(0,w)}" height="${Math.max(0,h)}" rx="${rx}" fill="${c}"/>`;
  const line=(x,y,a,b,c='#dae5e6',sw=1)=>`<path d="M${x} ${y}L${a} ${b}" stroke="${c}" stroke-width="${sw}"/>`;
  const axis=(domain,horizontal)=>{
    const pos=scale(domain,horizontal?82:394,horizontal?802:45);
    for(let i=0;i<6;i++){
      const n=domain[0]+(domain[1]-domain[0])*i/5,p=pos(n);
      s+=horizontal?text(p,417,fmt(n)):line(82,p,802,p)+text(73,p+5,fmt(n),13,'end');
    }
    return pos;
  };
  function requireData(n){if(!n)throw Error('No usable values. Check column mappings and coordinate range.');used=n}
  if(spatial(k)||k==='line'||k==='area'){
    let data=rows.filter(r=>finite(r[o.x])&&finite(r[o.y])&&(k!=='bubble'||finite(r[o.value])));
    requireData(data.length);
    const heat=k==='heat'||k.endsWith('Heat')||k==='zones';
    const dims={Basketball:[50,50],Tennis:[78,36],Football:[120,160/3],Soccer:[105,68]};
    const [w,h]=!court?[720,349]:sport==='Basketball'?[388,388]:sport==='Soccer'?[595,385]:[760,sport==='Tennis'?351:338];
    let X,Y;
    if(court){
      const [xmax,ymax]=o.units==='native'?dims[sport]:o.units==='percent'?[100,100]:[1,1];
      X=x=>x*w/xmax;Y=y=>(o.flip?1-y/ymax:y/ymax)*h;
      data=data.filter(r=>r[o.x]>=0&&r[o.x]<=xmax&&r[o.y]>=0&&r[o.y]<=ymax);
      requireData(data.length);
      notes.push('x 0–'+fmt(xmax)+' · y 0–'+fmt(ymax));
      s+='<g transform="translate('+(840-w)/2+' '+(222-h/2)+')">'+surface(sport,w,h);
    }else{
      const xx=axis(bounds(data.map(r=>+r[o.x])),true), yy=axis(bounds(data.map(r=>+r[o.y]),k==='area'),false);
      X=x=>xx(x)-82;Y=y=>yy(y)-45;
      s+=text(440,443,o.x)+text(82,26,o.y,14,'start')+'<g transform="translate(82 45)">';
    }
    let key='';
    if(k==='serve'){
      for(const x of [18/78,.5])for(const y of [.125,.5]){
        const n=data.filter(r=>X(+r[o.x])/w>=x&&X(+r[o.x])/w<x+21/78&&Y(+r[o.y])/h>=y&&Y(+r[o.y])/h<y+.375).length;
        key+=rect(x*w+6,y*h+6,44,23,'#143b50')+text(x*w+28,y*h+23,n,14,'middle','white');
      }
      notes.push('Count per service box');
    }
    if(heat){
      const cells=new Map(),ny=Math.max(2,Math.round(bins*h/w));
      let valid=0;
      for(const r of data){
        const outcome=String(r[o.made]??'').trim().toLowerCase();
        if(k==='zones'&&! /^(made|make|miss|missed|0|1|true|false|yes|no)$/.test(outcome))continue;
        const a=Math.max(0,Math.min(bins-1,Math.floor(X(+r[o.x])*bins/w))),b=Math.max(0,Math.min(ny-1,Math.floor(Y(+r[o.y])*ny/h)));
        const id=a+','+b,v=cells.get(id)||{a,b,n:0,made:0};
        v.n++;valid++;if(/^(made|make|1|true|yes)$/.test(outcome))v.made++;cells.set(id,v);
      }
      requireData(valid);
      const max=Math.max(...[...cells.values()].map(v=>v.n)),ramp=['#a1e3dd','#4bc5b4','#f1df71','#ff9952','#e64638'];
      for(const {a,b,n,made} of cells.values()){
        const z=k==='zones'?made/n:n/max;
        const label=k==='zones'?made+'/'+n+' made · '+Math.round(z*100)+'%':n+' events';
        s+=tip(label,'<g opacity=".88">'+rect(a*w/bins+.6,b*h/ny+.6,w/bins-1.2,h/ny-1.2,ramp[Math.min(4,Math.floor(z*5))],2)+'</g>');
      }
      key+=text(274,472,'0',13,'end')+ramp.map((c,i)=>rect(282+i*40,460,39,12,c,1)).join('')+text(490,472,k==='zones'?'100% made':max+' events',13,'start');
    }else{
      const connected=k==='line'||k==='area';
      if(connected){
        data.sort((a,b)=>a[o.x]-b[o.x]);
        const pts=data.map(r=>X(+r[o.x])+','+Y(+r[o.y])).join(' ');
        if(k==='area')s+='<polygon points="0,'+Y(0)+' '+pts+' '+w+','+Y(0)+'" fill="'+colors[0]+'" opacity=".15"/>';
        s+='<polyline points="'+pts+'" fill="none" stroke="'+colors[0]+'" stroke-width="3"/>';
      }
      const max=data.reduce((m,r)=>Math.max(m,Math.abs(+r[o.value])||0),1);
      legend=!!o.group&&!connected;
      if(data.length>3000)notes.push('First 3,000 markers');
      for(const r of data.slice(0,3000)){
        const radius=k==='bubble'?3+19*Math.sqrt(Math.abs(+r[o.value])/max):connected?3:5;
        const label=[o.group&&r[o.group],o.x+' '+r[o.x],o.y+' '+r[o.y],k==='bubble'&&o.value+' '+r[o.value]].filter(Boolean).join(' · ');
        s+=tip(label,`<circle cx="${X(+r[o.x])}" cy="${Y(+r[o.y])}" r="${radius}" fill="${connected?colors[0]:color(r)}" stroke="white" stroke-width="1.3" opacity=".9"/>`);
      }
    }
    s+='</g>'+key;
  }else if(k==='cloud'){
    const counts=new Map();
    for(const r of rows)for(const word of String(r[o.text]??'').toLowerCase().match(/[\p{L}\p{N}']+/gu)||[])counts.set(word,(counts.get(word)||0)+1);
    const ranked=[...counts].sort((a,b)=>b[1]-a[1]).slice(0,90),placed=[];
    if(!ranked.length)throw Error('Choose a column containing words.');
    for(const [i,[word,n]] of ranked.entries()){
      const size=Math.min(590/word.length,12+52*Math.sqrt(n/ranked[0][1])/(1+i*.04)),w=word.length*size*.69+12,h=size*1.25;
      if(size<9)continue;
      for(let j=0;j<1700;j++){
        const x=420+Math.cos(j*.35)*j*.29,y=224+Math.sin(j*.35)*j*.16;
        if(x<w/2||x>840-w/2||y<h/2||y>445-h/2||placed.some(p=>Math.abs(p.x-x)<(w+p.w)/2&&Math.abs(p.y-y)<(h+p.h)/2))continue;
        placed.push({x,y,w,h});s+=tip(word+' · '+n,text(x,y+size*.33,word,size,'middle',colors[i%colors.length]));break;
      }
    }
    notes.push(placed.length+' words shown');
  }else if(k==='box'){
    const data=rows.filter(r=>finite(r[o.value]));requireData(data.length);
    const y=axis(bounds(data.map(r=>+r[o.value])),false),gs=groups(data,o.category).slice(0,10);
    gs.forEach(([name,rs],i)=>{
      const x=82+(i+.5)*720/gs.length,v=rs.map(r=>+r[o.value]).sort((a,b)=>a-b);
      const q=[0,.25,.5,.75,1].map(a=>v[Math.round((v.length-1)*a)]);
      s+=tip(name+' · min / Q1 / median / Q3 / max · '+q.map(fmt).join(' / '),line(x,y(q[0]),x,y(q[4]),colors[0],2)+rect(x-24,y(q[3]),48,Math.max(2,y(q[1])-y(q[3])),colors[0])+line(x-25,y(q[2]),x+25,y(q[2]),'#fcb747',3))+text(x,420,name.slice(0,9));
    });
    notes.push('First 10 groups · '+o.value);
  }else{
    let values=[];
    if(k==='histogram'){
      const v=rows.filter(r=>finite(r[o.value])).map(r=>+r[o.value]);requireData(v.length);
      const [lo,hi]=bounds(v),step=(hi-lo)/bins;
      values=Array.from({length:bins},(_,i)=>[fmt(lo+i*step)+' – '+fmt(lo+(i+1)*step),0]);
      v.forEach(x=>values[Math.min(bins-1,Math.floor((x-lo)/step))][1]++);
    }else{
      const agg=k==='yards'?'mean':o.agg||'count';
      const data=rows.filter(r=>agg==='count'||finite(r[o.value]));requireData(data.length);
      values=groups(data,o.category).map(([label,rs])=>[label,agg==='count'?rs.length:rs.reduce((a,r)=>a+Number(r[o.value]),0)/(agg==='mean'?rs.length:1)]).sort((a,b)=>b[1]-a[1]);
      notes.push(agg==='count'?'Count':agg+' of '+o.value);
    }
    if(k==='donut'||k==='treemap'){
      if(values.some(v=>v[1]<0))throw Error('Choose a nonnegative measure for proportions.');
      const sum=values.reduce((a,v)=>a+v[1],0);
      if(!sum)throw Error('Proportions need a positive total.');
      if(values.length>8)values=[...values.slice(0,7),['Other',values.slice(7).reduce((a,v)=>a+v[1],0)]];
      let start=0,x=25,y=30,w=790,h=400;
      values.forEach(([name,n],i)=>{
        if(!n)return;
        const p=n/sum,c=colors[i%colors.length],label=name+' · '+fmt(n)+' ('+fmt(100*p)+'%)';
        if(k==='donut'){
          const length=2*Math.PI*143;
          s+=tip(label,`<circle transform="rotate(-90 245 227)" cx="245" cy="227" r="143" fill="none" stroke="${c}" stroke-width="67" stroke-dasharray="${p*length} ${length}" stroke-dashoffset="${-start*length}"/>`)+rect(475,65+i*42,14,14,c)+text(502,78+i*42,name.slice(0,21)+' · '+fmt(n),16,'start');
        }else{
          const f=p/(1-start),wide=w>=h,a=wide?w*f:w,b=wide?h:h*f;
          s+=tip(label,rect(x,y,a-3,b-3,c,6)+(a>62&&b>38?text(x+a/2,y+b/2,name.slice(0,Math.floor(a/10)),16,'middle','white'):''));
          if(wide){x+=a;w-=a}else{y+=b;h-=b}
        }
        start+=p;
      });
      if(k==='donut')s+=text(245,237,fmt(sum),34);
    }else{
      if(k!=='histogram'&&values.length>16){notes.push('Top 16');values=values.slice(0,16)}
      const Y=axis(bounds(values.map(v=>v[1]),true),false),step=720/values.length;
      values.forEach(([name,n],i)=>{
        const x=82+i*step;
        s+=tip(name+' · '+fmt(n),rect(x+step*.09,Math.min(Y(0),Y(n)),step*.82,Math.max(1,Math.abs(Y(0)-Y(n))),n<0?colors[1]:colors[0]));
        if(k!=='histogram'||i%Math.ceil(bins/7)===0)s+=text(x+step/2,418,(k==='histogram'?name.split(' – ')[0]:name).slice(0,Math.max(4,Math.floor(step/8))),13);
      });
    }
  }
  if(legend){
    const list=categories.slice(0,6);
    list.forEach((v,i)=>{const x=420-list.length*61+i*122;s+=rect(x,453,12,12,colors[i%colors.length])+text(x+17,464,v.slice(0,13),13,'start')});
    if(categories.length>6)notes.push('First 6 legend entries');
  }
  if(used!==rows.length)notes.push((rows.length-used)+' excluded');
  const title=String(o.title||kinds[k]).slice(0,62);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 552" role="group" aria-label="${E(title)}" font-family="system-ui,sans-serif" text-anchor="middle"><style>[data-tip]{cursor:pointer}[data-tip]:hover,[data-tip]:focus{filter:brightness(.78);outline:none}</style><rect width="840" height="552" fill="white"/>${text(24,32,title,21,'start','#133836')}<g transform="translate(0 35)">${s}</g>${text(420,538,[used.toLocaleString('en-US')+' rows',...notes].join(' · '),13)}</svg>`;
}
