import {STATS} from './config.js';
// Counts visits with GoatCounter, so there's a record of how much people use the page. No cookies and no names. It's off while STATS in config.js is empty.
// It loads by itself and nothing depends on it: the other files leave names in a list with used() in util.js.
// Only the live page counts, never a preview or a test. Opening the page once with ?skipcount at the end of its address stops counting that browser.
const LIVE='bobbybdunk-code.github.io',sent=new Set();
const keep=(k,v)=>{try{if(v)localStorage.setItem(k,v);return localStorage.getItem(k)}catch{return null}};
export const address=(site,name,event,from='',size='')=>`https://${site}.goatcounter.com/count?${new URLSearchParams({p:name,e:!!event,r:from,s:size})}`;
export const allowed=(site,host,robot,skip)=>/^[a-z0-9-]+$/.test(site||'')&&host===LIVE&&!robot&&!skip;
let on=false;
// Each name counts once per page load. GoatCounter also leaves out repeats from the same browser within 8 hours.
function count(name,event=true){
 if(!on||sent.has(name))return;sent.add(name);
 new Image().src=address(STATS,name,event,document.referrer,`${screen.width},${screen.height},${devicePixelRatio||1}`);
}
if(globalThis.document){
 if(new URLSearchParams(location.search).has('skipcount'))keep('skipcount','1');
 on=allowed(STATS,location.hostname,navigator.webdriver,keep('skipcount'));
 for(const x of document.querySelectorAll('[data-counted]'))x.hidden=!STATS;   // The wording about counting shows whenever the live page counts, previews included.
 if(on){
  count('/',false);
  if(!keep('counted')&&keep('counted','1'))count('First time on this device');   // A yes or no kept in the browser, not an ID.
  const before=globalThis.usage||[];globalThis.usage={push:n=>count(n)};before.forEach(n=>count(n));
 }
}
