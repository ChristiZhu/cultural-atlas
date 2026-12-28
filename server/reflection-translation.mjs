import {projectTranslations} from './project-translations.mjs';
import {reflectionLanguage,needsTranslation,machineTranslate} from '../dist/scripts/community/translation.js';
export {reflectionLanguage,translationChunks,machineTranslate} from '../dist/scripts/community/translation.js';
const inFlight=new Map();

/** Never overwrite the submitted reflection or remember a provider outage as a translation. */
export async function localizedReflection(row,target,{read,write,request=fetch}){
  const original=row.reflection,source=reflectionLanguage(original);
  const result=(text,status)=>({reflection:text,reflectionOriginal:original,sourceLanguage:source,
    reflectionLanguage:status==='translated'?target:source,translationStatus:status});
  if(!original||!needsTranslation(original,target))return result(original,'original');
  const reviewed=row.source==='project-curated'&&projectTranslations[original]?.[target];
  if(reviewed)return result(reviewed,'translated');
  const key=row.id+':'+target;
  if(!inFlight.has(key))inFlight.set(key,(async()=>{
    // Cache I/O is optional. A missing table must not take pattern detail offline.
    try{
      const cached=await read(row.id,target);
      if(cached?.text&&cached.text!==original)return result(cached.text,'translated');
    }catch{ /* continue without cache */ }
    try{
      const translated=await machineTranslate(original,source,target,request);
      if(!translated||translated===original)return result(original,'original');
      try{await write(row.id,target,translated,Date.now());}catch{ /* still display the translation */ }
      return result(translated,'translated');
    }catch{return result(original,'unavailable');}
  })().finally(()=>inFlight.delete(key)));
  return inFlight.get(key);
}
