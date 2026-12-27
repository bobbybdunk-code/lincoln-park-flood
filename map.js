// The flood map: shading, gauges, roads, reports, and the report form.
import {REPORTS_URL} from './config.js';
import {closeup} from './aerial.js';
import {CAMS,eye,photo as camPhoto,taken} from './cameras.js';
import {TONE,WORD} from './gauges.js';
import {LIMIT,listedAs,notices,reopened} from './status.js';
import {$,el,senderCode,when} from './util.js';
import {go,phone} from './views.js';
const LEAFLET='https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/';
const TIGER='https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation/MapServer';
const FIM='https://mapservices.weather.noaa.gov/static/rest/services/NWS_FIM/FIM_';
const VIEW=[[40.862,-74.325],[40.972,-74.222]];   // All four gauges.
const BOX={s:40.885,n:40.975,w:-74.345,e:-74.245};
// National Weather Service flood maps: gauge zero and the water elevation of each map, feet NAVD88. The Little Falls map covers the river from Beatties Dam down to Paterson, so it has its own area.
const AREA=[-8278600,4989200,-8262800,5010200];
const MAPS={
 PPPN4:{zero:159.07,steps:[173.8,175.6,176.8,178.2,180,181,181.7,182.5,183.6,184.6,185.2,185.9,187.1,188.7,189.9,192]},
 SIGN4:{zero:155.02,steps:[163.4,164.6,165.2,166,167.1,167.8,168.5,169.3,170.3,171.5,172.2,172.9,174,175.3,176.2,178.3]},
 PINN4:{zero:148.3,steps:[166.3,166.6,167.5,168.3,169.1,169.7,170.3,171.1,171.8,172.8,173.4,174,175,176.4,177.2,179.4]},
 LTFN4:{zero:119.04,steps:[124.9,125.8,126.8,128.4,128.8,129.5,130.4,131.7,132.5,134.3,135,135.9,137.3,139.3,140.5,143.5],area:[-8264800,4993800,-8251600,5006000]}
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
 // The Census can answer with an error message instead of roads. That's an outage, not a spot with no road.
 const get=async n=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),9000);try{
  const r=await fetch(`${TIGER}/${n}/query?geometry=${lon},${lat}&geometryType=esriGeometryPoint&inSR=4326&distance=45&units=esriSRUnit_Meter&spatialRel=esriSpatialRelIntersects&outFields=NAME&outSR=4326&geometryPrecision=5&f=json`,{signal:c.signal});const j=await r.json();if(!j.features)throw new Error('lookup failed');return j.features}finally{clearTimeout(t)}};
 let best=null;
 for(const f of (await Promise.all([get(8),get(6)])).flat())for(const p of f.geometry?.paths||[]){
  const n=near(p.map(([x,y])=>[y,x]),[lat,lon]);if(f.attributes.NAME&&(!best||n.d<best.d))best={name:f.attributes.NAME,d:n.d,at:n.at,part:n.part};
 }
 return best;
}

function drawnNames(){
 const t=L.tileLayer('',{pane:'names',tileSize:512,minZoom:16,maxNativeZoom:19,maxZoom:20}),hi=devicePixelRatio>1?2:1;
 t.getTileUrl=c=>{const w=2*Math.PI*6378137/2**(Math.min(c.z,19)-1),h=Math.PI*6378137,x=c.x*w-h,y=h-c.y*w;return `${TIGER}/export?bbox=${[x,y-w,x+w,y].map(v=>v.toFixed(2))}&bboxSR=3857&imageSR=3857&size=${512*hi},${512*hi}&dpi=${96*hi}&format=png32&transparent=true&f=image`};
 return t;
}
let L,map,layers={},pick,mode='now',M=null,roads=[],reports=[],official=[],picking=false,chosen=null,sending=false,failed=false;
let ready;
export const leaflet=()=>ready||=new Promise((ok,no)=>{
  document.head.append(el('link',{rel:'stylesheet',href:LEAFLET+'leaflet.min.css'}));
  document.head.append(el('script',{src:LEAFLET+'leaflet.min.js',onload:()=>window.L?ok(window.L):no(),onerror:no}));
 });
