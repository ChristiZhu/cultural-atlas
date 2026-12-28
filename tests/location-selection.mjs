import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {districtsFor} from '../dist/social-impact/place-names.js';
import {optionsFor,suggest,resolveSelection,reviewLocation,approvedLocation} from '../server/perspectives/locations.mjs';
import {validate} from '../server/perspectives/store.mjs';

test('Every selectable district resolves to its original illustrated region, even for a named area',()=>{
  const ids=new Set();
  let total=0;
  for(const city of ['guangzhou','beijing','shanghai','dehong','taiyuan']){
    const list=districtsFor(city);
    const names=rows=>rows.map(({zh,en})=>[zh,en]);
    assert.deepEqual(names(list),names(optionsFor(city)));
    for(const district of list){
      total++;
      const point=optionsFor(city).find(d=>d.zh===district.zh);
      assert(district.areas.length>0);
      assert.deepEqual(resolveSelection(city,district.id,''),{district:district.zh,area:''});
      for(const a of district.areas){
        assert(!ids.has(a.id));ids.add(a.id);
        if(/^\d+$/.test(a.id))assert(a.id.startsWith(district.id));
        assert(!a.zh.includes('撤销')&&/\p{Script=Han}/u.test(a.zh));
        assert(!/\p{Script=Han}/u.test(a.en)&&/[A-Za-z]/.test(a.en));
        const input=resolveSelection(city,district.id,a.id);
        assert.equal(suggest(city,input.district,input.area),point);
        const row={city,shared_district:input.district,shared_area:input.area};
        assert.deepEqual(reviewLocation(row).area,{en:a.en,zh:a.zh});
        assert.deepEqual(approvedLocation(row),{location_en:'',location_zh:''});
        row.confirmed=district.zh;
        assert.equal(approvedLocation(row).location_en,district.en+' · '+a.en);
        assert.equal(approvedLocation(row).location_zh,district.zh+' · '+a.zh);
        row.confirmed=list.find(d=>d!==district).zh;
        assert(!approvedLocation(row).location_zh.includes(' · '));
      }
    }
  }
  assert.equal(total,58);assert.equal(ids.size,892);
  assert.deepEqual(districtsFor('new'),[]);
});

test('Reject mismatched IDs and never persist hidden or unapproved locations',()=>{
  const draft={city:'guangzhou',name:'Siu Mai',story:'On Sunday.',category:'food',
    attribution:'anonymous',relationship:'Local.',consent:'display-translation-v2',
    email:'sample@example.invalid',requestId:randomUUID(),district:'440106',area:'gz-zjnt'};
  const privateEntry=validate(draft);
  assert.equal(privateEntry.district,'');assert.equal(privateEntry.area,'');
  const share=extra=>validate({...draft,shareArea:'yes',...extra});
  assert.throws(()=>share({city:'shanghai'}),/area/);
  assert.throws(()=>share({district:'440103'}),/area/);
  assert.throws(()=>share({area:'440103001'}),/area/);
  assert.throws(()=>share({area:'Room 20'}),/area/);
  assert.equal(share({area:''}).district,'天河区');
  const manual=share({area:'Old market'});
  assert.equal(approvedLocation({city:manual.city,confirmed:'天河区',shared_district:manual.district,
    shared_area:manual.area}).location_en,'Tianhe District');
  assert.equal(suggest('guangzhou','Other district',''),null);
});
