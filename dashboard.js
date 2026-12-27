// Loads the data, works out the status, and fills in the page. The rules are in status.js.
import {DAM_GAUGE,readFeeds,readWeather,said} from './feeds.js';
import {GAUGES,TONE,WORD} from './gauges.js';
import * as S from './status.js';
import * as MAP from './map.js';
import * as OUT from './outlook.js';
import * as CHART from './chart.js';
import {PAST,SEED,against,highest,shown,track} from './history.js';
import {eye} from './cameras.js';
import {phone} from './views.js';
import {$,F,H,esc,ft,full,hm,icon,listed,pill,quarter,span,tag,when} from './util.js';

const NOTICES='https://forecast.weather.gov/showsigwx.php?warnzone=NJZ008&warncounty=NJC027&firewxzone=NJZ008&local_place1=Lincoln+Park+NJ&product1=Flood+Warning&lat=40.9243&lon=-74.3021';
const official=g=>`https://water.noaa.gov/gauges/${g.id.toLowerCase()}`;

// The yellow bar under the header. It only shows when something is missing, old or not live.
function fresh(d,M){
 const all=Object.values(M),t=all.map(g=>g.now?.[0]).filter(Boolean),worst=t.length?Math.min(...t):null,age=worst?Date.now()-worst:Infinity,snap=d.mode!=='live',miss=S.gaps(d,M);
 const links=all.map(g=>`<a href="${official(g)}">${g.at}</a>`).join(', ');
 const text=!t.length?`<b>No river readings available.</b> That doesn't mean there is no risk. Official gauges: ${links}`
  :snap?`<b>Not live.</b> This is a saved copy. Its oldest river reading is from ${full(worst)}, ${span(age)} ago. Official gauges: ${links}`
  :t.length<all.length?`<b>${all.length-t.length} of ${all.length} gauges ${t.length===all.length-1?'isn\'t':'aren\'t'} reporting.</b> Missing data doesn't mean there is no risk. Official gauges: ${links}`
  :age>S.LIMIT.reading?`<b>River readings are ${span(age)} old.</b> Conditions may have changed. Official gauges: ${links}`
  :miss.length?`<b>Missing ${esc(listed(miss))}.</b> That doesn't mean there is no risk. Official gauges: ${links}`
  :broke?`<b>Part of this page couldn't load.</b> That doesn't mean there is no risk. Official gauges: ${links}`:'';
 $('fresh').hidden=!text;$('fresh').firstElementChild.innerHTML=text;
 $('live').innerHTML=text?`${icon('gray',12)}Not fully up to date`:`${icon('green',12)}Live. Levels from ${hm(worst)}`;
}

function status(d,M){
 const o=S.overall(d,M);
 $('status').className=`status is-${o.tone}`;
 $('flag').innerHTML=`${icon(o.tone,34)}<b>${esc(o.label)}</b>`;
 $('aboutnow').className=`now is-${o.tone}`;$('aboutnow').innerHTML=`${icon(o.tone,22)}<span>${o.head.startsWith(o.label)?'':`<b>${esc(o.label)}</b>`}${esc(o.head)}</span>`;
 $('head').textContent=o.head;$('sub').textContent=o.sub;$('act').textContent=o.act;
 const arrow={rising:'\u2191',falling:'\u2193',steady:'\u2192'};
 const tiles=Object.values(M).map(g=>{const old=!g.now||g.age>S.LIMIT.reading;return `<a href="#t${g.id}" data-jump="${g.id}"><span>${esc(g.at)}</span><b>${icon(old?'gray':TONE[g.nc],12)}${g.now?`${g.now[1].toFixed(1)} ft`:'No data'}</b><small>${old?g.now?'Old reading':'':`${arrow[g.trend]} ${g.trend}`}</small></a>`});
 const q=flowing();tiles.splice(1,0,`<a href="#tDAM" data-jump="DAM"><span>Below the dam</span><b>${q?`${num(q.now)} cu ft/s`:W?'No data':'Loading'}</b><small>${q?q.old?'Old reading':`${arrow[q.trend]} ${q.trend}`:''}</small></a>`);
 $('strip').innerHTML=tiles.join('');
}

