// Rain readings that can't be real never reach the page.
import test from 'node:test';
import assert from 'node:assert/strict';
import {RAIN_GAUGE,readWeather} from '../feeds.js';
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
