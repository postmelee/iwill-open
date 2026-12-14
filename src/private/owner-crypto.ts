import {bytes,b64,un64} from './crypto';
import {parseWriting,emptyWriting,type LocalWill,type RevisionDraft,type WillLifecycle} from './local-store';
import {expireTrash,mergeLifecycle} from './trash';
import {mergeDrafts} from './draft-sync';
import {VAULT_MAX_DATA,validVaultBox,type VaultBox} from '../../shared/owner-vault';
const enc=new TextEncoder(),dec=new TextDecoder();
function encode(a:Uint8Array){let s='';for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192));return btoa(s);}
export type VaultContext={id:string;userId:string;salt:string};
const context=(v:VaultContext,purpose:string)=>enc.encode(JSON.stringify(['iwill-owner-vault-v1',v.userId,v.id,purpose]));
async function wrapping(secret:Uint8Array,v:VaultContext,purpose:string){
 const k=await crypto.subtle.importKey('raw',new Uint8Array(secret),'HKDF',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:un64(v.salt),info:context(v,purpose)},k,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function seal(k:CryptoKey,value:Uint8Array,aad:Uint8Array):Promise<VaultBox>{const iv=bytes(12);return {iv:b64(iv),data:encode(new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new Uint8Array(aad)},k,new Uint8Array(value))))};}
