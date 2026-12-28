import {randomBytes,scrypt,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {hash,failure} from './store.mjs';

const derive=promisify(scrypt);
const key=(password,salt)=>derive(password,salt,64,{N:131072,r:8,p:1,maxmem:192*1024*1024});
const sessionLength=8*60*60*1000;
export async function configure(store,username,password){
  if(!username?.trim()||username.length>80||username!==username.trim()||/[\p{C}]/u.test(username))
    throw Error('Enter a username of up to 80 characters.');
  if(typeof password!=='string'||password.length<15||password.length>256||!password.trim()||password===username)
    throw Error('Choose a unique password of 15–256 characters.');
  const salt=randomBytes(32),digest=await key(password,salt);
  store.transaction(()=>{
    store.db.prepare('INSERT OR REPLACE INTO admin VALUES(1,?,?,?)').run(username,salt,digest);
    store.db.exec('DELETE FROM sessions; DELETE FROM limits;');
  });
}

export function auth(store,secure){
  const name=secure?'__Host-atlas-editor':'atlas-editor-local';
  const cookie=(token,seconds)=>name+'='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+seconds+(secure?'; Secure':'');
  const session=req=>{
    const token=(req.headers.cookie||'').split(/;\s*/).find(v=>v.startsWith(name+'='))?.slice(name.length+1);
    return /^[a-f0-9]{64}$/.test(token)?hash(token):'';
  };
  const {db}=store;
  let checking=false;
  async function login(data,ip,now){
    const admin=db.prepare('SELECT * FROM admin WHERE id=1').get();
    if(!admin)throw failure(503,'setup');
    store.rate('signin:'+ip,6,15*60*1000,now);
    store.rate('signin:all',40,15*60*1000,now);
    if(checking)throw failure(429,'rate');
    if(typeof data.password!=='string'||data.password.length>256||typeof data.username!=='string')throw failure(401,'login');
    checking=true;
    try{
      const digest=await key(data.password,admin.salt);
      if(!timingSafeEqual(admin.digest,digest)||data.username!==admin.username)throw failure(401,'login');
      const token=randomBytes(32).toString('hex');
      store.transaction(()=>{
        if(!db.prepare('SELECT 1 FROM admin WHERE id=1 AND digest=?').get(admin.digest))throw failure(401,'login');
        db.prepare('DELETE FROM sessions WHERE expires<=?').run(now);
        db.prepare('DELETE FROM limits WHERE bucket=?').run(hash('signin:'+ip));
        db.prepare('INSERT INTO sessions VALUES(?,?)').run(hash(token),now+sessionLength);
      });
      return cookie(token,sessionLength/1000);
    }finally{checking=false;}
  }
  function expires(req,now){
    return db.prepare('SELECT expires FROM sessions WHERE digest=? AND expires>?').get(session(req),now)?.expires;
  }
  function logout(req){
    db.prepare('DELETE FROM sessions WHERE digest=?').run(session(req));
    return cookie('',0);
  }
  return {login,expires,logout};
}
