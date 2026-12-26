// Checks where the 2025 photo pieces land and which file each comes from. Known values were read from the state's own files.
import test from 'node:test';
import assert from 'node:assert/strict';
import {plane,geo,file,blocks} from '../aerial.js';
import {CAMS,photo} from '../cameras.js';

test('State Plane feet match a spot measured in the state\'s file, and convert back',()=>{
 const [x,y]=plane(40.9215,-74.2985);assert.ok(Math.abs(x-547806)<1&&Math.abs(y-760662)<1,`${x}, ${y}`);
 for(const [a,b] of [[40.9215,-74.2985],[40.97,-74.25],[40.886,-74.344]]){const [lat,lon]=geo(...plane(a,b));assert.ok(Math.abs(lat-a)<1e-8&&Math.abs(lon-b)<1e-8)}
});
test('file names match the state\'s grid',()=>{
 for(const [X,Y,n] of [[213,312,'I4D1_SE'],[214,309,'I4D10_NW'],[219,304,'I5B4_SE'],[221,308,'J4C9_SE'],[218,306,'I4D16_SW'],[220,305,'J5A1_NW'],[213,298,'I5B13_SE'],[225,298,'J5A15_SE'],[216,301,'I5B11_NW']])assert.equal(file(X,Y),n);
 assert.equal(file(211,304),null);assert.equal(file(219,314),null);
});
test('pieces cover the view without gaps, at the right place in the file',()=>{
 const b=blocks([547300,762300],[547700,762700]),area=b.reduce((s,p)=>s+(p.box[2]-p.box[0])*(p.box[3]-p.box[1]),0);
 const x=b.flatMap(p=>[p.box[0],p.box[2]]),y=b.flatMap(p=>[p.box[1],p.box[3]]);
 assert.equal(area,(Math.max(...x)-Math.min(...x))*(Math.max(...y)-Math.min(...y)));
 assert.equal(new Set(b.map(p=>p.f)).size,4);assert.equal(new Set(b.map(p=>p.key)).size,b.length);
 const p=blocks([547501,762371],[547502,762372])[0];assert.equal(p.at,3895+20*524296);
});
test('every camera sits inside the map and has its own photo address',()=>{
 for(const c of CAMS){assert.ok(c.spot[0]>40.8&&c.spot[0]<41.03&&c.spot[1]>-74.46&&c.spot[1]<-74.13);assert.match(photo(c,5),new RegExp(`/720/${c.id}/${c.id}_newest\\.jpg\\?t=5$`))}
 assert.equal(new Set(CAMS.map(c=>c.id)).size,CAMS.length);
});
