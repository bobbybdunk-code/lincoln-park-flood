// Rain, the next three days, radar and the If/Then table.
import {RANK,TONE,WORD} from './gauges.js';
import {cat,listedAs} from './status.js';
import {$,H,esc,leaflet,when,tag,icon} from './util.js';
import {phone} from './views.js';
export const BIN=6*H,PAST=72*H;
const word=(g,v)=>WORD[cat(g,v)];

// Pompton River at Pompton Plains: feet on the gauge and cubic feet a second.
// 16.17 ft and up are USGS and NWS readings from past crests (2011 to 2024) and Dec 24, 2026. Lower points come from the flow scale on the NWS forecast chart.
const RATING=[[9,490],[9.5,780],[10,1200],[11,2000],[12,2900],[13,3800],[14,4900],[15,6100],[16.17,7625],[16.35,7879],[18.07,10500],[18.3,10900],[19.58,13075],[20.38,14549],[21.21,16154],[22.11,17710]];
const read=(t,x,a,b)=>{let i=1;while(i<t.length-1&&x>t[i][a])i++;const p=t[i-1],q=t[i];return p[b]+(x-p[a])/(q[a]-p[a])*(q[b]-p[b])};
export const flow=ft=>read(RATING,ft,0,1),level=cfs=>read(RATING,cfs,1,0);
const TOP=22.11;                // the highest level the table covers
const DAM_KNOWN=[55,70];        // releases on record: Oct 2012 (NJ Geological and Water Survey TM 18-1) and Aug 2021 (Newark's log)
const inch=v=>v<.05&&v>0?'under 0.1':v.toFixed(1);
const num=v=>v.toLocaleString('en-US'),round=(v,n)=>Math.round(v/n)*n;

// Rain in the past `h` hours from the hourly totals. The oldest hour counts only for the part inside the window.
export const fallen=(W,now,h)=>W?.rain&&now-Date.parse(W.rain.last)<12*H?W.rain.hours.reduce((n,[t,v])=>{const k=Date.parse(t);return n+(k>now?0:v*Math.max(0,Math.min(1,(k+H-now+h*H)/H)))},0):null;
export function rainfall(W,now,NEXT=48*H){
 const r={past:null,next:null,pastBins:new Map(),nextBins:new Map()},add=(m,t,v)=>{const k=Math.floor(t/BIN)*BIN;m.set(k,(m.get(k)||0)+v)};
 if(W?.rain&&now-Date.parse(W.rain.last)<12*H){
  r.last=Date.parse(W.rain.last);r.gaps=W.rain.count<.9*PAST/9e5;r.past=fallen(W,now,72);
  for(const [t,v] of W.rain.hours){const k=Date.parse(t);if(k>=now-PAST-H&&k<=now)add(r.pastBins,k,v)}
 }
 if(W?.forecast&&now-Date.parse(W.forecast.updated)<24*H){
  r.updated=Date.parse(W.forecast.updated);
  let reach=now;
  for(const [s,h,v] of W.forecast.rain){
   const a=Date.parse(s),b=a+h*H;reach=Math.max(reach,b);
   for(let t=Math.max(a,now);t<Math.min(b,now+NEXT);){const e=Math.min(b,now+NEXT,(Math.floor(t/BIN)+1)*BIN),q=v*(e-t)/(b-a);r.next=(r.next||0)+q;add(r.nextBins,t,q);if(v/h>=.05/6){r.starts??=t;r.ends=e}t=e}
  }
  r.reach=reach;r.known=r.next||0;   // The rain forecast can stop short of the window. `known` is the rain up to where it stops.
  if(reach<now+NEXT-6*H)r.next=null;else r.next??=0;
  if(r.ends>=Math.min(now+NEXT,reach)-H)r.ends=null;   // Still raining when the window or the forecast stops, so there's no end time to give.
  const cold=[];for(const [s,h,f] of W.forecast.temp){const a=Math.max(now,Date.parse(s)),b=Math.min(now+NEXT,Date.parse(s)+h*H);if(f<=32&&b>a){if(cold.length&&a-cold.at(-1)[1]<2*H)cold.at(-1)[1]=b;else cold.push([a,b])}}
  r.cold=cold.find(c=>c[1]-now>H);   // Skips a freeze that's about to end.
 }
 return r;
}

