import {communityRequest,previewURL} from './api.js';
import {getLanguage} from '../i18n.js';
import {cities,cityLabel,element,action,image,credit,sources,bindDialog} from './content.js';
import {machineTranslate,reflectionLanguage,needsTranslation} from './translation.js';

export function createGallery({navigate,openDetail,closeDetail}){
  const scene=document.querySelector('#community'),grid=scene.querySelector('.community-grid'),filters=scene.querySelector('.community-filters');
  const status=scene.querySelector('.community-status'),empty=scene.querySelector('.community-empty'),retry=scene.querySelector('[data-community-retry]'),more=scene.querySelector('[data-community-more]');
  const dialog=document.querySelector('#community-detail'),content=dialog.querySelector('.community-detail-content'),openDialog=bindDialog(dialog);
  let filter='*',cursor=null,loaded=false,busy=false,revision=0,detailRequest,detailId=null;
  const choices=[{id:'*',label:'All Patterns'},...cities.map(city=>({id:city.id,label:cityLabel(city.id)}))];
  function selection(){for(const button of filters.children)button.setAttribute('aria-pressed',String(button.dataset.communityCity===filter));}
  for(const city of choices){const button=action(city.label,()=>{filter=city.id;selection();void load();});button.dataset.communityCity=city.id;filters.append(button);}selection();
  function card(entry){
    const button=action('',()=>openDetail(entry.id),'community-card');button.dataset.entry=entry.id;
    const preview=image(previewURL(entry.id));preview.loading='lazy';preview.addEventListener('error',()=>{preview.hidden=true;button.prepend(element('p','','Preview unavailable'));},{once:true});
    button.append(preview,credit(entry.creatorName),element('span','community-city',cityLabel(entry.citySelection)));return button;
  }
  async function load({append=false}={}){
    if(append&&busy)return;const ticket=++revision;busy=true;loaded=false;more.disabled=true;retry.hidden=true;empty.hidden=true;grid.setAttribute('aria-busy','true');status.textContent='Loading patterns…';
    if(!append){grid.replaceChildren();cursor=null;more.hidden=true;}
    try{
      const query=new URLSearchParams({city:filter});if(append&&cursor)query.set('before',cursor);
      const page=await communityRequest('patterns?'+query);if(ticket!==revision)return;
      grid.append(...page.items.map(card));cursor=page.nextCursor;more.hidden=!cursor;loaded=true;status.textContent='';
      if(!grid.children.length){if(filter==='*')empty.hidden=false;else status.textContent='No patterns have been shared for this city yet.';}
    }catch{if(ticket===revision){status.textContent='The community could not be reached. Please try again.';retry.hidden=false;}}
    finally{if(ticket===revision){busy=false;more.disabled=false;grid.setAttribute('aria-busy','false');}}
  }
  // Keep a successful display translation for this tab. Reopening a post still
  // checks its visibility with the API before painting anything from memory.
  const translations=new Map();
  const pending=new Map();
  let activeEntry,languageRevision=0;
  async function translated(entry,target){
    const original=entry.reflection,key=JSON.stringify([entry.id,target,original]);
    if(translations.has(key))return translations.get(key);
    if(!pending.has(key))pending.set(key,(async()=>{
      let text;
      try{
        const localized=await communityRequest('patterns/'+encodeURIComponent(entry.id)+'?lang='+target);
        if(localized.translationStatus==='translated'&&localized.reflectionLanguage===target&&localized.reflectionOriginal===original)
          text=localized.reflection;
      }catch(error){if([404,410].includes(error.status))throw error;}
      // The worker can exhaust its shared IP quota. Use the same keyless
      // service from the reader's browser for this public message only.
      if(!text||text===original)text=await machineTranslate(original,reflectionLanguage(original),target);
      if(text&&text!==original){
        if(translations.size>=100)translations.delete(translations.keys().next().value);
        translations.set(key,text);
      }
      return text;
    })().finally(()=>pending.delete(key)));
    return pending.get(key);
  }
  async function paintThoughts(entry){
    const ticket=++languageRevision,target=getLanguage();
    const reflection=content.querySelector('.community-reflection');
    if(!reflection)return;
    const original=entry.reflection,source=reflectionLanguage(original);
    function display(text,lang){
      reflection.textContent=text;reflection.lang=lang==='zh'?'zh-CN':'en';
    }
    content.querySelector('.community-translation-note')?.remove();
    display(original,source);
    if(!needsTranslation(original,target))return;
    try{
      const text=await translated(entry,target);
      if(ticket!==languageRevision||!dialog.open||target!==getLanguage()||activeEntry!==entry||!text||text===original)return;
      display(text,target);
      let showOriginal=false;
      const status=element('span','','Translated'),note=element('div','community-translation-note');
      const toggle=action('Show Original',()=>{
        showOriginal=!showOriginal;
        display(showOriginal?original:text,showOriginal?source:target);
        toggle.textContent=showOriginal?'Show Translation':'Show Original';
        status.textContent=showOriginal?'Original':'Translated';
      },'community-translation-toggle');
      note.append(status,toggle);reflection.after(note);
    }catch(error){
      if(ticket===languageRevision&&[404,410].includes(error.status))content.replaceChildren(element('p','',error.message));
      // A timeout or a provider failure leaves the original readable.
    }
  }
  async function showDetail(id){
    if(dialog.open&&detailId===id)return;
    detailId=id;activeEntry=null;languageRevision++;
    detailRequest?.abort();const controller=new AbortController();detailRequest=controller;
    content.replaceChildren(element('p','','Loading patterns…'));if(!dialog.open)openDialog();
    try{
      const entry=await communityRequest('patterns/'+encodeURIComponent(id),{signal:controller.signal});
      if(controller.signal.aborted||!dialog.open)return;
      activeEntry=entry;
      const layout=element('div','community-detail-layout'),description=element('div');
      description.append(credit(entry.creatorName),sources(entry.citySelection,entry.iconsUsed,
        (city,archive)=>navigate(archive,{cityId:city})));
      if(entry.reflection){
        const reflection=element('p','community-reflection',entry.reflection);
        reflection.dataset.userContent='';reflection.setAttribute('aria-live','polite');
        description.append(element('h3','','Thoughts Behind Your Pattern'),reflection);
      }
      layout.append(image(previewURL(entry.id)),description);content.replaceChildren(layout);
      void paintThoughts(entry);
    }catch(error){
      if(!controller.signal.aborted)content.replaceChildren(element('p','',error.message==='This pattern is no longer available.'?error.message:'The community could not be reached. Please try again.'),action('Try Again',()=>{detailId=null;void showDetail(id);}));
    }
  }
  dialog.addEventListener('close',()=>{
    if(dialog.open)return;
    detailRequest?.abort();languageRevision++;activeEntry=null;
    const id=detailId;detailId=null;closeDetail(id);
  });
  window.addEventListener('atlas:language',()=>{if(dialog.open&&activeEntry)void paintThoughts(activeEntry);});
  more.addEventListener('click',()=>void load({append:true}));retry.addEventListener('click',()=>void load());scene.querySelector('[data-community-refresh]').addEventListener('click',()=>void load());
  async function enter(context){
    if(loaded)return;
    if(context&&choices.some(city=>city.id===context.filter)){
      filter=context.filter;selection();
    }
    await load();
    if(!context)return;
    while(cursor&&loaded&&!busy&&grid.children.length<context.count){
      const previous=cursor;
      await load({append:true});
      if(cursor===previous)break;
    }
    if(scene.classList.contains('scene--active'))scene.scrollTop=context.y;
  }
  return {enter,showDetail,reset:()=>{filter='*';selection();loaded=false;},close:()=>dialog.close()};
}
