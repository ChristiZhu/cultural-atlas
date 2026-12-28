import {t,el,header,turn,request,notice,message,errorText,postage} from '/cultural-atlas/social-impact/ui.js';
function login(){
  header('',login,true);
  const title=t('Review Portal','投稿审核');
  turn(title,`<section class="login"><div class="stationery">${postage()}</div>
    <form method="post" action="/review/api/login" id="sign-in">
      <p class="index">${t('Private collection','私密档案')} <span class="dash"></span> ${t('Editor','审核人')}</p>
      <h1>${title}</h1>
      <label>${t('Username','用户名')}<input name="username" required maxlength="80" autocomplete="username" autocapitalize="none" spellcheck="false"></label>
      <label>${t('Password','密码')}<input type="password" name="password" required maxlength="256" autocomplete="current-password"></label>
      ${message}<button class="btn primary" type="submit">${t('Sign in','登录')}</button>
    </form></section>`);
  if(location.search==='?expired')notice(t('Your session ended. Sign in to continue.','登录已过期，请重新登录。'));
  const form=el('#sign-in');
  form.onsubmit=async e=>{
    e.preventDefault();
    const btn=el('#sign-in button');
    btn.disabled=true;notice(t('Signing in…','登录中…'));
    try{
      await request('/review/api/login',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-Atlas-Editor':'1'},
        body:JSON.stringify(Object.fromEntries(new FormData(form)))});
      form.reset();location.replace('/review');
    }catch(error){form.elements.password.value='';notice(errorText(error.code),true);btn.disabled=false;}
  };
}
login();
