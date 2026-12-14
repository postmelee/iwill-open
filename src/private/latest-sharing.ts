import {useEffect,useRef,useState} from 'react';
import type {LocalWill} from './local-store';
import {request} from './passkey';
import {sealWill} from './crypto';
export const latestSaved=(records:LocalWill[])=>[...records].filter(r=>Number.isSafeInteger(r.createdAt)).sort((a,b)=>b.createdAt!-a.createdAt!||(a.id<b.id?1:a.id>b.id?-1:0))[0];
export const isNewer=(will:LocalWill,job:{source_created_at?:number;source_id?:string})=>job.source_created_at==null||will.createdAt!>job.source_created_at||(will.createdAt===job.source_created_at&&will.id>(job.source_id||''));
/** Only the browser can encrypt new writing for recipients. Never upload drafts. */
export function useLatestSharing(records:LocalWill[],blocked:boolean){
 const live=useRef(records);live.current=records;
 const running=useRef(false),[error,setError]=useState(false),[job,setJob]=useState<{source_id?:string;released_at?:number}|null>(null);
 useEffect(()=>{
  let active=true;
  const update=async()=>{if(blocked||running.current||document.visibilityState!=='visible')return;running.current=true;
   let updating=false;
   try{const s=await request('owner/state');if(!active)return;setJob(s.job);const will=latestSaved(live.current);
    if(!will||s.job?.version_mode!=='latest'||s.job.released_at||!isNewer(will,s.job)){setError(false);return;}
    if(!s.recipients.length||s.recipients.some((r:any)=>!r.verified_at))return;
    updating=true;const sealed=await sealWill(will,s.recipients);if(!active)return;
    await request('owner/arm',{...sealed,inactivityDays:s.job.inactivity_days,graceDays:s.job.grace_days,versionMode:'latest',sourceId:will.id,sourceCreatedAt:will.createdAt,autoJobId:s.job.id});
    if(active){setError(false);const fresh=await request('owner/state');if(active)setJob(fresh.job);}dispatchEvent(new Event('iwill-sharing-updated'));
   }catch{if(active&&updating)setError(true);}finally{running.current=false;}
  };
  const timer=setTimeout(()=>void update(),1800),poll=setInterval(()=>void update(),30000);
  const resume=()=>void update();addEventListener('online',resume);addEventListener('iwill-sharing-updated',resume);document.addEventListener('visibilitychange',resume);
  return()=>{active=false;clearTimeout(timer);clearInterval(poll);removeEventListener('online',resume);removeEventListener('iwill-sharing-updated',resume);document.removeEventListener('visibilitychange',resume);};
 },[records,blocked]);
 return {error,job};
}
