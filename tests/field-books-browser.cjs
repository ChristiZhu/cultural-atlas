// Chrome, reduced motion and an in-memory gallery. No traffic leaves the loopback server.
const {chromium}=require('playwright'),fs=require('node:fs'),{once}=require('node:events'),assert=require('node:assert/strict');
(async()=>{
 process.env.ATLAS_LOCAL_COMMUNITY='1';
 const {createCommunityServer}=await import('../server/index.mjs');
 const {fieldBooks}=await import('../dist/scripts/field-books.js');
 const {culturalIcons}=await import('../dist/scripts/library-state.js');
 const {archiveForIcon}=await import('../dist/scripts/archive-entries.js');
 const server=createCommunityServer({database:':memory:'}).listen(0,'127.0.0.1');
 await once(server,'listening');
 const origin='http://127.0.0.1:'+server.address().port,base=origin+'/cultural-atlas/';
 let browser,p;
 const shots=process.env.ATLAS_SHOTS;
 if(shots)fs.mkdirSync(shots,{recursive:true});
 const shot=async name=>{if(shots)await p.screenshot({path:shots+'/'+name+'.png'})};
 try{
  browser=await chromium.launch({channel:'chrome',headless:true});
  p=await browser.newPage({reducedMotion:'reduce',viewport:{width:1512,height:982}});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  const click=s=>p.locator(s).first().click({timeout:12000});
  const active=k=>p.waitForSelector('#'+k+'.scene--active');
  const close=async()=>{await p.keyboard.press('Escape');await p.waitForURL('**/#library')};
  const book=id=>p.waitForSelector('#archive[open][data-archive="'+id+'"]:not([aria-busy])');
  await p.goto(base+'#library');await active('icon-library');
  await shot('all');
  for(const city of ['guangzhou','shanghai','taiyuan','beijing','dehong','all']){
   await click('#icon-library .city-button[data-city='+city+']');
   const expected=culturalIcons.filter(i=>city==='all'||i.city===city);
   assert.equal(await p.locator('[data-icon-archive]:visible').count(),expected.length);
   const wrong=await p.locator('[data-icon-archive]:visible').evaluateAll(buttons=>buttons.filter(btn=>{
     const card=document.querySelector('[data-library-icon="'+btn.dataset.iconArchive+'"]');
     const a=card.getBoundingClientRect(),b=btn.getBoundingClientRect();
     return !(a.x>=b.x-.5 && a.y>=b.y-.5 && a.right<=b.right+.5 && a.bottom<=b.bottom+.5 && document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)===btn);
   }).map(b=>b.dataset.iconArchive));
   assert.deepEqual(wrong,[],city+' icon / archive hit areas');
   if(city!=='all')await shot(city);
  }
  for(const icon of culturalIcons){
   const id=archiveForIcon(icon);
   await click('[data-icon-archive="'+icon.id+'"]');await book(id);
   assert.equal(new URL(p.url()).hash,'#library/'+id);await close();
  }
  console.log('PASS: all 41 library links and 6 tab layouts.');
  await click('#icon-library [data-flow=next]');await active('choose-icons');await shot('choose');
  for(const [i,entry]of fieldBooks.entries()){
   if(i===fieldBooks.length-1)await p.setViewportSize({width:390,height:844});
   const target='[data-icon="'+entry.id+'"]';
   await click(target);await click('#choose-icons [data-flow=next]');await active('pattern-preview');
   const draft=()=>p.evaluate(()=>JSON.parse(sessionStorage.getItem('atlas-pattern-draft')).pattern);
   const initial=await draft();
   assert.deepEqual(initial.selectedIcons,[entry.id]);
   assert(initial.quality.valid);
   await click('[data-color-mode=authentic]');
   const current=await draft();
   assert.deepEqual(current.items,initial.items);
   assert.equal(current.palette.mode,'authentic');
   assert(await p.locator('#pattern-preview .generated-pattern use').count()>0);
   await shot('pattern-'+entry.id);
   await click('#pattern-preview [data-flow=back]');await active('choose-icons');await click(target);
  }
  await p.setViewportSize({width:1512,height:982});
  for(const key of ['guangzhou-jade','jiele','xuhang'])await click('[data-icon="'+key+'"]');
  await click('#choose-icons [data-flow=next]');await active('pattern-preview');await shot('mixed');
  await click('#pattern-preview [data-flow=next]');await active('pattern-save');
  const download=p.waitForEvent('download');await click('#save-pattern');
  const file=fs.readFileSync(await(await download).path());assert.equal(file.readUInt32BE(16),3072);
  await click('#save-success-layer [data-flow=exit]');await p.waitForURL('**/#pattern-save');
  await click('#share-pattern');await p.fill('[name=reflection]','Local check');
  await click('#community-share button[type=submit]');await click('[data-view-published]');
  await active('community');await p.waitForSelector('#community-detail .community-icon');
  assert.equal(await p.locator('#community-detail .community-icon').count(),3);
  await click('#community-detail .community-icon:has(img[src*="jiele"])');await book('jiele');
  await p.keyboard.press('Escape');await p.waitForSelector('#community-detail[open] .community-icon');
  await click('#community-detail .community-button[data-close]');
  assert.deepEqual(errors,[]);
  console.log('PASS: 17 single-source previews, recolours, mixed PNG, private post, source archive and return. No public writes.');
 }catch(error){if(p){console.error(p.url());await shot('error')}throw error}
 finally{await browser?.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
