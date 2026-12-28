import {execFile} from 'node:child_process';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {han} from './names.mjs';

const worker=fileURLToPath(new URL('./review-translate.py',import.meta.url));
const defaultPath=fileURLToPath(new URL('../../work/perspectives/translator/',import.meta.url));
export const sourceOf=text=>!han(text)?'en':/\p{Script=Latin}/u.test(text)?'mixed':'zh';
export const englishText=(text,max=6000)=>typeof text==='string'&&text.length<=max&&
  /\p{Script=Latin}/u.test(text)&&!han(text)&&!/[＠@\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(text);

export function localEnglish(input){
  const dir=resolve(process.env.ATLAS_REVIEW_TRANSLATOR||defaultPath);
  const interpreter=resolve(dir,'python');
  if(!['python','packages/ctranslate2','packages/sentencepiece','translate-zh_en-1_9/model/model.bin',
       'translate-zh_en-1_9/sentencepiece.model'].every(name=>existsSync(resolve(dir,name)))){
    throw new Error('unconfigured');
  }
  // Never pass a submission on the command line, inherit service credentials,
  // log model input/output, or fall back to a public network translator.
  return new Promise((accept,reject)=>{
    const child=execFile(interpreter,['-I','-B',worker,dir],{
      timeout:90000,maxBuffer:128*1024,env:{LANG:'en_US.UTF-8',PATH:'/usr/bin:/bin'}
    },(error,output)=>{
      if(error)return reject(new Error('translation'));
      try{accept(JSON.parse(output));}catch{reject(new Error('translation'));}
    });
    child.stdin.on('error',()=>reject(new Error('translation')));
    child.stdin.end(JSON.stringify(input));
  });
}

// Persist successful drafts on their own private rows. Deleting a submission
// deletes its cache as well. A lease lets two local preview ports share SQLite.
export function reviewQueue(store,translate=localEnglish){
  const {db}=store;
  const claim=db.prepare(`UPDATE entries SET review_state='processing',review_started=?
    WHERE id=(SELECT id FROM entries WHERE status='pending' AND is_demo=0 AND
      (review_state='queued' OR (review_state='processing' AND review_started<?)) ORDER BY created LIMIT 1)
    RETURNING id,name,name_en,story,review_story,review_started`);
  const cached=db.prepare(`SELECT review_story FROM entries WHERE story=? AND review_state='ready'
    AND review_story!='' AND is_demo=0 LIMIT 1`);
  const done=db.prepare(`UPDATE entries SET review_story=?,review_state=?,review_started=0,
      review_name=CASE WHEN name_en='' THEN ? ELSE review_name END
    WHERE id=? AND review_state='processing' AND review_started=? AND status='pending'`);
  let busy=false,stopped=false;
  async function drain(){
    if(busy||stopped)return;
    busy=true;
    try{
      while(!stopped){
        const now=Date.now(),row=claim.get(now,now-120000);
        if(!row)break;
        const original=sourceOf(row.story)==='en';
        let story=row.review_story||(original?row.story:cached.get(row.story)?.review_story)||'';
        let name='',state=original?'original':'ready';
        try{
          const input={};
          if(!story)input.story=row.story;
          if(!row.name_en&&han(row.name))input.name=row.name;
          const result=Object.keys(input).length?await translate(input):{};
          if(englishText(result?.name,100))name=result.name;
          if(!story&&englishText(result?.story))story=result.story;
          if(!story||input.name&&!name)state='failed';
        }catch(error){state=error?.message==='unconfigured'?'unconfigured':'failed';}
        if(!stopped)done.run(story,state,name,row.id,row.review_started);
      }
    }finally{busy=false;}
  }
  function wake(){void drain().catch(()=>{ /* The next tick can recover the lease. */ });}
  const timer=setInterval(wake,30000);
  timer.unref();
  wake();
  return {wake,close(){stopped=true;clearInterval(timer);}};
}
