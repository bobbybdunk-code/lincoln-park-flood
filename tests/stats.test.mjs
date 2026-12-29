// Checks when the visit counter runs and what it sends.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {address,allowed,tally} from '../stats.js';
const live='bobbybdunk-code.github.io';
test('visits count only on the live page, and only once a code is set',()=>{
 assert.ok(allowed('lpflood',live));
 for(const a of [['',live],[undefined,live],['lpflood','raw.githack.com'],['lpflood','localhost'],['lpflood',live,true],['lpflood',live,false,'1'],['evil.com/x?',live]])assert.ok(!allowed(...a),a.join());
});
test('a count names the page or the action, where the visit came from and the screen size',()=>{
 const u=new URL(address('lpflood','Flood map opened',true,'https://m.facebook.com/','390,844,3')),q=Object.fromEntries(u.searchParams);
 assert.equal(u.origin+u.pathname,'https://lpflood.goatcounter.com/count');
 assert.deepEqual(q,{p:'Flood map opened',e:'true',r:'https://m.facebook.com/',s:'390,844,3'});
 assert.equal(new URL(address('lpflood','/',false)).searchParams.get('e'),'false');
});
test('no other file depends on the counter, so an ad blocker that stops it can\'t break the page',()=>{
 for(const f of readdirSync(new URL('..',import.meta.url)).filter(f=>f.endsWith('.js')&&f!=='stats.js'))assert.doesNotMatch(readFileSync(new URL(`../${f}`,import.meta.url),'utf8'),/import[^;]*stats\.js/,f);
});
test('the visit total reads any thousands separator, and an empty or failed count shows nothing',()=>{
 assert.equal(tally({count:'1,234'}),'1,234');assert.equal(tally({count:'12\u202f345'}),'12,345');assert.equal(tally({count:'87'}),'87');
 assert.equal(tally({count:'117'},1900),'About 2,000');assert.equal(tally({count:'1,234'},1900),'About 3,150');assert.equal(tally({count:'0'},1900),null,'never the estimate by itself');
 for(const j of [{count:'0'},{count:''},{},null])assert.equal(tally(j),null);
});
