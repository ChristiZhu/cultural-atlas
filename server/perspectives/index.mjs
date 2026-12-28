import {reviewQueue} from './english.mjs';
import {createServer} from 'node:http';
import {createReadStream,statSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {isIP} from 'node:net';
import {fileURLToPath} from 'node:url';
import {openStore,root,failure} from './store.mjs';
import {auth} from './auth.mjs';
import {intake,readBody} from './uploads.mjs';
import {machineTranslate} from '../../dist/scripts/community/translation.js';

const views=fileURLToPath(new URL('./views/',import.meta.url));
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css',
  '.svg':'image/svg+xml','.json':'application/json','.otf':'font/otf','.woff2':'font/woff2',
  '.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp'};
const missing=()=>failure(404,'missing');
function file(req,res,path){
  const type=mime[extname(path)],stat=statSync(path,{throwIfNoEntry:false});
  if(!type||!stat?.isFile())throw missing();
  res.writeHead(200,{'Content-Type':type,'Content-Length':stat.size});
  if(req.method==='HEAD')res.end();
  else createReadStream(path).on('error',()=>res.destroy()).pipe(res);
}
async function jsonBody(req){
  if(req.headers['content-type']?.split(';')[0]!=='application/json')throw failure(415,'invalid');
  const body=await readBody(req,48*1024);
  try{
    const data=JSON.parse(body.toString());
    if(!data||Array.isArray(data)||typeof data!=='object')throw Error();
    return data;
  }catch{throw failure(400,'invalid');}
}
function checkOrigin(value){
  const u=new URL(value);
  if(u.origin!==value||(u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname))))
    throw Error('Use an exact HTTPS origin without a path. HTTP is limited to loopback previews.');
  return u;
}

