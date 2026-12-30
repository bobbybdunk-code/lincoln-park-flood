// The rules: how a reading becomes a category, a trend, a road estimate and an overall flood status.
// Nothing here touches the page, so tests can run it.
import {DAMS,GAUGES,RANK,TONE,WORD} from './gauges.js';
import {ROADS,TOWN} from './roads.js';
import {H,ft,when,part,listed,quarter,span} from './util.js';

// A value older than this is treated as missing. River forecasts come out at least daily.
export const LIMIT={reading:1.5*H,warnings:1.5*H,forecast:30*H,camera:2.5*H};
export const MOVING=.02;   // Feet an hour. Slower than this counts as steady.
export const cat=(g,v)=>RANK.slice(1).reverse().find(c=>v>=g.st[c])||'none';
const max=(...a)=>a.reduce((x,y)=>RANK.indexOf(y)>RANK.indexOf(x)?y:x,'none');
const good=p=>Array.isArray(p)&&Number.isFinite(p[1])&&p[1]>-900&&!isNaN(Date.parse(p[0]));
const pts=a=>(a||[]).filter(good).map(p=>[Date.parse(p[0]),p[1]]).sort((a,b)=>a[0]-b[0]);
const highest=a=>a.length?a.reduce((m,p)=>p[1]>m[1]?p:m):null;

// Sudden steps in the readings that the readings around them don't share. They can be a gauge problem or correction, not the river.
// A drop is flagged at once. A rise is flagged only after later readings settle, so a real fast rise is never played down.
export function jumps(o){
 const mid=a=>a.length?a.map(Math.abs).sort((x,y)=>x-y)[a.length>>1]:0,step=o.slice(1).map((p,i)=>p[1]-o[i][1]),out=[];
 step.forEach((s,i)=>{
  const before=step.slice(Math.max(0,i-4),i),after=step.slice(i+1,i+5);
  if(Math.abs(s)<.25||o[i+1][0]-o[i][0]>.75*H||o.at(-1)[0]-o[i+1][0]>12*H||before.length<3||s>0&&after.length<2)return;
  if(Math.abs(s)>=5*Math.max(mid(before),mid(after),.03))out.push({from:o[i][0],to:o[i+1][0],s});
 });
 return out;
}
// Says so when the level shifted and stayed shifted. A bad reading that came straight back needs no note.
export function jumpNote(a){
 const net=a.reduce((n,j)=>n+j.s,0),j=a.at(-1);if(Math.abs(net)<.2)return'';
 return `Sudden ${Math.abs(net).toFixed(2)} ft ${net<0?'drop':'rise'} at ${when(j.to)}. The readings around it changed slowly, so it may be a gauge problem, not the river. The trend here leaves it out, and the true level is uncertain.`;
}

// Dams with outflow climbing fast: for half an hour, every reading has been well above the one three hours before it.
// The half hour keeps out a single bad reading, and the pulses below Pompton Lakes Dam that end within minutes. It can't tell a release from a spillover.
export const CLIMB={share:.25,old:3*H};
export function climbing(dams,now=Date.now()){
 return Object.entries(DAMS).flatMap(([id,x])=>{
  const d=dams?.[id],a=d?.held||[],t=Date.parse(d?.last);
  if(a.length<2||!(now-t<=CLIMB.old)||!a.every(([v,b])=>v-b>=x.fast&&v-b>=b*CLIMB.share))return[];
  return[{id,name:x.name,t,from:a.at(-1)[1],to:a.at(-1)[0]}];
 });
}

