// The simplified view: closed roads, the two rivers in words, and nothing to work out. The status box above it and the official warnings below it are the same ones the detailed view shows.
// It reads the page's own rules (status.js), so the two views can't disagree. The functions that choose the words don't touch the page, so tests can run them.
import {$,esc,icon,tag,when,quarter,used} from './util.js';
import {RANK,TONE,WORD} from './gauges.js';
import * as S from './status.js';

// "Near flood stage" is a gauge term. The official words for actual flooding stay as they are, so they match the warnings.
export const PLAIN={...WORD,action:'Close to flooding'};
const LOCAL=/Lincoln Park/;

// One river, from all its gauges: the worst level now, which way it's going and what's forecast.
export function river(name,all,now=Date.now()){
 const live=all.filter(g=>g.now&&now-g.now[0]<=S.LIMIT.reading),rank=c=>RANK.indexOf(c||'none');
 if(!live.length)return{name,step:-1,tone:'gray',word:'No current reading',move:'',next:'That doesn\'t mean there is no risk.'};
 const g=live.reduce((a,b)=>rank(b.nc)>rank(a.nc)?b:a),step=rank(g.nc);
 // Any gauge still rising speaks for the river, so one that has peaked can't make the whole river look better than it is.
 const up=live.filter(x=>x.trend==='rising'),move=up.length?'rising':live.every(x=>x.trend==='falling')?'falling':'steady';
 const due=all.filter(x=>x.pk&&!x.passed&&x.pk[1]>(x.now?.[1]??-1)+.02),worst=due.reduce((n,x)=>Math.max(n,rank(x.pc)),-1),blind=all.filter(x=>!x.ahead.length);
 let next;
 if(worst>step){
  const c=RANK[worst],t=due.filter(x=>rank(x.pc)===worst).map(x=>S.cross(x,x.st[c]).at??x.pk[0]).sort((a,b)=>a-b)[0];
  next=`${PLAIN[c]} is forecast by about ${when(quarter(t))}.`;
 }else if(due.length){const p=due.sort((a,b)=>b.pk[0]-a.pk[0])[0];next=p.open?'It\'s forecast to still be rising when the forecast ends.':`It's forecast to peak about ${when(quarter(p.pk[0]))}.`}
 else if(blind.length===all.length)next='There\'s no forecast right now. That doesn\'t mean there is no risk.';
 else{const a=all.map(x=>x.again).filter(Boolean).sort((a,b)=>a.to[0]-b.to[0])[0];next=a?`It's forecast to rise again after ${when(quarter(a.from[0]))}.`:step>0||move==='falling'?'Roads can stay flooded after a river drops.':'No flooding is forecast.'}
 if(up.some(x=>x.over||x.fast))next=`It's rising faster than forecast. ${next}`;
 return{name,step,tone:TONE[g.nc],word:PLAIN[g.nc],move,next};
}
export const rivers=(M,now)=>[river('Pompton River',[M.PPPN4],now),river('Passaic River',[M.SIGN4,M.PINN4,M.LTFN4],now)];

// Places in town that the National Weather Service lists at a level the river has reached, or is forecast to reach. Never a confirmed closure.
// The general lines that a worse one later replaces (`until`) are left out: the river's own flood level already says as much.
export function places(rows){
 const a=rows.filter(r=>LOCAL.test(r.name)&&!r.rule&&!r.until);
 return{now:a.filter(r=>r.k===0),later:a.filter(r=>r.k===1)};
}

