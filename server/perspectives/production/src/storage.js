import {validate,field,contact,isEmail,normalize,proposed,failure,failureIf,sourceOf,englishText} from '../shared/validation.js';
import {titles,han} from '../shared/names.js';
import {approvedLocation,reviewLocation,suggest,optionsFor} from '../shared/locations.js';
import {machineTranslate} from '../shared/translation.js';
import {digest} from './auth.js';
import {processPhoto} from './media.js';

const missing=()=>failure(404,'missing');
const pick=(obj,keys)=>Object.fromEntries(keys.split(' ').map(k=>[k,obj[k]]));
const labels='id city proposal proposal_translation name name_en name_zh category';
const publicFields=labels+' language story english_display relationship relationship_translation attribution credit credit_translation translation translated_by published total';
const isLive=r=>r.status==='published'&&!!r.published;
const featured=r=>!!(isLive(r)&&r.shared_district&&r.confirmed&&r.x!=null&&r.y!=null);
const fileKey=(id,slot,size)=>'entry/'+id+'/'+slot+'/'+size;
const columns=r=>({...JSON.parse(r.data),id:r.id,version:r.version,status:r.status,created:r.created});
export function storage({DB:db,MEDIA:bucket}){
  async function get(id,publicOnly=false){
    const row=await db.prepare('SELECT id,version,created,status,data FROM voices WHERE id=?'+(publicOnly?" AND status='published'":'')).bind(id).first();
    if(!row)throw missing();
    const item=columns(row);
    if(publicOnly&&!isLive(item))throw missing();
    return item;
  }
  function review(row){
    const entry={...row,review_source:sourceOf(row.story),is_demo:0};
    if(row.shared_district){
      entry.options=optionsFor(row.city);entry.place_labels=reviewLocation(row);
      if(entry.shared_area.startsWith('id:'))entry.shared_area=entry.place_labels.area?.zh||'';
    }
    return entry;
  }
  async function save(row){
    const {id,version,status,created,...data}=row;
    const result=await db.prepare('UPDATE voices SET status=?,data=?,version=version+1 WHERE id=? AND version=?')
      .bind(status,JSON.stringify(data),id,version).run();
    if(!result.meta.changes)throw failure(409,'stale');
    return {...row,version:version+1};
  }
  async function removePhotos(row){
    const keys=Array.from({length:row.total},(_,i)=>['display','thumb'].map(size=>fileKey(row.id,i,size))).flat();
    await bucket.delete(keys);
  }
  async function submit(form){
    const fields=Object.create(null),files=form.getAll('photos'),thumbs=form.getAll('thumbs');
    if(files.length<1||files.length>3||thumbs.length!==files.length)throw failure(422,'photo');
    const allowed=new Set('city proposal name district area shareArea category language story relationship email credit attribution consent translate requestId'.split(' '));
    for(const [k,v] of form){
      if(k==='photos'||k==='thumbs')continue;
      failureIf(!allowed.has(k)||typeof v!=='string'||Object.hasOwn(fields,k));fields[k]=v;
    }
    const s=validate(fields),media=[];
    for(let i=0;i<files.length;i++)media.push({display:await processPhoto(files[i],2000),thumb:await processPhoto(thumbs[i],640)});
    const receipt=await digest(JSON.stringify(s)+JSON.stringify(await Promise.all(media.map(m=>digest(m.display)))));
    const prior=()=>db.prepare('SELECT receipt FROM voices WHERE request_key=?').bind(s.requestId).first();
    const previous=await prior();
    if(previous){if(previous.receipt!==receipt)throw failure(409,'duplicate');return}
    const id=crypto.randomUUID(),location=s.district?suggest(s.city,s.district,s.area):null;
    const pair=titles(s.name.trim()),english=sourceOf(s.story)==='en';
    const data={...pick(s,'name city category story language relationship attribution credit proposal consent email'),...pair,
      contributor:s.email,canonical:s.name,original_place:s.proposal,total:files.length,opt_in:s.optIn,translation:'',translated_by:'',
      note:'',published:null,x:null,y:null,confirmed:'',relationship_translation:'',credit_translation:'',proposal_translation:'',
      review_story:english?s.story:'',review_state:english?'original':'unconfigured',english_display:'',
      shared_district:s.district,shared_area:s.area,suggested:location?.zh||'',precision:location?'district':'',
      suggested_x:location?.x??null,suggested_y:location?.y??null,
      resolution:!s.district?'private':s.city==='new'?'unsupported':location?'matched':'manual'};
    try{
      for(const [slot,images] of media.entries())for(const [size,bytes] of Object.entries(images))
        await bucket.put(fileKey(id,slot,size),bytes,{httpMetadata:{contentType:bytes[0]===255?'image/jpeg':'image/webp'}});
      await db.prepare("INSERT INTO voices VALUES(?,?,?,?,'pending',1,?)").bind(id,s.requestId,receipt,Date.now(),JSON.stringify(data)).run();
    }catch(error){
      const current=await db.prepare('SELECT id,receipt FROM voices WHERE request_key=?').bind(s.requestId).first();
      if(current?.id!==id)await removePhotos({id,total:files.length});
      if(current?.receipt===receipt)return;
      if(current)throw failure(409,'duplicate');
      throw error;
    }
  }
  async function photo(id,slot,size,privateRead){
    const row=await get(id,!privateRead);
    if(Number(slot)>=row.total)throw missing();
    const image=await bucket.get(fileKey(id,slot,size));
    if(!image)throw missing();
    if(!privateRead)await get(id,true);
    return image;
  }
  async function overview(){
    const items=[],groups=new Map();
    const {results}=await db.prepare('SELECT id,created,status,version,data FROM voices ORDER BY created DESC,id').all();
    for(const result of results){
      const r=columns(result),item={...pick(r,labels+' attribution status created canonical contributor x y'),is_demo:0};
      items.push(item);
      if(r.city!=='new')continue;
      const key=item.placeKey=normalize(r.proposal);
      if(!groups.has(key))groups.set(key,{key,is_demo:0,place:r.proposal,objects:new Set(),people:new Set(),entries:0});
      const g=groups.get(key);g.entries++;
      if(isLive(r)){g.objects.add(normalize(r.canonical));g.people.add(contact(r.contributor))}
    }
    const cities=[...groups.values()].map(g=>({...g,objects:g.objects.size,people:g.people.size,ready:g.objects.size>=20&&g.people.size>=10}));
    return {items,cities};
  }
  async function gallery(city=null){
    const {results}=await db.prepare("SELECT id,created,status,version,data FROM voices WHERE status='published' ORDER BY json_extract(data,'$.published') DESC,id DESC").all();
    return results.map(columns).filter(row=>isLive(row)&&(city===null||row.city===city&&featured(row)))
      .map(row=>pick(row,city===null?labels:'id name name_en name_zh category x y'));
  }
  async function publicEntry(id){
    const row=await get(id,true);
    return {...pick(row,publicFields),featured:Number(featured(row)),can_translate:Number(!!(row.opt_in||row.translation)),...approvedLocation(row)};
  }
  async function translate(row){
    if(!isLive(row)||!row.opt_in&&!row.translation)throw missing();
    if(row.translation)return row;
    let text;
    try{text=await machineTranslate(row.story,row.language,row.language==='en'?'zh':'en')}catch{throw failure(503,'retry')}
    if(!text||text===row.story)throw failure(503,'retry');
    row.translation=field(text,6000);row.translated_by='machine';
    return save(row);
  }
  async function change(id,data){
    const row=await get(id);
    if(row.version!==data.version)throw failure(409,'stale');
    const op=data.action;
    switch(op){
      case 'translate':return review(await translate(row));
      case 'delete':{
        // Make the entry private before deleting the private media. Partial failures remain retriable.
        if(isLive(row))Object.assign(row,await save({...row,status:'pending',published:null,x:null,y:null}));
        const deleted=await db.prepare('DELETE FROM voices WHERE id=? AND version=?').bind(id,row.version).run();
        if(!deleted.meta.changes)throw failure(409,'stale');
        await removePhotos(row);return;
      }
      case 'confirmLocation':case 'feature':{
        const confirming=op==='confirmLocation';
        failureIf(!row.shared_district||row.city==='new'||'x' in data||'y' in data||
          !(isLive(row)||confirming&&row.status==='pending'),'notEligible');
        const pos=optionsFor(row.city).find(p=>p.zh===(confirming?data.district:row.confirmed));
        failureIf(!pos,'position');
        if(confirming){
          if(row.confirmed!==pos.zh)row.x=row.y=null;
          row.confirmed=pos.zh;row.precision='district';
        }else{row.x=pos.x;row.y=pos.y}
        break;
      }
      case 'unfeature':failureIf(!featured(row),'notEligible');row.x=row.y=null;break;
      case 'pending':case 'reject':case 'revision':
        row.status=op==='reject'?'rejected':op;row.published=row.x=row.y=null;
        row.note=field(data.note||'',800,op==='revision',true);break;
      case 'save':case 'publish':{
        const publish=op==='publish',live=publish||isLive(row);
        failureIf(publish&&row.status!=='pending','notEligible');
        const en=field(data.name_en??row.name_en,100,false).trim(),zh=field(data.name_zh??row.name_zh,100,false).trim();
        failureIf(han(en)||zh&&!han(zh)||live&&(!en||!zh),'titles');
        const draft=field(data.review_story??row.review_story,6000,false);
        const original=sourceOf(row.story)==='en'&&draft===row.story;
        failureIf(live&&(!original&&!englishText(draft)||publish&&!original&&data.review_story===undefined),'english');
        if(draft!==row.review_story){
          failureIf(!original&&!englishText(draft),'english');
          row.review_story=draft;row.review_state=original?'original':'edited';
        }
        row.name_en=en;row.name_zh=zh;
        row.relationship_translation=field(data.relationship_translation??row.relationship_translation,1000,false).trim();
        row.credit_translation=row.attribution==='anonymous'?'':field(data.credit_translation??row.credit_translation,80,false).trim();
        row.canonical=field(data.canonical??row.canonical,100).trim();
        row.contributor=contact(field(data.contributor??row.contributor,254,true,true));
        failureIf(!normalize(row.canonical)||!isEmail(row.contributor),'identity');
        if(row.city==='new'){
          row.proposal=proposed(data.proposal??row.proposal);
          row.proposal_translation=field(data.proposal_translation??row.proposal_translation,90,false).trim();
        }
        if(row.language==='zh'){
          if(live){row.translation=draft;row.translated_by='editor'}
        }else{
          if(live)row.english_display=original?'':draft;
          const text=field(data.translation??row.translation,6000,false);
          if(text!==row.translation){row.translation=text;row.translated_by=text?'editor':''}
        }
        if(publish){row.status='published';row.published=Date.now()}
        break;
      }
      default:throw failure(422,'invalid');
    }
    return review(await save(row));
  }
  return {get,review,submit,overview,change,photo,publicEntry,gallery,translate};
}
