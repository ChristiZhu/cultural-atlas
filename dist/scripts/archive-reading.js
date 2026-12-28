import {fieldBooks} from './field-books.js';
import {siuMai as record} from './siu-mai.js';
import {getLanguage} from './i18n.js';

/** Screen reader transcript of the outlined Siu Mai plates. */
export function readArchive(article,id='siu-mai') {
  const field=fieldBooks.find(entry=>entry.id===id);
  const i=getLanguage()==='zh'?1:0;
  article.replaceChildren();
  function write(tag,value,root=article){
    const node=document.createElement(tag);
    node.textContent=Array.isArray(value)?value[i]:value;
    root.append(node);return node;
  }
  function link(row,root){
    const a=write('a',row,root);a.href=row[2];a.tabIndex=-1;a.target='_blank';a.rel='noopener noreferrer';
  }
  function paragraphs(...keys){for(const key of keys)write('p',record[key]);}
  if(field){
    write('small',field.element);
    write('h2',field.name);
    for(const part of ['place','hook','caption','story','context','status','study','material','inset','caption2','observation','extraction','modules','construction','level','rhythm'])
      write(['hook','study'].includes(part)?'h3':'p',field[part]);
    write('p',field.colourNames[i]+' · '+field.palette.join(' / '));
    write('h3',['References and image credits','资料与图像来源']);
    if(field.row)write('p',field.city+' · '+['Workbook row ','资料表行号 '][i]+field.row);
    for(const row of field.sources)link(row,write('p',''));
    for(const [en,zh,title,url,license,terms]of field.photos){
      const p=write('p','');
      if(url)link([en,zh,url],p);else write('span',[en,zh],p);
      p.append(' · '+title+[' · Cropped for this edition · ',' · 为本版裁切 · '][i]);
      if(terms)link([license,license,terms],p);
      else p.append(['Study copy. Reuse rights unconfirmed.','研究用图，转载授权待核实。'][i]);
    }
    return;
  }
  write('small',record.element+'   /   '+record.place[i]+'   /   '+record.type[i]);
  write('h2',record.name);
  write('em',record.aliases);
  paragraphs('history','context','four','reason');
  write('h3',['A place at the table','茶楼与非遗']);
  write('small',record.coordinates);paragraphs('location','heritage');
  write('h3',record.foodType);
  paragraphs('ingredients');
  const steps=write('ol','');for(const pair of record.steps)write('li',pair,steps);
  paragraphs('occasion','variants');
  write('h3',['The open rim','敞口与侧褶']);
  paragraphs('features','shape','structure','detail','texture');
  for(const [j,hex] of record.palette.entries()){
    write('p',record.colours[j][i]+' '+hex);
  }
  paragraphs('colourSource');
  write('h3',['From folds to a repeating unit','从褶子到重复单元']);
  paragraphs('extraction','potential','modules','forms','rules','level','compatibility');
  write('h3',['Research','研究资料']);
  write('p',['Cultural Atlas workbook · Guangzhou, row 11 · GZ-F-004','文化地图资料整理1 · 广州工作表第 11 行 · GZ-F-004']);
  for(const row of record.sources)link(row,write('p',''));
  write('h3',['Photography','摄影来源']);
  write('p',['Wikimedia Commons. Photographs resized and cropped to the page. Each crop retains the licence linked below.','照片取自维基共享资源，经缩放、裁切以适应版面。各照片沿用以下原许可。']);
  for(const row of record.photos){
    const p=write('p','');link([row[0],row[1],row[3]],p);
    p.append(' · '+row[2]+' · ');link([row[4],row[4],row[5]],p);
  }
}
