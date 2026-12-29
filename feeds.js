// Reads river levels, forecasts and warnings straight from USGS, NOAA and the National Weather Service.
// readFeeds covers the rivers and warnings; readWeather covers rain. Used by the page in the browser and by scripts/update-data.mjs. If one source fails, its last good
// values from `old` stay, with their old timestamps, so the page can flag them as old.
import {BROOK,DAMS,GAUGES,UPRIVER} from './gauges.js';
const LIVE={noaa:'https://api.water.noaa.gov/nwps/v1',usgs:'https://api.waterdata.usgs.gov/ogcapi/v1',nws:'https://api.weather.gov'};
const HOURS=72;   // how much history to read
const iso=t=>new Date(t).toISOString().replace(/\.\d+Z/,'Z');
const real=v=>Number.isFinite(v)&&v>-900;   // NOAA marks missing values as -999

// Fetches JSON with a time limit and a retry.
const getter=({headers,tries=2,pause=1500,limit=15000})=>async url=>{
  let err;
  for(let i=0;i<tries;i++){
    const c=new AbortController(),t=setTimeout(()=>c.abort(),limit);
    try{const r=await fetch(url,{headers,signal:c.signal});if(!r.ok)throw new Error(`HTTP ${r.status}`);return await r.json()}
    catch(e){err=e;if(i<tries-1)await new Promise(r=>setTimeout(r,pause))}
    finally{clearTimeout(t)}
  }
  throw err;
};
// One request covers several gauges, because USGS limits how many requests each household can make in an hour.
// Readings come back by gauge, or by gauge and code ("01388500 00060") when `each` is on.
async function usgs(get,base,sites,codes,from,to,each=false){
  const j=await get(`${base.usgs}/collections/continuous/items?f=json&monitoring_location_id=${sites.map(s=>'USGS-'+s).join(',')}&parameter_code=${codes}&time=${iso(from)}/${iso(to)}&properties=monitoring_location_id,parameter_code,time,value&skipGeometry=true&limit=10000`);
  const out=Object.fromEntries(sites.flatMap(s=>each?codes.split(',').map(c=>[`${s} ${c}`,[]]):[[s,[]]]));
  for(const f of j.features){const p=f.properties,v=parseFloat(p.value);if(real(v))out[p.monitoring_location_id.slice(5)+(each?` ${p.parameter_code}`:'')]?.push([iso(p.time),v])}
  for(const s in out)out[s].sort((x,y)=>x[0]<y[0]?-1:1);
  return out;
}

// One part of a National Weather Service statement, such as WHAT, WHERE or WHEN, on a single line.
export const said=(text,part)=>new RegExp(`\\* ${part}\\.\\.\\.(.*?)(?= \\* [A-Z ]+\\.\\.\\.|$)`).exec(String(text||'').replace(/\s+/g,' '))?.[1]||'';

