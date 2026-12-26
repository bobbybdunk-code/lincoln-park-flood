// Checks how many reports the script accepts, using a stand-in for Google's services and the Census.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {senderCode} from '../util.js';

const ID='2723555c-aa18-4eff-8484-7c52cac7c60f',START=Date.parse('2026-12-26T20:00:05Z');
function script(file){
 const clock={t:START},kept=new Map(),rows=[];
 class When extends Date{constructor(...a){super(...(a.length?a:[clock.t]))}static now(){return clock.t}}
 const cache={get:k=>{const v=kept.get(k);return v&&v.until>clock.t?v.v:null},put:(k,v,s)=>kept.set(k,{v,until:clock.t+s*1e3}),remove:k=>kept.delete(k)};
 const sheet={appendRow:r=>rows.push(r),getLastRow:()=>rows.length,getRange:()=>({insertCheckboxes(){}})};
 const road=JSON.stringify({features:[{attributes:{NAME:'Linden Ave'},geometry:{paths:[[[-74.276,40.907],[-74.274,40.909]]]}}]});
 const ctx=vm.createContext({Date:When,CacheService:{getScriptCache:()=>cache},PropertiesService:{getScriptProperties:()=>({getProperty:()=>'x'})},
  SpreadsheetApp:{openById:()=>({getSheetByName:()=>sheet})},LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},
  UrlFetchApp:{fetch:()=>({getResponseCode:()=>200,getContentText:()=>road})},
  ContentService:{MimeType:{JSON:'j'},createTextOutput:t=>({t,setMimeType(){return this}})}});
 vm.runInContext(readFileSync(file,'utf8'),ctx);
 const send=who=>JSON.parse(ctx.doPost({postData:{contents:JSON.stringify({lat:40.908,lon:-74.275,kind:'water',who})}}).t);
 return {clock,rows,send};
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
// Run with LIVE_SCRIPT=path to check the page against the copy of the script that Google is running.
test('the page gets past five in a row on the first published script',{skip:!LIVE},()=>{
 assert.equal(count(run(script(LIVE),6,14,()=>ID)),5,'the fault: the sixth is refused');
 assert.equal(count(run(script(LIVE),40,14,t=>senderCode(ID,t))),40,'with the fix');
 const steady=run(script(LIVE),200,60,(t,i)=>'person-'+i);
 console.log('steady flow, one a minute, first published script:',count(steady),'of 200 accepted, first refusal at',steady.indexOf(false)+1);
});
