// Loads the data, works out the status, and fills in the page. The rules are in status.js.
import {readFeeds,readWeather,said} from './feeds.js';
import {BROOK,DAMS,GAUGES,TONE,UPRIVER,WORD} from './gauges.js';
import * as S from './status.js';
import {NEWS,POLICE} from './config.js';
import {onMode,phone,simple} from './views.js';
import {draw as basics} from './simple.js';
import {$,F,H,esc,ft,full,hm,icon,listed,pill,quarter,span,tag,when,used} from './util.js';

// River levels, warnings and roads need only the files imported above. Each part below loads by itself after those, so one that's slow or missing can't hold up the rest.
// A part is null until it arrives, and everything here works without it. `files` lists every file a part needs beyond the ones above.
let MAP=null,OUT=null,CHART=null,PASTS=null,CAMERAS=null;
const say=(i,t)=>{$(i).textContent=t;$(i).hidden=!t};
const PARTS={
 cameras:{what:['the river cameras'],files:['cameras'],set(m){CAMERAS=m;stamps()}},
 history:{what:['the December 2023 comparison'],files:['history'],set(m){PASTS=m}},
 map:{what:['the flood map','official closures'],files:['cameras','aerial','map'],set(m){MAP=m;say('mapmsg','');m.start(()=>{if(D)render()})},
  sorry(){say('mapmsg','The flood map couldn\'t load. That doesn\'t mean there is no flooding.');say('repoff','Reports can\'t be sent because the map didn\'t load. You can call Lincoln Park\'s non-emergency line at 973-694-0401.');$('reperr').hidden=false}},
 outlook:{what:['the weather'],files:['outlook'],set(m){OUT=m;$('rtime').textContent='Loading radar.';m.start()},
  sorry(){$('wxnow').textContent=$('days').textContent='This part couldn\'t load.';$('rtime').textContent='Radar couldn\'t load. That doesn\'t mean it\'s dry.'}},
 chart:{what:['the river chart'],files:['outlook','chart'],set(m){CHART=m;$('bigkey').textContent='';m.start()},sorry(){$('bigkey').textContent='The chart couldn\'t load.'}}
};
const lost=new Set(),got={},have=new Set();   // Parts that couldn't load, files already read, and parts that are in.
// Reads each file first, with more tries if it doesn't arrive (readFile is in index.html). Starting a part only then means a browser never remembers a failed one.
const whole=n=>got[n]||=Promise.resolve(globalThis.readFile?.(import.meta.resolve?.(`./${n}.js`)??`./${n}.js`)).catch(e=>{delete got[n];throw e});
async function bring(id){
 const p=PARTS[id];
 try{await Promise.all(p.files.map(whole));const m=await import(`./${id}.js`);have.add(id);lost.delete(id);p.set(m)}
 catch(e){console.error(e);if(!have.has(id)){lost.add(id);p.sorry?.()}}
 if(D)render();
}
let bringing=null;
// The simple view needs only the map's list of closures, so on a weak signal it skips the rest until someone switches.
const parts=()=>bringing||=Promise.all(Object.keys(PARTS).filter(id=>!have.has(id)&&(id==='map'||!simple())).map(bring)).finally(()=>{bringing=null;if(D)fresh(D,M)});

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
 // A missing extra, such as the map, doesn't make the levels any less current, so the header still says when they're from.
 const extra=!text&&lost.size?`<b>Couldn't load ${listed([...lost].flatMap(id=>PARTS[id].what))}.</b> River levels and warnings still work. ${bringing?'Trying again\u2026':'<button type="button" class="link" data-again>Try again</button>'}`:'';
 $('fresh').hidden=!text&&!extra;$('fresh').firstElementChild.innerHTML=text||extra;
 $('live').innerHTML=text?`${icon('gray',12)}Not fully up to date`:`${icon('green',12)}Live. Levels from ${hm(worst)}`;
}

