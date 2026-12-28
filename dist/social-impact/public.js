import {finishTurn,measure,flip,leaveStory} from './card.js';
import {bindArea} from './area.js';
import {storyBlock,bindStory} from './reading.js';
import {api} from './config.js';
import {t,el,esc,page,lang,header,turn,choices,places,city,categories,credits,credit,titleFor,locationFor,connectionFor,syncLanguage,request,errorText,proposalKey,
  notice,message,unavailable,letter,postage,photoSpread,bindPhotos} from './ui.js';

let lastGallery='',epoch=0,previews=[],filters={city:'',category:''},areaState;
let returnTo,opening;
history.scrollRestoration='manual';
const idPattern=/^[a-f0-9-]{36}$/;
const getRoute=()=>location.hash.slice(1).split('?')[0];
// Store only navigation state. Form drafts, private details and photos stay out of history.
let currentHash,restoring=false,scrollTimer;
const state=()=>history.state?.voices?history.state:null;
const query=()=>new URLSearchParams(location.hash.split('?')[1]);
function saveContext(){
  if(restoring||currentHash!==location.hash)return;
  const focus=el('.perspective:focus')?.dataset.id;
  history.replaceState({...state(),voices:true,y:scrollY,filters,focus},'');
}
function previousPage(){
  const nav=window.navigation;
  const previous=nav?.entries().find(entry=>entry.index===nav.currentEntry?.index-1);
  if(previous?.url){
    const url=new URL(previous.url);
    if(url.origin===location.origin&&[location.pathname,new URL('../',location.href).pathname].includes(url.pathname))return true;
  }
  return state()?.cameFromAtlas||state()?.internal;
}
function fallback(hash){
  history.replaceState({voices:true},'',hash);
  render();
}
function back(){
  if(previousPage())return history.back();
  const route=getRoute();
  if(route.startsWith('story/'))return closeStory();
  if(!route||route==='impact')return location.replace('../#corkboard');
  fallback('#impact');
}
if(!state()){
  let cameFromAtlas=false;
  try{
    const handoff=JSON.parse(sessionStorage.getItem('voices-entry'));
    sessionStorage.removeItem('voices-entry');
    cameFromAtlas=handoff?.url===location.href&&Date.now()-handoff.when<30000;
  }catch{}
  history.replaceState({voices:true,cameFromAtlas},'');
}
window.addEventListener('scroll',()=>{
  clearTimeout(scrollTimer);scrollTimer=setTimeout(saveContext,100);
},{passive:true});
document.addEventListener('click',event=>{
  if(event.target.closest('a, #voices-back'))saveContext();
},true);
window.addEventListener('pagehide',saveContext);
function mast(route){
  const section=route.startsWith('story/')?'gallery':route==='propose'?'submit':route;
  const active=entry=>section===entry?'aria-current="page"':'';
  header(`<a href="#impact" ${active('impact')}>${t('Community Voices','社区视角')}</a>
    <a href="#gallery" ${active('gallery')}>${t('Perspectives','物件故事')}</a>
    <a href="#submit" ${active('submit')}>${t('Share a story','参与投稿')}</a>`,()=>{
      if(el('#contribute'))return form(route==='propose',true);
      saveContext();render();
    });
  el('#mast .logo').insertAdjacentHTML('afterend',`<div class="voices-nav">
    <button id="voices-back" type="button">← ${t('Back','返回')}</button>
    <a href="../#corkboard">${t('Main Menu','主菜单')}</a></div>`);
  el('#voices-back').onclick=back;
}
function landing(){
  turn(t('Community Voices','社区视角'),`<div class="cover"><section class="hero">
    <div><p class="index">${t('Community Perspective Submissions','社区视角征集')}</p>
     <h1>${t('Community Voices','社区视角')}</h1>
     <p class="subtitle">${t('Everyday objects. Personal stories. Different perspectives.','日常物件，个人故事，不同视角。')}</p>
     <p class="note">${t('What object brings a city back to you? A bowl from the breakfast stall, a kite above the rooftops, a stool outside a familiar shop. Share a photograph and the memory it holds.','什么物件会让你想起一座城市？早餐摊的一只碗、屋顶上空的风筝、熟悉的店门口的一张矮凳。用一张照片，讲讲你和它的故事。')}</p>
     <a class="browse" href="#gallery">${t('Explore Community Perspectives','浏览社区视角')}</a></div>
    ${postage()}
   </section>
   <section class="paths">
    <a href="#submit"><span class="index">01 <span class="dash"></span> ${t('Existing cities','已有城市')}</span>
     <h2>${t('Share a local object','分享身边的物件')}</h2>
     <p>${t('Tell a story from Guangzhou, Shanghai, Beijing, Taiyuan or Dehong.','分享你在广州、上海、北京、太原或德宏的故事。')}</p></a>
    <a href="#propose"><span class="index">02 <span class="dash"></span> ${t('New city proposal','新城市提案')}</span>
     <h2>${t('Propose a new city','提议一座新城市')}</h2>
     <p>${t('Introduce a place beyond the five cities through one of its everyday objects.','从一件日常物品开始，介绍一座还未出现在地图上的城市。')}</p></a>
   </section>
   <p class="endnote">${t('Each story is reviewed before publication. You can choose to appear anonymously.','每篇故事都会经过审核后再发布。你可以选择匿名展示。')}</p></div>`);
}
function clearPreviews(){previews.forEach(url=>URL.revokeObjectURL(url));previews=[];}
function form(proposed,switching=false){
  const previous=switching?el('#contribute'):null;
  const saved=previous?new FormData(previous):null;
  const files=previous?.elements.photos.files;
  const key=previous?.dataset.key||crypto.randomUUID();
  mast(proposed?'propose':'submit');
  const title=proposed?t('Propose a new city','提议一座新城市'):t('Share a local object','分享身边的物件');
  turn(title,`<div class="subhead form-links">
    <a href="${proposed?'#submit':'#propose'}">${proposed?t('Choose an existing city','选择现有城市'):t('Propose a new city','提议新城市')}</a></div>
    <div class="form-lead"><h1 class="inner-title">${title}</h1>
    <p class="note intro">${proposed?t('A city is ready for a pilot at 20 different objects from at least 10 contributors. Only published stories count.','至少 10 位投稿者分享 20 件不同的物件，城市便达到试点条件。仅已发布的故事计入进度。'):t('Choose a city, add your photographs and write in English or Chinese. No account needed.','选择城市，添加照片，用中文或英文写下故事。无需注册。')}</p></div>
    <form id="contribute" method="post" enctype="multipart/form-data" data-key="${key}">
      <div class="columns"><section>
        <h2 class="folio"><span>01</span>${t('The object','文化物件')}</h2>
        <div class="pair">${proposed?`<input type="hidden" name="city" value="new"><label>${t('City & region','城市及地区')}<input name="proposal" required maxlength="90" placeholder="${t('City, province or region','城市、省份或地区')}"></label>`:
        `<label>${t('City','城市')}<select name="city" required>${choices({'':t('Select a city','选择城市'),...places()})}</select></label>`}
        <label>${t('Category','类别')}<select name="category" required>${choices({'':t('Select a category','选择类别'),...categories()})}</select></label></div>
        <div class="area" hidden></div>
        <label>${t('Object name','物件名称')}<input name="name" maxlength="100" required></label>
        <label class="upload">${t('Photographs','照片')}<span class="drop"><span class="photos"></span><span class="add">＋ ${t('Choose photographs','选择照片')}</span>
        <small>${t('1–3 still images · JPEG, PNG, WebP · 8 MB each','1–3 张静态图片 · JPEG、PNG、WebP · 每张不超过 8 MB')}</small><input name="photos" type="file" accept="image/jpeg,image/png,image/webp" multiple required></span></label>
      </section><section>
        <h2 class="folio"><span>02</span>${t('Your perspective','你的视角')}</h2>
        <label>${t('Personal story','个人故事')}<small class="count">0 / 3000</small>
          <textarea name="story" required maxlength="3000" rows="5" placeholder="${t('Where did you first encounter it? What stays with you?','你第一次在哪里见到它？它留下了什么记忆？')}"></textarea></label>
        <label>${t('Your connection to the city','你与这座城市的关系')}<textarea name="relationship" rows="2" maxlength="500" required></textarea></label>
        <label>${t('Public attribution','公开署名')}<select name="attribution">${choices(credits())}</select></label>
        <label id="credit" hidden>${t('Name to display','展示名称')}<input name="credit" maxlength="64"></label>
        <label>${t('Contact email','联系邮箱')} <small>${t('Private · editor only','保密 · 仅审核人可见')}</small><input type="email" autocomplete="email" name="email" maxlength="254" required></label>
      </section></div>
      <div class="permissions"><label class="check"><input type="checkbox" name="consent" value="display-translation-v2" required>
      <span>${t('I have permission to share these photos and this story under my chosen credit in the gallery. A map marker requires my location opt-in. I’ve left out personal contact details. An English draft of the title and story is prepared locally for private review. After publication, I allow MyMemory to translate only the public story text on request.','我有权分享照片和故事，同意按所选署名在展览中展示。仅在我同意公开物件位置时才可上图。公开内容不含私人联系方式。审核前，系统会在本机为物件名和故事生成私密英文稿。发布后，我同意由 MyMemory 按需翻译已公开的故事正文。')}</span></label>
      ${message}<button class="btn primary" type="submit">${t('Submit for review','提交审核')}</button></div>
    </form>`,!switching);
  const f=el('#contribute'),fields=f.elements;
  if(saved){
    for(const [key,value] of saved){
      if(['photos','privacy','district','area'].includes(key))continue;
      const field=fields.namedItem(key);
      if(field.type==='checkbox')field.checked=true;
      else field.value=value;
    }
    fields.photos.files=files;
  }
  areaState=bindArea(f,previous?areaState:null);
  const attribution=()=>{
    const show=fields.attribution.value!=='anonymous';
    el('#credit').hidden=!show;fields.credit.required=show;fields.credit.disabled=!show;
  };
  fields.attribution.onchange=attribution;attribution();
  const story=()=>{
    el('.count').textContent=fields.story.value.length+' / 3000';
  };
  fields.story.oninput=story;story();
  const photos=()=>{
    clearPreviews();const selected=[...fields.photos.files];
    const invalid=selected.length>3||selected.some(file=>!file.size||file.size>8388608||!['image/jpeg','image/png','image/webp'].includes(file.type));
    fields.photos.setCustomValidity(invalid?errorText('photo'):'');
    el('.photos').replaceChildren();
    if(invalid){notice(errorText('photo'),true);return;}
    notice('');
    for(const file of selected){
      const img=new Image();img.src=URL.createObjectURL(file);previews.push(img.src);img.alt='';el('.photos').append(img);
    }
  };
  fields.photos.onchange=photos;photos();
  f.onsubmit=async event=>{
    event.preventDefault();
    const body=new FormData(f);body.set('requestId',key);
    if(!areaState.appendTo(body))return;
    const button=f.querySelector('[type=submit]');
    button.disabled=true;document.querySelectorAll('[data-lang]').forEach(b=>b.disabled=true);notice(t('Sending your story privately…','正在私密提交…'));
    try{
      if(new URL(api).origin!==location.origin){
        const {preparePhotos}=await import('./upload.js');
        await preparePhotos(body);
      }
      await request(api+'submit',{method:'POST',body,headers:{'X-Atlas-Submission':'1'}});
      if(!f.isConnected)return;
      f.reset();clearPreviews();
      history.replaceState({...state(),y:0},'','#received');
      render();
    }catch(err){
      if(f.isConnected){button.disabled=false;document.querySelectorAll('[data-lang]').forEach(b=>b.disabled=false);notice(errorText(err.code),true);}
    }
  };
}

