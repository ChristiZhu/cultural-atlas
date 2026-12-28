import {failure} from '../shared/validation.js';
const reject=()=>{throw failure(422,'photo')};
// Only accept a single, metadata-free WebP frame produced by the upload canvas.
// Rebuild a canonical RIFF container. No EXIF, filenames, animations or comments survive.
export async function processPhoto(file,limit){
  if(!file||!['image/webp','image/jpeg'].includes(file.type)||!file.size||file.size>8388608)reject();
  const bytes=new Uint8Array(await file.arrayBuffer());
  if(bytes.length<32)reject();
  if(file.type==='image/jpeg')return baselineJPEG(bytes,limit);
  const view=new DataView(bytes.buffer);
  const text=i=>String.fromCharCode(...bytes.slice(i,i+4));
  if(text(0)!=='RIFF'||text(8)!=='WEBP'||view.getUint32(4,true)!==bytes.length-8)reject();
  let i=12,width,height,payload;
  while(i+8<=bytes.length){
    const tag=text(i),size=view.getUint32(i+4,true),start=i+8,next=start+size+(size&1);
    if(next>bytes.length)reject();
    if(tag==='VP8 '||tag==='VP8L'){
      if(payload||size<10)reject();
      if(tag==='VP8 '){
        if(bytes[start]&1||bytes[start+3]!==0x9d||bytes[start+4]!==1||bytes[start+5]!==0x2a)reject();
        width=view.getUint16(start+6,true)&0x3fff;height=view.getUint16(start+8,true)&0x3fff;
      }else{
        if(bytes[start]!==47)reject();
        const flags=view.getUint32(start+1,true);
        width=1+(flags&0x3fff);height=1+((flags>>>14)&0x3fff);
      }
      payload=bytes.subarray(i,next);
    }else if(!['VP8X','ICCP','EXIF','XMP '].includes(tag))reject();
    i=next;
  }
  if(i!==bytes.length||!payload||!width||!height||Math.max(width,height)>limit)reject();
  const clean=new Uint8Array(12+payload.length);clean.set(bytes.subarray(0,12));clean.set(payload,12);
  new DataView(clean.buffer).setUint32(4,clean.length-8,true);
  return clean;
}

// Some browsers only encode JPEG and PNG in canvas. Keep a single baseline
// JPEG scan, discarding APP/COM segments before the private object write.
function baselineJPEG(bytes,limit){
  if(bytes[0]!==255||bytes[1]!==216)reject();
  let i=2,frame=false;
  const parts=[bytes.subarray(0,2)];
  while(i+4<=bytes.length){
    if(bytes[i]!==255)reject();
    const tag=bytes[i+1],n=(bytes[i+2]<<8)+bytes[i+3],end=i+2+n;
    if(n<2||end>bytes.length)reject();
    if(tag===0xda){
      if(!frame||n<6||end+2>=bytes.length)reject();
      for(let j=end;j<bytes.length-2;j++)if(bytes[j]===255){
        const code=bytes[++j];if(code!==0&&(code<0xd0||code>0xd7))reject();
      }
      if(bytes.at(-2)!==255||bytes.at(-1)!==217)reject();
      parts.push(bytes.subarray(i));
      const clean=new Uint8Array(parts.reduce((l,p)=>l+p.length,0));
      let at=0;for(const part of parts){clean.set(part,at);at+=part.length}
      return clean;
    }
    if(tag===0xc0){
      if(frame||n<11)reject();
      const h=(bytes[i+5]<<8)+bytes[i+6],w=(bytes[i+7]<<8)+bytes[i+8];
      if(!h||!w||Math.max(w,h)>limit)reject();
      frame=true;
    }
    if([0xc0,0xc4,0xdb,0xdd].includes(tag))parts.push(bytes.subarray(i,end));
    else if(tag!==0xfe&&(tag<0xe0||tag>0xef))reject();
    i=end;
  }
  reject();
}
