"""Rebuild the two covers, four spreads and paired Chinese lettering.
Run on macOS with Node 24 and fonttools[woff]. All images are local.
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
src=root/'design-sources/archives/siu-mai'
archive=root/'dist/assets/archive'
locale=root/'dist/locales'
data=json.loads(subprocess.check_output(['node','--input-type=module','-e',
  "import {siuMai} from './dist/scripts/siu-mai.js'; console.log(JSON.stringify(siuMai))"],cwd=root))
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
# Keep Cantonese terms and short Chinese phrases on the same line. Closing
# punctuation travels with the preceding word, including on a narrow note.
units=re.compile(r"(?:(?:[Ss]iu mai|dim sum|har gow|char siu bao|Four Heavenly Kings|dried scallop|yat jung leung gin|"
                 r"「[^」]+」|（[^）]+）|\([^)]*\)|[A-Za-z0-9#’'°.-]+|"
                 r"泮溪酒家|俯拍图|轮廓|干蒸烧卖|广式点心|烧卖|四大天王|家人聚餐|街坊饮茶|颗粒感|蛋挞|叉烧包|广州|越秀区|申报区域|"
                 r"代表性项目|保护单位|第八批|市级|非物质|文化遗产|名录|有限公司|制作技艺|"
                 r"一圈|早茶|茶楼|视线|馅心|椭圆|纵褶|岭南|宽口|窄底|虾仁|生抽|调味|"
                 r"不同|一张皮|薄薄|薄皮|蒸笼|做法|糯米|瑶柱|点缀|敞口|颗粒|包道|品牌|管理|四道|"
                 r".)[。，、：！？」）.,!?]*)")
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
 if height>h+.1:raise ValueError((page,s[:28],size,lines,round(height,1),h))
 path=SVGPathPen(None,ntos=lambda n:('%0.1f'%n).rstrip('0').rstrip('.'))
 for line in lines:
  # Respect the left overhang of Baskerville Italic and taller Han ascenders.
  at=x+((w-sum(glyph(key,c)[1]*size for c in line))/2 if align else .1*size if key=='italic' else .6)
  baseline=y+(.86 if zh or re.search(r'[一-龥]',line) else .83)*size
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
def photo(name,x,y,w,h,box):
 url=b64encode((src/(name+'-web.jpg')).read_bytes()).decode()
 put(f'<svg x="{x}" y="{y}" width="{w}" height="{h}" viewBox="{box}" preserveAspectRatio="xMidYMid slice" overflow="hidden"><image href="data:image/jpeg;base64,{url}" width="490" height="{653.33 if name=="steamer" else 367.5}" preserveAspectRatio="none"/></svg>')
def drawing(name,x,y,w,h,color=ink,flip=False):
 svg=(src/(name+'.svg')).read_text().strip().replace('#994076',color)
 if flip:put(f'<g transform="rotate(180 {x+w/2} {y+h/2})">')
 put(svg.replace('<svg ',f'<svg x="{x}" y="{y}" width="{w}" height="{h}" ',1))
 if flip:end()
def repeat(x,y,dx,n,size):
 for i in range(n):drawing('icon',x+i*dx,y,size,size,[jade,scarlet,'#B38A2A'][i%3],i%2)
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
 put(ET.tostring(base,encoding='unicode').replace('#E09189','#DAA645').replace('#EFB19E','#EFC36B'))
 if cover:put('<g transform="translate(1028 176) rotate(90)">');label(0,0,266,['SIU MAI   /   GZ-F-004','干蒸烧卖   /   GZ-F-004'],ivory);end()
def save():
 put('</svg>')
 doc=ET.fromstring(''.join(parts));entries=[]
 for index,n in enumerate(n for n in doc.iter() if n.tag.endswith(('}path','}text'))):
  if 'data-label' not in n.attrib:continue
  zh,d=labels[int(n.attrib.pop('data-label'))]
  if d!=n.get('d'):entries.append(dict(index=index,zh=zh,d=d))
 filename=f'siu-mai-{page}'
 ET.ElementTree(doc).write(archive/(filename+'.svg'),encoding='unicode')
 (locale/'artwork-zh'/(filename+'.json')).write_text(json.dumps(entries,ensure_ascii=False,separators=(',',':')))
 manifest[f'assets/archive/{filename}.svg']=f'artwork-zh/{filename}.json'
manifest=json.loads((locale/'artwork-zh.json').read_text())

begin('front')
card(560,206,419,305,brass,-3);end()
card(542,205,421,310,ivory,1.3)
rect(552,215,401,290,'none',f'stroke="{jade}" opacity=".5"')
label(571,230,365,['THE CULTURAL ATLAS   /   FOOD ARCHIVE','文化地图   /   饮食档案'])
rule(570,260,361)
title(570,278,363,['Siu Mai','干蒸烧卖'],68)
txt(572,361,360,36,29,['干蒸烧卖','Cantonese Siu Mai'])
txt(572,410,360,36,26,['Cantonese dim sum','广式点心'],'italic',scarlet)
rule(570,456,361);label(571,471,371,['GUANGZHOU    /    GZ-F-004','广州    /    GZ-F-004']);end()
txt(553,739,412,40,23,['Morning tea in Guangzhou','广州的早茶时光'],'italic')
card(551,787,402,85,jade,1)
txt(568,798,369,41,33,['CULTURAL ARCHIVE','文化档案'],'book',ivory)
txt(570,841,362,25,18,['An open rim, a gathered fold.','敞开的口，拢起的褶。'],'italic','#FFE7A5');end();save()

begin('01-02')
card(170,172,548,688,'#E6B956');end()
card(188,180,514,138,ivory,-1.5)
label(209,195,477,['GZ-F-004    /    FOOD · CANTONESE DIM SUM','GZ-F-004    /    饮食 · 广式点心'])
title(209,222,477,'name',43)
body(209,276,477,32,'aliases',19);end()
card(210,338,481,280,ivory,2.5)
photo('panxi',220,348,461,222,'14 64 455 232')
label(224,582,449,['01   PANXI RESTAURANT   /   LIWAN, GUANGZHOU','01   广州荔湾   /   泮溪酒家']);end();tape(397,323,-3)
card(187,620,517,221)
label(210,637,468,['01  /  HISTORY','01  /  源流']);title(210,661,468,['A northern dumpling travels south','从北方到岭南'],29)
body(210,704,467,124,'history',20.5);end()
card(788,177,541,675,jade);end()
card(809,194,508,363)
label(833,218,350,['02  /  TEA HOUSE CULTURE','02  /  茶楼日常'])
title(833,251,460,['One pot, two dishes','一盅两件'],39)
body(834,310,456,139,'context',21);rule(835,459,450);body(834,471,455,77,'four',19.5);end();clip(1197,165)
card(784,582,261,268,'#AFD1BF',2)
label(801,599,230,['FIELD NOTE  /  LIWAN','地点笔记  /  荔湾'])
txt(798,634,238,29,17,data['coordinates'],'code')
body(801,677,228,143,'location',19.5);end()
card(1057,571,273,273,'#F5D782',-2.3)
label(1074,589,239,['2022   /   Ⅷ–39','2022   /   Ⅷ—39'],scarlet)
body(1074,620,239,208,'heritage',18.5);end();save()

begin('03-04')
card(181,166,531,695,'#F3EFDB');end()
rect(183,168,524,683,'url(#grid)')
card(204,197,481,289,ivory,-1)
label(227,216,440,['03  /  INGREDIENTS','03  /  原料'])
title(227,252,436,['Pork, prawn and a thin skin','猪肉、虾仁与薄皮'],34)
body(227,309,432,151,'ingredients',22);end();tape(386,185)
card(197,508,300,307,ivory,3)
photo('steamer',208,519,278,241,'131 148 334 340')
label(214,773,268,['02  /  SEEN FROM ABOVE','02  /  从上方观察']);end()
card(503,537,197,255,'#D9BA87',-3)
label(520,558,166,['AT THE TABLE','上桌时分'])
txt(520,601,166,158,24,[data['occasion'][0],data['occasion'][1].replace('、','、\n')],'italic');end()
card(799,164,514,691,ivory);end()
rect(1292,164,12,691,jade)
label(829,195,350,['04  /  METHOD    ·    STEAMED DIM SUM','04  /  制法    ·    蒸点'])
title(829,232,449,['How the folds form','褶子从何而来'],39)
for i,pair in enumerate(data['steps']):
 y=310+i*118
 txt(831,y,64,45,30,'0'+str(i+1),'italic',scarlet)
 body(888,y,374,99,pair,21.5)
 rule(831,y+102,425)
card(843,680,448,151,'#EFC877',-1.75)
label(863,700,402,['OTHER FILLINGS','换一味馅'])
body(863,737,397,78,'variants',20);end();clip(1192,152);save()

begin('05-06')
card(174,160,538,701,'#D9946B');end()
card(193,186,497,301,ivory,1.7)
photo('three',204,197,475,241,'0 66 424 222')
label(212,451,450,['03  /  THE RIM SEEN AT AN ANGLE','03  /  斜上方的开口']);end();tape(377,176)
card(191,508,501,331)
label(214,529,452,['05  /  OBSERVATION','05  /  观察'])
title(214,563,456,['Where the wrapper stops','薄皮停在何处'],35)
body(214,615,455,112,'features',22)
body(214,730,455,90,'detail',21);end()
card(792,161,534,693,jade);end()
card(808,179,501,398)
label(833,201,348,['06  /  SURFACE & COLOUR','06  /  表面与色彩'])
title(833,236,439,['Follow the light','顺着光线看'],36)
body(833,291,433,87,'texture',21)
for i,c in enumerate(data['palette']):
 x=833+148*i
 rect(x,383,135,60,c)
 txt(x,456,141,30,18,data['colours'][i]);label(x,495,141,c)
end();clip(1194,150)
card(801,593,516,252,'#FAF3DB',-1)
photo('panxi',815,607,212,223,'221 150 219 150')
label(1044,624,252,['SAMPLE NOTES','取色笔记'])
body(1044,669,244,151,'colourSource',19.5);end();save()

begin('07-08')
card(170,165,531,694,jade);end()
card(190,167,524,681,ivory,-.6)
label(213,191,475,['07  /  FORM   —   STRUCTURE','07  /  形态   —   结构'])
title(213,222,470,['Keep the opening in sight','留下看得见的敞口'],35)
photo('panxi',215,289,214,171,'189 134 177 154')
drawing('line',467,294,205,164)
label(215,473,211,['A  /  CLOSE VIEW','A  /  实物细节'])
label(473,473,205,['B  /  LINE STUDY','B  /  线描'])
put('<path d="M434 375h26l-8 -6m8 6l-8 6" stroke="#9E422B" stroke-width="2"/>')
body(215,511,464,96,'extraction',20)
rule(215,623,465)
drawing('structure',215,646,188,150)
label(215,805,221,['C  /  ENCLOSURE','C  /  围合'])
body(425,648,249,64,'shape',19)
body(425,723,249,107,'structure',19)
end();tape(374,154)
card(790,167,541,690,'#385C74');end()
card(805,190,510,653)
rect(806,191,508,323,'url(#grid)')
label(830,210,350,['08  /  STRUCTURE   —   SYMBOL','08  /  结构   —   符号'])
drawing('construction',818,248,235,201);drawing('icon',1090,275,183,152)
label(830,470,239,['D  /  CONSTRUCTION','D  /  几何构成'])
label(1104,470,180,['E  /  SYMBOL','E  /  图标'])
body(830,529,462,97,'rules',20)
rule(830,635,448)
repeat(837,651,75,6,56)
body(830,730,448,92,'compatibility',20.5);end();clip(1205,166);save()

begin('back')
card(555,189,431,583,ivory,-1.3)
label(578,216,378,['THE CULTURAL ATLAS  /  GUANGZHOU','文化地图  /  广州'])
title(578,260,376,['Siu Mai · Field notes','干蒸烧卖 · 档案笔记'],35)
body(579,320,373,149,'reason',20)
label(578,489,372,['RESEARCH   /   GZ-F-004','研究资料   /   GZ-F-004'])
body(579,520,374,86,['Guangzhou worksheet, row 11 · Guangzhou Daily · Southcn · Guangzhou Municipal Bureau of Culture, Radio, Television and Tourism','广州工作表第 11 行、广州日报、南方网、广州市文化广电旅游局'],17)
label(578,617,378,['PHOTOGRAPHS  /  WIKIMEDIA COMMONS','照片  /  维基共享资源'])
for i,p in enumerate(data['photos']):txt(579,649+23*i,382,22,16,f'0{i+1}   {p[2]}   ·   {p[4]}')
end();tape(805,184)
card(543,741,451,127,brass,.5)
label(563,760,415,['GZ-F-004   /   CANTONESE DIM SUM','GZ-F-004   /   广式点心'])
txt(563,798,410,50,27,['Four folds around an open centre.','四道褶，一处敞口。'],'italic');end();save()
(locale/'artwork-zh.json').write_text(json.dumps(manifest,ensure_ascii=False,separators=(',',':')))
