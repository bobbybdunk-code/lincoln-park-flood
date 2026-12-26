// Checks the December 2023 comparison: the stored readings, and how that flood is lined up with the one happening now.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GAUGES} from '../gauges.js';
import {PAST,SEED,against,begin,highest,shown,track} from '../history.js';
import {blip,build,upcoming} from '../status.js';

const flood=JSON.parse(readFileSync(new URL('./flood-dec-25.json',import.meta.url))),NOW=Date.parse(flood.checkedAt),H=36e5,copy=()=>structuredClone(flood);
const iso=t=>new Date(t).toISOString().replace('.000Z','Z');
// The same readings, moved later, as they'd look once the page's 72 hours no longer reach back to the start.
const later=h=>{const d=copy();for(const g of Object.values(d.gauges))g.observed=g.observed.filter(p=>Date.parse(p[0])>NOW-(72-h)*H);return d};

test('the stored 2023 levels are whole, and peak where USGS and the weather service say',()=>{
 for(const [id,lv,at] of [['PPPN4',21.21,'2023-12-19T00:45:00Z'],['SIGN4',12.43,'2023-12-20T07:00:00Z'],['PINN4',21.52,'2023-12-20T05:45:00Z']]){
  const a=PAST.levels[id];assert.equal(a.length,250);assert.ok(a.every((p,i)=>p[1]>5&&p[1]<=lv&&(!i||p[0]-a[i-1][0]===H&&Math.abs(p[1]-a[i-1][1])<2)),id);
  assert.deepEqual(PAST.peak[id],[Date.parse(at),lv]);assert.ok(Math.max(...a.map(p=>p[1]))>lv-.02);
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
test('a falling river isn\'t given a new peak by a forecast point just above it',()=>{
 const d=copy(),g=d.gauges.PPPN4,o=g.observed;for(let i=0;i<12;i++)o.at(-1-i)[1]=+(15.55+.05*i).toFixed(2);
 g.forecast.points=[[iso(NOW+2*H),15.6],[iso(NOW+8*H),15]];let M=build(d,NOW);assert.ok(blip(M.PPPN4));assert.ok(!upcoming(M,[],null,NOW).some(x=>/Pompton/.test(x.what)));
 g.forecast.points[0][1]=16.2;M=build(d,NOW);assert.ok(!blip(M.PPPN4));assert.ok(upcoming(M,[],null,NOW).some(x=>/Pompton.*16\.2/.test(x.what)));
});