const usgs=id=>`https://waterdata.usgs.gov/monitoring-location/USGS-${id}/`;
const pop=(title,...lines)=>el('div',{},el('strong',{textContent:title}),...lines.map(t=>t instanceof Node?t:el('p',{textContent:t})));
// Solid red is official only. Calculated road levels are see-through yellow, so the map shows under them. Neighbors' reports are purple.
const STYLE={official:['#fff','#E02B3C'],report:['#fff','#8E63F5']},YELLOW='#FFD23F';
function line(group,parts,kind,html){
 if(kind==='likely'){for(const [color,weight] of [['#4A3A00',8],[YELLOW,6]])L.polyline(parts,{color,weight,pane:'likely',interactive:false}).addTo(group)}
 else for(const [color,weight] of [[STYLE[kind][0],11],[STYLE[kind][1],6]])L.polyline(parts,{color,weight,opacity:weight>6?.95:1,interactive:false}).addTo(group);
 L.polyline(parts,{weight:26,opacity:0}).addTo(group).bindPopup(html);
}
// Redraws a layer only when what it shows has changed, so open popups stay open and flood images don't reload.
const drawn={};
function layer(name,key,fill){const k=JSON.stringify(key);if(drawn[name]===k)return;drawn[name]=k;layers[name].clearLayers();fill(layers[name])}

