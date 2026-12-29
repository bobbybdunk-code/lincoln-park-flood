// The four river gauges and their official flood stages. Every other file reads them from here.
// The order here is the order on the page: the top box, river cards, chart, three-day cards, map note and sources.
// Stages are in feet on each gauge: National Weather Service action, minor (flood stage), moderate and major.
// nws matches the name used in official warnings. spot is the USGS location of the gauge.
// cam is the gauge's own river camera, and camAt says where it is when it isn't right at the gauge. No two gauges share one, so the same photo never stands for two places. down marks a gauge downstream of Lincoln Park.
export const GAUGES={
 PPPN4:{cam:'NJ_Pompton_River_at_Pompton_Plains',river:'Pompton River',short:'Pompton',place:'at Pompton Plains',nws:/Pompton River at Pompton Plains/i,spot:[40.96972,-74.28194],at:'Pompton Plains',usgs:'01388500',color:'--r1',st:{action:13,minor:16,moderate:18,major:19}},
 LTFN4:{down:true,cam:'NJ_Passaic_River_abv_Beatties_Dam_at_Little_Falls',camAt:'at Beatties Dam, about half a mile upstream',river:'Passaic River',short:'Passaic, Little Falls',place:'at Little Falls',nws:/Passaic River at Little Falls/i,spot:[40.88472,-74.22611],at:'Little Falls',usgs:'01389500',color:'--r4',st:{action:6.5,minor:7,moderate:8,major:9}},
 PINN4:{river:'Passaic River',short:'Passaic, Pine Brook',place:'at Pine Brook',nws:/Passaic River at Pine Brook/i,spot:[40.8625,-74.32167],at:'Pine Brook',usgs:'01381900',color:'--r3',st:{action:18,minor:19,moderate:20,major:21}},
 SIGN4:{river:'Passaic River',short:'Passaic, Singac',place:'above Singac',nws:/Passaic River above Singac/i,spot:[40.89444,-74.26611],at:'Singac',usgs:'01389010',color:'--r2',st:{action:7,minor:8.5,moderate:10,major:12}}
};
// A gauge upstream of town, for an early look at water on its way. It never affects the flood status, roads, chart or map.
export const UPRIVER={
 MAWN4:{river:'Ramapo River',short:'Ramapo, Mahwah',place:'at Mahwah',at:'Mahwah',usgs:'01387500',st:{action:7.5,minor:8,moderate:9,major:12}}
};
// The gauge on the brook that runs through town. It has no official flood stage or forecast, so the page shows its level and never a flood category. It never affects the flood status.
// `most` is the highest believable reading: the record since 2011 is 10.65 ft, on December 19, 2023. Anything above it is a sensor fault and is left out.
export const BROOK={
 LNPN4:{at:'Beaver Dam Brook',usgs:'01388700',st:{},dec23:10.65,most:20}
};
// Gauges just below dams on the rivers that feed the Pompton. They measure flow in cubic feet a second and don't affect the flood status.
// `fast` is the climb over three hours that opens the dam section by itself. README, "Upstream dam gauges", says how it was picked.
export const DAMS={
 DAM:{name:'Charlotteburg Dam',river:'Pequannock River',usgs:'01382385',fast:300},   // Pequannock River at Green Pond Junction
 RAM:{name:'Pompton Lakes Dam',river:'Ramapo River',usgs:'01388000',fast:1000},     // Ramapo River at Pompton Lakes, about 450 feet below the dam
 WAN:{name:'Wanaque Reservoir',river:'Wanaque River',usgs:'01387000',fast:300}     // Wanaque River at Wanaque, about 750 feet below Raymond Dam
};
export const RANK=['none','action','minor','moderate','major'];
export const WORD={none:'No flooding',action:'Near flood stage',minor:'Minor flooding',moderate:'Moderate flooding',major:'Major flooding'};
// How each category lines up with the page's overall status colors.
export const TONE={none:'green',action:'yellow',minor:'orange',moderate:'red',major:'red'};