// One object for each gauge: readings, forecast, trend, peaks and categories.
export function build(d,now=Date.now(),set=GAUGES){
 const out={};
 for(const id in set){
  const r=d.gauges?.[id]||{},g={id,...set[id],o:pts(r.observed),w:pts(r.flow),f:pts(r.forecast?.points),issued:Date.parse(r.forecast?.issued)||null};
  g.now=g.o.at(-1)||null;g.rate=0;g.jumps=jumps(g.o);
  if(g.now){
   const b=g.o.filter(p=>p[0]<=g.now[0]-H).at(-1);
   if(b)g.rate=(g.now[1]-b[1]-g.jumps.reduce((n,j)=>n+(j.to>b[0]?j.s:0),0))/((g.now[0]-b[0])/H);
   g.nc=cat(g,g.now[1]);g.age=now-g.now[0];
  }
  g.trend=g.rate>MOVING?'rising':g.rate<-MOVING?'falling':'steady';
  g.top=highest(g.f);                                   // Peak of the whole forecast, even if its time has passed.
  g.ahead=g.f.filter(p=>!g.now||p[0]>g.now[0]);
  g.pk=highest(g.ahead);                                // Highest point still ahead.
  if(g.pk){
   g.pc=cat(g,g.pk[1]);g.held=g.ahead.at(-1)[1]>=g.pk[1]-.05;
   // Still rising at the last forecast point, so that point isn't a peak: the forecast just stops there.
   g.open=g.pk===g.ahead.at(-1)&&(g.ahead.length>1||!!g.now&&g.pk[1]>g.now[1]+.02);
   // A second rise after that: up a foot or more from the low point, back to action stage or higher.
   const tail=g.ahead.slice(g.ahead.indexOf(g.pk)),low=tail.reduce((m,p)=>p[1]<=m[1]?p:m),hi=highest(tail.filter(p=>p[0]>low[0]));
   g.again=hi&&hi[1]-low[1]>=1&&hi[1]>=g.st.action?{from:low,to:hi,open:hi===g.ahead.at(-1)}:null;
   const n=g.ahead[0];                                  // Ahead of the forecast: above the next forecast point, or already at it well before its time.
   g.fast=!!g.now&&g.rate>.05&&(g.now[1]>n[1]+.1||g.now[1]>n[1]-.1&&n[0]-g.now[0]>H)&&n;
  }
  // A river falling a little faster than forecast sits below the next forecast point. That point isn't a peak if the forecast was coming down to it all along.
  const from=g.issued?g.o.filter(p=>p[0]<=g.issued).at(-1):null;
  g.passed=!!g.pk&&!!g.now&&g.trend==='falling'&&g.pk===g.ahead[0]&&(g.pk[1]<=g.now[1]+.1||!!from&&[from,...g.f.filter(p=>p[0]<=g.now[0])].every(p=>p[1]>=g.pk[1]-.02));
  // The forecast's own peak time has gone by and it only comes down from here. A river running a little below that forecast is still under the next point, but the forecast isn't for a rise.
  // It doesn't count while the river is rising, or if the forecast still has it reaching a worse flood category than it's in now.
  const last=g.f.filter(p=>g.now&&p[0]<=g.now[0]).at(-1);
  if(!g.passed&&last&&g.pk&&g.trend!=='rising'&&g.pk===g.ahead[0]&&g.top[0]<=g.now[0]&&last[1]>=g.pk[1]&&RANK.indexOf(g.pc)<=RANK.indexOf(g.nc))g.passed=g.crested=true;
  // The forecast's own peak. A forecast issued while the river was already at or above its first point, and falling from there, has none: the river peaked before it.
  g.crest=g.top&&!(from&&g.top===g.f[0]&&from[1]>=g.top[1]-.02)?g.top:null;
  g.over=!!(g.now&&g.top&&g.now[1]>g.top[1]+.02);       // Above its forecast peak.
  out[id]=g;
 }
 return out;
}

