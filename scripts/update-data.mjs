// Pulls river levels, forecasts and warnings into data.json. Node 20+, no packages.
// If one source fails, its last good values stay, with their old timestamps, and the page flags them as old.
import {readFile,writeFile} from 'node:fs/promises';
const FILE=process.env.DATA_FILE||'data.json';
const NOAA=process.env.NOAA_BASE||'https://api.water.noaa.gov/nwps/v1';
const USGS=process.env.USGS_BASE||'https://api.waterdata.usgs.gov/ogcapi/v1';
const NWS=process.env.NWS_BASE||'https://api.weather.gov';
const UA=`lincoln-park-flood-dashboard (${process.env.CONTACT_EMAIL||'no contact set'})`;
const GAUGES={PPPN4:'01388500',SIGN4:'01389010',PINN4:'01381900'};
const PLACE={PPPN4:/Pompton River at Pompton Plains/i,SIGN4:/Passaic River above Singac/i,PINN4:/Passaic River at Pine Brook/i};
const iso=t=>new Date(t).toISOString().replace(/\.\d+Z/,'Z');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function get(url){
  let err;
  for(let i=0;i<3;i++){
    try{const r=await fetch(url,{headers:{'User-Agent':UA,Accept:'application/json'},signal:AbortSignal.timeout(20000)});if(!r.ok)throw new Error(`HTTP ${r.status}`);return await r.json()}
    catch(e){err=e;await wait(+(process.env.RETRY_MS||3000)*(i+1))}
  }
  throw err;
}
const real=v=>Number.isFinite(v)&&v>-900;   // NOAA marks missing values as -999
let old={};try{old=JSON.parse(await readFile(FILE,'utf8'))}catch{}
const now=Date.now(),errors=[],gauges={};
const attempt=async(name,fn,last)=>{try{return await fn()}catch(e){errors.push(`${name}: ${e.message}`);return last}};
await Promise.all(Object.entries(GAUGES).map(async([id,site])=>{
  const last=old.gauges?.[id]||{};
  const observed=await attempt(`USGS ${id}`,async()=>{
    const j=await get(`${USGS}/collections/continuous/items?f=json&monitoring_location_id=USGS-${site}&parameter_code=00065&time=${iso(now-36*36e5)}/${iso(now+36e5)}&properties=time,value&skipGeometry=true&limit=500`);
    const a=j.features.map(f=>[iso(f.properties.time),parseFloat(f.properties.value)]).filter(p=>real(p[1])).sort((x,y)=>x[0]<y[0]?-1:1);
    if(!a.length)throw new Error('no readings');return a;
  },last.observed||[]);
  const forecast=await attempt(`NOAA ${id}`,async()=>{
    const j=await get(`${NOAA}/gauges/${id.toLowerCase()}/stageflow/forecast`);
    const points=(j.data||[]).map(p=>[iso(p.validTime),p.primary]).filter(p=>real(p[1]));
    if(!points.length)throw new Error('no forecast');return {issued:iso(j.issuedTime),points};
  },last.forecast||null);
  gauges[id]={observed,forecast};
}));
const alerts=await attempt('NWS alerts',async()=>{
  const seen=new Map();
  for(const z of ['NJC027','NJZ008'])for(const f of (await get(`${NWS}/alerts/active?zone=${z}`)).features)if(/flood/i.test(f.properties.event))seen.set(f.properties.id||f.id,f.properties);
  const all=[...seen.values()];
  const items=all.map(p=>{
    const gauge=Object.keys(PLACE).find(k=>PLACE[k].test(p.description||''))||null;
    const text=(p.description||'').trim(),h=p.parameters?.NWSheadline?.[0];
    return {event:p.event,gauge,issued:p.sent,ends:p.ends||null,nextBy:gauge?p.expires||null:null,headline:h||p.headline||'',text,near:!!gauge||/watch|flash/i.test(p.event)};
  }).filter(x=>x.near).map(({near,...x})=>x);
  const rank=x=>x.event.startsWith('Flash')?0:/major/i.test(x.text)?1:x.gauge?2:3;
  return {checkedAt:iso(now),total:all.length,items:items.sort((a,b)=>rank(a)-rank(b))};
},old.alerts||null);
await writeFile(FILE,JSON.stringify({mode:'live',checkedAt:iso(now),errors,gauges,alerts},null,1));
console.log(errors.length?`Updated with ${errors.length} problem(s):\n${errors.join('\n')}`:'All sources updated');
