export const bytes=(n:number)=>crypto.getRandomValues(new Uint8Array(n));
export const b64=(a:Uint8Array)=>btoa(String.fromCharCode(...a));
export const un64=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const text=new TextEncoder();
export type Box={iv:string;data:string};
async function protectKey(secret:Uint8Array,salt:Uint8Array){
 const k=await crypto.subtle.importKey('raw',new Uint8Array(secret),'HKDF',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:new Uint8Array(salt),info:text.encode('iwill-private-pilot-key-v1')},k,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function encrypt(k:CryptoKey,data:Uint8Array):Promise<Box>{const iv=bytes(12);return {iv:b64(iv),data:b64(new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:text.encode('iwill-private-pilot-v1')},k,new Uint8Array(data))))};}
async function decrypt(k:CryptoKey,b:Box){return crypto.subtle.decrypt({name:'AES-GCM',iv:un64(b.iv),additionalData:text.encode('iwill-private-pilot-v1')},k,un64(b.data));}
export async function recipientKeys(secret:Uint8Array,salt:Uint8Array){
 const pair=await crypto.subtle.generateKey({name:'RSA-OAEP',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['encrypt','decrypt']);
 const raw=new Uint8Array(await crypto.subtle.exportKey('pkcs8',pair.privateKey));
 try{return {publicKey:await crypto.subtle.exportKey('jwk',pair.publicKey),vault:{salt:b64(salt),...await encrypt(await protectKey(secret,salt),raw)}};}finally{raw.fill(0);}
}
export async function sealWill(value:{title:string;content:string},recipients:{id:string;public_key:string}[]){
 const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt','decrypt']);
 const raw=new Uint8Array(await crypto.subtle.exportKey('raw',key));
 try {const envelopes:Record<string,string>={};for(const r of recipients){const pk=await crypto.subtle.importKey('jwk',JSON.parse(r.public_key),{name:'RSA-OAEP',hash:'SHA-256'},false,['encrypt']);envelopes[r.id]=b64(new Uint8Array(await crypto.subtle.encrypt('RSA-OAEP',pk,raw)));}
 return {payload:await encrypt(key,text.encode(JSON.stringify(value))),envelopes};}finally{raw.fill(0);}
}
export async function openWill(secret:Uint8Array,vault:Box&{salt:string},envelope:string,payload:Box){
 const raw=await decrypt(await protectKey(secret,un64(vault.salt)),vault);
 const privateKey=await crypto.subtle.importKey('pkcs8',raw,{name:'RSA-OAEP',hash:'SHA-256'},false,['decrypt']);new Uint8Array(raw).fill(0);
 const dataKey=await crypto.subtle.decrypt('RSA-OAEP',privateKey,un64(envelope));
 const k=await crypto.subtle.importKey('raw',dataKey,'AES-GCM',false,['decrypt']);new Uint8Array(dataKey).fill(0);
 return JSON.parse(new TextDecoder().decode(await decrypt(k,payload))) as {title:string;content:string};
}
