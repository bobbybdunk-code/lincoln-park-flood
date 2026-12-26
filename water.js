// The time slider under the flood map, and the picture of what changed between two times.
// It redraws the National Weather Service's flood maps for measured and forecast river levels. It isn't a picture of the water.
const W=1185,H=1575,NEW='#FF4FA3',GONE='#FFE39A';
const canvas=()=>Object.assign(document.createElement('canvas'),{width:W,height:H});
let water,change;
// Makes the two drawings the map shows: the water, and what changed.
export const sheets=()=>[water=canvas(),change=canvas()];
const got=new Map();
// Each flood map is fetched once and kept, so moving the slider back and forth doesn't ask for it again.
const image=url=>{if(!got.has(url))got.set(url,new Promise(ok=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>{got.delete(url);ok(null)};i.src=url}));return got.get(url)};
const wipe=c=>{const x=c.getContext('2d');x.globalCompositeOperation='source-over';x.clearRect(0,0,W,H);return x};
// Everything in `a` that isn't in `b`, in one color. Drawing `b` four times clears its soft edges too.
function only(a,b,color){
 const c=canvas(),x=c.getContext('2d');
 for(const i of a){x.drawImage(i,0,0,W,H);x.drawImage(i,0,0,W,H)}
 x.globalCompositeOperation='destination-out';for(let n=0;n<4;n++)for(const i of b)x.drawImage(i,0,0,W,H);
 x.globalCompositeOperation='source-in';x.fillStyle=color;x.fillRect(0,0,W,H);return c;
}
let turn=0;
// Draws the flood maps in `urls`. With `pair`, the maps for now and for the earlier time, it also marks where water is new and where it's gone. Resolves to false if a map is missing, or null if a newer picture replaced this one.
export async function paint(urls,pair){
 const mine=++turn,[all,a,b]=await Promise.all([urls,...(pair||[[],[]])].map(l=>Promise.all(l.map(image))));
 if(mine!==turn)return null;
 const ok=![...all,...a,...b].includes(null),x=wipe(water),y=wipe(change);
 for(const i of all)if(i)x.drawImage(i,0,0,W,H);
 if(pair&&ok){y.drawImage(only(b,a,GONE),0,0);y.drawImage(only(a,b,NEW),0,0)}
 return ok;
}
