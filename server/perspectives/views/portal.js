import {t,header,turn,esc,el,page,city,titleFor,language,categories,credits,credit,date,serial,statuses,
  request,notice,errorText,unavailable,message,photoSpread,bindPhotos,original,demoTag} from '/cultural-atlas/social-impact/ui.js';
import {cities} from '/cultural-atlas/scripts/city-data.js';
import {makePin} from '/cultural-atlas/social-impact/pin.js';

let epoch=0,data,view='pending',selectedCity='',expiry,processing=false;
const api='/review/api/entries';
const same={credentials:'same-origin'};
const post=body=>({...same,method:'POST',headers:{'Content-Type':'application/json','X-Atlas-Editor':'1'},body:JSON.stringify(body)});
async function call(path,options=same){
  try{
    const result=await request(path,options);
    if(result.expires){
      clearTimeout(expiry);
      expiry=setTimeout(expire,Math.max(0,result.expires-Date.now()));
    }
    return result;
  }catch(error){
    if(error.status===401)expire();
    throw error;
  }
}
function expire(){
  page.replaceChildren();data=null;
  location.replace('/review/login?expired');
}
function mast(){
  header(`<a href="#queue">${t('Review Portal','投稿审核')}</a><button type="button" id="logout">${t('Sign out','退出登录')}</button>`,()=>{
    if(!el('#editor'))return render();
    const form=el('#editor'),edits=Object.fromEntries(draftEdits(form)),position=window.scrollY;
    const open=el('.matching').open;
    const district=el('#district')?.value,adjusting=el('.selection')?.hidden===false;
    render().then(()=>{
      if(!el('#editor'))return;
      for(const [key,value] of Object.entries(edits))el('#editor').elements.namedItem(key).value=value;
      el('.matching').open=open;
      if(el('#district')&&adjusting){
        el('.selection').hidden=false;
        el('#district').value=district;el('#district').dispatchEvent(new Event('change'));
      }
      window.scrollTo(0,position);
    });
  },true);
  el('#logout').onclick=async()=>{
    try{
      await call('/review/api/logout',post({}));
      page.replaceChildren();data=null;location.replace('/review/login');
    }catch{alert(t('Sign out failed. Please try again.','退出失败，请重试。'));}
  };
}
const isFeatured=row=>row.x!==null;
const badge=row=>row.is_demo?`<span class="badge">${t('Private demo','私密演示')}</span>`:`<span class="badge ${row.status}">${statuses()[row.status]}</span>${isFeatured(row)?`<small class="featured">${t('On map','已上地图')}</small>`:''}`;
const filters=()=>({pending:t('Pending','待审核'),published:t('Published','已发布'),revision:t('Revisions','待修改'),rejected:t('Rejected','已拒绝'),map:t('On map','地图精选'),new:t('New cities','新城市提案'),demo:t('Demos','演示'),all:t('All','全部')});
function queue(reset){
  const {items,cities:proposals}=data;
  const totals=(list,groups)=>[list.filter(r=>r.status==='pending').length,
    list.filter(r=>r.status==='published').length,list.filter(isFeatured).length,groups.length];
  const live=totals(items.filter(r=>!r.is_demo),proposals);
  const demos=items.filter(r=>r.is_demo);
  const metrics=[
    ['pending',t('Awaiting review','待审核投稿')],
    ['published',t('Published stories','已发布故事')],
    ['map',t('Objects on map','地图精选物件')],
    ['new',t('Proposed cities','提案城市')]
  ];
  turn(t('Review Portal','投稿审核'),`<section class="desk">
    <p class="index">${t('Private collection','私密档案')} <span class="dash"></span> ${t('Community Voices','社区视角')}</p>
    <div class="desk-heading"><h1 class="inner-title">${t('Review Portal','投稿审核')}</h1>
    <button id="refresh" type="button" class="link">${t('Refresh','刷新')}</button></div>
    <div class="ledger">${metrics.map(([key,label],i)=>`<button data-filter="${key}"><strong>${serial(live[i])}</strong><span>${label}</span></button>`).join('')}</div>
    <div class="tabs" aria-label="${t('Filter submissions','筛选投稿')}">${Object.entries(filters()).map(([key,label])=>`<button data-filter="${key}" aria-pressed="${view===key}">${label}</button>`).join('')}</div>
    ${message}<section id="rows"></section>
    ${demos.length?`<footer class="sample-tools">
      <span>${t('Demos are private and excluded from participation totals.','演示投稿仅供私下查看，不计入参与统计。')}</span>
      <button type="button" id="clear-demos" class="link">${t('Remove all demos','清除全部演示投稿')} (${demos.length})</button>
      </footer>`:''}</section>`,reset);
  if(demos.length)el('#clear-demos').onclick=async()=>{
    if(processing||!confirm(t('Permanently delete all demos, their photos, markers and test counts? Other submissions will be kept.','永久删除所有演示投稿、照片、地图标记和测试统计？其他投稿会保留。')))return;
    processing=true;
    try{
      const {removed}=await call('/review/api/remove-demos',post({confirm:'remove-demos'}));
      selectedCity='';await render();
      notice(t(`Removed ${removed} demos.`,`已清除 ${removed} 条演示投稿。`));
    }catch(error){notice(errorText(error.code),true);}
    finally{processing=false;}
  };
  for(const b of document.querySelectorAll('[data-filter]'))b.onclick=()=>{
    view=b.dataset.filter;selectedCity='';drawRows();
    document.querySelectorAll('.tabs button').forEach(node=>node.setAttribute('aria-pressed',node.dataset.filter===view));
  };
  el('#refresh').onclick=()=>render();
  drawRows();
}
function drawRows(){
  const rows=data.items.filter(row=>view==='all'||(row.is_demo?view==='demo':view==='map'?isFeatured(row):view==='new'?row.city==='new'&&(!selectedCity||row.placeKey===selectedCity):row.status===view));
  const progress=view==='new'&&data.cities.length?`<section class="pilots">
    <h2>${t('New city progress','新城市进度')}</h2><p>${t('Only published entries count. Open a story to reconcile objects and contact addresses.','仅统计已发布投稿。打开故事可校对物件及联系邮箱。')}</p>
    ${data.cities.map((g,i)=>`<button class="pilot" data-city="${i}" aria-pressed="${g.key===selectedCity}">
      <strong>${esc(g.place)} ${demoTag(g)}</strong>
      <span>${t('Objects','物件')} ${g.objects} / 20<progress max="20" value="${g.objects}"></progress></span>
      <span>${t('Contributors','投稿者')} ${g.people} / 10<progress max="10" value="${g.people}"></progress></span>
      <span>${g.ready?t('Ready for City Pilot','可进入城市试点'):t('Collecting stories','征集中')}</span>
    </button>`).join('')}</section>`:'';
  el('#rows').innerHTML=progress+(rows.map(row=>`<a class="row" href="#entry/${row.id}">
      <img src="${api}/${row.id}/0/thumb" alt="" loading="lazy">
      <div class="row-title"><h3>${esc(titleFor(row))}${demoTag(row)}</h3><span>${esc(city(row))} · ${categories()[row.category]}</span></div>
      <div class="row-info"><time>${date(row.created)}</time> <span>${credits()[row.attribution]}</span></div>
      <div class="row-state">${badge(row)}</div>
      <span class="link">${t('Review','审核')}</span>
    </a>`).join('')||`<div class="empty"><h2>${view==='pending'?t('All caught up','暂无待审投稿'):t('No entries here yet','暂无记录')}</h2>
      <p>${view==='pending'?t('New stories will appear here for your review.','新的故事将出现在这里，等待你的审核。'):t('Select another filter to browse the collection.','请尝试其他筛选条件。')}</p></div>`);
  for(const b of document.querySelectorAll('[data-city]'))b.onclick=()=>{
    const key=data.cities[Number(b.dataset.city)].key;
    selectedCity=selectedCity===key?'':key;drawRows();
  };
}
const action=(value,text,style='')=>`<button type="button" class="btn ${style}" data-action="${value}">${text}</button>`;
function reconciliation(row){
  const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/[\s\p{Pd}]+/gu,'');
  const others=data.items.filter(item=>item.id!==row.id&&item.is_demo===row.is_demo&&item.city===row.city&&
    (row.city!=='new'||normalize(item.proposal)===normalize(row.proposal)));
  const matches=others.filter(item=>normalize(item.canonical)===normalize(row.canonical)||normalize(item.name)===normalize(row.name));
  const byPerson=others.filter(item=>item.contributor===row.contributor);
  const list=arr=>[...new Set(arr)].map(v=>`<option value="${esc(v)}"></option>`).join('');
  return `<details class="matching" ${row.city==='new'?'open':''}>
    <summary>${t('Check duplicates','核对重复记录')} · ${matches.length} ${t('object matches','件相似物件')}</summary>
    <p class="help">${t('Use the same counting name for different descriptions of one object. Use a different name to split a match. The public title and original email stay unchanged.','同一物件的不同故事使用同一统计名称。改用不同名称即可拆分。公开标题和原始邮箱保持不变。')}</p>
    ${row.city==='new'?`<label>${t('City group · displayed publicly','城市归组 · 公开展示')}<input name="proposal" list="city-groups" value="${esc(row.proposal)}" maxlength="90" required></label>
    <datalist id="city-groups">${list(data.cities.filter(g=>g.is_demo===row.is_demo).map(g=>g.place))}</datalist>`:''}
    <label>${t('Object counting name','物件统计名称')}<input name="canonical" required list="names" maxlength="100" value="${esc(row.canonical)}"></label>
    <datalist id="names">${list(others.map(r=>r.canonical))}</datalist>
    <label>${t('Contributor counting email','用于统计的邮箱')}<input type="email" name="contributor" list="people" required maxlength="254" value="${esc(row.contributor)}"></label>
    <datalist id="people">${list(others.map(r=>r.contributor))}</datalist>
    <p class="help">${t('Other stories with this counting email','同一统计邮箱的其他投稿')} · ${byPerson.length}</p>
    ${matches.map(item=>`<a href="#entry/${item.id}">${esc(item.name)} · ${date(item.created)}</a>`).join('')}
  </details>`;
}
function reviewStatus(row){
  const working=t('Preparing English on this device…','正在本机准备英文稿…');
  const text={
    queued:working,processing:working,
    ready:t('Machine translation · Check names and meaning before publishing.','机器翻译 · 发布前请核对名称与原意。'),
    original:t('Submitted in English · Original copied.','英文投稿 · 已沿用原文。'),
    edited:t('Edited by reviewer','审核人已编辑'),
    failed:t('Translation incomplete. Retry or enter the missing English text.','英文稿生成不完整，请重试或手动补充。'),
    unconfigured:t('Local translation unavailable. Configure ATLAS_REVIEW_TRANSLATOR or enter English manually.','未配置本机翻译。请设置 ATLAS_REVIEW_TRANSLATOR 或手动填写英文。')
  }[row.review_state];
  const retry=row.status==='pending'&&['failed','unconfigured'].includes(row.review_state);
  return text+(retry?' '+action('retryEnglish',t('Retry translation','重试翻译')):'');
}
function englishPanel(row){
  if(!row.review_state)return '';
  return `<section class="english-review">
    <label class="index" for="english-story">${t('English Translation','英文译文')}</label>
    <div class="help" id="english-status" role="status">${reviewStatus(row)}</div>
    <textarea name="review_story" lang="en" id="english-story" rows="5" maxlength="6000"
      aria-describedby="english-status" placeholder="${t('Enter English here','在此填写英文稿')}">${esc(row.review_story)}</textarea>
  </section>`;
}
function followTranslation(row){
  const form=el('#editor');
  if(row.status!=='pending'||!['queued','processing'].includes(row.review_state))return;
  const poll=async()=>{
    if(!form.isConnected)return;
    try{
      const {entry}=await call(api+'/'+row.id);
      if(!form.isConnected||entry.version!==row.version)return;
      if(!['processing','queued'].includes(entry.review_state)){
        for(const key of ['name_en','review_story']){
          const input=form.elements.namedItem(key);
          if(input.value===input.defaultValue)input.value=input.defaultValue=entry[key];
        }
        const status=el('#english-status');
        status.innerHTML=reviewStatus(entry);
        const retry=status.querySelector('button');
        if(retry)retry.onclick=()=>decide(row,retry);
        return;
      }
    }catch{ /* The original and any unsaved edits stay in place. */ }
    if(form.isConnected)setTimeout(poll,1500);
  };
  setTimeout(poll,900);
}
function draftEdits(form){
  return [...new FormData(form)].filter(([key])=>{
    const input=form.elements.namedItem(key);
    return input.value!==input.defaultValue;
  });
}
function review(row,reset=true,feedback=''){
  const base=api+'/'+row.id,published=row.status==='published',isNew=row.city==='new',pending=row.status==='pending';
  turn(titleFor(row),`<div class="subhead"><a class="index" href="#queue">← ${t('All submissions','投稿列表')}</a>
    <span class="index">${date(row.created)}　·　${badge(row)}</span></div>
    ${message}
    <article class="spread review"><div class="review-media">${photoSpread({...row,name:titleFor(row)},base)}
        ${row.is_demo?`<p class="demo-note">${t('Demo · Fictional story and AI-generated photograph. Excluded from participation totals.','演示 · 虚构故事和 AI 生成的示意照片，不计入真实参与统计。')}</p>`:''}
      </div>
      <div class="entry">
        <p class="index">${esc(city(row))}　/　${categories()[row.category]} ${demoTag(row)}</p>
        <h1>${esc(titleFor(row))}</h1>
        <p class="help">${t('Submitted name','投稿原名')} · ${esc(row.name)}</p>
        <p class="signature">${esc(credit(row))}${row.attribution!=='anonymous'?' · '+credits()[row.attribution]:''}</p>
        ${published&&!row.is_demo?`<a class="link view-public" href="${esc(data.publicOrigin)}/cultural-atlas/social-impact/#story/${row.id}" target="_blank" rel="noopener">${t('View published perspective','查看已发布的故事')}</a>`:''}
        ${original(row)}
        <form id="editor" method="post">
          ${englishPanel(row)}
          <div class="pair">
            <label>${t('English display name','英文展示名')}<input name="name_en" value="${esc(row.name_en)}" maxlength="100"></label>
            <label>${t('Chinese display name','中文展示名')}<input name="name_zh" value="${esc(row.name_zh)}" maxlength="100"></label>
          </div>
          <p class="help">${t('Both titles are required to publish. The submitted name is kept.','发布前请填写中英文展示名。系统保留物件原名。')}</p>
          ${isNew?`<label>${t('City name in the other language','城市名译文')}<input name="proposal_translation" maxlength="90" value="${esc(row.proposal_translation)}"></label>`:''}
          ${row.attribution!=='anonymous'?`<label>${t('Credit in the other language (optional)','署名译写（可选）')}<input name="credit_translation" maxlength="80" value="${esc(row.credit_translation)}"></label>`:''}
          <label>${t('Translation of connection to the city','与城市关系的译文')}<textarea name="relationship_translation" maxlength="1000" rows="2">${esc(row.relationship_translation)}</textarea></label>
          ${row.review_state&&row.language==='zh'?'':`<label class="index">${t('Auxiliary translation','辅助翻译')} · ${language(row.language==='en'?'zh':'en')}
            ${row.translated_by==='machine'?t(' · Machine',' · 机器翻译'):''}
            <textarea name="translation" rows="3" maxlength="6000" placeholder="${t('Add a translation if available','有译文时可填写')}">${esc(row.translation)}</textarea></label>
          ${!row.is_demo&&row.opt_in&&!row.translation?`<p class="help">${t('The contributor allows translation on request after publication.','投稿者同意发布后按需翻译。')}</p>${published?action('translate',t('Request translation','请求翻译')):''}`:''}
          `}
          ${locationPanel(row)}
          <section class="private">
            <p class="index">${t('Private · editor only','私密 · 仅审核人可见')}</p>
            <p><a href="mailto:${esc(encodeURIComponent(row.email))}">${esc(row.email)}</a></p>
            ${isNew?`<p>${t('Submitted place','原始提案')} · ${esc(row.original_place)}</p>`:''}
            ${row.note?`<p class="prose">${esc(row.note)}</p>`:''}
            ${row.status==='revision'?`<a class="link" href="mailto:${esc(encodeURIComponent(row.email))}?subject=${encodeURIComponent('Cultural Atlas · '+row.name)}&amp;body=${esc(encodeURIComponent(row.note))}">${t('Open email draft','打开邮件草稿')}</a>`:''}
            ${reconciliation(row)}
          </section>
          <div class="actions">
            ${row.is_demo?'':pending?action('publish',t('Approve & Publish','通过并发布'),'primary'):action('pending',published?t('Unpublish','取消发布'):t('Return to pending','退回待审核'))}
            ${action('save',t('Save edits','保存修改'))}
            ${pending&&!row.is_demo?action('revision',t('Request Revision','要求修改'))+action('reject',t('Reject','拒绝')):''}
          </div>
        </form>
        ${published&&isNew?`<p class="help">${t('New cities stay in the pilot workflow. No map is added.','新城市仅计入城市试点进度，不会自动加入地图。')}</p>`:''}
        <div class="danger">${action('delete',t('Delete submission','删除投稿'),'text-only')}</div>
      </div></article>
      <dialog id="confirm"><form method="dialog"><h2></h2><p></p><label hidden>${t('Revision message','修改要求')}<textarea maxlength="800" rows="5"></textarea></label>
        <div class="actions"><button value="cancel" class="btn" formnovalidate>${t('Cancel','取消')}</button><button value="yes" class="btn primary"></button></div>
      </form></dialog>`,reset);
  bindPhotos(base);
  if(feedback)notice(feedback);
  setupLocation(row);
  followTranslation(row);
  el('#editor').onsubmit=e=>e.preventDefault();
  for(const button of document.querySelectorAll('[data-action]'))button.onclick=()=>decide(row,button);
}

