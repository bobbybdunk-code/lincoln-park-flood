// The light and dark themes, and how the page picks one before it draws anything.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8'),css=read('styles.css'),html=read('index.html');
const colors=b=>Object.fromEntries([...b.matchAll(/--([\w-]+):(#[0-9A-Fa-f]{3,6}|rgba\([^)]*\))/g)].map(m=>[m[1],m[2]]));
const block=start=>{const i=css.indexOf(start);assert.ok(i>=0,start);return colors(css.slice(i,css.indexOf('}',i)))};
const dark=block(':root{'),light=block('[data-theme=light]{');
const lum=h=>{h=h.slice(1);if(h.length===3)h=[...h].map(c=>c+c).join('');const [r,g,b]=[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b};
const ratio=(a,b)=>{const [x,y]=[lum(a),lum(b)].sort((m,n)=>n-m);return (x+.05)/(y+.05)};
// Runs the page's own script with a pretend phone.
const src=html.match(/<script>\n(\/\/ The view and the theme[\s\S]*?)<\/script>/)[1];
function open({saved={},search='',darkPhone=false,blocked=false}={}){
 const root={dataset:{}},meta={};
 const env={localStorage:{getItem:k=>{if(blocked)throw new Error('blocked');return saved[k]??null}},document:{documentElement:root,querySelector:()=>meta},matchMedia:()=>({matches:darkPhone}),location:{search},URLSearchParams,globalThis:{}};
 new Function(...Object.keys(env),src.replace('\ndress();','\nglobalThis.dress();'))(...Object.values(env));
 return [root.dataset.mode||'detailed',root.dataset.theme,meta.content];
}
test('the page follows the setting on the phone or computer until someone chooses',()=>{
 assert.deepEqual(open(),['detailed','light','#FFFFFF']);
 assert.deepEqual(open({darkPhone:true}),['detailed','dark','#101D2B']);
 assert.deepEqual(open({blocked:true,darkPhone:true}),['detailed','dark','#101D2B']);
});
test('the simple view starts light, even on a phone set to dark',()=>{
 assert.deepEqual(open({darkPhone:true,search:'?view=simple'}).slice(0,2),['simple','light']);
 assert.deepEqual(open({darkPhone:true,saved:{view:'simple'}}).slice(0,2),['simple','light']);
});
test('a chosen theme wins in both views',()=>{
 assert.deepEqual(open({saved:{view:'simple',theme:'dark'}}).slice(0,2),['simple','dark']);
 assert.deepEqual(open({darkPhone:true,saved:{theme:'light'}}).slice(0,2),['detailed','light']);
});
test('text and status colors are readable on cards in both themes',()=>{
 for(const [name,t] of [['dark',dark],['light',{...dark,...light}]])for(const c of ['ink','soft','accent','green','yellow','orange','redtext'])
  for(const on of ['card','raised'])assert.ok(ratio(t[c],t[on])>=4.5,`${name}: ${c} on ${on} is ${ratio(t[c],t[on]).toFixed(2)}`);
});
