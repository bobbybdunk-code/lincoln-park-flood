// River flow and the upstream gauge: read in the same request as the levels, and never part of the flood status.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readFeeds} from '../feeds.js';
import {BROOK,GAUGES,UPRIVER} from '../gauges.js';
import {build,flowing,gaps,overall} from '../status.js';
const H=36e5,q=9e5,now=Math.floor(Date.now()/q)*q,z=t=>new Date(t).toISOString().replace('.000Z','Z'),real=globalThis.fetch,all={...GAUGES,...UPRIVER,...BROOK};
const series=f=>Array.from({length:29},(_,i)=>[now-(28-i)*q,f(-(28-i)/4)]);
const river=f=>({w:series(f)});
test('levels and flow come from one request and never mix',async()=>{
 const asked=[];
 globalThis.fetch=async u=>{u=String(u);asked.push(u);
  if(u.includes('/continuous/'))return Response.json({features:Object.values(all).flatMap(g=>[['00065',9.5],['00060',4000]].flatMap(([c,v])=>series(()=>v).map(([t,x])=>({properties:{monitoring_location_id:'USGS-'+g.usgs,parameter_code:c,time:z(t),value:String(x)}}))))});
  if(u.includes('/stageflow/'))return Response.json({issuedTime:z(now),data:[{validTime:z(now+6*H),primary:10}]});
  return Response.json({features:[]});
 };
 try{
  const d=await readFeeds({tries:1});
  assert.equal(asked.filter(u=>u.includes('usgs')).length,1);assert.ok(!asked.some(u=>/lnpn4/i.test(u)),'the brook has no forecast to ask for');assert.deepEqual(Object.keys(d.gauges).sort(),Object.keys(all).sort());assert.deepEqual(d.errors,[]);
  for(const g of Object.values(d.gauges)){assert.ok(g.observed.every(p=>p[1]===9.5));assert.ok(g.flow.length>=23&&g.flow.every(p=>p[1]===4000))}
 }finally{globalThis.fetch=real}
});
test('a failed request keeps the last saved flow, with its old time',async()=>{
 globalThis.fetch=async()=>new Response('x',{status:503});
 try{const flow=[[z(now-9*H),1234]],d=await readFeeds({tries:1,old:{gauges:{PPPN4:{observed:[[z(now-9*H),12]],flow}}}});assert.deepEqual(d.gauges.PPPN4.flow,flow);assert.deepEqual(d.gauges.LTFN4.flow,[])}finally{globalThis.fetch=real}
});
test('flow reads as rising, falling or steady over the last hour',()=>{
 const up=flowing(river(h=>4600+400*h));assert.deepEqual([up.v,Math.round(up.rate),up.trend],[4600,400,'rising']);
 assert.equal(flowing(river(h=>4600-400*h)).trend,'falling');assert.equal(flowing(river(h=>10100+100*h)).trend,'steady');
 assert.equal(flowing({w:[]}),null);assert.equal(flowing(undefined),null);
 assert.equal(flowing({w:[[now-3*H,4000],[now,4600]]}).trend,null,'no reading an hour ago, so no direction');
});
test('the upstream gauge never changes the flood status or hides missing data',()=>{
 const d=JSON.parse(readFileSync(new URL('./flood-dec-25.json',import.meta.url))),at=Date.parse(d.checkedAt),see=()=>{const M=build(d,at);return[Object.keys(M),overall(d,M,at),gaps(d,M,at)]},before=see();
 d.gauges.MAWN4={observed:d.gauges.PPPN4.observed.map(([t])=>[t,15.8]),flow:[],forecast:null};
 assert.deepEqual(see(),before);assert.equal(build(d,at,UPRIVER).MAWN4.nc,'major');
 for(const id in UPRIVER)assert.ok(!GAUGES[id]);
});
test('the brook shows a level, never a flood category or a change in status',()=>{
 const d=JSON.parse(readFileSync(new URL('./flood-dec-25.json',import.meta.url))),at=Date.parse(d.checkedAt),see=()=>{const M=build(d,at);return[Object.keys(M),overall(d,M,at),gaps(d,M,at)]},before=see();
 d.gauges.LNPN4={observed:d.gauges.PPPN4.observed.map(([t],i)=>[t,6+i*.05]),flow:[],forecast:null};
 const b=build(d,at,BROOK).LNPN4;assert.deepEqual(see(),before);assert.equal(b.trend,'rising');assert.equal(b.nc,'none');for(const id in BROOK)assert.ok(!GAUGES[id]&&!UPRIVER[id]);
});
test('an impossible brook reading is left out',async()=>{
 const f=(c,t,v)=>({properties:{monitoring_location_id:'USGS-01388700',parameter_code:c,time:z(t),value:String(v)}});
 globalThis.fetch=async u=>String(u).includes('/continuous/')?Response.json({features:[f('00065',now-q,6.9),f('00065',now,1454.6)]}):Response.json({features:[]});
 try{assert.deepEqual((await readFeeds({tries:1})).gauges.LNPN4.observed,[[z(now-q),6.9]])}finally{globalThis.fetch=real}
});
