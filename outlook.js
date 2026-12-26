// Rain, rivers and what-ifs: one timeline from 72 hours ago to 48 hours ahead, radar, and the If/Then table.
import {leaflet} from './map.js?v=20261226a';
const H=36e5,BIN=6*H,PAST=72*H,NEXT=48*H;
const $=i=>document.getElementById(i);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// Pompton River at Pompton Plains: feet on the gauge and cubic feet a second.
// 16.17 ft and up are USGS and NWS readings from past crests (2011 to 2024) and Dec 24, 2026. Lower points come from the flow scale on the NWS forecast chart.
const RATING=[[9,490],[9.5,780],[10,1200],[11,2000],[12,2900],[13,3800],[14,4900],[15,6100],[16.17,7625],[16.35,7879],[18.07,10500],[18.3,10900],[19.58,13075],[20.38,14549],[21.21,16154],[22.11,17710]];
const read=(t,x,a,b)=>{let i=1;while(i<t.length-1&&x>t[i][a])i++;const p=t[i-1],q=t[i];return p[b]+(x-p[a])/(q[a]-p[a])*(q[b]-p[b])};
export const flow=ft=>read(RATING,ft,0,1),level=cfs=>read(RATING,cfs,1,0);
const TOP=22.11;                // the highest level the table covers
const DAM_KNOWN=[55,70];        // releases on record: Oct 2012 (NJ Geological and Water Survey TM 18-1) and Aug 2021 (Newark's log)
const inch=v=>v<.05&&v>0?'under 0.1':v.toFixed(1);
const num=v=>v.toLocaleString('en-US'),round=(v,n)=>Math.round(v/n)*n;

export function rainfall(W,now){
 const r={past:null,next:null,pastBins:new Map(),nextBins:new Map()},add=(m,t,v)=>{const k=Math.floor(t/BIN)*BIN;m.set(k,(m.get(k)||0)+v)};
 if(W?.rain&&now-Date.parse(W.rain.last)<12*H){
  r.last=Date.parse(W.rain.last);r.gaps=W.rain.count<.9*PAST/9e5;r.past=0;
  for(const [t,v] of W.rain.hours){const k=Date.parse(t);if(k>=now-PAST-H&&k<=now){r.past+=v;add(r.pastBins,k,v)}}
 }
 if(W?.forecast&&now-Date.parse(W.forecast.updated)<24*H){
  r.updated=Date.parse(W.forecast.updated);
  let reach=now;
  for(const [s,h,v] of W.forecast.rain){
   const a=Date.parse(s),b=a+h*H;reach=Math.max(reach,b);
   const x=Math.max(a,now+NEXT),y=Math.min(b,now+NEXT+24*H);if(y>x)r.later=(r.later||0)+v*(y-x)/(b-a);   // the 24 hours after the 48-hour window
   for(let t=Math.max(a,now);t<Math.min(b,now+NEXT);){const e=Math.min(b,now+NEXT,(Math.floor(t/BIN)+1)*BIN),q=v*(e-t)/(b-a);r.next=(r.next||0)+q;add(r.nextBins,t,q);if(v/h>=.05/6)r.ends=e;t=e}
  }
  if(reach<now+NEXT-6*H)r.next=null;else r.next??=0;
  if(r.ends>=Math.min(now+NEXT,reach)-H)r.ends=null;   // Still raining when the window closes, so there's no end time to give.
  const cold=[];for(const [s,h,f] of W.forecast.temp){const a=Math.max(now,Date.parse(s)),b=Math.min(now+NEXT,Date.parse(s)+h*H);if(f<=32&&b>a){if(cold.length&&a-cold.at(-1)[1]<2*H)cold.at(-1)[1]=b;else cold.push([a,b])}}
  r.cold=cold[0];
 }
 return r;
}

