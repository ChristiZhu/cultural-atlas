"""Copy the reviewed Atlas UI, public map paths and submission validation only."""
from pathlib import Path
import json,shutil,sys,xml.etree.ElementTree as ET
atlas=Path(sys.argv[1]).resolve()
source=atlas/'server/perspectives'
dist=atlas/'dist'
out=Path(__file__).resolve().parent.parent/'shared'
out.mkdir(exist_ok=True)
def copy(src,name):shutil.copyfile(src,out/name)
copy(source/'names.mjs','names.js')
copy(source/'districts.json','districts.json')
copy(dist/'social-impact/place-names.js','place-names.js')
copy(dist/'scripts/community/translation.js','translation.js')
(out/'locations.js').write_text((source/'locations.mjs').read_text().replace('../../dist/social-impact/','./'))
rules=(source/'store.mjs').read_text()
english=(source/'english.mjs').read_text()
validation=("import {resolveSelection} from './locations.js';\nimport {han} from './names.js';\n"+
  rules[rules.index('export const failure='):rules.index('export const hash=')]+
  rules[rules.index('export const cityNames='):rules.index('export function openStore')]+
  english[english.index('export const sourceOf='):english.index('export function localEnglish')]+
  "export {field,contact,isEmail,normalize as keyFor,proposed,failureIf};\n")
(out/'validation.js').write_text(validation)
files={}
def add(path,body,mime='text/javascript; charset=utf-8'):files[path]=[mime,body]
for part in ['login','portal']:
 page=(source/'views'/(part+'.html')).read_text()
 key='/review/login' if part=='login' else '/review'
 add(key,page,'text/html; charset=utf-8')
files['/review/']=files['/review']
login=(source/'views/login.js').read_text().replace('JSON.stringify(Object.fromEntries(new FormData(form)))','JSON.stringify(await derive(form))')
(out/'login.js').write_text("import {derive} from '../src/login-derive.js';\n"+login)
portal=(source/'views/portal.js').read_text()
portal=portal[:portal.index('function followTranslation')]+(out.parent/'src/translate-private.js').read_text()+portal[portal.index('function draftEdits'):]
portal=portal.replace(",demo:t('Demos','演示')","")
portal=portal.replace("Local translation unavailable. Configure ATLAS_REVIEW_TRANSLATOR or enter English manually.","Enter the English translation or translate on this device.").replace('未配置本机翻译。请设置 ATLAS_REVIEW_TRANSLATOR 或手动填写英文。','请填写英文稿或使用本机翻译。')
add('/review/portal.js',portal)
for file in ['social-impact/ui.js','social-impact/pin.js','scripts/city-data.js','scripts/icon-names.js']:
 add('/cultural-atlas/'+file,(dist/file).read_text())
css=(dist/'social-impact/paper.css').read_text().replace('url(../assets/fonts/', 'url(https://christizhu.github.io/cultural-atlas/assets/fonts/')
add('/cultural-atlas/social-impact/paper.css',css,'text/css')
for file in ['assets/site-logo.svg','assets/pattern-icons/porcelain-3.svg','assets/pattern-icons/beijing-rabbit.svg','assets/pattern-icons/siu-mai.svg']:
 add('/cultural-atlas/'+file,(dist/file).read_text(),'image/svg+xml')
for city,options in json.loads((source/'districts.json').read_text()).items():
 file='assets/map/'+city+'.svg'
 xml=ET.parse(dist/file)
 ids={v.get('id'):v for v in xml.iter() if v.get('id')}
 result=ET.Element('svg',xmlns="http://www.w3.org/2000/svg")
 for o in options:
  group=ET.SubElement(result,'g',id=o['source'])
  for path in ids[o['source']].iter():
   if path.tag.endswith('path'):ET.SubElement(group,'path',d=path.get('d'))
  assert len(group)
 add('/cultural-atlas/'+file,ET.tostring(result,encoding='unicode'),'image/svg+xml')
(out/'assets.json').write_text(json.dumps(files,ensure_ascii=False,separators=(',',':')))
print(len(files),'shared resources, no local state')
