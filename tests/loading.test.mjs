// River levels and warnings must never wait for an extra, such as the map, and a failed file must always get another try.
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const at=f=>new URL(`../${f}`,import.meta.url),read=f=>readFileSync(at(f),'utf8'),page=read('index.html');
const uses=n=>[...read(`${n}.js`).matchAll(/^import .*?from '\.\/(\w+)\.js'/gm)].map(m=>m[1]);
const all=(n,seen=new Set())=>{if(!seen.has(n)){seen.add(n);uses(n).forEach(x=>all(x,seen))}return seen};
const core=all('dashboard'),parts=[...read('dashboard.js').matchAll(/^ (\w+):\{what:\[[^\]]+\],files:\[([^\]]+)\]/gm)].map(m=>[m[1],m[2].match(/\w+/g)]);

test('every script can be read by a browser',()=>{for(const f of readdirSync(at('.')).filter(f=>f.endsWith('.js')))execFileSync(process.execPath,['--check',fileURLToPath(at(f))],{stdio:'pipe'})});
test('the page needs only nine files to show river levels, warnings and roads',()=>{
 assert.deepEqual([...core].sort(),['config','dashboard','feeds','gauges','roads','simple','status','util','views']);
});
test('the page asks for those nine files up front, and the backup checks the same list',()=>{
 assert.deepEqual([...page.matchAll(/rel="modulepreload" href="\.\/(\w+)\.js\?v=/g)].map(m=>m[1]).sort(),[...core].sort());
 assert.match(page,/link\[rel=modulepreload\]/);
});
test('each extra lists every file it needs',()=>{
 assert.deepEqual(parts.map(p=>p[0]).sort(),['cameras','chart','history','map','outlook']);
 for(const [id,files] of parts)assert.deepEqual([...files].sort(),[...all(id)].filter(n=>!core.has(n)).sort(),id);
});
test('every file has a version in the list the browser reads',()=>{
 const map=JSON.parse(/<script type="importmap">(.*?)<\/script>/s.exec(page)[1]).imports;
 for(const n of new Set([...core,...parts.flatMap(p=>p[1])]))if(n!=='dashboard')assert.match(map[`./${n}.js`]||'',/\?v=\w+$/,n);
 assert.equal(new Set(page.match(/\?v=\w+/g)).size,1);
});
test('the backup comes before anything that could hold it up, and starts when the main script fails',()=>{
 const backup=page.indexOf('globalThis.startOver=');
 assert.ok(backup>0&&backup<page.indexOf('rel="stylesheet"')&&backup<page.indexOf('<script type="importmap">'));
 assert.match(page,/src="\.\/dashboard\.js\?v=\w+" onerror="startOver\(\)"/);
 assert.match(read('dashboard.js').trimEnd().split('\n').at(-1),/^globalThis\.pageRunning/);
});
test('the font can\'t hold up the page',()=>{for(const [l] of page.matchAll(/<link rel="stylesheet" href="https:[^>]+>/g))assert.match(l,/media="print" onload=/)});
test('the road lists say when official closures are still on their way or couldn\'t load',()=>{
 assert.match(read('map.js'),/announced=\(\)=>\(\{official,failed,ready\}\)/);
 assert.match(read('dashboard.js'),/failed\?'Official closures couldn\\'t be loaded[^']*':!ready&&slow\?'Official closures are still loading/);
});
test('a slow file is never started over while it is still arriving',()=>{
 assert.match(page,/while\(!\(await b\.read\(\)\)\.done\)wait\(\)/);
});