function warnings(d){
 const a=d.alerts||{},it=a.items||[],now=Date.now(),at=Date.parse(a.checkedAt),groups=new Map();
 // Newer statements for the same river come first. Earlier ones stay available below them.
 for(const x of [...it].sort((p,q)=>Date.parse(q.issued)-Date.parse(p.issued))){const k=x.gauge?x.event+x.gauge:x.event+said(x.text,'WHERE');groups.set(k,[...(groups.get(k)||[]),x])}
 const order=it.map(x=>[...groups.values()].find(g=>g.includes(x))).filter((g,i,l)=>l.indexOf(g)===i);
 $('alnote').innerHTML=at?`${tag('Official')} <span class="wide">The wording is the National Weather Service's. </span>Checked ${full(at)}.<span class="wide">${a.total>it.length?` Morris County has ${a.total-it.length} more flood notice${a.total-it.length>1?'s':''}, for other areas.`:''}</span> <a href="${NOTICES}">See all current notices for Morris County</a>`
  :`Warnings couldn't be loaded. <a href="https://www.weather.gov/phi">Check the National Weather Service</a>.`;
 $('alold').hidden=!(at&&now-at>S.LIMIT.warnings);$('alold').textContent=at?`This list is ${span(now-at)} old. Check for newer warnings.`:'';
 const body=x=>`<pre>${esc(x.headline)}\n\n${esc(x.text.replace(/([^\n])\n(?=[^\n*-])/g,'$1 '))}</pre>`;
 $('alerts').innerHTML=order.map((g,i)=>{
  const x=g[0],G=GAUGES[x.gauge],what=said(x.text,'WHAT'),where=said(x.text,'WHERE'),end=Date.parse(x.ends),due=Date.parse(x.nextBy);
  const tone=/watch|advisory/i.test(x.event)?'yellow':'red',late=end&&end<now?'This notice has expired. Check for a newer one.':due&&due<now?'A newer statement was due by now. Check for it.':'';
  return `<article class="al"><h3>${pill(tone,`${x.event}: ${G?`${G.river} ${G.place}`:'Morris County area'}`)}</h3><p>${esc(what||x.headline)}</p>${G||!where?'':`<p class="small">Where: ${where.length<=160?esc(where):`${/\bMorris\b/.test(where)?'a wide area that includes Morris County':'a wide area'}. The full list is in the text.`}</p>`}<p class="soft small wide">Issued ${full(Date.parse(x.issued))}. ${end?`Ends ${full(end)}.`:'Until further notice.'}</p>${late?`<div class="flag">${late}</div>`:''}
  <details id="al${i}"><summary><span class="wide">Read the full text</span><span class="ph">Full text. Issued ${(now-Date.parse(x.issued)<12*H?hm:when)(Date.parse(x.issued))}${end?`, ends ${when(end)}`:''}</span></summary>${body(x)}${g.slice(1).map(y=>`<p class="soft small">Earlier statement, issued ${full(Date.parse(y.issued))}</p>${body(y)}`).join('')}</details></article>`}).join('')||(at?'<p>No active flood notices were listed at that time.</p>':'');
}