function locationPanel(row){
  const heading=`<h2>${t('Suggested Map Location','建议地图位置')}</h2>`;
  if(!row.shared_district||row.is_demo)return `<section class="mapping">${heading}
    <p class="help">${t('Location private. No public marker.','位置保密，不显示公开标记。')}</p></section>`;
  const enabled=['published','pending'].includes(row.status)&&row.options.length;
  const name=(place,raw)=>place?t(place.en,place.zh):raw;
  const district=name(row.place_labels?.district,row.shared_district);
  const area=name(row.place_labels?.area,row.shared_area);
  const place=row.city==='new'?row.original_place:city(row);
  const status=row.confirmed?t('Confirmed','已确认'):row.resolution==='unsupported'?t('No city map available','该城市暂无地图'):
    row.resolution==='matched'?t('Matched locally','已在本地匹配'):t('Unresolved. Choose Adjust Location to verify the district.','无法可靠匹配，请选择「调整位置」核实区县。');
  return `<section class="mapping">${heading}
    <dl class="submitted-place">
      <dt>${t('City','城市')}</dt><dd>${esc(place)}</dd>
      <dt>${t('District / County','区县')}</dt><dd>${esc(district)}</dd>
      <dt>${t('Neighborhood / Area','街道或片区')}</dt><dd>${esc(area||t('Not specified','未选择'))}</dd>
    </dl>
    ${area&&!row.place_labels?.area?`<p class="help">${t('Unlisted area. Check the district before confirming. The area is for review only.','未收录的片区仅供审核参考，确认前请核实区县。')}</p>`:''}
    <p class="help">${t('Status','匹配状态')} · ${status}　${t('Precision','精度')} · ${row.precision?t('District / County','区县级'):t('Unresolved','待确定')}</p>
    ${row.options.length?`<div id="location"></div>
      <p class="confirmation" role="status"></p>
      <label class="selection" hidden>${t('Verify the district against the submitted location','请根据投稿信息核实区县')}
        <select id="district"><option value="">${t('Choose district','选择区县')}</option>
          ${row.options.map(d=>`<option value="${esc(d.zh)}">${esc(t(d.en,d.zh))}</option>`).join('')}</select></label>`:''}
    ${enabled?`<div class="actions">
      ${action('confirmLocation',t('Confirm Location','确认位置'),'primary')}
      <button type="button" class="btn" id="adjust">${t('Adjust Location','调整位置')}</button>
    </div>
    <p class="help">${t('Only confirm a district supported by this submission. A change removes a live marker until you feature it again.','请仅确认投稿信息支持的区县。更改已上图位置后需重新发布标记。')}</p>`:''}
    ${row.status==='published'&&row.confirmed?`<div class="live-marker">${isFeatured(row)?action('unfeature',t('Remove from map','从地图移除')):action('feature',t('Feature on Map','在地图上展示'),'primary')}</div>`:''}
  </section>`;
}
function setupLocation(row){
  const select=el('#district');
  if(!select)return;
  const info=cities[row.city],g=info.geography,margin=62;
  el('#location').innerHTML=`<svg viewBox="${g.x-margin} ${g.y-margin} ${g.width+margin*2} ${g.height+margin*2}"
    role="img" aria-label="${t('Approximate district location','区县大致位置')}">
    <g class="districts"></g></svg>`;
  const svg=el('#location svg'),adjust=el('#adjust'),confirm=el('[data-action=confirmLocation]');
  // Read just the district contours from the shipped artwork. The city index,
  // decorative panel and embedded map labels do not belong in this preview.
  const outlines=svg.querySelector('.districts');
  const draw=()=>{
    svg.querySelector('.preview-pin')?.remove();
    const option=row.options.find(o=>o.zh===select.value);
    for(const path of outlines.children)path.setAttribute('fill',path.dataset.source===option?.source?'#ed79a8':'#f7cada');
    const verified=!!option&&option.zh===row.confirmed;
    const label=verified?t('Confirmed','已确认'):option?.zh===row.suggested?t('Suggested','建议位置'):t('Preview','预览');
    el('.confirmation').textContent=option?label+' · '+t(option.en,option.zh):t('No marker until verified','核实前不显示标记');
    if(option){
      const point=option.zh===row.suggested?{x:row.suggested_x,y:row.suggested_y}:option;
      const pin=makePin(g,point,row.city);
      pin.classList.add('preview-pin');
      pin.firstElementChild.setAttribute('transform','scale(1.44) translate(0 -22)');
      svg.append(pin);
    }
    if(confirm)confirm.hidden=!option||verified||!outlines.childElementCount;
    if(el('.live-marker'))el('.live-marker').hidden=!verified;
  };
  select.value=row.confirmed||row.suggested;
  select.onchange=draw;draw();
  fetch('/cultural-atlas/'+info.mapAsset.slice(2)).then(response=>{
    if(!response.ok)throw Error();
    return response.text();
  }).then(source=>{
    if(!svg.isConnected)return;
    const doc=new DOMParser().parseFromString(source,'image/svg+xml');
    const paths=document.createDocumentFragment();
    for(const option of row.options){
      const region=doc.getElementById(option.source);
      for(const shape of region.matches('path')?[region]:region.querySelectorAll('path')){
        const path=document.createElementNS(svg.namespaceURI,'path');
        path.setAttribute('d',shape.getAttribute('d'));path.dataset.source=option.source;
        paths.append(path);
      }
    }
    outlines.append(paths);draw();
  }).catch(()=>{
    if(svg.isConnected)svg.parentElement.textContent=t('Map unavailable. Reload before confirming.','地图加载失败，请刷新后再确认。');
  });
  if(adjust)adjust.onclick=()=>{
    select.parentElement.hidden=false;select.focus();
  };
}
async function confirmAction(op,button){
  const hints={
    publish:t('Confirm that you reviewed the original and English text. Check names, photos and location for identifying details. Publish to the gallery only?','请确认已核对投稿原文和英文稿，并检查姓名、照片和地点中的个人信息。确认仅发布到画廊？'),
    pending:t('Return this story to private review. Any gallery entry and map marker will disappear.','退回私密审核。公开故事及社区地图标记会同时移除。'),
    revision:t('Save a private message, then open the email draft and send it yourself. Ask for a fresh submission with the changes.','保存修改意见后，请打开邮件草稿并亲自发送，邀请对方修改后重新投稿。'),
    reject:t('Keep this submission private in the rejected list.','投稿将保留在私密的已拒绝列表中。'),
    delete:t('Permanently delete the story, photographs, contact and map marker. This cannot be undone.','永久删除故事、照片、联系方式和地图标记。此操作无法撤销。')
  };
  if(!Object.hasOwn(hints,op))return {};
  const modal=el('#confirm'),field=modal.querySelector('textarea');
  modal.querySelector('h2').textContent=button.textContent;
  modal.querySelector('p').textContent=hints[op];
  modal.querySelector('[value=yes]').textContent=button.textContent;
  field.required=op==='revision';field.parentElement.hidden=!field.required;
  modal.returnValue='';modal.showModal();
  await new Promise(done=>modal.addEventListener('close',done,{once:true}));
  return modal.returnValue==='yes'?{note:field.required?field.value:''}:null;
}
async function decide(row,button){
  if(processing)return;
  const op=button.dataset.action,f=el('#editor');
  if(['save','publish'].includes(op)){
    if(!f.checkValidity())el('.matching').open=true;
    if(!f.reportValidity())return;
  }
  const confirmed=await confirmAction(op,button);
  if(!confirmed)return;
  const key=epoch;
  processing=true;
  const body={version:row.version,action:op,...confirmed};
  if(['publish','save'].includes(op))Object.assign(body,Object.fromEntries(new FormData(f)));
  const locationChange=['confirmLocation','feature','unfeature'].includes(op);
  const retry=op==='retryEnglish';
  const draft=locationChange||retry?draftEdits(f):null;
  if(op==='confirmLocation')body.district=el('#district').value;
  page.querySelectorAll('button').forEach(b=>b.disabled=true);
  if(!locationChange&&!retry)notice(t('Saving…','正在保存…'));
  try{
    const {entry}=await call(api+'/'+row.id,post(body));
    if(key!==epoch)return;
    if(op==='delete'){location.hash='queue';return;}
    data=await call(api);
    if(key!==epoch)return;
    const messages={
      publish:t('Published in Community Perspectives. The map is unchanged.','已发布到社区视角，地图保持不变。'),
      pending:t('Returned to private review.','已退回私密审核。'),
      revision:t('Revision saved. Open the email draft below to contact the contributor.','修改要求已保存，请在下方打开邮件草稿联系投稿者。'),
      reject:t('Rejected. This entry stays private.','已拒绝，投稿将保持私密。'),
      confirmLocation:t('District confirmed. Featuring on the map is a separate step.','已确认区县。是否上图可单独选择。'),
      feature:t('Marker published on the city map.','标记已发布到城市地图。'),
      unfeature:t('Marker removed. The gallery entry remains public.','已移除标记，故事仍在画廊展示。'),
      save:t('Edits saved.','修改已保存。'),
      translate:entry.translation?t('Translation saved.','译文已保存。'):t('Please retry or add a translation by hand.','请重试或手动添加译文。')
    };
    review(entry,!draft,draft?'':messages[op]);
    if(draft){
      for(const [key,value] of draft)el('#editor').elements.namedItem(key).value=value;
      if(retry){el('#english-story').focus({preventScroll:true});return;}
      const feedback=document.createElement('p');
      feedback.setAttribute('role','status');feedback.className='help';feedback.textContent=messages[op];
      el('.mapping').append(feedback);
      el('.mapping').scrollIntoView({block:'center'});
    }
  }catch(error){
    if(key===epoch){page.querySelectorAll('button').forEach(b=>b.disabled=false);notice(errorText(error.code),true);}
  }finally{processing=false;}
}
async function render(quiet=false){
  const key=++epoch,id=location.hash.match(/^#entry\/([0-9a-f-]{36})$/)?.[1];
  if(!quiet){
    mast();
    page.innerHTML=`<p role="status">${t('Opening the private collection…','正在打开私密档案…')}</p>`;
  }
  try{
    const [overview,record]=await Promise.all([call(api),id?call(api+'/'+id):null]);
    if(key!==epoch)return;
    if(quiet&&JSON.stringify(data?.items)===JSON.stringify(overview.items))return;
    data=overview;
    if(id)review(record.entry);else queue(!quiet);
  }catch(error){if(key===epoch)unavailable(error,()=>render());}
}
function refresh(){
  if(!document.hidden&&!processing&&!location.hash.startsWith('#entry/'))render(true);
}
window.addEventListener('hashchange',()=>render());
window.addEventListener('pagehide',()=>{page.replaceChildren();data=null;});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
document.addEventListener('visibilitychange',refresh);
window.addEventListener('focus',refresh);
setInterval(refresh,10000);
render();
