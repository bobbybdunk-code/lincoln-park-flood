// Checks the rules in status.js, outlook.js and feeds.js against a saved copy of the Dec 25, 2026 flood.
// Run with: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GAUGES} from '../gauges.js';
import {ROADS,TOWN} from '../roads.js';
import {readFeeds,said} from '../feeds.js';
import {CAMS,asOf} from '../cameras.js';
import {active,blind,build,cat,gaps,jumpNote,jumps,listedAs,notices,ours,overall,reopened,roadRows,settle,upcoming} from '../status.js';

const flood=JSON.parse(readFileSync(new URL('./flood-dec-25.json',import.meta.url)));
const NOW=Date.parse(flood.checkedAt),copy=()=>structuredClone(flood),H=36e5;
const LOW={PPPN4:9.3,SIGN4:3.6,PINN4:14.2,LTFN4:3.5};
const quiet=()=>{const d=copy();for(const id in LOW){d.gauges[id].observed.forEach(p=>p[1]=LOW[id]);d.gauges[id].forecast.points.forEach(p=>p[1]=LOW[id])}d.alerts.items=[];return d};
const see=(d,now=NOW)=>{const M=build(d,now);return{M,o:overall(d,M,now),miss:gaps(d,M,now),rows:roadRows(M,now)}};

test('gauge IDs and official stages are unchanged',()=>{
 assert.deepEqual(Object.fromEntries(Object.entries(GAUGES).map(([k,g])=>[k,[g.usgs,...Object.values(g.st)]])),{PPPN4:['01388500',13,16,18,19],SIGN4:['01389010',7,8.5,10,12],PINN4:['01381900',18,19,20,21],LTFN4:['01389500',6.5,7,8,9]});
 assert.equal(ROADS.length,19);
});
test('a level is in a category from its exact stage',()=>{const g=GAUGES.PPPN4;assert.equal(cat(g,12.99),'none');assert.equal(cat(g,13),'action');assert.equal(cat(g,16),'minor');assert.equal(cat(g,18),'moderate');assert.equal(cat(g,19),'major')});
test('the Dec 25 flood is red and names both rivers',()=>{const {o,miss}=see(copy());assert.equal(o.tone,'red');assert.equal(o.label,'Flood warning in effect');assert.match(o.head,/Major flooding forecast on the Passaic, moderate now on the Pompton/);assert.deepEqual(miss,[])});
test('green needs every feed present and current',()=>{assert.equal(see(quiet()).o.tone,'green')});
test('any missing feed turns green into gray',()=>{
 for(const id in LOW){const d=quiet();d.gauges[id].observed=[];assert.equal(see(d).o.tone,'gray',id+' level')}
 for(const id in LOW){const d=quiet();d.gauges[id].forecast=null;assert.equal(see(d).o.tone,'gray',id+' forecast')}
 const d=quiet();d.alerts=null;assert.equal(see(d).o.tone,'gray','warnings');
 assert.equal(see({gauges:{}}).o.tone,'gray','everything');
});
test('old data turns green into gray',()=>{assert.equal(see(quiet(),NOW+2*H).o.tone,'gray');const d=quiet();d.gauges.PPPN4.forecast.issued=new Date(NOW-31*H).toISOString();assert.equal(see(d).o.tone,'gray')});
test('only an official warning says "Flood warning in effect"',()=>{const d=copy();d.alerts.items=[];const {o}=see(d);assert.equal(o.tone,'red');assert.equal(o.label,'Serious flooding')});
test('a watch is yellow, a warning is red, and an ended one is ignored',()=>{
 const make=(event,ends)=>{const d=quiet();d.alerts.items=[{event,gauge:null,issued:new Date(NOW-H).toISOString(),ends:new Date(ends).toISOString(),text:''}];return d};
 assert.equal(see(make('Flood Watch',NOW+H)).o.tone,'yellow');assert.equal(see(make('Flash Flood Warning',NOW+H)).o.tone,'red');
 assert.equal(active(make('Flood Warning',NOW-H),NOW).length,0);
});
test('a river above its forecast peak and rising is never called past its peak',()=>{const d=copy(),o=d.gauges.PPPN4.observed;for(let i=0;i<10;i++)o.at(-1-i)[1]=+(18.7-.03*i).toFixed(2);assert.match(see(d).o.sub,/above its 18\.6 ft forecast peak and still rising/)});
test('road rows: reached, expected, missing and not forecast stay apart',()=>{
 const {rows}=see(copy());assert.ok(rows.some(r=>r.k===0&&/Two Bridges/.test(r.name)));assert.ok(rows.some(r=>r.k===1&&/Portions of Lincoln Park/.test(r.name)));
 const d=quiet();for(const id in LOW)d.gauges[id].forecast=null;const s=see(d);
 assert.ok(s.rows.every(r=>r.k===2&&r.t==='No forecast'));assert.equal(blind(s.M).length,4);
});
test('a road stays listed for two days after the river drops below its level',()=>{const d=copy(),o=d.gauges.PPPN4.observed;for(let i=0;i<4;i++)o.at(-1-i)[1]=18.44;d.gauges.PPPN4.forecast.points.forEach(p=>p[1]=17.3);const x=see(d).rows.find(r=>/^Route 23, north/.test(r.name));assert.equal(x.k,0);assert.match(x.t,/^Reached, then fell below/);assert.match(x.note,/can still be flooded or closed/)});
test('what\'s next is in time order and never in the past',()=>{const {M,rows}=see(copy()),l=upcoming(M,rows,null,NOW);assert.ok(l.length>=3);l.forEach((x,i)=>{assert.ok(x.t>NOW);if(i)assert.ok(x.t>=l[i-1].t)})});
test('bad values are dropped',()=>{const d=quiet();d.gauges.PPPN4.observed.push(['2026-12-25T16:30:00Z',-999999],['bad',5]);assert.equal(build(d,NOW).PPPN4.now[1],9.3)});