const MOVE={rising:['M12 3 21 14H15V21H9V14H3Z','Rising'],falling:['M12 21 3 10H9V3H15V10H21Z','Falling'],steady:['M21 12 12 4V9H3V15H12V20Z','Holding steady']};
export function draw({M,rows,news}){
 const {official=[],failed=false,ready=false}=news||{},shut=S.notices(official).filter(n=>!S.reopened(n)),call='<a href="tel:+19736940401">973-694-0401</a>';
 const none=failed?'':ready?`<p><b>No official closures are listed right now.</b> Roads can still be flooded, so don't count on every road being open.</p>`:'<p>Checking for closed roads.</p>';
 $('sclosed').innerHTML=`${failed?`<p class="flag">${shut.length?'This list may be out of date.':'Closed roads couldn\'t be loaded.'} Call ${call} to check a road.</p>`:''}${shut.length?`<ul class="shut">${shut.map(n=>`<li>${icon('red',26)}<div><b>${esc(n.road)}</b><p>${esc(n.status.replace(/[\s.]+$/,''))}.</p><p class="soft">${esc(n.source)}, ${when(n.t)}${n.link?`. <a href="${esc(n.link)}">See the notice</a>`:''}</p></div></li>`).join('')}</ul>`:none}`;
 const p=places(rows),li=r=>`<li><b>${esc(r.name)}</b><span>${r.k?`${/^About/.test(r.t)?`Possible from ${esc(r.t.replace('About','about'))}`:esc(r.t)}: ${esc(r.what.replace(/^At this level, /,'').replace(/^[A-Z](?=[a-z])/,c=>c.toLowerCase()))}`:`${esc(S.listedAs(r))}${r.was?'. The river has dropped, but it can still be flooded':''}`}.</span></li>`;
 $('smaybe').innerHTML=p.now.length+p.later.length?`<h3>May also be flooded</h3><p class="soft">${tag('Calculated')} <i class="dis">Worked out from the river levels. Nobody has confirmed these.</i></p><ul class="maybe">${p.now.map(li).join('')}${p.later.map(li).join('')}</ul>`:'';
 const html=rivers(M).map(r=>`<article class="rv" data-river="${r.name}"><h3>${r.name}</h3><p class="word">${icon(r.tone,26)}${r.word}${r.step>0?' now':''}</p>
 <div class="steps" aria-hidden="true">${RANK.map((c,i)=>`<i class="${i<=r.step?`on t-${r.tone}`:''}"></i>`).join('')}</div><p class="ends" aria-hidden="true"><span>No flooding</span><span>Major flooding</span></p>
 ${r.move?`<p class="move"><svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="${MOVE[r.move][0]}" fill="currentColor"/></svg>${MOVE[r.move][1]}</p>`:''}<p>${esc(r.next)}</p>
 ${opener(r.name,open.has(r.name))}<div class="gd" id="${idOf(r.name)}"${open.has(r.name)?'':' hidden'}>${Object.values(M).filter(g=>g.river===r.name).map(gauge).join('')}<p class="soft"><i class="dis">Feet are measured at each gauge. They aren't how deep the water is on a street.</i></p></div></article>`).join('');
 // Drawn again only when something changed, so nobody loses their place. If the button they were on is redrawn, they stay on it.
 const box=$('srivers');if(html===drawn)return;const on=box.contains(document.activeElement)&&document.activeElement.closest('.rv')?.dataset.river;
 box.innerHTML=drawn=html;if(on)box.querySelector(`[data-river="${on}"] .gdb`)?.focus({preventScroll:true});
}

// Tapping a river, or its button, opens the numbers from each of its gauges.
const open=new Set(),idOf=name=>`gd-${name.split(' ')[0].toLowerCase()}`;let drawn='';
const opener=(name,on)=>`<button type="button" class="gdb" aria-expanded="${on}" aria-controls="${idOf(name)}">${on?'Hide':'Show'} gauge details<span class="vh"> for the ${name}</span></button>`;
export function gauge(g){
 const n=g.now,{p,past,label}=S.peak(g),row=(t,v)=>`<div><dt>${t}</dt><dd>${v}</dd></div>`,c=p&&S.cat(g,p[1]);
 return `<section class="g1"><h4>At ${esc(g.at)}</h4>${S.notes(g).map(f=>`<p class="flag">${esc(f)}</p>`).join('')}<dl>
 ${row('Water level now',n?`<b>${n[1].toFixed(2)} ft</b>, ${g.trend==='steady'?'holding steady':`${g.trend} ${Math.abs(g.rate).toFixed(2)} ft an hour`}<br>${PLAIN[g.nc]}<span class="src">${tag('Observed')} ${when(n[0])}, USGS</span>`:'<b>No current reading.</b> That doesn\'t mean there is no risk.')}
 ${row(p?label:'Forecast',p?`<b>${p[1].toFixed(1)} ft</b>, ${past?'':'about '}${when(quarter(p[0]))}<br>${PLAIN[c]}<span class="src">${tag('Forecast')} National Weather Service${g.issued?`, issued ${when(g.issued)}`:''}</span>`:'<b>No current forecast.</b> That doesn\'t mean there is no risk.')}
 ${row('Flooding starts at',`<b>${g.st.minor} ft</b>`)}${row('Major flooding starts at',`<b>${g.st.major} ft</b>`)}</dl>
 <p><a href="https://water.noaa.gov/gauges/${g.id.toLowerCase()}">Official gauge page</a></p></section>`;
}
export function toggle(name){
 const box=[...document.querySelectorAll('#srivers .rv')].find(a=>a.dataset.river===name);if(!box)return;
 const on=!open.has(name);on?open.add(name):open.delete(name);drawn='';
 box.querySelector('.gd').hidden=!on;const b=box.querySelector('.gdb');b.setAttribute('aria-expanded',on);b.firstChild.data=`${on?'Hide':'Show'} gauge details`;if(on)used('Simplified view: gauge details opened');
}
globalThis.document?.addEventListener?.('click',e=>{
 const box=e.target.closest?.('#srivers .rv');if(!box||e.target.closest('.gd,a')||String(getSelection?.()||''))return;toggle(box.dataset.river);
});
