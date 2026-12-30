// Rain totals, the three-day cards and the If/Then rows. outlook.js loads map.js, which reads the page address, so a stand-in is set first.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
globalThis.location={search:'',hash:''};
globalThis.matchMedia=()=>({matches:false,addEventListener(){}});globalThis.addEventListener=()=>{};
globalThis.document={querySelectorAll:()=>[],addEventListener(){},documentElement:{dataset:{}},body:{dataset:{}}};
const {days,fallen,flow,level,rainfall,whatIfs}=await import('../outlook.js');
const {build,roadRows}=await import('../status.js');
const {step}=await import('../map.js');
const H=36e5,NOW=Date.parse('2026-12-25T16:30:00Z'),z=t=>new Date(t).toISOString();
const flood=JSON.parse(readFileSync(new URL('./flood-dec-25.json',import.meta.url))),M=build(flood,NOW),rows=roadRows(M,NOW);
const W={rain:{last:z(NOW-H/2),count:288,hours:Array.from({length:73},(_,i)=>[z(Math.floor(NOW/H)*H-i*H),.1])},upstream:{at:z(NOW),n:9,avg:3.6,min:2.8,max:4.5},dams:{DAM:{last:z(NOW),now:1600,before:1400}},
 forecast:{updated:z(NOW-H),rain:[[z(NOW-3*H),6,.6],[z(NOW+3*H),24,.24],[z(NOW+27*H),57,0]],temp:[[z(NOW),24,40],[z(NOW+24*H),6,28],[z(NOW+30*H),60,41]],chance:[[z(NOW),84,60]],gust:[[z(NOW),84,22]]}};
test('rain fallen counts only the hours inside the window',()=>{assert.ok(Math.abs(fallen(W,NOW,6)-.6)<.06);assert.ok(Math.abs(fallen(W,NOW,24)-2.4)<.06);assert.equal(fallen({},NOW,6),null)});
test('old rain readings are missing, not zero',()=>{assert.equal(fallen(W,NOW+13*H,6),null);assert.equal(rainfall({forecast:null},NOW).next,null)});
test('forecast rain is split by time',()=>{assert.ok(Math.abs(rainfall(W,NOW).next-.54)<.01);const d=days({M,W,rows,now:NOW});assert.ok(Math.abs(d[0].rain-.51)<.01);assert.ok(Math.abs(d[1].rain-.03)<.01);assert.equal(d[1].lo,28);assert.equal(d[0].gust,22)});
test('no end time is given for rain that outlasts the window',()=>{const c=structuredClone(W);c.forecast.rain=[[z(NOW-H),50,0],[z(NOW+49*H),40,2]];const x=rainfall(c,NOW,72*H);assert.ok(x.starts>NOW+48*H);assert.equal(x.ends,null);const e=structuredClone(W);e.forecast.rain=[[z(NOW-H),46,0],[z(NOW+45*H),24,2]];assert.equal(rainfall(e,NOW,72*H).ends,null,'the forecast itself stops while it is raining');assert.ok(rainfall(W,NOW,72*H).ends>NOW)});
test('days show no data when the forecast stops early',()=>{const c=structuredClone(W);c.forecast.rain=c.forecast.rain.slice(0,2);const d=days({M,W:c,rows,now:NOW});assert.equal(d[2].rain,null);const B=build({gauges:{}},NOW);assert.ok(days({M:B,W:null,rows:roadRows(B,NOW),now:NOW}).every(x=>x.rivers.every(r=>r.v===null)&&x.rain===null))});
test('flow and level are each other\'s inverse',()=>{for(const v of [12,16.5,18.86,21])assert.ok(Math.abs(level(flow(v))-v)<.01)});
test('rough math is tagged Experimental, and rows without data are left out',()=>{const r=whatIfs({M,W,rows,now:NOW});assert.ok(r.filter(x=>/inch more|Newark/.test(x.c)).every(x=>x.x==='Experimental'));assert.equal(r.filter(x=>x.x==='Experimental').length,2);assert.equal(whatIfs({M,W:null,rows,now:NOW}).filter(x=>x.x==='Experimental').length,0)});
test('the flood map uses the step at or above the level, and none below action stage',()=>{assert.equal(step('PPPN4',12.9,13),null);const s=step('PPPN4',18.86,13);assert.ok(s.ft>=18.8);assert.equal(step('PPPN4',40,13).over,true);assert.equal(step('PPPN4',undefined,13),null)});
test('day three shows the part a river forecast covers and says where it stops',()=>{
 const f=structuredClone(flood);for(const id in f.gauges)f.gauges[id].forecast.points=Array.from({length:11},(_,i)=>[z(NOW+(i+1)*6*H),14+i/10]);
 const D=days({M:build(f,NOW),W,rows,now:NOW}),r=D[2].rivers[0];assert.equal(r.v,15);assert.equal(r.stop,NOW+66*H>=NOW+72*H-6*H?null:NOW+66*H);
 for(const id in f.gauges)f.gauges[id].forecast.points=f.gauges[id].forecast.points.slice(0,10);
 const s=days({M:build(f,NOW),W,rows,now:NOW})[2].rivers[0];assert.equal(s.stop,NOW+60*H);assert.equal(s.v,14.9);
 for(const id in f.gauges)f.gauges[id].forecast.points=f.gauges[id].forecast.points.slice(0,9);
 assert.equal(days({M:build(f,NOW),W,rows,now:NOW})[2].rivers[0].v,null);
});
test('a freeze that ends within the hour gives way to the next one',()=>{const c=structuredClone(W);c.forecast.temp=[[z(NOW-3*H),3.5,30],[z(NOW+.5*H),10,40],[z(NOW+10.5*H),8,29]];assert.ok(rainfall(c,NOW).cold[0]>NOW+10*H)});

