import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {createPerspectiveServer} from '../server/perspectives/index.mjs';
import {configure,auth} from '../server/perspectives/auth.mjs';
import {openStore,validate,storyLanguage} from '../server/perspectives/store.mjs';

const sharp=createRequire(new URL('../server/perspectives/package.json',import.meta.url))('sharp');
const dir=mkdtempSync(join(tmpdir(),'atlas-perspectives-')),database=join(dir,'test.sqlite');
const username=randomUUID(),password=randomUUID();
const port=Number(process.env.TEST_PORT)||Math.floor(Math.random()*20000)+25000;
const origin='http://127.0.0.1:'+port;
const publicOrigin='http://localhost:4317';
let now=Date.now(),server,cookie='';
async function start(){
  server=createPerspectiveServer({database,origin,publicOrigin,clock:()=>now});
  server.listen(port,'127.0.0.1');await once(server,'listening');
}
const close=()=>new Promise(resolve=>server.close(resolve));
const get=(path,token=cookie,headers={})=>fetch(origin+path,{redirect:'manual',headers:{connection:'close',cookie:token,...headers}});
const editor=(path,data,token=cookie,source=origin)=>fetch(origin+'/review/api/'+path,{method:'POST',
  headers:{connection:'close',cookie:token,origin:source,'Content-Type':'application/json','X-Atlas-Editor':'1'},body:JSON.stringify(data)});
const overview=async()=> (await get('/review/api/entries')).json();
const gallery='/api/perspectives/gallery',pins='/api/perspectives/markers?city=guangzhou';
const entry=async id=>(await (await get('/review/api/entries/'+id)).json()).entry;
const change=async(id,action,data={})=>{
  const version=(await entry(id)).version;
  const result=await editor('entries/'+id,{version,action,...data});
  assert.equal(result.status,200,action);
  return (await result.json()).entry;
};
const login=async()=>{
  const result=await editor('login',{username,password});
  assert.equal(result.status,200);
  const header=result.headers.get('set-cookie');
  assert.match(header,/HttpOnly; SameSite=Strict/);cookie=header.split(';')[0];
};
const image=await sharp({create:{width:80,height:90,channels:3,background:'#e8ca75'}})
  .withExif({IFD0:{Artist:'DO NOT PUBLISH'}}).jpeg().toBuffer();
