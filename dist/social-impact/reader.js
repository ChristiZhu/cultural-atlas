import {api} from './config.js';
import {esc,t,credit,city,categories,titleFor,locationFor} from './ui.js';
import {storyBlock,bindStory} from './reading.js';

export function expand(row,box,finish){
  const dialog=document.createElement('dialog');
  dialog.className='voice-reader';dialog.dataset.userContent='';
  dialog.setAttribute('aria-labelledby','voice-object');
  const base=api+'gallery/'+row.id;
  const place=locationFor(row),name=titleFor(row);
  dialog.innerHTML=`<article>
    <button type="button" class="voice-close" aria-label="${t('Close story','关闭故事')}" autofocus>×</button>
    <figure><img class="voice-photo" src="${base}/0/display" alt="${esc(name)}">
    ${row.total>1?`<div class="voice-strip">${Array.from({length:row.total},(_,i)=>`<button type="button" aria-pressed="${i===0}"><img src="${base}/${i}/thumb" alt="${t('Photograph','照片')} ${i+1}"></button>`).join('')}</div>`:''}
    </figure>
    <div class="voice-body">
      <p class="voice-place">${esc(city(row))} · ${categories()[row.category]}</p>
      <h2 id="voice-object">${esc(name)}</h2>
      <p class="voice-credit">${esc(credit(row))}${place?'　·　'+esc(place):''}</p>
    </div>
    <section class="voice-copy">${storyBlock(row)}</section>
    <footer><a class="voice-more" href="./social-impact/#gallery?city=${row.city}&amp;focus=${row.id}">${t('See More Perspectives','查看更多社区视角')}</a></footer></article>`;
  bindStory(dialog,row,base);
  const thumbs=dialog.querySelectorAll('.voice-strip button');
  thumbs.forEach((button,i)=>button.onclick=()=>{
    dialog.querySelector('.voice-photo').src=base+'/'+i+'/display';
    thumbs.forEach(b=>b.setAttribute('aria-pressed',b===button));
  });
  document.body.append(dialog);
  const start=box.getBoundingClientRect();
  box.style.visibility='hidden';
  dialog.showModal();
  const end=dialog.getBoundingClientRect();
  const dx=start.left+start.width/2-end.left-end.width/2;
  const dy=start.top+start.height/2-end.top-end.height/2;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const frames=[{transform:`translate(${dx}px,${dy}px) scale(${start.width/end.width}) rotate(-2deg)`,opacity:.18},
    {transform:'none',opacity:1}];
  const animation=!motion.matches&&dialog.animate?.(frames,{duration:340,easing:'cubic-bezier(.18,.76,.2,1)'});
  let exiting=false;
  const close=async()=>{
    if(exiting)return;
    exiting=true;
    if(animation&&!motion.matches){
      animation.cancel();
      await dialog.animate(frames,{direction:'reverse',duration:205,easing:'ease-out'}).finished.catch(()=>{});
    }
    if(dialog.open){dialog.close();dialog.remove();finish();}
  };
  dialog.oncancel=event=>{event.preventDefault();close();};
  dialog.querySelector('.voice-close').onclick=close;
  dialog.onclick=event=>{if(event.target===dialog)close();};
  return dialog;
}
