// The flood map: shading, gauges, roads, reports, and the report form.
import {REPORTS_URL} from './config.js';
import {TONE,WORD} from './gauges.js';
import {LIMIT,cat,levelAt} from './status.js';
import {$,H,el,ft as feet,senderCode,when} from './util.js';
import {go,phone} from './views.js';
import {paint,sheets} from './water.js';
const LEAFLET='https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/';
const TIGER='https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation/MapServer';
const FIM='https://mapservices.weather.noaa.gov/static/rest/services/NWS_FIM/FIM_';
// The Weather Service's experimental estimate of where water is, worked out every hour from its national river model.
const HOURLY='https://maps.water.noaa.gov/server/rest/services/nwm/ana_inundation_extent/MapServer';
const BOX={s:40.885,n:40.975,w:-74.345,e:-74.245};
// National Weather Service flood maps: gauge zero and the water elevation of each map, feet NAVD88.
const MAPS={
 PPPN4:{zero:159.07,steps:[173.8,175.6,176.8,178.2,180,181,181.7,182.5,183.6,184.6,185.2,185.9,187.1,188.7,189.9,192]},
 SIGN4:{zero:155.02,steps:[163.4,164.6,165.2,166,167.1,167.8,168.5,169.3,170.3,171.5,172.2,172.9,174,175.3,176.2,178.3]},
 PINN4:{zero:148.3,steps:[166.3,166.6,167.5,168.3,169.1,169.7,170.3,171.1,171.8,172.8,173.4,174,175,176.4,177.2,179.4]}
};
export const KINDS={water:'Water on the road',deep:'Too deep to drive',blocked:'Barricaded or blocked'};
export const PREVIEW=new URLSearchParams(location.search).has('preview');
export const REPORTS_ON=PREVIEW||!!REPORTS_URL;
const HEX={green:'#3ECF7A',yellow:'#FFD23F',orange:'#FF9440',red:'#E5484F',gray:'#8FA2B1'},PURPLE='#B79CFF',DARK='#0A1420';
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
 return {d:best.d,at:cut(best.s),part:[cut(a),...line.filter((_,i)=>cum[i]>a&&cum[i]<b),cut(b)]};
}
async function roadAt(lat,lon){
 const get=async n=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),9000);try{
  const r=await fetch(`${TIGER}/${n}/query?geometry=${lon},${lat}&geometryType=esriGeometryPoint&inSR=4326&distance=45&units=esriSRUnit_Meter&spatialRel=esriSpatialRelIntersects&outFields=NAME&outSR=4326&geometryPrecision=5&f=json`,{signal:c.signal});return (await r.json()).features||[]}finally{clearTimeout(t)}};
 let best=null;
 for(const f of (await Promise.all([get(8),get(6)])).flat())for(const p of f.geometry?.paths||[]){
  const n=near(p.map(([x,y])=>[y,x]),[lat,lon]);if(f.attributes.NAME&&(!best||n.d<best.d))best={name:f.attributes.NAME,d:n.d,at:n.at,part:n.part};
 }
 return best;
}

let L,map,layers={},pick,mode='now',T=null,diff=0,over=null,hourly=false,M=null,roads=[],reports=[],official=[],picking=false,chosen=null,sending=false,failed=false;
let ready;
export const leaflet=()=>ready||=new Promise((ok,no)=>{
  document.head.append(el('link',{rel:'stylesheet',href:LEAFLET+'leaflet.min.css'}));
  document.head.append(el('script',{src:LEAFLET+'leaflet.min.js',onload:()=>window.L?ok(window.L):no(),onerror:no}));
 });
