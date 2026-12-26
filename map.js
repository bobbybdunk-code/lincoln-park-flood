// The flood map and the local report box.
import {REPORTS_URL} from './config.js?v=20261225b';
const LEAFLET='https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/';
const TIGER='https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation/MapServer';
const FIM='https://mapservices.weather.noaa.gov/static/rest/services/NWS_FIM/FIM_';
const BOX={s:40.885,n:40.975,w:-74.345,e:-74.245};
// National Weather Service flood maps: gauge zero and the water elevation of each map, feet NAVD88.
const MAPS={
 PPPN4:{zero:159.07,steps:[173.8,175.6,176.8,178.2,180,181,181.7,182.5,183.6,184.6,185.2,185.9,187.1,188.7,189.9,192]},
 SIGN4:{zero:155.02,steps:[163.4,164.6,165.2,166,167.1,167.8,168.5,169.3,170.3,171.5,172.2,172.9,174,175.3,176.2,178.3]},
 PINN4:{zero:148.3,steps:[166.3,166.6,167.5,168.3,169.1,169.7,170.3,171.1,171.8,172.8,173.4,174,175,176.4,177.2,179.4]}
};
export const KINDS={water:'Water on the road',deep:'Too deep to drive',blocked:'Barricaded or blocked'};
export const PREVIEW=new URLSearchParams(location.search).has('preview');
const $=i=>document.getElementById(i);
const el=(t,p={},...k)=>{const e=Object.assign(document.createElement(t),p);e.append(...k);return e};
const TZ='America/New_York',at=t=>new Intl.DateTimeFormat('en-US',{timeZone:TZ,hour:'numeric',minute:'2-digit',weekday:'short'}).format(t);
const ago=t=>{const m=Math.max(1,Math.round((Date.now()-t)/6e4));return m<60?`${m} min ago`:`${Math.round(m/60)} hr ago`};

// The map step at or just above a level, so the shading errs toward showing more water.
export function step(id,ft,action){
 const m=MAPS[id];if(!m||!Number.isFinite(ft)||ft<action)return null;
 let i=m.steps.findIndex(s=>s>=m.zero+ft-.05);const over=i<0;if(over)i=m.steps.length-1;
 return {layer:i+1,ft:m.steps[i]-m.zero,over};
}
const DX=111320*Math.cos(40.92*Math.PI/180),DY=111050;
const xy=(p,o)=>[(p[1]-o[1])*DX,(p[0]-o[0])*DY];
// Distance in meters from point o to a line, and the part of the line within `reach` meters of the closest spot.
export function near(line,o,reach=300){
 let best={d:1e9};const q=line.map(p=>xy(p,o)),cum=[0];
 for(let i=1;i<q.length;i++){
  const [ax,ay]=q[i-1],[bx,by]=q[i],l=Math.hypot(bx-ax,by-ay)||1e-9,t=Math.max(0,Math.min(1,-(ax*(bx-ax)+ay*(by-ay))/(l*l))),d=Math.hypot(ax+t*(bx-ax),ay+t*(by-ay));
  cum[i]=cum[i-1]+l;if(d<best.d)best={d,s:cum[i-1]+t*l};
 }
 if(best.d===1e9)return best;
 const cut=s=>{let i=1;while(i<cum.length-1&&cum[i]<s)i++;const t=(s-cum[i-1])/(cum[i]-cum[i-1]);return [0,1].map(k=>+(line[i-1][k]+t*(line[i][k]-line[i-1][k])).toFixed(5))};
 const a=Math.max(0,best.s-reach),b=Math.min(cum.at(-1),best.s+reach);
 return {d:best.d,part:[cut(a),...line.filter((_,i)=>cum[i]>a&&cum[i]<b),cut(b)]};
}
async function roadAt(lat,lon){
 const get=async n=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),9000);try{
  const r=await fetch(`${TIGER}/${n}/query?geometry=${lon},${lat}&geometryType=esriGeometryPoint&inSR=4326&distance=45&units=esriSRUnit_Meter&spatialRel=esriSpatialRelIntersects&outFields=NAME&outSR=4326&geometryPrecision=5&f=json`,{signal:c.signal});return (await r.json()).features||[]}finally{clearTimeout(t)}};
 let best=null;
 for(const f of (await Promise.all([get(8),get(6)])).flat())for(const p of f.geometry?.paths||[]){
  const n=near(p.map(([x,y])=>[y,x]),[lat,lon]);if(f.attributes.NAME&&(!best||n.d<best.d))best={name:f.attributes.NAME,d:n.d,part:n.part};
 }
 return best;
}

