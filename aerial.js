// New Jersey's 2025 aerial photos, 6 inches to a pixel, read straight from the state's files at the closest zooms.
// Each file covers 2,500 by 2,500 feet in New Jersey State Plane feet, stored as 20 by 20 uncompressed blocks of 256 pixels.
// A block is half a megabyte, so they load only up close, over the lighter 2020 photos.
const FILES='https://njogis-imagery.s3-us-west-2.amazonaws.com/2025/cog/',SIDE=2500,N=256,FT=.5,EDGE=5000,SIZE=N*N*8,FIRST=3895,STEP=SIZE+8;
export const CLOSE=19;
const R=Math.PI/180,A=6378137,E2=.00669438002290,EP=E2/(1-E2),K=.9999,US=3937/1200,P0=(38+50/60)*R;
const arc=p=>A*((1-E2/4-3*E2**2/64-5*E2**3/256)*p-(3*E2/8+3*E2**2/32+45*E2**3/1024)*Math.sin(2*p)+(15*E2**2/256+45*E2**3/1024)*Math.sin(4*p)-35*E2**3/3072*Math.sin(6*p));
// Latitude and longitude to State Plane feet, and back.
export function plane(lat,lon){
 const p=lat*R,n=A/Math.sqrt(1-E2*Math.sin(p)**2),t=Math.tan(p)**2,c=EP*Math.cos(p)**2,a=(lon+74.5)*R*Math.cos(p);
 return [(15e4+K*n*(a+(1-t+c)*a**3/6+(5-18*t+t*t+72*c-58*EP)*a**5/120))*US,K*(arc(p)-arc(P0)+n*Math.tan(p)*(a*a/2+(5-t+9*c+4*c*c)*a**4/24+(61-58*t+t*t+600*c-330*EP)*a**6/720))*US];
}
export function geo(x,y){
 let lat=40.92,lon=-74.29;
 for(let i=0;i<5;i++){const [u,v]=plane(lat,lon);lat+=(y-v)/364360;lon+=(x-u)/(365220*Math.cos(lat*R))}
 return [lat,lon];
}
// The file for a square of the grid, or null outside the area this map covers. Squares count from the grid's corner, 2,500 feet each.
export function file(X,Y){
 if(X<212||X>227||Y<298||Y>313)return null;
 const top=Y>305,east=X>219,c=X-(east?220:212),r=(top?313:305)-Y;
 return `${top?east?'J4C':'I4D':east?'J5A':'I5B'}${(r>>1)*4+(c>>1)+1}_${r%2?'S':'N'}${c%2?'E':'W'}`;
}
// Every block that touches a box, closest to its middle first.
export function blocks([x0,y0],[x1,y1]){
 const out=[],mx=(x0+x1)/2,my=(y0+y1)/2,B=N*FT,rows=Math.ceil(EDGE/N);
 for(let X=Math.floor(x0/SIDE);X*SIDE<x1;X++)for(let Y=Math.floor(y0/SIDE);Y*SIDE<y1;Y++){
  const f=file(X,Y);if(!f)continue;const left=X*SIDE,top=(Y+1)*SIDE;
  for(let i=Math.max(0,Math.floor((x0-left)/B));i<rows&&left+i*B<x1;i++)for(let j=Math.max(0,Math.floor((top-y1)/B));j<rows&&top-j*B>y0;j++){
   const w=Math.min(N,EDGE-i*N),h=Math.min(N,EDGE-j*N),x=left+i*B,y=top-j*B;
   out.push({key:`${f} ${i} ${j}`,f,at:FIRST+(j*rows+i)*STEP,w,h,box:[x,y-h*FT,x+w*FT,y],d:Math.hypot(x+w*FT/2-mx,y-h*FT/2-my)});
  }
 }
 return out.sort((a,b)=>a.d-b.d);
}
async function read(b,signal){
 // The four bytes in front of each block hold its size, which confirms this is the right spot in the file.
 const r=await fetch(`${FILES}${b.f}.tif`,{signal,headers:{Range:`bytes=${b.at-4}-${b.at+SIZE-1}`}});if(r.status!==206)throw new Error('no block');
 const buf=await r.arrayBuffer();if(new DataView(buf).getUint32(0,true)!==SIZE)throw new Error('wrong block');
 const v=new Uint8Array(buf,4),c=document.createElement('canvas');c.width=b.w;c.height=b.h;
 const g=c.getContext('2d'),im=g.createImageData(b.w,b.h);
 for(let y=0,o=0;y<b.h;y++)for(let x=0,s=y*N*8;x<b.w;x++,s+=8,o+=4){im.data[o]=v[s+1];im.data[o+1]=v[s+3];im.data[o+2]=v[s+5];im.data[o+3]=255}
 g.putImageData(im,0,0);return c;
}
// Keeps the 2025 photos in step with the map. `on` says whether they're wanted, and `told` hears how much of the view they fill, 0 to 1.
export function closeup(L,map,pane,on,told){
 const have=new Map(),busy=new Map();let wait,bad=0;
 const drop=k=>{map.removeLayer(have.get(k));have.delete(k)};
 function sync(){
  const z=map.getZoom(),b=map.getBounds(),use=on()&&bad<4;
  if(!use||z<CLOSE-1)[...have.keys()].forEach(drop);
  const c=[b.getSouthWest(),b.getNorthEast(),b.getNorthWest(),b.getSouthEast()].map(p=>plane(p.lat,p.lng)),x=c.map(p=>p[0]),y=c.map(p=>p[1]);
  const want=use&&z>=CLOSE?blocks([Math.min(...x),Math.min(...y)],[Math.max(...x),Math.max(...y)]).slice(0,70):[],keys=new Set(want.map(w=>w.key));
  for(const [k,s] of busy)if(!keys.has(k)){s.abort();busy.delete(k)}
  for(const k of [...have.keys()])if(have.size>140&&!keys.has(k))drop(k);
  const tell=()=>told(want.length?want.filter(w=>have.has(w.key)).length/want.length:0);tell();
  for(const w of want)if(!have.has(w.key)&&!busy.has(w.key)){
   const s=new AbortController();busy.set(w.key,s);
   read(w,s.signal).then(img=>{
    if(busy.get(w.key)!==s)return;const [l,d,r,t]=w.box,q=[geo(l,t),geo(r,t),geo(r,d),geo(l,d)];
    have.set(w.key,L.svgOverlay(img,[[(q[2][0]+q[3][0])/2,(q[0][1]+q[3][1])/2],[(q[0][0]+q[1][0])/2,(q[1][1]+q[2][1])/2]],{pane}).addTo(map));
   }).catch(e=>{if(e.name!=='AbortError')bad++}).finally(()=>{if(busy.get(w.key)===s)busy.delete(w.key);tell()});
  }
 }
 const soon=()=>{clearTimeout(wait);wait=setTimeout(sync,350)};
 map.on('moveend',soon);return soon;
}
