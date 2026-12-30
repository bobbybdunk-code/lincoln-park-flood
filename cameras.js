import {LIMIT} from './status.js';
import {ago,el,used,when} from './util.js';
// U.S. Geological Survey river cameras: one still photo an hour, free and public. Details: https://api.waterdata.usgs.gov/docs/nims
const API='https://api.waterdata.usgs.gov/nims/v0/cameras?returnFields=camId,newestImageDT&siteId=',FILES='https://usgs-nims-images.s3.amazonaws.com/';
export const CAMS=[
 {id:'NJ_Pompton_River_at_Mountain_View',usgs:'01388910',name:'Pompton River at Mountain View',spot:[40.91444,-74.27056]},
 {id:'NJ_Pompton_River_at_Pompton_Plains',usgs:'01388500',name:'Pompton River at Pompton Plains',spot:[40.96972,-74.28194]},
 {id:'NJ_Passaic_River_abv_Beatties_Dam_at_Little_Falls',usgs:'01389492',name:'Passaic River at Beatties Dam, Little Falls',spot:[40.88444,-74.23444]},
 {id:'NJ_Ramapo_River_at_Dawes_Highway_at_Pompton',usgs:'01388100',name:'Ramapo River at Dawes Highway, Pompton Lakes',spot:[40.98556,-74.27944]},
 {id:'NJ_Ramapo_River_above_dam_at_Pompton_Lakes',usgs:'01387998',name:'Ramapo River dam, Pompton Lakes',spot:[40.99278,-74.27889]},
 {id:'NJ_Pequannock_River_at_Macopin_Intake_Dam',usgs:'01382500',name:'Pequannock River at Macopin Intake Dam',spot:[41.01833,-74.40111]}
];
export const photo=(c,t,size='720')=>`${FILES}${size}/${c.id}/${c.id}_newest.jpg${t?`?t=${t}`:''}`;
// When the newest photo was taken, or null if the service doesn't say. An answer is kept for ten minutes, so the river cards and the map ask once.
const kept={};
export function taken(c){
 const k=kept[c.id];if(k&&Date.now()-k.at<6e5)return k.t;
 const t=ask(c);kept[c.id]={at:Date.now(),t};t.then(x=>{if(x===null)delete kept[c.id]});return t;
}
async function ask(c){
 const s=new AbortController(),w=setTimeout(()=>s.abort(),9000);
 try{const a=await(await fetch(API+c.usgs,{signal:s.signal})).json(),t=Date.parse(a.find(x=>x.camId===c.id)?.newestImageDT);return Number.isFinite(t)?t:null}catch{return null}finally{clearTimeout(w)}
}
// "*as of 3 PM Sun" for a time from taken(): undefined while asking, null when the service didn't say.
export const old=t=>t===null||!!t&&Date.now()-t>LIMIT.camera;
export const asOf=t=>t===undefined?'*checking the time':t===null?'*time not confirmed':`*as of ${when(t)}${old(t)?', an old photo':''}`;
// A camera's newest photo with its time. These are hourly photos, not video, and the words say so. fit runs whenever its size changes.
export function feed(c,fit=()=>{}){
 used('River camera opened');
 const time=el('p',{textContent:'Checking when this was taken\u2026'}),img=el('img',{alt:`Latest camera photo of the ${c.name}`}),full=el('a',{textContent:'Full-size photo',href:photo(c,0,'overlay'),target:'_blank',rel:'noopener'});
 const box=el('div',{className:'cam'},img,time,el('p',{},full,' and ',el('a',{href:`https://waterdata.usgs.gov/monitoring-location/USGS-${c.usgs}/`,textContent:`USGS site ${c.usgs}`,target:'_blank',rel:'noopener'})));
 img.onload=()=>fit();img.onerror=()=>{img.remove();time.textContent='The camera photo isn\'t loading. That doesn\'t mean the river is safe.';fit()};
 taken(c).then(t=>{
  img.src=photo(c,t||Date.now());if(t)full.href=photo(c,t,'overlay');
  time.textContent=!t?'We couldn\'t confirm when this was taken. Check the time printed on the photo.':old(t)?`This photo is old, from ${when(t)}. The river may look different now.`:`Taken ${when(t)}, ${ago(t)}. `;
  if(t&&!old(t))time.append(el('i',{className:'dis',textContent:'The camera takes one photo an hour. It isn\'t live video.'}));
  time.className=old(t)?'old':'';fit();
 });
 return box;
}
