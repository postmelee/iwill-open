import {b64,un64,bytes} from './crypto';
import type {VaultContext} from './owner-crypto';
import type {VaultBox} from '../../shared/owner-vault';
/** Only IndexedDB receives this non-exportable key. Never send it to an API. */
type StoredDevice={context:VaultContext;key:CryptoKey;box:VaultBox};
export type DeviceAccess={id:string;token:string;master:Uint8Array};
const aad=(context:VaultContext)=>new TextEncoder().encode(JSON.stringify(['iwill-device-v1',location.origin,context]));
export async function sealDevice(context:VaultContext,access:DeviceAccess):Promise<StoredDevice>{
 const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 const iv=bytes(12),plain=new TextEncoder().encode(JSON.stringify({id:access.id,token:access.token,master:b64(access.master)}));
 try{return {context,key,box:{iv:b64(iv),data:b64(new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(context)},key,plain)))}};}finally{plain.fill(0);}
}
export async function openDevice(stored:StoredDevice,context:VaultContext):Promise<DeviceAccess>{
 if(stored.context.id!==context.id||stored.context.userId!==context.userId||stored.context.salt!==context.salt||stored.key.extractable)throw Error('device_storage');
 const plain=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:un64(stored.box.iv),additionalData:aad(context)},stored.key,un64(stored.box.data)));
 try{const v=JSON.parse(new TextDecoder().decode(plain)),master=un64(v.master);if(master.length!==32||typeof v.id!=='string'||typeof v.token!=='string')throw Error('device_storage');return {...v,master};}finally{plain.fill(0);}
}
async function database(){
 return new Promise<IDBDatabase>((resolve,reject)=>{
  const r=indexedDB.open('iwill-owner-devices',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('devices');
  r.onerror=()=>reject(Error('device_storage'));
  r.onblocked=()=>reject(Error('device_storage'));
  r.onsuccess=()=>resolve(r.result);
 });
}
async function operation<T>(userId:string,mode:IDBTransactionMode,action:(store:IDBObjectStore)=>IDBRequest<T>):Promise<T>{
 const db=await database();
 try{return await new Promise<T>((resolve,reject)=>{
  const tx=db.transaction('devices',mode),r=action(tx.objectStore('devices'));
  tx.oncomplete=()=>resolve(r.result);tx.onerror=tx.onabort=()=>reject(Error('device_storage'));
 });}finally{db.close();}
}
export async function readDevice(context:VaultContext){
 const stored=await operation<StoredDevice|undefined>(context.userId,'readonly',s=>s.get(context.userId));
 return stored?openDevice(stored,context):null;
}
export async function saveDevice(context:VaultContext,access:DeviceAccess){
 const stored=await sealDevice(context,access);
 await operation(context.userId,'readwrite',s=>s.put(stored,context.userId));
 // Round-trip the actual IndexedDB CryptoKey; fail safely if a browser cannot persist it.
 const check=await readDevice(context);
 try{if(!check||check.id!==access.id||b64(check.master)!==b64(access.master))throw Error('device_storage');}finally{check?.master.fill(0);}
}
export async function forgetDevice(userId:string){await operation(userId,'readwrite',s=>s.delete(userId));}
