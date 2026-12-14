import type {RevisionDraft} from './local-store';
export type DraftClock=Record<string,number>;
export const draftKey=(d:RevisionDraft)=>JSON.stringify([d.groupId,d.sourceId,d.title,d.content,d.updatedAt,!!d.done,d.device||'',Object.entries(d.clock||{}).sort(([a],[b])=>a.localeCompare(b))]);
/** Causal ordering, not wall-clock ordering. Concurrent edits both survive. */
export function dominates(a:DraftClock,b:DraftClock){
 const keys=new Set([...Object.keys(a),...Object.keys(b)]);
 return [...keys].every(k=>(a[k]||0)>=(b[k]||0))&&[...keys].some(k=>(a[k]||0)>(b[k]||0));
}
export function mergeDrafts(a:RevisionDraft[]=[],b:RevisionDraft[]=[]):RevisionDraft[]{
 const unique=[...new Map([...a,...b].map(d=>[draftKey(d),{groupId:d.groupId,sourceId:d.sourceId,title:d.title,content:d.content,updatedAt:d.updatedAt,...(d.clock?{clock:Object.fromEntries(Object.entries(d.clock).sort(([x],[y])=>x.localeCompare(y)))}:{}),...(d.done?{done:true}:{}),...(d.device?{device:d.device}:{})}])).values()];
 return unique.filter(d=>!unique.some(other=>other.groupId===d.groupId&&dominates(other.clock||{},d.clock||{})))
  .sort((x,y)=>draftKey(x).localeCompare(draftKey(y)));
}
/** Legacy drafts were local-only. Assign causal identity once before uploading. */
export function upgradeDrafts(drafts:RevisionDraft[]=[]){return drafts.map(d=>d.clock?d:{...d,clock:{[crypto.randomUUID()]:1}});}
/** Switching branches must not consume edits made on another branch by this device. */
export function editActor(draft:RevisionDraft,actor:string|undefined,local:RevisionDraft[]=[]):string {
 if(!actor)return crypto.randomUUID();
 const latest=Math.max(0,...local.filter(d=>d.groupId===draft.groupId).map(d=>d.clock?.[actor]||0));
 return latest>(draft.clock?.[actor]||0)?crypto.randomUUID():actor;
}
export function nextClock(draft:RevisionDraft,actor:string):DraftClock {
 return {...draft.clock,[actor]:(draft.clock?.[actor]||0)+1};
}
export const activeDrafts=(drafts:RevisionDraft[]=[],groupId:string)=>drafts.filter(d=>d.groupId===groupId&&!d.done).sort((a,b)=>b.updatedAt-a.updatedAt||draftKey(a).localeCompare(draftKey(b)));

export function completedClock(drafts:RevisionDraft[]=[],groupId:string):DraftClock {const clock:DraftClock={};for(const d of drafts.filter(d=>d.groupId===groupId&&d.done))for(const [key,n] of Object.entries(d.clock||{}))clock[key]=Math.max(clock[key]||0,n);return clock;}