// What a gauge's box on the map says: its level, its forecast, where both come from, and the closest camera.
function about(g){
 const falls=g.now&&g.pk&&(g.now[1]>g.pk[1]+.02||g.passed)&&g.trend!=='rising';
 return pop(`${g.river} ${g.place}`,g.now?`${g.now[1].toFixed(2)} ft at ${when(g.now[0])}, ${g.trend}. ${WORD[g.nc]}.${g.age>LIMIT.reading?' This reading is old.':''}`:'No current reading. That doesn\'t mean there is no risk.',
  g.pk?`${falls?'Highest forecast ahead':g.open?'Forecast':'Forecast peak'}: ${g.pk[1].toFixed(1)} ft at ${when(g.pk[0])}${g.open?', still rising when the forecast ends':''}.`:'No current forecast.',
  `Flood stage is ${g.st.minor} ft, and major flooding starts at ${g.st.major} ft.${g.down?' This gauge is downstream of Lincoln Park.':''}`,
  ...(g.cam?[el('p',{},el('button',{type:'button',className:'link',textContent:eye(g),onclick:()=>look(g.cam)}))]:[]),
  el('p',{},'Sources: ',el('a',{href:usgs(g.usgs),textContent:`USGS gauge ${g.usgs}`}),' and ',el('a',{href:`https://water.noaa.gov/gauges/${g.id.toLowerCase()}`,textContent:'National Weather Service'}),g.issued?`, forecast issued ${when(g.issued)}.`:'.'));
}
// Official notices, and whether the last try to load them failed. The dashboard's road lists use them too.
export const announced=()=>({official,failed});
function draw(){
 const notes=[],shapes=[],aged=M?Object.values(M).filter(g=>g.now&&g.age>LIMIT.reading).map(g=>g.at):[],quiet=M?Object.values(M).filter(g=>!g.now).map(g=>g.at):[];
 if(M&&mode!=='off')for(const id in MAPS){
  const g=M[id],ft=mode==='peak'?Math.max(g.pk?.[1]??-1,g.now?.[1]??-1):g.now?.[1],s=step(id,ft,g.st.action);if(!s)continue;
  shapes.push([id,s.layer]);notes.push(`${g.at} ${s.ft.toFixed(1)} ft${s.over?' (its highest map)':''}`);
 }
 $('floodnote').textContent=!M?'Loading river levels.':mode==='off'?'Flood shading is off.':notes.length?`Blue is the National Weather Service flood map for ${mode==='peak'?'the forecast peak':'the latest river levels'}: ${notes.join(', ')}. These maps are made ahead of time. They aren't live flooding. Each is the next step up from the river level, so it can look a little larger than the flooding.${aged.length?` Readings at ${aged.join(' and ')} are old, so this may be out of date.`:''}${quiet.length?` No reading from ${quiet.join(' and ')}, so its area isn't shaded.`:''}`:quiet.length?`No flood shading, because ${quiet.join(' and ')} ${quiet.length>1?'aren\'t':'isn\'t'} reporting. That doesn't mean there is no flooding.`:'No river is high enough for a flood map right now. Streets can still flood.';
 $('floodshort').textContent=M&&mode!=='off'&&notes.length?`Blue is a National Weather Service flood model, not live flooding.${aged.length||quiet.length?' Some gauge readings are missing or old.':''}`:$('floodnote').textContent;
 if(!map)return;
 layer('flood',shapes,group=>{
  const P=L.CRS.EPSG3857;
  for(const [id,n] of shapes){const b=MAPS[id].area||AREA,sw=P.unproject(L.point(b[0],b[1])),ne=P.unproject(L.point(b[2],b[3]));L.imageOverlay(`${FIM}${id.toLowerCase()}/MapServer/export?bbox=${b}&bboxSR=3857&imageSR=3857&size=${(b[2]-b[0])/10},${(b[3]-b[1])/10}&layers=show:${n}&format=png32&transparent=true&f=image`,[sw,ne],{pane:'flood',alt:''}).on('error',()=>{$('floodbad').hidden=false}).addTo(group)}
  $('floodbad').hidden=true;
 });
 layer('gauges',M&&Object.values(M).map(g=>[g.now,g.pk,g.age>LIMIT.reading]),group=>{
  for(const g of M?Object.values(M):[]){
   const old=!g.now||g.age>LIMIT.reading,tone=old?'gray':TONE[g.nc],right=g.id==='PINN4'||g.id==='LTFN4';
   L.circleMarker(g.spot,{radius:9,color:'#fff',weight:3,fillColor:HEX[tone],fillOpacity:1,pane:'marks'}).addTo(group)
    .bindTooltip(`${g.at} ${g.now?g.now[1].toFixed(1)+' ft':'no data'}`,{permanent:true,direction:right?'right':'left',offset:[right?10:-10,0],className:'glabel'})
    .bindPopup(about(g),{maxWidth:Math.min(300,innerWidth-120)});
  }
 });
 const show=roads.filter(r=>r.lines&&!r.rule&&(r.k===0||mode==='peak'&&r.k===1)),told=notices(official);   // An official notice replaces the yellow line.
 layer('roads',show.map(r=>[r.name,r.t]),group=>{for(const r of show)line(group,r.lines,'likely',pop(r.name,el('p',{},el('b',{textContent:'At risk of flooding or closing. Not a confirmed closure.'})),`${r.t}: ${r.lv} ft on the ${r.at} gauge. For that level, the National Weather Service lists "${r.what}".`,'It may already be flooded or closed. Never drive through water or around barricades.'))});
 const shut=told.filter(o=>!reopened(o)).map(o=>{const r=roads.filter(r=>r.lead===o);return{o,r,lines:o.lines?.length?o.lines:r.flatMap(r=>r.lines||[])}});
 layer('closures',shut.map(({o,r,lines})=>[o,lines.length,r.map(r=>r.t)]),group=>{for(const {o,r,lines} of shut)if(lines.length)line(group,lines,'official',pop(o.road,`Official: ${o.status}. Announced ${when(o.t)}.`,el('p',{},'Source: ',o.link?el('a',{href:o.link,textContent:o.source}):o.source),...r.map(r=>`River gauge: ${r.t}, ${r.lv} ft at ${r.at}.`)))});
 layer('reports',reports,group=>{for(const r of reports){
  const h=()=>pop(r.road,`${KINDS[r.kind]}. Reported ${when(r.t)}, ${ago(r.t)}.`,r.sample?'Sample report, not real.':'Reported by a neighbor. Not confirmed.');
  if(r.line?.length>1)line(group,[r.line],'report',h);
  L.marker([r.lat,r.lon],{icon:L.divIcon({className:'pin',html:`<svg viewBox="0 0 26 26" width="26" height="26" aria-hidden="true"><circle cx="13" cy="13" r="11" fill="${PURPLE}" stroke="${DARK}" stroke-width="2.5"/><path d="M13 7v7.5M13 17.6v1.8" stroke="${DARK}" stroke-width="2.8" stroke-linecap="round"/></svg>`,iconSize:[26,26],iconAnchor:[13,13]}),alt:`Community report: ${r.road}`}).addTo(group).bindPopup(h);
 }});
}
// River cameras. The photo and its time load only when someone opens one.
const pins={};
function camera(c){
 const time=el('p',{textContent:'Checking when this was taken\u2026'}),img=el('img',{alt:`Latest camera photo of the ${c.name}`}),full=el('a',{textContent:'Full-size photo',href:camPhoto(c,0,'overlay'),target:'_blank',rel:'noopener'});
 // The closest gauge that points here.
 const g=Object.values(M||{}).filter(g=>g.cam===c.id&&g.now).sort((a,b)=>Math.hypot(a.spot[0]-c.spot[0],a.spot[1]-c.spot[1])-Math.hypot(b.spot[0]-c.spot[0],b.spot[1]-c.spot[1]))[0];
 const box=el('div',{className:'cam'},el('strong',{textContent:c.name}),img,time,...(g?[el('p',{textContent:`${g.at} gauge: ${g.now[1].toFixed(2)} ft at ${when(g.now[0])}. ${WORD[g.nc]}.`})]:[]),el('p',{},full,' and ',el('a',{href:usgs(c.usgs),textContent:`USGS site ${c.usgs}`,target:'_blank',rel:'noopener'}))),fit=()=>pins[c.id].getPopup()?.update();
 img.onload=fit;img.onerror=()=>{img.remove();time.textContent='The camera photo isn\'t loading. That doesn\'t mean the river is safe.';fit()};
 taken(c).then(t=>{
  img.src=camPhoto(c,t||Date.now());if(t)full.href=camPhoto(c,t,'overlay');if(!img.isConnected)return;
  time.textContent=!t?'We couldn\'t confirm when this was taken. Check the time printed on the photo.':Date.now()-t>LIMIT.camera?`This photo is old, from ${when(t)}. The river may look different now.`:`Taken ${when(t)}, ${ago(t)}.`;
  time.className=t&&Date.now()-t<=LIMIT.camera?'':'old';fit();
 });
 return box;
}
function cameras(){
 for(const c of CAMS)pins[c.id]=L.marker(c.spot,{icon:L.divIcon({className:'campin',html:'<svg viewBox="0 0 36 42" width="36" height="42" aria-hidden="true"><path d="M5 1.5h26a3.5 3.5 0 0 1 3.5 3.5v22a3.5 3.5 0 0 1-3.5 3.5h-8.5L18 40l-4.5-9.5H5A3.5 3.5 0 0 1 1.5 27V5A3.5 3.5 0 0 1 5 1.5Z" fill="#fff" stroke="#0A1420" stroke-width="2"/><path d="M8 11.5h4.5l2-3h7l2 3H28v12.5H8Z" fill="#0A1420"/><circle cx="18" cy="17.3" r="3.8" fill="#fff"/></svg>',iconSize:[36,42],iconAnchor:[18,40],popupAnchor:[0,-38]}),alt:`River camera: ${c.name}`,title:c.name})
  .bindPopup('',{minWidth:Math.min(300,innerWidth-120),maxWidth:Math.min(300,innerWidth-120)}).on('popupopen',e=>e.popup.setContent(camera(c))).addTo(layers.cameras);   // Set once per opening, so resizing the popup doesn't ask for the photo again.
}
function list(){
 const box=$('closures');box.replaceChildren();
 const item=(c,t,s,l)=>el('li',{className:c},el('b',{textContent:t}),el('span',{textContent:s}),...(l?[' ',l]:[]));
 for(const o of notices(official))box.append(item(reopened(o)?'official open':'official',o.road,`${o.status}. Announced ${when(o.t)} by ${o.source}.`,o.link?el('a',{href:o.link,textContent:'See the announcement'}):null));
 for(const r of [...reports].sort((a,b)=>b.t-a.t))box.append(item('community',r.road,`${KINDS[r.kind]}. ${r.sample?'Sample report, not real':'From a neighbor, not confirmed'}, ${ago(r.t)}.`));
 $('noclose').hidden=!!box.children.length;
 $('noclose').textContent=REPORTS_ON?'No official closures or community reports are listed right now. That doesn\'t mean roads are clear.':'This page doesn\'t receive official closures or community reports yet, so none are listed. That doesn\'t mean roads are clear.';
}
export function update(gauges,rows){M=gauges;roads=rows;draw();list()}
// Moves the map to a river camera and opens its photo.
export function look(id){
 const c=CAMS.find(x=>x.id===id);go('map');if(!map)return;map.invalidateSize();
 const box=document.querySelector('[data-layer=cameras]');if(!box.checked){box.checked=true;box.onchange()}
 // One move without animation, leaving room for the photo above the pin and clear of the layers panel. Two moves at once would draw the gauges off their spots.
 map.setView(map.unproject(map.project(c.spot,15).add([!phone.matches&&$('panel').open?110:0,-110]),15),15,{animate:false});
 pins[id].openPopup();if(!phone.matches)setTimeout(()=>pins[id].getPopup().getElement()?.scrollIntoView({block:'center',behavior:'smooth'}),600);   // Once the photo has a size.
}
// Moves the map to a gauge or a listed road.
export function show(at){
 go('map');if(!phone.matches)$('map-card').scrollIntoView({block:'nearest',behavior:'smooth'});if(!map)return;map.invalidateSize();
 if(Array.isArray(at[0]))map.fitBounds(L.latLngBounds(at.flat()),{maxZoom:15,padding:[50,50]});else map.setView(at,15);
}