test('each warning goes to the river in its own WHERE line',async()=>{
 const pre='...The Flood Warning continues for the following rivers in New Jersey...\n\nPassaic River at Pine Brook, Passaic River above Singac, Pompton River at Pompton Plains.\n\n';
 const say=(where,what)=>`${pre}* WHAT...${what}\n\n* WHERE...${where}.\n\n* WHEN...Until further notice.`,f=(id,event,description,VTEC=[])=>({properties:{id,event,description,sent:flood.checkedAt,parameters:{VTEC}}});
 const features=[f('1','Flood Warning',say('Passaic River at Pine Brook','Moderate flooding is occurring and major flooding is forecast.')),f('2','Flood Warning',say('Passaic River above Singac','Minor flooding is occurring.')),f('3','Flood Warning',say('Passaic River near Chatham','Minor flooding is occurring.')),
  f('4','Flood Advisory',say('Morris','Urban and small stream flooding.'),['/O.NEW.KPHI.FA.Y.0012.261225T2000Z-261226T0200Z/']),f('5','Winter Storm Warning','Snow')];
 const real=globalThis.fetch;globalThis.fetch=async u=>({ok:true,json:async()=>/alerts/.test(u)?{features}:{features:[],data:[]}});
 try{const {alerts}=await readFeeds({tries:1});assert.deepEqual(alerts.items.map(x=>[x.event,x.gauge]),[['Flood Warning','PINN4'],['Flood Warning','SIGN4'],['Flood Advisory',null]]);assert.equal(alerts.total,4);assert.equal(said(alerts.items[0].text,'WHERE'),'Passaic River at Pine Brook.')}finally{globalThis.fetch=real}
});