export async function readFeeds({old={},base=LIVE,...net}={}){
  const now=Date.now(),errors=[],gauges={},get=getter(net);
  const attempt=async(name,fn,last)=>{try{return await fn()}catch(e){errors.push(`${name}: ${e.message}`);return last}};
  // Levels in feet and flow in cubic feet a second, in one request.
  const all={...GAUGES,...UPRIVER,...BROOK},levels=usgs(get,base,Object.values(all).map(g=>g.usgs),'00065,00060',now-HOURS*36e5,now+36e5,true);levels.catch(()=>{});
  const rivers=Object.entries(all).map(async([id,{usgs:site,most=Infinity}])=>{
    const last=old.gauges?.[id]||{};
    const [observed,forecast]=await Promise.all([
      attempt(`USGS ${id}`,async()=>{const a=(await levels)[`${site} 00065`].filter(p=>p[1]<=most);if(!a.length)throw new Error('no readings');return a},last.observed||[]),
      BROOK[id]?null:attempt(`NOAA ${id}`,async()=>{
        const j=await get(`${base.noaa}/gauges/${id.toLowerCase()}/stageflow/forecast`);
        const points=(j.data||[]).map(p=>[iso(p.validTime),p.primary]).filter(p=>real(p[1]));
        if(!points.length)throw new Error('no forecast');return {issued:iso(j.issuedTime),points};
      },last.forecast||null)]);
    const flow=await levels.then(r=>r[`${site} 00060`].filter(p=>Date.parse(p[0])>now-6*36e5)).catch(()=>[]);   // Six hours is enough for the trend.
    gauges[id]={observed,forecast,flow:flow.length?flow:last.flow||[]};
  });
  const warnings=attempt('NWS alerts',async()=>{
    // Morris County, its forecast zone, and Passaic County, which is the only place the Little Falls river warning is listed.
    const seen=new Map(),far=new Set(),zones=await Promise.all(['NJC027','NJZ008','NJC031'].map(z=>get(`${base.nws}/alerts/active?zone=${z}`)));
    zones.forEach((z,i)=>{for(const f of z.features){const id=f.properties.id||f.id;if(!/flood/i.test(f.properties.event)||seen.has(id))continue;seen.set(id,f.properties);if(i===2)far.add(f.properties)}});
    const read=[...seen.values()].map(p=>{
      // One statement can cover several rivers and names them all at the top, so only its WHERE line says which one a warning is for.
      const text=(p.description||'').trim(),where=said(text,'WHERE')||text.replace(/\s+/g,' '),named=Object.keys(GAUGES).filter(k=>GAUGES[k].nws.test(where)),gauge=named.length===1?named[0]:null;
      const area=(p.parameters?.VTEC||[]).some(v=>/\.F[AF]\.[WAY]\./.test(v));   // Flood notices for an area, not one river gauge.
      return {far:far.has(p),event:p.event,gauge,area,issued:p.sent,ends:p.ends||null,nextBy:gauge?p.expires||null:null,headline:p.parameters?.NWSheadline?.[0]||p.headline||'',text};
    }).filter(x=>x.gauge||!x.far);   // From Passaic County, only warnings for a river gauge on this page.
    const items=read.filter(x=>x.gauge||x.area||/watch|flash/i.test(x.event)).map(({far,...x})=>x);
    const rank=x=>/^flash flood warning/i.test(x.event)?0:/major flooding/i.test(said(x.text,'WHAT'))?1:x.gauge?2:3;
    return {checkedAt:iso(now),total:read.length,items:items.sort((a,b)=>rank(a)-rank(b))};
  },old.alerts||null);
  const [alerts]=await Promise.all([warnings,...rivers]);
  return {mode:'live',checkedAt:iso(now),errors,gauges,alerts};
}

// The most rain a gauge can believably report: inches in one 15-minute reading, and in one day. Both are far above anything measured in New Jersey.
// On Dec 27, 2026 the Lincoln Park gauge sent 1,454.6 inches for one reading. Anything past these limits is left out, and the page says so.
const WET={reading:4,day:20},rains=(v,most)=>real(v)&&v>=0&&v<=most;
// Rain that fell, rain that's forecast, and the flow below the upstream dams.
export const RAIN_GAUGE='405529074180901';                 // Lincoln Park
const UPSTREAM=['410148074252901','410230074300001','410639074293001','411130074252501','410811074182801','410800074204301','410239074173501','410716074141601','410139074150001'];
const day=t=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(t);
const span=s=>{const [a,d]=s.split('/'),m=/P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/.exec(d);return [Date.parse(a),((+m[1]||0)*24+(+m[2]||0)+(+m[3]||0)/60)*36e5]};

// The last half hour of flow readings, each with the one three hours before it. Empty when the gauge missed any of them.
export function held(a){
  const at=t=>{const p=a.filter(p=>Date.parse(p[0])<=t).at(-1);return p&&t-Date.parse(p[0])<=36e5?p:null},end=Date.parse(a.at(-1)?.[0]),first=at(end-18e5);
  const pairs=first?a.filter(p=>p[0]>=first[0]).map(p=>[p[1],at(Date.parse(p[0])-3*36e5)?.[1]]):[];
  return pairs.every(p=>real(p[1]))?pairs:[];
}