const send=async(extra={},bytes=image)=>{
  const body=new FormData();
  for(const [key,value] of Object.entries({city:'guangzhou',credit:'hidden',email:'private@example.org',name:'早茶',
      attribution:'anonymous',language:'zh',category:'food',story:'第一次与妈妈饮早茶。',relationship:'在这里长大。',
      consent:'yes',requestId:randomUUID(),...extra}))body.append(key,value);
  body.append('photos',new Blob([bytes],{type:'image/jpeg'}),'morning.jpg');
  return fetch(origin+'/api/perspectives/submit',{method:'POST',body,headers:{connection:'close',origin:publicOrigin,'X-Atlas-Submission':'1'}});
};
test('Private intake, session, publication, independent map and distinct pilot totals over HTTP',async t=>{
  t.after(async()=>{if(server?.listening)await close();rmSync(dir,{recursive:true,force:true});});
  await start();
  assert.equal((await send()).status,503);
  const setup=openStore(database);
  await configure(setup,username,password);
  const cookieTest=await auth(setup,true).login({username,password},'test',now);
  assert.match(cookieTest,/^__Host-atlas-editor=.*; Secure$/);
  setup.db.close();
  assert.equal((await get('/review')).status,303);
  assert.equal((await get('/review/portal.js')).status,401);
  assert.equal((await get('/review/api/entries')).status,401);
  assert.equal((await get('/cultural-atlas/../server/perspectives/views/portal.html')).status,404);
  assert.equal((await get('/cultural-atlas/%2e%2e%2fwork%2fperspectives%2freview.sqlite')).status,404);
  assert.equal((await editor('login',{username,password},'','https://other.example')).status,403);
  assert.equal((await editor('login',{username,password:randomUUID()})).status,401);
  assert.equal((await get(gallery,'',{origin:'https://other.example'})).status,403);
  assert.equal((await send({status:'published'})).status,422);
  assert.equal((await send({story:'contact private@example.org'})).status,422);
  assert.equal((await send({consent:'no'})).status,422);
  assert.equal((await send({city:'new',proposal:'广州'})).status,422);
  assert.equal((await send({},Buffer.from('<svg width="100"/>'))).status,415);
  const requestId=randomUUID();
  for(let n=0;n<2;n++){
    const submitted=await send({requestId,shareArea:'yes',district:'天河区',area:'珠江新城'});
    assert.equal(submitted.status,201);
    assert.equal(submitted.headers.get('access-control-allow-origin'),publicOrigin);
    assert.deepEqual(await submitted.json(),{status:'pending'});
  }
  assert.equal((await send({requestId,story:'A different story.'})).status,409);
  await close();await start();
  await login();
  assert.equal((await get('/review')).status,200);
  const initial=await overview();
  assert.equal(initial.items.length,1);
  const {id,status}=initial.items[0];assert.equal(status,'pending');
  const privatePath='/review/api/entries/'+id,publicPath=gallery+'/'+id;
  assert.equal((await entry(id)).email,'private@example.org');
  assert.equal((await get(privatePath,'')).status,401);
  assert.equal((await get(privatePath+'/0/display','')).status,401);
  assert.equal((await get(privatePath+'/0/display')).status,200);
  assert.equal((await get(publicPath)).status,404);
  assert.equal((await get(publicPath+'/0/thumb')).status,404);
  assert.deepEqual((await (await get(gallery)).json()).items,[]);
  assert.equal((await editor('entries/'+id,{action:'publish',version:1},'')).status,401);
  assert.equal((await editor('entries/'+id,{action:'publish',version:1},cookie,publicOrigin)).status,403);
  assert.equal((await editor('entries/'+id,{action:'feature',version:1,x:.5,y:.5})).status,422);
  await change(id,'revision',{note:'Please check the photo.'});
  await change(id,'pending');
  await change(id,'publish',{translation:'My first morning tea with Mum.'});
  const item=(await (await get(publicPath,'')).json()).item;
  assert.equal(item.story,'第一次与妈妈饮早茶。');assert.equal(item.credit,'');assert.equal(item.translation,'My first morning tea with Mum.');
  assert.equal((await editor('entries/'+id,{action:'reject',version:1})).status,409);
  const bytes=Buffer.from(await (await get(publicPath+'/0/display','')).arrayBuffer());
  const meta=await sharp(bytes).metadata();assert.equal(meta.format,'webp');assert.equal(meta.exif,undefined);
  const markers=async()=> (await (await get(pins,'')).json()).items;
  assert.equal((await markers()).length,0);
  const pendingPlace=await entry(id);
  assert.equal(pendingPlace.suggested,'天河区');
  assert.equal(pendingPlace.precision,'district');
  assert.equal((await editor('entries/'+id,{version:pendingPlace.version,action:'feature'})).status,422);
  assert.equal((await editor('entries/'+id,{version:pendingPlace.version,action:'confirmLocation',district:'东城区'})).status,422);
  const approved=await change(id,'confirmLocation',{district:'天河区'});
  assert.equal((await editor('entries/'+id,{version:approved.version,action:'feature',x:.67,y:.27})).status,422);
  await change(id,'feature');
  const marker=(await markers())[0];
  assert.deepEqual([marker.x,marker.y],[pendingPlace.suggested_x,pendingPlace.suggested_y]);
  assert.equal((await (await get(publicPath,'')).json()).item.location_en,'Tianhe District · Zhujiang New Town');
  const adjusted=await change(id,'confirmLocation',{district:'海珠区'});
  assert.equal(adjusted.shared_district,'天河区');
  assert.deepEqual(await markers(),[]);
  assert.equal((await (await get(publicPath,'')).json()).item.location_en,'Haizhu District');
  await change(id,'feature');
  assert.notEqual((await markers())[0].x,marker.x);
  for(const path of [pins,gallery,publicPath]){
    const body=await (await get(path,'')).text();
    assert.doesNotMatch(body,/example\.org|email|hidden|contributor|request_id|Please check/);
  }
  await change(id,'unfeature');assert.equal((await markers()).length,0);
  assert.equal((await get(publicPath,'')).status,200);
  await change(id,'reject');
  assert.equal((await get(publicPath+'/0/display')).status,404);
  await change(id,'delete');assert.equal((await get(privatePath)).status,404);
  const progress=async()=> (await overview()).cities[0];
  const ids=[];
  for(let n=0;n<21;n++){
    if(n%8===0)now+=3601000;
    const response=await send({city:'new',proposal:n%2?'Nanjing':'NANJING',name:'Object '+n,
      email:'author'+(n%9)+'@example.org',language:'en',story:'A paper toy at home.',attribution:'nickname',credit:'M'});
    assert.equal(response.status,201);
    const row=(await overview()).items.find(row=>row.status==='pending');
    ids.push(row.id);
    if(n<20)await change(row.id,'publish',{name_zh:'物件 '+n});
  }
  assert.deepEqual([(await progress()).objects,(await progress()).people,(await progress()).ready],[20,9,false]);
  await change(ids[20],'publish',{name_zh:'物件 20',canonical:'Object 0',contributor:'last@example.org'});
  assert.deepEqual([(await progress()).objects,(await progress()).people,(await progress()).ready],[20,10,true]);
  await change(ids[1],'save',{canonical:'Object 0'});
  assert.deepEqual([(await progress()).objects,(await progress()).people,(await progress()).ready],[19,10,false]);
  await change(ids[1],'save',{canonical:'Object 1'});
  const final=await entry(ids[20]);
  assert.equal((await editor('entries/'+final.id,{action:'feature',version:final.version,x:.3,y:.15})).status,422);
  await change(final.id,'pending');assert.equal((await progress()).ready,false);
  assert.equal((await editor('logout',{})).status,200);
  assert.equal((await get('/review/api/entries')).status,401);
  await login();now+=8*3600000+1;
  assert.equal((await get('/review/api/entries')).status,401);
  assert.equal((await get('/review')).status,303);
  for(let n=0;n<6;n++)assert.equal((await editor('login',{})).status,401);
  assert.equal((await editor('login',{username,password})).status,429);
});

