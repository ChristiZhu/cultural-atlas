"""Build the map collection from edited bilingual records, photographs and SVG studies.
Run python3 scripts/prepare-field-books.py on macOS with Pillow and fonttools[woff].
The paper and type metrics follow the Siu Mai edition. No original plate is rewritten.
"""
from base64 import b64encode
from functools import lru_cache
import json, re, subprocess
from pathlib import Path
import xml.etree.ElementTree as ET
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.varLib.instancer import instantiateVariableFont

root=Path(__file__).resolve().parents[1]
import sys, math
from PIL import Image
from fontTools.pens.boundsPen import BoundsPen
from fontTools.svgLib.path import parse_path
shelf=root/'design-sources/archives/field-books'
archive=root/'dist/assets/archive'
locale=root/'dist/locales'
ns='http://www.w3.org/2000/svg'
ET.register_namespace('',ns)
ink='#293C35'; jade='#355F58'; scarlet='#9E422B'; brass='#EDC65E'; ivory='#FAF6E9'
fonts={k:TTFont('/System/Library/Fonts/Supplemental/Baskerville.ttc',fontNumber=i)
       for k,i in [('book',0),('italic',2),('title',0)]}
fonts['code']=TTFont('/System/Library/Fonts/Supplemental/Courier New Bold.ttf')
for key,name in [('zh','atlas-serif-sc'),('note','atlas-hand-sc'),('small','atlas-sans-sc')]:
 f=TTFont(root/f'dist/assets/fonts/{name}.woff2')
 fonts[key]=instantiateVariableFont(f,{'wght':500}) if 'fvar' in f else f
for f in fonts.values():
 f.gs=f.getGlyphSet();f.cm=f.getBestCmap()
@lru_cache(None)
def glyph(key,c):
 f=fonts[key]
 if ord(c) not in f.cm:
  if key!='zh':return glyph('zh',c)
  raise ValueError(c)
 g=f.cm[ord(c)];rec=DecomposingRecordingPen(f.gs);f.gs[g].draw(rec)
 return rec, f['hmtx'][g][0]/f['head'].unitsPerEm, f['head'].unitsPerEm
# Keep names and short Chinese phrases on the same line. Closing
# punctuation travels with the preceding word, including on a narrow note.
units=re.compile(r"(?:[A-Za-z0-9#’'°.-]+|「[^」]+」|（[^）]+）|广州|北京|上海|太原|德宏|传统|非物质|文化遗产|龙凤|玉佩|国家级|祈年殿|太和殿|东方明珠|纯阳宫|双塔寺|撒撇|目光|徐行|兔儿爷|刀削面|勐焕|姐勒|芒市|景颇|.)[。，、：！？」）.,!?]*")
def wrap(s,key,size,w):
 def width(token):return sum(glyph(key,c)[1] for c in token)*size
 words=units.findall(s)
 assert ''.join(words)==s
 # Minimise raggedness over the whole paragraph. Allow a shorter final line
 # without leaving a lone syllable or character below a long line.
 @lru_cache(None)
 def best(i):
  choices=[];line='';length=0
  for j in range(i,len(words)):
   word=words[j]
   line+=word;length+=width(word)
   if length>w:break
   if word.isspace():continue
   k=j+1
   while k<len(words) and words[k].isspace():k+=1
   last=k==len(words)
   cost,tail=(0,[]) if last else best(k)
   cost+=(1-length/w)**2*(.45 if last else 1)
   if last and i and length<w*.34:cost+=1
   if not last and line[-1] in '。！？、，,.':cost-=.025
   choices.append((cost,[line]+tail))
  return min(choices,default=(float('inf'),[]))
 cost,lines=best(0)
 if not lines or cost==float('inf'):raise ValueError(('line too wide',s))
 return lines

