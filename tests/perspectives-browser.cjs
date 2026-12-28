// Run from the repository root with Playwright and Chrome. No external requests or live data.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {mkdtempSync,rmSync,mkdirSync}=require('node:fs'),path=require('node:path');
const {tmpdir}=require('node:os'),{randomUUID}=require('node:crypto'),{once}=require('node:events');
async function run(){
  const {createPerspectiveServer}=await import('../server/perspectives/index.mjs');
  const {openStore}=await import('../server/perspectives/store.mjs');
  const {configure}=await import('../server/perspectives/auth.mjs');
  const dir=mkdtempSync(path.join(tmpdir(),'atlas-review-')),database=path.join(dir,'editor.sqlite');
  const port=Number(process.env.TEST_PORT)||Math.floor(Math.random()*18000)+28000;
  const origin='http://127.0.0.1:'+port,base=origin+'/cultural-atlas/',impact=base+'social-impact/';
  const username=randomUUID(),password=randomUUID(),store=openStore(database);
  await configure(store,username,password);store.db.close();
  const server=createPerspectiveServer({database,origin}),shots=process.env.ATLAS_SHOTS;
  if(shots)mkdirSync(shots,{recursive:true});
  server.listen(port,'127.0.0.1');await once(server,'listening');
  let browser;
  try{
    browser=await chromium.launch({channel:'chrome',headless:true});
    const desktop={width:1390,height:930},phone={width:390,height:844};
    const visitor=await browser.newPage({viewport:desktop,reducedMotion:'reduce'}),editor=await browser.newPage({viewport:desktop,reducedMotion:'reduce'});
    const errors=[],seen=[];
    for(const p of [visitor,editor]){
      p.setDefaultTimeout(9500);
      await p.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
      p.on('pageerror',err=>{console.error('Browser:',err.message);errors.push(err.message)});
      p.on('console',m=>{if(m.type()==='error'&&m.text().includes('Security Policy'))errors.push(m.text())});
    }
    visitor.on('response',async r=>{
      if(r.url().includes('/api/perspectives/')&&r.headers()['content-type']?.includes('json'))seen.push(await r.text().catch(()=>''));
    });
    const snap=async(p,name,fullPage=false)=>{
      await p.evaluate(()=>document.fonts.ready);
      await p.waitForTimeout(200);
      const layout=await p.evaluate(()=>({width:document.documentElement.scrollWidth,viewport:innerWidth}));
      assert(layout.width<=layout.viewport+1,name+' overflow '+JSON.stringify(layout));
      if(shots)await p.screenshot({path:path.join(shots,name+'.png'),fullPage,animations:'disabled'});
    };
    const both=async(p,name,full=false)=>{
      await snap(p,name,full);await p.setViewportSize(phone);await snap(p,name+'-mobile',true);await p.setViewportSize(desktop);
    };
    await visitor.addInitScript(()=>{
      for(const method of ['getCurrentPosition','watchPosition'])navigator.geolocation[method]=()=>{
        sessionStorage.setItem('unexpected-location','yes');throw Error('Unexpected location request');
      };
    });
    const wait=(p,s)=>p.waitForSelector(s);
    const ed=s=>editor.locator(s).first(),go=s=>visitor.locator(s).first();
    let last;
    async function submit(propose=false){
      const form=go('#contribute');
      await form.waitFor();await go('[name=category]').selectOption(propose?'craft':'food');
      if(propose)await go('[name=proposal]').fill('南京');
      else await go('[name=city]').selectOption('guangzhou');
      await go('[name=name]').fill(propose?'草编':'Cantonese Siu Mai');
      assert.equal(await visitor.locator('[name=location],[name=language],[name=translate]').count(),0);
      assert.equal(await visitor.locator('#detect,#detected-city').count(),0);
      assert.equal(await go('[name=district]').isVisible(),false);
      assert.equal(await go('[value=private]').isChecked(),true);
      assert.equal(await go('[name=city]').inputValue(),propose?'new':'guangzhou');
      await go('[name=privacy][value=public]').check();
      if(propose){
        await go('[name=district]').fill('Xuanwu District');
        await go('[name=area]').fill('Xuanwu Lake');
        await go('[name=privacy][value=private]').check();
      }else{
        assert.equal(await visitor.locator('#object-area').count(),0);
        await go('#object-district').click();
        await go('.district-selector [type=search]').fill('天河');
        await go('[role=option]:text("Tianhe District")').click();
        await go('#object-area').click();
        await go('.area-selector [type=search]').fill('Zhujiang');
        await go('[role=option]:text("Zhujiang New Town")').click();
      }
      await go('[name=story]').fill(propose?'每次外婆带我到街市，都会拿上自己编的草篮。小小的篮子里，装着我们一家的晚饭。':'My grandmother always asked for the table by the window. As the bamboo lid lifted, she would slide the first dumpling onto my plate. I still remember the warm steam on my glasses.');
      await go('[name=relationship]').fill(propose?'我在这里长大。':'I grew up across the street from this tea house.');
      await go('[name=email]').fill('visitor@example.test');
      if(!propose){
        await go('[name=attribution]').selectOption('nickname');
        await go('[name=credit]').fill('Lin');
      }
      const files=propose?['field-books/xuhang/reference-1.jpg']:['siu-mai/steamer-web.jpg','siu-mai/three-web.jpg'];
      await go('[name=photos]').setInputFiles(files.map(s=>'design-sources/archives/'+s));
      await go('[name=consent]').check();
      assert.equal(await go('[name=consent]').inputValue(),'display-translation-v2');
      await visitor.evaluate(()=>window.scrollTo(0,0));
      if(!propose){
        await both(visitor,'form',true);
        for(const code of ['zh','en']){
          await go('[data-lang='+code+']').click();
          assert.equal(await go('#object-district').textContent(),code==='zh'?'天河区':'Tianhe District');
          assert.equal(await go('#object-area').textContent(),code==='zh'?'珠江新城':'Zhujiang New Town');
          assert.equal(await go('[name=photos]').evaluate(input=>input.files.length),2);
          assert.equal(await go('[name=credit]').inputValue(),'Lin');
          assert.equal(await go('[value=public]').isChecked(),true);
          assert.equal(await go('[name=email]').inputValue(),'visitor@example.test');
        }
      }else await snap(visitor,'proposal-zh',true);
      const uploading=visitor.waitForResponse(r=>r.url().endsWith('/submit'));
      await form.locator('[type=submit]').click();const resp=await uploading;
      const body=resp.request().postDataBuffer().toString('latin1');
      assert.doesNotMatch(body,/31\.23215|121\.45678|name="(?:privacy|language|location|translate)"/);
      assert.equal(body.includes('name="area"'),!propose);
      assert.equal(body.includes('name="district"'),!propose);
      assert.equal(body.includes('gz-zjnt'),!propose);
      assert.equal(body.includes('440106'),!propose);
      assert.doesNotMatch(body,/Xuanwu/);
      assert.equal(resp.status(),201,await resp.text());await visitor.waitForURL('**/#received');
      console.log('PASS: submitted form',propose?'Chinese':'English');
    }
    try{
      for(const [route,selector] of [['corkboard','.board-tab--voices'],['map/guangzhou','.nav-voices']]){
        await visitor.goto('about:blank');await visitor.goto(base+'#'+route);await wait(visitor,selector);
        await wait(visitor,'.scene--active '+selector);
        assert.equal(await visitor.locator('.scene--active [data-voices]').count(),1);
        await go(selector).click();await wait(visitor,'.hero');
        assert.equal(await go('h1').textContent(),'Community Voices');
        await go('#voices-back').click();await visitor.waitForURL(base+'#'+route);await wait(visitor,'.scene--active '+selector);
      }
      const districts=require('../server/perspectives/districts.json');
      const {cities}=await import('../dist/scripts/city-data.js');
      let checked=0;
      for(const [city,districtList] of Object.entries(districts)){
        const ok=await visitor.evaluate(async({url,bounds,options})=>{
          const xml=await (await fetch(url)).text();
          const doc=new DOMParser().parseFromString(xml,'image/svg+xml');
          const context=document.createElement('canvas').getContext('2d');
          return options.every(d=>{
            const group=doc.getElementById(d.source);
            const point=new DOMPoint(bounds.x+d.x*bounds.width,bounds.y+d.y*bounds.height);
            return (group.matches('path')?[group]:[...group.querySelectorAll('path')]).some(p=>context.isPointInPath(new Path2D(p.getAttribute('d')),point.x,point.y));
          });
        },{url:base+cities[city].mapAsset.slice(2),bounds:cities[city].geography,options:districtList});
        assert(ok,city+' representative points');
        checked+=districtList.length;
      }
      assert.equal(checked,58);
      await visitor.goto(base+'#about');await wait(visitor,'#about.scene--active');await snap(visitor,'about');
      await go('.impact-invitation').click();await wait(visitor,'.hero');
      await both(visitor,'impact');
      for(const code of ['zh','en']){
        await go('[data-lang='+code+']').click();
        for(const [width,height] of [[1280,720],[1366,768],[1440,900]]){
          await visitor.setViewportSize({width,height});
          await visitor.evaluate(()=>document.fonts.ready);
          assert(await visitor.evaluate(()=>document.documentElement.scrollHeight<=innerHeight&&
            document.querySelector('.endnote').getBoundingClientRect().bottom<=innerHeight));
        }
      }
      await visitor.setViewportSize(desktop);
      await go('.paths a').click();await submit();
      await visitor.goto(impact+'#gallery');await wait(visitor,'.gallery .empty');
      await editor.goto(origin+'/review');await wait(editor,'#sign-in');assert(editor.url().endsWith('/review/login'));
      await both(editor,'login');
      await ed('[name=username]').fill(username);await ed('[name=password]').fill(password);
      await ed('#sign-in button').click();await wait(editor,'.row');
      await both(editor,'queue');await ed('.row').click();await wait(editor,'.review');
      await both(editor,'review',true);
      assert((await ed('.private').textContent()).includes('visitor@example.test'));
      await ed('[data-slot="1"]').click();await ed('#expand').click();await wait(editor,'#viewer[open]');await ed('#close-viewer').click();
      last=editor.url().split('/').at(-1);
      assert.equal((await visitor.request.get(origin+'/review/api/entries/'+last)).status(),401);
      assert.equal((await visitor.request.get(origin+'/api/perspectives/gallery/'+last+'/0/display')).status(),404);
      await ed('[name=name_zh]').fill('广式烧卖');
      await ed('[name=translation]').fill('外婆总是要靠窗的那一桌。竹盖一揭开，她就把第一只烧卖夹到我的盘子里。我还记得眼镜上那层暖暖的雾气。');
      assert.match(await ed('.confirmation').textContent(),/Tianhe District/);
      assert.deepEqual(await editor.locator('.submitted-place dd').allTextContents(),['Guangzhou','Tianhe District','Zhujiang New Town']);
      await ed('#adjust').click();await ed('#district').selectOption('海珠区');
      assert.match(await ed('.confirmation').textContent(),/Haizhu District/);
      await ed('#district').selectOption('天河区');
      await ed('[data-action=confirmLocation]').click();await wait(editor,'.confirmation:text("Confirmed")');
      assert.equal(await ed('[name=name_zh]').inputValue(),'广式烧卖');
      await ed('[data-action=publish]').click();await ed('#confirm [value=yes]').click();await wait(editor,'[data-action=feature]');
      await visitor.reload();await wait(visitor,'.perspective');await both(visitor,'gallery');
      assert.equal(await visitor.locator('.perspective p,.perspective small').count(),0);
      await visitor.emulateMedia({reducedMotion:'no-preference'});
      await go('.perspective').click();await wait(visitor,'.reading');
      const direction=()=>visitor.evaluate(()=>document.querySelector('.turning')?.getAnimations()[0]?.effect.getTiming().direction);
      assert.equal(await direction(),'normal');
      await visitor.waitForSelector('.turning',{state:'detached'});
      assert.equal(await visitor.locator('.subhead').count(),0);
      await go('.close-story').click();await wait(visitor,'.gallery');
      assert.equal(await direction(),'reverse');
      await visitor.waitForSelector('.turning',{state:'detached'});
      assert.equal(await visitor.locator('.perspective:focus').count(),1);
      await visitor.emulateMedia({reducedMotion:'reduce'});
      await go('.perspective').press('Enter');await wait(visitor,'.story-text');
      assert.equal(await visitor.locator('#translate,.turning,.fading-grid').count(),0);
      assert((await go('.signature').textContent()).includes('Tianhe District'));
      const story=await go('.story-text').textContent();
      await go('[data-lang=zh]').click();await wait(visitor,'#original');
      assert.match(await go('.story-text').textContent(),/外婆/);
      await go('#original').click();assert.equal(await go('.story-text').textContent(),story);
      await go('#translate').click();assert.match(await go('.story-text').textContent(),/外婆/);
      await go('[data-lang=en]').click();await wait(visitor,'.story-text[lang=en]');
      assert(!(await go('body').textContent()).includes('visitor@example.test'));
      await both(visitor,'detail',true);
      await visitor.goto(base+'#map/guangzhou');await wait(visitor,'#guangzhou.scene--active');
      assert.equal(await visitor.locator('[data-kind]').count(),0);
      assert.equal(await visitor.locator('.map-art [data-item]').count(),6);
      await snap(editor,'pin-editor',true);
      await ed('[data-action=feature]').click();await wait(editor,'[data-action=unfeature]');
      await visitor.goto(base+'#world');await wait(visitor,'#world.scene--active .world-pin');
      assert.equal(await visitor.locator('#world [data-voices],#world [data-perspectives],#world .voice-pin,.voice-key').count(),0);
      await visitor.goto(base+'#map/guangzhou');await wait(visitor,'[data-perspectives]>g');
      assert.equal(await visitor.locator('[data-perspectives] .voice-halo,[data-perspectives] .voice-leader,[data-perspectives] [stroke-dasharray]').count(),0);
      const marker=await visitor.evaluate(()=>{
        const find=s=>document.querySelector('.map-world '+s);
        const body=find('.voice-seal'),letter=find('.voice-letter');
        const colors=[getComputedStyle(body).fill,getComputedStyle(body).stroke,
          getComputedStyle(letter).fill,getComputedStyle(letter).stroke,getComputedStyle(find('.voice-flap')).stroke];
        const box=body.getBoundingClientRect(),envelope=letter.getBoundingClientRect();
        const point=y=>new DOMPoint(0,y).matrixTransform(body.getScreenCTM());
        const tip=point(1),center=point(-25);
        return {colors,outline:body.getAttribute('d'),
          pointsDown:Math.abs(tip.y-box.bottom)<.05&&Math.abs(tip.x-box.left-box.width/2)<.05,
          centered:Math.abs(center.x-envelope.left-envelope.width/2)<.05&&
            Math.abs(center.y-envelope.top-envelope.height/2)<.05&&envelope.width<box.width/2};
      });
      const blue='rgb(24, 89, 146)';
      assert.deepEqual(marker.colors,['rgb(200, 229, 249)',blue,'rgb(247, 202, 218)',blue,blue]);
      assert.equal(marker.outline,'M-19-25a19 19 0 1 1 38 0Q19-13 0 1Q-19-13-19-25Z');
      assert(marker.pointsDown&&marker.centered,'Pin points down and the small letter is centered in the circular head');
      await snap(visitor,'map');
      await visitor.setViewportSize(phone);
      await visitor.waitForTimeout(170);
      const reachable=await visitor.evaluate(()=>[...document.querySelectorAll('.map-world .map-item,.map-world .voice-pin')].every(node=>{
        const {x,y,width,height}=node.getBoundingClientRect();
        return node.contains(document.elementFromPoint(x+width/2,y+height/2));
      }));
      assert(reachable,'Original objects and the new marker remain clickable');
      await visitor.setViewportSize(desktop);
      await go('[data-filter=architecture]').click();assert.equal(await go('[data-kind]').isVisible(),false);
      await go('[data-filter=architecture]').click();
      const pin=go('[data-perspectives]>g'),mapURL=visitor.url();
      await pin.hover();await wait(visitor,'.voice-tip');
      await pin.click();await wait(visitor,'.voice-expand');
      assert.equal(visitor.url(),mapURL);
      assert.equal(await pin.getAttribute('aria-expanded'),'true');
      assert.equal(await pin.evaluate(p=>getComputedStyle(p).outlineStyle),'none');
      assert(!(await go('.voice-popup').textContent()).includes('visitor@example.test'));
      await visitor.keyboard.press('Escape');
      assert.equal(await visitor.locator('.voice-popup').count(),0);
      await pin.press('Enter');await wait(visitor,'.voice-expand');
      const transform=()=>go('.map-world').getAttribute('transform');
      const before=await transform();
      await go('.voice-expand').click();await wait(visitor,'.voice-reader[open]');
      assert.equal(visitor.url(),mapURL);
      await visitor.keyboard.press('Escape');await visitor.waitForSelector('.voice-reader',{state:'detached'});
      assert.equal(await transform(),before);
      assert.equal(await pin.getAttribute('aria-expanded'),'true');
      await go('.voice-expand').click();await go('.voice-more').click();await wait(visitor,'.gallery');
      assert.equal(await go('#place').inputValue(),'guangzhou');
      assert(visitor.url().includes(last));
      await ed('[data-action=unfeature]').click();await wait(editor,'[data-action=feature]');
      await go('#voices-back').click();await wait(visitor,'#guangzhou.scene--active');await visitor.waitForTimeout(500);
      assert.equal(await visitor.locator('[data-kind]').count(),0);
      await go('.map-art [data-item="Siu Mai"]').click();await wait(visitor,'#archive[open][data-book-state="FRONT_COVER"]:not([aria-busy])');
      await snap(visitor,'archive');await go('[data-page=cover]').click();await wait(visitor,'#archive[data-book-state="SPREAD_01_02"]:not([aria-busy])');await snap(visitor,'spread');
      await visitor.goto(impact+'#gallery');await wait(visitor,'.perspective');await go('[data-lang=zh]').click();
      await wait(visitor,'html[lang=zh-CN]');await go('a[href="#submit"]').click();await wait(visitor,'#contribute');
      await visitor.setViewportSize(phone);await go('a[href="#propose"]').click();await wait(visitor,'[name=proposal]');await submit(true);
      await ed('nav a').click();await wait(editor,'.row');await ed('[data-lang=zh]').click();await wait(editor,'.row');
      await ed('[data-filter=new]').click();await wait(editor,'.pilot');
      await ed('.row').click();await wait(editor,'.matching');await snap(editor,'review-zh',true);
      await ed('[name=review_story]').fill('Grandmother brought her own woven basket to the market. It held dinner for the whole family.');
      await ed('[name=name_en]').fill('Straw Weaving');
      await ed('[name=proposal_translation]').fill('Nanjing');
      await ed('[data-action=publish]').click();await ed('[value=yes]').click();
      await wait(editor,'[data-action=pending]');
      assert.equal(await editor.locator('#choose-pin').count(),0);
      await ed('nav a').click();await wait(editor,'.pilot');await snap(editor,'progress-zh',true);
      assert.equal(await ed('progress').getAttribute('value'),'1');
      await visitor.goto(impact+'#gallery');await wait(visitor,'.perspective');await visitor.waitForFunction(()=>document.querySelectorAll('.perspective').length===2);
      await snap(visitor,'gallery-zh-mobile',true);await go('#category').selectOption('craft');assert.equal(await visitor.locator('.perspective').count(),1);
      await go('.perspective').click();await wait(visitor,'.reading');
      assert.equal((await go('.signature').textContent()).trim(),'匿名');
      assert.equal(await visitor.locator('#translate').count(),0);
      await visitor.keyboard.press('Escape');await wait(visitor,'.gallery');
      assert.equal(await go('#category').inputValue(),'craft');
      assert.equal(await visitor.locator('.perspective:focus').count(),1);
      await ed('.row').click();
      async function confirmButton(action){
        await ed('[data-action='+action+']').click();
        if(action==='revision')await ed('#confirm textarea').fill('请补充一张物件的照片。');
        await ed('#confirm [value=yes]').click();
      }
      await confirmButton('pending');await wait(editor,'[data-action=revision]');
      await confirmButton('revision');await wait(editor,'.private .link');
      assert.match(await ed('.private .link').getAttribute('href'),/^mailto:/);
      await confirmButton('pending');await wait(editor,'[data-action=reject]');
      await confirmButton('reject');await wait(editor,'.badge.rejected');
      await confirmButton('delete');await wait(editor,'.desk');
      assert.equal(await editor.locator('.pilot').count(),0);
      await ed('#logout').click();await wait(editor,'#sign-in');
      assert.equal((await editor.request.get(origin+'/review/api/entries')).status(),401);
      assert(!seen.join('').includes('visitor@example.test'));
      assert.equal(await visitor.evaluate(()=>sessionStorage.getItem('unexpected-location')),null);
      assert.deepEqual(errors,[]);
      console.log('PASS: anonymous access denied, review, captions, translation, public display, map preview, feature and remove, archive, Chinese anonymous proposal, progress, logout, mobile layouts');
    }catch(e){
      for(const [p,n] of [[visitor,'visitor'],[editor,'editor']]){
        console.log(n,p.url(),(await p.locator('#notice').allTextContents()).join(' ').slice(0,150));
        if(shots)await p.screenshot({path:path.join(shots,n+'-error.png'),mask:[p.locator('input')]}).catch(()=>{});
      }
      throw e;
    }
  }finally{
    if(browser)await browser.close();
    await new Promise(ok=>server.close(ok));rmSync(dir,{recursive:true,force:true});
  }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
