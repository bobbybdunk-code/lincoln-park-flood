// Small helpers shared by every module.
export const H=36e5,TZ='America/New_York';
export const $=i=>document.getElementById(i);
export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const el=(t,p={},...k)=>{const e=Object.assign(document.createElement(t),p);e.append(...k);return e};
export const F=(t,o)=>new Intl.DateTimeFormat('en-US',{timeZone:TZ,...o}).format(t);
export const hm=t=>F(t,{hour:'numeric',minute:'2-digit'}).replace(':00','');
export const when=t=>`${hm(t)} ${F(t,{weekday:'short'})}`;
export const full=t=>`${hm(t)} ${F(t,{weekday:'short',month:'short',day:'numeric'})}`;
export const hourOf=t=>+F(t,{hour:'numeric',hourCycle:'h23'});
// The report script allows five reports for each sender code. This adds a number that changes every 30 seconds, so one person can report many roads in a row.
// The script's own limit of 60 reports in 10 minutes from everyone still applies.
export const senderCode=(id,now=Date.now())=>`${id||'none'}-${Math.floor(now/3e4)%1000}`;
export const quarter=t=>Math.round(t/9e5)*9e5;
export const part=t=>{const h=hourOf(t);return `${h<5?'early ':''}${F(t,{weekday:'long'})}${h<12?' morning':h<18?' afternoon':' evening'}`};
export const ft=v=>(Math.round(v*100)/100).toString();
export const span=ms=>ms<H?`${Math.max(1,Math.round(ms/6e4))} min`:ms<48*H?`${(ms/H).toFixed(ms<10*H?1:0).replace('.0','')} hours`:`${Math.round(ms/864e5)} days`;
export const ago=t=>{const m=Math.max(1,Math.round((Date.now()-t)/6e4));return m<60?`${m} min ago`:`${Math.round(m/60)} hr ago`};
export const listed=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a.at(-1);
// Notes that someone opened or used something, for stats.js to count. Nothing here waits for that file, so the page works the same if it's off or an ad blocker stops it.
export const used=name=>(globalThis.usage??=[]).push(name);
// Leaflet draws the flood map and the radar. It loads once, and it's asked for again if it doesn't arrive.
const LEAFLET='https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.';let ready;
export const leaflet=()=>ready||=(async()=>{
 document.head.append(el('link',{rel:'stylesheet',href:LEAFLET+'css'}));
 for(const pause of [0,2e3,8e3]){
  await new Promise(r=>setTimeout(r,pause));
  if(await new Promise(ok=>document.head.append(el('script',{src:LEAFLET+'js',onload:()=>ok(!!window.L),onerror:()=>ok(false)}))))return window.L;
 }
 throw new Error('Leaflet didn\'t load');
})();
// A small label that says where a value comes from: Observed, Forecast, Calculated, Modeled, Official, Community or Experimental.
export const tag=t=>`<span class="tag ${t.toLowerCase()}">${t}</span>`;
const SHAPE={gray:'<path d="M1 6h14v4H1Z"/>',green:'<circle cx="8" cy="8" r="7"/>',yellow:'<path d="M8 1 15.5 15H.5Z"/>',orange:'<path d="M8 0 16 8 8 16 0 8Z"/>',red:'<path d="M5 0h6l5 5v6l-5 5H5l-5-5V5Z"/>'};
// Status colors always come with a shape and a word.
export const icon=(tone,size=16)=>`<svg class="t-${tone}" width="${size}" height="${size}" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">${SHAPE[tone]}</svg>`;
export const pill=(tone,text)=>`<span class="pill">${icon(tone)}${esc(text)}</span>`;
