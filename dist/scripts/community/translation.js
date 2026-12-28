/** Shared by the gallery, Node and the hosted worker. Only public reflections are translated. */
const han=/\p{Script=Han}/u, latin=/\p{Script=Latin}/u;
export const reflectionLanguage=text=>han.test(text)?'zh':'en';
export const needsTranslation=(text,target)=>(target==='zh'?latin:han).test(text);

export function translationChunks(text) {
  const chunks=[],encoder=new TextEncoder();
  let chunk='';
  for(const token of text.match(/[^。！？.!?\n]+[。！？.!?\n]*|[。！？.!?\n]+/gu)||[]){
    if(encoder.encode(chunk+token).length<=450){chunk+=token;continue;}
    if(chunk){chunks.push(chunk);chunk='';}
    for(const word of token.match(/[a-zA-Z]{1,100}|./gsu)){
      if(encoder.encode(chunk+word).length>450){chunks.push(chunk);chunk='';}
      chunk+=word;
    }
  }
  if(chunk)chunks.push(chunk);
  return chunks;
}

// Preserve target-language runs, line breaks, emoji and links verbatim. Keep
// punctuation between words of the same script for sentence-level context.
function segments(text,target) {
  const parts=[],source=target==='zh'?'en':'zh';
  const pattern=source==='zh'
    ? /\p{Script=Han}+(?:[\p{P}\p{N}\p{Zs}]*\p{Script=Han}+)*/gu
    : /\p{Script=Latin}+(?:[\p{P}\p{N}\p{Zs}]*\p{Script=Latin}+)*/gu;
  for(const piece of text.split(/(https?:\/\/[^\s，。！？]+|[\w.+-]+@[\w.-]+\.\w+)/giu)){
    if(!piece)continue;
    if(/^(?:https?:\/\/|[\w.+-]+@)/i.test(piece)){parts.push({text:piece});continue;}
    let last=0;
    for(const match of piece.matchAll(pattern)){
      if(match.index>last)parts.push({text:piece.slice(last,match.index)});
      parts.push({text:match[0],source});last=match.index+match[0].length;
    }
    if(last<piece.length)parts.push({text:piece.slice(last)});
  }
  return parts;
}
function decode(text){return text.replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt);/gi,(_,v)=>{
  if(v[0]==='#'){const n=v[1].toLowerCase()==='x'?parseInt(v.slice(2),16):Number(v.slice(1));return n>0&&n<=0x10ffff?String.fromCodePoint(n):'';}
  return {amp:'&',quot:'"',apos:"'",lt:'<',gt:'>'}[v.toLowerCase()];
});}

export async function machineTranslate(text,source,target,request=fetch){
  const mixed=han.test(text)&&latin.test(text);
  const pieces=mixed?segments(text,target):[{text,source}];
  const pending=new Map(),signal=AbortSignal.timeout(8500);
  async function translate(chunk){
    const url=new URL('https://api.mymemory.translated.net/get');
    url.searchParams.set('q',chunk);
    url.searchParams.set('langpair',target==='zh'?'en|zh-CN':'zh-CN|en');
    const response=await request(url,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
    if(!response.ok)throw new Error('Translation HTTP '+response.status);
    const data=await response.json(),value=data.responseData?.translatedText;
    if(Number(data.responseStatus)!==200||data.quotaFinished||typeof value!=='string'||!value.trim()||value.length>2000||/^MYMEMORY WARNING/i.test(value))
      throw new Error('Translation rejected');
    const result=decode(value).trim();
    if(!(target==='zh'?han:latin).test(result))throw new Error('No translation');
    return result;
  }
  // A 300-character message can contain hundreds of alternating script
  // boundaries. Bound outbound work even for pathological input.
  if(pieces.filter(p=>p.source).length>8) return (await Promise.all(translationChunks(text).map(translate))).join(target==='en'?' ':'');
  const out=await Promise.all(pieces.map(async p=>{
    if(!p.source)return p.text;
    const parts=await Promise.all(translationChunks(p.text).map(chunk=>{
      if(!pending.has(chunk))pending.set(chunk,translate(chunk));
      return pending.get(chunk);
    }));
    return parts.join(target==='en'?' ':'');
  }));
  return out.reduce((s,part,index)=>{
    if(target==='en'&&pieces[index-1]?.source)part=part.replace(/^[。！？；，]/,c=>'.!?;,'.charAt('。！？；，'.indexOf(c)));
    if(target==='zh'&&pieces[index-1]?.source)part=part.replace(/^[.!?;,]/,c=>'。！？；，'.charAt('.!?;,'.indexOf(c)));
    return s+(target==='en'&&/[a-z]$/i.test(s)&&/^[a-z]/i.test(part)?' ':'')+part;
  },'');
}