// A drawing of the gauge post: foot marks, the official stages, the water now and the forecast peak. With the comparison on, the December 2023 peak too.
function post(g,was){
 const top=g.top?.[1],now=g.now?.[1],v=[now,top,was].filter(Number.isFinite),lo=Math.floor(Math.min(g.st.action-1,...v)-.5),hi=Math.ceil(Math.max(g.st.major+.5,...v)+.3),Hh=phone.matches?138:176,Y=x=>8+(hi-x)/(hi-lo)*(Hh-16),step=hi-lo>14?2:1;
 let s='';
 if(now!=null)s+=`<rect x="0" y="${Y(now)}" width="26" height="${Hh-Y(now)}" fill="var(--accent)" opacity=".3"/>`;
 s+=`<rect x="12" y="8" width="14" height="${Hh-16}" fill="#EEF4F8"/>`;
 for(let f=lo;f<hi;f+=step)s+=`<rect x="12" y="${Y(f+step/2)}" width="14" height="${Y(f)-Y(f+step/2)}" fill="#0A1420"/>`;
 if(now!=null)s+=`<rect x="12" y="${Y(now)}" width="14" height="${Hh-8-Y(now)}" fill="var(--accent)" opacity=".5"/><path d="M0 ${Y(now)}H27" stroke="var(--accent)" stroke-width="3"/>`;
 for(const [k,c] of [['action','--yellow'],['minor','--orange'],['moderate','--redtext'],['major','--redtext']])s+=`<path d="M28 ${Y(g.st[k])}h9" stroke="var(${c})" stroke-width="3"/><text x="41" y="${Y(g.st[k])+4.5}">${g.st[k]}</text>`;
 if(was)s+=`<path d="M0 ${Y(was)}H38" stroke="var(--card)" stroke-width="6"/><path d="M0 ${Y(was)}H38" stroke="var(--ink)" stroke-width="2" stroke-dasharray="5 3"/>`;
 if(top!=null)s+=`<path d="M10 ${Y(top)}l-9 -5.5v11Z" fill="var(--ink)" stroke="var(--card)"/>`;
 return `<svg class="post" width="66" height="${Hh}" viewBox="0 0 66 ${Hh}" role="img" aria-label="${esc(g.at)}: ${now!=null?`water at ${ft(now)} feet`:'no reading'}${top!=null?`, highest forecast ${top.toFixed(1)} feet`:''}${was?`, December 2023 peak ${was} feet`:''}. Flood stage is ${g.st.minor} feet.">${s}</svg>`;
}
const opened=new Set();   // River cards someone has opened on a phone. On wider screens they're always open.
function unfold(id,on){const c=$(`t${id}`).closest('.g');on?opened.add(id):opened.delete(id);c.classList.toggle('open',on);c.querySelector('[data-fold]').setAttribute('aria-expanded',on)}
function gauge(g){
 const was=$('cmpriver').checked?PAST.peak[g.id]:null,hi=was&&highest(g,flood);
 const n=g.now,p=g.crest&&g.pk&&g.crest[1]>g.pk[1]?g.crest:g.pk,past=n&&p&&p[0]<=n[0],pc=p&&S.cat(g,p[1]),old=n&&g.age>S.LIMIT.reading;
 const arrow={rising:'M8 2 14 9H10V14H6V9H2Z',falling:'M8 14 2 7H6V2H10V7H14Z',steady:'M14 8 7 2V6H2V10H7V14Z'}[g.trend];
 const conf=g.fast?['Low',`the river is already ${n[1]>g.fast[1]+.02?'above':'close to'} the ${ft(g.fast[1])} ft forecast for ${when(g.fast[0])}, and still rising`]:g.issued&&Date.now()-g.issued>12*H?['Low',`the forecast is ${span(Date.now()-g.issued)} old`]:['Medium','the river is tracking the forecast, but more rain would change it'];
 const flags=[old?`This reading is ${span(g.age)} old.`:'',S.jumpNote(g.jumps),g.fast?`Running ahead of the forecast: ${ft(n[1])} ft at ${when(n[0])}, against ${ft(g.fast[1])} ft forecast for ${when(g.fast[0])}.`:g.over&&g.trend==='rising'?'Above its forecast peak and still rising.':'',g.again?`Forecast to rise again after ${when(g.again.from[0])}, to ${g.again.to[1].toFixed(1)} ft at ${when(g.again.to[0])}${g.again.open?', and still rising when the forecast ends':''}.`:'',g.issued&&Date.now()-g.issued>S.LIMIT.forecast?`The forecast is ${span(Date.now()-g.issued)} old.`:''].filter(Boolean);
 const ahead=p&&(past?'Forecast peak was':n&&(n[1]>p[1]+.02||g.passed)&&g.trend!=='rising'?'Highest forecast ahead':g.held||g.open?'Forecast to reach':'Forecast peak'),on=opened.has(g.id),name=`${esc(g.at)} <span>at ${esc(g.river)}</span>`;
 // On phones each river is a short row that opens the rest of its card. Warnings about the gauge show either way.
 const row=`<h3 class="fold"><button type="button" data-fold="${g.id}" aria-expanded="${on}"><span class="who">${name}</span><b class="num">${n?`${icon(old?'gray':TONE[g.nc],12)}${n[1].toFixed(2)} ft <svg width="13" height="13" viewBox="0 0 16 16" role="img" aria-label="${g.trend}"><path d="${arrow}" fill="currentColor"/></svg>`:'No data'}</b><span class="sum">${n?`${WORD[g.nc]}. `:'No reading doesn\'t mean no risk. '}${p?`${past?'Forecast peak was':'Forecast:'} ${p[1].toFixed(1)}&nbsp;ft, ${when(p[0]).replaceAll(' ','&nbsp;')}`:'No current forecast'}${was?`<br>December 2023 peak: ${was[1].toFixed(2)}&nbsp;ft`:''}</span></button></h3>`;
 return `<article class="g${on?' open':''}">${row}${post(g,was?.[1])}<div><h3 class="wide">${name}</h3>
 <p class="lvl"><b>${n?n[1].toFixed(2):'No data'}</b>${n?' ft':''}</p>
 ${n?`<p class="trend"><svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><path d="${arrow}" fill="currentColor"/></svg>${g.trend==='steady'?'Steady':`${g.trend==='rising'?'Rising':'Falling'} ${Math.abs(g.rate).toFixed(2)} ft/hr`}</p>${pill(TONE[g.nc],WORD[g.nc])}<p class="soft small">${tag('Observed')} ${when(n[0])}</p>`:'<p class="soft small">No reading doesn\'t mean no risk.</p>'}
 <p class="pk">${p?`<b>${ahead} ${p[1].toFixed(1)}&nbsp;ft</b>, ${when(p[0]).replaceAll(' ','&nbsp;')}${past||p!==g.pk?'':g.open?', still rising when the forecast ends':g.held?', and still that high when the forecast ends':''}<br><span class="soft small">${tag('Forecast')} ${WORD[pc]}</span>`:'<b>No current forecast</b>'}</p>${was?`<p class="pk was"><svg width="24" height="8" aria-hidden="true"><path d="M0 4h24" stroke="var(--ink)" stroke-width="2" stroke-dasharray="5 3"/></svg> <b>December 2023 peak ${was[1].toFixed(2)}&nbsp;ft</b><br>${hi?`${flood?'Highest this flood':'Highest, past 3 days or forecast'}: ${shown(hi)}&nbsp;ft, ${against(hi.v,was[1]).toLowerCase()} ${tag(hi.tag)}`:'No current level to compare.'}</p>`:''}</div>
 ${flags.map(f=>`<div class="flag">${esc(f)}</div>`).join('')}
 <details id="t${g.id}"><summary>Forecast and stages</summary>${p?`<p class="small"><b>Forecast confidence: ${conf[0]}.</b> This page's judgment, because ${esc(conf[1])}. Issued ${full(g.issued)}.</p>`:''}
 <table><tr><th>Time</th><th>Level</th><th>Category</th></tr>${g.ahead.map(x=>`<tr><td>${when(x[0])}</td><td>${x[1].toFixed(1)} ft</td><td>${WORD[S.cat(g,x[1])]}</td></tr>`).join('')}</table>
 <p class="small soft">Near flood stage ${g.st.action} ft, minor ${g.st.minor}, moderate ${g.st.moderate}, major ${g.st.major}. NOAA gauge ${g.id}, USGS ${g.usgs}. <a href="${official(g)}">Official gauge page</a></p><button type="button" class="link" data-spot="${g.id}">Show on the map</button>${g.cam?`<br><button type="button" class="link" data-cam="${g.cam}">${esc(eye(g))}</button>`:''}</details></article>`;
}

// The flow just below Charlotteburg Dam. It has no flood stages and no forecast, so it sits beside the river gauges without changing the flood status.
// The gauge can't show why the flow changed: rain spilling over a full reservoir looks the same as an opened gate.
const num=v=>Math.round(v).toLocaleString('en-US');
function flowing(){
 const d=W?.dam;if(!d)return null;
 const t=Date.parse(d.last),part=d.before?(d.now-d.before)/d.before:null;
 return{t,now:d.now,old:Date.now()-t>3*H,part,trend:part==null||Math.abs(part)<.05?'steady':part>0?'rising':'falling',top:flood?.high?.DAM||d.high||null,label:flood?.high?.DAM?'Highest this flood':'Highest, past 3 days'};
}
function dam(){
 const q=flowing(),was=$('cmpriver').checked?PAST.flow:null,on=opened.has('DAM'),P=M.PPPN4,name='Below Charlotteburg Dam <span>at Pequannock River</span>',Hh=phone.matches?138:176,Y=v=>8+(1-Math.min(v,3000)/3000)*(Hh-16);
 const path=q&&{rising:'M8 2 14 9H10V14H6V9H2Z',falling:'M8 14 2 7H6V2H10V7H14Z',steady:'M14 8 7 2V6H2V10H7V14Z'}[q.trend],day=t=>when(t).replaceAll(' ','&nbsp;'),pct=x=>`${Math.round(x*100)}%`;
 const share=q&&!q.old&&P?.now&&P.age<=S.LIMIT.reading?q.now/OUT.flow(P.now[1]):null,high=flood?.high?.PPPN4,big=q?.top&&high&&flood.high.DAM?OUT.flow(high[1]):null,known=PAST.release;
 const row=`<h3 class="fold"><button type="button" data-fold="DAM" aria-expanded="${on}"><span class="who">${name}</span><b class="num">${q?`${num(q.now)} cu ft/s <svg width="13" height="13" viewBox="0 0 16 16" role="img" aria-label="${q.trend}"><path d="${path}" fill="currentColor"/></svg>`:W?'No data':'Loading'}</b><span class="sum">${q?.top?`${q.label}: ${num(q.top[1])}, ${day(Date.parse(q.top[0]))}`:'How much water is leaving the reservoir'}${was?`<br>December 2023 peak: ${num(was.dam[1])}`:''}</span></button></h3>`;
 const bar=`<svg class="post" width="66" height="${Hh}" viewBox="0 0 66 ${Hh}" role="img" aria-label="Flow below the dam: ${q?`${num(q.now)} cubic feet a second`:'no reading'}${was?`, December 2023 peak ${num(was.dam[1])}`:''}."><rect x="4" y="8" width="22" height="${Hh-16}" fill="none" stroke="#4A6278"/>${q?`<rect x="4" y="${Y(q.now)}" width="22" height="${Hh-8-Y(q.now)}" fill="var(--accent)" opacity=".5"/><path d="M0 ${Y(q.now)}H30" stroke="var(--accent)" stroke-width="3"/>`:''}${[1000,2000,3000].map(v=>`<path d="M26 ${Y(v)}h4" stroke="#6A869E" stroke-width="2"/><text x="33" y="${Y(v)+4.5}">${num(v)}</text>`).join('')}${was?`<path d="M0 ${Y(was.dam[1])}H31" stroke="var(--card)" stroke-width="6"/><path d="M0 ${Y(was.dam[1])}H31" stroke="var(--ink)" stroke-width="2" stroke-dasharray="5 3"/>`:''}</svg>`;
 return `<article class="g${on?' open':''}">${row}${bar}<div><h3 class="wide">${name}</h3>
 <p class="lvl"><b>${q?num(q.now):'No data'}</b>${q?' cu ft/s':''}</p>
 ${q?`<p class="trend"><svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><path d="${path}" fill="currentColor"/></svg>${q.trend==='steady'?'Steady':`${q.trend==='rising'?'Up':'Down'} ${pct(Math.abs(q.part))} in 3 hours`}</p><p class="soft small">${tag('Observed')} ${when(q.t)}</p>`:'<p class="soft small">No reading doesn\'t mean no water is coming.</p>'}
 ${q?.top||share?`<p class="pk">${q.top?`<b>${q.label} ${num(q.top[1])}</b>, ${day(Date.parse(q.top[0]))}<br>`:''}${share?`<span class="soft small">${tag('Calculated')} Now about ${pct(share)} of the water in the Pompton</span>`:''}</p>`:''}
 ${was?`<p class="pk was"><svg width="24" height="8" aria-hidden="true"><path d="M0 4h24" stroke="var(--ink)" stroke-width="2" stroke-dasharray="5 3"/></svg> <b>December 2023 peak ${num(was.dam[1])}</b><br>About ${pct(was.dam[1]/was.pompton[1])} of the Pompton's peak. ${known?esc(known.text):'Dam release: not known.'}</p>`:''}</div>
 ${q?.old?`<div class="flag">This reading is ${span(Date.now()-q.t)} old.</div>`:''}
 <details id="tDAM"><summary>Was the dam opened?</summary><p class="small"><b>This gauge can't say.</b> It measures how much water is leaving Charlotteburg Reservoir, not why. When the reservoir is full, rain spills over the dam, and that looks the same here as an opened gate.</p>
 <table><tr><th></th><th>Dec 2023</th><th>This flood</th></tr><tr><td>Highest flow below the dam</td><td>${num(PAST.flow.dam[1])}</td><td>${flood?.high?.DAM?num(flood.high.DAM[1]):'No data'}</td></tr><tr><td>Highest flow in the Pompton</td><td>${num(PAST.flow.pompton[1])}</td><td>${big?`About ${num(Math.round(big/100)*100)}`:'No data'}</td></tr><tr><td>The dam's share, peak to peak</td><td>${pct(PAST.flow.dam[1]/PAST.flow.pompton[1])}</td><td>${big?pct(flood.high.DAM[1]/big):'No data'}</td></tr><tr><td>Dam release</td><td>${known?`${esc(known.text)}${known.link?` <a href="${esc(known.link)}">Source</a>`:''}`:'Not known'}</td><td>Not known</td></tr></table>
 <p class="small soft">Flow is in cubic feet a second. The page has no release records from Newark, which owns the dam. There's no official flood stage or forecast here, and it doesn't change the flood status. USGS ${DAM_GAUGE}. <a href="https://waterdata.usgs.gov/monitoring-location/USGS-${DAM_GAUGE}/">Official gauge page</a></p><button type="button" class="link" data-cam="NJ_Pequannock_River_at_Macopin_Intake_Dam">See the Macopin river camera, downstream</button></details></article>`;
}

function roads(M){
 // Official notices first, then what the river gauges say.
 const {official,failed}=MAP.announced(),rows=S.settle(S.roadRows(M),official,M),shut=S.notices(official).filter(n=>!S.reopened(n)),tone=['orange','yellow','gray','gray'];
 const status=n=>esc(n.status.replace(/[\s.]+$/,'')),from=n=>`Announced by ${esc(n.source)}, ${full(n.t)}.${n.link?` <a href="${esc(n.link)}">See the announcement</a>`:''}`;
 const also=r=>r.said.filter(n=>n!==r.lead).map(n=>`${tag('Official')} ${esc(n.road)}: ${status(n)}. ${from(n)}`),back=r=>r.again?'The river has reached this level again since the road reopened.':'';
 const map=(i,name)=>` <button type="button" class="link" ${i} aria-label="Show ${esc(name)} on the map">Map</button>`,small=t=>t?`<p class="soft small">${t}</p>`:'';
 const tr=r=>`<tr><td data-l="When">${r.lead?`${pill(r.rule==='closed'?'red':'gray',`Official: ${r.lead.status}`)}${small(from(r.lead))}${small(`River gauge: ${esc(r.t)}. ${esc(r.note)}`)}`:`${pill(tone[r.k],r.t)}${small(esc(r.note))}${small(back(r))}`}${also(r).map(small).join('')}</td><td data-l="Where"><b>${esc(r.name)}</b>${r.lines?map(`data-road="${rows.indexOf(r)}"`,r.name):''}</td><td data-l="What">${esc(S.listedAs(r))}</td><td data-l="Level">${esc(r.at)}, ${r.lv} ft</td></tr>`;
 // Announced closures that aren't one of the National Weather Service's listed roads.
 const extra=n=>`<tr><td data-l="When">${pill('red',`Official: ${n.status}`)}${small(from(n))}</td><td data-l="Where"><b>${esc(n.road)}</b>${n.lines?.length?map(`data-notice="${shut.indexOf(n)}"`,n.road):''}</td><td data-l="What">${rows.some(r=>r.said.includes(n))?'Also listed below, with other roads':'No gauge level is listed for this road'}</td><td data-l="Level"></td></tr>`;
 const table=(a,first='')=>`<table class="rows"><thead><tr><th>Status or estimated time</th><th>Road or area</th><th>What NWS lists</th><th>Gauge level</th></tr></thead><tbody>${first}${a.map(tr).join('')}</tbody></table>`;
 const order=r=>r.rule==='closed'?0:r.rule==='open'?2:1,main=rows.filter(r=>r.k!==3||r.rule==='closed').sort((a,b)=>order(a)-order(b)),rest=rows.filter(r=>!main.includes(r)),odd=shut.filter(n=>!rows.some(r=>r.lead===n));
 $('roads').innerHTML=(main.length||odd.length?table(main,odd.map(extra).join('')):'<p>No listed road level is reached or forecast. Streets can still flood.</p>')+(rest.length?`<details id="rest"><summary>${rest.length} more that the forecast doesn't reach</summary>${table(rest)}</details>`:'');
 // The phone dashboard shows a short list: every official closure, then Lincoln Park, then levels reached now, then ones the river has dropped below, then what's next.
 const near=main.filter(r=>r.k<2&&r.rule!=='closed').sort((a,b)=>order(a)-order(b)||/Lincoln Park/.test(b.name+b.what)-/Lincoln Park/.test(a.name+a.what)||a.k-b.k||a.was-b.was||(a.k?a.o-b.o:b.o-a.o));
 const li=(t,name,lines)=>`<li>${icon(t,14)}<div><b>${esc(name)}</b>${lines.filter(Boolean).map(x=>`<span>${x}</span>`).join('')}</div></li>`,gaugeSays=r=>`${esc(S.listedAs(r,r.k===0&&!r.was?' at this river level':` at ${r.lv} ft`))}. ${esc(r.t)}.`;
 const top=shut.map(n=>{const r=rows.filter(r=>r.lead===n).sort((a,b)=>a.k-b.k)[0];return li('red',n.road,[`${tag('Official')} ${status(n)}. ${from(n)}`,r&&`River gauge: ${gaugeSays(r)}`])});
 const low=near.map(r=>r.lead?li('gray',r.name,[`${tag('Official')} ${status(r.lead)}. ${from(r.lead)}`,`River gauge: ${gaugeSays(r)}`]):li(tone[r.k],r.name,[...also(r),gaugeSays(r),back(r)]));
 $('avoid').innerHTML=top.length||low.length?`<ul>${top.join('')}${low.slice(0,Math.max(3,6-top.length)).join('')}</ul>`:main.length?'<p>River data is missing, so road times can\'t be worked out. That doesn\'t mean roads are clear.</p>':'<p>No listed road level is reached or forecast. Streets can still flood.</p>';
 const count=top.length+low.length;$('avoidall').textContent=count>6?`All ${count} roads, with times`:'Road times and trigger levels';
 for(const id of ['avoidbad','roadsbad'])$(id).hidden=!failed;
 $('roads').onclick=e=>{const b=e.target.closest('[data-road],[data-notice]');if(b)MAP.show(b.dataset.road?rows[b.dataset.road].lines:shut[b.dataset.notice].lines)};
 return rows;
}

