const storageKey='cultural-atlas-language';
export let lang='en';
try{if(localStorage.getItem(storageKey)==='zh')lang='zh';}catch{}
window.addEventListener('atlas:language',event=>{lang=event.detail.language;});
export function syncLanguage(){
  try{
    const current=localStorage.getItem(storageKey)==='zh'?'zh':'en';
    if(current!==lang){lang=current;return true;}
  }catch{}
  return false;
}
export const t=(en,zh)=>lang==='zh'?zh:en;
export const page=document.getElementById('page');
export const el=selector=>document.querySelector(selector);
export const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
export const choices=values=>Object.entries(values).map(([key,value])=>`<option value="${esc(key)}">${esc(value)}</option>`).join('');
export const serial=n=>String(n).padStart(2,'0');
export const date=value=>new Date(value).toLocaleDateString(t('en-GB','zh-CN'),{day:'numeric',month:'short',year:'numeric'});
export const places=()=>({guangzhou:t('Guangzhou','广州'),shanghai:t('Shanghai','上海'),beijing:t('Beijing','北京'),taiyuan:t('Taiyuan','太原'),dehong:t('Dehong','德宏')});
const inLanguage=(value,code=lang)=>!!value&&(code==='zh')===/\p{Script=Han}/u.test(value);
const localized=(original,other)=>[original,other].find(s=>inLanguage(s));
export const city=row=>row.city==='new'?(localized(row.proposal,row.proposal_translation)||t('City name pending translation','城市名称待翻译')):places()[row.city];
export const titleFor=row=>localized(row['name_'+lang],row.name)||t('Object name pending translation','物件名称待翻译');
export const locationFor=row=>row['location_'+lang]||'';
export const connectionFor=row=>localized(row.relationship,row.relationship_translation)||t('Translation pending','译文待补充');
export const proposalKey=value=>value.normalize('NFKC').toLowerCase().replace(/[\s\p{Pd}]+/gu,'');
export const categories=()=>({food:t('Food','美食'),everyday:t('Everyday Life','日常生活'),architecture:t('Architecture','建筑'),craft:t('Craft','工艺'),other:t('Other','其他')});
export const credits=()=>({anonymous:t('Anonymous','匿名'),nickname:t('Nickname','昵称'),real:t('Real name','真实姓名')});
const signature=row=>row.attribution==='anonymous'?credits().anonymous:localized(row.credit,row.credit_translation)||
  t('Original credit','原署名')+' · '+row.credit;
// Editorial stories use the same reader and controls as contributed stories.
export const credit=row=>row.edition==='atlas-original'
  ?t('A Cultural Atlas original','Cultural Atlas 创作')+' · '+signature(row)
  :signature(row);
