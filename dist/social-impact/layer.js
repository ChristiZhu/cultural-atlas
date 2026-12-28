import {cities} from '../scripts/city-data.js';
import {t,isChinese,getLanguage,setLanguage} from '../scripts/i18n.js';
import {api} from './config.js';
import {makePin,pinScale} from './pin.js';
import {placePins} from './placement.js';
import {esc,titleFor,credit,categories} from './ui.js';
import {expand} from './reader.js';
import {excerpt} from './reading.js';

const scene=document.querySelector('#guangzhou');
const surface=scene.querySelector('.map-art');
const local=(en,zh)=>isChinese()?zh:en;
const category=key=>categories()[key];
const limit=(value,min,max)=>Math.max(min,Math.min(max,value));
let active,tip,request,stored;

// The paper label and the reader stay in screen pixels, outside the camera transform.
function position({pin,box}){
  const r=pin.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
  const w=box.offsetWidth,h=box.offsetHeight,pad=12;
  if(!r.width||x<0||y<0||x>innerWidth||y>innerHeight){
    if(box===active?.box)dismiss();else hideTip();
    return;
  }
  const right=r.right+pad,left=r.left-pad-w,above=r.top-h-16,below=r.bottom+pad;
  const header=scene.querySelector('nav').getBoundingClientRect().bottom+8;
  const top=innerHeight>h+header+pad?header:pad;
  let a=x-w/2,b=above;
  if(box===active?.box&&(right+w<=innerWidth-pad||left>=pad)){
    a=right+w<=innerWidth-pad?right:left;b=y-h/2;
  }else if(above<top&&innerHeight-below>r.top-top)b=below;
  box.style.left=Math.round(limit(a,pad,innerWidth-w-pad))+'px';
  box.style.top=Math.round(limit(b,top,innerHeight-h-pad))+'px';
}
function align(){
  if(stored?.layout)stored.layout();
  if(active)position(active);
  if(tip)position(tip);
}
const resize=new ResizeObserver(align);
const camera=new MutationObserver(align);
resize.observe(surface);
window.addEventListener('resize',align);
document.addEventListener('scroll',align,true);
function hideTip(){
  if(!tip)return;
  resize.unobserve(tip.box);tip.box.remove();tip=null;
}
function showTip(pin,item){
  if(active?.pin===pin||tip?.pin===pin)return;
  hideTip();
  const box=document.createElement('div');
  box.className='voice-tip';box.setAttribute('aria-hidden','true');box.dataset.userContent='';
  box.textContent=titleFor(item);
  pin.closest('.scene').append(box);
  tip={box,pin};resize.observe(box);align();
}
function dismiss(focus=false){
  if(!active)return;
  const {pin,box,controller,dialog}=active;
  active=null;
  if(dialog){dialog.close();dialog.remove();}
  controller.abort();resize.unobserve(box);box.remove();
  pin.setAttribute('aria-expanded','false');
  pin.removeAttribute('aria-controls');
  if(focus&&pin.isConnected)pin.focus({preventScroll:true});
}
function summary(row){
  const text=excerpt(row).replace(/\s+/g,' ').trim();
  const length=/[\u3400-\u9fff]/u.test(text)?46:108;
  const chars=Array.from(text);
  if(chars.length<=length)return esc(text);
  const leading=chars.slice(0,length).join('').trimEnd();
  const end=leading.lastIndexOf(' ');
  return esc((end>length*.7?leading.slice(0,end):leading)+'…');
}
async function open(pin,items,index=0){
  const item=items[index];
  hideTip();
  if(active?.pin===pin&&active.index===index)return dismiss(true);
  dismiss();
  const box=document.createElement('section'),controller=new AbortController();
  box.className='voice-popup';box.id='voice-popup';box.dataset.userContent='';
  box.setAttribute('role','dialog');box.setAttribute('aria-labelledby','voice-title');
  box.innerHTML=`<button class="voice-close" type="button" aria-label="${local('Close','关闭')}">×</button>
    <div class="voice-head"><img alt="" width="76" height="76" src="${api}gallery/${item.id}/0/thumb">
    <div><h2 id="voice-title">${esc(titleFor(item))}</h2>
    <p>${t(item.city.name)} · ${category(item.category)}</p></div></div>
    <div class="voice-story" aria-live="polite">${local('Opening story…','正在打开故事…')}</div>`;
  const close=box.querySelector('button'),body=box.querySelector('.voice-story');
  close.onclick=()=>dismiss(true);
  pin.setAttribute('aria-expanded','true');pin.setAttribute('aria-controls',box.id);
  pin.closest('.scene').append(box);
  active={pin,box,controller,index};
  resize.observe(box);align();close.focus({preventScroll:true});
  try{
    const row=(await read('gallery/'+item.id,controller)).item;
    if(active?.box!==box)return;
    if(!row?.featured||row.id!==item.id||row.city!==item.city.id){dismiss();refresh();return;}
    body.innerHTML=`<p>${summary(row)}</p>
     <small>${esc(credit(row))}</small>
     <div class="voice-actions"><button class="voice-expand" type="button">${local('View Perspective','阅读完整故事')}</button>
     ${items.length>1?`<button type="button" class="voice-next">${local('Next','下一篇')} · ${index+1}/${items.length}</button>`:''}</div>`;
    body.querySelector('.voice-expand').onclick=()=>{
      if(active?.box!==box||active.dialog)return;
      active.dialog=expand(row,box,()=>{
        if(!active||active.box!==box)return;
        active.dialog=null;
        box.style.visibility='';
        position(active);
        body.querySelector('.voice-expand').focus({preventScroll:true});
      });
    };
    const next=body.querySelector('.voice-next');
    if(next)next.onclick=()=>open(pin,items,(index+1)%items.length);
    align();
  }catch{
    if(active?.box===box)body.textContent=local('This story is unavailable.','这篇故事暂时无法查看。');
  }
}