function next(M,W,rows){
 const list=S.upcoming(M,rows,W?OUT.rainfall(W,Date.now(),72*H):null),li=x=>`<li><time>${when(quarter(x.t))}</time><div><b>${esc(x.what)}</b><span>${x.tone?icon(x.tone,12):''}${esc(x.note)}</span>${tag(x.tag)}</div></li>`;
 $('next').innerHTML=list.slice(0,5).map(li).join('');const no=S.blind(M).map(g=>g.at);$('nonext').hidden=!!list.length&&!no.length;
 $('nonext').textContent=no.length?`The river forecast is missing for ${listed(no)}, so its peak and road times aren't listed. That doesn't mean there is no risk.`:'No river peaks or listed road levels are ahead in the forecast.';
 $('nextmore').hidden=list.length<=5;$('nextrest').innerHTML=list.slice(5).map(li).join('');
}

function sources(d,M,W){
 const row=(url,name,t,limit,word='')=>{const at=Date.parse(t)||(Number.isFinite(t)?t:0),ok=at&&Date.now()-at<=limit;return `<tr><td><a href="${url}">${esc(name)}</a></td><td>${at?word+full(at):'No data'}</td><td>${pill(ok?'green':'gray',ok?'Current':at?'Old':'Missing')}</td></tr>`};
 const u='https://waterdata.usgs.gov/monitoring-location/USGS-';
 $('sources').innerHTML=`<table><tr><th>Source</th><th>Latest</th><th>Status</th></tr>${Object.values(M).map(g=>row(`${u}${g.usgs}/`,`USGS level, ${g.at}`,g.now?.[0],S.LIMIT.reading)+row(official(g),`NWS river forecast, ${g.at}`,g.issued,S.LIMIT.forecast,'Issued ')).join('')}${row('https://www.weather.gov/phi','NWS warnings',d.alerts?.checkedAt,S.LIMIT.warnings,'Checked ')}${W?row(`${u}405529074180901/`,'USGS rain gauge, Lincoln Park',W.rain?.last,3*H)+row('https://forecast.weather.gov/MapClick.php?lat=40.9243&lon=-74.3021','NWS weather forecast',W.forecast?.updated,24*H,'Updated ')+row('https://www.weather.gov/wrh/timeseries?site=KCDW','NWS weather station, Caldwell airport',W.now?.at,3*H)+row(`${u}01382385/`,'USGS flow below Charlotteburg Reservoir',W.dam?.last,3*H):''}</table>`;
}