async function open(k:CryptoKey,box:VaultBox,aad:Uint8Array){if(!validVaultBox(box))throw Error('invalid_vault');return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:un64(box.iv),additionalData:new Uint8Array(aad)},k,un64(box.data)));}
export async function wrapMaster(master:Uint8Array,secret:Uint8Array,v:VaultContext,kind:'passkey'|'recovery') {return seal(await wrapping(secret,v,kind),master,context(v,kind));}
export async function unwrapMaster(box:VaultBox,secret:Uint8Array,v:VaultContext,kind:'passkey'|'recovery') {const raw=await open(await wrapping(secret,v,kind),box,context(v,kind));if(raw.length!==32)throw Error('invalid_vault');return raw;}
export async function recoveryProof(secret:Uint8Array,v:VaultContext){
 const k=await crypto.subtle.importKey('raw',new Uint8Array(secret),'HKDF',false,['deriveBits']);
 return b64(new Uint8Array(await crypto.subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt:un64(v.salt),info:context(v,'recovery-authorization-only')},k,256)));
}
export async function encryptRecords(master:Uint8Array,records:LocalWill[],v:VaultContext){
 const checked=parseWriting({...emptyWriting(),records}).records;
 const plain=enc.encode(JSON.stringify({version:1,records:checked}));
 if(Math.ceil((plain.length+16)/3)*4>VAULT_MAX_DATA)throw Error('vault_full');
 const key=await crypto.subtle.importKey('raw',new Uint8Array(master),'AES-GCM',false,['encrypt']);
 return seal(key,plain,context(v,'saved-wills'));
}
export async function decryptRecords(master:Uint8Array,box:VaultBox,v:VaultContext){
 const key=await crypto.subtle.importKey('raw',new Uint8Array(master),'AES-GCM',false,['decrypt']);
 const plain=await open(key,box,context(v,'saved-wills'));
 try{const parsed=JSON.parse(dec.decode(plain));if(parsed.version!==1)throw Error('invalid_vault');return parseWriting({...emptyWriting(),records:parsed.records}).records;}finally{plain.fill(0);}
}
export type OwnerLibrary={records:LocalWill[];revisionDrafts:RevisionDraft[];lifecycle?:WillLifecycle[]};
export const libraryOf=(local:{records:LocalWill[];revisionDrafts?:RevisionDraft[];lifecycle?:WillLifecycle[]}):OwnerLibrary=>({records:local.records,revisionDrafts:local.revisionDrafts||[],...(local.lifecycle?.length?{lifecycle:local.lifecycle}:{})});
export async function encryptLibrary(master:Uint8Array,library:OwnerLibrary,v:VaultContext){
 const checked=parseWriting({...emptyWriting(),...library});
 if(checked.revisionDrafts?.some(d=>!d.clock))throw Error('invalid_clock');
 const plain=enc.encode(JSON.stringify({version:3,records:checked.records,revisionDrafts:checked.revisionDrafts||[],lifecycle:checked.lifecycle||[]}));
 if(Math.ceil((plain.length+16)/3)*4>VAULT_MAX_DATA)throw Error('vault_full');
 try{const key=await crypto.subtle.importKey('raw',new Uint8Array(master),'AES-GCM',false,['encrypt']);return await seal(key,plain,context(v,'saved-wills'));}finally{plain.fill(0);}
}
export async function decryptLibrary(master:Uint8Array,box:VaultBox,v:VaultContext):Promise<OwnerLibrary>{
 const key=await crypto.subtle.importKey('raw',new Uint8Array(master),'AES-GCM',false,['decrypt']);
 const plain=await open(key,box,context(v,'saved-wills'));
 try{const parsed=JSON.parse(dec.decode(plain));if(parsed.version!==1&&parsed.version!==2&&parsed.version!==3)throw Error('client_update_required');
 const checked=parseWriting({...emptyWriting(),records:parsed.records,revisionDrafts:parsed.version>=2?parsed.revisionDrafts:[],lifecycle:parsed.version===3?parsed.lifecycle:[]});
 if(parsed.version>=2&&(!Array.isArray(parsed.revisionDrafts)||checked.revisionDrafts?.some(d=>!d.clock)))throw Error('invalid_vault');
 return libraryOf(checked);
 }finally{plain.fill(0);}
}
export async function mergeLibraries(a:OwnerLibrary,b:OwnerLibrary):Promise<OwnerLibrary>{const lifecycle=mergeLifecycle(a.lifecycle,b.lifecycle);const merged=expireTrash({records:await mergeRecords(a.records,b.records),revisionDrafts:mergeDrafts(a.revisionDrafts,b.revisionDrafts),lifecycle});return libraryOf(merged);}
const signature=(r:LocalWill)=>JSON.stringify([r.title,r.content,r.createdAt??null]);
/** Saved wills are immutable: preserve both conflicting copies with stable IDs. */
export async function mergeRecords(a:LocalWill[],b:LocalWill[]):Promise<LocalWill[]>{
 const map=new Map<string,LocalWill>();
 for(const r of [...a,...b].sort((x,y)=>signature(x).localeCompare(signature(y)))){
  const old=map.get(r.id);
  if(!old){map.set(r.id,r);continue;}
  if(signature(old)===signature(r)){
   // Older clients may have omitted lineage. Preserve the richer metadata;
   // deterministic ties keep devices convergent without duplicating content.
   const rank=(v:LocalWill)=>Number(!!v.rootId)+Number(!!v.parentId);
   if(rank(r)>rank(old)||(rank(r)===rank(old)&&JSON.stringify([r.rootId,r.parentId]).localeCompare(JSON.stringify([old.rootId,old.parentId]))<0))map.set(r.id,r);
   continue;
  }
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(r.id+signature(r))));
  const id='conflict-'+Array.from(digest,x=>x.toString(16).padStart(2,'0')).join('');
  const existing=map.get(id);if(existing&&signature(existing)!==signature(r))throw Error('record_conflict');
  map.set(id,{...r,id,rootId:r.rootId||r.id});
 }
 return parseWriting({...emptyWriting(),records:[...map.values()].sort((x,y)=>(y.createdAt??0)-(x.createdAt??0)||x.id.localeCompare(y.id))}).records;
}
export type RecoveryFile={format:'iwill-owner-recovery-v1';origin:string;context:VaultContext;secret:string};
export function parseRecovery(value:unknown,v:VaultContext):Uint8Array {
 const f=value as RecoveryFile;
 if(f?.format!=='iwill-owner-recovery-v1'||f.origin!==location.origin||f.context?.id!==v.id||f.context.userId!==v.userId||f.context.salt!==v.salt||!/^[A-Za-z0-9+/]{43}=$/.test(f.secret))throw Error('wrong_recovery');
 return un64(f.secret);
}
