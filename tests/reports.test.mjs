// Checks how many reports the script accepts, using a stand-in for Google's services and the Census.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {senderCode} from '../util.js';

const ID='2723555c-aa18-4eff-8484-7c52cac7c60f',START=Date.parse('2026-12-26T20:00:05Z');
function script(file,census={}){
 const clock={t:START},kept=new Map(),rows=[],asked=[];
 class When extends Date{constructor(...a){super(...(a.length?a:[clock.t]))}static now(){return clock.t}}
 const cache={get:k=>{const v=kept.get(k);return v&&v.until>clock.t?v.v:null},put:(k,v,s)=>kept.set(k,{v,until:clock.t+s*1e3}),remove:k=>kept.delete(k)};
 const sheet={appendRow:r=>rows.push(r),getLastRow:()=>rows.length,getLastColumn:()=>8,getRange:(...a)=>({insertCheckboxes(){},getValues:()=>rows.slice(1)})};
 const road=JSON.stringify({features:[{attributes:{NAME:'Linden Ave'},geometry:{paths:[[[-74.276,40.907],[-74.274,40.909]]]}}]});
 const ctx=vm.createContext({Date:When,CacheService:{getScriptCache:()=>cache},PropertiesService:{getScriptProperties:()=>({getProperty:()=>'x'})},
  SpreadsheetApp:{openById:()=>({getSheetByName:()=>sheet})},LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},
  UrlFetchApp:{fetch:(url,o)=>{asked.push(o);if(census.throws)throw new Error('Timeout');return {getResponseCode:()=>census.code||200,getContentText:()=>census.body??road}}},console:{warn(){}},
  ContentService:{MimeType:{JSON:'j'},createTextOutput:t=>({t,setMimeType(){return this}})}});
 vm.runInContext(readFileSync(file,'utf8'),ctx);
 const send=who=>JSON.parse(ctx.doPost({postData:{contents:JSON.stringify({lat:40.908,lon:-74.275,kind:'water',who})}}).t);
 const feed=()=>JSON.parse(ctx.doGet().t);
 return {clock,rows,send,feed,asked};
}
const run=(s,n,gap,who)=>Array.from({length:n},(_,i)=>{if(i)s.clock.t+=gap*1e3;return s.send(who(s.clock.t,i)).ok});
const count=a=>a.filter(Boolean).length,NEW=new URL('../backend/Code.gs',import.meta.url).pathname,LIVE=process.env.LIVE_SCRIPT;

test('the sender code fits what the script keeps, and still names the browser',()=>{
 const c=senderCode(ID,START);
 assert.ok(c.length<=40&&c.startsWith(ID+'-'));assert.notEqual(c,senderCode(ID,START+3e4));assert.match(senderCode('',START),/^none-\d+$/);
});
test('one person can report 40 roads in an hour, and the 41st waits',()=>{
 const s=script(NEW),r=run(s,41,20,t=>senderCode(ID,t));assert.equal(count(r),40);assert.equal(r[40],false);
 s.clock.t+=36e5;assert.equal(s.send(senderCode(ID,s.clock.t)).ok,true);
});
test('the limit for everyone stops a burst but not a steady flow',()=>{
 assert.equal(count(run(script(NEW),70,1,(t,i)=>'person-'+i)),60);
 assert.equal(count(run(script(NEW),200,60,(t,i)=>'person-'+i)),200);
});
const DOWN={'no answer':{throws:true},'a server error':{code:503,body:'Service Unavailable'},'an error message in place of roads':{body:'{"error":{"code":500,"message":"Error performing query operation"}}'},'a web page in place of data':{body:'<html>Down for maintenance</html>'}};
for(const [what,census] of Object.entries(DOWN))test(`a report is kept when the Census sends ${what}`,()=>{
 const s=script(NEW,census);s.rows.push(['Hide']);const r=s.send('a');
 assert.equal(r.ok,true);assert.equal(r.report.road,'Road name unavailable');assert.equal(r.report.line,null);
 assert.equal(s.rows.length,2);assert.deepEqual([...s.rows[1]].slice(2,7),['Road name unavailable','water',40.908,-74.275,'']);
});
test('a report saved without a road name comes back to the page as a pin',()=>{
 const s=script(NEW,{throws:true});s.rows.push(['Hide']);s.send('a');
 // Both tabs share one stand-in sheet here, so only the reports are checked.
 const [r]=s.feed().reports;assert.equal(r.road,'Road name unavailable');assert.equal(r.line,null);assert.deepEqual([r.lat,r.lon,r.kind],[40.908,-74.275,'water']);
});
test('a report still gets its road name and line when the Census answers',()=>{
 const s=script(NEW),r=s.send('a');assert.equal(r.report.road,'Linden Ave');assert.ok(r.report.line.length>1);assert.equal(JSON.parse(s.rows[0][6]).length,r.report.line.length);
 assert.ok(s.asked.length===2&&s.asked.every(o=>o.timeoutSeconds*2<25),'both lookups fit inside the 25 seconds the page waits');
});
test('a spot with no road is still turned away when the Census answers',()=>{
 const s=script(NEW,{body:'{"features":[]}'}),r=s.send('a');assert.equal(r.ok,false);assert.equal(r.error,'Tap closer to a road.');assert.equal(s.rows.length,0);
});
test('the limit for everyone still applies while the Census is down',()=>{
 assert.equal(count(run(script(NEW,{throws:true}),70,1,(t,i)=>'person-'+i)),60);
});
// Run with LIVE_SCRIPT=path to check the page against the copy of the script that Google is running.
test('the page gets past five in a row on the first published script',{skip:!LIVE},()=>{
 assert.equal(count(run(script(LIVE),6,14,()=>ID)),5,'the fault: the sixth is refused');
 assert.equal(count(run(script(LIVE),40,14,t=>senderCode(ID,t))),40,'with the fix');
 const steady=run(script(LIVE),200,60,(t,i)=>'person-'+i);
 console.log('steady flow, one a minute, first published script:',count(steady),'of 200 accepted, first refusal at',steady.indexOf(false)+1);
});
