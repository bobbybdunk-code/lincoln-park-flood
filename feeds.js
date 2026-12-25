// Reads river levels, forecasts and warnings straight from USGS, NOAA and the National Weather Service.
// Used by the page in the browser and by scripts/update-data.mjs. If one source fails, its last good
// values from `old` stay, with their old timestamps, so the page can flag them as old.
export const GAUGES={PPPN4:'01388500',SIGN4:'01389010',PINN4:'01381900'};
const PLACE={PPPN4:/Pompton River at Pompton Plains/i,SIGN4:/Passaic River above Singac/i,PINN4:/Passaic River at Pine Brook/i};
const LIVE={noaa:'https://api.water.noaa.gov/nwps/v1',usgs:'https://api.waterdata.usgs.gov/ogcapi/v1',nws:'https://api.weather.gov'};
const iso=t=>new Date(t).toISOString().replace(/\.\d+Z/,'Z');
const real=v=>Number.isFinite(v)&&v>-900;   // NOAA marks missing values as -999

export async function readFeeds({headers,old={},base=LIVE,tries=2,pause=1500,limit=15000}={}){
  const now=Date.now(),errors=[],gauges={};
  async function get(url){
    let err;
    for(let i=0;i<tries;i++){
      const c=new AbortController(),t=setTimeout(()=>c.abort(),limit);
      try{const r=await fetch(url,{headers,signal:c.signal});if(!r.ok)throw new Error(`HTTP ${r.status}`);return await r.json()}
      catch(e){err=e;if(i<tries-1)await new Promise(r=>setTimeout(r,pause))}
      finally{clearTimeout(t)}
    }
    throw err;
  }
  const attempt=async(name,fn,last)=>{try{return await fn()}catch(e){errors.push(`${name}: ${e.message}`);return last}};
  const rivers=Object.entries(GAUGES).map(async([id,site])=>{
    const last=old.gauges?.[id]||{};
    const [observed,forecast]=await Promise.all([
      attempt(`USGS ${id}`,async()=>{
        const j=await get(`${base.usgs}/collections/continuous/items?f=json&monitoring_location_id=USGS-${site}&parameter_code=00065&time=${iso(now-36*36e5)}/${iso(now+36e5)}&properties=time,value&skipGeometry=true&limit=500`);
        const a=j.features.map(f=>[iso(f.properties.time),parseFloat(f.properties.value)]).filter(p=>real(p[1])).sort((x,y)=>x[0]<y[0]?-1:1);
        if(!a.length)throw new Error('no readings');return a;
      },last.observed||[]),
      attempt(`NOAA ${id}`,async()=>{
        const j=await get(`${base.noaa}/gauges/${id.toLowerCase()}/stageflow/forecast`);
        const points=(j.data||[]).map(p=>[iso(p.validTime),p.primary]).filter(p=>real(p[1]));
        if(!points.length)throw new Error('no forecast');return {issued:iso(j.issuedTime),points};
      },last.forecast||null)]);
    gauges[id]={observed,forecast};
  });
  const warnings=attempt('NWS alerts',async()=>{
    const seen=new Map(),zones=await Promise.all(['NJC027','NJZ008'].map(z=>get(`${base.nws}/alerts/active?zone=${z}`)));
    for(const z of zones)for(const f of z.features)if(/flood/i.test(f.properties.event))seen.set(f.properties.id||f.id,f.properties);
    const all=[...seen.values()];
    const items=all.map(p=>{
      const text=(p.description||'').trim(),gauge=Object.keys(PLACE).find(k=>PLACE[k].test(text))||null;
      return {event:p.event,gauge,issued:p.sent,ends:p.ends||null,nextBy:gauge?p.expires||null:null,headline:p.parameters?.NWSheadline?.[0]||p.headline||'',text};
    }).filter(x=>x.gauge||/watch|flash/i.test(x.event));
    const rank=x=>/^flash flood warning/i.test(x.event)?0:/major flooding/i.test(x.text)?1:x.gauge?2:3;
    return {checkedAt:iso(now),total:all.length,items:items.sort((a,b)=>rank(a)-rank(b))};
  },old.alerts||null);
  const [alerts]=await Promise.all([warnings,...rivers]);
  return {mode:'live',checkedAt:iso(now),errors,gauges,alerts};
}