// The forecast high to show for a gauge, and what to call it. Both views use this.
export function peak(g){
 const n=g.now,p=g.crest&&g.pk&&g.crest[1]>g.pk[1]?g.crest:g.pk||null,past=!!(n&&p&&p[0]<=n[0]);
 return{p,past,label:!p?'':past?'Forecast peak was':n&&(n[1]>p[1]+.02||g.passed)&&g.trend!=='rising'?'Highest forecast ahead':g.held||g.open?'Forecast to reach':'Forecast peak'};
}
// Things to know about a gauge's numbers: an old reading, a sudden step, a river ahead of its forecast. Both views show these.
export function notes(g,now=Date.now()){
 const n=g.now,old=n&&g.age>LIMIT.reading;
 return [old?`This reading is ${span(g.age)} old.`:'',jumpNote(g.jumps),g.fast?n[1]>g.fast[1]?`Running ahead of the forecast: ${ft(n[1])} ft at ${when(n[0])}, against ${ft(g.fast[1])} ft forecast for ${when(g.fast[0])}.`:`Rising sooner than forecast: already ${ft(n[1])} ft at ${when(n[0])}. The forecast is ${ft(g.fast[1])} ft for ${when(g.fast[0])}.`:g.over&&g.trend==='rising'?'Above its forecast peak and still rising.':'',g.again?`Forecast to rise again after ${when(g.again.from[0])}, to ${g.again.to[1].toFixed(1)} ft at ${when(g.again.to[0])}${g.again.open?', and still rising when the forecast ends':''}.`:'',g.issued&&now-g.issued>LIMIT.forecast?`The forecast is ${span(now-g.issued)} old.`:''].filter(Boolean);
}

// The water passing a gauge in cubic feet a second, and how fast that's changing. Under 2% an hour counts as steady, because USGS rounds large flows.
export function flowing(g){
 const n=g?.w?.at(-1);if(!n)return null;
 const b=g.w.filter(p=>p[0]<=n[0]-H).at(-1),rate=b&&n[0]-b[0]<=1.5*H?(n[1]-b[1])/((n[0]-b[0])/H):null;
 return{t:n[0],v:n[1],rate,trend:rate===null?null:Math.abs(rate)<n[1]*.02?'steady':rate>0?'rising':'falling'};
}
// When the river reached a level, or when the forecast says it will.
export function cross(g,lv){
 const o=g.o;
 if(g.now&&g.now[1]>=lv){
  for(let i=o.length-1;i>0;i--)if(o[i-1][1]<lv&&o[i][1]>=lv)return{hit:o[i-1][0]+(lv-o[i-1][1])/(o[i][1]-o[i-1][1])*(o[i][0]-o[i-1][0])};
  return{hit:o[0][0],before:true};
 }
 const s=(g.now?[g.now]:[]).concat(g.ahead);
 for(let i=1;i<s.length;i++)if(s[i-1][1]<lv&&s[i][1]>=lv)return{at:s[i-1][0]+(lv-s[i-1][1])/(s[i][1]-s[i-1][1])*(s[i][0]-s[i-1][0])};
 return{};
}
// When a river that was at a level in the past two days dropped below it. Roads can stay closed long after that.
export const fell=(g,lv)=>{if(!g.now||g.now[1]>=lv)return null;const p=g.o.filter(q=>q[1]>=lv).at(-1);return p&&g.now[0]-p[0]<=48*H?p[0]:null};
// If a river is outrunning its forecast: when it reaches a level at its last measured rate, within three hours.
export const soon=(g,lv)=>{if(!g.fast||g.now[1]>=lv)return null;const h=(lv-g.now[1])/g.rate;return h<=3?g.now[0]+h*H:null};

// What the page needs before it can say no flooding is forecast, and doesn't have.
export function gaps(d,M,now=Date.now()){
 const out=[],all=Object.values(M),name=a=>listed(a.map(g=>g.at)),a=d.alerts?.checkedAt;
 const noNow=all.filter(g=>!g.now||now-g.now[0]>LIMIT.reading),noFc=all.filter(g=>!g.pk||!g.issued||now-g.issued>LIMIT.forecast);
 if(noNow.length)out.push(noNow.length===all.length?'current river levels':`a current reading at ${name(noNow)}`);
 if(noFc.length)out.push(noFc.length===all.length?'the river forecasts':`the river forecast at ${name(noFc)}`);
 if(!a||now-Date.parse(a)>LIMIT.warnings)out.push('the official warnings');
 return out;
}
export const active=(d,now=Date.now())=>(d.alerts?.items||[]).filter(x=>!x.ends||Date.parse(x.ends)>now);

