// The simple view must say the same thing as the detailed one, and never make missing data or a falling river look like good news.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {build,peak,roadRows,settle} from '../status.js';
import {gauge as card,places,river,rivers} from '../simple.js';

const now=Date.parse('2026-12-29T20:00:00Z'),H=36e5,iso=h=>new Date(now+h*H).toISOString(),page=readFileSync(new URL('../index.html',import.meta.url),'utf8');
// A gauge that moved at `rate` feet an hour to reach `level`, with a forecast given as [hours ahead, level].
const gauge=(level,rate,ahead)=>({observed:Array.from({length:49},(_,i)=>[iso((i-48)/4-.25),level+rate*(i-48)/4]),flow:[],forecast:ahead&&{issued:iso(-2),points:ahead.map(([h,v])=>[iso(h),v])}});
const make=(o={})=>build({gauges:{PPPN4:gauge(15,-.1,[[4,14.7],[10,14.3],[16,13.7]]),SIGN4:gauge(10.9,0,[[4,10.8],[10,10.8],[16,10.7]]),PINN4:gauge(20.8,0,[[4,20.9],[10,21],[16,20.9]]),LTFN4:gauge(8.9,0,[[4,8.9],[10,9],[16,8.9]]),...o}},now);

test('today reads as it should: the Pompton close and falling, the Passaic flooding and forecast to get worse',()=>{
 const [p,q]=rivers(make(),now);
 assert.deepEqual([p.word,p.move,p.step,p.tone],['Close to flooding','falling',1,'yellow']);assert.match(p.next,/Roads can stay flooded/);
 assert.deepEqual([q.word,q.move,q.step,q.tone],['Moderate flooding','steady',3,'red']);assert.match(q.next,/^Major flooding is forecast by about 1 AM Wed\.$/);
});
test('a river shows its worst gauge, and one rising gauge is enough to call it rising',()=>{
 const q=rivers(make({SIGN4:gauge(7.5,-.2,[[4,7]]),LTFN4:gauge(6.6,.2,[[4,6.9],[10,6.8]])}),now)[1];
 assert.equal(q.word,'Moderate flooding');assert.equal(q.move,'rising');
});
test('missing or old readings never look safe',()=>{
 const none=rivers(make({PPPN4:{observed:[],flow:[]}}),now)[0];assert.equal(none.tone,'gray');assert.match(none.next,/doesn't mean there is no risk/);
 const old=make();const late=rivers(old,now+3*H);assert.ok(late.every(r=>r.tone==='gray'&&r.step===-1));
 const blind=rivers(make({PPPN4:gauge(11,0)}),now)[0];assert.match(blind.next,/no forecast right now.*doesn't mean/i);
});
test('a falling river is never called over',()=>{
 for(const r of rivers(make({PPPN4:gauge(12,-.2,[[4,11.5],[10,11]])}),now))assert.doesNotMatch(r.next,/all clear|is over|safe/i);
 assert.match(rivers(make({PPPN4:gauge(12,-.2,[[4,11.5],[10,11]])}),now)[0].next,/stay flooded/);
});
test('a quiet river says no flooding is forecast',()=>assert.equal(rivers(make({PPPN4:gauge(9,0,[[4,9],[10,9]])}),now)[0].next,'No flooding is forecast.'));
test('a river above its forecast says so first',()=>assert.match(rivers(make({PPPN4:gauge(17,.3,[[4,15.5],[10,15]])}),now)[0].next,/^It's rising faster than forecast/));
test('places in town come from the river levels, and an official notice takes a road off the list',()=>{
 const M=make(),two={road:'Two Bridges Road',status:'Closed along its entire length',source:'Lincoln Park Police',t:now,lines:[]},p=places(settle(roadRows(M,now),[two],M));
 assert.ok(places(settle(roadRows(M,now),[],M)).now.some(r=>/^Two Bridges/.test(r.name)),'listed as a risk until police announce it');
 assert.deepEqual(p.now.map(r=>r.name),['Lincoln Boulevard, Lincoln Park','Portions of Lincoln Park, and the Meadows Golf Club']);assert.deepEqual(p.later.map(r=>r.name),['Lincoln Park and Wayne']);
 const shut=settle(roadRows(M,now),[{road:'Lincoln Boulevard',status:'Closed',source:'Lincoln Park Police',t:now,lines:[]}],M);
 assert.ok(!places(shut).now.some(r=>/Boulevard/.test(r.name)));
});
test('an empty closure list is only believed once the list has loaded',()=>{
 const js=readFileSync(new URL('../simple.js',import.meta.url),'utf8');
 assert.match(js,/ready\?`<p><b>No official closures/);assert.match(js,/Closed roads couldn\\'t be loaded/);
});
test('the choice sits in the header, and phone numbers work before any script runs',()=>{
 const top=page.slice(page.indexOf('<header'),page.indexOf('</header>'));
 assert.match(top,/data-mode="detailed" aria-pressed="true">Detailed view<.*data-mode="simple" aria-pressed="false">Simplified view</);
 const simple=page.slice(page.indexOf('id="scall"'),page.indexOf('<div class="deck">'));
 for(const n of ['911','+19736945533','+19736940401'])assert.ok(simple.includes(`href="tel:${n}"`),n);
 const order=['<h2>River Detail</h2>','<h2>Closed Roads</h2>','<h2>Official Statements <small','<h2>Who to Call</h2>'].map(h=>page.indexOf(h));
 assert.ok(order[0]>0&&order.every((n,i)=>!i||n>order[i-1]),'the order of the simple view: rivers, closed roads, warnings, phone numbers');
 assert.ok(page.indexOf("dataset.mode='simple'")<page.indexOf('rel="stylesheet"'));
});
test('a river opens to the same numbers the detailed view uses, each with its source and time',()=>{
 const M=make(),t=card(M.LTFN4).replace(/<[^>]*>/g,' ').replace(/\s+/g,' ');
 for(const w of ['At Little Falls','8.90 ft','holding steady','Moderate flooding','Observed','USGS','9.0 ft','Major flooding','Forecast','National Weather Service, issued','Flooding starts at 7 ft','Major flooding starts at 9 ft'])assert.ok(t.includes(w),w+' in: '+t);
 assert.ok(t.includes(peak(M.LTFN4).label));
});
test('missing and old gauge numbers say so when a river is opened',()=>{
 const none=card(make({PINN4:{observed:[],flow:[]}}).PINN4);assert.match(none,/No current reading/);assert.match(none,/No current forecast/);assert.equal(none.match(/doesn't mean there is no risk/g).length,2);
 const late=build({gauges:{PPPN4:gauge(15,0,[[4,14.7]])}},now+3*H).PPPN4;assert.match(card(late),/class="flag">This reading is 3/);
});
test('every phone number on the page dials when tapped',()=>{
 for(const f of ['index.html','dashboard.js','simple.js']){
  const s=readFileSync(new URL('../'+f,import.meta.url),'utf8'),all=s.match(/973-694-\d{4}/g)||[],linked=s.match(/<a href="tel:\+1973694\d{4}">(<b>)?973-694-\d{4}/g)||[];
  assert.equal(linked.length,all.length,f);
 }
 assert.match(page,/class="sos" href="tel:911"/);
});
