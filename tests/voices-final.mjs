import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setImmediate as tick} from 'node:timers/promises';
import {openStore,validate} from '../server/perspectives/store.mjs';
import {reviewQueue} from '../server/perspectives/english.mjs';
import {placePins} from '../dist/social-impact/placement.js';

function editor(t,translate){
  const folder=mkdtempSync(join(tmpdir(),'atlas-private-')),store=openStore(join(folder,'test.sqlite'));
  const queue=reviewQueue(store,translate);
  t.after(()=>{queue.close();store.db.close();rmSync(folder,{recursive:true,force:true});});
  const submit=(story,name='烧卖')=>{
    const id=store.submit(validate({name,story,category:'food',city:'guangzhou',shareArea:'yes',
      district:'天河区',area:'珠江新城',relationship:'Private context.',email:'author@example.test',
      attribution:'anonymous',requestId:randomUUID(),consent:'display-translation-v2'}),[],Date.now());
    queue.wake();return id;
  };
  const act=(id,action,data)=>store.change(id,{version:store.find(id).version,action,...data},Date.now());
  return {store,queue,submit,act};
}
test('Review translations stay private through save, preserve original text and survive re-reading',async t=>{
  const calls=[];
  const {store,queue,submit,act}=editor(t,async input=>{
    calls.push(input);return {story:'I like Siu Mai.',name:'Bamboo chair'};
  });
  const text='  我喜欢 Siu Mai。  ',id=submit(text,' 竹椅 ');
  await tick();
  assert.deepEqual(calls,[{story:text,name:' 竹椅 '}]);
  assert.equal(store.find(id).review_state,'ready');
  assert.equal(store.find(id).review_source,'mixed');
  assert.equal(store.find(id).name_en,'Bamboo chair');
  assert.equal(store.publicEntry(id),undefined);
  assert.throws(()=>act(id,'publish'),/english/);
  assert.throws(()=>act(id,'publish',{review_story:'未译'}),/english/);
  const second=submit(text);
  await tick();queue.wake();
  assert.equal(store.find(second).review_story,'I like Siu Mai.');
  assert.equal(calls.length,1);
  const corrected='My favourite is Siu Mai.';
  act(id,'save',{review_story:corrected});
  assert.equal(store.find(id).review_state,'edited');
  assert.deepEqual(store.gallery(),[]);assert.deepEqual(store.markers('guangzhou'),[]);
  act(id,'publish',{review_story:corrected});
  const out=store.publicEntry(id);
  assert.equal(out.story,text);assert.equal(out.name,' 竹椅 ');
  assert.equal(out.language==='zh'?out.translation:out.english_display,corrected);
  assert(!Object.keys(out).some(k=>k.startsWith('review_')));
  assert(!JSON.stringify(out).includes('author@example.test'));
  const raw='I kept this chair.\n\nIt reminds me of home.';
  const en=submit(raw);await tick();
  assert.equal(store.find(en).review_state,'original');
  assert.equal(store.find(en).review_story,raw);assert.equal(calls.length,1);
});
test('Missing provider, failed retry, successful retry and manual corrections',async t=>{
  let tries=0;
  const {store,queue,submit,act}=editor(t,async()=>{
    if(++tries===1)throw Error('unconfigured');
    if(tries===2)return {story:'未翻译'};
    return {story:'My first morning tea.'};
  });
  const id=submit('第一次喝早茶。');await tick();
  assert.equal(store.find(id).review_state,'unconfigured');
  assert.equal(store.find(id).review_story,'');
  assert.throws(()=>act(id,'publish'),/english/);
  act(id,'retryEnglish');queue.wake();await tick();
  assert.equal(store.find(id).review_state,'failed');
  assert.equal(store.find(id).story,'第一次喝早茶。');
  act(id,'retryEnglish');queue.wake();await tick();
  assert.equal(store.find(id).review_state,'ready');
  assert.throws(()=>act(id,'retryEnglish'),/notEligible/);
  act(id,'publish',{review_story:store.find(id).review_story});
  assert.equal(store.publicEntry(id).translated_by,'machine');
});
test('Late results cannot overwrite manual corrections or revive deleted entries',async t=>{
  let release;
  const {store,submit,act}=editor(t,()=>new Promise(resolve=>{release=resolve;}));
  const id=submit('第一次。');
  act(id,'save',{review_story:'First time.'});
  release({story:'My first.'});await tick();
  assert.equal(store.find(id).review_story,'First time.');
  const gone=submit('第二次。');
  act(gone,'delete');release({story:'Second.'});await tick();
  assert.throws(()=>store.find(gone),/missing/);
});
test('Coincident district pins are deterministic, bounded and clear of official objects',()=>{
  const bounds={x:0,y:0,width:800,height:800};
  const official=[{x:380,y:320,width:40,height:40}];
  const entries=Array.from({length:40},(_,i)=>Object.freeze({id:'object-'+i,x:i%2?.5001:.5,y:.5}));
  const layout=items=>placePins(items,bounds,official,1,1);
  const few=layout(entries.slice(0,3));
  assert.equal(few.length,3);
  const placed=layout(entries);
  assert.deepEqual(placed,layout([...entries].reverse()));
  assert(placed.length<entries.length);
  assert.equal(new Set(placed.flatMap(p=>p.items)).size,entries.length);
  for(const a of placed){
    assert(Math.hypot(a.x-a.ax,a.y-a.ay)<125);
    assert(Math.abs(a.x-400)>=43||Math.abs(a.y-340)>=47);
    for(const b of placed)if(a!==b)assert(Math.abs(b.x-a.x)>=46||Math.abs(b.y-a.y)>=54);
  }
});