// Each row: the condition, the result, the reasoning, and how sure it is. A row is left out when its data is missing.
export function whatIfs({M,W,rows,now}){
 const out=[],R=rainfall(W,now),P=M.PPPN4,every=Object.values(M),passaic=every.filter(g=>g!==P);
 const top=g=>g.now||g.pk?Math.max(g.now?.[1]??-99,g.pk?.[1]??-99):null;
 const all=every.filter(g=>g.pk),list=a=>a.length?`<ul>${a.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:'';
 const high=all.filter(g=>top(g)>=g.st.minor),rising=g=>g.pk&&g.now&&g.pk[0]>now&&g.pk[1]>g.now[1]+.05&&!g.passed;
 const R3=rainfall(W,now,72*H),more=R3.next==null?'':R3.next<.05?'No real rain is forecast for the next 72 hours':`about ${inch(R3.next)} in more in the next 72 hours${R3.ends?`, mostly by ${when(R3.ends)}`:''}`;

 if(all.length){
  const next=rows.filter(q=>q.k===1&&!q.early).map(q=>q.name),done=rows.filter(q=>q.k===0).length;
  out.push({c:'The rain falls as forecast',d:more&&(R3.next<.05?more+'.':`That's ${more}.`),
   t:high.length?all.map(g=>`<b>${esc(g.at)}:</b> ${rising(g)?`${g.pk[1].toFixed(1)} ft at ${when(g.pk[0])}${g.open?', and still rising when the forecast ends':''}`:g.now&&g.rate>.02?`already at ${g.now[1].toFixed(1)} ft and still rising. The forecast peak ${g.top[0]>now?'is':'was'} ${g.top[1].toFixed(1)} ft at ${when(g.top[0])}`:g.trend==='falling'?`falling, now ${g.now[1].toFixed(1)} ft`:`near or past its peak, ${top(g).toFixed(1)} ft`} (${word(g,top(g)).toLowerCase()})${g.again?`. Then forecast to rise again, to ${g.again.to[1].toFixed(1)} ft at ${when(g.again.to[0])}${g.again.open?', and still rising when the forecast ends':''}`:''}`).join('<br>')+(next.length?`<p>Likely to flood next:</p>${list(next)}`:done?`<p>No further roads on the list are expected${all.some(g=>g.open&&rising(g)||g.again?.open)?' before the forecast ends':''}.</p>`:''):'Neither river is forecast to reach flood stage.',
   w:'These are the official river forecasts. The river forecast center already counts the next 72 hours of expected rain in them.',s:'Official forecast',x:'Forecast'});
 }
 // The next listed level at each gauge, leaving out ones the river reached in the past two days.
 const gaps=every.map(g=>{const v=top(g);if(v==null)return null;const q=rows.filter(x=>x.at===g.at&&x.k!==0&&x.lv>v+.001).sort((a,b)=>a.lv-b.lv)[0];return q&&{g,v,q,m:q.lv-v}}).filter(x=>x&&x.m<=1.5).sort((a,b)=>a.m-b.m),near=gaps[0];
 if(near){
  const same=rows.filter(x=>x.at===near.g.at&&x.lv===near.q.lv);
  out.push({c:`${near.g.river} at ${near.g.at} goes ${near.m<.1?'less than 0.1':near.m.toFixed(1)} ft higher than ${near.g.pk&&near.g.pk[1]>=near.v?near.g.open?'the last level in its forecast':'its forecast peak':'it is now'}`,
   t:`It reaches ${near.q.lv} ft.${list(same.map(x=>`${x.name}: ${listedAs(x).toLowerCase()}`))}`,
   w:`${near.g.pk?near.g.open&&near.g.top[0]===near.g.pk[0]?`The forecast ends at ${near.g.top[1].toFixed(1)} ft, still rising. `:`The forecast peak ${near.g.top[0]>now?'is':'was'} ${near.g.top[1].toFixed(1)} ft. `:''}${near.q.lv} ft is the next level on the National Weather Service's list.${near.g.now?` The river was at ${near.g.now[1].toFixed(2)} ft at ${when(near.g.now[0])}${Math.abs(near.g.rate)>=.02?`, ${near.g.rate>0?'rising':'falling'} ${Math.abs(near.g.rate).toFixed(2)} ft an hour`:''}.${near.q.early?` At that rate it gets there about ${when(Math.round(near.q.early/9e5)*9e5)}.`:''}`:''}`,s:near.q.early?'Official levels. The time is this page\'s estimate.':'Official levels, simple subtraction',x:'Calculated'});
 }
 const v=top(P),ups=W?.upstream&&now-Date.parse(W.upstream.at)<6*H?W.upstream:null;
 if(v!=null&&ups&&R.next!=null&&P.pk&&P.o.length){
  const start=Math.min(...P.o.map(p=>p[1])),rise=flow(v)-flow(Math.max(9,start)),rain=ups.avg+R.next;
  if(rain>=1&&rise>=1000){
   const per=rise/rain,mid=flow(v)+per,lo=Math.floor(level(flow(v)+per*.7)*2)/2,hi=Math.ceil(level(flow(v)+per*1.3)*2)/2,over=hi>TOP;
   const hit=rows.filter(x=>x.at===P.at&&x.lv>v&&x.lv<=level(mid));
   out.push({c:'1 inch more rain than forecast falls on the hills upstream, near the peak',
    t:`<b>Pompton Plains:</b> ${over?`above ${lo} ft`:`roughly ${lo} to ${hi} ft`} instead of ${v.toFixed(1)} (${word(P,level(mid)).toLowerCase()}).${hit.length?list(hit.map(x=>`${x.name}: ${listedAs(x).toLowerCase()}`)):''}<p>The Passaic would also crest higher and stay up longer. This page can't put a number on that.</p>`,
    w:`This storm's rain upstream is about ${rain.toFixed(1)} in (${ups.avg.toFixed(1)} fallen, ${R.next.toFixed(1)} forecast). It's expected to lift the river from ${num(round(flow(Math.max(9,start)),100))} to ${num(round(flow(v),100))} cubic feet a second, or about ${num(round(per,100))} for each inch. One more inch makes about ${num(round(mid,100))}, and past floods show what level that is. The range allows 30% either way. Soaked ground could push it higher.`,s:'Rough estimate by this page. Not tested against past floods yet.',x:'Experimental'});
  }
 }
 const late=passaic.filter(rising).sort((a,b)=>b.pk[0]-a.pk[0])[0];
 if(late&&late.pk[0]>now+6*H&&late.pk[1]>=late.st.action){
  const gap=R.ends?Math.round((late.pk[0]-R.ends)/H):null,name=`The Passaic${late.down?` at ${late.at}`:''}`;
  out.push({c:'The rain stops, or the Pompton starts to fall',t:`<b>It isn't over.</b> ${late.open?`${name} is forecast to still be rising at ${when(late.pk[0])}, when the forecast ends.`:`${name} is still forecast to rise until about ${when(late.pk[0])}.`}`,
   w:`${gap>3?`Most of the forecast rain is over by ${when(R.ends)}, and the Passaic at ${late.at} ${late.open?'is still rising':'peaks'} about ${gap} hours after that. `:''}That water has already fallen. It's still draining down a slow, flat river.`,s:'Official forecast',x:'Forecast'});
 }
 if(v!=null&&W?.dams?.DAM&&now-Date.parse(W.dams.DAM.last)<3*H){
  const q=W.dams.DAM.now,F=flow(v),pc=x=>x/F*100,p1=pc(DAM_KNOWN[1]),l2=level(F+q),hit=rows.filter(x=>x.at===P.at&&x.lv>v&&x.lv<=l2),tr=W.dams.DAM.before?(q-W.dams.DAM.before)/W.dams.DAM.before:0;
  out.push({c:'Newark releases extra water from Charlotteburg Reservoir',
   t:`<b>At the release rates on record</b> (${DAM_KNOWN.join(' to ')} cubic feet a second): ${p1<1.5?'about 1%':`up to ${Math.round(p1)}%`} more water in the Pompton, ${level(F+DAM_KNOWN[1])-v<.1?'less than 0.1 ft':`about ${(level(F+DAM_KNOWN[1])-v).toFixed(1)} ft`}.<p><b>If the flow below the dam doubled:</b> about ${Math.round(pc(q))}% more water${F+q>17710?', to a level above this page\'s records':`, or roughly ${(l2-v).toFixed(1)} ft, to about ${l2.toFixed(1)} ft`}.</p>${hit.length?list(hit.map(x=>`${x.name}: ${listedAs(x).toLowerCase()}`)):''}`,
   w:`About ${num(round(q,10))} cubic feet a second is passing just below the dam now${W.dams.DAM.before?` (${Math.abs(tr)<.05?'steady':`${tr>0?'up':'down'} ${Math.round(Math.abs(tr)*100)}%`} over 3 hours)`:''}. That compares with ${num(round(F,100))} in the Pompton at its peak. It assumes the extra water arrives right at the peak. The percent is water, not damage. A 1978 inspection describes a spillway gate that opened automatically as the lake rose. This page doesn't know if it still does, so a large flow could come without a notice.`,s:'What-if. This page gets no release notices.',x:'Experimental'});
 }
 return out;
}