export const language=code=>code==='zh'?t('Chinese','中文'):t('English','英文');
export const statuses=()=>({pending:t('Pending','待审核'),published:t('Published','已发布'),rejected:t('Rejected','已拒绝'),revision:t('Revision requested','已要求修改')});
const assets=new URL('../assets/',import.meta.url);
export function header(nav,onSwitch,privatePage=false){
  document.documentElement.lang=t('en','zh-CN');
  el('#mast').innerHTML=`<a class="logo" href="${privatePage?'/cultural-atlas/':'../#corkboard'}"><img src="${assets}site-logo.svg" alt="Cultural Atlas" width="176" height="24"></a>
    <nav>${nav}</nav><div class="switch" aria-label="Language / 语言"><button type="button" aria-pressed="${lang==='en'}" data-lang="en">EN</button><span>/</span><button type="button" aria-pressed="${lang==='zh'}" data-lang="zh">中文</button></div>`;
  document.querySelectorAll('[data-lang]').forEach(button=>button.onclick=()=>{
    if(lang===button.dataset.lang)return;
    lang=button.dataset.lang;
    try{localStorage.setItem(storageKey,lang);}catch{}
    onSwitch();
  });
}
export function turn(title,html,reset=true){
  document.title=title+' · Cultural Atlas';
  page.innerHTML=html;
  if(reset){window.scrollTo(0,0);page.focus({preventScroll:true});}
}
export function errorText(code){
  return ({
    setup:t('Set an editor username and password in the server terminal first.','请先在服务器终端设置管理员用户名和密码。'),
    login:t('Check your username and password.','请检查用户名和密码。'),
    rate:t('Too many attempts. Please try again later.','操作过于频繁，请稍后再试。'),
    notReady:t('Submissions are not open yet. Please try again later.','暂未开放投稿，请稍后再试。'),
    missing:t('This entry is unavailable.','这篇投稿暂时无法查看。'),
    duplicate:t('A previous version of this form has been received. Please do not submit again.','之前提交的版本已收到，请勿重复投稿。'),
    stale:t('This entry changed in another window. Reload it before deciding.','投稿已在另一个窗口更新，请刷新后重试。'),
    contactInText:t('Keep email addresses in the private contact field only.','邮箱地址只能填写在私密联系栏。'),
    identity:t('Enter an object name and a valid email for counting.','请填写物件名称和用于统计的有效邮箱。'),
    area:t('Check the district and area. Leave out addresses, numbers and coordinates.','请核对区县和片区，请勿填写详细地址、数字或坐标。'),
    english:t('Please review the English draft or enter an English translation before publishing.','请先核对英文稿，或手动填写英文译文后再发布。'),
    titles:t('Check the English and Chinese display names. Both are required for publication.','请检查中英文展示名称，发布时两者均须填写。'),
    position:t('Please verify the district on the map first.','请先核对地图上的区县。'),
    notEligible:t('This action is unavailable for this submission.','当前投稿无法执行此操作。'),
    invalid:t('Check the required fields and their length.','请检查必填信息和字数。'),
    existingCity:t('For a city already on the map, use the existing city form.','已有城市请使用现有城市投稿入口。'),
    consent:t('Please confirm the image and story permissions.','请确认照片与故事的授权。'),
    email:t('Check the contact email.','请检查联系邮箱。'),
    size:t('Attach up to three photos, each no larger than 8 MB.','最多上传 3 张照片，每张不超过 8 MB。'),
    photo:t('Choose 1–3 still JPEG, PNG or WebP images, up to 8 MB and 24 MP each.','请选择 1–3 张静态 JPEG、PNG 或 WebP，每张不超过 8 MB、2400 万像素。')
  })[code]||t('Unable to reach the archive. Please try again.','暂时无法连接档案库，请重试。');
}
export async function request(url,options={}){
  const r=await fetch(url,{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(60000),...options});
  const data=await r.json().catch(()=>null);
  if(!r.ok||!data)throw Object.assign(Error(errorText(data?.error)),{code:data?.error,status:r.status});
  return data;
}
export function notice(text,problem=false){
  const output=el('#notice');
  if(!output)return;
  output.textContent=text;output.hidden=!text;output.classList.toggle('error',problem);
  if(text)output.scrollIntoView({block:'nearest'});
}
export const message='<p id="notice" role="status" aria-live="polite" hidden></p>';
export function unavailable(error,retry){
  turn(t('Collection','档案库'),`<section class="empty"><h2>${errorText(error.code)}</h2>
    <button class="btn" id="retry">${t('Try again','重试')}</button></section>`);
  el('#retry').onclick=retry;
}

// Shared letter illustration. The rabbit stamp is one of the Atlas's original motifs.
export function letter(){
  return `<div class="post" aria-hidden="true">
    <svg viewBox="0 0 420 330" fill="none">
      <g transform="rotate(-9 205 161)">
        <path d="M44 127L183 23Q201 10 219 23L377 127V291H44Z" fill="#dca657" stroke="#ae7945" stroke-width="1.4"/>
        <path d="M44 127L199 232L377 127" fill="#c89049"/>
      </g>
      <g transform="rotate(6 215 170)">
        <path d="M88 52H366V246H88Z" fill="#84bfcf" stroke="#2f6c83" stroke-width="1.6"/>
        <path d="M77 42H355V233H77Z" fill="#fffaf0" stroke="#36617b" stroke-width="1.3"/>
        <path d="M94 62H230M94 115H174M94 132H224M94 149H211M94 166H176" stroke="#88a598" stroke-width="1.4"/>
        <path d="M260 58H337V146H260Z" fill="#ffe2de" stroke="#bb5272" stroke-dasharray="4 3" stroke-width="3"/>
        <rect x="267" y="65" width="63" height="74" stroke="#bb5272"/>
        <image href="${assets}pattern-icons/beijing-rabbit.svg" x="272" y="70" width="53" height="62"/>
        <text x="94" y="90" fill="#214865" font-family="Note" font-size="25">Cultural Atlas</text>
        <g stroke="#246798" stroke-width="1.6"><circle cx="248" cy="149" r="35"/><circle cx="248" cy="149" r="29"/>
        <path d="M222 142H274M222 155H274M239 137L248 125L257 137M278 137c20-12 32 10 58-4M282 146c20-11 32 10 58-4M282 155c20-11 32 10 58-4"/></g>
      </g>
      <g transform="rotate(-9 205 161)" stroke="#976638" stroke-width="1.5" stroke-linejoin="round">
        <path d="M44 127L209 237L377 127V291H44Z" fill="#e7bb78"/>
        <path d="M44 291L186 198Q208 184 230 198L377 291Z" fill="#f1c987"/>
        <path d="M60 287L193 202Q208 193 223 202L358 287" stroke-dasharray="4 5"/>
        <g transform="translate(209 207)"><circle r="22" fill="#e87583" stroke="#984653"/>
          <path d="M0 -15C4 -10 8 -11 13 -7C9 0 17 4 12 9L0 15L-12 8L-13 -7Z" fill="#fa9aa6" stroke="#984653"/>
          <path d="M0 -11L3 -3L10 0L3 3L0 11L-3 3L-10 0L-3 -3Z" stroke="none" fill="#fff7cd"/></g>
      </g>
    </svg></div>`;
}

