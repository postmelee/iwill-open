import type {LocalWriting,LocalWill,RevisionDraft} from './local-store';
import {revisionLineage} from './will-groups';
import {savedTitle} from '../../shared/writing';
import {activeDrafts,mergeDrafts,nextClock,editActor} from './draft-sync';
export const revisionDraftFor=(local:LocalWriting,source:LocalWill)=>activeDrafts(local.revisionDrafts,source.rootId||source.id)[0];
export function storeRevisionDraft(local:LocalWriting,draft:RevisionDraft):LocalWriting {
 const actor=editActor(draft,local.draftActorId,local.revisionDrafts);
 const base=local.records.find(r=>r.id===draft.sourceId);
 const reverted=base?.title===draft.title&&base.content===draft.content;
 const next={...draft,...(reverted?{title:'',content:''}:{}),clock:nextClock(draft,actor),done:reverted};
 return {...local,draftActorId:actor,revisionDrafts:mergeDrafts(local.revisionDrafts,[next])};
}
export function saveRevisionDraft(local:LocalWriting,draft:RevisionDraft,id:string,createdAt:number,timezone:string,locale:string):LocalWriting {
 const source=local.records.find(r=>r.id===draft.sourceId);
 if(!source||!draft.content.trim())throw Error('invalid_revision');
 const actor=editActor(draft,local.draftActorId,local.revisionDrafts);
 // A completion marker prevents offline devices from resurrecting this draft.
 // It only consumes the selected branch; concurrent branches are preserved.
 const done={...draft,title:'',content:'',done:true,updatedAt:createdAt,clock:nextClock(draft,actor)};
 return {...local,draftActorId:actor,records:[{id,...revisionLineage(id,source),title:savedTitle(draft.title,createdAt,timezone,locale),content:draft.content,createdAt},...local.records],revisionDrafts:mergeDrafts(local.revisionDrafts,[done])};
}