function bind(pin,items){
  const item=items[0];
  pin.classList.add('voice-pin');
  pin.dataset.voiceId=item.id;
  pin.setAttribute('aria-label',t('Community Voices')+' · '+titleFor(item)+(items.length>1?' +'+(items.length-1):''));
  pin.setAttribute('aria-expanded','false');pin.setAttribute('aria-haspopup','dialog');
  pin.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch')showTip(pin,item);});
  pin.addEventListener('focus',()=>showTip(pin,item));
  const leave=()=>{if(tip?.pin===pin)hideTip();};
  pin.addEventListener('pointerleave',leave);pin.addEventListener('blur',leave);
  pin.addEventListener('pointerdown',event=>event.stopPropagation());
  pin.addEventListener('click',event=>{event.stopPropagation();open(pin,items);});
  if(pin.tagName==='g'){
    pin.dataset.kind=item.category;
    pin.setAttribute('tabindex','0');pin.setAttribute('role','button');
    pin.addEventListener('keydown',event=>{
      if(['Enter',' '].includes(event.key)){
        event.stopPropagation();event.preventDefault();
        if(!event.repeat)open(pin,items);
      }
    });
  }
  return pin;
}
document.addEventListener('keydown',event=>{
  if(active?.dialog||event.key!=='Escape'||(!active&&!tip))return;
  event.stopPropagation();event.preventDefault();
  dismiss(true);hideTip();
},true);
for(const name of ['pointerdown','focusin'])document.addEventListener(name,event=>{
  if(active&&!active.dialog&&!active.box.contains(event.target)&&!event.target.closest('.voice-pin,.map-zoom,.voice-reader'))dismiss();
},true);
window.addEventListener('pagehide',()=>{dismiss();hideTip();});