// Two prints from the Atlas icon collection, mounted as postage for the open call.
export function postage(){
  const stamp=(x,y,rotation,color,key,city,n)=>`<g transform="translate(${x} ${y}) rotate(${rotation} 97 117)">
    <path d="M0 0h195v234H0z" fill="${color}" stroke="var(--paper)" stroke-width="8" stroke-linecap="round" stroke-dasharray=".01 12.99"/>
    <rect x="14" y="14" width="167" height="206" stroke="currentColor" stroke-width="1.3" fill="none"/>
    <text x="26" y="40" font-size="12" letter-spacing="1.1">CULTURAL ATLAS</text>
    <text x="169" y="41" text-anchor="end" font-family="Note" font-size="21">${n}</text>
    <image href="${assets}pattern-icons/${key}.svg" x="28" y="49" width="139" height="127"/>
    <text x="98" y="204" text-anchor="middle" font-family="Dave" font-size="22">${city}</text>
    </g>`;
  return `<div class="postage" aria-hidden="true"><svg viewBox="0 0 476 332">
    ${stamp(52,33,-12,'var(--pink)','beijing-rabbit',places().beijing,'01')}
    ${stamp(224,65,11,'var(--sky)','siu-mai',places().guangzhou,'02')}
    <g transform="translate(402 55) rotate(-8) scale(.89)" stroke="var(--blue)" stroke-width="2.2" fill="none">
      <circle r="53"/><circle r="46"/><path d="M-44 -14H44M-44 14H44"/>
      <path id="postmark" d="M-35 0a35 35 0 0 1 70 0"/>
      <text font-size="11.5" letter-spacing="1.6" fill="var(--blue)" stroke="none"><textPath href="#postmark" startOffset="50%" text-anchor="middle">ATLAS</textPath></text>
      <text y="5" font-size="13" letter-spacing="2" text-anchor="middle" fill="var(--blue)" stroke="none">POST</text>
      <path d="M-18 26h36m-30 6h24M-54 -8c-34 -24 -57 20 -98 -2m97 13c-34 -24 -57 20 -98 -2m100 13c-34 -24 -57 20 -98 -2"/>
    </g></svg></div>`;
}
export const demoTag=row=>row.is_demo?`<small class="demo">${t('Demo','演示')}</small>`:'';
export function photoSpread(row,base){
  const photo=i=>base+'/'+i;
  return `<div class="photographs"><figure class="print">
      <button class="enlarge" type="button" aria-label="${t('Enlarge photograph','放大照片')}"><img class="hero-photo" src="${photo(0)}/display" alt="${esc(row.name)}"></button>
      <figcaption class="index"><span>${t('Photograph','照片')} <span id="number">01</span> / ${serial(row.total)}</span><button type="button" id="expand">${t('Enlarge','放大')}</button></figcaption>
    </figure>
    ${row.total>1?`<div class="thumbnails">${Array.from({length:row.total},(_,i)=>`<button type="button" data-slot="${i}" aria-pressed="${i===0}"><img src="${photo(i)}/thumb" alt="${t('Photograph','照片')} ${i+1}"></button>`).join('')}</div>`:''}
    <dialog id="viewer"><button type="button" id="close-viewer">${t('Close','关闭')} ×</button><img alt="${esc(row.name)}"></dialog></div>`;
}
export function bindPhotos(base){
  const img=el('.hero-photo'),viewer=el('#viewer');
  document.querySelectorAll('[data-slot]').forEach(button=>button.onclick=()=>{
    const i=Number(button.dataset.slot);
    img.src=base+'/'+i+'/display';el('#number').textContent=serial(i+1);
    document.querySelectorAll('[data-slot]').forEach(b=>b.setAttribute('aria-pressed',b===button));
  });
  el('#expand').onclick=el('.enlarge').onclick=()=>{el('#viewer img').src=img.src;viewer.showModal();};
  viewer.onclick=()=>viewer.close();
}
export function original(row){
  return `<p class="index">${row.review_source?t('Original Submission','投稿原文'):t('Original story','原文')} · ${row.review_source==='mixed'?t('Chinese & English','中英混合'):language(row.language)}</p>
   <p class="prose story-text" lang="${row.language}">${esc(row.story)}</p><p class="index">${t('Connection to the city','与城市的关系')}</p>
   <p class="prose" lang="${row.language}">${esc(row.relationship)}</p>`;
}
