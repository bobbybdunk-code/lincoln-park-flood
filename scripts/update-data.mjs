// Saves a copy of the live feeds to data.json: a backup for the page and a record for checking forecasts later.
import {readFile,writeFile} from 'node:fs/promises';
import {readFeeds,readWeather} from '../feeds.js';
import {track} from '../history.js';
let old={};try{old=JSON.parse(await readFile('data.json','utf8'))}catch{}
const net={tries:3,pause:4000,limit:20000,headers:{'User-Agent':`lincoln-park-flood-dashboard (${process.env.CONTACT_EMAIL||'github.com/bobbybdunk-code/lincoln-park-flood'})`}};
const d=await readFeeds({old,...net});
d.weather=await readWeather({old:old.weather,...net});d.errors.push(...d.weather.errors);
d.flood=track(d.gauges,old.flood||undefined,Date.now(),d.weather.dams);   // When this flood started and its highest levels, for the comparison with December 2023.
await writeFile('data.json',JSON.stringify(d,null,1));
console.log(d.errors.length?`Saved with ${d.errors.length} problem(s):\n${d.errors.join('\n')}`:'All sources saved');
