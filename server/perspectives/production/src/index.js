import {auth,limit} from './auth.js';
import {storage} from './storage.js';
import {failure} from '../shared/validation.js';
import files from '../shared/assets.json';
const publicOrigin='https://christizhu.github.io';
const maxBody=3*8388608+3*1048576+65536;
const missing=()=>failure(404,'missing');
async function body(req,max){
  if(!req.body||Number(req.headers.get('Content-Length'))>max)throw failure(413,'invalid');
  const reader=req.body.getReader(),chunks=[];let length=0;
  while(true){
    const {value,done}=await reader.read();if(done)break;
    length+=value.byteLength;
    if(length>max){await reader.cancel();throw failure(413,'invalid')}
    chunks.push(value);
  }
  return new Response(new Blob(chunks),{headers:{'Content-Type':req.headers.get('content-type')}});
}
async function readJSON(req){
  if(!req.headers.get('content-type')?.startsWith('application/json'))throw failure(415,'invalid');
  const data=await (await body(req,49152)).json().catch(()=>null);
  if(!data||typeof data!=='object'||Array.isArray(data))throw failure(400,'invalid');
  return data;
}
export default {async fetch(req,env){
 const url=new URL(req.url),path=url.pathname,method=req.method,read=method==='GET'||method==='HEAD';
 const origin=req.headers.get('Origin'),ip=req.headers.get('cf-connecting-ip')||'shared';
 const headers=new Headers({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
   'X-Frame-Options':'DENY','X-Robots-Tag':'noindex, nofollow','Strict-Transport-Security':'max-age=31536000',
   'Content-Security-Policy':"default-src 'self'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; img-src 'self' data:; font-src 'self' "+publicOrigin+"; script-src 'self'; style-src 'self' 'unsafe-inline'"});
 const answer=(v,status=200,type='application/json; charset=utf-8')=>{
   headers.set('Content-Type',type);return new Response(method==='HEAD'?null:v,{status,headers});
 };
 const json=(obj,status=200)=>answer(JSON.stringify(obj),status);
 const redirect=where=>{headers.set('Location',where);return answer(null,303)};
 const db=env.DB,store=storage(env);
 const asset=()=>{
   if(!Object.hasOwn(files,path))throw missing();
   const [mime,data]=files[path];return answer(data,200,mime);
 };
 const photo=async(parts,privateRead)=>{
   const stream=await store.photo(parts[1],parts[2],parts[3],privateRead);
   return answer(stream.body,200,stream.httpMetadata?.contentType==='image/jpeg'?'image/jpeg':'image/webp');
 };
 try{
  if(path==='/'||path==='/cultural-atlas/')return redirect(publicOrigin+'/cultural-atlas/');
  if(read&&path.startsWith('/cultural-atlas/'))return asset();
  if(path==='/review'||path.startsWith('/review/')){
    headers.set('Cross-Origin-Resource-Policy','same-origin');
    if(origin&&origin!==url.origin||!read&&(origin!==url.origin||req.headers.get('x-atlas-editor')!=='1'))throw failure(403,'origin');
    if(read&&path==='/review/login')return asset();
    if(read&&path==='/review/login.js')return answer(LOGIN_JS,200,'text/javascript; charset=utf-8');
    const session=auth(req,env,ip);
    if(read&&path==='/review/api/salt')return json({salt:session.salt});
    if(method==='POST'&&path==='/review/api/login'){
      headers.set('Set-Cookie',await session.login(await readJSON(req)));return json({ok:true});
    }
    const active=await session.current();
    if(read&&(path==='/review'||path==='/review/'))return active?asset():redirect('/review/login');
    if(!active)throw failure(401,'expired');
    const expires=active.expires;
    if(read&&path==='/review/portal.js')return asset();
    if(method==='POST'&&path==='/review/api/logout'){
      headers.set('Set-Cookie',await session.logout(active));return json({ok:true});
    }
    if(read&&path==='/review/api/entries')return json({...await store.overview(),expires,publicOrigin});
    const m=path.match(/^\/review\/api\/entries\/([a-f0-9-]{36})(?:\/([0-2])\/(display|thumb))?$/);
    if(!m)throw missing();
    if(read&&m[3])return await photo(m,true);
    if(read)return json({entry:store.review(await store.get(m[1])),expires});
    if(method==='POST'&&!m[3]){
      const data=await readJSON(req);
      if(!await session.current())throw failure(401,'expired');
      return json({entry:await store.change(m[1],data),expires});
    }
    throw missing();
  }
  if(!path.startsWith('/api/perspectives/'))throw missing();
  if(origin&&origin!==publicOrigin&&origin!==url.origin)throw failure(403,'origin');
  headers.set('Vary','Origin');
  if(origin)headers.set('Access-Control-Allow-Origin',origin);
  if(method==='OPTIONS'){
    headers.set('Access-Control-Allow-Methods','GET, POST');headers.set('Access-Control-Allow-Headers','Content-Type, X-Atlas-Submission');
    return answer(null,204);
  }
  const route=path.slice('/api/perspectives/'.length);
  if(read&&route==='gallery')return json({items:await store.gallery()});
  if(read&&route==='markers')return json({items:await store.gallery(url.searchParams.get('city')||'')});
  const m=route.match(/^gallery\/([a-f0-9-]{36})(?:\/([0-2])\/(display|thumb))?$/);
  if(read&&m)return m[3]?await photo(m,false):json({item:await store.publicEntry(m[1])});
  if(method!=='POST')throw missing();
  if(!origin||req.headers.get('x-atlas-submission')!=='1')throw failure(403,'origin');
  if(route==='submit'){
    if(!env.EDITOR_CONFIG||!env.MEDIA)throw failure(503,'notReady');
    if(!req.headers.get('content-type')?.startsWith('multipart/form-data;'))throw failure(415,'invalid');
    await limit(db,'upload:'+ip,12,3600000);await limit(db,'upload:all',250,3600000);
    const form=await (await body(req,maxBody)).formData().catch(()=>{throw failure(400,'invalid')});
    await store.submit(form);return json({status:'pending'},201);
  }
  const t=route.match(/^gallery\/([a-f0-9-]{36})\/translate$/);
  if(t){
    const item=await store.publicEntry(t[1]);if(!item.can_translate)throw missing();
    if(!item.translation){
      await limit(db,'translate:'+ip,30,3600000);await limit(db,'translate:total',200,86400000);
      await store.translate(await store.get(t[1],true));
    }
    const {translation,translated_by}=await store.publicEntry(t[1]);return json({translation,translated_by});
  }
  throw missing();
 }catch(e){
   if(!e.status)console.error('Community Voices request failed',e.name);
   return json({error:e.status?e.code:'server'},e.status||500);
 }
}};