function gallery(items,reset){
  const closing=measure(el('.reading'));
  const cities={...places()};
  for(const row of items)if(row.city==='new')cities['new:'+proposalKey(row.proposal)]=city(row);
  if(!Object.hasOwn(cities,filters.city))filters.city='';
  turn(t('Community Perspectives','物件故事'),`<div class="collection"><section class="gallery-heading"><p class="index">${t('Community Voices','社区视角')} <span class="dash"></span> ${t('Public collection','公开收藏')}</p>
    <div class="desk-heading"><h1 class="inner-title">${t('Community Perspectives','物件故事')}</h1>
    <a href="#submit" class="link">${t('Share your story','分享你的故事')}</a></div>
    <div class="filters">
    <label>${t('City','城市')}<select id="place">${choices({'':t('All cities','所有城市'),...cities})}</select></label>
    <label>${t('Category','类别')}<select id="category">${choices({'':t('All categories','所有类别'),...categories()})}</select></label>
    </div></section><div class="gallery" aria-live="polite"></div></div>`,reset);
  el('#place').value=filters.city;el('#category').value=filters.category;
  function draw(){
    filters={city:el('#place').value,category:el('#category').value};
    const displayed=items.filter(row=>(!filters.city||filters.city===(row.city==='new'?'new:'+proposalKey(row.proposal):row.city))&&(!filters.category||filters.category===row.category));
    const focus=query().get('focus');
    if(focus)displayed.sort((a,b)=>Number(b.id===focus)-Number(a.id===focus));
    el('.gallery').innerHTML=displayed.map(row=>`<a class="perspective" href="#story/${row.id}" data-id="${row.id}">
      <div class="image-window"><img src="${api}gallery/${row.id}/0/thumb" alt="" loading="lazy"></div>
      <h2>${esc(titleFor(row))}</h2></a>`).join('')||
      `<div class="empty"><h2>${items.length?t('No matching stories','未找到匹配的故事'):t('What object would you share?','你想分享哪件物件？')}</h2>
       <p>${items.length?t('Try another city or category.','试试其他城市或类别。'):t('Stories appear here after editorial review.','通过审核的故事将在这里展示。')}</p><a href="#submit" class="link">${t('Contribute a photograph','分享一张照片')}</a></div>`;
  }
  el('#place').onchange=el('#category').onchange=()=>{draw();saveContext();};draw();
  el('.gallery').onclick=event=>{
    const card=event.target.closest('.perspective');
    if(!card||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
    returnTo={id:card.dataset.id,y:scrollY};
    opening=card;
  };
  const focus=state()?.focus||returnTo?.id;
  const restored=focus&&el(`[data-id="${focus}"]`);
  if(returnTo||focus){
    window.scrollTo(0,state()?.y??returnTo?.y??0);
    restored?.focus({preventScroll:true});
    returnTo=null;
  }
  if(closing)flip(measure(restored),closing,true);
}

async function closeStory(){
  if(!getRoute().startsWith('story/'))return;
  finishTurn();
  const from=new URLSearchParams(location.hash.split('?')[1]).get('from');
  const map=from==='world'?'world':Object.hasOwn(places(),from)?'map/'+from:null;
  const target=map?new URL('../#'+map,location.href).href:new URL('#gallery',location.href).href;
  const route=location.href;
  // Preserve the native Atlas navigation stack and saved camera. A shared URL
  // opened in a new tab has no previous entry, so use only a local destination.
  const nav=window.navigation;
  const previous=nav?.entries().find(entry=>entry.index===nav.currentEntry?.index-1);
  if(map)await leaveStory();
  if(location.href!==route)return;
  if(previous?.url===target||previous?.url?.split('?')[0]===target||(!nav&&returnTo))history.back();
  else if(map)location.replace(target);
  else fallback('#gallery');
}
function detail(row){
  const from=new URLSearchParams(location.hash.split('?')[1]).get('from');
  const base=api+'gallery/'+row.id;
  const print=measure(opening?.isConnected&&opening.dataset.id===row.id?opening:null);
  opening=null;
  const mapLink=row.featured&&Object.hasOwn(places(),row.city)&&!from;
  const tone=['sky','pink','yellow'][parseInt(row.id.slice(0,4),16)%3];
  const name=titleFor(row),locationLabel=locationFor(row);
  turn(name,`<article class="spread reading" data-tone="${tone}" aria-labelledby="object-name">
    <button type="button" class="close-story" aria-label="${t('Close story','关闭故事')}">×</button>
    ${photoSpread({...row,name},base)}
    <div class="entry"><p class="place-line">${esc(city(row))} · ${categories()[row.category]}</p>
    <h1 id="object-name">${esc(name)}</h1><p class="signature">${esc(credit(row))}${locationLabel?'　·　'+esc(locationLabel):''}</p>
    ${storyBlock(row)}
    <p class="index">${t('Connection to the city','与城市的关系')}</p>
    <p class="prose">${esc(connectionFor(row))}</p>
    ${mapLink?`<a class="link story-map" href="../#map/${row.city}">${t('View on map','在地图上查看')}</a>`:''}
    </div></article>`);
  bindPhotos(base);bindStory(el('.reading'),row,base);
  const close=el('.close-story');
  close.onclick=closeStory;close.focus({preventScroll:true});
  flip(print,measure(el('.reading')));
}
async function render(quiet=false){
  if(quiet)return drawRoute(true);
  const hash=location.hash;
  const saved=state();
  const cityId=query().get('city');
  if(!saved)history.replaceState({voices:true,internal:true},'');
  if(saved?.filters)filters=saved.filters;
  else if(cityId&&Object.hasOwn(places(),cityId))filters={city:cityId,category:''};
  restoring=true;
  try{
    await drawRoute(false);
    if(location.hash===hash&&Number.isFinite(saved?.y))window.scrollTo(0,saved.y);
  }finally{
    if(location.hash===hash){
      currentHash=hash;restoring=false;saveContext();
    }
  }
}
async function drawRoute(quiet){
  const key=++epoch,route=getRoute()||'impact';
  if(!quiet){
    areaState?.close();
    clearPreviews();
    finishTurn();
    mast(route);
    if(!route.startsWith('story/'))opening=null;
    if(route!=='gallery'&&!route.startsWith('story/'))returnTo=null;
    if(route!=='submit'&&route!=='propose')areaState=null;
  }
  if(route!=='gallery')lastGallery='';
  if(route==='submit'||route==='propose')return form(route==='propose');
  if(route==='received')return turn(t('Received','已收到'),`<section class="empty receipt">${letter()}<div><p class="index">${t('Pending review','待审核')}</p>
    <h1>${t('Thank you for your story.','感谢你的分享。')}</h1><p>${t('Your submission is private. The editor will review it before anything appears in the collection.','你的投稿已私密保存，审核通过并发布后才会公开显示。')}</p><a class="link" href="#gallery">${t('Visit Community Perspectives','浏览社区视角')}</a></div></section>`);
  const id=route.split('/')[1];
  if(route!=='gallery'&&!(route.startsWith('story/')&&idPattern.test(id)))return landing();
  if(!quiet&&!opening&&!el('.reading'))page.innerHTML=`<p role="status">${t('Opening the collection…','正在打开收藏…')}</p>`;
  try{
    const result=await request(api+'gallery'+(id?'/'+id:''));
    if(epoch!==key)return;
    if(id)detail(result.item);
    else{
      const current=JSON.stringify(result.items);
      if(quiet&&current===lastGallery&&el('.gallery'))return;
      lastGallery=current;
      gallery(result.items,!quiet);
    }
  }catch(err){if(epoch===key&&(!quiet||!el('.gallery')))unavailable(err,()=>render());}
}
window.addEventListener('hashchange',()=>render());
window.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!e.repeat&&el('.reading')&&!el('dialog[open]'))closeStory();
});
const refresh=()=>{if(!document.hidden&&getRoute()==='gallery'&&el('.gallery'))render(true);};
window.addEventListener('pageshow',e=>{if(e.persisted){if(syncLanguage())render();else refresh();}});
document.addEventListener('visibilitychange',refresh);
window.addEventListener('focus',refresh);
setInterval(refresh,20000);
render();