test('a rain forecast that stops short of 72 hours still lists the rain, and says where it stops',async()=>{
 const {upcoming}=await import('../status.js');
 const W=(...rain)=>({forecast:{updated:z(NOW),rain:rain.map(([a,h,v])=>[z(NOW+a*H),h,v]),temp:[],chance:[],gust:[]}});
 const see=w=>{const r=rainfall(w,NOW,72*H);return [r.next,upcoming(M,rows,r,NOW).find(x=>x.what==='Rain starts')?.note]};
 const [a,ends]=see(W([0,30,0],[30,12,1],[42,18,0]));assert.equal(a,null);assert.match(ends,/^About 1\.0 in by /);
 const [b,open]=see(W([0,30,0],[30,24,2]));assert.equal(b,null);assert.match(open,/^About 2\.0 in by .*, when the rain forecast ends$/);
 const [c,full]=see(W([0,30,0],[30,42,2]));assert.equal(+c.toFixed(1),2);assert.match(full,/within 72 hours/);
 assert.equal(see({forecast:null})[1],undefined);
});
// Little Falls on the morning of Dec 27, 2026: over 9.5 ft overnight, now 9.46 ft and falling.
test('the next listed level is never one the river just dropped below',()=>{
 const d=structuredClone(flood),o=d.gauges.LTFN4.observed,set=(id,now,fc)=>{d.gauges[id].observed.forEach(p=>p[1]=now);d.gauges[id].forecast.points.forEach(p=>p[1]=fc)};
 set('PPPN4',9.3,9.3);set('SIGN4',11.4,11.4);set('PINN4',14.2,14.2);set('LTFN4',9.6,9);o.slice(-3).forEach(p=>p[1]=9.46);
 const m=build(d,NOW),r=whatIfs({M:m,W,rows:roadRows(m,NOW),now:NOW}).find(x=>/goes .+ higher/.test(x.c));
 assert.equal(r.c,'Passaic River at Little Falls goes 1.0 ft higher than it is now');assert.match(r.t,/10\.5 ft.*Willowbrook Mall/);
});
test('the freezing line is never called a Freeze Warning, which is an official alert this page would have to get from the National Weather Service',()=>{
 const js=readFileSync(new URL('../outlook.js',import.meta.url),'utf8'),line=js.match(/\$\('cold'\)\.innerHTML=`[^;]*`;/)[0];
 assert.match(line,/Freeze Alert/);assert.doesNotMatch(line,/Freeze Warning/i);assert.match(line,/tag\('Forecast'\)/);
});
