import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const page=readFileSync(new URL('../index.html',import.meta.url),'utf8'),head=page.slice(0,page.indexOf('</head>'));

test('search engines get the town, the real address and the owner tag',()=>{
  assert.match(head,/<title>[^<]*Lincoln Park NJ[^<]*<\/title>/);
  assert.match(head,/<meta name="description" content="[^"]*Lincoln Park, NJ[^"]*">/);
  assert.ok(head.includes('<link rel="canonical" href="https://bobbybdunk-code.github.io/lincoln-park-flood/">'));
  assert.ok(head.includes('<meta name="google-site-verification" content="5cgoouazZV_1iXD3IaLVJJTePjo-AmepHB90YrRB4-I">'));
  assert.doesNotMatch(head,/noindex/);
});