let L,map,flood,redPane,yellowPane,pick,mode='now',M=null,roads=[],reports=[],official=[],picking=false,chosen=null,sending=false;
let ready;
export const leaflet=()=>ready||=new Promise((ok,no)=>{
  document.head.append(el('link',{rel:'stylesheet',href:LEAFLET+'leaflet.min.css'}));
  document.head.append(el('script',{src:LEAFLET+'leaflet.min.js',onload:()=>window.L?ok(window.L):no(),onerror:no}));
 });
const pop=(title,...lines)=>el('div',{},el('strong',{textContent:title}),...lines.map(t=>t instanceof Node?t:el('p',{textContent:t})));
function line(group,parts,kind,html,click){
 const w={official:[11,6],likely:[11,6],report:[11,6]}[kind];
 L.polyline(parts,{color:kind==='report'?'#14191c':'#fff',weight:w[0],opacity:.95,interactive:false}).addTo(group);
 const p=L.polyline(parts,{color:kind==='report'?'#ffd200':'#d3122a',weight:w[1],dashArray:kind==='likely'?'10 9':null,lineCap:kind==='likely'?'butt':'round'}).addTo(group);
 L.polyline(parts,{weight:26,opacity:0}).addTo(group).bindPopup(html);return p;
}
function draw(){
 if(!map)return;
 flood.clearLayers();redPane.clearLayers();yellowPane.clearLayers();
 const notes=[],aged=M?Object.values(M).filter(g=>g.now&&g.age>54e5).map(g=>g.at):[];
 if(M&&mode!=='off')for(const id in MAPS){
  const g=M[id],ft=mode==='peak'?Math.max(g.pk?.[1]??-1,g.now?.[1]??-1):g.now?.[1],s=step(id,ft,g.st.action);if(!s)continue;
  const b=[-8276200,4990800,-8264800,5004600],P=L.CRS.EPSG3857,sw=P.unproject(L.point(b[0],b[1])),ne=P.unproject(L.point(b[2],b[3]));
  L.imageOverlay(`${FIM}${id.toLowerCase()}/MapServer/export?bbox=${b}&bboxSR=3857&imageSR=3857&size=1500,1816&layers=show:${s.layer}&format=png32&transparent=true&f=image`,[sw,ne],{pane:'flood',alt:''}).addTo(flood);
  notes.push(`${g.at} ${s.ft.toFixed(1)} ft${s.over?' (its highest map)':''}`);
 }
 const quiet=M?Object.values(M).filter(g=>!g.now).map(g=>g.at):[];
 $('floodnote').textContent=!M?'Loading river levels.':mode==='off'?'Flood shading is off.':notes.length?`Blue shows the National Weather Service flood map for ${mode==='peak'?'the forecast peak':'the latest levels'}: ${notes.join(', ')}. Each is the next step up from the real level, so it can look a little larger than the flooding.${aged.length?` Readings at ${aged.join(' and ')} are old, so this may be out of date.`:''}${quiet.length?` No reading from ${quiet.join(' and ')}, so its area isn't shaded.`:''}`:quiet.length?`No flood shading, because ${quiet.join(' and ')} ${quiet.length>1?'aren\'t':'isn\'t'} reporting. That doesn't mean there is no flooding.`:'No river is high enough for a flood map right now. Streets can still flood.';
 for(const r of roads)if(r.lines&&(r.k===0||mode==='peak'&&r.k===1))line(redPane,r.lines,'likely',pop(r.name,`National Weather Service: ${r.what}.`,`${r.at} gauge at ${r.lv} ft. ${r.t}.`,'Not confirmed by local officials here.'));
 for(const o of official)if(o.lines?.length){const a=o.link?el('a',{href:o.link,textContent:o.source}):el('span',{textContent:o.source});line(redPane,o.lines,'official',pop(o.road,`${o.status}. Announced ${at(o.t)}.`,el('p',{},'Source: ',a)))}
 for(const r of reports){
  const h=pop(r.road,`${KINDS[r.kind]}. Reported ${at(r.t)}, ${ago(r.t)}.`,r.sample?'Sample report, not real.':'Reported by a neighbor. Not confirmed.');
  if(r.line?.length>1)line(yellowPane,[r.line],'report',h);
  L.marker([r.lat,r.lon],{icon:L.divIcon({className:'tri',html:'<svg viewBox="0 0 30 27" width="30" height="27" aria-hidden="true"><path d="M15 2 28 25H2Z" fill="#ffd200" stroke="#14191c" stroke-width="2.6" stroke-linejoin="round"/><path d="M15 10v7M15 20v1.6" stroke="#14191c" stroke-width="2.8" stroke-linecap="round"/></svg>',iconSize:[30,27],iconAnchor:[15,20]}),alt:`Local report: ${r.road}`}).addTo(yellowPane).bindPopup(h);
 }
}
function list(){
 const box=$('closures');box.replaceChildren();
 const item=(c,t,s,l)=>el('li',{className:c},el('b',{textContent:t}),el('span',{textContent:s}),...(l?[l]:[]));
 for(const o of official)box.append(item('red',o.road,`${o.status}. Announced ${at(o.t)} by ${o.source}.`,o.link?el('a',{href:o.link,textContent:'See the announcement'}):null));
 for(const r of [...reports].sort((a,b)=>b.t-a.t))box.append(item('yellow',r.road,`${KINDS[r.kind]}. ${r.sample?'Sample report, not real':'Local report, not confirmed'}, ${ago(r.t)}.`));
 $('noclose').hidden=!!box.children.length;
 $('noclose').textContent=REPORTS_URL||PREVIEW?'No official closures or local reports are listed right now. That doesn\'t mean roads are clear.':'Official closures and local reports aren\'t switched on yet. Dashed red lines show roads the National Weather Service lists at the current river levels.';
}
export function update(gauges,rows){M=gauges;roads=rows;draw();list()}

