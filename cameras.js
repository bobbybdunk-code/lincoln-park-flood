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
// The words on a button that opens a gauge's nearest camera.
export const eye=g=>`See the ${g.camAt?`nearest river camera, ${g.camAt}`:'river camera'}`;
export const photo=(c,t,size='720')=>`${FILES}${size}/${c.id}/${c.id}_newest.jpg${t?`?t=${t}`:''}`;
// When the newest photo was taken, or null if the service doesn't say.
export async function taken(c){
 const s=new AbortController(),w=setTimeout(()=>s.abort(),9000);
 try{const a=await(await fetch(API+c.usgs,{signal:s.signal})).json(),t=Date.parse(a.find(x=>x.camId===c.id)?.newestImageDT);return Number.isFinite(t)?t:null}catch{return null}finally{clearTimeout(w)}
}
