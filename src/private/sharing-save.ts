type Will={id:string;title:string;content:string};
type Recipient={id:string;public_key:string;verified_at:number|null};
export type SharingSelection={will:Will;recipients:Recipient[];days:number;grace:number;versionMode?:string};
// This digest stays in the browser. Never send a plaintext-content fingerprint
// to the server; it could otherwise be used to guess private writing.
export async function sharingFingerprint(value:SharingSelection):Promise<string>{
 const data=JSON.stringify([value.will.id,value.will.title,value.will.content,value.days,value.grace,value.versionMode||'fixed',
  value.recipients.map(r=>[r.id,r.public_key,!!r.verified_at]).sort((a,b)=>String(a[0]).localeCompare(String(b[0]))) ]);
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(data));
 return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
}
export const sharingReceiptKey=(jobId:string)=>`iwill-sharing-save-v1:${jobId}`;
export function sharingUnchanged(job:{id:string;inactivity_days:number;grace_days:number}|null,days:number,grace:number,current:string,saved:string){
 return !!job&&job.inactivity_days===days&&job.grace_days===grace&&!!current&&current===saved;
}