let D=null,M=null,W=null,broke=0,flood=null,memory;   // memory: this flood's start and highest levels, from the saved copy.
function render(){
 M=S.build(D);flood=track(D.gauges,memory||SEED,Date.now(),W?.dam);
 const open=[...document.querySelectorAll('details[id][open]')].map(e=>e.id);
 // Each part is drawn on its own, so a fault in one can't blank the rest. The yellow bar says when a part is missing.
 broke=0;const part=f=>{try{return f()}catch(e){broke++;console.error(e)}};
 part(()=>status(D,M));part(()=>warnings(D));part(()=>{const cards=Object.values(M).map(gauge);cards.splice(1,0,dam());$('riverlist').innerHTML=cards.join('')});
 const rows=part(()=>roads(M))||[];
 part(()=>next(M,W,rows));part(()=>MAP.update(M,rows));part(()=>OUT.update({M,W,rows}));part(()=>CHART.update({M,W,flood}));part(()=>sources(D,M,W));part(()=>fresh(D,M));
 open.forEach(i=>$(i)&&($(i).open=true));
}
// The saved copy fills gaps on the first load only. It keeps its old times, so the page marks it as old.
const saved=()=>fetch('data.json',{cache:'no-store'}).then(r=>r.json()).catch(()=>({}));
let busy=false,last=0;
async function load(){
 if(busy)return;busy=true;
 try{
  const d=await readFeeds({old:D||{}});
  if(!D&&d.errors.length){const s=await saved();for(const id in d.gauges){const g=d.gauges[id],o=s.gauges?.[id]||{};if(!g.observed.length)g.observed=o.observed||[];g.forecast??=o.forecast||null}d.alerts??=s.alerts||null}
  D=d;last=Date.now();render();
 }finally{busy=false}
}
async function weather(){
 const w=await readWeather({old:W||{}});
 if(!W&&w.errors.length){const s=(await saved()).weather||{};for(const k of ['rain','dam','upstream','forecast','now'])w[k]??=s[k]||null}
 W=w;if(D)render();
}
// The December 2023 comparison. The saved copy is read once, the first time either switch is turned on.
for(const b of document.querySelectorAll('[data-compare]'))b.onchange=async()=>{if(D)render();if(memory===undefined){memory=null;memory=(await saved()).flood||null;if(D)render()}};
const clock=()=>{$('clock').textContent=F(Date.now(),{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})};
$('riverlist').onclick=e=>{const b=e.target.closest('[data-spot]'),c=e.target.closest('[data-cam]'),f=e.target.closest('[data-fold]');if(f)unfold(f.dataset.fold,!opened.has(f.dataset.fold));if(b)MAP.show(M[b.dataset.spot].spot);if(c)MAP.look(c.dataset.cam)};
// The levels in the phone's status box open that river's card.
$('strip').onclick=e=>{const a=e.target.closest('[data-jump]');if(!a)return;e.preventDefault();unfold(a.dataset.jump,true);$(`t${a.dataset.jump}`).closest('.g').scrollIntoView({block:'start',behavior:'smooth'})};
// The welcome box opens by itself once per browser. "About this page" opens it again. The current status stays at its top.
const about=$('about');
let seen=false;try{seen=!!localStorage.getItem('about')}catch{}
const done=()=>{try{localStorage.setItem('about','1')}catch{}about.close()};
about.oncancel=done;about.onclick=e=>{if(e.target===about)done()};$('aboutclose').onclick=done;
$('aboutopen').onclick=()=>{about.showModal();about.querySelector('.in').scrollTop=0};
if(!seen)about.showModal?.();
clock();setInterval(clock,1e4);
MAP.start(()=>{if(D)render()});OUT.start();CHART.start();load();weather();
// Rivers and warnings every 5 minutes, weather every 15, and nothing while the page is in the background.
setInterval(()=>document.hidden||load(),3e5);setInterval(()=>document.hidden||weather(),9e5);
setInterval(()=>{if(D){M=S.build(D);fresh(D,M);status(D,M)}},6e4);
phone.addEventListener('change',()=>{if(D)render()});
document.addEventListener('visibilitychange',()=>{if(document.hidden)return;clock();if(Date.now()-last>12e4)load();if(!W||Date.now()-Date.parse(W.checkedAt)>9e5)weather()});