test('Display consent, object location, on-demand translation, separate demonstrations and clean-up',async t=>{
  const folder=mkdtempSync(join(tmpdir(),'atlas-display-'));
  const file=join(folder,'privacy.sqlite');
  const store=openStore(file),sent=[];
  await configure(store,username,password);
  let release,wait=false;
  const translator=async(...args)=>{
    sent.push(args);
    if(sent.length===1)throw Error('Provider offline');
    if(wait)await new Promise(resolve=>release=resolve);
    return 'I grew up with this bowl.';
  };
  server=createPerspectiveServer({database:file,origin,publicOrigin,translator,clock:()=>now});
  server.listen(port,'127.0.0.1');await once(server,'listening');
  t.after(async()=>{await close();store.db.close();rmSync(folder,{recursive:true,force:true});});
  await login();
  const translate=id=>fetch(origin+gallery+'/'+id+'/translate',{method:'POST',
      headers:{origin:publicOrigin,'X-Atlas-Submission':'1',connection:'close'}});
  const story='我从小就用这个碗。';
  const fields={consent:'display-translation-v2',story,language:'en',district:'Tianhe District',area:'Zhujiang New Town',shareArea:'yes'};
  assert.equal(storyLanguage('A blue bowl from 广州, used every single day.'),'en');
  assert.equal(storyLanguage('我在上海长大，最喜欢的早点是生煎包。It was hot!'),'zh');
  assert.equal((await send({area:'12 Example Street',shareArea:'yes'})).status,422);
  assert.equal((await send({location:'31.01,120.05'})).status,422);
  assert.equal((await send({is_demo:'1'})).status,422);
  assert.equal((await send(fields)).status,201);
  const id=(await overview()).items[0].id;
  assert.equal((await entry(id)).language,'zh');
  assert.equal((await translate(id)).status,404);
  await change(id,'reject');
  assert.equal((await translate(id)).status,404);
  await change(id,'pending');
  // Simulate a publication that predates private English drafts. Its
  // existing on-demand translation and consent checks still apply.
  store.db.prepare("UPDATE entries SET review_state='',review_story='' WHERE id=?").run(id);
  await change(id,'publish');assert.deepEqual(sent,[]);
  const item=async id=>(await (await get(gallery+'/'+id,'')).json()).item;
  const pub=await item(id);
  assert.equal(pub.location_en,'');assert.equal(pub.city,'guangzhou');assert(!('x' in pub||'y' in pub));
  assert.equal((await translate(id)).status,503);
  assert.equal((await item(id)).story,story);assert.equal((await item(id)).translation,'');
  assert.equal((await translate(id)).status,200);
  assert.equal((await item(id)).translated_by,'machine');
  assert.equal((await translate(id)).status,200);assert.deepEqual(sent,[[story,'zh','en'],[story,'zh','en']]);
  const insert=(data={},demo=false)=>store.submit(validate({
    requestId:randomUUID(),name:'Bowl',category:'craft',city:'new',proposal:'Chengdu',consent:'yes',
    attribution:'anonymous',email:'writer@example.invalid',relationship:'Local.',story:'A memory.',...data
  }),[{thumb:image,display:image}],now,{demo});
  const legacy=insert();
  store.db.prepare('UPDATE entries SET location=? WHERE id=?').run('Private older label',legacy);
  await change(legacy,'publish');
  assert.equal((await item(legacy)).location_en,'');
  assert.equal((await translate(legacy)).status,404);
  assert.equal(sent.length,2);
  const withdrawn=insert({...fields,shareArea:undefined});
  assert.equal(store.find(withdrawn).shared_district,'');
  store.db.prepare("UPDATE entries SET review_state='',review_story='' WHERE id=?").run(withdrawn);
  await change(withdrawn,'publish');
  wait=true;
  const inflight=translate(withdrawn);
  await new Promise((resolve,reject)=>{
    const timer=setInterval(()=>{if(release){clearInterval(timer);clearTimeout(limit);resolve();}},5);
    const limit=setTimeout(()=>{clearInterval(timer);reject(Error('Translation did not start'));},2000);
  });
  await change(withdrawn,'pending');release();
  assert.equal((await inflight).status,404);
  assert.equal(store.find(withdrawn).translation,'');
  const ids=[];
  for(let n=0;n<21;n++){
    const trial=insert({name:'Cup '+(n%20),email:'demo'+(n%10)+'@example.invalid'},true);
    ids.push(trial);
    store.db.prepare("UPDATE entries SET status='published',published=? WHERE id=?").run(now,trial);
  }
  const pin=insert({city:'guangzhou'},true);
  assert.equal((await editor('entries/'+pin,{version:1,action:'publish'})).status,422);
  // Simulate older published demos and a featured pin from a pre-upgrade database.
  store.db.prepare("UPDATE entries SET status='published',published=?,x=.3,y=.7,location='Older place',location_public=1 WHERE id=?").run(now,pin);
  const groups=(await overview()).cities;
  assert.equal(groups.length,1);
  const [live]=groups;
  assert.deepEqual([live.objects,live.people,live.ready],[1,1,false]);
  assert.equal((await get(gallery+'/'+pin,'')).status,404);
  assert.equal((await get(gallery+'/'+pin+'/0/display','')).status,404);
  assert.equal((await get(gallery+'/'+pin+'/0/thumb','')).status,404);
  assert.equal((await translate(pin)).status,404);
  assert.deepEqual(store.markers('guangzhou'),[]);
  assert(!store.gallery().some(r=>[pin,...ids].includes(r.id)));
  assert.equal((await editor('remove-demos',{confirm:'remove-demos'},'')).status,401);
  assert.equal((await editor('remove-demos',{})).status,422);
  assert.equal((await editor('remove-demos',{confirm:'remove-demos'},cookie,publicOrigin)).status,403);
  assert.equal((await (await editor('remove-demos',{confirm:'remove-demos'})).json()).removed,22);
  assert.equal((await overview()).items.length,3);
  assert.equal((await overview()).cities.length,1);
  assert.equal(store.markers('guangzhou').length,0);
  for(const key of [...ids,pin]){
    assert.equal(store.photo(key,0,'display',true),undefined);
    assert(!store.db.prepare('SELECT id FROM contacts WHERE id=?').get(key));
  }
  assert.equal((await item(id)).story,story);
  assert.equal((await item(legacy)).story,'A memory.');
});