def typeset(s,x,y,w,h,size,key,zh,align):
 if zh:
  key={'italic':'note','code':'small'}.get(key,'zh')
  size*=.90 if key=='title' else 1.02
 leading=1.4 if zh else 1.19
 lines=[line for para in s.splitlines() for line in wrap(para,key,size,w)]
 height=(len(lines)-1)*size*leading+size
 if height>h+.1:raise ValueError((data['id'],page,s[:21],round(height,1),h))
 path=SVGPathPen(None,ntos=lambda n:('%0.1f'%n).rstrip('0').rstrip('.'))
 for line in lines:
  # Respect the left overhang of Baskerville Italic and taller Han ascenders.
  at=x+((w-sum(glyph(key,c)[1]*size for c in line))/2 if align else .1*size if key=='italic' else 1.3)
  # The descending swash of the Baskerville capital J crosses its origin.
  first=BoundsPen(None);rec,_,unit=glyph(key,line[0]);rec.replay(first)
  if first.bounds:at=max(at,x+1-first.bounds[0]*size/unit)
  baseline=y+(.91 if zh or re.search(r'[一-龥]',line) else .83)*size
  for c in line:
   pen,advance,upem=glyph(key,c);scale=size/upem
   pen.replay(TransformPen(path,(scale,0,0,-scale,at,baseline)))
   at+=advance*size
  y+=leading*size
 return path.getCommands()
def put(s):parts.append(s)
def txt(x,y,w,h,size,pair,key='book',color=ink,center=False):
 if isinstance(pair,str):pair=data.get(pair,[pair,pair])
 en,zh=pair
 paths=[typeset(s,x,y,w,h,size,key,i and en!=zh,center) for i,s in enumerate(pair)]
 i=len(labels);labels.append((zh,paths[1]))
 put(f'<path data-label="{i}" data-text-box="{x} {y} {w} {h:g}" fill="{color}" d="{paths[0]}"/>')
