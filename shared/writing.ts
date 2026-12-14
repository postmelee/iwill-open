/** Keep one localized revision suffix, even when switching languages. */
export function revisionTitle(title:string,locale:string):string {
 const base=title.trim().replace(/(?:\s*·\s*(?:수정본|Revised))+$/iu,'').trim();
 const suffix=locale==='en'?' · Revised':' · 수정본';
 return base.slice(0,80-suffix.length).trimEnd()+suffix;
}
export function savedTitle(title:string,timestamp:number,timezone:string,locale:string):string {
 return title.trim()||new Intl.DateTimeFormat(locale==='en'?'en-US':'ko-KR',{
  timeZone:timezone,year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'
 }).format(timestamp);
}

/** Compare the draft with saved content, not the current clock or list order. */
export function matchingSavedWill<T extends {title:string;content:string;createdAt?:number}>(
 draft:{title:string;content:string}, records:T[], timezone:string
):T|undefined {
 if(!draft.content.trim())return undefined;
 const title=draft.title.trim();
 return records.find(record=>{
  if(record.content!==draft.content)return false;
  if(title)return record.title.trim()===title;
  // Untitled drafts receive a localized timestamp on save. Use the original
  // save time in either language so reloads and locale changes stay unchanged.
  return record.createdAt!==undefined&&['ko','en'].some(locale=>record.title===savedTitle('',record.createdAt!,timezone,locale));
 });
}

/** Editing identity follows the chosen saved will, never its title. */
export function writingContext<T extends {id:string;title:string;content:string;createdAt?:number}>(
 draft:{title:string;content:string;draftSourceId?:string;draftUpdatedAt?:number},records:T[],timezone:string
){
 const saved=matchingSavedWill(draft,records,timezone);
 const source=records.find(r=>r.id===draft.draftSourceId)||saved;
 return {saved,source,mode:saved?'saved' as const:source?'revision' as const:'new' as const,
  timestamp:draft.draftUpdatedAt??source?.createdAt,
  timestampKind:draft.draftUpdatedAt!==undefined?'edited' as const:'saved' as const};
}