function heading(g,name,peak){
 if(!g?.now)return'';
 const up=g.trend==='rising';
 if(!g.pk)return`${name} is ${g.trend}, and its forecast isn't available. `;
 if(up&&g.over)return`${name} is above its ${g.top[1].toFixed(1)} ft forecast peak and still rising. `;
 if(!g.passed&&g.pk[1]>g.now[1]+.02||up&&g.pk[1]>g.now[1]-.02)return peak(g);
 return up?`${name} is still rising, past the time its forecast peaked. `:g.again?`${name} is ${g.trend} now, but it's forecast to rise again ${part(g.again.from[0])}. `:g.crested&&g.trend==='steady'?`${name} is steady, and its forecast peak was ${part(g.top[0])}. `:`${name} is ${g.trend}. `;
}
// The one overall status. The first rule that applies wins: red, orange, yellow, gray, green.
export function overall(d,M,now=Date.now()){
 // Closest to town first. This decides which gauge the headline names, not the order on the page.
 const P=M.PPPN4,S=[M.SIGN4,M.PINN4,M.LTFN4],worst=g=>max(g.nc||'none',g.pc||'none'),wp=worst(P),wa=max(...S.map(worst)),w=max(wp,wa);
 const miss=gaps(d,M,now),live=active(d,now),warned=live.some(x=>/warning/i.test(x.event)),alert=live.length>0,rank=RANK.indexOf(w);
 const tone=warned||rank>=3?'red':rank===2?'orange':alert||rank===1?'yellow':miss.length?'gray':'green';
 const label={red:warned?'Flood warning in effect':'Serious flooding',orange:'Flooding likely',yellow:'Be alert',gray:'Can\'t confirm',green:'No flooding forecast'}[tone];
 let head;
 if(rank>=2){
  const r=RANK.indexOf(wa)>=RANK.indexOf(wp)?[['Passaic',wa,S],['Pompton',wp,[P]]]:[['Pompton',wp,[P]],['Passaic',wa,S]];
  const st=([,c,a])=>{const g=a.find(g=>g.nc===c);return!g?'forecast':g.age>LIMIT.reading?'at last reading':'now'},a=st(r[0]),b=st(r[1]);
  // Says so when only the gauge downstream of town is at that level.
  const on=([n,c,a])=>{const g=a.find(g=>g.nc===c)||a.find(g=>g.pc===c);return `the ${n}${g?.down?` at ${g.at}`:''}`};
  head=`${WORD[r[0][1]]} ${a} on ${on(r[0])}${RANK.indexOf(r[1][1])>=2?`, ${r[1][1]}${b===a?'':' '+b} on ${on(r[1])}`:''}`;
 }else head=warned?'A flood warning is active':miss.length?'Can\'t confirm the flood status':alert?'A flood watch or advisory is active':rank===1?'A river is close to flood stage':'Neither river is forecast to flood';
 // The Passaic gauge the sentence speaks for: one above its forecast, then one still forecast to rise. A falling gauge never speaks for a river that's rising, steady or still due to rise elsewhere.
 const times=Object.values(M).map(g=>g.now?.[0]).filter(Boolean),over=S.find(g=>g.over&&g.trend==='rising'),late=a=>a.sort((a,b)=>b.pk[0]-a.pk[0])[0],known=S.filter(g=>g.pk&&g.now),big=over||late(known.filter(g=>!g.passed&&g.pk[1]>g.now[1]+.02))||late(known.filter(g=>g.trend==='rising'))||late(known.filter(g=>g.trend==='steady'))||late(known)||S.find(g=>g.now),pas=over||big?.down?`The Passaic at ${big.at}`:'The Passaic';
 const sub=(times.length?`As of ${when(Math.min(...times))}: ${heading(P,'The Pompton',g=>g.open?`The Pompton is forecast to still be rising ${part(g.pk[0])}, when its forecast ends. `:`The Pompton is forecast to peak ${part(g.pk[0])}. `)}${heading(big,pas,g=>g.open?`${pas} is forecast to still be rising ${part(g.pk[0])}, when its forecast ends. `:`${pas} ${g.trend==='rising'?'keeps rising':'is forecast to rise'} until ${part(g.pk[0])}. `)}`:'')+(miss.length?`This page is missing ${listed(miss)}. That doesn't mean there is no risk.`:'');
 const act=rank>=2||warned?'If you live in a low-lying area or have flooded before, review the forecasts and official announcements below, and be ready to leave before roads close.':miss.length?'Check the official gauges and warnings linked on this page.':'Keep an eye on both rivers. Conditions can change quickly in heavy rain.';
 return{tone,label,head,sub:sub.trim(),act,miss};
}

