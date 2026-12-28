"""Ensure every archive face is covered and translated paths stay in text bounds."""
import json, re, xml.etree.ElementTree as ET
from pathlib import Path
from fontTools.pens.boundsPen import BoundsPen
from fontTools.svgLib.path import parse_path
root=Path(__file__).resolve().parents[1]
source=json.loads((root/'design-sources/localization/artwork.json').read_text())
manifest=json.loads((root/'dist/locales/artwork-zh.json').read_text())
archives={p.name for p in (root/'dist/assets/archive').glob('*.svg') if not p.name.startswith('cursor-')}
assert len(archives)==180
assert archives=={Path(k).name for k in manifest if '/archive/' in k}
count=0
for file in source:
 entries=manifest.get(file['file'],[])
 if isinstance(entries,str):entries=json.loads((root/'dist/locales'/entries).read_text())
 translations={e['index']:e for e in entries}
 tree=ET.parse(root/'dist'/file['file'])
 nodes=[n for n in tree.iter() if n.tag.split('}')[-1] in ['path','text']]
 assert len(translations)==len(entries),file['file']
 for row in file['entries']:
  if row['zh']==row['en'] and not row.get('restyle'):continue
  e=translations[row['index']];assert e['zh']==row['zh']
  original=nodes[row['index']];assert original.tag.endswith('path')
  if not e['d']:
   assert not row['zh'] or (row.get('layout',{}).get('hideOutline') and original.get('mask'));continue
  p=BoundsPen(None);parse_path(e['d'],p);x,y,w,h=row.get('layout',{}).get('box',row['box']);left,top,right,bottom=p.bounds
  assert left>=x-2 and top>=y-2 and right<=x+w+2 and bottom<=y+h+2,(file['file'],row['index'],row['en'])
  assert re.search('[\u4e00-\u9fff]',row['zh']),row['zh']
  count+=1
print(f'PASS: {count} translated text paths, all 180 archive faces, valid indices, unique layers and text-bound containment.')

# Siu Mai's English and Chinese text is outlined directly in each card's
# coordinate system. Measure actual glyphs, including accents and descenders.
def overlaps(a,b):
 return min(a[2],b[2])-max(a[0],b[0])>0 and min(a[3],b[3])-max(a[1],b[1])>0
def rect(n):
 x,y,w,h=[float(n.get(k)) for k in ['x','y','width','height']]
 return x,y,x+w,y+h
boxes=0
field=[p.parent.name for p in (root/'design-sources/archives/field-books').glob('*/record.json')]
siu_boxes=0
for face in sorted((root/'dist/assets/archive').glob('*.svg')):
 if not any(face.name.startswith(key+'-') for key in ['siu-mai',*field]):continue
 tree=ET.parse(face)
 layers=json.loads((root/'dist/locales'/manifest['assets/archive/'+face.name]).read_text())
 translations={e['index']:e['d'] for e in layers}
 nodes=[n for n in tree.iter() if n.tag.split('}')[-1] in ['path','text']]
 parents={child:parent for parent in tree.iter() for child in parent}
 for lang in ['en','zh']:
  letters=[]
  for i,n in enumerate(nodes):
   if 'data-text-box' not in n.attrib:continue
   pen=BoundsPen(None)
   parse_path(translations.get(i,n.get('d')) if lang=='zh' else n.get('d'),pen)
   a,b,c,d=pen.bounds
   x,y,w,h=map(float,n.get('data-text-box').split())
   label=(face.name,lang,i,(x,y,w,h))
   assert a>=x and b>=y and c<=x+w and d<=y+h,(label,pen.bounds)
   parent=parents[n]
   for prev,box in letters:
    assert parent!=prev or not overlaps(box,pen.bounds),('overlapping labels',label)
   for obj in parent:
    if obj.tag.endswith('}rect') and obj.get('filter')=='url(#lift)':
     left,top,right,bottom=rect(obj)
     assert a>=left+5 and b>=top+5 and c<=right-5 and d<=bottom-5,('card padding',label)
    if obj.tag.endswith('}svg'):
     assert not overlaps(rect(obj),pen.bounds),('artwork overlap',label)
   letters.append((parent,pen.bounds))
   boxes+=1
   if face.name.startswith("siu-mai-"):siu_boxes+=1
assert siu_boxes==164 and len(field)==17 and boxes>=2102
print('Checked',boxes,'Siu Mai and field book text blocks across both languages.')
