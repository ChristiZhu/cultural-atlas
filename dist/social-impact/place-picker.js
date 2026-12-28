import {t,esc} from './ui.js';

const fold=text=>text.normalize('NFKD').replace(/[\p{M}\s'’.-]+/gu,'').toLowerCase();
const label=place=>t(place.en,place.zh);

// Searches only narrow the list. Only an explicit choice updates form data.
// Keep the keyboard closed on touch screens until the search field is tapped.
export function placePicker(root,{name,heading,prompt,items,value,change,optional=false}){
  const id='object-'+name;
  const options=[...items,{id:'other',en:'Other / Not Listed',zh:'其他 / 未列出'}];
  if(optional)options.unshift({id:'',en:'No area selected',zh:'不指定片区'});
  root.innerHTML=`<label for="${id}">${heading}</label>
    <select name="${name}" hidden aria-hidden="true">
      <option value="">${prompt}</option>${options.filter(p=>p.id).map(p=>`<option value="${esc(p.id)}">${esc(label(p))}</option>`).join('')}
    </select>
    <button type="button" class="place-trigger" id="${id}" role="combobox" aria-expanded="false"
      aria-haspopup="listbox" aria-controls="${id}-list" aria-required="${!optional}"></button>
    <div class="place-menu" hidden>
      <input type="search" autocomplete="off" spellcheck="false" aria-controls="${id}-list"
        placeholder="${t('Search places','输入中文或英文搜索')}"
        aria-label="${t('Search','搜索')} · ${heading}">
      <div role="listbox" id="${id}-list" aria-label="${heading}"></div>
      <p role="status" hidden>${t('No matches','没有匹配的选项')}</p>
    </div>`;
  const find=s=>root.querySelector(s);
  const select=find('select'),button=find('.place-trigger'),menu=find('.place-menu');
  const list=find('[role=listbox]'),search=find('input'),empty=find('[role=status]');
  select.value=value;
  let shown=[],active=-1;
  const update=()=>{
    const option=options.find(p=>p.id===select.value);
    button.textContent=select.value&&option?label(option):prompt;
    button.classList.toggle('placeholder',!select.value);
    button.removeAttribute('aria-invalid');
  };
  function highlight(index){
    active=index;
    for(const [i,option] of [...list.children].entries())option.classList.toggle('current',i===index);
    const current=list.children[index];
    for(const el of [search,button]){
      if(current)el.setAttribute('aria-activedescendant',current.id);
      else el.removeAttribute('aria-activedescendant');
    }
    if(current){
      if(current.offsetTop<list.scrollTop)list.scrollTop=current.offsetTop;
      if(current.offsetTop+current.offsetHeight>list.scrollTop+list.clientHeight)
        list.scrollTop=current.offsetTop+current.offsetHeight-list.clientHeight;
    }
  }
  function filter(){
    const q=fold(search.value);
    shown=options.filter(p=>!q||[p.en,p.zh].some(s=>fold(s).includes(q)));
    empty.hidden=shown.length>0;
    if(!shown.length)shown=[options.at(-1)];
    list.innerHTML=shown.map((p,i)=>`<div role="option" id="${id}-opt-${i}" data-index="${i}"
       aria-selected="${p.id===select.value}">${esc(label(p))}</div>`).join('');
    list.scrollTop=0;
    highlight(q&&empty.hidden?0:shown.findIndex(p=>p.id===select.value));
  }
  function close(){
    if(menu.hidden)return;
    menu.hidden=true;button.setAttribute('aria-expanded','false');
    highlight(-1);search.value='';
    document.removeEventListener('pointerdown',outside,true);
  }
  function outside(e){if(!root.contains(e.target))close();}
  function open(start=''){
    if(!menu.hidden)return;
    menu.hidden=false;button.setAttribute('aria-expanded','true');
    search.value=start;filter();
    document.addEventListener('pointerdown',outside,true);
    const rect=menu.getBoundingClientRect();
    if(rect.bottom>innerHeight-12)window.scrollBy(0,rect.bottom-innerHeight+12);
    if(!matchMedia('(pointer:coarse)').matches||start)search.focus({preventScroll:true});
  }
  function choose(i){
    if(!shown[i])return;
    close();button.focus({preventScroll:true});
    if(select.value!==shown[i].id){
      select.value=shown[i].id;select.dispatchEvent(new Event('change',{bubbles:true}));
    }
  }
  select.onchange=()=>{update();change(select.value);};
  button.onclick=()=>menu.hidden?open():close();
  search.oninput=filter;
  list.onmousedown=e=>e.preventDefault();
  list.onclick=e=>{
    const option=e.target.closest('[role=option]');
    if(option)choose(Number(option.dataset.index));
  };
  root.onfocusout=e=>{if(e.relatedTarget&&!root.contains(e.relatedTarget))close();};
  root.onkeydown=e=>{
    if(e.isComposing)return;
    if(e.key==='Tab'){
      if(!menu.hidden){button.focus({preventScroll:true});close();}
      return;
    }
    if(menu.hidden){
      if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();open();highlight(0);}
      else if(e.key.length===1&&e.key!==' '&&!e.metaKey&&!e.ctrlKey&&!e.altKey){e.preventDefault();open(e.key);}
      return;
    }
    if(!['ArrowDown','ArrowUp','Enter','Escape'].includes(e.key))return;
    e.preventDefault();e.stopPropagation();
    if(e.key==='Escape'){close();button.focus({preventScroll:true});return;}
    if(e.key==='Enter'){choose(active);return;}
    if(shown.length)highlight(active<0?0:(active+(e.key==='ArrowDown'?1:-1)+shown.length)%shown.length);
  };
  update();
  return {close,open};
}