// The next 72 hours in three parts: rain, temperature, wind, each river's highest forecast and how many listed road levels are due.
export function days({M,W,rows,now}){
 const ok=W?.forecast&&now-Date.parse(W.forecast.updated)<24*H?W.forecast:null;
 const inside=(list,a,b)=>(list||[]).filter(([s,h])=>{const t=Date.parse(s);return t<b&&t+h*H>a}).map(x=>x[2]);
 const covered=(list,b)=>(list||[]).some(([s,h])=>Date.parse(s)+h*H>=b-6*H);
 return [0,1,2].map(i=>{
  const a=now+i*24*H,b=a+24*H,d={a,b,rain:null,lo:null,hi:null,gust:null,chance:null,roads:rows.filter(r=>r.k===1&&r.o>=a&&r.o<b).length};
  if(ok&&covered(ok.rain,b)){d.rain=0;for(const [s,h,v] of ok.rain){const t=Date.parse(s),e=t+h*H;d.rain+=v*Math.max(0,Math.min(e,b)-Math.max(t,a))/(e-t)}}
  if(ok&&covered(ok.temp,b)){const t=inside(ok.temp,a,b);if(t.length){d.lo=Math.min(...t);d.hi=Math.max(...t)}}
  if(ok&&covered(ok.gust,b)){const t=inside(ok.gust,a,b);if(t.length)d.gust=Math.max(...t)}
  if(ok&&covered(ok.chance,b)){const t=inside(ok.chance,a,b);if(t.length)d.chance=Math.max(...t)}
  d.rivers=Object.values(M).map(g=>{
   const s=g.ahead.length?(g.now?[g.now]:[]).concat(g.ahead):[],end=s.at(-1)?.[0];
   if(!s.length||end<a+12*H)return{g,v:null};   // Needs at least half the period. A forecast that stops partway says where it stops.
   const stop=end<b-6*H?end:null;
   const at=t=>{const j=s.findIndex(p=>p[0]>=t);if(j<0)return s.at(-1)[1];if(!j)return s[0][1];const p=s[j-1],q=s[j];return p[1]+(q[1]-p[1])*(t-p[0])/(q[0]-p[0])};
   const v=Math.max(i||!g.now?at(a):g.now[1],at(Math.min(b,end)),...s.filter(p=>p[0]>=a&&p[0]<=b).map(p=>p[1]));return{g,v,c:cat(g,v),stop};
  });
  return d;
 });
}