// Road and area estimates from the forecast. These are calculated, never confirmed closures.
// k: 0 level reached, now or in the past two days, 1 expected, 2 no data, 3 not in the forecast.
export function roadRows(M,now=Date.now()){
 const all=ROADS.map(([id,lv,name,what,lines,until])=>{
  const g=M[id],c=cross(g,lv),e=soon(g,lv),was=fell(g,lv);let k,o,t,note='';
  if(!g.now&&!g.ahead.length){k=2;o=0;t='No data'}
  else if(c.hit){k=0;o=c.hit;t=c.before?'Level already reached':`Level reached ${when(quarter(c.hit))}`}
  else if(c.at){
   k=1;o=e?Math.min(c.at,e):c.at;
   if(c.at<now){t=`Was forecast for ${when(quarter(c.at))}`;note='No newer reading here, so treat it as reached.'}
   else if(e&&e<c.at){t=`${when(quarter(e))} to ${when(quarter(c.at))}`;note='The earlier time assumes the river keeps rising at its last measured rate.'}
   else t=`About ${when(quarter(c.at))}`;
  }
  else if(was){k=0;o=was;t=`Reached, then fell below ${when(quarter(was))}`;note=`The river was at ${g.now[1].toFixed(2)} ft at ${when(g.now[0])}. It can still be flooded or closed.`}
  else if(e){k=1;o=e;t=`About ${when(quarter(e))} if it keeps rising`;note=`The official forecast stops short of this, at ${g.top[1].toFixed(1)} ft.`}
  else if(!g.ahead.length){k=2;o=lv;t='No forecast';note=`The river was at ${g.now[1].toFixed(2)} ft at ${when(g.now[0])}.`}   // Missing isn't the same as not expected.
  else{k=3;o=lv;t='Not in the forecast';note=g.top?`${g.open&&g.top[0]===g.pk[0]?`The forecast ends at ${g.top[1].toFixed(1)} ft, still rising.`:`The ${g.crest?'forecast peaks at':'highest forecast is'} ${g.top[1].toFixed(1)} ft.`}${g.fast?' The river is running ahead of it.':''}`:''}
  return{k,o,t,note,was:k===0&&!c.hit,name,what,lines,lv,id,at:g.at,until,early:e&&!c.at?e:null};
 });
 // A milder line about an area gives way once the river has reached the level of the line that replaces it.
 return all.filter(r=>!r.until||!all.some(q=>q.id===r.id&&q.lv===r.until&&q.k===0)).sort((a,b)=>a.k-b.k||a.o-b.o);
}
// "Closed" on its own would read like a confirmed closure, so the page says where it comes from.
export const listedAs=(r,where='')=>r.what.replace(/^(Closed|Shut down|Impassable)/,w=>`Listed as ${w.toLowerCase()}${where}`);

