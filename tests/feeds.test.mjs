// Rain readings that can't be real never reach the page. A fast climb below a dam opens the dam section, and noise doesn't.
import test from 'node:test';
import assert from 'node:assert/strict';
import {RAIN_GAUGE,held,readWeather} from '../feeds.js';
import {DAMS} from '../gauges.js';
import {climbing} from '../status.js';
const real=globalThis.fetch,q=9e5,now=Math.floor(Date.now()/q)*q,z=t=>new Date(t).toISOString();
const serve=(rain,daily=[1,1,1,1])=>{globalThis.fetch=async u=>{
 const row=(id,time,value)=>({properties:{monitoring_location_id:'USGS-'+id,time,value:String(value)}});
 if(String(u).includes('/continuous/'))return Response.json({features:rain.map(([t,v])=>row(RAIN_GAUGE,z(t),v))});
 if(String(u).includes('/daily/'))return Response.json({features:daily.map((v,i)=>row(i,'2026-12-27',v))});
 return new Response('x',{status:503});
}};
const read=async()=>{try{return await readWeather({tries:1})}finally{globalThis.fetch=real}};
const total=w=>w.rain.hours.reduce((n,x)=>n+x[1],0);
test('an impossible rain reading is left out and reported',async()=>{
 serve([[now-3*q,.1],[now-2*q,.2],[now-q,1454.6]]);const w=await read();
 assert.ok(Math.abs(total(w)-.3)<.001);assert.equal(Date.parse(w.rain.last),now-2*q);assert.equal(w.rain.count,2);assert.deepEqual([Date.parse(w.rain.bad[0]),w.rain.bad[1]],[now-q,1454.6]);
});
test('heavy but possible rain still counts',async()=>{serve([[now-2*q,1.9],[now-q,2.4]]);const w=await read();assert.ok(Math.abs(total(w)-4.3)<.001);assert.equal(w.rain.bad,null)});
test('a gauge with only impossible readings has no rain, not zero rain',async()=>{serve([[now-q,1454.6]]);const w=await read();assert.equal(w.rain,null);assert.ok(w.errors.some(e=>e.startsWith('rain')))});
test('an impossible day upstream is left out of the average',async()=>{serve([[now-q,0]],[1,1,1,1,1454.6]);const w=await read();assert.deepEqual([w.upstream.n,w.upstream.avg,w.upstream.max],[4,1,1])});

// Flow every `step` minutes for five hours, from a function of the hours before the last reading.
const flow=(f,step=15)=>Array.from({length:300/step+1},(_,i)=>{const h=-5+i*step/60;return [z(now+h*36e5),f(h)]});
const fast=(id,a,at=now)=>climbing({[id]:{last:a.at(-1)?.[0],held:held(a)}},at).map(x=>x.id).join();
test('a steady climb past the limit counts as fast at each dam',()=>{
 for(const id in DAMS){const up=DAMS[id].fast;
  assert.equal(fast(id,flow(h=>400+(h+5)*up/2)),id);assert.equal(fast(id,flow(h=>400+(h+5)*up/4)),'','a slow climb');
  assert.equal(fast(id,flow(h=>400-(h+5)*20)),'','falling');
 }
 const [x]=climbing({DAM:{last:z(now),held:held(flow(h=>h<-2?300:900))}},now);assert.deepEqual([x.name,x.from,x.to,x.t],['Charlotteburg Dam',300,900,now]);
});
test('a climb has to hold for half an hour',()=>{
 assert.equal(fast('DAM',flow(h=>h<0?300:2000)),'','one bad reading');assert.equal(fast('DAM',flow(h=>h<-.25?300:900)),'');assert.equal(fast('DAM',flow(h=>h<-.5?300:900)),'DAM');
 assert.equal(fast('RAM',flow(h=>h<-.3?250:1700,5)),'','a short pulse below Pompton Lakes Dam');assert.equal(fast('RAM',flow(h=>h<-.5?250:1700,5)),'RAM');
});
test('a big river needs a big change',()=>{assert.equal(fast('RAM',flow(h=>h<-1?6000:7100)),'','up 18%');assert.equal(fast('RAM',flow(h=>h<-1?4000:5100)),'RAM')});
test('gaps and old readings never count as a climb',()=>{
 const up=flow(h=>h<-1?300:900);assert.equal(fast('DAM',up,now+2.9*36e5),'DAM');assert.equal(fast('DAM',up,now+3.1*36e5),'');
 assert.deepEqual(held(up.filter(p=>Date.parse(p[0])>now-2*36e5)),[],'nothing three hours before');assert.deepEqual(held(up.filter(p=>Date.parse(p[0])===now||Date.parse(p[0])<now-1.6*36e5)),[],'nothing half an hour before');
 assert.deepEqual(held([]),[]);assert.deepEqual(climbing(null),[]);assert.deepEqual(climbing({DAM:null,RAM:{last:z(now),now:900}},now),[],'a copy saved before this was added');
});