async function refresh(){
 if(PREVIEW){if(!reports.length)reports=[{t:Date.now()-12*6e4,road:'Lincoln Blvd',kind:'deep',lat:40.9052,lon:-74.27644,line:[[40.90368,-74.27389],[40.90462,-74.2758],[40.9052,-74.27644],[40.90582,-74.27551],[40.90615,-74.27477],[40.90635,-74.27466]],sample:1},{t:Date.now()-41*6e4,road:'Comly Rd',kind:'water',lat:40.92621,lon:-74.30216,line:[[40.924,-74.30264],[40.92513,-74.30221],[40.92621,-74.30216],[40.92834,-74.3018],[40.92915,-74.30167]],sample:1}]}
 else if(REPORTS_URL)try{const d=await(await fetch(REPORTS_URL)).json();reports=d.reports||[];official=d.official||[];$('reperr').hidden=true}catch{$('reperr').hidden=false}
 draw();list();
}
const say=(t,c='')=>{const m=$('repmsg');m.textContent=t;m.className=c};
function setPicking(on){picking=on;$('map').classList.toggle('picking',on);$('tapmsg').hidden=!on;$('start').textContent=on?'Cancel':'Report flooding';$('start').setAttribute('aria-pressed',on)}
async function choose(e){
 if(!picking)return;const {lat,lng}=e.latlng;
 if(lat<BOX.s||lat>BOX.n||lng<BOX.w||lng>BOX.e){say('That spot is outside the area this map covers.','bad');return}
 setPicking(false);chosen={lat:+lat.toFixed(5),lon:+lng.toFixed(5)};const mine=chosen;
 pick.clearLayers();L.circleMarker([lat,lng],{radius:9,color:'#14191c',weight:3,fillColor:'#ffd200',fillOpacity:1}).addTo(pick);
 $('repform').hidden=false;$('reproad').textContent='Finding the road…';say('');$('repform').scrollIntoView({block:'nearest',behavior:'smooth'});
 let r=null,failed=false;try{r=await roadAt(chosen.lat,chosen.lon)}catch{failed=true}
 if(mine!==chosen)return;
 if(r){chosen.road=r.name;chosen.line=r.part;$('reproad').textContent=r.name;L.polyline(r.part,{color:'#ffd200',weight:7}).addTo(pick)}
 else if(failed)$('reproad').textContent='Road name unavailable. You can still send the spot you tapped.';
 else{$('reproad').textContent='No road there';say('Tap closer to a road.','bad');chosen=null;$('repform').hidden=true;setPicking(true)}
}
async function send(e){
 e.preventDefault();if(sending||!chosen)return;
 const kind=new FormData(e.target).get('kind');if(!kind){say('Choose what you can see.','bad');return}
 sending=true;$('send').disabled=true;say('Sending…');
 try{
  if(PREVIEW)reports=[{t:Date.now(),road:chosen.road||'Selected spot',kind,lat:chosen.lat,lon:chosen.lon,line:chosen.line,sample:1},...reports];
  else{
   let who='';try{who=localStorage.getItem('reporter')||'';if(!who){who=crypto.randomUUID();localStorage.setItem('reporter',who)}}catch{}
   const r=await(await fetch(REPORTS_URL,{method:'POST',body:JSON.stringify({lat:chosen.lat,lon:chosen.lon,kind,who})})).json();
   if(!r.ok)throw new Error(r.error||'');
   if(r.report)reports=[r.report,...reports];
  }
  e.target.reset();$('repform').hidden=true;chosen=null;pick.clearLayers();draw();list();
  say(PREVIEW?'Preview only. Nothing was sent.':'Report sent. It shows in yellow for 6 hours.','good');
 }catch(x){say(x.message&&x.message.length<120&&!/fetch|JSON|network|token/i.test(x.message)?x.message:'The report didn\'t go through. Try again in a minute.','bad')}
 finally{sending=false;$('send').disabled=false}
}
export async function start(){
 const on=PREVIEW||!!REPORTS_URL;
 $('start').hidden=!on;$('repoff').hidden=on;$('sample').hidden=!PREVIEW;
 for(const b of document.querySelectorAll('[data-flood]'))b.onclick=()=>{mode=b.dataset.flood;document.querySelectorAll('[data-flood]').forEach(x=>x.setAttribute('aria-pressed',x===b));draw()};
 try{
  L=await leaflet();map=L.map('map',{scrollWheelZoom:false,minZoom:12,maxZoom:18,maxBounds:[[40.84,-74.42],[41.02,-74.17]]}).setView([40.9145,-74.2815],14);
  const A='<a href="https://www.usgs.gov/programs/national-geospatial-program/national-map">USGS</a>, <a href="https://tigerweb.geo.census.gov/">US Census</a>, <a href="https://water.noaa.gov/">NOAA/NWS</a>';
  map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
  map.createPane('flood').style.zIndex=250;map.createPane('names').style.zIndex=300;map.getPane('names').style.pointerEvents='none';
  const photo=L.tileLayer('https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}',{maxNativeZoom:16,maxZoom:18,attribution:A}).addTo(map);
  const topo=L.tileLayer('https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}',{maxNativeZoom:16,maxZoom:18,attribution:A});
  const names=L.tileLayer(`${TIGER}/tile/{z}/{y}/{x}`,{pane:'names',maxZoom:18}).addTo(map);
  for(const b of document.querySelectorAll('[data-base]'))b.onclick=()=>{const p=b.dataset.base==='photo';map.removeLayer(p?topo:photo);(p?photo:topo).addTo(map);p?names.addTo(map):map.removeLayer(names);document.querySelectorAll('[data-base]').forEach(x=>x.setAttribute('aria-pressed',x===b))};
  flood=L.layerGroup().addTo(map);redPane=L.layerGroup().addTo(map);yellowPane=L.layerGroup().addTo(map);pick=L.layerGroup().addTo(map);
  map.on('click',choose);new ResizeObserver(()=>map.invalidateSize()).observe($('map'));
 }catch{$('map').replaceChildren(el('p',{className:'mapfail',textContent:'The map couldn\'t load. The lists below have the same information.'}));$('start').hidden=true}
 $('start').onclick=()=>{setPicking(!picking);say('');if(picking)$('map').scrollIntoView({block:'center',behavior:'smooth'})};
 $('repform').onsubmit=send;$('repcancel').onclick=()=>{$('repform').hidden=true;chosen=null;pick?.clearLayers();say('')};
 await refresh();setInterval(refresh,12e4);
}