// The Pine Brook gauge on Dec 25, 2026: a steady rise, a 0.50 ft drop in 15 minutes, then the same steady rise.
const Q=9e5,series=a=>a.map((v,i)=>[NOW-(a.length-1-i)*Q,v]),RISE=[21.38,21.4,21.42,21.44,21.45,21.47,21.48,21.49,21.51,21.52];
const withPine=a=>{const d=copy();d.gauges.PINN4.observed=series(a).map(([t,v])=>[new Date(t).toISOString(),v]);return build(d,NOW).PINN4};
test('a sudden drop is flagged at once and left out of the trend',()=>{
 for(const tail of [[21.02],[21.02,21.03,21.05]]){const g=withPine([...RISE,...tail]);assert.equal(g.jumps.length,1);assert.ok(Math.abs(g.jumps[0].s+.5)<.001);assert.equal(g.trend,'rising');assert.ok(g.rate<.1);assert.match(jumpNote(g.jumps),/^Sudden 0\.50 ft drop/)}
});
test('a fast real rise is never flagged or slowed down',()=>{
 const start=withPine([15,15.02,15.04,15.06,15.08,15.4]);assert.equal(start.jumps.length,0);assert.ok(start.rate>.3);
 assert.equal(withPine([12,12.1,12.25,12.6,12.99,13.39,13.77,14.12]).jumps.length,0);
 for(const id in flood.gauges)assert.equal(jumps(build(flood,NOW)[id].o).length,0,id);
});
test('one bad reading that comes straight back gets no note',()=>{const g=withPine([...RISE,19,21.55,21.57,21.58]);assert.equal(jumpNote(g.jumps),'');assert.equal(g.trend,'rising')});
// The 9:29 AM Dec 26, 2026 forecasts: Pine Brook ends at its highest point, and the Pompton falls, then climbs again.
const ends=()=>{const d=copy(),z=i=>new Date(NOW+(i+1)*6*H).toISOString(),set=(id,now,a)=>{d.gauges[id].observed.forEach(p=>p[1]=now);d.gauges[id].forecast.points=a.map((v,i)=>[z(i),v])};
 set('PINN4',21.16,[21.2,21.2,21.2,21.2,21.2,21.1,21,21,21.1,21.3,21.4,21.5]);set('PPPN4',16.44,[16,15.3,14.8,13.7,13.2,12.6,12.2,12,12.4,13.5,14.6,15.3]);set('SIGN4',11.53,[11.5,11.5,11.4,11.4,11.3,11.2,11.1,11.1,11,11,11,11]);return d};
