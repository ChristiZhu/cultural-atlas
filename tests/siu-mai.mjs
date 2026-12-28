import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {siuMai as data} from '../dist/scripts/siu-mai.js';
import {archiveForIcon,archivesByCity,newArchiveCatalog} from '../dist/scripts/archive-entries.js';
import {culturalIcons} from '../dist/scripts/library-state.js';
import {generatePattern,renderPatternSVG} from '../dist/scripts/pattern-generator.js';
import {recolorPattern} from '../dist/scripts/pattern-colors.js';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const icon=culturalIcons.find(icon=>icon.element==='GZ-F-004');
assert.equal(archiveForIcon(icon),archivesByCity.guangzhou['Siu Mai']);
assert.equal(icon.category,'food');
assert.equal(icon.label,data.name[0]);
assert.equal(data.name[1],'干蒸烧卖');
for(const key of ['name','place','type','aliases','history','context','reason','heritage','foodType','ingredients','occasion','variants','features','shape','structure','detail','texture','colourSource','extraction','potential','forms','rules','level','compatibility','modules']){
  assert.equal(data[key].length,2);assert(data[key].every(Boolean));assert.match(data[key][1],/\p{Script=Han}/u);
}
assert(data.heritage.every(item=>item.includes('2022')&&!item.includes('2023')));
assert(data.palette.every(hex=>icon.naturalPalette.colors.includes(hex)));
const manifest=JSON.parse(read('dist/locales/artwork-zh.json'));
for(const page of newArchiveCatalog[icon.archive].pages){
  const file='assets/archive/'+page.file,svg=read('dist/'+file);
  assert.match(svg,/viewBox="0 0 1512 982"/);
  const paths=svg.match(/<path\b/g);
  const layers=JSON.parse(read('dist/locales/'+manifest[file]));
  assert(layers.length>3&&layers.every(row=>row.index<paths.length&&row.d&&row.zh));
}
const shapes=svg=>Array.from(svg.matchAll(/ d="([^"]+)"/g),m=>m[1]);
const glyph=read('dist/'+icon.svg),source=read('design-sources/archives/siu-mai/icon.svg');
assert.deepEqual(shapes(glyph),shapes(source));
for(const d of shapes(glyph)){
  assert(shapes(read('design-sources/archives/siu-mai/construction.svg')).includes(d));
  assert(shapes(read('dist/assets/archive/siu-mai-07-08.svg')).includes(d));
}
const result=generatePattern([icon],{grammar:'grid',seed:10});
assert(result.items.some(i=>i.flipX)&&result.items.some(i=>i.angle!==0));
assert(new Set(result.items.map(i=>i.size)).size>1);
const recolored=recolorPattern(result,[icon],'authentic',330);
assert.equal(recolored.items,result.items);
const svg=renderPatternSVG(recolored,{[icon.id]:glyph});
assert.match(svg,/currentColor/);assert(!svg.includes('"white"'));
console.log('PASS: GZ-F-004 research, bilingual plates, exact diagram paths, reflection, rotation, scale and recolouring.');