// Each row: the condition, the result, the reasoning, and how sure it is. A row is left out when its data is missing.
export function whatIfs({M,W,rows,now,f}){
 const out=[],R=rainfall(W,now),P=M.PPPN4,S=M.SIGN4,B=M.PINN4;
 const top=g=>g.now||g.pk?Math.max(g.now?.[1]??-99,g.pk?.[1]??-99):null;
 const all=[P,S,B].filter(g=>g.pk),list=a=>a.length?`<ul>${a.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:'';
 const high=all.filter(g=>top(g)>=g.st.minor),rising=g=>g.pk&&g.now&&g.pk[0]>now&&g.pk[1]>g.now[1]+.05;
 const more=R.next==null?'':R.next<.05?'No real rain is forecast for the next 48 hours':`about ${inch(R.next)} in more${R.ends?`, mostly by ${f.when(R.ends)}`:''}`;

 if(all.length){
  const next=rows.filter(q=>q.k===1&&!q.early).map(q=>q.name),done=rows.filter(q=>q.k===0).length;
  out.push({c:'The rain falls as forecast',d:more&&(R.next<.05?more+'.':`That's ${more}.`),
   t:high.length?all.map(g=>`<b>${esc(g.at)}:</b> ${rising(g)?`${g.pk[1].toFixed(1)} ft at ${f.when(g.pk[0])}`:g.now&&g.rate>.02?`already at ${g.now[1].toFixed(1)} ft and still rising. The forecast peak was ${g.top[1].toFixed(1)} ft at ${f.when(g.top[0])}`:`near or past its peak, ${top(g).toFixed(1)} ft`} (${f.word(g,top(g)).toLowerCase()})`).join('<br>')+(next.length?`<p>Likely to flood next:</p>${list(next)}`:done?'<p>No further roads on the list are expected.</p>':''):'Neither river is forecast to reach flood stage.',
   w:'These are the official river forecasts. The river forecast center already counts the next 72 hours of expected rain in them.',s:'Official forecast'});
 }
 const gaps=[P,S,B].map(g=>{const v=top(g);if(v==null)return null;const q=rows.filter(x=>x.at===g.at&&x.lv>v+.001).sort((a,b)=>a.lv-b.lv)[0];return q&&{g,v,q,m:q.lv-v}}).filter(x=>x&&x.m<=1.5).sort((a,b)=>a.m-b.m),near=gaps[0];
 if(near){
  const same=rows.filter(x=>x.at===near.g.at&&x.lv===near.q.lv);
  out.push({c:`${near.g.river} at ${near.g.at} goes ${near.m.toFixed(1)} ft higher than ${near.g.pk&&near.g.pk[1]>=near.v?'its forecast peak':'it is now'}`,
   t:`It reaches ${near.q.lv} ft.${list(same.map(x=>`${x.name}: ${x.what.toLowerCase()}`))}`,
   w:`${near.g.pk?`The forecast peak is ${near.g.top[1].toFixed(1)} ft. `:''}${near.q.lv} ft is the next level on the National Weather Service's list.${near.g.now?` The river was at ${near.g.now[1].toFixed(2)} ft at ${f.when(near.g.now[0])}${Math.abs(near.g.rate)>=.02?`, ${near.g.rate>0?'rising':'falling'} ${Math.abs(near.g.rate).toFixed(2)} ft an hour`:''}.${near.q.early?` At that rate it gets there about ${f.when(Math.round(near.q.early/9e5)*9e5)}.`:''}`:''}`,s:near.q.early?'Official levels. The time is this page\'s estimate.':'Official levels, simple subtraction'});
 }
 const v=top(P),ups=W?.upstream&&now-Date.parse(W.upstream.at)<6*H?W.upstream:null;
 if(v!=null&&ups&&R.next!=null&&P.pk&&P.o.length){
  const start=Math.min(...P.o.map(p=>p[1])),rise=flow(v)-flow(Math.max(9,start)),rain=ups.avg+R.next;
  if(rain>=1&&rise>=1000){
   const per=rise/rain,mid=flow(v)+per,lo=Math.floor(level(flow(v)+per*.7)*2)/2,hi=Math.ceil(level(flow(v)+per*1.3)*2)/2,over=hi>TOP;
   const hit=rows.filter(x=>x.at===P.at&&x.lv>v&&x.lv<=level(mid));
   out.push({c:'1 inch more rain than forecast falls on the hills upstream, near the peak',
    t:`<b>Pompton Plains:</b> ${over?`above ${lo} ft`:`roughly ${lo} to ${hi} ft`} instead of ${v.toFixed(1)} (${f.word(P,level(mid)).toLowerCase()}).${hit.length?list(hit.map(x=>`${x.name}: ${x.what.toLowerCase()}`)):''}<p>The Passaic would also crest higher and stay up longer. This page can't put a number on that.</p>`,
    w:`This storm's rain upstream is about ${rain.toFixed(1)} in (${ups.avg.toFixed(1)} fallen, ${R.next.toFixed(1)} forecast). It's expected to lift the river from ${num(round(flow(Math.max(9,start)),100))} to ${num(round(flow(v),100))} cubic feet a second, or about ${num(round(per,100))} for each inch. One more inch makes about ${num(round(mid,100))}, and past floods show what level that is. The range allows 30% either way. Soaked ground could push it higher.`,s:'Rough estimate by this page'});
  }
 }
 const late=[S,B].filter(rising).sort((a,b)=>b.pk[0]-a.pk[0])[0];
 if(late&&late.pk[0]>now+6*H&&late.pk[1]>=late.st.action){
  const gap=R.ends?Math.round((late.pk[0]-R.ends)/H):null;
  out.push({c:'The rain stops, or the Pompton starts to fall',t:`<b>It isn't over.</b> The Passaic is still forecast to rise until about ${f.when(late.pk[0])}.`,
   w:`${gap>3?`Most of the forecast rain is over by ${f.when(R.ends)}, and the Passaic at ${late.at} peaks about ${gap} hours after that. `:''}That water has already fallen. It's still draining down a slow, flat river.`,s:'Official forecast'});
 }
 if(v!=null&&W?.dam&&now-Date.parse(W.dam.last)<3*H){
  const q=W.dam.now,F=flow(v),pc=x=>x/F*100,p1=pc(DAM_KNOWN[1]),l2=level(F+q),hit=rows.filter(x=>x.at===P.at&&x.lv>v&&x.lv<=l2),tr=W.dam.before?(q-W.dam.before)/W.dam.before:0;
  out.push({c:'Newark releases extra water from Charlotteburg Reservoir',
   t:`<b>At the release rates on record</b> (${DAM_KNOWN.join(' to ')} cubic feet a second): ${p1<1.5?'about 1%':`up to ${Math.round(p1)}%`} more water in the Pompton, ${level(F+DAM_KNOWN[1])-v<.1?'less than 0.1 ft':`about ${(level(F+DAM_KNOWN[1])-v).toFixed(1)} ft`}.<p><b>If the flow below the dam doubled:</b> about ${Math.round(pc(q))}% more water${F+q>17710?', to a level above this page\'s records':`, or roughly ${(l2-v).toFixed(1)} ft, to about ${l2.toFixed(1)} ft`}.</p>${hit.length?list(hit.map(x=>`${x.name}: ${x.what.toLowerCase()}`)):''}`,
   w:`About ${num(round(q,10))} cubic feet a second is passing just below the dam now${W.dam.before?` (${Math.abs(tr)<.05?'steady':`${tr>0?'up':'down'} ${Math.round(Math.abs(tr)*100)}%`} over 3 hours)`:''}. That compares with ${num(round(F,100))} in the Pompton at its peak. It assumes the extra water arrives right at the peak. The percent is water, not damage. A 1978 inspection describes a spillway gate that opened automatically as the lake rose. This page doesn't know if it still does, so a large flow could come without a notice.`,s:'What-if. This page gets no release notices.'});
 }
 return out;
}

