// The December 2023 flood, to compare with the one on the page now. These readings are final, so they're kept here and nothing extra is downloaded.
// Levels: USGS gauge heights marked Approved, one an hour from noon Dec 17, 2023, in hundredths of a foot. They stop at 9 PM Dec 27, when the next storm began to raise the rivers.
// Rain: hourly totals from the National Weather Service station at Caldwell airport, about 3.5 miles away. The Lincoln Park rain gauge has no 2023 readings.
import {DAMS,GAUGES} from './gauges.js';
import {cross} from './status.js';
import {H} from './util.js';

const FROM=Date.parse('2023-12-17T12:00:00-05:00'),RAIN_FROM=Date.parse('2023-12-17T12:53:00-05:00');
const LEVELS={
 PPPN4:'951 950 950 951 952 954 956 956 956 958 963 969 983 1001 1029 1072 1144 1310 1480 1606 1710 1787 1856 1914 1962 1999 2033 2061 2084 2101 2112 2117 2121 2121 2119 2117 2111 2104 2093 2082 2067 2053 2038 2022 2004 1986 1965 1945 1925 1902 1877 1857 1838 1816 1789 1762 1742 1725 1708 1683 1655 1636 1620 1602 1579 1551 1533 1523 1514 1503 1477 1451 1442 1439 1436 1432 1427 1422 1405 1384 1378 1375 1373 1370 1366 1362 1338 1325 1324 1323 1323 1320 1317 1315 1311 1307 1302 1296 1290 1258 1251 1251 1252 1251 1250 1246 1243 1238 1234 1230 1225 1221 1216 1211 1207 1202 1197 1193 1188 1184 1179 1169 1140 1140 1143 1144 1143 1142 1140 1138 1134 1132 1129 1125 1122 1119 1116 1113 1110 1107 1105 1102 1099 1097 1095 1092 1090 1087 1085 1083 1081 1079 1077 1075 1073 1071 1069 1068 1066 1064 1063 1061 1059 1057 1056 1055 1054 1053 1052 1050 1049 1048 1047 1046 1044 1043 1041 1040 1039 1037 1036 1035 1034 1032 1031 1030 1029 1028 1027 1026 1026 1025 1023 1022 1021 1020 1019 1018 1016 1015 1014 1013 1013 1011 1011 1010 1009 1008 1007 1006 1005 1004 1003 1002 1001 1001 1000 999 998 997 996 995 994 993 992 991 990 989 988 987 987 986 985 985 984 983 983 982 982 982 982 982 982 981 981 980 980 980 979 979',
 SIGN4:'520 519 519 520 520 520 520 520 519 521 532 538 554 572 602 642 686 721 744 784 801 816 832 847 860 876 889 903 923 936 952 970 980 998 1013 1026 1039 1051 1065 1077 1087 1101 1116 1125 1138 1144 1158 1166 1176 1186 1190 1195 1204 1208 1216 1221 1222 1225 1232 1226 1237 1236 1243 1240 1238 1239 1241 1239 1235 1232 1233 1233 1231 1226 1226 1226 1220 1215 1217 1210 1207 1206 1200 1200 1193 1191 1186 1181 1182 1175 1171 1169 1164 1161 1154 1152 1150 1142 1138 1139 1134 1131 1125 1122 1118 1111 1108 1103 1102 1098 1094 1087 1085 1079 1075 1069 1068 1064 1055 1054 1048 1044 1039 1038 1032 1027 1020 1015 1011 1006 1004 997 993 989 985 979 978 971 967 963 961 957 951 944 943 938 934 932 926 922 919 916 910 907 903 896 892 889 886 880 877 873 864 860 861 859 853 849 847 841 836 832 829 825 822 817 815 810 806 802 796 795 788 788 782 780 776 771 769 764 760 757 753 750 746 744 740 734 732 728 726 722 716 713 711 708 705 701 698 695 690 689 685 681 678 675 672 670 667 664 661 658 655 652 650 647 644 641 639 636 633 631 628 626 622 621 618 617 614 612 610 609 607 604 602 601 599 597 595 594',
 PINN4:'1763 1761 1761 1761 1761 1760 1760 1759 1759 1759 1761 1763 1766 1771 1778 1789 1803 1816 1831 1853 1870 1887 1903 1914 1925 1935 1944 1953 1962 1972 1980 1989 2000 2009 2019 2029 2039 2048 2057 2066 2073 2082 2089 2096 2102 2108 2114 2118 2123 2127 2131 2135 2138 2140 2143 2144 2146 2148 2149 2151 2151 2152 2152 2152 2152 2152 2152 2152 2151 2150 2149 2148 2147 2145 2144 2142 2141 2139 2138 2136 2134 2132 2130 2128 2126 2125 2122 2120 2118 2115 2113 2111 2109 2107 2105 2102 2100 2098 2095 2093 2091 2088 2086 2083 2081 2078 2076 2074 2071 2069 2066 2064 2062 2059 2056 2054 2052 2049 2046 2044 2042 2039 2037 2035 2032 2030 2028 2026 2023 2021 2018 2016 2014 2011 2009 2007 2004 2002 2000 1998 1995 1992 1991 1988 1986 1984 1982 1980 1977 1975 1973 1970 1969 1967 1965 1962 1960 1958 1956 1954 1952 1950 1948 1946 1944 1942 1940 1938 1936 1934 1933 1930 1928 1927 1925 1923 1921 1919 1918 1915 1914 1912 1910 1908 1906 1904 1903 1901 1900 1897 1896 1894 1892 1890 1888 1887 1886 1884 1882 1881 1879 1877 1875 1874 1872 1870 1869 1867 1865 1863 1862 1860 1858 1856 1855 1853 1852 1850 1848 1847 1845 1843 1842 1841 1839 1837 1835 1834 1833 1831 1829 1827 1826 1825 1823 1822 1820 1818 1817 1815 1814 1812 1811 1809 1808 1806 1805 1803 1802 1801',
 LTFN4:'383 382 381 382 384 385 382 383 383 385 396 402 415 432 463 515 575 624 644 687 713 705 686 685 690 705 716 727 736 751 767 779 793 808 817 833 840 849 860 873 884 895 904 917 930 936 948 953 964 973 983 981 984 990 996 997 1004 1009 1014 1021 1020 1024 1023 1023 1028 1027 1026 1026 1025 1024 1019 1017 1016 1015 1014 1006 1006 1001 996 999 995 993 987 987 982 978 974 970 962 961 953 952 944 942 942 936 933 926 924 926 914 916 910 906 905 900 895 889 884 883 877 875 872 869 862 857 859 854 847 843 839 836 830 826 824 818 814 812 807 800 801 792 791 788 784 779 776 772 766 763 761 756 752 751 747 742 739 735 732 728 723 723 715 715 711 709 706 700 698 695 689 687 685 680 679 674 672 667 663 661 658 653 653 647 644 641 638 638 632 629 626 620 619 616 615 611 605 605 604 599 597 592 591 587 586 582 577 575 574 571 568 562 564 558 555 552 550 547 545 543 539 538 533 532 530 527 522 521 520 516 513 512 509 508 505 502 501 499 496 494 491 487 486 485 482 480 479 476 475 472 471 469 467 466 463 462 461 458 457 456'
};
const RAIN=[.05,.08,.05,0,.01,.02,.01,.1,.19,.14,.19,.27,.36,.51,.67,.48,.26,.79,.14,.06,.02,.03,.04,.15,.02];
export const PAST={
 name:'December 2023',
 start:Date.parse('2023-12-18T07:00:00-05:00'),   // The first Pompton reading at flood stage, 16 ft.
 levels:Object.fromEntries(Object.entries(LEVELS).map(([k,s])=>[k,s.split(' ').map((v,i)=>[FROM+i*H,v/100])])),
 rain:RAIN.map((v,i)=>[RAIN_FROM+i*H,v]),         // The start of each hour, and inches in it.
 // The highest 15-minute reading at each gauge.
 peak:{PPPN4:[Date.parse('2023-12-18T19:45:00-05:00'),21.21],SIGN4:[Date.parse('2023-12-20T02:00:00-05:00'),12.43],PINN4:[Date.parse('2023-12-20T00:45:00-05:00'),21.52],LTFN4:[Date.parse('2023-12-20T05:15:00-05:00'),10.29]},
 // Highest flow in cubic feet a second, marked Approved by USGS: below each upstream dam, and in the Pompton at Pompton Plains.
 flow:{DAM:[Date.parse('2023-12-18T17:00:00-05:00'),2550],RAM:[Date.parse('2023-12-18T16:50:00-05:00'),7990],WAN:[Date.parse('2023-12-21T04:55:00-05:00'),957],pompton:[Date.parse('2023-12-18T19:15:00-05:00'),16200]},
 release:null   // What Newark's records say about dam releases in this flood, once someone has them: {text:'...',link:'https://...'}. The dam section shows it.
};