test('Local district resolution, private drafts, bilingual labels and manual verification',t=>{
  const folder=mkdtempSync(join(tmpdir(),'atlas-places-')),store=openStore(join(folder,'db.sqlite'));
  t.after(()=>{store.db.close();rmSync(folder,{recursive:true,force:true});});
  const input={city:'beijing',district:'Dongcheng District',area:'Nanluoguxiang area',shareArea:'yes',
    name:'红塑料凳子',category:'everyday',attribution:'anonymous',email:'editor@example.test',
    story:'楼下小店的凳子。',relationship:'本地人',consent:'yes'};
  const add=extra=>store.submit(validate({...input,...extra,requestId:randomUUID()}),[],Date.now());
  const act=(id,action,params)=>store.change(id,{version:store.find(id).version,action,
    ...(action==='publish'?{review_story:'The stool outside the shop downstairs.'}:{}),...params},Date.now());
  for(const area of ['海珠路２号','十三楼','Apartment B','65.233, 15.60','123 Main St','北街三号院']){
    assert.throws(()=>add({area}),/area/);
  }
  const id=add(),row=store.find(id);
  assert.equal(row.suggested,'东城区');assert.equal(row.resolution,'matched');
  assert.equal(row.name_en,'Red Plastic Stool');assert.equal(row.name_zh,input.name);
  const districtOnly=store.find(add({area:'',district:'东城区'}));
  assert.deepEqual([row.suggested_x,row.suggested_y],[districtOnly.suggested_x,districtOnly.suggested_y]);
  assert.equal(store.find(add({area:'珠江新城'})).resolution,'manual');
  act(id,'confirmLocation',{district:'东城区'});act(id,'publish');act(id,'feature');
  assert.equal(store.publicEntry(id).location_zh,'东城区 · 南锣鼓巷');
  assert.equal(store.publicEntry(id).name,input.name);
  const privateId=add({shareArea:undefined});
  act(privateId,'publish');
  assert.equal(store.publicEntry(privateId).location_zh,'');
  assert.equal(store.find(privateId).shared_area,'');
  assert.throws(()=>act(privateId,'confirmLocation',{district:'东城区'}),/notEligible/);
  assert.throws(()=>act(privateId,'feature'),/notEligible/);
  assert.doesNotMatch(JSON.stringify(store.publicEntry(privateId)),/Dongcheng|Nanluoguxiang/);
  const manual=add({name:'木制小板凳',district:'Unrecognized',area:''});
  assert.equal(store.find(manual).suggested_x,null);
  assert.throws(()=>act(manual,'publish'),/titles/);
  assert.throws(()=>act(manual,'publish',{name_en:'木凳'}),/titles/);
  act(manual,'confirmLocation',{district:'东城区'});
  act(manual,'publish',{name_en:'Wooden Stool'});
  assert.equal(store.publicEntry(manual).name_en,'Wooden Stool');
  assert.equal(store.publicEntry(manual).name,'木制小板凳');
});
