// Checks the December 2023 comparison: the stored readings, and how that flood is lined up with the one happening now.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DAMS,GAUGES} from '../gauges.js';
import {PAST,SEED,against,begin,highest,shown,track} from '../history.js';
import {build} from '../status.js';

const flood=JSON.parse(readFileSync(new URL('./flood-dec-25.json',import.meta.url))),NOW=Date.parse(flood.checkedAt),H=36e5,copy=()=>structuredClone(flood);
const iso=t=>new Date(t).toISOString().replace('.000Z','Z');
// The same readings, moved later, as they'd look once the page's 72 hours no longer reach back to the start.
const later=h=>{const d=copy();for(const g of Object.values(d.gauges))g.observed=g.observed.filter(p=>Date.parse(p[0])>NOW-(72-h)*H);return d};

test('the stored 2023 levels are whole, and peak where USGS and the weather service say',()=>{
 for(const [id,lv,at] of [['PPPN4',21.21,'2023-12-19T00:45:00Z'],['SIGN4',12.43,'2023-12-20T07:00:00Z'],['PINN4',21.52,'2023-12-20T05:45:00Z'],['LTFN4',10.29,'2023-12-20T10:15:00Z']]){
  const a=PAST.levels[id];assert.equal(a.length,250);assert.ok(a.every((p,i)=>p[1]>3.8&&p[1]<=lv&&(!i||p[0]-a[i-1][0]===H&&Math.abs(p[1]-a[i-1][1])<2)),id);
  assert.deepEqual(PAST.peak[id],[Date.parse(at),lv]);assert.ok(Math.max(...a.map(p=>p[1]))>lv-.06);
 }
});
test('the 2023 flood starts at the first Pompton reading at flood stage',()=>{const a=PAST.levels.PPPN4,i=a.findIndex(p=>p[1]>=GAUGES.PPPN4.st.minor);assert.equal(a[i][0],PAST.start)});
test('the 2023 rain adds up to the station\'s daily totals, 0.88 and 3.76 in',()=>assert.equal(PAST.rain.reduce((n,p)=>n+p[1],0).toFixed(2),'4.64'));
test('this flood starts at 2:30 PM on Dec 24, found in the readings or remembered',()=>{
 for(const old of [null,SEED])assert.equal(track(flood.gauges,old,NOW).since,'2026-12-24T19:30:00Z');
 assert.deepEqual(track(flood.gauges,null,NOW).high.PPPN4,['2026-12-25T10:45:00Z',19.01]);
});
test('the start and the highest levels are remembered after the readings move past them',()=>{
 const first=track(flood.gauges,null,NOW),d=later(71),now=track(d.gauges,first,NOW+71*H);
 assert.equal(track(d.gauges,null,NOW),null,'nothing to find without the memory');
 assert.equal(now.since,first.since);assert.deepEqual(now.high.PPPN4,first.high.PPPN4);
});
test('a corrected reading replaces the remembered level',()=>{const old={since:SEED.since,high:{PPPN4:['2026-12-25T10:45:00Z',24]}};assert.equal(track(flood.gauges,old,NOW).high.PPPN4[1],19.01)});
test('a flood is forgotten after 10 days, and one bad reading can\'t start one',()=>{
 const d=copy(),o=d.gauges.PPPN4.observed;for(const p of o)p[1]=9.3;assert.equal(track(d.gauges,SEED,Date.parse(SEED.since)+241*H),null);
 o[100][1]=17;assert.equal(track(d.gauges,null,NOW),null);o[101][1]=17;assert.equal(track(d.gauges,null,NOW).since,o[100][0]);
});
test('before a flood it lines up on the forecast, and with no flood ahead on nothing',()=>{
 const d=copy(),g=d.gauges.PPPN4;for(const p of g.observed)p[1]=9.3;
 g.forecast.points=[[iso(NOW+6*H),12],[iso(NOW+12*H),18]];const s=begin(null,build(d,NOW));assert.equal(s.ahead,true);assert.equal(s.t,NOW+10*H);
 g.forecast.points=[[iso(NOW+6*H),9.3]];assert.equal(begin(null,build(d,NOW)),null);
});
test('the highest level is the forecast only when that beats what was measured',()=>{
 const M=build(copy(),NOW),t=track(flood.gauges,null,NOW);
 assert.equal(highest(M.PPPN4,t).tag,'Observed');assert.equal(highest(M.PINN4,t).tag,'Forecast');assert.equal(highest(M.PINN4,t).v,21.1);
 const d=copy();d.gauges.SIGN4={observed:[],forecast:null};assert.equal(highest(build(d,NOW).SIGN4,track(d.gauges,null,NOW)),null);
});
test('differences read plainly',()=>{assert.equal(shown({v:11.65,tag:'Observed'}),'11.65');assert.equal(shown({v:21.4,tag:'Forecast'}),'21.4');assert.equal(against(11.65,12.43),'0.8 ft lower');assert.equal(against(19.01,21.21),'2.2 ft lower');assert.equal(against(22,21.21),'0.8 ft higher');assert.equal(against(21.5,21.52),'About the same')});

test('a gauge added during a flood takes its highest level from the readings, and keeps the others\' memory',()=>{
 const old={since:'2026-12-24T19:30:00Z',high:{PPPN4:['2026-12-25T10:45:00Z',19.01]}},now=track(flood.gauges,old,NOW);
 assert.equal(now.since,old.since);assert.deepEqual(now.high.LTFN4,['2026-12-25T16:00:00Z',7.93]);
});

test('the highest flow below each dam is remembered after it leaves the 72 hours of readings',()=>{
 const at=h=>new Date(Date.parse(SEED.since)+h*H).toISOString().slice(0,19)+'Z',now=NOW,run=(old,dam)=>track(flood.gauges,old,now,dam&&{DAM:dam}).high.DAM;
 assert.deepEqual(run(SEED,{from:at(20),high:[at(20),900]}),SEED.high.DAM);
 assert.deepEqual(run({since:SEED.since,high:{}},{from:at(20),high:[at(20),900]}),SEED.high.DAM,'a copy saved before this gauge was added');
 assert.deepEqual(run(SEED,{from:at(20),high:[at(40),2100]}),[at(40),2100]);
 assert.deepEqual(run(SEED,{from:at(-30),high:[at(2),1690]}),[at(2),1690],'a corrected reading replaces the remembered one');
 assert.deepEqual(run(SEED,null),SEED.high.DAM);
 const other={since:at(5),high:{}};assert.equal(track(flood.gauges,other,now,null).high.DAM,undefined,'another flood never borrows this one');
 assert.equal(track(flood.gauges,other,now,{DAM:{from:at(-40),high:[at(-30),5000]}}).high.DAM,undefined,'nor flow from days before it');
 const all=track(flood.gauges,SEED,now,{RAM:{from:at(20),high:[at(30),6100]},WAN:null}).high;assert.deepEqual([all.DAM,all.RAM,all.WAN],[SEED.high.DAM,[at(30),6100],SEED.high.WAN]);
 for(const id in DAMS)assert.ok(PAST.flow[id][1]<PAST.flow.pompton[1]);
});