test('a forecast that ends while still rising is never called a peak',()=>{
 const{M,o,rows}=see(ends()),next=upcoming(M,rows,null,NOW),pine=next.find(x=>/Pine Brook/.test(x.what));
 assert.equal(M.PINN4.open,true);assert.equal(M.SIGN4.open,false);assert.match(pine.what,/near 21\.5 ft and still rising/);assert.match(pine.note,/peak isn't known yet/);
 assert.doesNotMatch(o.sub,/keeps rising until/);assert.match(o.sub,/still be rising .+ when its forecast ends/);
});
test('a second rise is flagged while the river is still falling',()=>{
 const{M,o,rows}=see(ends()),a=M.PPPN4.again;assert.equal(a.from[1],12);assert.equal(a.to[1],15.3);assert.equal(a.open,true);assert.match(o.sub,/The Pompton is \w+ now, but it's forecast to rise again/);
 assert.ok(upcoming(M,rows,null,NOW).some(x=>/Pompton Plains back up near 15\.3 ft and still rising/.test(x.what)));assert.equal(M.SIGN4.again,null);assert.equal(M.PINN4.again,null);
});
test('a forecast that peaks and then falls keeps its peak wording',()=>{const d=ends();d.gauges.PINN4.forecast.points.at(-1)[1]=21.2;const{M,rows}=see(d);assert.equal(M.PINN4.open,false);assert.match(upcoming(M,rows,null,NOW).find(x=>/Pine Brook/.test(x.what)).what,/peaks near 21\.4 ft/)});

// The Pompton at 6:07 PM on Dec 26, 2026: falling, at 15.47 ft, and the forecast had it falling to 15.6 ft at 7 PM.
const falling=(next=15.6,was=16.2)=>{
 const d=copy(),g=d.gauges.PPPN4,iso=t=>new Date(t).toISOString().replace('.000Z','Z');
 g.observed=Array.from({length:97},(_,i)=>{const h=(96-i)/4;return [iso(NOW-h*H),+(h<4?15.47+(was-15.47)*h/4:was+.2*(h-4)).toFixed(2)]});
 g.forecast={issued:iso(NOW-4*H),points:[[iso(NOW+H),next],[iso(NOW+7*H),15],[iso(NOW+13*H),14.3]]};return d;
};
const pompton=d=>{const{M,o,rows}=see(d);return{g:M.PPPN4,sub:o.sub,list:upcoming(M,rows,null,NOW).filter(x=>/Pompton River/.test(x.what))}};
test('a river falling faster than forecast isn\'t given a new peak anywhere',()=>{const{g,sub,list}=pompton(falling());assert.equal(g.passed,true);assert.match(sub,/The Pompton is falling/);assert.doesNotMatch(sub,/The Pompton is forecast to peak/);assert.deepEqual(list,[])});
test('a falling river with a real rise ahead still shows it',()=>{const{g,sub,list}=pompton(falling(17));assert.equal(g.passed,false);assert.match(sub,/The Pompton is forecast to peak/);assert.match(list[0].what,/peaks near 17\.0 ft/)});
test('a forecast that dipped and turned up again is a real rise',()=>{const d=falling();d.gauges.PPPN4.forecast.points.unshift([new Date(NOW-H).toISOString(),15.2]);const{g,list}=pompton(d);assert.equal(g.passed,false);assert.equal(list.length,1)});

// Little Falls is downstream of Lincoln Park, and its warning is listed only under Passaic County.
test('Passaic County adds only warnings for the gauges on this page',async()=>{
 const say=where=>`* WHAT...Major flooding is occurring.\n\n* WHERE...${where}.\n\n* WHEN...Until further notice.`,f=(id,event,where)=>({properties:{id,event,description:say(where),sent:flood.checkedAt,parameters:{VTEC:event==='Flood Watch'?['/O.CON.KOKX.FA.A.0012.261228T0600Z-261229T1200Z/']:[]}}});
 const near=[f('1','Flood Warning','Passaic River above Singac'),f('2','Flood Warning','Passaic River at Chatham'),f('3','Flood Watch','Portions of Delaware, including the following areas, Morris')];
 const far=[near[0],f('4','Flood Warning','Passaic River at Little Falls'),f('5','Flood Warning','Ramapo River near Mahwah'),f('6','Flood Watch','Portions of southern Connecticut'),f('7','Flash Flood Warning','Paterson')];
 const real=globalThis.fetch;globalThis.fetch=async u=>({ok:true,json:async()=>/NJC031/.test(u)?{features:far}:/alerts/.test(u)?{features:near}:{features:[],data:[]}});
 try{const {alerts}=await readFeeds({tries:1});assert.deepEqual(alerts.items.map(x=>[x.event,x.gauge]).sort(),[['Flood Warning','LTFN4'],['Flood Warning','SIGN4'],['Flood Watch',null]].sort());assert.equal(alerts.total,4);assert.ok(alerts.items.every(x=>!('far' in x)))}finally{globalThis.fetch=real}
});
const levels=(...a)=>{const d=quiet();Object.keys(LOW).forEach((id,i)=>{d.gauges[id].observed.forEach(p=>p[1]=a[i]);d.gauges[id].forecast.points.forEach(p=>p[1]=a[i])});return d};
test('the status names Little Falls only when no closer Passaic gauge is at that level',()=>{
 assert.equal(see(levels(13.7,11.4,20.5,9.5)).o.head,'Major flooding now on the Passaic at Little Falls');
 assert.equal(see(levels(16.5,12.1,20.5,9.5)).o.head,'Major flooding now on the Passaic, minor on the Pompton');
 assert.equal(see(levels(9.3,3.6,14.2,7.2)).o.tone,'orange');
});
test('a gauge that stops reporting is named, and never counts as no risk',()=>{const d=quiet();d.gauges.LTFN4.observed=[];const s=see(d);assert.equal(s.o.tone,'gray');assert.match(s.o.sub,/missing a current reading at Little Falls\. That doesn't mean there is no risk/)});
test('minor flooding in Lincoln Park gives way to the widespread row from 9 ft, but only once that level is reached',()=>{
 const has=(d,re)=>see(d).rows.some(r=>r.id==='LTFN4'&&re.test(r.what)&&r.k===0);
 assert.ok(has(levels(9.3,3.6,14.2,7.2),/^Minor flooding begins/));assert.ok(!has(levels(9.3,3.6,14.2,7.2),/widespread flooding and many/));
 const d=levels(13.7,11.4,20.5,9.5);assert.ok(!has(d,/^Minor flooding begins/));assert.ok(has(d,/widespread flooding and many/));
 for(let i=0;i<4;i++)d.gauges.LTFN4.observed.at(-1-i)[1]=8.8;
 // Forecast to climb back to 9 ft: both lines show, one reached and one expected.
 assert.ok(has(d,/^Minor flooding begins/));assert.ok(see(d).rows.some(r=>r.k===1&&/widespread flooding and many/.test(r.what)));
 d.gauges.LTFN4.forecast.points.forEach(p=>p[1]=8.5);assert.ok(!has(d,/^Minor flooding begins/));assert.ok(has(d,/widespread flooding and many/));
});
test('every gauge camera is one of the cameras on the map',()=>{for(const g of Object.values(GAUGES))if(g.cam)assert.ok(CAMS.some(c=>c.id===g.cam),g.at);assert.equal(GAUGES.PINN4.cam,undefined)});
test('the gauges show in the chosen order, and the chart buttons match',()=>{
 const order=['PPPN4','LTFN4','PINN4','SIGN4'],html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.deepEqual(Object.keys(GAUGES),order);assert.deepEqual([...html.matchAll(/<button[^>]*data-view="(\w+)"/g)].map(m=>m[1]),['all',...order]);
});
// Dec 27, 2026, 1 PM: Little Falls peaked at 9.69 ft the night before. The 8 AM forecast starts at 9.4 ft, for 1 PM, and falls from there.
test('the first point of a falling forecast is never called the peak, before or after its time',()=>{
 const at=Date.parse('2026-12-27T18:00:00Z'),z=t=>new Date(t).toISOString(),lf=(issuedAt,obs,fc)=>build({gauges:{LTFN4:{observed:obs,forecast:{issued:z(issuedAt),points:fc.map((v,i)=>[z(at+i*6*36e5),v])}}}},at+24*6e4).LTFN4;
 const fall=Array.from({length:19},(_,i)=>[z(at-(18-i)*36e5),+(9.69-i*.015).toFixed(2)]),g=lf(at-5*36e5,fall,[9.4,9.2,9,8.8,9,9,9,9,9,9,9.1,9.1]);
 assert.equal(g.crest,null);assert.equal(g.pk[1],9.2);
 // Issued on the way up, the same first point is a real forecast peak, and stays one after its time.
 const rise=Array.from({length:19},(_,i)=>[z(at-(18-i)*36e5),+(8.3+i*.06).toFixed(2)]),r=lf(at-5*36e5,rise,[9.4,9.2,9,8.8]);
 assert.equal(r.crest[1],9.4);
});

// Official notices against the gauges.
const note=(road,status,t=NOW-H,source='Test police')=>({road,status,source,t,link:'',lines:[]});
const pickRow=(rows,name)=>rows.find(r=>r.name.startsWith(name));
const judge=(list,d=copy())=>{const {M,rows}=see(d);return settle(rows,list,M)};
test('with no official notices, the road list is the gauges\' alone',()=>{const {M,rows}=see(copy());assert.deepEqual(settle(rows,[],M).map(({said,lead,rule,again,...r})=>r),rows);assert.ok(settle(rows,[],M).every(r=>!r.rule&&!r.lead&&!r.said.length))});
test('an official closure decides for its road, whatever the gauge says',()=>{
 const n=note('Two Bridges Rd','Closed'),low=quiet();
 for(const d of [copy(),low]){const r=pickRow(judge([n],d),'Two Bridges Road');assert.equal(r.rule,'closed');assert.equal(r.lead,n)}
 assert.equal(judge([n]).filter(r=>r.said.length).length,1);
});
test('road names match however they are written, and only the same road',()=>{
 for(const x of ['Route 23','Rt. 23','NJ 23','State Route 23','Rte 23 North'])assert.equal(pickRow(judge([note(x,'Closed')]),'Route 23, north').rule,'closed',x);
 for(const x of ['Route 230','Bridges','Fairfield','Main Street'])assert.ok(!judge([note(x,'Closed')]).some(r=>r.rule),x);
 assert.ok(!judge([note('Fairfield Road','Closed')]).some(r=>r.name==='Fairfield'&&r.said.length));
 assert.equal(pickRow(judge([note('Route 46 West','Closed')]),'Route 46 East').said.length,0);
});
test('a notice for one road never speaks for a list of roads',()=>{
 for(const s of ['Closed','Reopened']){const r=pickRow(judge([note('Fairfield Road',s)]),'Fairfield Road');assert.equal(r.said.length,1);assert.equal(r.rule,'')}
});
test('the newest notice wins',()=>{
 const shut=note('Two Bridges Road','Closed',NOW-5*H),open=note('Two Bridges Road','Reopened',NOW-H);
 assert.equal(pickRow(judge([shut,open]),'Two Bridges').rule,'open');
 assert.equal(pickRow(judge([{...shut,t:NOW},open]),'Two Bridges').rule,'closed');
 assert.deepEqual(notices([shut,open]),[open]);
});
// Lines as the Census returned them on December 27, 2026, when a Lincoln Park closure also drew Montville's Two Bridges Road.
const flip=a=>a.map(l=>l.map(([x,y])=>[y,x])),west=l=>Math.min(...l.flat().map(p=>p[1])),from=(lines,source='Lincoln Park Police')=>ours({source,lines});
const MONTVILLE=[[-74.32197,40.91905],[-74.32605,40.91946],[-74.33039,40.92021],[-74.3329,40.92111],[-74.33518,40.92059],[-74.33818,40.92027],[-74.33964,40.92048],[-74.34077,40.92027],[-74.34277,40.92055]];
const FAIRFIELD=[[-74.27389,40.88998],[-74.27412,40.89067],[-74.27405,40.89156],[-74.27307,40.89492],[-74.27276,40.89644],[-74.2728,40.89725]];
const RIVER=[[-74.28769,40.90978],[-74.28643,40.90887],[-74.28563,40.90799],[-74.28414,40.90479],[-74.28368,40.9045],[-74.28232,40.90415],[-74.2816,40.90372],[-74.28041,40.90244],[-74.27911,40.8999],[-74.27789,40.89908]];
test('a Lincoln Park closure never marks another town\'s road of the same name',()=>{
 assert.deepEqual(from(flip([FAIRFIELD,MONTVILLE,RIVER])),flip([RIVER]));
 const park=[[-74.29237,40.92475],[-74.29993,40.92393],[-74.30297,40.9246],[-74.30221,40.92589]],pequannock=[[-74.29362,40.95634],[-74.29986,40.95608]];
 assert.deepEqual(from(flip([park,pequannock])),flip([park]));
});
test('a road that crosses the town line is cut there, and the rest stays whole',()=>{
 const pine=[[-74.27241,40.91454],[-74.28769,40.90978],[-74.30242,40.91633],[-74.3187,40.9189],[-74.32197,40.91905]],one=flip([[...pine,...MONTVILLE.slice(1)]]),cut=from(one);
 assert.equal(cut.length,1);assert.deepEqual(cut[0][0],one[0][0]);assert.ok(west(cut)>-74.3230&&west(cut)<-74.3205,west(cut));
});
test('a closure keeps every match when none of the road is in town, or when someone else announced it',()=>{
 const rt23=flip([[[-74.26981,40.93891],[-74.26922,40.93625],[-74.26796,40.92174]]]),all=flip([MONTVILLE,RIVER]);
 assert.deepEqual(from(rt23),rt23);
 for(const s of ['Montville Police','511NJ','Morris County'])assert.deepEqual(from(all,s),all,s);
 assert.deepEqual(from(all,'Borough of Lincoln Park'),flip([RIVER]));assert.deepEqual(ours({source:'Lincoln Park Police'}),[]);
 assert.ok(TOWN.length>50);
});
test('a road only counts as reopened when the notice plainly says so',()=>{
 for(const s of ['Open','Reopened','re-opened.','Fully open','Now open'])assert.ok(reopened({status:s}),s);
 for(const s of ['One lane open','Closed, may reopen at 5','Not open','Open to local traffic only','Closed','Flooded',''])assert.ok(!reopened({status:s}),s);
 assert.equal(pickRow(judge([note('Two Bridges Road at Fairfield Road','Reopened')]),'Two Bridges').rule,'');
 assert.equal(pickRow(judge([note('Route 46 East','Reopened')]),'Route 46 in Wayne').rule,'');
});
test('a reopening gives way when the river comes back up to the road\'s level',()=>{
 const d=copy(),g=d.gauges.PINN4,last=Date.parse(g.observed.at(-1)[0]);
 g.observed=[18.2,18.6,19.3,18.7,18.8,19.2].map((v,i)=>[new Date(last-(5-i)*H).toISOString(),v]);
 const before=pickRow(judge([note('Two Bridges Road','Reopened',last-1.5*H)],d),'Two Bridges'),after=pickRow(judge([note('Two Bridges Road','Reopened',last+6e4)],d),'Two Bridges');
 assert.equal(before.k,0);assert.equal(before.rule,'');assert.equal(before.again,true);assert.equal(before.said.length,1);assert.equal(after.rule,'open');
});
test('a listed closure never reads like a confirmed one',()=>{
 const {rows}=see(copy());for(const r of rows)assert.doesNotMatch(listedAs(r),/^(Closed|Shut down|Impassable)/);
 assert.equal(listedAs({what:'Impassable; golf club floods'},' at 10 ft'),'Listed as impassable at 10 ft; golf club floods');assert.equal(listedAs({what:'Can flood'},' x'),'Can flood');
});

test('one falling Passaic gauge never hides a rise still forecast at another',()=>{
 const d=copy(),at=h=>new Date(NOW+h*H).toISOString(),set=(id,now,ahead)=>{d.gauges[id].observed=[-3,-2,-1,-.25].map((h,i)=>[at(h),now+.06*(3-i)]);d.gauges[id].forecast={issued:at(-1),points:ahead.map(([h,v])=>[at(h),v])}};
 set('SIGN4',11.33,[[4,11.1],[16,11],[34,11.3]]);set('PINN4',20.88,[[4,20.9],[16,21.1],[23,21.3],[34,21.2]]);set('LTFN4',9.38,[[4,9.3],[16,9.1],[34,9.1]]);
 const {o}=see(d);assert.doesNotMatch(o.sub,/Passaic[^.]* is falling/);assert.match(o.sub,/The Passaic is forecast to rise until/);
});

// The morning of Dec 30, 2026: the forecast peak was 7 AM, and the river was running a little below it.
const crested=(pine={})=>{
 const d=copy(),at=h=>new Date(NOW+h*H).toISOString(),set=(id,now,rate,ahead)=>{d.gauges[id].observed=[-15,-3,-2,-1,-.25].map((h,i)=>[at(h),i?+(now-rate*(4-i)).toFixed(2):now-.1]);d.gauges[id].forecast={issued:at(-14),points:[-9,-3,3,9,15].map((h,i)=>[at(h),ahead[i]])}};
 set('SIGN4',10.83,-.05,[11,11.1,11,10.9,10.8]);set('PINN4',pine.now??20.71,pine.rate??0,pine.ahead??[20.9,21,20.9,20.8,20.7]);set('LTFN4',8.91,-.03,[9,9,8.9,8.7,8.6]);
 return d;
};
test('a steady river below a forecast that has already peaked isn\'t called a rise',()=>{
 const {M,o}=see(crested());assert.equal(M.PINN4.passed,true);
 assert.match(o.sub,/The Passaic is steady, and its forecast peak was/);assert.doesNotMatch(o.sub,/Passaic[^.]*(rise|falling)/);
 assert.ok(!upcoming(M,[],null,NOW).some(x=>/Pine Brook|Singac/.test(x.what)));assert.equal(o.tone,'red');
});
test('a passed forecast peak never hides a rising river or a worse level still forecast',()=>{
 const up=see(crested({rate:.1}));assert.equal(up.M.PINN4.passed,false);assert.match(up.o.sub,/The Passaic keeps rising/);
 const worse=see(crested({ahead:[21,21.2,21.1,21,20.9]}));assert.equal(worse.M.PINN4.passed,false);assert.match(worse.o.sub,/The Passaic is forecast to rise until/);
 const again=see(crested({ahead:[20.9,21,20.6,20.8,20.95]}));assert.equal(again.M.PINN4.passed,false);assert.match(again.o.sub,/still be rising|forecast to rise/);
});

test('a camera photo\'s time never reads as current when it is old or unknown',()=>{
 assert.match(asOf(Date.now()-36e5),/^\*as of \d+(:\d\d)? [AP]M \w+$/);assert.match(asOf(Date.now()-3*36e5),/, an old photo$/);
 assert.equal(asOf(null),'*time not confirmed');assert.equal(asOf(undefined),'*checking the time');
});
test('a gauge whose closest camera is somewhere else says where',()=>{for(const g of Object.values(GAUGES)){const c=CAMS.find(c=>c.id===g.cam);if(c&&c.usgs!==g.usgs)assert.ok(g.camAt,g.at)}});
test('no two gauges show the same camera',()=>{const a=Object.values(GAUGES).map(g=>g.cam).filter(Boolean);assert.equal(new Set(a).size,a.length);assert.equal(GAUGES.SIGN4.cam,undefined)});