const pop=(title,...lines)=>el('div',{},el('strong',{textContent:title}),...lines.map(t=>t instanceof Node?t:el('p',{textContent:t})));
// Solid red is official only. Calculated road levels are dashed orange. Neighbors' reports are purple.
const STYLE={official:['#fff','#E02B3C'],likely:[DARK,HEX.orange],report:['#fff','#8E63F5']};
function line(group,parts,kind,html){
 const [edge,color]=STYLE[kind],dashed=kind==='likely';
 L.polyline(parts,{color:edge,weight:11,opacity:.95,interactive:false}).addTo(group);
 L.polyline(parts,{color,weight:6,dashArray:dashed?'10 9':null,lineCap:dashed?'butt':'round',interactive:false}).addTo(group);
 L.polyline(parts,{weight:26,opacity:0}).addTo(group).bindPopup(html);
}
// Redraws a layer only when what it shows has changed, so open popups stay open and flood images don't reload.
const drawn={};
function layer(name,key,fill){const k=JSON.stringify(key);if(drawn[name]===k)return;drawn[name]=k;layers[name].clearLayers();fill(layers[name])}

// The three river levels at a time, or the latest ones. T is the slider's time, null for now.
const levels=t=>Object.values(M||{}).map(g=>({g,v:t==null?g.now?.[1]??null:levelAt(g,t)}));
const spread=[-8278600,4989200,-8262800,5010200];
const picture=(id,n,w=1580,h=2100)=>`${FIM}${id.toLowerCase()}/MapServer/export?bbox=${spread}&bboxSR=3857&imageSR=3857&size=${w},${h}&layers=show:${n}&format=png32&transparent=true&f=image`;
const pictures=(t,ok=()=>true)=>levels(t).filter(({g})=>ok(g.id)).map(({g,v})=>[g.id,step(g.id,v??NaN,g.st.action)]).filter(x=>x[1]).map(([id,s])=>picture(id,s.layer,1185,1575));
// Maps for two times, only for gauges with a level at both, so a missing reading never shows as new water.
const pair=(t,b)=>{const known=new Set(levels(t).filter((x,i)=>x.v!=null&&levels(b)[i].v!=null).map(x=>x.g.id)),ok=id=>known.has(id);return [pictures(t,ok),pictures(b,ok)]};
const reached=(r,t)=>{const x=levels(t).find(l=>l.g.at===r.at);return x?.v==null?null:x.v>=r.lv};   // Null when there's no level for that time.

// Which hour the estimate is for. It says so when the estimate is old, missing or empty.
async function hour(){
 const say=t=>{if(hourly)$('hournote').textContent=t},b=[spread[0],spread[1],spread[2],spread[3]];
 try{
  const j=await(await fetch(`${HOURLY}/0/query?geometry=${b}&geometryType=esriGeometryEnvelope&inSR=3857&spatialRel=esriSpatialRelIntersects&outFields=reference_time&returnGeometry=false&resultRecordCount=1&f=json`)).json();
  if(!j.features)throw 0;
  const t=Date.parse(`${j.features[0]?.attributes.reference_time||''}`.replace(' ','T')+'Z');
  say(!j.features.length?'The Weather Service\'s hourly estimate shows no flooding in this area right now. It\'s experimental, and that doesn\'t mean it\'s dry.':`Green is the Weather Service\'s experimental hourly estimate${t?` for ${when(t)}`:''}.${t&&Date.now()-t>4*H?' It\'s old, so conditions may have changed.':''} It comes from a river model, not from pictures or reports, so it can miss flooding or show too much.`);
 }catch{say('Green is the Weather Service\'s experimental hourly estimate. Its time couldn\'t be checked. It comes from a river model, not from pictures or reports.')}
}

