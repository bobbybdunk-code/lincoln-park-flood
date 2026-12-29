// The rain and river chart: 72 hours back, 72 hours ahead. "All" compares the rivers against flood stage; one river shows feet on its gauge.
// "Compare to recent major flood events (December 2023)" lays that flood behind this one, in every view.
import {WORD} from './gauges.js';
import {cat} from './status.js';
import {BIN,PAST,rainfall} from './outlook.js';
import {$,F,H,esc,full,hourOf,quarter,tag,when} from './util.js';

const NEXT=72*H;
let args=null,view='all',width=0;

export function start(){
 // Only the buttons: views.js marks the page body with data-view too.
 const all=document.querySelectorAll('button[data-view]');
 for(const b of all)b.onclick=()=>{view=b.dataset.view;all.forEach(x=>x.setAttribute('aria-pressed',x===b));args&&draw()};
 new ResizeObserver(()=>{const w=$('big').clientWidth;if(w!==width){width=w;args&&draw()}}).observe($('big'));
}
export function update(a){args=a;draw()}

function draw(){
 const {M,W,flood,history}=args,{PAST:OLD,against,begin,highest,shown}=history||{},now=Date.now(),R=rainfall(W,now,NEXT),svg=$('big'),w=svg.clientWidth;if(!w)return;
 const one=M[view]||null,L=38,r=12,x0=now-PAST,x1=now+NEXT,X=t=>L+(t-x0)/(x1-x0)*(w-L-r),RT=30,RB=100,T=146,BT=w>700?424:356,HH=BT+28;
 svg.style.height=HH+'px';
 // December 2023, moved in time so that both floods start together. With no flood to line it up with, only its peaks are shown.
 const old=!!history&&$('cmpchart').checked,b0=old?begin(flood,M):null,sh=b0?b0.t-OLD.start:null,was=new Map();
 if(b0)for(const [t,v] of OLD.rain){const k=Math.floor((t+H/2+sh)/BIN)*BIN;if(k>=x0-BIN&&k<x1)was.set(k,(was.get(k)||0)+v)}
 // Rain: solid bars are measured, hatched bars are forecast.
 const past=[...R.pastBins].filter(b=>b[0]+BIN>x0),next=[...R.nextBins],most=Math.max(.5,...past.map(([k,v])=>v+(R.nextBins.get(k)||0)),...next.map(b=>b[1]),...was.values()),rs=[.25,.5,1,2,5].find(s=>most/s<=3)||5,rtop=Math.ceil(most*1.12/rs)*rs,ry=v=>RB-v/rtop*(RB-RT);
 let s='<defs><pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V5" stroke="var(--rain)" stroke-width="2.4"/></pattern></defs>';
 s+=`<text x="0" y="14" class="v">Rain, inches in each 6 hours</text><text x="0" y="${T-17}" class="v">${one?`${esc(one.river)} ${esc(one.place)}, feet on the gauge`:'Rivers, feet above or below flood stage'}</text>`;
 for(let t=Math.ceil(x0/H)*H;t<x1;t+=H)if(hourOf(t)===0)s+=`<path d="M${X(t)} ${RT}V${RB}M${X(t)} ${T}V${BT}" stroke="var(--line)"/>${X(t)<w-34?`<text x="${X(t)+4}" y="${HH-8}">${F(t,{weekday:'short'})}</text>`:''}`;
 for(let v=0;v<=rtop+.001;v+=rs)if(ry(v)>=RT-1)s+=`<path d="M${L} ${ry(v)}H${w-r}" stroke="var(--line)"/><text x="${L-6}" y="${ry(v)+5}" text-anchor="end">${+v.toFixed(2)}</text>`;
 const bar=(k,y,v,fill)=>{const a=Math.max(L,X(k)+1.5),b=Math.min(w-r,X(k+BIN)-1.5);return b>a&&v>.004?`<rect x="${a}" y="${ry(y+v)}" width="${b-a}" height="${Math.max(1.5,ry(y)-ry(y+v))}" rx="2" ${fill}/>`:''};
 for(const [k,v] of past)s+=bar(k,0,v,'fill="var(--rain)"');
 for(const [k,v] of next)s+=bar(k,R.pastBins.get(k)||0,v,'fill="url(#hatch)" stroke="var(--rain)" stroke-width="1.5"');
 // The 2023 rain is an outline around those bars.
 if(was.size){let p='',end=null;for(const [k,v] of [...was].sort((a,b)=>a[0]-b[0])){const a=Math.max(L,X(k)),b=Math.min(w-r,X(k+BIN));p+=`${end===k?'':`${end==null?'':`V${RB}`}M${a} ${RB}`}V${ry(v)}H${b}`;end=k+BIN}s+=`<path d="${p}V${RB}" fill="none" stroke="var(--ink)" stroke-width="1.5"/>`}
 const peak=a=>{const b=a.reduce((m,q)=>!m||q[1]>m[1]?q:m,null);if(b&&b[1]>=.05)s+=`<text class="v" x="${Math.min(w-r-10,Math.max(L+12,X(b[0]+BIN/2)))}" y="${ry(b[1])-5}" text-anchor="middle">${b[1].toFixed(1)}</text>`};
 peak(past.filter(([k])=>!(R.nextBins.get(k)>.004)));peak(next.filter(([k])=>k>now));
 if(R.past==null)s+=`<text x="${X(now-PAST/2)}" y="${RB-28}" text-anchor="middle">No rain readings</text>`;
 if(R.next==null&&!R.nextBins.size)s+=`<text x="${X(now+NEXT/2)}" y="${RB-28}" text-anchor="middle">Rain forecast missing</text>`;

 // Rivers: solid lines are measured, dashed lines are forecast.
 const D=Object.values(M).filter(g=>!one||g===one).map(g=>{
  const z=one?0:g.st.minor,o=g.o.filter(p=>p[0]>=x0).map(p=>[p[0],p[1]-z,p[1]]),h=g.f.filter(p=>p[0]>(g.now?.[0]??0)).map(p=>[p[0],p[1]-z,p[1]]),fw=h.filter(p=>p[0]<=x1),nx=h.find(p=>p[0]>x1),l=fw.at(-1);
  if(nx&&l)fw.push([x1,l[1]+(nx[1]-l[1])*(x1-l[0])/(nx[0]-l[0]),l[2]+(nx[2]-l[2])*(x1-l[0])/(nx[0]-l[0])]);
  const pk=OLD?.peak[g.id],p=b0?OLD.levels[g.id].map(([t,v])=>[t+sh,v-z,v]).filter(q=>q[0]>=x0&&q[0]<=x1):[];
  return{g,name:g.short,col:g.color,o,fw,p,top:b0&&pk[0]+sh>=x0&&pk[0]+sh<=x1?[pk[0]+sh,pk[1]-z,pk[1]]:null}});
 const vals=D.flatMap(d=>[...d.o,...d.fw,...d.p,...(d.top?[d.top]:[])].map(p=>p[1])).concat(old&&one&&!b0?OLD.peak[one.id][1]:[]),base=one?one.st.minor:0,hi=Math.max(base+1,...vals)+.9,lo=Math.min(base-1,...vals)-.3,st=[1,2,5].find(q=>(hi-lo)/q<=7)||5,Y=v=>T+(hi-v)/(hi-lo)*(BT-T);
 for(let v=Math.ceil(lo/st)*st;v<=hi;v+=st)s+=`<path d="M${L} ${Y(v)}H${w-r}" stroke="var(--line)"/><text x="${L-6}" y="${Y(v)+5}" text-anchor="end">${one?v:`${v>0?'+':v<0?'−':''}${Math.abs(v)}`}</text>`;
 if(one){let ly=1e9;for(const [n,k,c] of [['Flood stage','minor','--orange'],['Moderate','moderate','--redtext'],['Major','major','--redtext']]){const v=one.st[k];if(v>=hi||v<=lo)continue;const y=Y(v);s+=`<path d="M${L} ${y}H${w-r}" stroke="var(${c})" stroke-width="1.5"${k==='minor'?'':' stroke-dasharray="7 5"'}/>`;if(ly-y>=15){s+=`<text class="v" x="${L+5}" y="${y-5}">${n}, ${v} ft</text>`;ly=y}}}
 else s+=`<path d="M${L} ${Y(0)}H${w-r}" stroke="var(--orange)" stroke-width="2"/>`;
 s+=`<rect x="${X(now)}" y="${RT-6}" width="${w-r-X(now)}" height="${BT-RT+6}" fill="var(--accent)" opacity=".05"/><path d="M${X(now)} ${RT-6}V${BT}" stroke="var(--ink)" stroke-width="1.5"/><text class="v" x="${X(now)+5}" y="${RT+4}">Now</text>`;
 const path=a=>a.map((p,i)=>(i?'L':'M')+X(p[0]).toFixed(1)+' '+Y(p[1]).toFixed(1)).join('');
 for(const d of D)if(d.p.length>1)s+=`<path d="${path(d.p)}" fill="none" stroke="var(${d.col})" stroke-width="1.4" stroke-linejoin="round"/>`;
 if(old&&one&&!b0){const y=Y(OLD.peak[one.id][1]);s+=`<path d="M${L} ${y}H${w-r}" stroke="var(${one.color})" stroke-width="1.4"/><text class="v" x="${w-r}" y="${y-5}" text-anchor="end">Dec 2023 peak, ${OLD.peak[one.id][1].toFixed(1)} ft</text>`}
 for(const d of D){
  const c=`fill="none" stroke="var(${d.col})" stroke-width="2.5" stroke-linejoin="round"`;
  if(one&&d.o.length>1)s+=`<path d="${path(d.o)}L${X(d.o.at(-1)[0])} ${BT}L${X(d.o[0][0])} ${BT}Z" fill="var(${d.col})" opacity=".14"/>`;
  if(d.o.length>1)s+=`<path d="${path(d.o)}" ${c}/>`;
  if(d.fw.length)s+=`<path d="${path((d.o.length?[d.o.at(-1)]:[]).concat(d.fw))}" ${c} stroke-dasharray="3 4"/>`;
 }
 if(!one)s+=`<text class="v" x="${L+5}" y="${Y(0)-6}">Flood stage</text>`;
 // Label each forecast peak, moving labels that would touch.
 const boxes=[];
 for(const d of D){
  const p=d.fw.reduce((m,q)=>!m||q[1]>m[1]?q:m,null);if(!p||d.g.now&&p[2]<=d.g.now[1])continue;
  const e=X(p[0])>w-60,wd=54,x=e?X(p[0]):Math.abs(X(p[0])-X(now))<34?X(now)+5+wd/2:X(p[0]);let y=Y(p[1])-11;
  const box=()=>[e?w-r-wd:x-wd/2,y-13,e?w-r:x+wd/2,y+3],hit=b=>boxes.some(q=>b[0]<q[2]&&b[2]>q[0]&&b[1]<q[3]&&b[3]>q[1]);
  if(hit(box()))y=Y(p[1])+22;while(hit(box())&&y<BT-6)y+=8;boxes.push(box());
  s+=`<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="5" fill="var(${d.col})" stroke="var(--card)" stroke-width="2"/><text class="v" x="${e?w-r:x}" y="${y}" text-anchor="${e?'end':'middle'}">${p[2].toFixed(1)} ft</text>`;
 }
 // The 2023 peaks get a ring. One river's ring also gets its level and the year. With all the rivers those labels would land next to each other's rings, so the table below has them.
 for(const d of D){
  if(!d.top)continue;const cx=X(d.top[0]);if(!one){s+=`<circle cx="${cx}" cy="${Y(d.top[1])}" r="4.5" fill="var(--card)" stroke="var(${d.col})" stroke-width="2"/>`;continue}
  const wd=80,x=Math.min(w-r-wd/2,Math.max(L+wd/2,cx));let y=Y(d.top[1])-10;
  const box=()=>[x-wd/2,y-13,x+wd/2,y+3],hit=b=>boxes.some(q=>b[0]<q[2]&&b[2]>q[0]&&b[1]<q[3]&&b[3]>q[1]);
  if(hit(box()))y=Y(d.top[1])+20;while(hit(box())&&y<BT-6)y+=8;boxes.push(box());
  s+=`<circle cx="${cx}" cy="${Y(d.top[1])}" r="4" fill="var(--card)" stroke="var(${d.col})" stroke-width="2"/><text x="${x}" y="${y}" text-anchor="middle">2023: ${d.top[2].toFixed(1)} ft</text>`;
 }
 if(!vals.length)s+=`<text x="${(L+w-r)/2}" y="${(T+BT)/2}" text-anchor="middle">No river data</text>`;
 svg.innerHTML=s+`<path class="hair" stroke="var(--ink)" style="display:none"/>`;

 const dash=c=>`<svg width="26" height="8" aria-hidden="true"><path d="M0 4h26" stroke="var(${c})" stroke-width="3"`;
 $('bigkey').innerHTML=D.map(d=>`<span>${dash(d.col)}/></svg>${esc(d.name)}: ${d.g.now?`${d.g.now[1].toFixed(1)} ft at ${when(d.g.now[0])}`:'no reading'}</span>`).join('')+`<span>${dash('--soft')} stroke-dasharray="3 4"/></svg>River forecast</span><span><i class="sq"></i>Rain measured</span><span><i class="sq f"></i>Rain forecast</span>${b0?`<span><svg width="26" height="8" aria-hidden="true"><path d="M0 4h26" stroke="var(--soft)" stroke-width="1.4"/></svg>River, Dec 2023</span>${!one&&D.some(d=>d.top)?'<span><svg width="26" height="12" aria-hidden="true"><circle cx="13" cy="6" r="4.5" fill="none" stroke="var(--soft)" stroke-width="2"/></svg>Peak, Dec 2023</span>':''}${was.size?'<span><i class="sq w"></i>Rain, Dec 2023</span>':''}`:''}`;

 const at=(d,t,a=[...d.o,...d.fw])=>{if(!a.length||t<a[0][0]-H||t>a.at(-1)[0]+3*H)return null;const i=a.findIndex(p=>p[0]>=t);if(i<0)return a.at(-1)[2];if(!i)return a[0][2];const p=a[i-1],q=a[i];return p[2]+(q[2]-p[2])*(t-p[0])/(q[0]-p[0])};
 // The 2023 rain readings run from the start of that rain to the end of the 2023 levels used here. Outside that there's nothing to show.
 const rained=k=>was.has(k)?`${was.get(k).toFixed(2)} in`:k>=OLD.rain[0][0]+sh&&k<OLD.rain.at(-1)[0]+sh+5*24*H?'0.00 in':'no data';
 const tip=svg.nextElementSibling,hair=svg.querySelector('.hair');
 svg.onpointermove=svg.onpointerdown=e=>{
  const t=Math.max(x0,Math.min(x1,x0+(e.clientX-svg.getBoundingClientRect().left-L)/(w-L-r)*(x1-x0))),k=Math.floor(t/BIN)*BIN,p=R.pastBins.get(k),q=R.nextBins.get(k),x=X(t);
  hair.setAttribute('d',`M${x} ${RT}V${BT}`);hair.style.display='';
  tip.innerHTML=`<b>${when(quarter(t))}</b>${t>now?' forecast':''}<br>Rain in these 6 hours: ${p==null&&q==null&&(t>now?R.next==null:R.past==null)?'no data':((p||0)+(q||0)).toFixed(2)+' in'}${D.map(d=>{const v=at(d,t);return v==null?'':`<br>${esc(d.name)}: ${v.toFixed(1)} ft`}).join('')}${b0?`<br><b>Same point in December 2023</b><br>Rain in these 6 hours: ${rained(k)}${D.map(d=>{const v=at(d,t,d.p);return v==null?'':`<br>${esc(d.name)}: ${v.toFixed(1)} ft`}).join('')}`:''}`;
  tip.style.display='block';tip.style.left=Math.max(0,Math.min(w-tip.offsetWidth,x>w/2?x-tip.offsetWidth-10:x+10))+'px';tip.style.top='34px';
 };
 svg.onpointerleave=()=>{hair.style.display='none';tip.style.display='none'};

 const cells=[];
 for(let k=Math.ceil(x0/BIN)*BIN;k<x1;k+=BIN){const p=R.pastBins.get(k),q=R.nextBins.get(k);cells.push(`<tr><td>${when(k)}${k+BIN>now?', forecast':''}</td><td>${p==null&&q==null?'No data':((p||0)+(q||0)).toFixed(2)}</td>${D.map(d=>{const v=at(d,k+BIN);return `<td>${v==null?'No data':`${v.toFixed(1)}${one?`, ${WORD[cat(d.g,v)].toLowerCase()}`:''}`}</td>`}).join('')}${b0?`<td>${rained(k).replace(' in','').replace('no data','No data')}</td>${D.map(d=>{const v=at(d,k+BIN,d.p);return `<td>${v==null?'No data':v.toFixed(1)}</td>`}).join('')}`:''}</tr>`)}
 $('bigtable').innerHTML=`<table><tr><th>6 hours from</th><th>Rain (in)</th>${D.map(d=>`<th>${esc(d.name)} (ft)</th>`).join('')}${b0?`<th>Rain, Dec 2023 (in)</th>${D.map(d=>`<th>${esc(d.name)}, Dec 2023 (ft)</th>`).join('')}`:''}</tr>${cells.join('')}</table><p class="small soft">River levels are at the end of each 6 hours.</p>`;

 $('past').hidden=!old;
 const day=t=>F(t,{month:'short',day:'numeric'}),total=old?OLD.rain.reduce((n,x)=>n+x[1],0).toFixed(1):'';
 $('past').innerHTML=old?`<h3>${flood?'This flood and December 2023':'December 2023 peaks'}</h3><div class="scroll"><table><tr><th>River</th><th>${flood?'Highest this flood':'Highest, past 3 days or forecast'}</th><th>December 2023 peak</th><th>Difference ${tag('Calculated')}</th></tr>${D.map(({g,name})=>{const h=highest(g,flood),k=OLD.peak[g.id];return `<tr><td>${esc(name)}</td><td>${h?`<b>${shown(h)} ft</b><br><span class="soft small">${day(h.t)}</span> ${tag(h.tag)}`:'No data'}</td><td><b>${k[1].toFixed(2)} ft</b><br><span class="soft small">${day(k[0])}</span> ${tag('Observed')}</td><td>${h?against(h.v,k[1]):'No data'}</td></tr>`}).join('')}</table></div>
 <p class="small"><b>A lower peak than 2023 can still flood roads and homes,</b> and the forecast can change.</p>
 <p class="small soft">${b0?`The two floods are lined up on when the Pompton River reached flood stage: ${b0.ahead?`forecast for ${full(b0.t)}`:full(b0.t)} this time, and ${full(OLD.start)} in 2023.`:'The Pompton River isn\'t at flood stage or forecast to reach it, so there\'s nothing to line the 2023 flood up with. Only its peaks are shown.'} The 2023 levels are approved USGS readings.${b0?` The 2023 rain, ${total} inches in all, is from the National Weather Service station at Caldwell airport, because the Lincoln Park rain gauge has no 2023 readings.`:''}</p>`:'';
}
