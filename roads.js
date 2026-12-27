// Road lines for the map, from US Census TIGERweb (public domain). Each line is a list of [lat, lon].
const f=a=>a.map(l=>l.map(([x,y])=>[y,x]));
const twoBridges=f([[[-74.27789,40.89908],[-74.27691,40.89848],[-74.27552,40.89733],[-74.27493,40.89735],[-74.27273,40.89787],[-74.27241,40.89796]],[[-74.27385,40.89918],[-74.27354,40.89868],[-74.27273,40.89787],[-74.2728,40.89725]],[[-74.27789,40.89908],[-74.27658,40.89886],[-74.27471,40.89919],[-74.27385,40.89918],[-74.2729,40.89917]],[[-74.28769,40.90978],[-74.28643,40.90887],[-74.28563,40.90799],[-74.28414,40.90479],[-74.28368,40.9045],[-74.28232,40.90415],[-74.2816,40.90372],[-74.28041,40.90244],[-74.27911,40.8999],[-74.27789,40.89908]]]);
const lincoln=f([[[-74.27401,40.89918],[-74.27389,40.90368],[-74.2758,40.90462],[-74.27644,40.9052],[-74.27551,40.90582],[-74.27477,40.90615],[-74.27466,40.90635]]]);
const wayne=f([[[-74.26957,40.91455],[-74.26678,40.91164],[-74.26458,40.90786]],[[-74.27152,40.91438],[-74.27138,40.9141],[-74.26785,40.91029],[-74.26738,40.90846],[-74.26745,40.9081]],[[-74.2605,40.88516],[-74.25768,40.88367],[-74.25694,40.8835],[-74.25602,40.88358],[-74.25267,40.88479],[-74.25062,40.88579],[-74.24724,40.88872]]]);
const pequannock=f([[[-74.28157,40.94442],[-74.2797,40.9468],[-74.27886,40.9498],[-74.27865,40.95122],[-74.27886,40.95154]]]);
const shady=f([[[-74.28054,40.94574],[-74.28138,40.94649]],[[-74.28093,40.94688],[-74.28103,40.94676],[-74.27982,40.9466]],[[-74.28082,40.94676],[-74.27997,40.94975]]]);
const roosevelt=f([[[-74.27886,40.9498],[-74.27865,40.95122],[-74.27886,40.95154]]]);
const rt23=f([[[-74.28066,40.95454],[-74.27953,40.9528],[-74.27773,40.95121],[-74.27593,40.9494],[-74.27461,40.94693],[-74.27291,40.94546],[-74.26981,40.93891],[-74.26922,40.93625],[-74.26796,40.92174],[-74.26743,40.92007],[-74.26585,40.9169],[-74.2651,40.91357]]]);
const rt46=f([[[-74.28032,40.88738],[-74.26955,40.89124],[-74.26561,40.89238]]]);
const riverside=f([[[-74.26465,40.89254],[-74.26437,40.89152],[-74.26425,40.8911],[-74.26417,40.89056],[-74.26406,40.88979],[-74.2639,40.8886],[-74.26376,40.8877],[-74.26356,40.88732],[-74.26329,40.887],[-74.2627,40.88657],[-74.26089,40.8854],[-74.25994,40.8848],[-74.2587,40.88416],[-74.25756,40.88363]]]);
const littleFalls=f([[[-74.24082,40.88601],[-74.24142,40.88863],[-74.24197,40.89112],[-74.24207,40.89162],[-74.24224,40.89187]],[[-74.24257,40.88637],[-74.24259,40.88686],[-74.24267,40.88706],[-74.24319,40.88836],[-74.24371,40.88965]]]);

// Gauge, level in feet, place, what the National Weather Service says happens, road lines. A sixth value is the level where a later row on the same area takes over.
// The Little Falls list leaves out what the National Weather Service says for Paterson and Hawthorne, and nuisance flooding at Hoffman Grove from 6 ft.
export const ROADS=[
 ['PPPN4',17,'Route 23 exit ramp at Alexander Avenue, and Pequannock Avenue at Roosevelt Street','Impassable',roosevelt],
 ['PPPN4',18,'Pequannock Avenue at Shady Street, and West View Road and Lower Riverview in Wayne','First evacuations begin',pequannock.concat(shady)],
 ['PPPN4',18.5,'Route 23, north and south','Closed',rt23],
 ['PPPN4',19,'Low-lying parts of Wayne, Pequannock and Pompton Lakes','Widespread flooding'],
 ['PINN4',19,'Two Bridges Road toward Lincoln Park and Wayne','Closed',twoBridges],
 ['PINN4',21,'Route 46 East in Wayne','Shut down',rt46],
 ['SIGN4',8.5,'Lincoln Boulevard, Lincoln Park','Can flood as water backs up the Pompton',lincoln],
 ['SIGN4',8.5,'Fairfield Road, Fayette Avenue, Riveredge Road, Hobson Avenue and Riverlawn Drive in Wayne','Can flood',wayne],
 ['SIGN4',10,'Portions of Lincoln Park, and the Meadows Golf Club','Impassable; golf club floods'],
 ['SIGN4',13,'Lincoln Park between the Meadows Golf Club and the Pompton River','Flooding increases and spreads'],
 ['LTFN4',6.5,'Low-lying areas near Two Bridges in Wayne','Flooded',null,9],
 ['LTFN4',7,'Lincoln Park, Wayne and Little Falls','Minor flooding begins',null,9],
 ['LTFN4',8,'"Old" Wayne','Flooding',null,9],
 ['LTFN4',8.5,'Fairfield','Widespread flooding'],
 ['LTFN4',9,'Lincoln Park and Wayne','At this level, widespread flooding and many evacuations'],
 ['LTFN4',9.5,'Route 46 in Wayne','Can close',rt46],
 ['LTFN4',9.5,'Riverside Drive in Wayne','Floods',riverside],
 ['LTFN4',9.5,'William Street and Zeliff Avenue in Little Falls','Homes take on water',littleFalls],
 ['LTFN4',10.5,'Route 23, Willowbrook Mall, and businesses along Route 46 in Wayne','Flooding']
];