export async function readWeather({old={},base=LIVE,...net}={}){
  const now=Date.now(),errors=[],get=getter(net),out={checkedAt:iso(now),errors};
  const attempt=async(key,fn)=>{try{out[key]=await fn()}catch(e){errors.push(`${key}: ${e.message}`);out[key]=old[key]||null}};
  const recent=usgs(get,base,[RAIN_GAUGE,...Object.values(DAMS).map(x=>x.usgs)],'00045,00060',now-HOURS*36e5,now+36e5);recent.catch(()=>{});
  await Promise.all([
    attempt('rain',async()=>{   // inches in each hour, and when the gauge last reported
      const all=(await recent)[RAIN_GAUGE],a=all.filter(p=>rains(p[1],WET.reading)),bad=all.filter(p=>!rains(p[1],WET.reading)).at(-1)||null;if(!a.length)throw new Error('no readings');
      const h=new Map();for(const [t,v] of a){const k=Math.ceil(Date.parse(t)/36e5)*36e5-36e5;h.set(k,(h.get(k)||0)+v)}
      return {last:a.at(-1)[0],count:a.length,bad,hours:[...h].map(([t,v])=>[iso(t),+v.toFixed(2)])};
    }),
    attempt('dams',async()=>{   // cubic feet a second below each dam: now, three hours before, the last half hour, and the highest in the readings
      const r=await recent,one=a=>{const n=a.at(-1),b=a.filter(p=>Date.parse(p[0])<=Date.parse(n[0])-3*36e5).at(-1);return {last:n[0],now:n[1],before:b?.[1]??null,held:held(a),from:a[0][0],high:a.reduce((m,p)=>p[1]>m[1]?p:m)}};
      const all=Object.entries(DAMS).map(([k,x])=>[k,r[x.usgs].length?one(r[x.usgs]):old.dams?.[k]||null]);if(all.every(x=>!x[1]))throw new Error('no readings');
      return Object.fromEntries(all);
    }),
    attempt('upstream',async()=>{   // rain on the hills that feed the Pompton: today and the two days before
      const j=await get(`${base.usgs}/collections/daily/items?f=json&monitoring_location_id=${UPSTREAM.map(s=>'USGS-'+s).join(',')}&parameter_code=00045&time=${day(now-2*864e5)}/${day(now)}&properties=monitoring_location_id,time,value&skipGeometry=true&limit=200`);
      const s=new Map();for(const f of j.features){const p=f.properties,v=parseFloat(p.value);if(rains(v,WET.day))s.set(p.monitoring_location_id,(s.get(p.monitoring_location_id)||0)+v)}
      const v=[...s.values()];if(v.length<4)throw new Error('too few gauges');
      return {at:iso(now),n:v.length,avg:+(v.reduce((a,b)=>a+b)/v.length).toFixed(2),min:+Math.min(...v).toFixed(2),max:+Math.max(...v).toFixed(2)};
    }),
    attempt('forecast',async()=>{   // NWS forecast for the grid square that covers Lincoln Park
      const p=(await get(`${base.nws}/gridpoints/PHI/73,127`)).properties,end=now+84*36e5;
      const take=(k,f)=>(p[k]?.values||[]).map(x=>[...span(x.validTime),f(x.value)]).filter(x=>x[0]<end&&x[0]+x[1]>now-6*36e5&&Number.isFinite(x[2])).map(x=>[iso(x[0]),x[1]/36e5,x[2]]);
      return {updated:iso(p.updateTime),rain:take('quantitativePrecipitation',v=>+(v/25.4).toFixed(3)),temp:take('temperature',v=>Math.round(v*9/5+32)),chance:take('probabilityOfPrecipitation',v=>v),gust:take('windGust',v=>Math.round(v/1.609))};
    }),
    attempt('now',async()=>{   // the airport weather station in Caldwell, about 3.5 miles away
      const p=(await get(`${base.nws}/stations/KCDW/observations/latest`)).properties,mph=v=>Number.isFinite(v)?Math.round(v/1.609):null;
      if(!Number.isFinite(p.temperature?.value))throw new Error('no reading');
      return {at:iso(p.timestamp),temp:Math.round(p.temperature.value*9/5+32),wind:mph(p.windSpeed?.value),from:p.windDirection?.value??null,gust:mph(p.windGust?.value),text:p.textDescription||''};
    })]);
  return out;
}