function cityLayer(world,items){
  const layer=document.createElementNS(world.namespaceURI,'g');
  layer.dataset.perspectives='';layer.dataset.userContent='';
  const selected=scene.dataset.category;
  const visible=items.filter(item=>!selected||selected==='all'||selected===item.category);
  if(!visible.length)return;
  const {geography,id}=visible[0].city;
  const official=[...world.querySelectorAll('.marker-hit')].map(n=>n.getBBox());
  const base=pinScale(id);
  world.append(layer);
  let pins=[],lastWidth;
  stored.layout=()=>{
    const scale=world.getScreenCTM()?.a;
    if(!scale)return;
    // Layout is calculated at the unzoomed SVG scale, never the camera scale.
    const unit=world.ownerSVGElement.getScreenCTM()?.a;
    if(!unit)return;
    if(lastWidth!==unit){
      lastWidth=unit;
      const size=Math.max(base,12/(44*unit));
      const groups=placePins(visible,geography,official,size,matchMedia('(pointer:coarse)').matches?3.8/unit:1/unit);
      const previous=new Map(pins.map(p=>[p.items.map(item=>item.id).join(),p]));
      pins=groups.map(group=>{
        const old=previous.get(group.items.map(item=>item.id).join());
        const pin=old?.pin||bind(makePin(geography,group.items[0],id),group.items);
        if(!old){
          pin.firstElementChild.removeAttribute('transform');
          layer.append(pin);
        }
        return {...group,pin};
      });
      for(const {pin} of previous.values()){
        if(pins.some(p=>p.pin===pin))continue;
        if(active?.pin===pin)dismiss();
        if(tip?.pin===pin)hideTip();
        pin.remove();
      }
    }
    const size=Math.max(base,12/(44*Math.max(scale,unit)));
    for(const {pin,x,y} of pins)pin.setAttribute('transform',`translate(${x} ${y}) scale(${size})`);
  };
  stored.layout();
  camera.observe(world,{attributes:true,attributeFilter:['transform']});
}
async function read(path,controller){
  const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(10000)]);
  const response=await fetch(api+path,{signal,credentials:'omit',cache:'no-store'});
  if(!response.ok)throw Error();
  return response.json();
}
function clear(){
  dismiss();hideTip();camera.disconnect();
  surface.querySelector('[data-perspectives]')?.remove();
  stored=null;
}
async function refresh(){
  if(document.hidden)return;
  const world=scene.classList.contains('scene--active')&&surface.querySelector('.map-world');
  request?.abort();
  if(stored?.world!==world)clear();
  if(!world)return;
  const controller=request=new AbortController();
  const city=cities[scene.dataset.city];
  try{
    const {items}=await read('markers?city='+city.id,controller);
    if(controller.signal.aborted||!world.isConnected)return;
    const visible=items.filter(item=>/^[0-9a-f-]{36}$/.test(item.id)&&category(item.category)&&
      [item.x,item.y].every(n=>Number.isFinite(n)&&n>=0&&n<=1)).map(item=>({...item,city}));
    const key=JSON.stringify(visible)+document.documentElement.lang+scene.dataset.category;
    if(stored?.key===key)return;
    clear();stored={world,key};
    if(visible.length)cityLayer(world,visible);
  }catch{
    if(!controller.signal.aborted)clear();
  }
}
// Retain the current Atlas history entry across the document boundary. The city
// camera and category are already restored by city-map.js.
document.addEventListener('click',event=>{
  const link=event.target.closest('[data-voices],.impact-invitation,.voice-more');
  if(!link||event.ctrlKey||event.shiftKey||event.altKey||event.metaKey)return;
  const url=link.href||new URL('./social-impact/#impact',location.href).href;
  const source=link.closest('.scene')||active?.pin.closest('.scene');
  const context={id:source?.id,y:source?.scrollTop};
  if(source?.id==='community'){
    context.filter=source.querySelector('[data-community-city][aria-pressed=true]')?.dataset.communityCity;
    context.count=source.querySelectorAll('.community-card').length;
  }
  history.replaceState({...history.state,voicesContext:context},'');
  try{sessionStorage.setItem('voices-entry',JSON.stringify({url,when:Date.now()}));}catch{}
},true);
window.addEventListener('pageshow',async event=>{
  if(event.persisted){
    try{
      const lang=localStorage.getItem('cultural-atlas-language')==='zh'?'zh':'en';
      if(getLanguage()!==lang)await setLanguage(lang);
    }catch{}
  }
  const context=history.state?.voicesContext;
  if(!context)return;
  const view=document.getElementById(context.id);
  if(!view)return;
  const restore=()=>{
    if(!view.classList.contains('scene--active'))return;
    observer.disconnect();
    view.scrollTop=context.y;
  };
  const observer=new MutationObserver(restore);
  observer.observe(view,{attributes:true,attributeFilter:['class']});restore();
});
new MutationObserver(refresh).observe(surface,{childList:true});
const observer=new MutationObserver(refresh);
observer.observe(scene,{attributes:true,attributeFilter:['class','data-category']});
for(const event of ['pageshow','atlas:language','focus'])window.addEventListener(event,refresh);
document.addEventListener('visibilitychange',refresh);
setInterval(refresh,30000);
refresh();