let heard=null;   // Runs after each load, so the road lists can put official notices first.
async function refresh(){
 if(PREVIEW){if(!reports.length)reports=[{t:Date.now()-12*6e4,road:'Lincoln Blvd',kind:'deep',lat:40.9052,lon:-74.27644,line:[[40.90368,-74.27389],[40.90462,-74.2758],[40.9052,-74.27644],[40.90582,-74.27551],[40.90615,-74.27477],[40.90635,-74.27466]],sample:1},{t:Date.now()-41*6e4,road:'Comly Rd',kind:'water',lat:40.92621,lon:-74.30216,line:[[40.924,-74.30264],[40.92513,-74.30221],[40.92621,-74.30216],[40.92834,-74.3018],[40.92915,-74.30167]],sample:1}]}
 else if(REPORTS_URL)try{const d=await(await fetch(REPORTS_URL)).json();reports=d.reports||[];official=d.official||[];failed=false}catch{failed=true}
 $('reperr').hidden=!failed;draw();list();heard?.();
}
// Messages show in the form while it's open, and above the map otherwise.
const say=(t,c='')=>{const open=!$('repform').hidden;for(const [id,on] of [['formmsg',open],['repmsg',!open]]){$(id).textContent=on?t:'';$(id).className=c}};
function setPicking(on){picking=on;if(on)map?.closePopup();$('map').classList.toggle('picking',on);$('tapmsg').hidden=!on;$('maprep').hidden=on||!REPORTS_ON||!map}
// Tapping the map when not reporting names the road and lists anything this page has near that spot.
async function lookup({latlng:p}){
 const box=L.popup().setLatLng(p).setContent('Finding the road\u2026').openOn(map),o=[p.lat,p.lng],close=l=>(l||[]).some(q=>near(q,o).d<60);
 let r=null,bad=false;try{r=await roadAt(p.lat,p.lng)}catch{bad=true}
 if(!r){box.setContent(bad?'The road name service isn\'t responding.':'No road right here. Tap closer to one.');return}
 const found=[...notices(official).filter(x=>close(x.lines)).map(x=>`Official: ${x.status}, announced by ${x.source}.`),...roads.filter(x=>close(x.lines)).map(x=>`Calculated: ${listedAs(x)}, at ${x.lv} ft on the ${x.at} gauge. ${x.t}.`),...reports.filter(x=>x.line?.length>1?close([x.line]):Math.hypot(...xy([x.lat,x.lon],o))<80).map(x=>`Community${x.sample?' sample':''}: ${KINDS[x.kind]}, ${ago(x.t)}.`)];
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
// Opens reporting. On a slow connection the map may still be loading, so the tap is kept and carried out once it's ready.
let wanted=false;
function report(){
 $('repform').hidden=true;chosen=null;pick?.clearLayers();go('map');wanted=!map;if(map){setPicking(true);say('')}else say('Loading the map\u2026');
 if(!phone.matches)$('map').scrollIntoView({block:'center',behavior:'smooth'});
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
const CALL='You can call Lincoln Park\'s non-emergency line at 973-694-0401.';
// A reply can get lost after the report was saved. Looks for it in the list before calling it a failure, so nobody sends it twice.
const landed=async(at,kind)=>{await refresh();return reports.some(r=>r.kind===kind&&Math.abs(r.lat-at.lat)<2e-5&&Math.abs(r.lon-at.lon)<2e-5&&Math.abs(Date.now()-r.t)<3e5)};
async function send(kind){
 if(sending||!chosen||!KINDS[kind])return;
 sending=true;$('kinds').disabled=true;say('Sending…');
 const at=chosen;let told=false;   // told: the report storage answered and said why not.
 try{
  if(PREVIEW)reports=[{t:Date.now(),road:chosen.road||'Selected spot',kind,lat:chosen.lat,lon:chosen.lon,line:chosen.line,sample:1},...reports];
  else{
   let who='';try{who=localStorage.getItem('reporter')||'';if(!who){who=crypto.randomUUID();localStorage.setItem('reporter',who)}}catch{}
   const c=new AbortController(),w=setTimeout(()=>c.abort(),25e3);let r=null;
   try{r=await(await fetch(REPORTS_URL,{method:'POST',signal:c.signal,body:JSON.stringify({lat:at.lat,lon:at.lon,kind,who:senderCode(who)})})).json()}catch{}finally{clearTimeout(w)}
   if(r&&!r.ok){told=true;throw new Error(r.error||'The report wasn\'t accepted.')}
   if(!r&&!await landed(at,kind))throw new Error();
   if(r?.report)reports=[r.report,...reports];
  }
  $('repform').hidden=true;chosen=null;pick.clearLayers();setPicking(false);draw();list();
  say(PREVIEW?'Preview only. Nothing was sent.':'Report sent. It shows in purple for 6 hours.','good');
 }catch(x){say(told?x.message:`The report didn't go through. Check your connection and tap your choice again. ${CALL}`,'bad')}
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
export async function start(then){
 heard=then;
 for(const b of document.querySelectorAll('[data-report]')){b.hidden=!REPORTS_ON;b.onclick=report}$('repoff').hidden=REPORTS_ON;$('sample').hidden=!PREVIEW;
 for(const b of document.querySelectorAll('[data-flood]'))b.onclick=()=>{mode=b.dataset.flood;document.querySelectorAll('[data-flood]').forEach(x=>x.setAttribute('aria-pressed',x===b));draw()};
 $('panel').open=innerWidth>=1180;
 const info=document.querySelector('.info');info.onclick=()=>{const open=$('roadwhy').hidden;$('roadwhy').hidden=!open;info.setAttribute('aria-expanded',open)};
 try{
  L=await leaflet();map=L.map('map',{scrollWheelZoom:false,minZoom:11,maxZoom:20,zoomSnap:.25,zoomControl:false,maxBounds:[[40.80,-74.46],[41.03,-74.13]]});
  L.Popup.mergeOptions({autoPanPaddingTopLeft:[12,62],autoPanPaddingBottomRight:[innerWidth>819?272:12,12]});   // Keeps popups clear of the buttons and the layers panel.
  const fit=()=>$('map').clientWidth<600?map.setView([40.9145,-74.2815],13):map.fitBounds(VIEW,{paddingTopLeft:[8,64],paddingBottomRight:[8,14]});fit();
  L.control.zoom({position:'bottomleft'}).addTo(map);L.control.scale({position:'bottomleft',metric:false}).addTo(map);
  const A='<a href="https://www.usgs.gov/programs/national-geospatial-program/national-map">USGS</a>, <a href="https://tigerweb.geo.census.gov/">US Census</a>, <a href="https://water.noaa.gov/">NOAA/NWS</a>';
  const near25=map.createPane('close');near25.style.zIndex=210;near25.style.pointerEvents='none';
  map.createPane('flood').style.zIndex=250;map.createPane('names').style.zIndex=300;map.getPane('names').style.pointerEvents='none';map.createPane('marks').style.zIndex=620;map.createPane('likely').style.zIndex=390;
  // New Jersey's own aerial photos, 1 foot to a pixel, from 2020. High-resolution screens get the next sharper set, which Leaflet counts as one zoom level, so the limit is 21. If they don't load, the coarser USGS ones take over.
  const photo=L.layerGroup().addTo(map),nj=L.tileLayer('https://maps.nj.gov/arcgis/rest/services/Basemap/Orthos_Natural_2020_NJ_WM/MapServer/tile/{z}/{y}/{x}',{maxNativeZoom:19,maxZoom:21,detectRetina:true,attribution:A}).addTo(photo);
  // The credit at the bottom of the map says when the photo on screen was taken: 2025 up close, 2020 farther out, both while the 2025 pieces load.
  let usgs=false;const told=n=>map.attributionControl.setPrefix(`${!map.hasLayer(photo)?'':usgs&&!n?'Aerial photo from USGS (not live) | ':`Aerial photo taken in ${n===1?'2025':n?usgs?'2025, over USGS':'2025 and 2020':'2020'} (not live), <a href="https://www.nj.gov/njgin/edata/imagery/">NJ Office of GIS</a> | `}<a href="https://leafletjs.com">Leaflet</a>`);told(0);
  const close=closeup(L,map,'close',()=>$('sharp').checked&&map.hasLayer(photo),told);$('sharp').checked=!navigator.connection?.saveData;$('sharp').onchange=close;
  let missed=0;nj.on('tileerror',()=>{if(++missed===4){usgs=true;told(0);photo.removeLayer(nj);L.tileLayer('https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}',{maxNativeZoom:16,maxZoom:20,attribution:A}).addTo(photo)}});
  const topo=L.tileLayer('https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}',{maxNativeZoom:16,maxZoom:20,attribution:A});
  // The Census has ready-made street name tiles only up to zoom 15. Closer in, it draws them for the spot on request.
  const names=L.layerGroup([L.tileLayer(`${TIGER}/tile/{z}/{y}/{x}`,{pane:'names',maxZoom:15}),drawnNames()]).addTo(map);
  for(const b of document.querySelectorAll('[data-base]'))b.onclick=()=>{const p=b.dataset.base==='photo';map.removeLayer(p?topo:photo);(p?photo:topo).addTo(map);p?names.addTo(map):map.removeLayer(names);close();document.querySelectorAll('[data-base]').forEach(x=>x.setAttribute('aria-pressed',x===b))};
  for(const n of ['flood','gauges','cameras','roads','closures','reports','me'])layers[n]=L.layerGroup().addTo(map);pick=L.layerGroup().addTo(map);
  for(const c of document.querySelectorAll('[data-layer]'))c.onchange=()=>c.checked?layers[c.dataset.layer].addTo(map):map.removeLayer(layers[c.dataset.layer]);
  cameras();
  $('locate').onclick=locate;$('reset').onclick=()=>map.fitBounds(VIEW,{paddingTopLeft:[8,64],paddingBottomRight:[8,14]});
  addEventListener('hashchange',()=>{if(phone.matches&&document.body.dataset.view!=='map')map.closePopup()});
  map.on('click',choose);new ResizeObserver(()=>map.invalidateSize()).observe($('map'));
 }catch{map=null;$('map').replaceChildren(el('p',{className:'mapfail',textContent:'The map couldn\'t load. The road and closure lists have the same information.'}));for(const b of document.querySelectorAll('[data-report]'))b.hidden=true;if(REPORTS_ON){const t=`Reports can't be sent because the map didn't load. Refresh the page to try again. ${CALL}`;$('repoff').textContent=t;$('repoff').hidden=false;if(wanted)say(t,'bad')}}
 if(wanted&&map)report();
 $('taphere').onclick=here;$('tapcancel').onclick=()=>{setPicking(false);say('')};
 $('repform').onsubmit=e=>e.preventDefault();for(const b of $('kinds').querySelectorAll('button'))b.onclick=()=>send(b.value);$('repcancel').onclick=()=>{$('repform').hidden=true;chosen=null;pick?.clearLayers();setPicking(false);say('')};
 await refresh();setInterval(()=>document.hidden||refresh(),12e4);
}
