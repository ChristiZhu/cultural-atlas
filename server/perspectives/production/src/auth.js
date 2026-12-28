import {failure} from '../shared/validation.js';
const bytes=s=>new TextEncoder().encode(s);
const raw=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const hex=b=>Array.from(new Uint8Array(b),c=>c.toString(16).padStart(2,'0')).join('');
export const digest=async v=>hex(await crypto.subtle.digest('SHA-256',typeof v==='string'?bytes(v):v));
export async function limit(db,bucket,max,period){
  const now=Date.now();
  const row=await db.prepare('INSERT INTO limits VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET count=CASE WHEN limits.expires<=? THEN 1 ELSE limits.count+1 END,expires=CASE WHEN limits.expires<=? THEN excluded.expires ELSE limits.expires END RETURNING count')
    .bind(await digest(bucket),now+period,now,now).first();
  if(row.count>max)throw failure(429,'rate');
  if(row.count===1)await db.prepare('DELETE FROM limits WHERE expires<=?').bind(now).run();
}
function sessionCookie(token,life){
  return '__Host-atlas-editor='+token+'; Max-Age='+life+'; Path=/; HttpOnly; Secure; SameSite=Strict';
}
export function auth(req,env,ip){
  const db=env.DB;
  const account=JSON.parse(env.EDITOR_CONFIG);
  // Rotate the session namespace along with any verifier change.
  const sessionKey=token=>digest(account.epoch+':'+token);
  const current=async()=>{
    const token=req.headers.get('cookie')?.match(/(?:^|;\s*)__Host-atlas-editor=([0-9a-f]{64})(?:;|$)/)?.[1];
    if(!token)return null;
    const key=await sessionKey(token);
    return db.prepare('SELECT digest,expires FROM sessions WHERE digest=? AND expires>?').bind(key,Date.now()).first();
  };
  async function login({username,proof}){
    await limit(db,'signin:'+ip,8,900000);await limit(db,'signin:total',50,900000);
    if(typeof username!=='string'||username.length>80||typeof proof!=='string'||!/^[A-Za-z0-9+/]{86}==$/.test(proof))
      throw failure(401,'login');
    const key=await crypto.subtle.importKey('raw',raw(proof),'PBKDF2',false,['deriveBits']);
    const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:raw(account.nonce),iterations:100000,hash:'SHA-256'},key,256);
    const serverKey=await crypto.subtle.importKey('raw',bits,{name:'HMAC',hash:'SHA-256'},false,['verify']);
    if(!await crypto.subtle.verify('HMAC',serverKey,raw(account.verifier),bytes(username)))throw failure(401,'login');
    const token=hex(crypto.getRandomValues(new Uint8Array(32)));
    const now=Date.now(),seconds=8*3600;
    await db.batch([db.prepare('DELETE FROM sessions WHERE expires<=?').bind(now),
      db.prepare('DELETE FROM limits WHERE bucket=?').bind(await digest('signin:'+ip)),
      db.prepare('INSERT INTO sessions VALUES(?,?)').bind(await sessionKey(token),now+seconds*1000)]);
    return sessionCookie(token,seconds);
  }
  async function logout(session){
    await db.prepare('DELETE FROM sessions WHERE digest=?').bind(session.digest).run();
    return sessionCookie('',0);
  }
  return {salt:account.salt,current,login,logout};
}