export function createPerspectiveServer({database,origin,publicOrigin='',proxy=false,clock=Date.now,translator=machineTranslate,reviewTranslator}={}){
  const service=checkOrigin(origin);
  if(publicOrigin&&checkOrigin(publicOrigin).protocol!==service.protocol)throw Error('The public and review origins must use the same scheme.');
  const secure=service.protocol==='https:';
  if(process.env.NODE_ENV==='production'&&!secure)throw Error('Set a public HTTPS REVIEW_ORIGIN and terminate TLS at your reverse proxy.');
  const split=secure&&publicOrigin&&publicOrigin!==origin;
  const store=openStore(database);
  const reviews=reviewQueue(store,reviewTranslator);
  const session=auth(store,secure);
  let active=0;
  const translations=new Map();
  async function translate(row){
    // The external translator is restricted to public, opted-in stories.
    if(row.is_demo||!row.opt_in||row.translation||row.status!=='published')return;
    if(translations.has(row.id))return translations.get(row.id);
    const task=(async()=>{
      try{
        const text=await translator(row.story,row.language,row.language==='en'?'zh':'en');
        if(text&&text!==row.story)store.setTranslation(row.id,row.version,text);
      }catch{ /* Keep the original available for a later retry. */ }
    })();
    translations.set(row.id,task);
    try{await task;}finally{translations.delete(row.id);}
  }
  const server=createServer(async(req,res)=>{
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Frame-Options','DENY');
    if(secure)res.setHeader('Strict-Transport-Security','max-age=31536000');
    const json=(status,data)=>{
      res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});
      res.end(JSON.stringify(data));
    };
    const redirect=path=>{res.writeHead(303,{Location:path});res.end();};
    try{
      if(req.headers.host!==service.host)throw failure(403,'origin');
      const url=new URL(req.url,origin),path=url.pathname;
      if(url.origin!==origin)throw failure(403,'origin');
      const now=clock(),method=req.method,read=method==='GET'||method==='HEAD';
      const ip=proxy?req.headers['x-real-ip']:req.socket.remoteAddress;
      if(!isIP(ip))throw failure(403,'proxy');
      const client=req.headers.origin;
      if(path==='/')return redirect(split?publicOrigin+'/cultural-atlas/':'/cultural-atlas/');
      if(read&&path.startsWith('/cultural-atlas/')){
        const relative=decodeURIComponent(path.slice('/cultural-atlas/'.length));
        if(relative.split('/').some(p=>p.startsWith('.'))||relative.includes('\\')||relative.includes('\0'))throw missing();
        // On a separate production origin serve only the portal's shared visual assets and modules.
        if(split){
          if(!relative)return redirect(publicOrigin+'/cultural-atlas/');
          if(!/^(assets\/(?:fonts\/|pattern-icons\/|map\/|site-logo\.svg$)|scripts\/(?:city-data|icon-names)\.js$|social-impact\/(?:ui\.js|pin\.js|paper\.css)$)/.test(relative))throw missing();
        }
        const target=resolve(root,relative+(path.endsWith('/')?'index.html':''));
        if(!target.startsWith(root))throw missing();
        return file(req,res,target);
      }
      if(path==='/review'||path.startsWith('/review/')){
        res.setHeader('X-Robots-Tag','noindex, nofollow');
        res.setHeader('Cross-Origin-Resource-Policy','same-origin');
        res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; img-src 'self' data:; script-src 'self'; style-src 'self'");
        if(client&&client!==origin)throw failure(403,'origin');
        if(!read&&(client!==origin||req.headers['x-atlas-editor']!=='1'))throw failure(403,'origin');
        if(read&&path==='/review/login')return file(req,res,views+'login.html');
        if(read&&path==='/review/login.js')return file(req,res,views+'login.js');
        if(method==='POST'&&path==='/review/api/login'){
          const cookie=await session.login(await jsonBody(req),ip,now);
          res.setHeader('Set-Cookie',cookie);
          return json(200,{ok:true});
        }
        const expires=session.expires(req,now);
        if(read&&(path==='/review'||path==='/review/')){
          if(!expires)return redirect('/review/login');
          return file(req,res,views+'portal.html');
        }
        if(!expires)throw failure(401,'expired');
        if(read&&path==='/review/portal.js')return file(req,res,views+'portal.js');
        if(method==='POST'&&path==='/review/api/logout'){
          res.setHeader('Set-Cookie',session.logout(req));
          return json(200,{ok:true});
        }
        if(method==='POST'&&path==='/review/api/remove-demos'){
          const body=await jsonBody(req);
          if(!session.expires(req,clock()))throw failure(401,'expired');
          if(body.confirm!=='remove-demos')throw failure(422,'invalid');
          return json(200,{removed:store.removeDemos()});
        }
        if(read&&path==='/review/api/entries')return json(200,{...store.overview(),expires,publicOrigin:publicOrigin||origin});
        const m=path.match(/^\/review\/api\/entries\/([a-f0-9-]{36})(?:\/([0-2])\/(thumb|display))?$/);
        if(!m)throw missing();
        const [,id,slot,size]=m;
        if(read&&size)return photograph(id,slot,size,true);
        if(read)return json(200,{entry:store.find(id),expires});
        if(method==='POST'&&!size){
          const data=await jsonBody(req);
          if(!session.expires(req,clock()))throw failure(401,'expired');
          const row=store.change(id,data,clock());
          if(['retryEnglish','pending'].includes(data.action))reviews.wake();
          if(data.action==='translate'){
            await translate(row);
            if(!session.expires(req,clock()))throw failure(401,'expired');
            return json(200,{entry:store.find(id)});
          }
          return json(200,{entry:row});
        }
        throw missing();
      }
      if(!path.startsWith('/api/perspectives/'))throw missing();
      if(client&&client!==origin&&client!==publicOrigin)throw failure(403,'origin');
      if(client){
        res.setHeader('Vary','Origin');
        res.setHeader('Access-Control-Allow-Origin',client);
      }
      if(method==='OPTIONS'){
        res.writeHead(204,{'Access-Control-Allow-Methods':'GET, POST','Access-Control-Allow-Headers':'Content-Type, X-Atlas-Submission'});return res.end();
      }
      const route=path.slice('/api/perspectives/'.length);
      if(read&&route==='gallery')return json(200,{items:store.gallery()});
      if(read&&route==='markers')return json(200,{items:store.markers(url.searchParams.get('city')||'')});
      const entry=route.match(/^gallery\/([a-f0-9-]{36})(?:\/([0-2])\/(thumb|display))?$/);
      if(read&&entry){
        if(entry[3])return photograph(entry[1],entry[2],entry[3],false);
        const item=store.publicEntry(entry[1]);
        if(!item)throw missing();
        return json(200,{item});
      }
      const translation=route.match(/^gallery\/([a-f0-9-]{36})\/translate$/);
      if(translation&&method==='POST'){
        if(!client||req.headers['x-atlas-submission']!=='1')throw failure(403,'origin');
        const id=translation[1],item=store.publicEntry(id);
        if(!item||!item.can_translate)throw missing();
        if(!item.translation){
          store.rate('translate:'+ip,30,60*60*1000,now);
          store.rate('translate:all',200,24*60*60*1000,now);
          await translate(store.find(id));
        }
        // An editor may have withdrawn the story or added a translation during the request.
        const current=store.publicEntry(id);
        if(!current)throw missing();
        if(!current.translation)throw failure(503,'retry');
        return json(200,{translation:current.translation,translated_by:current.translated_by});
      }
      if(route==='submit'&&method==='POST'){
        if(!client||req.headers['x-atlas-submission']!=='1')throw failure(403,'origin');
        if(!store.db.prepare('SELECT 1 FROM admin').get())throw failure(503,'notReady');
        store.rate('upload:'+ip,12,60*60*1000,now);
        store.rate('upload:all',250,24*60*60*1000,now);
        if(active>=2)throw failure(429,'rate');
        active++;
        try{await intake(req,store,now);reviews.wake();}finally{active--;}
        return json(201,{status:'pending'});
      }
      throw missing();
    }catch(error){
      if(!error.status)console.error('Perspective request failed',error.code||error.name);
      if(!res.headersSent)json(error.status||500,{error:error.status?error.code:'server'});
      else res.destroy();
    }
    function photograph(id,slot,size,privateRead){
      const bytes=store.photo(id,Number(slot),size,privateRead);
      if(!bytes)throw missing();
      res.writeHead(200,{'Content-Type':'image/webp','Content-Length':bytes.length});
      res.end(req.method==='HEAD'?undefined:bytes);
    }
  });
  server.requestTimeout=60000;
  server.headersTimeout=12000;
  server.on('close',()=>{reviews.close();store.db.close();});
  return server;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  process.umask(0o077);
  const port=Number(process.env.PORT||4381);
  const origin=process.env.REVIEW_ORIGIN||'http://127.0.0.1:'+port;
  const server=createPerspectiveServer({origin,publicOrigin:process.env.ATLAS_ORIGIN,proxy:process.env.TRUST_LOCAL_PROXY==='1'});
  server.listen(port,'127.0.0.1',()=>console.log('Atlas '+origin+'/cultural-atlas/social-impact/  ·  Editor '+origin+'/review'));
}
