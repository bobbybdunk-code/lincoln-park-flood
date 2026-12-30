// On phones the page splits into four views with a bar at the bottom. The full road list is a fifth, opened from the dashboard. On wider screens everything shows at once and the links scroll.
import {$,used} from './util.js';
export const phone=matchMedia('(max-width:819px)');
// The two switches in the header: detailed or simple, and light or dark. dress() in index.html reads the saved choices and sets both before anything is drawn.
const root=document.documentElement,heard=[];
export const simple=()=>root.dataset.mode==='simple';
export const onMode=f=>heard.push(f);
const save=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
function marks(){
 for(const b of document.querySelectorAll('.pick [data-mode]'))b.setAttribute('aria-pressed',(b.dataset.mode==='simple')===simple());
 for(const b of document.querySelectorAll('[data-hue]'))b.setAttribute('aria-pressed',b.dataset.hue===root.dataset.theme);
}
function pick(m){
 save('view',m);root.dataset.mode=m;   // Kept on the page too, for browsers that block storage.
 if(new URLSearchParams(location.search).has('view'))history.replaceState(null,'',location.pathname+location.hash);   // The choice just made beats the one in the link.
 globalThis.dress?.();marks();used(m==='simple'?'Simplified view opened':'Detailed view opened');
 if(location.hash)history.pushState(null,'',location.pathname);
 apply();scrollTo(0,0);for(const f of heard)f();
}
function hue(t){save('theme',t);globalThis.dress?.();root.dataset.theme=t;marks();used(t==='light'?'Light theme chosen':'Dark theme chosen')}
document.addEventListener('click',e=>{
 const b=e.target.closest?.('button[data-mode]'),c=e.target.closest?.('button[data-hue]');if(c)hue(c.dataset.hue);if(!b)return;
 if((b.dataset.mode==='simple')!==simple())pick(b.dataset.mode);if(!b.closest('.pick'))document.querySelector('.pick [aria-pressed=true]').focus();
});
matchMedia('(prefers-color-scheme:dark)').addEventListener('change',()=>{globalThis.dress?.();marks()});marks();
const VIEW={'#top':'dash','#warnings':'dash','#map-card':'map','#outlook':'outlook','#road-list':'roads','#community':'community','#reports':'community','#links':'community','#studies':'community'};   // #reports still works for links people have already shared.
const HOME={dash:'#top',map:'#map-card',outlook:'#outlook',community:'#community'};
const NAMES={map:'Flood map opened',outlook:'Outlook opened',community:'Community opened',roads:'Full road list opened'};
const links=()=>document.querySelectorAll('.top nav a');
function mark(){for(const a of links())if(phone.matches&&a.getAttribute('href')===(HOME[document.body.dataset.view]||HOME.dash))a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')}
const at={};let tapped=true;   // Where each view was scrolled to, so the back button returns to the same spot.
const keep=()=>{at[document.body.dataset.view]=scrollY;tapped=true};
function apply(){
 const h=location.hash,v=simple()||!h?'dash':VIEW[h],back=!tapped;tapped=false;if(!v)return;
 document.body.dataset.view=v;mark();if(NAMES[v])used(NAMES[v]);
 if(!phone.matches)return;
 if(back)scrollTo(0,at[v]||0);else if(!h||h===HOME[v])scrollTo(0,0);else $(h.slice(1)).scrollIntoView();
}
// Opens a view on phones. Does nothing on wider screens, where every section is already on the page.
export function go(v){if(!phone.matches||document.body.dataset.view===v)return;keep();history.pushState(null,'',HOME[v]);apply()}
document.addEventListener('click',e=>{if(e.target.closest?.('a[href^="#"]'))keep()},true);
addEventListener('hashchange',apply);phone.addEventListener('change',mark);
addEventListener('load',()=>{if(phone.matches&&Object.values(HOME).includes(location.hash))scrollTo(0,0)});
// Tapping the view you're already in goes back to its top.
for(const a of links())a.addEventListener('click',()=>{if(phone.matches&&a.getAttribute('href')===location.hash)scrollTo(0,0)});
apply();
