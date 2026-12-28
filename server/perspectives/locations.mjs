import {districtsFor} from '../../dist/social-impact/place-names.js';
import districts from './districts.json' with {type:'json'};

// Each point is inside the named path of the original city illustration.
// These are fractions of city.geography, never latitude or longitude.
export const optionsFor=city=>Object.hasOwn(districts,city)?districts[city]:[];
const key=value=>value.normalize('NFKC').toLowerCase().replace(/[\s'’.-]+/gu,'');
// Older forms sent names. Only these two areas had public display labels.
// Never reinterpret other historical free text as a shareable area.
const neighborhoods=['guangzhou','beijing'].flatMap(city=>districtsFor(city).flatMap(d=>
  d.areas.filter(a=>['gz-zjnt','bj-nlgx'].includes(a.id)).map(a=>({...a,city,district:d.zh}))));
function neighborhood(city,district,value){
  if(!value)return;
  if(value.startsWith('id:')){
    const parent=districtsFor(city).find(d=>d.zh===district);
    const area=parent?.areas.find(a=>a.id===value.slice(3));
    return area&&{...area,city,district};
  }
  const label=key(value).replace(/(?:area|片区|一带|附近|街区)$/u,'');
  return neighborhoods.find(n=>[n.zh,key(n.en)].includes(label));
}
function matches(district,value){
  const {zh,en}=district;
  const short=zh.replace(/新区$|[区县市]$/u,'');
  const aliases=[zh,en,en.replace(/ (District|New Area|County|City)$/,'')];
  if(short.length>=2)aliases.push(short);
  if(zh==='浦东新区')aliases.push('Pudong District','浦东区');
  return aliases.some(label=>key(label)===key(value));
}
// Free text can be reviewed, but precise addresses, coordinates and unit numbers
// are outside the form's scope. Only controlled district labels can be mapped.
export function generalName(value){
  const v=value.normalize('NFKC');
  return /^[\p{L}\p{M} '’.-]+$/u.test(v)&&/\p{L}/u.test(v)&&
    !/号|弄堂口|楼|栋|幢|单元|室|门牌|公寓|住宅|住址|大厦|小区|宿舍|座$|层$|\b(?:apt|apartment|suite|flat|room|unit|building|floor|house|block|address|no|road|rd|street|st|avenue|ave)\b/iu.test(v);
}
// Validate each ID against its parent before storing a selection. Area IDs
// are private lookup keys, never coordinates or contributor-entered addresses.
export function resolveSelection(city,district,area){
  const parent=districtsFor(city).find(d=>d.id===district);
  if(!parent){
    if(!generalName(district)||area&&!generalName(area))return null;
    return {district,area}; // unlisted districts, new cities and older clients
  }
  const selected=parent.areas.find(a=>a.id===area);
  if(selected)return {district:parent.zh,area:'id:'+selected.id};
  if(area&&(!generalName(area)||/^(gz-zjnt|bj-nlgx)$/.test(area)))return null;
  return {district:parent.zh,area};
}
export function reviewLocation(row){
  const d=optionsFor(row.city).find(d=>matches(d,row.shared_district));
  const area=neighborhood(row.city,d?.zh,row.shared_area);
  const names=place=>place?{en:place.en,zh:place.zh}:null;
  return {district:names(d),area:names(area)};
}
export function suggest(city,district,area){
  const options=optionsFor(city);
  const match=options.find(d=>matches(d,district));
  const known=neighborhood(city,match?.zh,area);
  if(!match||known&&(known.city!==city||known.district!==match.zh))return null;
  return match;
}
export function approvedLocation(row){
  const district=optionsFor(row.city).find(d=>d.zh===row.confirmed);
  if(!district||!row.shared_district)return {location_en:'',location_zh:''};
  const area=neighborhood(row.city,row.shared_district,row.shared_area);
  const include=area&&area.city===row.city&&area.district===district.zh;
  return {location_en:district.en+(include?' · '+area.en:''),
    location_zh:district.zh+(include?' · '+area.zh:'')};
}
