import {lang,t,esc,language,request} from './ui.js';

const hasText=(value,code)=>!!value&&(code==='zh')===/\p{Script=Han}/u.test(value);
const editedEnglish=row=>lang==='en'&&row.language==='en'&&!!row.english_display;
export function excerpt(row){
  if(editedEnglish(row))return row.english_display;
  if(row.language===lang)return row.story;
  return hasText(row.translation,lang)?row.translation:t('Story awaiting translation','故事待翻译');
}

function sourceLine(row){
  const p=row.photo_info;
  if(row.edition!=='atlas-original'||!p||
     !p.source?.startsWith('https://commons.wikimedia.org/wiki/File:')||
     !p.license_url?.startsWith('https://creativecommons.org/licenses/by-sa/'))return '';
  const link=(href,text)=>`<a href="${esc(href)}" rel="noopener noreferrer" target="_blank" style="color:inherit;text-decoration:underline">${esc(text)}</a>`;
  return `<p class="reference-credit" style="font-size:0.9rem;line-height:1.6;color:#40637e;margin:12px 0 22px">
    ${t('Reference photo','参考照片')} · ${link(p.source,p.author)} · ${link(p.license_url,p.license)} · ${t('Resized WebP','缩放并转为 WebP')}
    <br>${esc(t(p.description_en,p.description))}</p>`;
}

// The same original/translation controls are used on the map and in the gallery.
export function storyBlock(row){
  const other=row.language!==lang||editedEnglish(row);
  return `<div class="story-head"><span class="index" id="story-label"></span>
    ${other?`<button type="button" class="link" id="original">${t('Show Original','查看原文')}</button>
    ${row.can_translate||editedEnglish(row)?'<button type="button" class="link" id="translate"></button>':''}`:''}</div>
    <p class="prose story-text" aria-live="polite">${esc(excerpt(row))}</p>${sourceLine(row)}`;
}
export function bindStory(root,row,base){
  const original=root.querySelector('#original'),translate=root.querySelector('#translate');
  const story=root.querySelector('.story-text'),label=root.querySelector('#story-label');
  const show=source=>{
    const translated=!source&&(editedEnglish(row)||hasText(row.translation,lang));
    story.textContent=source?row.story:excerpt(row);
    story.lang=source?row.language:lang;
    label.textContent=source?t('Original story','原文')+' · '+language(row.language):
      !translated?t('Translation pending','译文待补充'):
      editedEnglish(row)?t('Reviewed English','审校英文'):
      row.translated_by==='machine'?t('Machine translation','机器翻译'):t('Translation','译文');
    if(original)original.hidden=source;
    if(translate){
      translate.hidden=translated;
      translate.textContent=editedEnglish(row)?t('Show reviewed English','查看审校英文'):hasText(row.translation,lang)?t('Show translation','查看译文'):t('Translate to English','翻译成中文');
    }
  };
  show(row.language===lang&&!editedEnglish(row));
  if(original)original.onclick=()=>show(true);
  if(translate)translate.onclick=async()=>{
    if(!editedEnglish(row)&&!hasText(row.translation,lang)){
      translate.disabled=true;translate.textContent=t('Translating…','翻译中…');
      try{
        const result=await request(base+'/translate',{method:'POST',headers:{'X-Atlas-Submission':'1'}});
        if(!translate.isConnected)return;
        if(!hasText(result.translation,lang))throw Error();
        row.translation=result.translation;row.translated_by=result.translated_by;
      }catch{
        translate.textContent=t('Retry translation','重试翻译');return;
      }finally{translate.disabled=false;}
    }
    show(false);
  };
}
