import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const src=readFileSync(new URL('../backend/Timer.gs',import.meta.url),'utf8');
function run(fn,{key='k',code=204,old=1}={}){
 const calls=[],on=Array.from({length:old},(_,i)=>'old'+i),log=[];
 const c=vm.createContext({console:{log:x=>log.push(x)},PropertiesService:{getScriptProperties:()=>({getProperty:n=>n==='GITHUB_TOKEN'?key:null})},
  UrlFetchApp:{fetch:(u,o)=>{calls.push([u,o]);return {getResponseCode:()=>code};}},
  ScriptApp:{getProjectTriggers:()=>[...on],deleteTrigger:t=>on.splice(on.indexOf(t),1),newTrigger:f=>({timeBased:()=>({everyMinutes:m=>({create:()=>on.push(f+m)})})})}});
 vm.runInContext(src,c);let error;try{c[fn]();}catch(e){error=e.message;}
 return {calls,on,log,error};
}
test('starting saves once, then leaves exactly one 15-minute timer',()=>{
 const r=run('start',{old:2});assert.equal(r.error,undefined);assert.equal(r.calls.length,1);assert.deepEqual(r.on,['save15']);assert.match(r.log[0],/Working/);
 const [u,o]=r.calls[0];assert.match(u,/lincoln-park-flood\/actions\/workflows\/update\.yml\/dispatches$/);assert.equal(o.method,'post');assert.equal(o.payload,'{"ref":"main"}');
});
test('a missing or refused key starts no timer and says what to fix',()=>{
 for(const [o,m] of [[{key:null},/Add the GitHub key/],[{code:401},/wrong or has expired/],[{code:403},/Read and write/],[{code:404},/needs access/]]){const r=run('start',{...o,old:0});assert.match(r.error,m);assert.deepEqual(r.on,[]);}
});
test('stopping clears the timer, and no key is in the file',()=>{assert.deepEqual(run('stop',{old:3}).on,[]);assert.doesNotMatch(src,/github_pat_|ghp_/);});
test('the save it asks for can be started from outside',()=>assert.match(readFileSync(new URL('../.github/workflows/update.yml',import.meta.url),'utf8'),/workflow_dispatch/));
