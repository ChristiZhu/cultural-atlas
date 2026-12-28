import {createInterface} from 'node:readline/promises';
import {Writable} from 'node:stream';
import {openStore} from './store.mjs';
import {configure} from './auth.mjs';

if(!process.stdin.isTTY||!process.stdout.isTTY)throw Error('Open a private terminal to set credentials.');
process.umask(0o077);
let hidden=false;
const output=new Writable({write(chunk,encoding,done){if(!hidden)process.stdout.write(chunk);done();}});
const prompt=createInterface({input:process.stdin,output,terminal:true,historySize:0});
const store=openStore();
try{
  if(store.db.prepare('SELECT 1 FROM admin').get()){
    const reply=await prompt.question('Replace the editor credentials and end all sessions? [y/N] ');
    if(reply.toLowerCase()!=='y')process.exit(0);
  }
  const username=(await prompt.question('Editor username: ')).trim();
  hidden=true;
  process.stdout.write('New password (15–256 characters, input hidden): ');
  const password=await prompt.question('');
  process.stdout.write('\nRepeat password: ');
  const repeat=await prompt.question('');
  if(password!==repeat)throw Error('Passwords do not match.');
  await configure(store,username,password);
  console.log('\nEditor ready. Sign in at /review.');
}catch(e){
  console.error('\n'+e.message);process.exitCode=1;
}finally{prompt.close();store.db.close();}