function draw(){
 const notes=[],shapes=[],aged=M?Object.values(M).filter(g=>g.now&&g.age>LIMIT.reading).map(g=>g.at):[],quiet=M?Object.values(M).filter(g=>!g.now).map(g=>g.at):[];
 if(M&&mode!=='off')for(const id in MAPS){
  const g=M[id],ft=mode==='peak'?Math.max(g.pk?.[1]??-1,g.now?.[1]??-1):mode==='time'?levelAt(g,T)??NaN:g.now?.[1],s=step(id,ft,g.st.action);if(!s)continue;
  shapes.push([id,s.layer]);notes.push(`${g.at} ${s.ft.toFixed(1)} ft${s.over?' (its highest map)':''}`);
 }
 $('floodnote').textContent=!M?'Loading river levels.':mode==='off'?'Flood shading is off.':notes.length?`Blue is the National Weather Service flood map for ${mode==='peak'?'the forecast peak':mode==='time'?`${when(T)}, from ${T>Date.now()?'forecast':'measured'} river levels`:'the latest river levels'}: ${notes.join(', ')}. These maps are made ahead of time. They aren't live flooding. Each is the next step up from the river level, so it can look a little larger than the flooding.${aged.length?` Readings at ${aged.join(' and ')} are old, so this may be out of date.`:''}${quiet.length?` No reading from ${quiet.join(' and ')}, so its area isn't shaded.`:''}`:quiet.length?`No flood shading, because ${quiet.join(' and ')} ${quiet.length>1?'aren\'t':'isn\'t'} reporting. That doesn't mean there is no flooding.`:'No river is high enough for a flood map right now. Streets can still flood.';
 $('floodshort').textContent=M&&mode!=='off'&&notes.length?`Blue is a National Weather Service flood model, not live flooding.${aged.length||quiet.length?' Some gauge readings are missing or old.':''}`:$('floodnote').textContent;
 if(!map)return;
 // Only for now, so it hides when the slider shows another time. A new picture is fetched every 15 minutes.
 const est=hourly&&mode!=='time';$('hournote').hidden=!est;
 layer('hourly',est&&Math.floor(Date.now()/9e5),group=>{
  if(!est)return;const P=L.CRS.EPSG3857,at=(x,y)=>P.unproject(L.point(x,y));
  L.imageOverlay(`${HOURLY}/export?bbox=${spread}&bboxSR=3857&imageSR=3857&size=1580,2100&layers=show:0&format=png32&transparent=true&f=image&_=${Math.floor(Date.now()/9e5)}`,[at(spread[0],spread[1]),at(spread[2],spread[3])],{pane:'hourly',alt:''}).on('error',()=>{$('hournote').textContent='The hourly flood estimate couldn\'t load. That doesn\'t mean there is no flooding.'}).addTo(group);hour();
 });
 const live=mode==='time'||diff>0;
 if(live){
  layer('flood','canvas',group=>{over.forEach(o=>o.addTo(group))});
  const t=mode==='time'?T:null,b=diff?(t??Date.now())-diff*H:null;
  paint(pictures(t),diff?pair(t,b):null).then(ok=>{if(ok!=null)$('floodbad').hidden=ok});
 }else layer('flood',shapes,group=>{
  const b=spread,P=L.CRS.EPSG3857,sw=P.unproject(L.point(b[0],b[1])),ne=P.unproject(L.point(b[2],b[3]));
  for(const [id,n] of shapes)L.imageOverlay(picture(id,n),[sw,ne],{pane:'flood',alt:''}).on('error',()=>{$('floodbad').hidden=false}).addTo(group);
  $('floodbad').hidden=true;
 });
 layer('gauges',M&&[levels(T).map(x=>x.v),Object.values(M).map(g=>[g.now,g.pk,g.age>LIMIT.reading])],group=>{
  for(const {g,v} of levels(T)){
   const old=T==null?!g.now||g.age>LIMIT.reading:v==null,tone=old?'gray':TONE[cat(g,v)];
   L.circleMarker(g.spot,{radius:9,color:'#fff',weight:3,fillColor:HEX[tone],fillOpacity:1,pane:'marks'}).addTo(group)
    .bindTooltip(`${g.at} ${v!=null?v.toFixed(1)+' ft':'no data'}`,{permanent:true,direction:g.id==='PINN4'?'right':'left',offset:[g.id==='PINN4'?10:-10,0],className:'glabel'})
    .bindPopup(pop(`${g.river} ${g.place}`,...(g.now?[`${g.now[1].toFixed(2)} ft at ${when(g.now[0])}, ${g.trend}. ${WORD[g.nc]}.`]:['No current reading.']),...(g.pk?[`${g.open?'Forecast':'Forecast peak'}: ${g.pk[1].toFixed(1)} ft at ${when(g.pk[0])}${g.open?', still rising when the forecast ends':''}.`]:[]),el('p',{},el('a',{href:`https://water.noaa.gov/gauges/${g.id.toLowerCase()}`,textContent:'Official gauge page'}))));
  }
 });
 const show=roads.filter(r=>r.lines&&(mode==='time'?reached(r,T):r.k===0||mode==='peak'&&r.k===1));
 layer('roads',show.map(r=>[r.name,r.t,T]),group=>{for(const r of show)line(group,r.lines,'likely',pop(r.name,`National Weather Service: ${r.what}.`,`${r.at} gauge at ${r.lv} ft. ${r.t}.`,'Calculated from river levels. Nobody has confirmed it here.'))});
 layer('closures',official,group=>{for(const o of official)if(o.lines?.length)line(group,o.lines,'official',pop(o.road,`${o.status}. Announced ${when(o.t)}.`,el('p',{},'Source: ',o.link?el('a',{href:o.link,textContent:o.source}):o.source)))});
 const seen=reports.filter(r=>T==null||r.t<=T);
 layer('reports',seen,group=>{for(const r of seen){
  const h=()=>pop(r.road,`${KINDS[r.kind]}. Reported ${when(r.t)}, ${ago(r.t)}.`,r.sample?'Sample report, not real.':'Reported by a neighbor. Not confirmed.');
  if(r.line?.length>1)line(group,[r.line],'report',h);
  L.marker([r.lat,r.lon],{icon:L.divIcon({className:'pin',html:`<svg viewBox="0 0 26 26" width="26" height="26" aria-hidden="true"><circle cx="13" cy="13" r="11" fill="${PURPLE}" stroke="${DARK}" stroke-width="2.5"/><path d="M13 7v7.5M13 17.6v1.8" stroke="${DARK}" stroke-width="2.8" stroke-linecap="round"/></svg>`,iconSize:[26,26],iconAnchor:[13,13]}),alt:`Community report: ${r.road}`}).addTo(group).bindPopup(h);
 }});
}
function list(){
 const box=$('closures');box.replaceChildren();
 const item=(c,t,s,l)=>el('li',{className:c},el('b',{textContent:t}),el('span',{textContent:s}),...(l?[l]:[]));
 for(const o of official)box.append(item('official',o.road,`${o.status}. Announced ${when(o.t)} by ${o.source}.`,o.link?el('a',{href:o.link,textContent:'See the announcement'}):null));
 for(const r of [...reports].sort((a,b)=>b.t-a.t))box.append(item('community',r.road,`${KINDS[r.kind]}. ${r.sample?'Sample report, not real':'From a neighbor, not confirmed'}, ${ago(r.t)}.`));
 $('noclose').hidden=!!box.children.length;
 $('noclose').textContent=REPORTS_ON?'No official closures or community reports are listed right now. That doesn\'t mean roads are clear.':'This page doesn\'t receive official closures or community reports yet, so none are listed. That doesn\'t mean roads are clear.';
}
export function update(gauges,rows){M=gauges;roads=rows;limits();draw();changes();list()}
// The slider. Hour 0 is now, and the ends are the oldest reading and the last forecast point.
let playing=0;
function changes(){
 const t=mode==='time'?T:null,b=diff?(t??Date.now())-diff*H:null,ahead=t!=null&&t>Date.now();
 $('tnow').textContent=t==null?mode==='peak'?'Forecast peak':'Now':`${when(t)}, ${ahead?'forecast':'measured'}`;
 $('tslide').setAttribute('aria-valuetext',$('tnow').textContent);$('tkey').hidden=!diff;$('tnote').hidden=!diff;$('tback').hidden=t==null;
 if(!diff)return;
 const now=levels(t),was=levels(b),move=now.map((x,i)=>{const w=was[i].v;if(x.v==null||w==null)return `${x.g.at}: no level to compare`;const n=x.v-w;return Math.abs(n)<.05?`${x.g.at} about the same`:`${x.g.at} ${n>0?'up':'down'} ${feet(Math.round(Math.abs(n)*10)/10)} ft`});
 const hit=roads.filter(r=>reached(r,t)&&reached(r,b)===false),left=roads.filter(r=>reached(r,t)===false&&reached(r,b));
 const list=(t,a)=>a.length?[el('p',{textContent:t}),el('ul',{},...a.map(r=>el('li',{textContent:r.name})))]:[];
 $('tnote').replaceChildren(el('p',{},el('b',{textContent:`Since ${when(b)}: `}),was.every(x=>x.v==null)?'there are no readings that far back.':`${move.join(', ')}.`),...list('Newly at the flood level NWS lists for them:',hit),...list('Back below it, but they can still be flooded or closed:',left));
}
const base=()=>Math.floor(Date.now()/H)*H;
function limits(){
 const a=Object.values(M||{}),lo=Math.min(...a.map(g=>g.o[0]?.[0]??Infinity)),hi=Math.max(...a.map(g=>g.ahead.at(-1)?.[0]??-Infinity)),s=$('tslide');
 s.min=Number.isFinite(lo)?Math.max(-72,Math.ceil((lo-base())/H)):0;s.max=Number.isFinite(hi)?Math.max(0,Math.floor((hi-base())/H)):0;s.disabled=s.min===s.max;$('tplay').disabled=s.disabled||!map;
}
function press(){for(const x of document.querySelectorAll('[data-flood]'))x.setAttribute('aria-pressed',x.dataset.flood===mode)}
function seek(h){$('tslide').value=h;mode=+h?'time':'now';T=+h?base()+h*H:null;press();draw();changes()}
function stop(){playing=0;$('tplay').textContent='Play'}
async function play(){
 if(playing)return stop();const me=playing=Date.now(),s=$('tslide');$('tplay').textContent='Pause';
 for(let h=+s.value>=+s.max||!+s.value?+s.min:+s.value;h<=+s.max&&playing===me;h+=3){
  await paint(pictures(base()+h*H),diff?pair(base()+h*H,base()+(h-diff)*H):null);if(playing!==me)return;seek(h);await new Promise(r=>setTimeout(r,420));
 }
 if(playing===me)stop();
}
// Moves the map to a gauge or a listed road.
export function show(at){
 go('map');if(!phone.matches)$('map-card').scrollIntoView({block:'nearest',behavior:'smooth'});if(!map)return;map.invalidateSize();
 if(Array.isArray(at[0]))map.fitBounds(L.latLngBounds(at.flat()),{maxZoom:15,padding:[50,50]});else map.setView(at,15);
}

