// Seed display fields only. The submitted name, story and counting key stay intact.
const objects=[
  ['Red Plastic Stool','红塑料凳子','红塑料凳'],
  ['Bamboo Folding Chair','竹折叠椅'],['Blue-rimmed Enamel Mug','蓝边搪瓷缸'],
  ['Vinegar Bottle','醋瓶'],['Market Basket','赶集的竹篮'],
  ['Gaiwan Tea Bowl','盖碗'],['Gaiwan Tea','盖碗茶'],['Morning Tea','早茶'],
  ['Bowl','碗'],['Siu Mai','烧卖']
];
export const han=value=>/\p{Script=Han}/u.test(value);
export function titles(name){
  const pair=objects.find(words=>words.some(word=>word.toLowerCase()===name.toLowerCase()));
  return han(name)?{name_en:pair?.[0]||'',name_zh:name}:{name_en:name,name_zh:pair?.[1]||''};
}