// Both floods are lined up on the time the Pompton first rose to flood stage. The page holds only 72 hours of readings,
// so `track` also remembers that time and each gauge's highest level since. scripts/update-data.mjs saves it in data.json.
const KEEP=10*24*H,LEAD='PPPN4';
export const SEED={since:'2026-12-24T19:30:00Z',high:{PPPN4:['2026-12-25T10:45:00Z',19.01],DAM:['2026-12-24T21:30:00Z',1720],RAM:['2026-12-25T08:55:00Z',5860],WAN:['2026-12-26T07:05:00Z',1600]}};
export function track(gauges,old=SEED,now=Date.now(),dams=null){
 const age=old?now-Date.parse(old.since):-1,kept=age>=0&&age<KEEP?old:null,o=gauges?.[LEAD]?.observed||[],lv=GAUGES[LEAD].st.minor;
 // Two readings in a row at flood stage, so one bad reading can't start a flood.
 const since=kept?.since??o.find((p,i)=>i&&o[i-1][1]<lv&&p[1]>=lv&&o[i+1]?.[1]>=lv)?.[0];
 if(!since)return null;
 const high={};
 for(const id in GAUGES){
  const a=(gauges?.[id]?.observed||[]).filter(p=>p[0]>=since),was=kept?.high?.[id];
  // A remembered level counts only once it's older than the readings on hand, so a corrected reading replaces it.
  const best=a.reduce((m,p)=>!m||p[1]>m[1]?p:m,was&&(!a.length||was[0]<a[0][0])?was:null);
  if(best)high[id]=best;
 }
 // The flow below each dam, remembered the same way. It can peak before the Pompton reaches flood stage, so the day before counts too.
 const seeded=kept&&Date.parse(since)===Date.parse(SEED.since);
 for(const id in DAMS){
  const x=dams?.[id],was=kept?.high?.[id]??(seeded?SEED.high[id]:null),mine=x?.high&&Date.parse(x.high[0])>=Date.parse(since)-24*H?x.high:null,past=was&&!(x?.from&&was[0]>=x.from)?was:null;
  const top=[past,mine].filter(Boolean).sort((a,b)=>b[1]-a[1])[0];if(top)high[id]=top;
 }
 return{since,high};
}
// When this flood started: measured, or when the forecast says the Pompton will reach flood stage. Null when neither applies.
export const begin=(flood,M)=>flood?{t:Date.parse(flood.since)}:(at=>at?{t:at,ahead:true}:null)(cross(M[LEAD],GAUGES[LEAD].st.minor).at);
// This flood's highest level at a gauge, measured or forecast.
export function highest(g,flood){
 const h=flood?.high?.[g.id],m=h?[Date.parse(h[0]),h[1]]:g.o.reduce((a,p)=>!a||p[1]>a[1]?p:a,null);
 return g.pk&&(!m||g.pk[1]>m[1])?{t:g.pk[0],v:g.pk[1],tag:'Forecast'}:m?{t:m[0],v:m[1],tag:'Observed'}:null;
}
// Measured levels show hundredths, as USGS gives them. Forecasts come in tenths.
export const shown=h=>h.v.toFixed(h.tag==='Forecast'?1:2);
// "2.2 ft lower", for a level now against one from 2023.
export const against=(v,was)=>{const d=v-was;return Math.abs(d)<.05?'About the same':`${Math.abs(d).toFixed(1)} ft ${d<0?'lower':'higher'}`};