let Lf,rmap,shots=[],playing=false,svgW=0,args=null;
const WMS='https://opengeo.ncep.noaa.gov/geoserver/conus/conus_bref_qcd/ows?service=WMS&version=1.1.1',BOX=[[39.3,-77],[42.5,-71.6]];
const shot=t=>{const P=Lf.CRS.EPSG3857,a=P.project(Lf.latLng(BOX[0])),b=P.project(Lf.latLng(BOX[1]));return `${WMS}&request=GetMap&layers=conus_bref_qcd&styles=&format=image/png&transparent=true&srs=EPSG:3857&width=980&height=${Math.round(980*(b.y-a.y)/(b.x-a.x))}&bbox=${[a.x,a.y,b.x,b.y].map(Math.round)}${t?`&time=${t}`:`&_=${Math.floor(Date.now()/3e5)}`}`};
// NOAA's newest picture comes back when no time is given. It doesn't say when it was taken, so the label only says when it was loaded.
function radar(){
 if(!rmap||playing)return;
 const o=Lf.imageOverlay(shot(),BOX,{opacity:.75,alt:'National Weather Service radar'});
 o.on('load',()=>{shots.forEach(s=>s.remove());shots=[o];$('rtime').textContent=`Newest radar picture, loaded ${args.f.when(Date.now())}.`;$('rplay').hidden=false});
 o.on('error',()=>{o.remove();if(!shots.length)$('rtime').textContent='Radar couldn\'t load. That doesn\'t mean it\'s dry.'});
 o.addTo(rmap);
}
async function play(){
 if(playing||!shots.length)return;playing=true;$('rplay').disabled=true;$('rplay').textContent='Loading…';
 const z=t=>new Date(t).toISOString().slice(0,19)+'Z',end=Math.floor(Date.now()/3e5)*3e5,want=[60,50,40,30,20,10].map(m=>end-m*6e4),label=$('rtime').textContent;
 const fr=(await Promise.all(want.map(t=>new Promise(ok=>{const o=Lf.imageOverlay(shot(`${z(t-24e4)}/${z(t)}`),BOX,{opacity:0});o.t=t;o.on('load',()=>ok(o));o.on('error',()=>ok(null));o.addTo(rmap);setTimeout(()=>ok(null),15000)})))).filter(Boolean);
 $('rplay').textContent='Playing';
 for(let n=0;n<3;n++)for(const o of [...fr,shots[0]]){for(const x of [...fr,shots[0]])x.setOpacity(x===o?.75:0);$('rtime').textContent=o===shots[0]?label:`Radar around ${args.f.when(o.t)}.`;await new Promise(r=>setTimeout(r,o===shots[0]?1300:450))}
 fr.forEach(o=>o.remove());playing=false;$('rplay').disabled=false;$('rplay').textContent='Play the past hour';
}
export async function start(){
 $('rplay').onclick=play;
 new ResizeObserver(()=>{const w=$('big').clientWidth;if(w!==svgW){svgW=w;args&&chart()}}).observe($('big'));
 try{
  Lf=await leaflet();
  rmap=Lf.map('radar',{zoomControl:false,dragging:false,scrollWheelZoom:false,doubleClickZoom:false,touchZoom:false,boxZoom:false,keyboard:false}).setView([40.92,-74.35],8);
  rmap.attributionControl.setPrefix('');
  Lf.tileLayer('https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}',{className:'rbase',attribution:'<a href="https://www.usgs.gov/programs/national-geospatial-program/national-map">USGS</a>, <a href="https://radar.weather.gov/">NOAA/NWS radar</a>'}).addTo(rmap);
  Lf.circleMarker([40.924,-74.302],{radius:7,color:'#fff',weight:3,fillColor:'#14191c',fillOpacity:1}).addTo(rmap).bindTooltip('Lincoln Park',{permanent:true,direction:'right',offset:[8,0],className:'rlabel'});
  new ResizeObserver(()=>rmap.invalidateSize()).observe($('radar'));
  if(args)radar();setInterval(()=>document.hidden||radar(),3e5);
 }catch{$('radar').replaceChildren();$('rtime').textContent='Radar couldn\'t load. That doesn\'t mean it\'s dry.'}
}

