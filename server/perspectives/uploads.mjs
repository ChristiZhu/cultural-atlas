import sharp from 'sharp';
import {failure,validate} from './store.mjs';

const MiB=1024*1024;
const photoLimit=8*MiB;
sharp.cache(false);

export async function readBody(req,limit){
  if(Number(req.headers['content-length'])>limit)throw failure(413,'size');
  let size=0;
  const chunks=[];
  for await(const chunk of req){
    size+=chunk.length;
    if(size>limit)throw failure(413,'size');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export async function photo(file){
  if(!file||typeof file==='string'||!file.size||file.size>photoLimit)throw failure(422,'photo');
  const input=Buffer.from(await file.arrayBuffer());
  const type=input.subarray(0,3).equals(Buffer.from([255,216,255]))?'jpeg':
    input.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?'png':
    input.toString('ascii',0,4)==='RIFF'&&input.toString('ascii',8,12)==='WEBP'?'webp':'';
  if(!type||file.type!=='image/'+type)throw failure(415,'photo');
  try{
    const source=sharp(input,{failOn:'warning',limitInputPixels:24000000});
    const meta=await source.metadata();
    if(meta.format!==type||meta.width>8000||meta.height>8000||meta.pages>1||
       (type==='png'&&input.includes(Buffer.from('acTL'))))throw Error('Unsupported image');
    // Decode before persistence. Sharp drops EXIF, GPS, profiles and comments on re-encoding.
    const display=await source.rotate().resize(2000,2000,{fit:'inside',withoutEnlargement:true})
      .webp({quality:87}).timeout({seconds:12}).toBuffer();
    const thumb=await sharp(display).resize(640,640,{fit:'inside',withoutEnlargement:true}).webp({quality:80}).toBuffer();
    return {display,thumb};
  }catch{throw failure(422,'photo');}
}

export async function intake(req,store,now){
  const type=req.headers['content-type']||'';
  if(!/^multipart\/form-data;/i.test(type))throw failure(415,'photo');
  const body=await readBody(req,3*photoLimit+65536);
  let form;
  try{form=await new Response(body,{headers:{'Content-Type':type}}).formData();}
  catch{throw failure(400,'invalid');}
  const fields=Object.create(null),files=form.getAll('photos');
  if(!files.length||files.length>3)throw failure(422,'photo');
  for(const [key,value] of form){
    if(key==='photos')continue;
    if(typeof value!=='string'||Object.hasOwn(fields,key)||
       !['city','proposal','name','district','area','shareArea','category','language','story','relationship','email','credit',
        'attribution','consent','translate','requestId'].includes(key))throw failure(422,'invalid');
    fields[key]=value;
  }
  const entry=validate(fields);
  const photos=[];
  for(const file of files)photos.push(await photo(file));
  store.submit(entry,photos,now);
}
