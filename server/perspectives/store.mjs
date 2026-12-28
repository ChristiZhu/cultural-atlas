import {sourceOf,englishText} from './english.mjs';
import {suggest,optionsFor,approvedLocation,reviewLocation,resolveSelection} from './locations.mjs';
import {titles,han} from './names.mjs';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID,createHash} from 'node:crypto';
import {mkdirSync,chmodSync,realpathSync,lstatSync} from 'node:fs';
import {dirname,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';

export const root=fileURLToPath(new URL('../../dist/',import.meta.url));
export const defaultDB=()=>resolve(process.env.PERSPECTIVES_DB || resolve(root,'../work/perspectives/review.sqlite'));
export const failure=(status,code)=>Object.assign(new Error(code),{status,code});
export const hash=value=>createHash('sha256').update(value).digest('hex');
export const cityNames={guangzhou:'广州',shanghai:'上海',beijing:'北京',dehong:'德宏',taiyuan:'太原'};
export const normalize=value=>value.normalize('NFKC').trim().toLowerCase().replace(/[\s\p{Pd}]+/gu,'');
const known=new Set(Object.entries(cityNames).flatMap(([key,name])=>[key,name,name+'市',key+'city']).concat(['德宏州','德宏傣族景颇族自治州']));
const contact=value=>value.normalize('NFKC').toLowerCase().trim();
const isEmail=value=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(value);
const failureIf=(condition,code='invalid')=>{if(condition)throw failure(422,code);};

function field(value,max,required=true,privateValue=false) {
  failureIf(typeof value!=='string'||value.length>max||(required&&!value.trim())||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(value));
  // A contact address in a story, caption, place name or public credit could bypass the private column.
  if(!privateValue)failureIf(value.normalize('NFKC').includes('@'),'contactInText');
  return value;
}
function proposed(value){
  const place=field(value,90).trim();
  failureIf(!normalize(place)||known.has(normalize(place)),'existingCity');
  return place;
}
export function storyLanguage(story){
  const han=story.match(/\p{Script=Han}/gu)?.length||0;
  const words=story.match(/\p{Script=Latin}+/gu)?.length||0;
  return han&&han>=words*1.4?'zh':'en';
}
export function validate(fields){
  const city=fields.city;
  failureIf(!Object.hasOwn(cityNames,city)&&city!=='new');
  const proposal=city==='new'?proposed(fields.proposal):'';
  const email=contact(field(fields.email,254,true,true));
  failureIf(!isEmail(email),'email');
  failureIf(!['food','architecture','craft','everyday','other'].includes(fields.category));
  const story=field(fields.story,3000);
  failureIf(fields.shareArea!==undefined&&fields.shareArea!=='yes','area');
  const shared=fields.shareArea==='yes';
  const selection=shared?resolveSelection(city,field(fields.district??'',60,false).trim(),
    field(fields.area??'',80,false).trim()):{district:'',area:''};
  failureIf(!selection,'area');
  const {district,area}=selection;
  failureIf(!['real','nickname','anonymous'].includes(fields.attribution));
  const credit=fields.attribution==='anonymous'?'':field(fields.credit,64).trim();
  const permission=fields.consent==='display-translation-v2';
  failureIf(!permission&&fields.consent!=='yes','consent');
  failureIf(!/^[a-f0-9-]{36}$/.test(fields.requestId||''));
  const name=field(fields.name,100);
  failureIf(!normalize(name));
  return {city,proposal,email,name,credit,attribution:fields.attribution,category:fields.category,
    language:storyLanguage(story),story,relationship:field(fields.relationship,500),
    district,area,consent:permission?fields.consent:'display-v1',
    optIn:permission||fields.translate==='yes'?1:0,
    requestId:fields.requestId};
}

export function openStore(filename=defaultDB()){
  const file=resolve(filename);
  if((file+sep).startsWith(root))throw Error('Choose a private database location outside dist.');
  mkdirSync(dirname(file),{recursive:true,mode:0o700});
  if((realpathSync(dirname(file))+sep).startsWith(root))throw Error('Unsafe database location');
  if(lstatSync(file,{throwIfNoEntry:false})?.isSymbolicLink())throw Error('Choose a regular database file.');
  const db=new DatabaseSync(file,{enableForeignKeyConstraints:true});
  const tables=db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(row=>row.name);
  if(tables.length&&!['entries','admin','photos','contacts'].every(name=>tables.includes(name))){
    db.close();throw Error('Choose a separate empty database for Perspectives.');
  }
  chmodSync(file,0o600);
  db.exec(`PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA secure_delete=ON;
    CREATE TABLE IF NOT EXISTS admin(
      id INTEGER PRIMARY KEY CHECK(id=1),username TEXT NOT NULL,salt BLOB NOT NULL,digest BLOB NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS sessions(digest TEXT PRIMARY KEY,expires INTEGER NOT NULL) STRICT;
    CREATE TABLE IF NOT EXISTS limits(bucket TEXT PRIMARY KEY,count INTEGER NOT NULL,expires INTEGER NOT NULL) STRICT;
    CREATE TABLE IF NOT EXISTS entries(
      id TEXT PRIMARY KEY, request_id TEXT UNIQUE NOT NULL, receipt TEXT NOT NULL, created INTEGER NOT NULL,
      city TEXT NOT NULL,proposal TEXT NOT NULL,original_place TEXT NOT NULL,
      name TEXT NOT NULL,category TEXT NOT NULL,location TEXT NOT NULL,language TEXT NOT NULL,
      story TEXT NOT NULL,relationship TEXT NOT NULL,attribution TEXT NOT NULL,credit TEXT NOT NULL,
      consent TEXT NOT NULL, opt_in INTEGER NOT NULL, translation TEXT NOT NULL DEFAULT '',
      translated_by TEXT NOT NULL DEFAULT '', canonical TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','published','revision','rejected')),
      published INTEGER, note TEXT NOT NULL DEFAULT '',x REAL,y REAL,
      CHECK((x IS NULL AND y IS NULL) OR (x IS NOT NULL AND y IS NOT NULL AND
        x BETWEEN 0 AND 1 AND y BETWEEN 0 AND 1 AND status='published' AND city!='new')),
      CHECK((status='published') = (published IS NOT NULL))
    ) STRICT;
    CREATE INDEX IF NOT EXISTS by_state ON entries(status,published DESC);
    CREATE INDEX IF NOT EXISTS by_city ON entries(city,status);
    CREATE TABLE IF NOT EXISTS contacts(
      id TEXT PRIMARY KEY REFERENCES entries ON DELETE CASCADE,email TEXT NOT NULL,contributor TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS photos(
      id TEXT REFERENCES entries ON DELETE CASCADE,slot INTEGER NOT NULL CHECK(slot BETWEEN 0 AND 2),
      display BLOB NOT NULL, thumb BLOB NOT NULL, PRIMARY KEY(id,slot)
    ) STRICT;
    `);
  // Older free-text locations have no explicit public-sharing decision.
  transaction(()=>{
    const columns=db.prepare('PRAGMA table_info(entries)').all().map(c=>c.name);
    for(const column of ['is_demo','location_public']){
      if(!columns.includes(column))db.exec(`ALTER TABLE entries ADD COLUMN ${column} INTEGER NOT NULL DEFAULT 0 CHECK(${column} IN (0,1))`);
    }
    // Legacy location/location_public described the contributor. Never treat it as
    // object consent, including for previously published markers.
    for(const column of ['name_en','name_zh','relationship_translation','credit_translation','proposal_translation',
      'shared_district','shared_area','suggested','precision','resolution','confirmed',
      'review_state','review_story','review_name','english_display']){
      if(!columns.includes(column))db.exec(`ALTER TABLE entries ADD COLUMN ${column} TEXT NOT NULL DEFAULT ''`);
    }
    for(const column of ['suggested_x','suggested_y']){
      if(!columns.includes(column))db.exec(`ALTER TABLE entries ADD COLUMN ${column} REAL`);
    }
    if(!columns.includes('review_started'))db.exec('ALTER TABLE entries ADD COLUMN review_started INTEGER NOT NULL DEFAULT 0');
    if(!columns.includes('name_en')){
      const seed=db.prepare('UPDATE entries SET name_en=?,name_zh=? WHERE id=?');
      for(const row of db.prepare('SELECT id,name FROM entries').all()){
        const labels=titles(row.name);
        seed.run(labels.name_en,labels.name_zh,row.id);
      }
    }
    if(!columns.includes('review_state')){
      for(const row of db.prepare("SELECT id,story,name_en,translation,language FROM entries WHERE status='pending' AND is_demo=0").all()){
        prepareReview(row.id,row.story,row.name_en,row.language==='zh'?row.translation:'');
      }
    }
    db.exec(`DROP VIEW IF EXISTS gallery;
      CREATE VIEW gallery AS SELECT id,city,proposal,proposal_translation,name,name_en,name_zh,category,language,story,english_display,
        relationship,relationship_translation,attribution,credit,credit_translation,translation,translated_by,published,
        x IS NOT NULL AND shared_district!='' AND confirmed!='' AS featured,
        opt_in=1 OR translation!='' AS can_translate,
        (SELECT count(*) FROM photos p WHERE p.id=e.id) AS total
        FROM entries e WHERE status='published' AND published IS NOT NULL AND is_demo=0;`);
  });
  function transaction(fn){
    db.exec('BEGIN IMMEDIATE');
    try{const value=fn();db.exec('COMMIT');return value;}
    catch(error){db.exec('ROLLBACK');throw error;}
  }
  function rate(bucket,maximum,duration,now){
    db.prepare('DELETE FROM limits WHERE expires<=?').run(now);
    const {count}=db.prepare(`INSERT INTO limits VALUES(?,1,?)
      ON CONFLICT(bucket) DO UPDATE SET count=count+1 RETURNING count`).get(hash(bucket),now+duration);
    if(count>maximum)throw failure(429,'rate');
  }
  function prepareReview(id,story,title,previous=''){
    const original=sourceOf(story)==='en';
    const draft=original?story:englishText(previous)?previous:'';
    const state=!draft||!title?'queued':original?'original':'edited';
    db.prepare('UPDATE entries SET review_state=?,review_story=? WHERE id=?').run(state,draft,id);
  }
  function submit(s,files,now,{demo=false}={}){
    return transaction(()=>{
      const receipt=hash((demo?'demo:':'')+JSON.stringify(s)+files.map(f=>hash(f.display)).join(':'));
      const previous=db.prepare('SELECT id,receipt FROM entries WHERE request_id=?').get(s.requestId);
      if(previous){
        if(previous.receipt!==receipt)throw failure(409,'duplicate');
        return previous.id;
      }
      const id=randomUUID();
      db.prepare(`INSERT INTO entries (id,request_id,receipt,created,city,proposal,original_place,name,category,location,
        language,story,relationship,attribution,credit,consent,opt_in,canonical,is_demo,location_public)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(id,s.requestId,receipt,now,s.city,s.proposal,s.proposal,s.name,
        s.category,'',s.language,s.story,s.relationship,s.attribution,s.credit,s.consent,s.optIn,s.name,Number(demo),0);
      const labels=titles(s.name.trim()),point=s.district?suggest(s.city,s.district,s.area):null;
      const status=!s.district?'private':s.city==='new'?'unsupported':point?'matched':'manual';
      db.prepare(`UPDATE entries SET name_en=?,name_zh=?,shared_district=?,shared_area=?,
        suggested=?,suggested_x=?,suggested_y=?,precision=?,resolution=? WHERE id=?`)
        .run(labels.name_en,labels.name_zh,s.district,s.area,point?.zh||'',point?.x??null,point?.y??null,
          point?'district':'',status,id);
      if(!demo)prepareReview(id,s.story,labels.name_en);
      db.prepare('INSERT INTO contacts VALUES(?,?,?)').run(id,s.email,s.email);
      const insert=db.prepare('INSERT INTO photos VALUES(?,?,?,?)');
      files.forEach(({display,thumb},i)=>insert.run(id,i,display,thumb));
      return id;
    });
  }
  function photo(id,slot,size,privateRead){
    const source=privateRead?'entries':'gallery',column=size==='thumb'?'thumb':'display';
    return db.prepare(`SELECT p.${column} AS bytes FROM photos p JOIN ${source} s ON s.id=p.id WHERE p.id=? AND slot=?`).get(id,slot)?.bytes;
  }
  function find(id){
    const entry=db.prepare(`SELECT e.*, c.email, c.contributor, (SELECT count(*) FROM photos p WHERE p.id=e.id) AS total
      FROM entries e JOIN contacts c USING(id) WHERE e.id=?`).get(id);
    if(!entry)throw failure(404,'missing');
    if(entry.review_state)entry.review_source=sourceOf(entry.story);
    if(!entry.name_en&&entry.status==='pending')entry.name_en=entry.review_name;
    delete entry.review_name;
    delete entry.review_started;
    delete entry.request_id;delete entry.receipt;
    if(!entry.confirmed||entry.is_demo)entry.x=entry.y=null;
    if(entry.shared_district&&!entry.is_demo){
      entry.options=optionsFor(entry.city);
      entry.place_labels=reviewLocation(entry);
      if(entry.shared_area.startsWith('id:'))entry.shared_area=entry.place_labels.area?.zh||'';
    }
    return entry;
  }
  function publicEntry(id){
    const item=db.prepare('SELECT * FROM gallery WHERE id=?').get(id);
    if(!item)return;
    const place=db.prepare('SELECT city,shared_district,shared_area,confirmed FROM entries WHERE id=?').get(id);
    return {...item,...approvedLocation(place)};
  }
  function gallery(){
    return db.prepare(`SELECT id,city,proposal,proposal_translation,name,name_en,name_zh,category FROM gallery ORDER BY published DESC,id DESC`).all();
  }
  function markers(city){
    return db.prepare(`SELECT g.id,g.name,g.name_en,g.name_zh,e.x,e.y,g.category FROM gallery g
      JOIN entries e USING(id) WHERE g.featured AND g.city=? ORDER BY g.published DESC,g.id`).all(city);
  }
  function overview(){
    const items=db.prepare(`SELECT e.id,e.city,e.proposal,e.proposal_translation,e.name,e.name_en,e.name_zh,e.category,e.attribution,e.status,e.created,
      CASE WHEN e.confirmed!='' AND NOT is_demo THEN e.x END AS x,
      CASE WHEN e.confirmed!='' AND NOT is_demo THEN e.y END AS y,
      e.is_demo,e.canonical,c.contributor FROM entries e JOIN contacts c USING(id) ORDER BY e.created DESC,e.rowid DESC`).all();
    const groups=new Map();
    for(const item of items){
      if(item.is_demo||item.city!=='new')continue;
      const key=normalize(item.proposal);
      if(!groups.has(key))groups.set(key,{key,is_demo:item.is_demo,place:item.proposal,objects:new Set(),people:new Set(),entries:0});
      const group=groups.get(key);
      item.placeKey=key;
      group.entries++;
      if(item.status==='published'){
        group.objects.add(normalize(item.canonical));
        group.people.add(contact(item.contributor));
      }
    }
    const cities=[...groups.values()].map(g=>({key:g.key,is_demo:g.is_demo,place:g.place,entries:g.entries,objects:g.objects.size,
      people:g.people.size,ready:!g.is_demo&&g.objects.size>=20&&g.people.size>=10}));
    return {items,cities};
  }
  function change(id,data,now){
    return transaction(()=>{
      const row=find(id);
      if(row.version!==data.version)throw failure(409,'stale');
      switch(data.action){
        case 'retryEnglish':
          failureIf(row.is_demo||row.status!=='pending'||!['failed','unconfigured'].includes(row.review_state),'notEligible');
          db.prepare("UPDATE entries SET review_state='queued' WHERE id=?").run(id);
          break;
        case 'translate':
          failureIf(row.is_demo||row.status!=='published'||!row.opt_in||!!row.translation,'notEligible');
          return row;
        case 'delete':
          db.prepare('DELETE FROM entries WHERE id=?').run(id);return;
        case 'confirmLocation':
        case 'feature':{
          const confirming=data.action==='confirmLocation';
          failureIf(row.is_demo||!row.shared_district||row.city==='new'||'x' in data||'y' in data||
            !(row.status==='published'||confirming&&row.status==='pending'),'notEligible');
          const point=row.options.find(p=>p.zh===(confirming?data.district:row.confirmed));
          failureIf(!point,'position');
          // A correction requires a new explicit feature action if it moves a live marker.
          if(confirming){
            db.prepare(`UPDATE entries SET confirmed=?,precision='district',
              x=CASE WHEN confirmed=? THEN x END,y=CASE WHEN confirmed=? THEN y END WHERE id=?`)
              .run(point.zh,point.zh,point.zh,id);
          }else db.prepare('UPDATE entries SET x=?,y=? WHERE id=?').run(point.x,point.y,id);
          break;
        }
        case 'unfeature':
          failureIf(row.x===null,'notEligible');
          db.prepare('UPDATE entries SET x=NULL,y=NULL WHERE id=?').run(id);
          break;
        case 'pending':
        case 'revision':
        case 'reject':{
          const status=data.action==='reject'?'rejected':data.action;
          if(row.review_state==='processing')db.prepare("UPDATE entries SET review_state='queued',review_started=0 WHERE id=?").run(id);
          const note=field(data.note||'',800,status==='revision',true);
          db.prepare('UPDATE entries SET status=?,note=?,published=NULL,x=NULL,y=NULL WHERE id=?').run(status,note,id);
          break;
        }
        case 'publish':
        case 'save':{
          const publishing=data.action==='publish';
          if(publishing)failureIf(row.is_demo||row.status!=='pending','notEligible');
          const en=field(data.name_en??row.name_en,100,false).trim();
          const zh=field(data.name_zh??row.name_zh,100,false).trim();
          failureIf(han(en)||(zh&&!han(zh))||(publishing||row.status==='published'&&!row.is_demo)&&(!en||!zh),'titles');
          const connection=field(data.relationship_translation??row.relationship_translation,1000,false).trim();
          const signature=row.attribution==='anonymous'?'':field(data.credit_translation??row.credit_translation,80,false).trim();
          const place=row.city==='new'?field(data.proposal_translation??row.proposal_translation,90,false).trim():'';
          db.prepare(`UPDATE entries SET name_en=?,name_zh=?,relationship_translation=?,credit_translation=?,proposal_translation=? WHERE id=?`)
            .run(en,zh,connection,signature,place,id);
          const canonical=field(data.canonical??row.canonical,100).trim();
          const contributor=contact(field(data.contributor??row.contributor,254,true,true));
          failureIf(!normalize(canonical)||!isEmail(contributor),'identity');
          const proposal=row.city==='new'?proposed(data.proposal??row.proposal):'';
          let translation=field(data.translation??row.translation,6000,false);
          let provenance=translation===row.translation?row.translated_by:translation?'editor':'';
          if(row.review_state){
            const live=publishing||row.status==='published';
            // Publication approves the exact English text returned by the editor,
            // never a draft that finished in the background after opening the form.
            const submitted=data.review_story??(row.language==='zh'?data.translation:undefined);
            const draft=field(submitted??row.review_story,6000,false);
            const original=row.review_source==='en'&&draft===row.story;
            if(live)failureIf((publishing&&!original&&submitted===undefined)||!original&&!englishText(draft),'english');
            const correctedTitle=en&&en!==row.name_en&&['failed','unconfigured'].includes(row.review_state);
            if(draft!==row.review_story||correctedTitle&&draft){
              failureIf(!original&&!englishText(draft),'english');
              db.prepare('UPDATE entries SET review_story=?,review_state=?,review_started=0 WHERE id=?')
                .run(draft,original?'original':'edited',id);
            }
            if(row.language==='zh'){
              translation=live?draft:row.translation;
              provenance=live?(draft===row.review_story&&row.review_state==='ready'?'machine':'editor'):row.translated_by;
            }else if(live){
              db.prepare('UPDATE entries SET english_display=? WHERE id=?').run(original?'':draft,id);
            }
          }
          db.prepare('UPDATE contacts SET contributor=? WHERE id=?').run(contributor,id);
          db.prepare('UPDATE entries SET canonical=?,proposal=?,translation=?,translated_by=? WHERE id=?')
            .run(canonical,proposal,translation,provenance,id);
          if(data.action==='publish')db.prepare("UPDATE entries SET status='published',published=? WHERE id=?").run(now,id);
          break;
        }
        default:throw failure(422,'invalid');
      }
      db.prepare('UPDATE entries SET version=version+1 WHERE id=?').run(id);
      return find(id);
    });
  }
  function setTranslation(id,version,value){
    field(value,6000);
    db.prepare(`UPDATE entries SET translation=?,translated_by='machine',version=version+1
      WHERE id=? AND version=? AND is_demo=0 AND opt_in=1 AND status='published' AND translation=''`).run(value,id,version);
  }
  function removeDemos(){
    return transaction(()=>db.prepare('DELETE FROM entries WHERE is_demo=1').run().changes);
  }
  return {db,transaction,rate,submit,removeDemos,photo,find,publicEntry,gallery,markers,overview,change,setTranslation};
}