let Lf,rmap,shots=[],playing=false;
const WMS='https://opengeo.ncep.noaa.gov/geoserver/conus/conus_bref_qcd/ows?service=WMS&version=1.1.1',BOX=[[39.3,-77],[42.5,-71.6]];
const shot=t=>{const P=Lf.CRS.EPSG3857,a=P.project(Lf.latLng(BOX[0])),b=P.project(Lf.latLng(BOX[1]));return `${WMS}&request=GetMap&layers=conus_bref_qcd&styles=&format=image/png&transparent=true&srs=EPSG:3857&width=980&height=${Math.round(980*(b.y-a.y)/(b.x-a.x))}&bbox=${[a.x,a.y,b.x,b.y].map(Math.round)}${t?`&time=${t}`:`&_=${Math.floor(Date.now()/3e5)}`}`};
// NOAA's newest picture comes back when no time is given. It doesn't say when it was taken, so the label only says when it was loaded.
function radar(){
 if(!rmap||playing||!$('radar').clientWidth)return;   // On phones the radar loads when its view opens.
 const o=Lf.imageOverlay(shot(),BOX,{opacity:.75,alt:'National Weather Service radar'});
 o.on('load',()=>{shots.forEach(s=>s.remove());shots=[o];$('rtime').textContent=`Latest radar imagery refreshed as of ${when(Date.now())}.`;$('rtime').classList.add('dis');$('rplay').hidden=false});
 o.on('error',()=>{o.remove();if(!shots.length)$('rtime').textContent='Radar couldn\'t load. That doesn\'t mean it\'s dry.'});
 o.addTo(rmap);
}
async function play(){
 if(playing||!shots.length)return;playing=true;$('rplay').disabled=true;$('rplay').textContent='Loading…';
 const z=t=>new Date(t).toISOString().slice(0,19)+'Z',end=Math.floor(Date.now()/3e5)*3e5,want=[60,50,40,30,20,10].map(m=>end-m*6e4),label=$('rtime').textContent;
 const fr=(await Promise.all(want.map(t=>new Promise(ok=>{const o=Lf.imageOverlay(shot(`${z(t-24e4)}/${z(t)}`),BOX,{opacity:0});o.t=t;o.on('load',()=>ok(o));o.on('error',()=>ok(null));o.addTo(rmap);setTimeout(()=>ok(null),15000)})))).filter(Boolean);
 $('rplay').textContent='Playing';
 for(let n=0;n<3;n++)for(const o of [...fr,shots[0]]){for(const x of [...fr,shots[0]])x.setOpacity(x===o?.75:0);$('rtime').textContent=o===shots[0]?label:`Radar around ${when(o.t)}.`;await new Promise(r=>setTimeout(r,o===shots[0]?1300:450))}
 fr.forEach(o=>o.remove());playing=false;$('rplay').disabled=false;$('rplay').textContent='Play the past hour';
}
export async function start(){
 $('rplay').onclick=play;
 try{
  Lf=await leaflet();
  rmap=Lf.map('radar',{zoomControl:false,dragging:false,scrollWheelZoom:false,doubleClickZoom:false,touchZoom:false,boxZoom:false,keyboard:false}).setView([40.92,-74.35],8);
  rmap.attributionControl.setPrefix('');
  Lf.tileLayer('https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}',{className:'rbase',attribution:'<a href="https://www.usgs.gov/programs/national-geospatial-program/national-map">USGS</a>, <a href="https://radar.weather.gov/">NOAA/NWS radar</a>'}).addTo(rmap);
  Lf.circleMarker([40.924,-74.302],{radius:7,color:'#fff',weight:3,fillColor:'#0A1420',fillOpacity:1}).addTo(rmap).bindTooltip('Lincoln Park',{permanent:true,direction:'right',offset:[8,0],className:'rlabel'});
  new ResizeObserver(()=>{rmap.invalidateSize();if(!shots.length)radar()}).observe($('radar'));
  radar();setInterval(()=>document.hidden||radar(),3e5);
 }catch{$('radar').replaceChildren();$('rtime').textContent='Radar couldn\'t load. That doesn\'t mean it\'s dry.'}
}