const LINES=[['PPPN4','Pompton','--series'],['SIGN4','Passaic, Singac','--pass1'],['PINN4','Passaic, Pine Brook','--pass2']];
function chart(){
 const {M,W,f}=args,now=Date.now(),R=rainfall(W,now),svg=$('big'),w=svg.clientWidth;if(!w)return;
 const L=34,r=12,x0=now-PAST,x1=now+NEXT,X=t=>L+(t-x0)/(x1-x0)*(w-L-r),RT=30,RB=112,T=158,BT=360,HH=388;
 svg.setAttribute('height',HH);
 const past=[...R.pastBins].filter(b=>b[0]+BIN>x0),next=[...R.nextBins],most=Math.max(.5,...past.map(([k,v])=>v+(R.nextBins.get(k)||0)),...next.map(b=>b[1])),rs=[.25,.5,1,2,5].find(s=>most/s<=3)||5,ry=v=>RB-v/(Math.ceil(most*1.12/rs)*rs)*(RB-RT);
 let s='<defs><pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V5" stroke="var(--rain)" stroke-width="2.4"/></pattern></defs>';
 s+=`<text x="0" y="14" class="v">Rain, inches in each 6 hours</text><text x="0" y="${T-19}" class="v">Rivers, feet above or below flood stage</text>`;
 for(let v=0;v<=Math.ceil(most*1.12/rs)*rs+.001;v+=rs)if(ry(v)>=RT-1)s+=`<path d="M${L} ${ry(v)}H${w-r}" stroke="var(--line)"/><text x="${L-6}" y="${ry(v)+5}" text-anchor="end">${+v.toFixed(2)}</text>`;
 const bar=(k,y,v,fill)=>{const a=Math.max(L,X(k)+1.5),b=Math.min(w-r,X(k+BIN)-1.5);return b>a&&v>.004?`<rect x="${a}" y="${ry(y+v)}" width="${b-a}" height="${Math.max(1.5,ry(y)-ry(y+v))}" rx="2" ${fill}/>`:''};
 for(const [k,v] of past)s+=bar(k,0,v,'fill="var(--rain)"');
 for(const [k,v] of next)s+=bar(k,R.pastBins.get(k)||0,v,'fill="url(#hatch)" stroke="var(--rain)" stroke-width="1.5"');
 const tag=(a,g=()=>0)=>{const b=a.reduce((m,q)=>!m||q[1]>m[1]?q:m,null);if(b&&b[1]>=.05)s+=`<text class="v" x="${Math.min(w-r-10,Math.max(L+12,X(b[0]+BIN/2)))}" y="${ry(b[1]+g(b[0]))-5}" text-anchor="middle">${b[1].toFixed(1)}</text>`};
 tag(past.filter(([k])=>!(R.nextBins.get(k)>.004)));tag(next.filter(([k])=>k>now),()=>0);
 if(R.past==null)s+=`<text x="${X(now-PAST/2)}" y="${RB-30}" text-anchor="middle">No rain readings</text>`;
 if(R.next==null)s+=`<text x="${X(now+NEXT/2)}" y="${RB-30}" text-anchor="middle">No forecast</text>`;
 const D=LINES.map(([id,name,col])=>{const g=M[id],z=g.st.minor,o=g.o.filter(p=>p[0]>=x0).map(p=>[p[0],p[1]-z,p[1]]),h=g.f.filter(p=>p[0]>(g.now?.[0]??0)).map(p=>[p[0],p[1]-z,p[1]]),fw=h.filter(p=>p[0]<=x1),nx=h.find(p=>p[0]>x1),l=fw.at(-1);
  if(nx&&l)fw.push([x1,l[1]+(nx[1]-l[1])*(x1-l[0])/(nx[0]-l[0]),l[2]+(nx[2]-l[2])*(x1-l[0])/(nx[0]-l[0])]);return{id,name,col,g,o,fw}});
 const vals=D.flatMap(d=>[...d.o,...d.fw].map(p=>p[1])),hi=Math.max(1,...vals)+.9,lo=Math.min(-1,...vals)-.3,st=[1,2,5].find(q=>(hi-lo)/q<=7)||5,Y=v=>T+(hi-v)/(hi-lo)*(BT-T);
 for(let v=Math.ceil(lo/st)*st;v<=hi;v+=st)s+=`<path d="M${L} ${Y(v)}H${w-r}" stroke="var(--line)"/><text x="${L-6}" y="${Y(v)+5}" text-anchor="end">${v>0?'+':v<0?'−':''}${Math.abs(v)}</text>`;
 for(let t=Math.ceil(x0/H)*H;t<x1;t+=H)if(f.hour(t)===0)s+=`<path d="M${X(t)} ${RT}V${RB}M${X(t)} ${T}V${BT}" stroke="var(--line)"/>${X(t)<w-34?`<text x="${X(t)+4}" y="${HH-9}">${f.day(t)}</text>`:''}`;
 s+=`<path d="M${L} ${Y(0)}H${w-r}" stroke="var(--ink)" stroke-width="2"/><text class="v" x="${L+4}" y="${Y(0)-6}">Flood stage</text>`;
 s+=`<rect x="${X(now)}" y="${RT-6}" width="${w-r-X(now)}" height="${BT-RT+6}" fill="var(--series)" opacity=".06"/><path d="M${X(now)} ${RT-6}V${BT}" stroke="var(--ink)" stroke-width="1.5"/><text class="v" x="${X(now)+5}" y="${RT+4}">Now</text>`;
 const path=a=>a.map((p,i)=>(i?'L':'M')+X(p[0]).toFixed(1)+' '+Y(p[1]).toFixed(1)).join('');
 for(const d of D){const c=`fill="none" stroke="var(${d.col})" stroke-width="2.5" stroke-linejoin="round"`;if(d.o.length>1)s+=`<path d="${path(d.o)}" ${c}/>`;if(d.fw.length)s+=`<path d="${path((d.o.length?[d.o.at(-1)]:[]).concat(d.fw))}" ${c} stroke-dasharray="3 4"/>`}
 const boxes=[];for(const d of D){const p=d.fw.reduce((m,q)=>!m||q[1]>m[1]?q:m,null);if(!p||d.g.now&&p[2]<=d.g.now[1])continue;
  const tx=p[2].toFixed(1)+' ft',e=X(p[0])>w-60,wd=52,x=e?X(p[0]):Math.abs(X(p[0])-X(now))<34?X(now)+5+wd/2:X(p[0]);let y=Y(p[1])-11;const bx=()=>[e?w-r-wd:x-wd/2,y-13,e?w-r:x+wd/2,y+3],hit=b=>boxes.some(q=>b[0]<q[2]&&b[2]>q[0]&&b[1]<q[3]&&b[3]>q[1]);if(hit(bx()))y=Y(p[1])+22;while(hit(bx())&&y<BT-6)y+=8;boxes.push(bx());
  s+=`<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="5" fill="var(${d.col})" stroke="var(--bg)" stroke-width="2"/><text class="v" x="${e?w-r:x}" y="${y}" text-anchor="${e?'end':'middle'}">${tx}</text>`}
 svg.innerHTML=s+`<path class="hair" stroke="var(--ink)" style="display:none"/>`;
 const key=(d,p)=>`<svg width="26" height="8" aria-hidden="true"><path d="M0 4h26" stroke="var(${d.col})" stroke-width="3"/></svg>${esc(d.name)}${p?`: ${p}`:''}`;
 $('bigkey').innerHTML=D.map(d=>`<span>${key(d,d.g.now?`${d.g.now[1].toFixed(1)} ft now`:'no reading')}</span>`).join('')+'<span><i class="sq"></i>Rain measured</span><span><i class="sq f"></i>Rain forecast</span><span><svg width="26" height="8" aria-hidden="true"><path d="M0 4h26" stroke="var(--soft)" stroke-width="3" stroke-dasharray="3 4"/></svg>River forecast</span>';
 const at=(d,t)=>{const a=[...d.o,...d.fw];if(!a.length||t<a[0][0]-H||t>a.at(-1)[0]+3*H)return null;let i=a.findIndex(p=>p[0]>=t);if(i<0)return a.at(-1)[2];if(!i)return a[0][2];const p=a[i-1],q=a[i];return p[2]+(q[2]-p[2])*(t-p[0])/(q[0]-p[0])};
 const tip=svg.nextElementSibling,hair=svg.querySelector('.hair');
 svg.onpointermove=svg.onpointerdown=e=>{const t=Math.max(x0,Math.min(x1,x0+(e.clientX-svg.getBoundingClientRect().left-L)/(w-L-r)*(x1-x0))),k=Math.floor(t/BIN)*BIN,rain=(R.pastBins.get(k)||0)+(R.nextBins.get(k)||0),x=X(t);
  hair.setAttribute('d',`M${x} ${RT}V${BT}`);hair.style.display='';tip.innerHTML=`<b>${f.when(Math.round(t/9e5)*9e5)}</b>${t>now?' forecast':''}<br>Rain in these 6 hours: ${rain.toFixed(2)} in${D.map(d=>{const v=at(d,t);return v==null?'':`<br>${esc(d.name)}: ${v.toFixed(1)} ft`}).join('')}`;
  tip.style.display='block';tip.style.left=Math.max(0,Math.min(w-tip.offsetWidth,x>w/2?x-tip.offsetWidth-10:x+10))+'px';tip.style.top='34px'};
 svg.onpointerleave=()=>{hair.style.display='none';tip.style.display='none'};
 const cells=[];for(let k=Math.ceil(x0/BIN)*BIN;k<x1;k+=BIN){const p=R.pastBins.get(k),q=R.nextBins.get(k);cells.push(`<tr><td>${f.when(k)}${k+BIN>now?', forecast':''}</td><td>${p==null&&q==null?'No data':((p||0)+(q||0)).toFixed(2)}</td>${D.map(d=>{const v=at(d,k+BIN);return `<td>${v==null?'':v.toFixed(1)}</td>`}).join('')}</tr>`)}
 $('bigtable').innerHTML=`<table><tr><th>6 hours from</th><th>Rain (in)</th>${D.map(d=>`<th>${esc(d.name)} (ft)</th>`).join('')}</tr>${cells.join('')}</table><p class="small soft">River levels are at the end of each 6 hours.</p>`;
}
export function update(a){
 const first=!args;args=a;const {M,W,f}=a,now=Date.now(),R=rainfall(W,now),u=W?.upstream;
 $('lead').innerHTML=!W?'Loading rain…':`${R.past==null?'<b>No recent rain readings.</b>':`<b>${R.past.toFixed(1)} inches</b> of rain fell in Lincoln Park in the past 72 hours.`} ${R.next==null?'<b>No rain forecast available.</b>':R.next<.05?'<b>No real rain</b> is forecast for the next 48 hours.':`<b>${inch(R.next)} inches</b> more is forecast in the next 48${R.ends?`, mostly by ${f.when(R.ends)}`:''}.`}${R.next!=null&&R.later>=.1?` <b>Another ${R.later.toFixed(1)} inches</b> is forecast in the 24 hours after that.`:''}`;
 $('leadsub').innerHTML=!W?'':[u?`Upstream, where the Pompton gets its water, ${u.n} gauges averaged ${u.avg.toFixed(1)} inches (${u.min.toFixed(1)} to ${u.max.toFixed(1)}).`:'',R.gaps?'The Lincoln Park gauge missed some readings, so the true total may be higher.':'',R.past==null||R.next==null?'Missing data doesn\'t mean there is no risk.':''].filter(Boolean).join(' ');
 $('cold').hidden=!R.cold;if(R.cold)$('cold').textContent=`Below freezing from about ${f.when(R.cold[0])} to ${f.when(R.cold[1])}. Water left on roads can turn to ice.`;
 $('rsrc').innerHTML=`${R.last?`Rain measured by the <a href="https://waterdata.usgs.gov/monitoring-location/USGS-405529074180901/">USGS gauge in Lincoln Park</a>, last reading ${f.when(R.last)}${now-R.last>3*H?', which is old':''}. `:''}${R.updated?`Forecast by the <a href="https://forecast.weather.gov/MapClick.php?lat=40.9243&lon=-74.3021">National Weather Service</a>, updated ${f.when(R.updated)}.`:''}`;
 chart();
 const rows=whatIfs({M,W,rows:a.rows,now,f});
 const aged=Object.values(M).filter(g=>g.now&&now-g.now[0]>1.5*H);
 $('ifs').innerHTML=(aged.length?`<div class="flag">These use old readings from ${aged.map(g=>`${esc(g.at)} (${f.when(g.now[0])})`).join(', ')}. Conditions may have changed.</div>`:'')+(rows.length?`<table class="ifs"><thead><tr><th>If</th><th>Then</th><th>Why</th></tr></thead><tbody>${rows.map(q=>`<tr><td data-l="If"><b>${esc(q.c)}</b>${q.d?`<p>${esc(q.d)}</p>`:''}</td><td data-l="Then">${q.t}</td><td data-l="Why">${esc(q.w)}<p class="sure">${esc(q.s)}</p></td></tr>`).join('')}</tbody></table>`:'<p>Not enough data to work these out right now. That doesn\'t mean there is no risk.</p>');
 if(first&&rmap)radar();
}
