// Translate in the authenticated browser. Never pass a pending story to a public translation service.
async function followTranslation(row,interactive=false){
  if(row.status!=='pending'||!['unconfigured','failed'].includes(row.review_state))return;
  const status=el('#english-status'),form=el('#editor');
  const unavailable=()=>{
    if(!form.isConnected)return;
    status.textContent=t('Automatic translation is unavailable on this device. Enter the English text here.','当前设备不支持自动翻译，请在此填写英文稿。');
    if('Translator' in window){
      const button=document.createElement('button');
      button.type='button';button.className='link';
      button.textContent=t('Translate on this device','在此设备翻译');
      button.onclick=()=>followTranslation(row,true);status.append(' ',button);
    }
  };
  if(!('Translator' in window))return unavailable();
  let model;
  try{
    const languages={sourceLanguage:'zh',targetLanguage:'en'};
    if(!interactive&&await Translator.availability(languages)!=='available')return unavailable();
    status.textContent=t('Preparing English on this device…','正在本机准备英文稿…');
    model=await Translator.create(languages);
    const input=form.elements.review_story;
    for(const [el,original] of [[input,row.story],[form.elements.name_en,row.name]]){
      if(!form.isConnected||el.value)continue;
      const text=await model.translate(original);
      if(!el.value&&form.isConnected)el.value=text;
    }
    if(form.isConnected)status.textContent=reviewStatus({...row,review_state:'ready'});
  }catch{unavailable()}finally{model?.destroy()}
}