function status(d,M){
 const o=S.overall(d,M);
 $('status').className=`status is-${o.tone}`;
 $('flag').innerHTML=`${icon(o.tone,34)}<b>${esc(o.label)}</b>`;
 $('aboutnow').className=`now is-${o.tone}`;$('aboutnow').innerHTML=`${icon(o.tone,22)}<span>${o.head.startsWith(o.label)?'':`<b>${esc(o.label)}</b>`}${esc(o.head)}</span>`;
 $('head').textContent=o.head;$('sub').textContent=o.sub;$('act').textContent=o.act;
 const arrow={rising:'\u2191',falling:'\u2193',steady:'\u2192'};
 $('strip').innerHTML=Object.values(M).map(g=>{const old=!g.now||g.age>S.LIMIT.reading;return `<a href="#t${g.id}" data-jump="${g.id}"><span>${esc(g.at)}</span><b>${icon(old?'gray':TONE[g.nc],12)}${g.now?`${g.now[1].toFixed(1)} ft`:'No data'}</b><small>${old?g.now?'Old reading':'':`${arrow[g.trend]} ${g.trend}`}</small></a>`}).join('');
}

// The newest post from Lincoln Park Police, in the status box and the welcome box. An old post drops out by itself.
function police(){
 const on=Date.now()<Date.parse(POLICE.until);
 for(const e of document.querySelectorAll('[data-police]'))e.innerHTML=on?`<a href="${esc(POLICE.link)}">${esc(POLICE.title)} from Lincoln Park Police</a> <span class="soft small">As of ${when(Date.parse(POLICE.posted))}, on Facebook. <a href="${esc(POLICE.page)}">See all police posts</a></span>`:`<a href="${esc(POLICE.page)}">Updates from Lincoln Park Police</a> <span class="soft small">On Facebook.</span>`;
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
 s+=`<rect x="12" y="8" width="14" height="${Hh-16}" fill="#EEF4F8" stroke="var(--edge)"/>`;
 for(let f=lo;f<hi;f+=step)s+=`<rect x="12" y="${Y(f+step/2)}" width="14" height="${Y(f)-Y(f+step/2)}" fill="#0A1420"/>`;
 if(now!=null)s+=`<rect x="12" y="${Y(now)}" width="14" height="${Hh-8-Y(now)}" fill="var(--accent)" opacity=".5"/><path d="M0 ${Y(now)}H27" stroke="var(--accent)" stroke-width="3"/>`;
 let label=Infinity;   // Labels that would overlap move up, and their marks stay put.
 for(const [k,c] of [['action','--yellow'],['minor','--orange'],['moderate','--redtext'],['major','--redtext']]){label=Math.min(Y(g.st[k])+4.5,label-13);s+=`<path d="M28 ${Y(g.st[k])}h9" stroke="var(${c})" stroke-width="3"/><text x="41" y="${label}">${g.st[k]}</text>`}
 if(was)s+=`<path d="M0 ${Y(was)}H38" stroke="var(--card)" stroke-width="6"/><path d="M0 ${Y(was)}H38" stroke="var(--ink)" stroke-width="2" stroke-dasharray="5 3"/>`;
 if(top!=null)s+=`<path d="M10 ${Y(top)}l-9 -5.5v11Z" fill="var(--ink)" stroke="var(--card)"/>`;
 return `<svg class="post" width="66" height="${Hh}" viewBox="0 0 66 ${Hh}" role="img" aria-label="${esc(g.at)}: ${now!=null?`water at ${ft(now)} feet`:'no reading'}${top!=null?`, highest forecast ${top.toFixed(1)} feet`:''}${was?`, December 2023 peak ${was} feet`:''}. Flood stage is ${g.st.minor} feet.">${s}</svg>`;
}
const opened=new Set();   // River cards someone has opened on a phone. On wider screens they're always open.
function unfold(id,on){const c=$(`t${id}`).closest('.g');on?opened.add(id):opened.delete(id);c.classList.toggle('open',on);c.querySelector('[data-fold]').setAttribute('aria-expanded',on)}
// River cameras on the river cards. stamp holds each camera's newest photo time, and feeds holds the photos someone has opened, so a refresh of the cards keeps them.
const stamp={},feeds=new Map(),CAM='<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h4l2-3h6l2 3h4v13H3Z" fill="currentColor"/><circle cx="12" cy="13" r="4" fill="var(--card)"/></svg>';
const camera=g=>CAMERAS?.CAMS.find(c=>c.id===g.cam);
function camrow(g,cls){
 const c=camera(g);if(!c)return '';
 return `<p class="camrow ${cls}"><button type="button" data-feed="${g.id}" aria-expanded="${feeds.has(g.id)}">${CAM}<span><b>River camera feed</b> <span data-asof="${c.id}"${CAMERAS.old(stamp[c.id])?' class="old"':''}>${esc(CAMERAS.asOf(stamp[c.id]))}</span>${g.camAt?`<small>${esc(g.camAt)}</small>`:''}</span></button></p>`;
}
function slots(){for(const [id,f] of feeds)document.querySelector(`[data-slot="${id}"]`)?.replaceChildren(f)}
function watch(id){
 const on=!feeds.has(id);on?feeds.set(id,CAMERAS.feed(camera(GAUGES[id]))):feeds.delete(id);
 if(on)slots();else document.querySelector(`[data-slot="${id}"]`).replaceChildren();
 for(const b of document.querySelectorAll(`[data-feed="${id}"]`))b.setAttribute('aria-expanded',on);
}
// Asks when each gauge's camera last took a photo. A newer photo replaces one that's already open.
function stamps(){
 for(const c of new Set(Object.values(GAUGES).map(camera).filter(Boolean)))CAMERAS.taken(c).then(t=>{
  const was=stamp[c.id];stamp[c.id]=t;
  for(const x of document.querySelectorAll(`[data-asof="${c.id}"]`)){x.textContent=CAMERAS.asOf(t);x.className=CAMERAS.old(t)?'old':''}
  if(t&&was&&t!==was){for(const id of feeds.keys())if(GAUGES[id].cam===c.id)feeds.set(id,CAMERAS.feed(c));slots()}
 });
}
// "Flow: 4,630 cu ft/s, up 400 an hour". The short form, for a folded card on a phone, gives the direction instead of the rate.
function flowline(g,brief){
 const f=S.flowing(g);if(!f)return'Flow: no data';
 const n=v=>Math.round(v).toLocaleString('en-US'),step=Math.abs(f.rate)>=1000?100:10,off=Math.abs(f.t-(g.now?.[0]??0))>45*6e4?` at ${when(f.t)}`:'';
 // Water backing up from downstream can cut the flow while the river stays high, so falling flow alone never reads as good news.
 const but=f.trend==='falling'&&g.now&&g.trend!=='falling'?", but the level isn't falling":'';
 return`Flow: <b>${n(f.v)} cu ft/s</b>${off}${!f.trend?'':f.trend==='steady'?', steady':brief?`, ${f.trend}`:`, ${f.rate>0?'up':'down'} ${n(Math.round(Math.abs(f.rate)/step)*step)} an hour`}${but}`;
}
const ARROW={rising:'M8 2 14 9H10V14H6V9H2Z',falling:'M8 14 2 7H6V2H10V7H14Z',steady:'M14 8 7 2V6H2V10H7V14Z'};
// The brook in town: a level and its direction, with no flood category, because nobody has set one.
function brook(g){
 const n=g.now,old=n&&g.age>S.LIMIT.reading,note=S.jumpNote(g.jumps);
 return`<p class="brk"><b>${esc(g.at)}</b> ${n?`<span class="num"><b>${n[1].toFixed(2)} ft</b>${old?'':` <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true"><path d="${ARROW[g.trend]}" fill="currentColor"/></svg> ${g.trend}`}</span> <span class="soft">${when(n[0])}</span>`:'<span class="num">No data</span>'}</p>
 ${old?`<p class="flag">This reading is ${span(g.age)} old.</p>`:''}${note?`<p class="flag">${note}</p>`:''}<p class="small soft">${n?'':'No reading doesn\'t mean no risk. '}<i class="dis">No official flood stage or forecast, and it doesn't change the flood status on this page.</i>${$('cmpriver').checked?` December 2023 peak: ${g.dec23.toFixed(2)}&nbsp;ft.`:''} <a href="https://waterdata.usgs.gov/monitoring-location/USGS-${g.usgs}/">USGS gauge</a></p>`;
}
function gauge(g){
 const {PAST,against,highest,shown}=PASTS||{},was=PASTS&&$('cmpriver').checked?PAST.peak[g.id]:null,hi=was&&highest(g,flood);
 const n=g.now,p=g.crest&&g.pk&&g.crest[1]>g.pk[1]?g.crest:g.pk,past=n&&p&&p[0]<=n[0],pc=p&&S.cat(g,p[1]),old=n&&g.age>S.LIMIT.reading;
 const arrow=ARROW[g.trend];
 const conf=g.fast?['Low',`the river is already ${n[1]>g.fast[1]+.02?'above':'close to'} the ${ft(g.fast[1])} ft forecast for ${when(g.fast[0])}, and still rising`]:g.issued&&Date.now()-g.issued>12*H?['Low',`the forecast is ${span(Date.now()-g.issued)} old`]:['Medium','the river is tracking the forecast, but more rain would change it'];
 const flags=[old?`This reading is ${span(g.age)} old.`:'',S.jumpNote(g.jumps),g.fast?n[1]>g.fast[1]?`Running ahead of the forecast: ${ft(n[1])} ft at ${when(n[0])}, against ${ft(g.fast[1])} ft forecast for ${when(g.fast[0])}.`:`Rising sooner than forecast: already ${ft(n[1])} ft at ${when(n[0])}. The forecast is ${ft(g.fast[1])} ft for ${when(g.fast[0])}.`:g.over&&g.trend==='rising'?'Above its forecast peak and still rising.':'',g.again?`Forecast to rise again after ${when(g.again.from[0])}, to ${g.again.to[1].toFixed(1)} ft at ${when(g.again.to[0])}${g.again.open?', and still rising when the forecast ends':''}.`:'',g.issued&&Date.now()-g.issued>S.LIMIT.forecast?`The forecast is ${span(Date.now()-g.issued)} old.`:''].filter(Boolean);
 const ahead=p&&(past?'Forecast peak was':n&&(n[1]>p[1]+.02||g.passed)&&g.trend!=='rising'?'Highest forecast ahead':g.held||g.open?'Forecast to reach':'Forecast peak'),on=opened.has(g.id),name=`${esc(g.at)} <span>at ${esc(g.river)}</span>`;
 // On phones each river is a short row that opens the rest of its card. Warnings about the gauge show either way.
 const row=`<h3 class="fold"><button type="button" data-fold="${g.id}" aria-expanded="${on}"><span class="who">${name}</span><b class="num">${n?`${icon(old?'gray':TONE[g.nc],12)}${n[1].toFixed(2)} ft <svg width="13" height="13" viewBox="0 0 16 16" role="img" aria-label="${g.trend}"><path d="${arrow}" fill="currentColor"/></svg>`:'No data'}</b><span class="sum">${n?`${WORD[g.nc]}. `:'No reading doesn\'t mean no risk. '}${p?`${past?'Forecast peak was':'Forecast:'} ${p[1].toFixed(1)}&nbsp;ft, ${when(p[0]).replaceAll(' ','&nbsp;')}`:'No current forecast'}${was?`<br>December 2023 peak: ${was[1].toFixed(2)}&nbsp;ft`:''}<br>${flowline(g,true)}</span></button></h3>`;
 return `<article class="g${on?' open':''}">${row}${camrow(g,'low')}${post(g,was?.[1])}<div><h3 class="wide">${name}</h3>${camrow(g,'wide')}
 <p class="lvl"><b>${n?n[1].toFixed(2):'No data'}</b>${n?' ft':''}</p>
 ${n?`<p class="trend"><svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><path d="${arrow}" fill="currentColor"/></svg>${g.trend==='steady'?'Steady':`${g.trend==='rising'?'Rising':'Falling'} ${Math.abs(g.rate).toFixed(2)} ft/hr`}</p><p class="flow">${flowline(g)}</p>${pill(TONE[g.nc],WORD[g.nc])}<p class="soft small">${tag('Observed')} ${when(n[0])}</p>`:'<p class="soft small">No reading doesn\'t mean no risk.</p>'}
 <p class="pk">${p?`<b>${ahead} ${p[1].toFixed(1)}&nbsp;ft</b>, ${when(p[0]).replaceAll(' ','&nbsp;')}${past||p!==g.pk?'':g.open?', still rising when the forecast ends':g.held?', and still that high when the forecast ends':''}<br><span class="soft small">${tag('Forecast')} ${WORD[pc]}</span>`:'<b>No current forecast</b>'}</p>${was?`<p class="pk was"><svg width="24" height="8" aria-hidden="true"><path d="M0 4h24" stroke="var(--ink)" stroke-width="2" stroke-dasharray="5 3"/></svg> <b>December 2023 peak ${was[1].toFixed(2)}&nbsp;ft</b><br>${hi?`${flood?'Highest this flood':'Highest, past 3 days or forecast'}: ${shown(hi)}&nbsp;ft, ${against(hi.v,was[1]).toLowerCase()} ${tag(hi.tag)}`:'No current level to compare.'}</p>`:''}</div>
 ${g.cam?`<div class="camslot" data-slot="${g.id}"></div>`:''}${flags.map(f=>`<div class="flag">${esc(f)}</div>`).join('')}
 <details id="t${g.id}"><summary>Forecast and stages</summary>${p?`<p class="small"><b>Forecast confidence: ${conf[0]}.</b> This page's judgment, because ${esc(conf[1])}. Issued ${full(g.issued)}.</p>`:''}
 <table><tr><th>Time</th><th>Level</th><th>Category</th></tr>${g.ahead.map(x=>`<tr><td>${when(x[0])}</td><td>${x[1].toFixed(1)} ft</td><td>${WORD[S.cat(g,x[1])]}</td></tr>`).join('')}</table>
 <p class="small soft">Near flood stage ${g.st.action} ft, minor ${g.st.minor}, moderate ${g.st.moderate}, major ${g.st.major}. NOAA gauge ${g.id}, USGS ${g.usgs}. <a href="${official(g)}">Official gauge page</a></p>${GAUGES[g.id]?`<button type="button" class="link" data-spot="${g.id}">Show on the map</button>`:''}</details></article>`;
}

// How much water is passing just below each upstream dam. It shows when someone turns it on, and never changes the flood status.
// The gauges can't show why the flow changed: a full reservoir spilling over looks the same as an opened gate.
const climbs=new Map();   // when each dam was last climbing fast
function dams(){
 // A fast climb opens the section by itself. Once someone closes it, the same climb can't open it again, but the note stays.
 const now=Date.now(),fast=S.climbing(W?.dams,now),note=$('damfast'),said=fast.map(x=>`Outflow below ${x.name} is climbing fast: ${Math.round(x.from).toLocaleString('en-US')} to ${Math.round(x.to).toLocaleString('en-US')} cu ft/s in 3 hours, as of ${when(x.t)}.`).join(' ');
 for(const x of fast){if(now-(climbs.get(x.id)??-Infinity)>3*H)$('damshow').checked=true;climbs.set(x.id,now)}
 note.hidden=!said;if(note.dataset.said!==said){note.dataset.said=said;note.textContent=said&&`${said}*`}
 const on=$('damshow').checked,PAST=PASTS?.PAST,was=PAST&&$('cmpriver').checked,P=M?.PPPN4,measured=S.flowing(P),pompton=measured&&now-measured.t<=S.LIMIT.reading?measured.v:OUT&&P?.now&&P.age<=S.LIMIT.reading?OUT.flow(P.now[1]):null,num=v=>Math.round(v).toLocaleString('en-US');
 $('damfoot').hidden=!on&&!said;$('damfoot').querySelector('a').href=`https://waterdata.usgs.gov/monitoring-location/USGS-${DAMS[fast[0]?.id||'DAM'].usgs}/`;
 $('dams').hidden=!on;if(!on)return;
 const row=([id,x])=>{
  const d=W?.dams?.[id],name=`<b>${esc(x.name)}</b> <span>${esc(x.river)}</span>`,then=was?`<p>December 2023 peak: ${num(PAST.flow[id][1])}, about ${Math.round(PAST.flow[id][1]/PAST.flow.pompton[1]*100)}% of the Pompton's peak</p>`:'';
  if(!d)return `<li><h3>${name}</h3><strong>${W?'No data':'Loading'}</strong>${W?'<p>No reading doesn\'t mean no water is coming.</p>':''}${then}</li>`;
  const t=Date.parse(d.last),old=Date.now()-t>3*H,p=d.before?(d.now-d.before)/d.before:0,trend=Math.abs(p)<.05?'steady':p>0?'rising':'falling',share=pompton&&!old?d.now/pompton:0,mine=flood?.high?.[id],top=mine||d.high;
  const path={rising:'M8 2 14 9H10V14H6V9H2Z',falling:'M8 14 2 7H6V2H10V7H14Z',steady:'M14 8 7 2V6H2V10H7V14Z'}[trend];
  return `<li><h3>${name}</h3><strong>${num(d.now)} cu ft/s <svg width="13" height="13" viewBox="0 0 16 16" role="img" aria-label="${trend}"><path d="${path}" fill="currentColor"/></svg></strong>
  <p>${when(t)}${old?`, <b>${span(Date.now()-t)} old</b>`:''}. ${trend==='steady'?'Steady':`${p>0?'Up':'Down'} ${Math.round(Math.abs(p)*100)}% in 3 hours`}.${share&&share<1?` About ${Math.round(share*100)}% of the Pompton's water.`:''}</p>${top?`<p>${mine?'Highest this flood':'Highest, past 3 days'}: ${num(top[1])}, ${when(Date.parse(top[0]))}</p>`:''}${then}</li>`};
 const known=PAST?.release;
 $('dams').innerHTML=`<h3 class="dh">Outflow below upstream dams ${tag('Observed')}</h3><ul>${Object.entries(DAMS).map(row).join('')}</ul>
 <p class="small dis"><b>Note: the above data is not an official announcement of a dam release*</b></p>
 <p class="small soft">${was?`Dam releases in December 2023: ${known?`${esc(known.text)}${known.link?` <a href="${esc(known.link)}">Source</a>`:''}`:'not known'}. `:''}Cu ft/s is cubic feet of water a second. Shares are this page's math. USGS gauges: ${Object.values(DAMS).map(x=>`<a href="https://waterdata.usgs.gov/monitoring-location/USGS-${x.usgs}/">${esc(x.name)}</a>`).join(', ')}.</p>`;
}

function roads(M){
 // Official notices first, then what the river gauges say.
 const {official,failed}=MAP?MAP.announced():{official:[],failed:lost.has('map')},rows=S.settle(S.roadRows(M),official,M),shut=S.notices(official).filter(n=>!S.reopened(n)),tone=['orange','yellow','gray','gray'];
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
 $('roads').onclick=e=>{const b=e.target.closest('[data-road],[data-notice]');if(b)MAP?.show(b.dataset.road?rows[b.dataset.road].lines:shut[b.dataset.notice].lines)};
 return rows;
}

function next(M,W,rows){
 const list=S.upcoming(M,rows,W&&OUT?OUT.rainfall(W,Date.now(),72*H):null),li=x=>`<li><time>${when(quarter(x.t))}</time><div><b>${esc(x.what)}</b><span>${x.tone?icon(x.tone,12):''}${esc(x.note)}</span>${tag(x.tag)}</div></li>`;
 $('next').innerHTML=list.slice(0,5).map(li).join('');const no=S.blind(M).map(g=>g.at);$('nonext').hidden=!!list.length&&!no.length;
 $('nonext').textContent=no.length?`The river forecast is missing for ${listed(no)}, so its peak and road times aren't listed. That doesn't mean there is no risk.`:'No river peaks or listed road levels are ahead in the forecast.';
 $('nextmore').hidden=list.length<=5;$('nextrest').innerHTML=list.slice(5).map(li).join('');
}

function sources(d,M,W){
 const row=(url,name,t,limit,word='')=>{const at=Date.parse(t)||(Number.isFinite(t)?t:0),ok=at&&Date.now()-at<=limit;return `<tr><td><a href="${url}">${esc(name)}</a></td><td>${at?word+full(at):'No data'}</td><td>${pill(ok?'green':'gray',ok?'Current':at?'Old':'Missing')}</td></tr>`};
 const u='https://waterdata.usgs.gov/monitoring-location/USGS-';
 $('sources').innerHTML=`<table><tr><th>Source</th><th>Latest</th><th>Status</th></tr>${Object.values({...M,...S.build(d,Date.now(),UPRIVER)}).map(g=>row(`${u}${g.usgs}/`,`USGS level and flow, ${g.at}`,g.now?.[0],S.LIMIT.reading)+row(official(g),`NWS river forecast, ${g.at}`,g.issued,S.LIMIT.forecast,'Issued ')).join('')}${Object.values(S.build(d,Date.now(),BROOK)).map(g=>row(`${u}${g.usgs}/`,`USGS level, ${g.at}`,g.now?.[0],S.LIMIT.reading)).join('')}${row('https://www.weather.gov/phi','NWS warnings',d.alerts?.checkedAt,S.LIMIT.warnings,'Checked ')}${W?row(`${u}405529074180901/`,'USGS rain gauge, Lincoln Park',W.rain?.last,3*H)+row('https://forecast.weather.gov/MapClick.php?lat=40.9243&lon=-74.3021','NWS weather forecast',W.forecast?.updated,24*H,'Updated ')+row('https://www.weather.gov/wrh/timeseries?site=KCDW','NWS weather station, Caldwell airport',W.now?.at,3*H)+Object.entries(DAMS).map(([id,x])=>row(`${u}${x.usgs}/`,`USGS flow below the dam, ${x.name}`,W.dams?.[id]?.last,3*H)).join(''):''}</table>`;
}

let D=null,M=null,W=null,broke=0,flood=null,memory;   // memory: this flood's start and highest levels, from the saved copy.
function render(){
 M=S.build(D);flood=PASTS?PASTS.track(D.gauges,memory||PASTS.SEED,Date.now(),W?.dams):null;
 const open=[...document.querySelectorAll('details[id][open]')].map(e=>e.id);
 // Each part is drawn on its own, so a fault in one can't blank the rest. The yellow bar says when a part is missing.
 broke=0;const part=f=>{try{return f()}catch(e){broke++;console.error(e)}};
 part(()=>status(D,M));part(()=>warnings(D));part(()=>{$('riverlist').innerHTML=Object.values(M).map(gauge).join('');slots()});
 part(()=>{$('brook').innerHTML=Object.values(S.build(D,Date.now(),BROOK)).map(brook).join('')});
 part(()=>{$('upriver').innerHTML=`<h3 class="dh">Upstream early look</h3><p class="small soft">The Ramapo flows into the Pompton, so this gauge is upstream of Lincoln Park. <i class="dis">It doesn't change the flood status on this page.</i></p>${Object.values(S.build(D,Date.now(),UPRIVER)).map(gauge).join('')}`});part(dams);
 const rows=part(()=>roads(M))||[];
 part(()=>basics({M,rows,news:MAP?.announced()||{failed:lost.has('map')}}));
 part(()=>next(M,W,rows));part(()=>MAP?.update(M,rows));part(()=>OUT?.update({M,W,rows}));part(()=>CHART?.update({M,W,flood,history:PASTS}));part(()=>sources(D,M,W));part(()=>fresh(D,M));
 open.forEach(i=>$(i)&&($(i).open=true));
}
// The saved copy fills gaps on the first load only. It keeps its old times, so the page marks it as old.
const saved=()=>fetch('data.json',{cache:'no-store'}).then(r=>r.json()).catch(()=>({}));
let busy=false,last=0;
async function load(){
 if(busy)return;busy=true;
 try{
  const d=await readFeeds({old:D||{}});
  if(!D&&d.errors.length){const s=await saved();for(const id in d.gauges){const g=d.gauges[id],o=s.gauges?.[id]||{};if(!g.observed.length)g.observed=o.observed||[];if(!g.flow.length)g.flow=o.flow||[];g.forecast??=o.forecast||null}d.alerts??=s.alerts||null}
  D=d;last=Date.now();render();
 }finally{busy=false}
}
async function weather(){
 const w=await readWeather({old:W||{}});
 if(!W&&w.errors.length){const s=(await saved()).weather||{};for(const k of ['rain','dams','upstream','forecast','now'])w[k]??=s[k]||null}
 W=w;if(D)render();
}
$('damshow').onchange=dams;
document.addEventListener('click',e=>{if(e.target.closest?.('[data-police] a'))used('Police update opened')});
// The December 2023 comparison. The saved copy is read once, the first time either switch is turned on.
for(const b of document.querySelectorAll('[data-compare]'))b.onchange=async()=>{if(D)render();if(memory===undefined){memory=null;memory=(await saved()).flood||null;if(D)render()}};
const clock=()=>{$('clock').textContent=F(Date.now(),{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})};
$('riverlist').onclick=$('upriver').onclick=e=>{const b=e.target.closest('[data-spot]'),c=e.target.closest('[data-feed]'),f=e.target.closest('[data-fold]');if(f)unfold(f.dataset.fold,!opened.has(f.dataset.fold));if(b)MAP?.show(M[b.dataset.spot].spot);if(c)watch(c.dataset.feed)};
// The levels in the phone's status box open that river's card.
$('strip').onclick=e=>{const a=e.target.closest('[data-jump]');if(!a)return;e.preventDefault();unfold(a.dataset.jump,true);$(`t${a.dataset.jump}`).closest('.g').scrollIntoView({block:'start',behavior:'smooth'})};
// The welcome box opens by itself once per browser, and once more each time NEWS changes in config.js. "About this page" opens it again. The current status stays at its top.
const about=$('about');
let seen=false;try{seen=localStorage.getItem('about')===NEWS}catch{}
const done=()=>{try{localStorage.setItem('about',NEWS)}catch{}about.close()};
about.oncancel=done;about.onclick=e=>{if(e.target===about)done()};$('aboutclose').onclick=done;
$('aboutopen').onclick=()=>{about.showModal();about.querySelector('.in').scrollTop=0};
if(!seen&&!simple())about.showModal?.();
clock();setInterval(clock,1e4);police();setInterval(police,6e5);
$('fresh').onclick=e=>{if(!e.target.closest('[data-again]'))return;parts();fresh(D,M)};
parts();load();weather();
// Rivers and warnings every 5 minutes, weather every 15, and nothing while the page is in the background.
setInterval(()=>{if(!document.hidden){load();parts()}},3e5);addEventListener('online',parts);setInterval(()=>{if(!document.hidden){weather();stamps()}},9e5);
setInterval(()=>{if(D){M=S.build(D);fresh(D,M);status(D,M)}},6e4);
phone.addEventListener('change',()=>{if(D)render()});
onMode(()=>{if(about.open)done();if(D)render();Promise.resolve(bringing).then(parts)});
document.addEventListener('visibilitychange',()=>{if(document.hidden)return;clock();if(Date.now()-last>12e4)load();if(!W||Date.now()-Date.parse(W.checkedAt)>9e5)weather();stamps()});
globalThis.pageRunning?.();   // Tells the backup in index.html that everything this page can't do without has loaded.
