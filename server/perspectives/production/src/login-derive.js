import { scryptAsync } from '@noble/hashes/scrypt.js';
export async function derive(form) {
  const {username,password}=Object.fromEntries(new FormData(form));
  const response=await fetch('/review/api/salt',{cache:'no-store',credentials:'same-origin'});
  if(!response.ok)throw new Error('Login unavailable');
  const {salt}=await response.json();
  const key=await scryptAsync(password,Uint8Array.from(atob(salt),c=>c.charCodeAt(0)),
    {N:131072,r:8,p:1,dkLen:64,asyncTick:15});
  const proof=btoa(String.fromCharCode(...key));
  key.fill(0);
  return {username,proof};
}