def label(x,y,w,p,color=jade):txt(x,y,w,23,14,p,'code',color)
def title(x,y,w,p,size=35):txt(x,y,w,size*1.15,size,p,'title')
def body(x,y,w,h,p,size=21):txt(x,y,w,h,size,p)
def rect(x,y,w,h,c,more=''):put(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{c}" {more}/>')
def card(x,y,w,h,c=ivory,angle=0):
 put(f'<g transform="rotate({angle} {x+w/2} {y+h/2})">')
 rect(x,y,w,h,c,'filter="url(#lift)"')
def end():put('</g>')
def rule(x,y,w):put(f'<path d="M{x} {y}h{w}" stroke="{jade}" opacity=".4"/>')
def tape(x,y,a=-7):rect(x,y,104,28,'#EAC367',f'opacity=".8" transform="rotate({a} {x} {y})"')
def clip(x,y):
 for i,c in enumerate([jade,scarlet]):
  put(f'<path transform="translate({x+27*i} {y})" d="M10 3V44a5 5 0 0 1-10 0V0a8 8 0 0 1 16 0v45a11 11 0 0 1-22 0V10" fill="none" stroke="{c}" stroke-width="2"/>')
def begin(name):
 global parts,labels,page
 parts=[];labels=[];page=name
 # Share only the Atlas folder, original fibre paths, spine, and page numerals.
 cover=name in ('front','back')
 source=ET.parse(archive/f'shrimp-{name}.svg').getroot()
 base=source[0]; base.attrib.pop('data-figma-node')
 if cover:
  base[0].set('id','binding');del base[0][4:]
 else:del base[4:]
 for i,node in enumerate(base.iter()):
  if node.get('id'):node.set('id','binding-'+str(i))
 put('<svg xmlns="http://www.w3.org/2000/svg" width="1512" height="982" viewBox="0 0 1512 982" fill="none"><defs><filter id="lift" x="-15%" y="-15%" width="135%" height="140%"><feDropShadow dx="3" dy="5" stdDeviation="3" flood-color="#412E1B" flood-opacity=".26"/></filter><pattern id="grid" patternUnits="userSpaceOnUse" width="19" height="19"><path d="M19 0H0V19" stroke="#759584" opacity=".38" stroke-width=".8"/></pattern>')
 if cover:
  for n in source[-1]:
   if n.get('id','').startswith(('filter0','clip')):put(ET.tostring(n,encoding='unicode'))
 put('</defs>')
 put(ET.tostring(base,encoding='unicode').replace('#E09189',accent).replace('#EFB19E',light))
 if cover:put('<g transform="translate(1028 176) rotate(90)">');label(0,0,266,[city[0].upper()+'   /   '+code,city[1]+'   /   '+code],ivory);end()
def save():
 put('</svg>')
 doc=ET.fromstring(''.join(parts));entries=[]
 for index,n in enumerate(n for n in doc.iter() if n.tag.endswith(('}path','}text'))):
  if 'data-label' not in n.attrib:continue
  zh,d=labels[int(n.attrib.pop('data-label'))]
  if d!=n.get('d'):entries.append(dict(index=index,zh=zh,d=d))
 filename=data['id']+'-'+page
 ET.ElementTree(doc).write(archive/(filename+'.svg'),encoding='unicode')
 (locale/'artwork-zh'/(filename+'.json')).write_text(json.dumps(entries,ensure_ascii=False,separators=(',',':')))
 manifest[f'assets/archive/{filename}.svg']=f'artwork-zh/{filename}.json'
manifest=json.loads((locale/'artwork-zh.json').read_text())

def mix(a,b,f):
 return '#'+''.join(f'{round(int(a[i:i+2],16)*(1-f)+int(b[i:i+2],16)*f):02X}' for i in (1,3,5))
def photo(j,x,y,w,h,zoom=False):
 if j>len(data['photos']):j=1
 path=src/f'reference-{j}.jpg'
 a,b=Image.open(path).size
 cx,cy,frac=data['crop'] if zoom else (.5,.5,1)
 W=min(a,w*b/h)*frac;H=W*h/w
 X=min(a-W,max(0,cx*a-W/2));Y=min(b-H,max(0,cy*b-H/2))
 url=b64encode(path.read_bytes()).decode()
 put(f'<svg x="{x}" y="{y}" width="{w}" height="{h}" viewBox="{X} {Y} {W} {H}" overflow="hidden"><image width="{a}" height="{b}" href="data:image/jpeg;base64,{url}"/></svg>')
def draw(name,x,y,w,h=None,color=None,angle=0):
 h=h or w
 s=(src/(name+'.svg')).read_text().strip() if name!='icon' else (root/f"dist/assets/pattern-icons/{data['id']}.svg").read_text()
 s=s.replace('currentColor',color or accent).replace('white',ivory)
 if name=='line':s=s.replace('#263B38',color or ink)
 if angle:put(f'<g transform="rotate({angle} {x+w/2} {y+h/2})">')
 put(s.replace('<svg ',f'<svg x="{x}" y="{y}" width="{w}" height="{h}" ',1))
 if angle:end()
def word(x,y,w,p,size=33):
 txt(x,y,w,round(size*1.25),size,p,'title')
def note(x,y,w,h,p,size=21,c=ink):txt(x,y,w,h,size,p,'italic',c)
def plate(x,y,w,h,c=ivory,a=0):
 card(x,y,w,h,c,a)
 rect(x+3,y+3,w-6,h-6,'url(#grid)')
def stamp(x,y,r,col):
 put(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{col}"/>')
def strip(x,y,w,h,colour):
 rect(x,y,w,h,colour)
def print_tile(x,y,w,h):
 # Use exactly the same normalized paths as the library and pattern engine.
 rect(x,y,w,h,ivory)
 put(f'<svg x="{x}" y="{y}" width="{w}" height="{h}" overflow="hidden">')
 nx,ny=5,3
 step=w/nx;rise=h/ny
 for row in range(ny):
  for col in range(-1,nx+1):
   alt=(row+col)%2
   u=col*step;v=row*rise
   mode=data['patterns'][0]
   if mode in ('half-drop','diamond'):u+=step*(row%2)*.5
   if mode=='diagonal':u+=step*row*.32
   a=(90*((col%2) if row%2==0 else 3-(col%2))) if mode=='four-way' else 0
   z=min(step,rise)*(.73 if mode=='diamond' and row==1 else .88)
   draw('icon',u+(step-z)/2,v+(rise-z)/2,z,color=[accent,second,ink][(row+col)%3],angle=a)
 put('</svg>')
def cover():
 begin('front')
 if layout in (0,3):
  card(541,221,420,519,second,-3);end()
  card(538,211,427,522,ivory,1.15)
  label(562,235,390,genre,accent);rule(563,266,378)
  word(562,287,386,'short',40)
  note(562,350,376,46,'place',18.5,accent)
  stamp(750,537,136,light)
  draw('icon',639,426,222)
  rule(563,670,378);label(563,688,378,imprint,accent);end();tape(688,200,-5)
 else:
  card(550,218,410,245,light,-3);end()
  card(536,209,427,248,ivory,1.2)
  label(560,233,380,genre,accent);rule(560,265,374)
  word(559,289,388,'short',40)
  note(560,351,373,53,'place',18.5,accent);rule(560,406,374)
  label(560,420,375,imprint);end()
  if layout==2:
   for i in range(3):draw('icon',552+138*i,534,116,color=[accent,ink,second][i])
  else:
   draw('line',625,484,245,color=ink);tape(684,479,-2)
 note(544,757,444,43,'hook',24)
 card(541,809,427,60,accent,-1)
 txt(559,821,391,38,28,['CULTURAL ARCHIVE','文化档案'],'book',ivory);end();save()
def context():
 begin('01-02')
 card(171,170,545,689,light);end()
 tall=layout in (0,3)
 if tall:
  card(210,181,449,513,ivory,-2)
  W,H=Image.open(src/'reference-1.jpg').size
  if W/H<.88:
   # The complete ears, finial, blade and tower tops matter more than a square crop.
   width=round(432*W/H)
   margin=(421-width)/2
   rect(224,195,421,432,light)
   photo(1,224+margin,195,width,432)
   for j,c in enumerate(data['palette']):rect(224+margin+width,195+144*j,6,144,c)
  else:photo(1,224,195,421,432)
  txt(231,639,403,47,17,'caption','italic');end();tape(372,164,4)
  card(191,691,507,150,accent,1)
  label(213,713,461,imprint,ivory)
  txt(213,751,460,62,36,'short','title',ivory)
  txt(213,802,460,31,18,'place','book',ivory);end()
 else:
  card(184,183,513,139,ivory,-1.4)
  label(207,204,474,imprint,accent)
  word(207,237,469,'short',36)
  note(207,284,471,31,'place',18);end()
  card(191,346,503,486,ivory,1.6)
  photo(1,207,363,471,377)
  note(213,758,449,59,'caption',20);end();tape(372,335,5)
 card(792,176,536,674,accent);end()
 card(807,192,505,431)
 label(835,215,386,['02   /   PLACE AND MEMORY','02   /   地域与记忆'],accent)
 word(834,258,457,'hook',32)
 body(835,323,454,141,'story',20.5)
 rule(835,467,444)
 body(835,488,454,126,'context',20.5);end();clip(1200,161)
 card(819,643,488,190,'#F6DF9C' if layout%2 else light,-1.65)
 label(841,661,434,['FIELD RECORD   /   '+code,'档案记录   /   '+code],ink)
 body(842,703,439,115,'status',20);end();save()
def observation_slip(y,right):
 # A second, independently drawn explanation of the craft, plan or section.
 x=535 if right else 225
 card(x,y,142,207,'#F7DF9F' if layout in (0,3) else light,3 if right else -3)
 draw('inset',x+15,y+17,112)
 rule(x+12,y+138,117)
 txt(x+10,y+149,122,51,16,'inset','italic',ink,True)
 end()
def process():
 begin('03-04')
 if layout in (0,1):
  plate(179,174,528,677)
  label(205,199,482,processLabel,accent);word(205,243,477,'study')
  draw('line',200 if layout==0 else 373,307,311)
  observation_slip(367,layout==0)
  body(208,675,464,148,'material',21);end();clip(594,151)
 else:
  card(177,175,533,676,accent);end()
  card(191,191,504,238,ivory,-.75)
  label(210,208,460,processLabel,accent)
  word(210,242,457,'study',31)
  body(210,297,460,125,'material',20);end()
  plate(205,450,476,385,ivory,1.8)
  draw('line',220 if layout==2 else 371,496,298);end();tape(386,438,4)
  observation_slip(545,layout==2)
 if layout==1 or layout==3:
  card(798,177,530,675,ivory);end()
  label(826,206,464,['04   /   LOOK CLOSER','04   /   局部观察'],accent)
  if data['id']=='door-gods':
   # Put the two untrimmed sheets in their inward-facing reading order.
   rect(822,245,479,351,light)
   for j in (2,1):
    w,h=Image.open(src/f'reference-{j}.jpg').size
    total=332*w/h
    photo(j,(938 if j==2 else 1180)-total/2,254,total,332)
  else:photo(2,823,253,475,342,len(data['photos'])==1)
  note(827,615,458,50,'caption2',18,accent)
  body(827,680,462,143,'observation',21)
 else:
  card(792,173,535,679,light);end()
  card(810,189,499,201,ivory,1)
  label(832,212,464,['04   /   LOOK CLOSER','04   /   局部观察'],accent)
  body(832,254,451,125,'observation',20.5);end()
  card(814,413,489,418,ivory,-1.5)
  photo(2,829,428,459,321,len(data['photos'])==1)
  note(836,764,441,56,'caption2',18,accent);end();tape(980,395,4)
 save()
def analysis():
 begin('05-06')
 card(174,175,538,678,accent);end()
 card(193,192,504,409)
 label(215,214,450,['05   /   COLOUR AND SURFACE','05   /   色彩与肌理'],accent)
 photo(1,214,257,460,186,True)
 for n,c in enumerate(data['palette']):
  x=215+155*n
  rect(x,457,149,48,c)
  txt(x,519,148,32,16,[a.split(' / ')[n]for a in data['colourNames']])
  label(x,555,144,c)
 end()
 card(196,621,495,211,light,-1.5)
 label(220,642,438,['DETAIL   /   WHERE TO CUT','细部   /   截取位置'],ink)
 body(219,690,449,125,'extraction',20.5);end()
 plate(797,176,526,674)
 label(822,201,358,['06   /   STRUCTURAL STUDY','06   /   结构提取'],accent)
 if layout in (0,2):
  draw('structure',896,246,318)
  for n,c in enumerate(['#194843','#BC4828','#B88824']):
   x=820+n*159;stamp(x+11,611,8,c)
   txt(x+28,599,128,52,19,[a.split(' / ')[n]for a in data['modules']])
 else:
  draw('structure',818,285,276)
  for n,c in enumerate(['#194843','#BC4828','#B88824']):
   y=315+n*96;rect(1119,y,42,7,c)
   txt(1119,y+17,177,55,20,[a.split(' / ')[n]for a in data['modules']])
 rule(824,657,471)
 body(823,683,465,142,'construction',21);end();clip(1201,150)
 save()
def finish():
 begin('07-08')
 plate(174,176,538,675)
 label(200,201,463,['07   /   FORM TO SYMBOL','07   /   从形态到符号'],accent)
 for n,name in enumerate(['line','structure','geometry','icon']):
  x=201+(n%2)*250;y=253+(n//2)*199
  draw(name,x+35,y,156,color=accent)
  txt(x,y+163,221,25,15,[['A   LINE','B   STRUCTURE','C   GEOMETRY','D   SYMBOL'][n],['A   线稿','B   结构','C   几何构造','D   符号'][n]],'code',ink,True)
 rule(206,669,473);body(206,698,469,120,'level',21);end();tape(405,164,3)
 card(790,172,538,680,light);end()
 rect(809,192,500,282,accent)
 print_tile(821,204,476,258)
 card(807,494,502,338,ivory,1.1)
 label(836,520,433,['08   /   PATTERN LAB','08   /   图案实验室'],accent)
 word(836,563,437,{'grid':['In register','对齐排列'],'four-way':['A quarter turn','四分之一转'],'diagonal':['Across the diagonal','沿斜线行进'],'half-drop':['A half-step apart','半格错位'],'diamond':['A change of scale','大小相间']}[data['patterns'][0]],34)
 body(836,624,445,127,'rhythm',21);rule(836,757,436)
 note(836,780,444,40,['See the sources on the back cover.','资料来源见封底。'],18,accent);end();save()
def back():
 begin('back')
 card(528,192,456,633,ivory,-1)
 label(554,219,385,['SOURCES   /   '+code,'资料来源   /   '+code],accent)
 word(554,264,390,'short',36);rule(554,324,396)
 txt(554,345,394,55,18,[city[0]+' · Workbook row '+str(data['row']),city[1]+' · 资料表第 '+str(data['row'])+' 行'] if data['row'] else ['Map record · Jingpo Knife','地图原始条目 · 景颇刀'])
 for j,row in enumerate(data['sources']):txt(554,390+39*j,403,36,18,row[:2])
 rule(554,517,396)
 label(554,540,390,['IMAGES   /   CROPPED FOR PRINT','图像   /   版面裁切'],accent)
 for j,(a,b,_,url,l,_) in enumerate(data['photos']):
  txt(554,580+65*j,395,55,17,[a+' · '+l,b+' · '+('研究图版' if l=='Study copy' else l)])
 note(554,725,281,68,['Cultural Atlas\nForm · Structure · Symbol','文化地图\n形态 · 结构 · 符号'],21,accent)
 draw('icon',852,711,77);end();clip(867,158);save()
def library(records):
 g=root/'design-sources/library/glyphs.json';b=g.with_name('ink-bounds.json')
 glyphs=json.loads(g.read_text());bounds=json.loads(b.read_text())
 for item in records:
  k=item['id'];f=shelf/k/'icon.svg'
  if not f.exists():
   assert k=='beijing-rabbit'
   continue
  svg=f.read_text().strip()
  e=next((a for a in glyphs if a['id']==k),None)
  if not e:e={'id':k,'scene':'new'};glyphs.append(e)
  e['svg']=svg
  pen=BoundsPen(None)
  for path in ET.fromstring(svg):
   if path.get('fill')!='none':parse_path(path.get('d'),pen)
  x,y,r,v=pen.bounds;bounds['new:'+k]=[x,y,r-x,v-y]
  # The first contour records the original repeat proportions. Only the final
  # ink controls visual centering, so a refinement cannot change saved layouts.
  frame=BoundsPen(None)
  parse_path(ET.parse(f.with_name('geometry.svg')).getroot()[0].get('d'),frame)
  x,y,r,v=frame.bounds
  item['dimensions']=[r-x,v-y]
 g.write_text(json.dumps(glyphs,indent=2,ensure_ascii=False)+'\n')
 b.write_text(json.dumps(bounds,indent=2)+'\n')
 subprocess.run([sys.executable,str(root/'scripts/prepare-library.py')],check=True)
def publish():
 global data,src,accent,second,light,code,city,genre,layout,imprint,processLabel
 records=[json.loads(f.read_text()) for f in sorted(shelf.glob('*/record.json'))]
 library(records)
 for data in records:
  key=data['id']
  # Three independent print shades let very close source colours coexist.
  data['printShades']=[mix(c,'#161B20',t)for c,t in zip(data['palette'],[.59,.46,.32])]
  if len(sys.argv)>1 and key not in sys.argv[1:]:continue
  src=shelf/key;code=data['element'] if data['row'] else 'DH / MAP'
  city=[data['city'].title(),{'guangzhou':'广州','beijing':'北京','shanghai':'上海','dehong':'德宏','taiyuan':'太原'}[data['city']]]
  layout=data['layout']
  accent= mix(data['palette'][0],ink,.18)
  light=mix(data['palette'][1],ivory,.48)
  second=mix(data['palette'][2],ink,.18)
  imprint=[city[0].upper()+'    /    '+code,city[1]+'    /    '+code]
  genre={'food':['THE CULTURAL ATLAS   /   FOOD','文化地图   /   饮食档案'],'architecture':['THE CULTURAL ATLAS   /   ARCHITECTURE','文化地图   /   建筑档案'],'craft':['THE CULTURAL ATLAS   /   CRAFT','文化地图   /   工艺档案']}[data['category']]
  processLabel={'food':['03   /   IN THE KITCHEN','03   /   厨房手记'],'architecture':['03   /   SPATIAL STUDY','03   /   空间考察'],'craft':['03   /   THE MAKER’S HAND','03   /   匠人手记']}[data['category']]
  cover();context();process();analysis();finish();back()
 (locale/'artwork-zh.json').write_text(json.dumps(manifest,ensure_ascii=False,separators=(',',':')))
 (root/'dist/scripts/field-books.js').write_text('// Compiled from design-sources/archives/field-books by prepare-field-books.py\nexport const fieldBooks = '+json.dumps(records,ensure_ascii=False,indent=2)+';\n')
if __name__=='__main__':publish()
