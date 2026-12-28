import {t,notice,errorText} from './ui.js';
import {districtsFor} from './place-names.js';
import {placePicker} from './place-picker.js';

const blank=()=>({share:false,district:'',area:'',other:''});

// Only the main City field owns these selections. Language changes reuse the
// in-memory IDs, while hiding a location discards the entire dependent draft.
export function bindArea(form,saved){
  const section=form.querySelector('.area'),proposal=form.elements.proposal;
  const city=proposal||form.elements.city;
  const state=saved?.state||blank();
  saved?.close();
  section.innerHTML=`<fieldset>
    <legend>${t('Would you like to share the general location of this object?','你愿意分享这件物件的大致位置吗？')}</legend>
    <label class="check"><input type="radio" name="privacy" value="private">${t('No, keep the location private.','否，位置保密。')}</label>
    <label class="check"><input type="radio" name="privacy" value="public">${t('Yes, share the general location.','是，分享大致位置。')}</label>
    <div class="area-fields" hidden></div></fieldset>`;
  const fields=section.querySelector('.area-fields'),privacy=form.elements.privacy;
  let districtMenu,areaMenu;
  const close=()=>{districtMenu?.close();areaMenu?.close();};
  function manual(isDistrict){
    const box=fields.querySelector('.unlisted');
    box.innerHTML=`<label>${isDistrict?t('District or general area (optional)','区县或大致片区（可选）'):t('General area (optional)','大致片区（可选）')}
      <input autocomplete="off" maxlength="${isDistrict?60:80}" aria-describedby="area-help"></label>`;
    const input=box.querySelector('input');
    input.value=state.other;
    input.oninput=()=>{
      state.other=input.value;
      // A manual label must not be interpreted as a numeric place identifier.
      input.setCustomValidity(/\p{N}/u.test(input.value)?errorText('area'):'');
    };
    input.oninput();
  }
  function showAreas(){
    areaMenu?.close();areaMenu=null;
    const root=fields.querySelector('.area-selector'),other=fields.querySelector('.unlisted');
    other.replaceChildren();root.replaceChildren();
    const district=districtsFor(city.value).find(d=>d.id===state.district);
    root.hidden=!district;
    if(state.district==='other')return manual(true);
    if(!district)return;
    areaMenu=placePicker(root,{name:'area',heading:t('Neighborhood / Area (optional)','街道、乡镇或片区（可选）'),
      prompt:t('Select an area','选择街道、乡镇或片区'),items:district.areas,value:state.area,optional:true,
      change:id=>{
        state.area=id;state.other='';other.replaceChildren();
        if(id==='other')manual(false);
      }});
    if(state.area==='other')manual(false);
  }
  function update(){
    close();districtMenu=areaMenu=null;
    section.hidden=!city.value.trim();
    privacy.value=state.share?'public':'private';
    fields.hidden=!state.share||section.hidden;
    fields.replaceChildren();
    if(fields.hidden)return;
    // Proposed cities have no verified hierarchy or map. Keep their existing fields.
    fields.innerHTML=(proposal?`<label>${t('District / County','区 / 县')}<input name="district" required maxlength="60" autocomplete="off"></label>
      <label>${t('Subdistrict / Neighborhood / Area (optional)','街道、社区或片区（可选）')}<input name="area" maxlength="80" autocomplete="off"></label>`:
      `<div class="place-picker district-selector"></div><div class="place-picker area-selector" hidden></div><div class="unlisted"></div>`)+
      `<small id="area-help">${t('Share only the object’s general area. Leave out addresses, house numbers and coordinates. The map shows the district only. A listed area may appear in the story after review.','仅分享物件的大致位置，请勿填写具体地址、门牌号或坐标。地图仅显示区县，选自列表的片区可在审核后的故事中显示。')}</small>`;
    if(proposal){
      for(const key of ['district','area']){
        const input=form.elements[key];input.value=state[key];
        input.oninput=()=>{state[key]=input.value;};
      }
      return;
    }
    districtMenu=placePicker(fields.querySelector('.district-selector'),{
      name:'district',heading:t('District / County','区县'),prompt:t('Select a district','选择区县'),
      items:districtsFor(city.value),value:state.district,
      change:id=>{state.district=id;state.area='';state.other='';showAreas();}
    });
    showAreas();
  }
  for(const choice of privacy)choice.onchange=()=>{
    if(privacy.value==='public')state.share=true;
    else Object.assign(state,blank());
    update();
  };
  city.addEventListener('input',()=>{Object.assign(state,blank());update();});
  update();
  function appendTo(body){
    close();
    for(const key of ['privacy','shareArea','district','area'])body.delete(key);
    if(!state.share||fields.hidden)return true;
    if(!proposal&&!state.district){
      const trigger=fields.querySelector('.place-trigger');
      notice(t('Select a district or choose Other / Not Listed.','请选择区县，或选择「其他 / 未列出」。'),true);
      trigger.setAttribute('aria-invalid','true');trigger.focus();districtMenu.open();
      return false;
    }
    const district=!proposal&&state.district==='other'?state.other.trim():state.district;
    const area=!proposal&&state.area==='other'?state.other.trim():state.area;
    if(!district)return true; // An empty Other selection shares the city alone.
    body.set('shareArea','yes');body.set('district',district);
    if(area)body.set('area',area);
    return true;
  }
  return {state,close,appendTo};
}
