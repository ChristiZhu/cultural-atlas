import {readFileSync as read} from 'node:fs';
import {strict as assert} from 'node:assert';
import {fieldBooks} from '../dist/scripts/field-books.js';
import {newArchiveCatalog,archivesByCity,archiveForIcon} from '../dist/scripts/archive-entries.js';
import {culturalIcons} from '../dist/scripts/library-state.js';
import {iconDisplayName} from '../dist/scripts/icon-names.js';
import {generatePattern,GRAMMARS} from '../dist/scripts/pattern-generator.js';
import {validateSubmission} from '../server/pattern-schema.mjs';
import {routeFromHash,routeHash} from '../dist/scripts/exploration-history.js';

const file=path=>read(new URL('../'+path,import.meta.url),'utf8');
const manifest=JSON.parse(file('dist/locales/artwork-zh.json'));
const paths=art=>[...art.matchAll(/ d="([^"]+)"/g)].map(m=>m[1]);
const mapped=new Set(),linked=new Set(),ids=new Set();
assert.equal(Object.keys(archivesByCity).length,5);
for(const [city,index] of Object.entries(archivesByCity)){
 const markers=[...file('dist/assets/map/'+city+'.svg').matchAll(/<g (?=[^>]*data-item="([^"]+)")(?=[^>]*data-category="([^"]+)")/g)];
 assert.equal(markers.length,6);
 assert.deepEqual(Object.keys(index).sort(),markers.map(m=>m[1]).sort());
 for(const [,item,category] of markers){
  const id=index[item];mapped.add(id);
  const related=culturalIcons.filter(icon=>archiveForIcon(icon)===id);
  assert(related.length,city+' / '+item);
  for(const icon of related){
   assert.equal(icon.category,category);assert.equal(icon.city,city);
   assert(file('dist/'+icon.svg).includes('currentColor'));linked.add(icon.id);
  }
 }
}
assert.equal(mapped.size,30);assert.equal(linked.size,41);
for(const record of fieldBooks){
 const {id,item,city,category,name,row,element}=record;
 assert(!ids.has(id));ids.add(id);
 assert.equal(archivesByCity[city][item],id);
 assert.equal(name[0],iconDisplayName(city,item));
 if(id==='jingpo-knife'){assert.equal(row,null);assert.equal(item,'Jingpo Knife');}
 else {assert(Number.isInteger(row));assert.match(element,/^[A-Z]{2}-[ACF]-\d{3}$/)}
 const folder='design-sources/archives/field-books/'+id+'/';
 const original=JSON.parse(file(folder+'record.json'));
 assert.deepEqual(original.sources,record.sources);
 assert(record.sources.length>=2 && record.sources.every(link=>link[2].startsWith('https://')));
 assert(record.photos.length>0 && record.photos.every(photo=>photo[0] && photo[4]));
 for(const field of ['name','place','caption','caption2','hook','story','context','status','study','material','inset','observation','extraction','colourNames','modules','construction','level','rhythm']){
  assert(record[field][0].length>0);assert.match(record[field][1],/\p{Script=Han}/u,id+' / '+field);
 }
 const icon=culturalIcons.find(icon=>icon.id===id);
 assert(icon && archiveForIcon(icon)===id && icon.category===category);
 const shapes=paths(file('dist/'+icon.svg));
 const construction=file(folder+'geometry.svg');
 // The detailed construction precedes the simplified final impression.
 const study=paths(construction);
 assert(study.length>0);
 if(id==='beijing-rabbit'){
  for(const d of shapes)assert(construction.includes(d),id);
 }else{
  assert.deepEqual(paths(file(folder+'icon.svg')),shapes);
  assert.equal(shapes.length,1,id);
  assert(!study.includes(shapes[0]),id+' needs a distinct final symbol');
  assert.match(file('dist/'+icon.svg),/fill-rule="evenodd"/);
 }
 for(const hash of ['#library/'+id,'#map/'+city+'/'+id])assert.equal(routeHash(routeFromHash(hash)),hash);
 assert.equal(newArchiveCatalog[id].pages.length,6);
 for(const [i,page] of newArchiveCatalog[id].pages.entries()){
  const key='assets/archive/'+page.file,art=file('dist/'+key);
  assert(art.includes('viewBox="0 0 1512 982"'));
  const layers=JSON.parse(file('dist/locales/'+manifest[key]));
  assert(layers.length>=4 && layers.every(t=>t.d && t.zh && t.index<paths(art).length));
  if(i===1||i===2)assert(art.includes('data:image/jpeg;base64,'));
  if(i===4){
   for(const d of [...study,...shapes])assert(art.includes(d),id);
   assert(art.indexOf(study[0])<art.lastIndexOf(shapes[0]),id+' study and final sequence');
  }
 }
 for(const grammar of GRAMMARS){
   const patternData={...generatePattern([icon],{grammar,seed:473,colorMode:'authentic'}),selectedCity:city};
   const submitted=validateSubmission({consent:true,requestId:'42857ea9-690c-49e5-9738-f0c68a932676',creatorName:'Local',reflection:'',patternData});
   assert.deepEqual(submitted.patternData.selectedIcons,[id]);
 }
}
assert.equal(ids.size,17);
console.log('PASS: all 30 markers, 41 linked motifs, 17 illustrated editions, 102 bilingual faces and 102 Pattern Lab submissions validated.');
