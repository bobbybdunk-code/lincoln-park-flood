// The privacy note at the bottom of every view has to stay true.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
const root=new URL('../',import.meta.url),read=f=>readFileSync(new URL(f,root),'utf8'),html=read('index.html');
const note=html.match(/<p class="small soft" id="privacy">([\s\S]*?)<\/p>/)[1];
test('the note is on every view and in the simple view',()=>{
 assert.ok(html.indexOf('id="privacy"')<html.indexOf('</main>'));
 assert.ok(!/<p[^>]*id="privacy"[^>]*(data-in|hidden)/.test(html));
 assert.match(read('styles.css'),/html\[data-mode=simple\] main>:is\([^)]*#privacy\)\{display:block\}/);
});
test('no file sets a cookie',()=>{for(const f of readdirSync(root).filter(f=>/\.(js|html)$/.test(f)))assert.ok(!/document\.cookie|cookieStore/.test(read(f)),f)});
test('the note covers everything a flood report saves: what someone submits (the spot and what they saw), the time and the random code',()=>{
 assert.match(read('map.js'),/JSON\.stringify\(\{lat:at\.lat,lon:at\.lon,kind,who:senderCode\(who\)\}\)/,'a report now sends something else, so update the note');
 for(const w of ['those that are submitted','the time','a random code'])assert.ok(note.includes(w),w);
});