export function update({M,W,rows}){
 const now=Date.now(),R=rainfall(W,now),u=W?.upstream,n=W?.now,F=W?.forecast,sum=h=>fallen(W,now,h),D=days({M,W,rows,now});
 const amount=v=>v==null?'No data':v<.005?'0 in':v<.05?'<0.1 in':`${v.toFixed(1)} in`;
 // Now, at the nearest airport.
 const fresh=n&&now-Date.parse(n.at)<3*H,dir=n?.from==null?'':['N','NE','E','SE','S','SW','W','NW'][Math.round(n.from/45)%8]+' ';
 $('wxnow').innerHTML=!W?'Loading weather.':fresh?`<b class="big">${n.temp}\u00b0F</b><span>${n.text?esc(n.text)+'<br>':''}${n.wind==null?'':n.wind?`Wind ${dir}${n.wind} mph${n.gust>n.wind?`, gusts ${n.gust}`:''}`:'Calm'}</span><small>${tag('Observed')} Caldwell airport, ${when(Date.parse(n.at))}</small>`:'<span>No recent weather reading.</span>';
 const cell=(a,b)=>`<div><dt>${a}</dt><dd>${b}</dd></div>`,no=W?'No data':'Loading';
 $('fell').innerHTML=[6,24,72].map(h=>cell(`Past ${h} hours`,W?amount(sum(h)):no)).join('');
 $('coming').innerHTML=[24,48,72].map(h=>cell(`Next ${h} hours`,W?amount(rainfall(W,now,h*H).next):no)).join('');
 $('wxsub').innerHTML=!W?'':[u?`Upstream, where the Pompton gets its water, ${u.n} gauges averaged <b>${u.avg.toFixed(1)} in</b> since ${when(Date.parse(u.at)-48*H).split(' ').at(-1)} (${u.min.toFixed(1)} to ${u.max.toFixed(1)}).`:'',R.gaps?'The Lincoln Park gauge missed some readings, so the true total may be higher.':'',R.past==null||R.next==null?'Missing data doesn\'t mean there is no risk.':''].filter(Boolean).join(' ');
 $('cold').hidden=!R.cold;if(R.cold)$('cold').innerHTML=`<b>Freeze Alert:</b> ${R.cold[0]<=now?`now until about ${when(R.cold[1])}`:`${when(R.cold[0])} to ${when(R.cold[1])}`}. Standing water remaining on roads is subject to freezing and icy conditions. ${tag('Forecast')}`;   // Worked out from the forecast temperatures. "Freeze Warning" is the name of an official National Weather Service alert, so it isn't used here.
 $('rsrc').innerHTML=`${R.last?`Rain: <a href="https://waterdata.usgs.gov/monitoring-location/USGS-405529074180901/">USGS gauge in Lincoln Park</a>, last reading ${when(R.last)}${now-R.last>3*H?', which is old':''}. `:''}${W?.rain?.bad?`<b>The gauge sent an impossible reading (${W.rain.bad[1].toLocaleString('en-US')} in at ${when(Date.parse(W.rain.bad[0]))}), so it's left out.</b> `:''}${R.updated?`Forecast: <a href="https://forecast.weather.gov/MapClick.php?lat=40.9243&lon=-74.3021">National Weather Service</a>, updated ${when(R.updated)}.`:''}`;
 $('days').innerHTML=D.map((d,i)=>{
  const worst=RANK[Math.max(0,...d.rivers.map(r=>RANK.indexOf(r.c)))];
  return `<article class="day"><h3>${['Next 24 hours','24 to 48 hours','48 to 72 hours'][i]}</h3><p class="soft small">Until ${when(d.b)}</p>
  <dl>${d.rivers.map(r=>`<div><dt>${esc(r.g.short)}</dt><dd>${r.v==null?'No forecast':`${icon(TONE[r.c],13)}<b>${r.v.toFixed(1)} ft</b><small>${esc(WORD[r.c])}${r.stop?`, up to ${when(r.stop)}`:''}</small>`}</dd></div>`).join('')}
  <div><dt>Rain</dt><dd>${W?amount(d.rain):no}${d.chance==null?'':`<small>${d.chance<1?'0% chance':`up to ${Math.round(d.chance)}% chance`}</small>`}</dd></div><div><dt>Temperature</dt><dd>${d.lo==null?no:`${d.lo} to ${d.hi}\u00b0F`}</dd></div><div><dt>Peak gust</dt><dd>${d.gust==null?no:`${d.gust} mph`}</dd></div>
  <div><dt>Road levels due</dt><dd>${d.rivers.some(r=>r.v==null)?(d.roads?`${d.roads} or more`:'Unknown'):d.roads||(d.rivers.some(r=>r.stop)?`None by ${when(Math.min(...d.rivers.map(r=>r.stop||Infinity)))}`:'None forecast')}</dd></div></dl></article>`}).join('');
 // If and Then.
 const ifs=whatIfs({M,W,rows,now}),aged=Object.values(M).filter(g=>g.now&&now-g.now[0]>1.5*H);
 $('ifs').innerHTML=(aged.length?`<div class="flag">These use old readings from ${aged.map(g=>`${esc(g.at)} (${when(g.now[0])})`).join(', ')}. Conditions may have changed.</div>`:'')+(ifs.length?`<table class="ifs"><thead><tr><th>If</th><th>Then</th><th>Why</th></tr></thead><tbody>${ifs.map((q,i)=>`<tr><td data-l="If"><b>${esc(q.c)}</b>${q.d?`<p>${esc(q.d)}</p>`:''}</td><td data-l="Then">${q.t}</td><td data-l="Why">${phone.matches?`${tag(q.x)}<details id="why${i}"><summary>Show the logic</summary>`:`${tag(q.x)} `}${esc(q.w)}<p class="sure">${esc(q.s)}</p>${phone.matches?'</details>':''}</td></tr>`).join('')}</tbody></table>`:'<p>Not enough data to work these out right now. That doesn\'t mean there is no risk.</p>');
}