async function refresh(){
 if(PREVIEW){if(!reports.length)reports=[{t:Date.now()-12*6e4,road:'Lincoln Blvd',kind:'deep',lat:40.9052,lon:-74.27644,line:[[40.90368,-74.27389],[40.90462,-74.2758],[40.9052,-74.27644],[40.90582,-74.27551],[40.90615,-74.27477],[40.90635,-74.27466]],sample:1},{t:Date.now()-41*6e4,road:'Comly Rd',kind:'water',lat:40.92621,lon:-74.30216,line:[[40.924,-74.30264],[40.92513,-74.30221],[40.92621,-74.30216],[40.92834,-74.3018],[40.92915,-74.30167]],sample:1}]}
 else if(REPORTS_URL)try{const d=await(await fetch(REPORTS_URL)).json();reports=d.reports||[];official=d.official||[];failed=false}catch{failed=true}
 $('reperr').hidden=!failed;draw();list();
}
// Messages show in the form while it's open, and above the map otherwise.
const say=(t,c='')=>{const open=!$('repform').hidden;for(const [id,on] of [['formmsg',open],['repmsg',!open]]){$(id).textContent=on?t:'';$(id).className=c}};
function setPicking(on){picking=on;$('map').classList.toggle('picking',on);$('tapmsg').hidden=!on;$('maprep').hidden=on||!REPORTS_ON||!map}
// Tapping the map when not reporting names the road and lists anything this page has near that spot.
async function lookup({latlng:p}){
 const box=L.popup().setLatLng(p).setContent('Finding the road\u2026').openOn(map),o=[p.lat,p.lng],close=l=>(l||[]).some(q=>near(q,o).d<60);
 let r=null,bad=false;try{r=await roadAt(p.lat,p.lng)}catch{bad=true}
 if(!r){box.setContent(bad?'The road name service isn\'t responding.':'No road right here. Tap closer to one.');return}
 const found=[...official.filter(x=>close(x.lines)).map(x=>`Official: ${x.status}, announced by ${x.source}.`),...roads.filter(x=>close(x.lines)).map(x=>`Calculated: ${x.what}, at ${x.lv} ft on the ${x.at} gauge. ${x.t}.`),...reports.filter(x=>x.line?.length>1?close([x.line]):Math.hypot(...xy([x.lat,x.lon],o))<80).map(x=>`Community${x.sample?' sample':''}: ${KINDS[x.kind]}, ${ago(x.t)}.`)];
 box.setContent(pop(r.name,...(found.length?found:['Nothing is listed here. That doesn\'t mean it\'s dry.'])));
}
// `snap` moves a phone's own position to the nearest spot on the road, so a report never marks someone's house.
async function choose(e,snap){
 if(!picking)return lookup(e);const {lat,lng}=e.latlng;
 if(lat<BOX.s||lat>BOX.n||lng<BOX.w||lng>BOX.e){say('That spot is outside the area this map covers.','bad');return}
 setPicking(false);chosen={lat:+lat.toFixed(5),lon:+lng.toFixed(5)};const mine=chosen;
 const dot=at=>L.circleMarker(at,{radius:9,color:DARK,weight:3,fillColor:PURPLE,fillOpacity:1,pane:'marks'}).addTo(pick);pick.clearLayers();if(!snap)dot([lat,lng]);
 $('repform').hidden=false;$('maprep').hidden=true;$('kinds').disabled=true;$('reproad').textContent='Finding the road…';say('');if(!phone.matches)$('repform').scrollIntoView({block:'nearest',behavior:'smooth'});
 else{$('map').scrollIntoView();map.panBy([0,map.latLngToContainerPoint([lat,lng]).y-100])}   // Keeps the spot in view above the form.
 let r=null,down=false;try{r=await roadAt(chosen.lat,chosen.lon)}catch{down=true}
 if(mine!==chosen)return;
 $('kinds').disabled=false;
 if(snap&&!r){again('We couldn\'t match your location to a road. Tap the flooded road on the map.');return}
 if(r){if(snap){[chosen.lat,chosen.lon]=r.at;dot(r.at)}chosen.road=r.name;chosen.line=r.part;$('reproad').textContent=r.name;L.polyline(r.part,{color:PURPLE,weight:7}).addTo(pick)}
 else if(down)$('reproad').textContent='Road name unavailable. You can still send the spot you tapped.';
 else again('No road there. Tap closer to one.');
}
function again(t){chosen=null;pick.clearLayers();$('repform').hidden=true;setPicking(true);say(t,'bad')}
// Reports from where the person is standing, for anyone who'd rather not find the road on the map.
function here(){
 if(!navigator.geolocation)return say('This browser can\'t share a location. Tap the flooded road on the map.','bad');
 say('Finding you\u2026');
 navigator.geolocation.getCurrentPosition(({coords:c})=>{
  if(!picking)return;map.setView([c.latitude,c.longitude],16);
  if(c.accuracy>75)return say('Your location isn\'t exact enough. Tap the flooded road on the map.','bad');
  choose({latlng:{lat:c.latitude,lng:c.longitude}},true);
 },()=>say('Location is off or unavailable. Tap the flooded road on the map.','bad'),{enableHighAccuracy:true,timeout:12000,maximumAge:5e3});
}
async function send(kind){
 if(sending||!chosen||!KINDS[kind])return;
 sending=true;$('kinds').disabled=true;say('Sending…');
 try{
  if(PREVIEW)reports=[{t:Date.now(),road:chosen.road||'Selected spot',kind,lat:chosen.lat,lon:chosen.lon,line:chosen.line,sample:1},...reports];
  else{
   let who='';try{who=localStorage.getItem('reporter')||'';if(!who){who=crypto.randomUUID();localStorage.setItem('reporter',who)}}catch{}
   const r=await(await fetch(REPORTS_URL,{method:'POST',body:JSON.stringify({lat:chosen.lat,lon:chosen.lon,kind,who:senderCode(who)})})).json();
   if(!r.ok)throw new Error(r.error||'');
   if(r.report)reports=[r.report,...reports];
  }
  $('repform').hidden=true;chosen=null;pick.clearLayers();setPicking(false);draw();list();
  say(PREVIEW?'Preview only. Nothing was sent.':'Report sent. It shows in purple for 6 hours.','good');
 }catch(x){say(x.message&&x.message.length<120&&!/fetch|JSON|network|token/i.test(x.message)?x.message:'The report didn\'t go through. Try again in a minute.','bad')}
 finally{sending=false;$('kinds').disabled=false}
}
// Shows where the reader is. The position stays in their browser.
function locate(){
 const note=t=>{$('mapmsg').textContent=t;$('mapmsg').hidden=!t};
 if(!navigator.geolocation)return note('This browser can\'t share a location.');
 note('Finding you\u2026');
 navigator.geolocation.getCurrentPosition(({coords:c})=>{
  if(c.latitude<40.84||c.latitude>41.02||c.longitude<-74.42||c.longitude>-74.17)return note('You\'re outside the area this map covers.');
  layers.me.clearLayers();L.circle([c.latitude,c.longitude],{radius:c.accuracy,color:'#2FD3EE',weight:1,fillOpacity:.12,interactive:false}).addTo(layers.me);
  L.circleMarker([c.latitude,c.longitude],{radius:8,color:'#fff',weight:3,fillColor:'#2FD3EE',fillOpacity:1,pane:'marks'}).addTo(layers.me).bindTooltip('You',{permanent:true,direction:'top',className:'glabel'});
  map.setView([c.latitude,c.longitude],15);note('');
 },()=>note('Location is off or unavailable.'),{enableHighAccuracy:true,timeout:12000,maximumAge:6e4});
}
export async function start(){
 for(const b of document.querySelectorAll('[data-report]'))b.hidden=!REPORTS_ON;$('repoff').hidden=REPORTS_ON;$('sample').hidden=!PREVIEW;
 for(const b of document.querySelectorAll('[data-flood]'))b.onclick=()=>{stop();mode=b.dataset.flood;T=null;$('tslide').value=0;if(mode!=='now'){diff=0;$('tdiff').value='0'}press();draw();changes()};
 $('tslide').oninput=e=>{stop();seek(e.target.value)};$('tplay').onclick=play;$('tback').onclick=()=>{stop();seek(0)};
 $('tdiff').onchange=e=>{diff=+e.target.value;if(diff&&(mode==='peak'||mode==='off'))seek(0);else{draw();changes()}};
 $('panel').open=innerWidth>=1180;
 try{
  L=await leaflet();map=L.map('map',{scrollWheelZoom:false,minZoom:11,maxZoom:19,zoomSnap:.25,zoomControl:false,maxBounds:[[40.80,-74.46],[41.03,-74.13]]});
  L.Popup.mergeOptions({autoPanPaddingTopLeft:[12,62],autoPanPaddingBottomRight:[innerWidth>819?272:12,12]});   // Keeps popups clear of the buttons and the layers panel.
  const fit=()=>$('map').clientWidth<600?map.setView([40.9145,-74.2815],13):map.fitBounds([[40.862,-74.325],[40.972,-74.255]],{paddingTopLeft:[8,64],paddingBottomRight:[8,14]});fit();
  L.control.zoom({position:'bottomleft'}).addTo(map);L.control.scale({position:'bottomleft',metric:false}).addTo(map);
  const A='<a href="https://www.usgs.gov/programs/national-geospatial-program/national-map">USGS</a>, <a href="https://tigerweb.geo.census.gov/">US Census</a>, <a href="https://water.noaa.gov/">NOAA/NWS</a>';
  map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
  map.createPane('hourly').style.zIndex=240;map.createPane('flood').style.zIndex=250;map.createPane('change').style.zIndex=260;map.createPane('names').style.zIndex=300;map.getPane('names').style.pointerEvents='none';map.createPane('marks').style.zIndex=620;
  // New Jersey's own aerial photos, 1 foot to a pixel, from 2020. If they don't load, the coarser USGS ones take over.
  const photo=L.layerGroup().addTo(map),nj=L.tileLayer('https://maps.nj.gov/arcgis/rest/services/Basemap/Orthos_Natural_2020_NJ_WM/MapServer/tile/{z}/{y}/{x}',{maxNativeZoom:19,maxZoom:20,detectRetina:true,attribution:`<a href="https://www.nj.gov/njgin/edata/imagery/">NJ Office of GIS</a>, ${A}`}).addTo(photo);
  let missed=0;nj.on('tileerror',()=>{if(++missed===4){photo.removeLayer(nj);L.tileLayer('https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}',{maxNativeZoom:16,maxZoom:19,attribution:A}).addTo(photo)}});
  const P=L.CRS.EPSG3857,corner=(x,y)=>P.unproject(L.point(x,y)),ground=[corner(spread[0],spread[1]),corner(spread[2],spread[3])];over=sheets().map((c,i)=>L.svgOverlay(c,ground,{pane:i?'change':'flood'}));
  const topo=L.tileLayer('https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}',{maxNativeZoom:16,maxZoom:19,attribution:A});
  const names=L.tileLayer(`${TIGER}/tile/{z}/{y}/{x}`,{pane:'names',maxNativeZoom:18,maxZoom:19}).addTo(map);
  for(const b of document.querySelectorAll('[data-base]'))b.onclick=()=>{const p=b.dataset.base==='photo';map.removeLayer(p?topo:photo);(p?photo:topo).addTo(map);p?names.addTo(map):map.removeLayer(names);document.querySelectorAll('[data-base]').forEach(x=>x.setAttribute('aria-pressed',x===b))};
  for(const n of ['hourly','flood','gauges','roads','closures','reports','me'])layers[n]=L.layerGroup().addTo(map);pick=L.layerGroup().addTo(map);
  for(const c of document.querySelectorAll('[data-layer]'))c.onchange=()=>c.dataset.layer==='hourly'?(hourly=c.checked,draw()):c.checked?layers[c.dataset.layer].addTo(map):map.removeLayer(layers[c.dataset.layer]);
  $('locate').onclick=locate;$('reset').onclick=()=>map.fitBounds([[40.862,-74.325],[40.972,-74.255]],{paddingTopLeft:[8,64],paddingBottomRight:[8,14]});
  addEventListener('hashchange',()=>{if(phone.matches&&document.body.dataset.view!=='map')map.closePopup()});
  map.on('click',choose);new ResizeObserver(()=>map.invalidateSize()).observe($('map'));
 }catch{map=null;$('map').replaceChildren(el('p',{className:'mapfail',textContent:'The map couldn\'t load. The road and closure lists have the same information.'}));for(const b of document.querySelectorAll('[data-report]'))b.hidden=true}
 for(const b of document.querySelectorAll('[data-report]'))b.onclick=()=>{stop();if(mode==='time')seek(0);$('repform').hidden=true;chosen=null;pick.clearLayers();setPicking(true);say('');go('map');if(!phone.matches)$('map').scrollIntoView({block:'center',behavior:'smooth'})};
 limits();
 $('taphere').onclick=here;$('tapcancel').onclick=()=>{setPicking(false);say('')};
 $('repform').onsubmit=e=>e.preventDefault();for(const b of $('kinds').querySelectorAll('button'))b.onclick=()=>send(b.value);$('repcancel').onclick=()=>{$('repform').hidden=true;chosen=null;pick?.clearLayers();setPicking(false);say('')};
 await refresh();setInterval(()=>document.hidden||refresh(),12e4);
}
