// Node 24, Playwright and Chrome. No request can publish to the public gallery.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const fs=require('node:fs');
const path=require('node:path');

async function main(){
  process.env.ATLAS_LOCAL_COMMUNITY='1';
  const {createCommunityServer}=await import('../server/index.mjs');
  const server=createCommunityServer({database:':memory:'});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port,base=origin+'/cultural-atlas/';
  const live=process.env.ATLAS_LIVE_TRANSLATION==='1',shots=process.env.ATLAS_SHOTS;
  let browser;
  try{
    browser=await chromium.launch({channel:'chrome',headless:true});
    const p=await browser.newPage({viewport:{width:1440,height:940},reducedMotion:'reduce',acceptDownloads:true});
    const errors=[];
    p.on('pageerror',error=>errors.push(error.message));
    await p.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.origin===origin){
        if(!live&&url.searchParams.has('lang'))return route.fulfill({status:503,body:''});
        return route.continue();
      }
      if(live&&url.origin==='https://api.mymemory.translated.net'&&route.request().method()==='GET')return route.continue();
      return route.abort();
    });
    const shot=async name=>{
      if(!shots)return;
      await p.mouse.move(63,34);
      await p.evaluate(()=>document.fonts.ready);
      await p.screenshot({path:path.join(shots,name+'.png'),animations:'disabled'});
    };
    const click=async selector=>p.locator(selector).first().click();
    const scene=id=>p.waitForSelector('#'+id+'.scene--active');
    const book=(state='FRONT_COVER')=>p.waitForSelector('#archive[open][data-book-state="'+state+'"]:not([aria-busy])');
    const language=async (selector,code)=>{
      await click(selector+' [data-language="'+code+'"]');
      await p.waitForSelector(selector+' [data-language="'+code+'"][aria-pressed=true]:enabled');
    };
    const closeBook=()=>p.keyboard.press('Escape');
    const postLanguage=async code=>{
      await click('#community-detail .community-icon:has(img[src*="siu-mai"])');await book();
      await language('#archive',code);await book();
      await closeBook();await p.waitForURL('**/#community/'+id);
      assert.equal(await p.locator('.language-switcher:visible').count(),0);
    };
    const draft=()=>p.evaluate(()=>JSON.parse(sessionStorage.getItem('atlas-pattern-draft')).pattern);
    const patterns=()=>p.evaluate(async()=>(await fetch('./api/community/patterns')).json());
    await p.goto(base+'#map/guangzhou');
    await scene('guangzhou');
    assert.deepEqual(await p.locator('.language-switcher').evaluateAll(nodes=>nodes.map(n=>n.parentElement.id)),['home','corkboard','archive']);
    assert.equal(await p.locator('#archive [data-back],#archive .archive-actions,#archive [data-use-icon],#archive [data-read-book],.back-dock').count(),0);
    assert.deepEqual(await p.locator('[data-back]').evaluateAll(nodes=>nodes.map(n=>n.parentElement.id).sort()),
      ['about','community','guangzhou','icon-library','pattern-creating','pattern-save','world']);
    assert.equal(await p.locator('#corkboard .board-tab--back').getAttribute('data-nav'),'world');
    assert.equal(await p.locator('#choose-icons [data-flow=back]').getAttribute('data-nav'),'library');
    assert.equal(await p.locator('#pattern-preview [data-flow=back]').getAttribute('data-nav'),'choose-icons');
    assert.equal(await p.locator('meta[name=community-api]').getAttribute('content'),'./api/community/');
    await click('[data-filter=food]');
    await click('.map-art [data-item="Siu Mai"]');
    await book();await shot('cover');
    await click('[data-page=cover]');await book('SPREAD_01_02');await shot('spread1');
    await language('#archive','zh');await book('SPREAD_01_02');await shot('spread1zh');
    for(const pages of ['03_04','05_06','07_08']){
      await click('[data-page=next]');await book('SPREAD_'+pages);await shot('spread'+pages+'zh');
    }
    await language('#archive','en');await book('SPREAD_07_08');await shot('spread4');
    assert.match(await p.textContent('.archive-transcript'),/2022/);
    await p.reload();await book();
    await p.mouse.click(15,290);await p.waitForURL('**/#map/guangzhou');
    assert.equal(await p.getAttribute('#guangzhou','data-category'),'food');
    await click('#guangzhou [data-nav=library]');await scene('icon-library');await shot('library');
    await click('[data-icon-archive="siu-mai"]');await book();await closeBook();await p.waitForURL('**/#library');
    await click('#icon-library [data-flow=next]');await scene('choose-icons');
    await click('#choose-icons [data-flow=back]');await scene('icon-library');
    await click('#icon-library [data-flow=next]');await scene('choose-icons');
    await click('[data-icon="siu-mai"]');await shot('chooser');
    assert.equal(await p.getAttribute('[data-icon="siu-mai"]','aria-pressed'),'true');
    await click('[data-icon="har-gow"]');await click('#choose-icons [data-flow=next]');await scene('pattern-preview');
    await click('#pattern-preview [data-flow=back]');await scene('choose-icons');
    assert.equal(await p.getAttribute('[data-icon="siu-mai"]','aria-pressed'),'true');
    await click('#choose-icons [data-flow=next]');await scene('pattern-preview');await shot('preview');
    const a=await draft();
    await click('[data-color-mode=vivid]');
    const c=await draft();
    assert.deepEqual(a.items,c.items);assert.notDeepEqual(a.palette,c.palette);
    await p.setViewportSize({width:390,height:844});await shot('phone-preview');
    await click('[data-flow=redo]');await scene('pattern-preview');
    const d=await draft();
    assert.notDeepEqual(d.items,c.items);
    await click('#pattern-preview [data-flow=next]');await scene('pattern-save');await shot('phone-save');
    await p.setViewportSize({width:1440,height:940});
    await shot('save');
    await click('#pattern-save [data-back]');await scene('pattern-preview');
    assert.deepEqual(d,await draft());
    await click('#pattern-preview [data-flow=next]');await scene('pattern-save');
    const download=p.waitForEvent('download');
    await click('#save-pattern');
    const png=fs.readFileSync(await (await download).path());
    assert.equal(png.readUInt32BE(16),3072);
    await p.waitForSelector('#save-success-layer:not([hidden])');
    assert.deepEqual(d,await draft());assert.equal((await patterns()).items.length,0);
    const original='一笼烧卖，一壶茶。 I love the pattern.';
    await shot('saved');await click('#save-success-layer [data-flow=exit]');
    await p.waitForURL('**/#pattern-save');assert.deepEqual(d,await draft());
    await click('#share-pattern');await shot('share');await p.fill('[name=reflection]',original);
    // Delay a real English response until the reader has switched to Chinese.
    const held=Promise.withResolvers(),release=Promise.withResolvers();
    if(live)await p.route(/patterns\/[a-f0-9-]+\?lang=en$/,async route=>{
      assert.equal(new URL(route.request().url()).origin,origin);
      const response=await route.fetch();
      held.resolve();
      await release.promise;
      await route.fulfill({response});
    },{times:1});
    await click('#community-share button[type=submit]');await click('[data-view-published]');await scene('community');
    await p.waitForSelector('#community-detail[open] .community-reflection');
    const id=p.url().split('/').pop();
    const post=await p.evaluate(async id=>(await fetch('./api/community/patterns/'+id)).json(),id);
    assert.deepEqual(post.iconsUsed,d.selectedIcons);assert.deepEqual(post.patternData.items,d.items);
    assert.deepEqual(post.patternData.palette,d.palette);assert.equal(post.reflection,original);
    const thoughts=()=>p.innerText('.community-reflection');
    if(live){
      await held.promise;
      await postLanguage('zh');
      await p.waitForSelector('.community-reflection[lang=zh-CN] + .community-translation-note');
      const chinese=await thoughts();
      assert.doesNotMatch(chinese,/[a-z]/i);
      const late=p.waitForResponse(res=>res.url().endsWith('?lang=en'));
      release.resolve();await (await late).finished();
      await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
      assert.equal(await thoughts(),chinese);
      await postLanguage('en');
      await p.waitForSelector('.community-reflection[lang=en] + .community-translation-note');
      assert.doesNotMatch(await thoughts(),/\p{Script=Han}/u);
      await click('.community-translation-toggle');assert.equal(await thoughts(),original);
      await click('.community-translation-toggle');
    }else{
      await postLanguage('zh');await postLanguage('en');
      assert.equal(await thoughts(),original);
      assert.equal(await p.locator('.community-translation-note').count(),0);
    }
    await shot('post');assert.equal(await p.locator('.language-switcher:visible').count(),0);
    await click('#community-detail .community-icon:has(img[src*="siu-mai"])');await book();
    await closeBook();await p.waitForURL('**/#community/'+id);
    await click('#community-detail .community-button[data-close]');await p.waitForURL('**/#community');await p.waitForSelector('#community-detail:not([open])',{state:'attached'});
    await p.setViewportSize({width:390,height:844});
    await p.goto(base+'?direct#map/guangzhou/siu-mai');await book();
    await click('[data-page=cover]');await book('SPREAD_01_02');await shot('phone-1');
    await click('[data-page=next]');await p.waitForSelector('#archive[data-leaf=right]');
    await language('#archive','zh');await book('SPREAD_01_02');await shot('phone-zh');
    await closeBook();await p.waitForURL('**/?direct#map/guangzhou');
    assert.equal(await p.getAttribute('html','lang'),'zh-CN');
    await click('#guangzhou [data-nav=corkboard]');await scene('corkboard');
    assert.equal(await p.locator('#corkboard [data-language=zh]').getAttribute('aria-pressed'),'true');
    assert.deepEqual(errors,[]);
    console.log('PASS: map, book, library, mobile controls, PNG, local publishing, '+(live?'live mixed translation':'offline fallback')+', source links and return paths.');
  }finally{
    await browser?.close();server.close();
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
