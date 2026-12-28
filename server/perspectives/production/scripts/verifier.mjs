// Provision from a local administrator record. Pipe directly to a secret manager.
import {randomBytes,pbkdf2Sync,createHmac,scryptSync} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
if(process.stdout.isTTY)throw Error('Send output directly to the secret manager.');
export function provision(username,salt,digest) {
  const nonce=randomBytes(32),key=pbkdf2Sync(digest,nonce,100000,32,'sha256');
  return {salt:Buffer.from(salt).toString('base64'),nonce:nonce.toString('base64'),
    verifier:createHmac('sha256',key).update(username).digest('base64'),epoch:randomBytes(32).toString('hex')};
}
const arg=process.argv[2];
if(arg==='--test'){
 const username='release-'+randomBytes(10).toString('hex'),password=randomBytes(32).toString('base64url'),salt=randomBytes(32);
 const digest=scryptSync(password,salt,64,{N:131072,r:8,p:1,maxmem:192*1024*1024});
 process.stdout.write(JSON.stringify({config:provision(username,salt,digest),test:{username,password}}));
}else if(arg){
 const db=new DatabaseSync(arg,{readOnly:true});
 const {username,salt,digest}=db.prepare('SELECT username,salt,digest FROM admin WHERE id=1').get();
 db.close();process.stdout.write(JSON.stringify({config:provision(username,salt,digest)}));
}