// Official road notices, from the sheet. They come first, and the river gauge comes second.
const LONG={rd:'road',st:'street',ave:'avenue',av:'avenue',dr:'drive',ln:'lane',blvd:'boulevard',ct:'court',pl:'place',tpke:'turnpike',ter:'terrace',cir:'circle'};
const tidy=s=>String(s).toLowerCase().replace(/\b(?:(?:us|nj|state)\s+)?(?:route|rte|rt|highway|hwy|us|nj)[\s.-]*(\d+)/g,'route $1').replace(/bound\b/g,'').replace(/[^a-z0-9]+/g,' ').trim().replace(/\w+/g,w=>LONG[w]||w);
const ways=s=>s.match(/\b(?:north|south|east|west)\b/g)||[];
const KIND=/\b(?:road|street|avenue|drive|lane|boulevard|route \d+)\b/g,single=r=>(tidy(r.name).match(KIND)||[]).length===1;
// Only a plain "Open" or "Reopened" counts as open. "One lane open" or "Closed, may reopen at 5" doesn't.
export const reopened=n=>/^\s*(?:now |fully )?(?:re-?)?open(?:ed)?[\s.!]*$/i.test(n.status);
// The newest notice for each road.
export function notices(official){
 const last=new Map();
 for(const n of [...official].sort((a,b)=>b.t-a.t)){const k=tidy(n.road);if(!last.has(k))last.set(k,n)}
 return[...last.values()];
}
// The same road name can belong to several towns: Montville has its own Two Bridges Road, and Pequannock its own Park Avenue.
// Lincoln Park closes only its own roads, so its notices keep only the parts in town. If none of the road is in town, as with Route 23, every match stays.
// Notices from anyone else, such as the county or 511NJ, keep every match.
const EDGE=60,SCRAP=100,KX=111320*Math.cos(40.92*Math.PI/180),KY=111050;   // In meters: how far past the town line still counts, and the shortest cut-off end worth drawing.
const gap=(a,b)=>Math.hypot((a[1]-b[1])*KX,(a[0]-b[0])*KY),along=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
export function inTown(p){
 let inside=false,d=1e9;
 TOWN.forEach((b,i)=>{
  const a=TOWN.at(i-1),x=(p[1]-a[1])*KX,y=(p[0]-a[0])*KY,u=(b[1]-a[1])*KX,v=(b[0]-a[0])*KY;
  if(a[0]>p[0]!==b[0]>p[0]&&p[1]<a[1]+(p[0]-a[0])*(b[1]-a[1])/(b[0]-a[0]))inside=!inside;
  d=Math.min(d,gap(p,along(a,b,Math.max(0,Math.min(1,(x*u+y*v)/(u*u+v*v||1))))));
 });
 return inside||d<=EDGE;
}
export function ours(notice){
 const all=notice.lines||[];if(!/\b(lincoln park|borough)\b/i.test(notice.source))return all;
 const kept=all.flatMap(line=>{
  if(line.every(inTown)&&line.length>1)return[line];   // Most local roads. A line that leaves town and comes back is rare enough to keep whole.
  const fine=line.flatMap((p,i)=>{if(!i)return[p];const a=line[i-1],n=Math.ceil(gap(a,p)/20)||1;return Array.from({length:n},(_,k)=>along(a,p,(k+1)/n))});
  const runs=[[]];for(const p of fine)if(inTown(p))runs.at(-1).push(p);else if(runs.at(-1).length)runs.push([]);
  return runs.filter(r=>r.slice(1).reduce((n,p,i)=>n+gap(r[i],p),0)>=SCRAP);
 });
 return kept.length?kept:all;
}
// Matches notices to the listed roads. lead is the notice that decides for a road, and rule is what it says: closed, open or nothing.
// An "open" notice only decides if it covers the whole road and the river hasn't come back up to the road's level since.
export function settle(rows,official,M){
 const all=notices(official);
 return rows.map(r=>{
  const name=tidy(r.name),R=ways(name),said=[];let lead=null,rule='',again=false;
  for(const n of all){
   const [head,...rest]=n.road.split(/\s+(?:at|between|from|near|in)\s+|[,(;]/i),road=tidy(head),N=ways(road),base=road.replace(/\b(?:north|south|east|west)\b/g,'').replace(/ +/g,' ').trim();
   if(!base.match(KIND)||!` ${name} `.includes(` ${base} `)||N.length&&R.length&&!N.some(x=>R.includes(x)))continue;
   said.push(n);if(lead||!single(r))continue;
   if(!reopened(n)){lead=n;rule='closed'}
   else if(!rest.length&&(!N.length||R.length&&R.every(x=>N.includes(x)))){
    const o=M[r.id]?.o||[];again=o.some((p,i)=>i&&p[0]>n.t&&p[1]>=r.lv&&o[i-1][1]<r.lv);
    if(r.k===0&&!again){lead=n;rule='open'}else break;   // Older notices don't count once a newer one says the road is open.
   }
  }
  return{...r,said,lead,rule,again};
 });
}
// Gauges with no forecast ahead. Lists built from forecasts must say so instead of looking empty.
export const blind=M=>Object.values(M).filter(g=>!g.ahead.length);

// What's coming, in time order: river peaks, road levels, the end of the rain and freezing weather.
export function upcoming(M,rows,rain,now=Date.now()){
 const out=[];
 for(const g of Object.values(M))if(g.pk&&g.now&&g.pk[0]>now&&g.pk[1]>g.now[1]+.02&&!g.passed)out.push({t:g.pk[0],what:g.open?`${g.river} ${g.place} near ${g.pk[1].toFixed(1)} ft and still rising`:`${g.river} ${g.place} peaks near ${g.pk[1].toFixed(1)} ft`,note:g.open?`${WORD[g.pc]}. The forecast ends here, so the peak isn't known yet`:WORD[g.pc],tone:TONE[g.pc],tag:'Forecast'});
 for(const g of Object.values(M))if(g.again?.to[0]>now)out.push({t:g.again.to[0],what:`${g.river} ${g.place} back up near ${g.again.to[1].toFixed(1)} ft${g.again.open?' and still rising':''}`,note:WORD[cat(g,g.again.to[1])]+(g.again.open?'. The forecast ends here, so the peak isn\'t known yet':''),tone:TONE[cat(g,g.again.to[1])],tag:'Forecast'});
 for(const r of rows)if(r.k===1&&r.o>now)out.push({t:r.o,what:r.name,note:r.rule==='closed'?`Official notice now: ${r.lead.status}. ${r.at} reaches ${r.lv} ft`:/^Listed/.test(listedAs(r))?listedAs(r,` when ${r.at} reaches ${r.lv} ft`):`${r.what}. ${r.at} reaches ${r.lv} ft`,tone:'orange',tag:'Calculated'});
 if(rain?.starts>now+H)out.push({t:rain.starts,what:'Rain starts',note:rain.ends?`About ${(rain.next??rain.known).toFixed(1)} in by ${when(quarter(rain.ends))}`:rain.next==null?`About ${rain.known.toFixed(1)} in by ${when(rain.reach)}, when the rain forecast ends`:`About ${rain.next.toFixed(1)} in within 72 hours from now, and it may continue`,tone:null,tag:'Forecast'});
 if(rain?.ends>now)out.push({t:rain.ends,what:'Most of the forecast rain is over',note:'The Passaic keeps rising after the rain stops',tone:null,tag:'Forecast'});
 if(rain?.cold?.[0]>now)out.push({t:rain.cold[0],what:'Below freezing',note:'Water left on roads can turn to ice',tone:null,tag:'Forecast'});
 return out.sort((a,b)=>a.t-b.t);
}
