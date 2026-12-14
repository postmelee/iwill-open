import React,{useEffect,useRef,useState} from 'react';
import {Check} from 'lucide-react';
import {savedTitle} from '../../shared/writing';
import type {LocalModel,LocalWill,RevisionDraft} from './local-store';
import {revisionDraftFor,storeRevisionDraft,saveRevisionDraft} from './revision-drafts';
import {activeDrafts,draftKey,completedClock} from './draft-sync';
import {WritingFields} from './WritingFields';

export function RevisionEditor({source,model,en,timezone,onClose,syncStatus}:{syncStatus:string;source:LocalWill;model:LocalModel;en:boolean;timezone:string;onClose:()=>void}){
 const L=(ko:string,eng:string)=>en?eng:ko;
 const initial=revisionDraftFor(model.local,source);
 const [base,setBase]=useState(()=>model.local.records.find(r=>r.id===initial?.sourceId)||source);
 const [draft,setDraft]=useState<RevisionDraft>(()=>initial||{clock:completedClock(model.local.revisionDrafts,source.rootId||source.id),groupId:source.rootId||source.id,sourceId:source.id,title:source.title,content:source.content,updatedAt:source.createdAt||Date.now()});
 const [failed,setFailed]=useState(false),[notice,setNotice]=useState(''),[saved,setSaved]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null),editor=useRef<HTMLTextAreaElement>(null);
 useEffect(()=>{const el=dialog.current;el?.showModal();return()=>{el?.close();};},[]);
 useEffect(()=>{if(!failed)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};addEventListener('beforeunload',warn);return()=>removeEventListener('beforeunload',warn);},[failed]);
 const close=()=>{if(failed||model.error){setNotice(L('초안을 보관하지 못했습니다. 현재 내용을 복사해 보관한 뒤 다시 시도해주세요.','Your draft could not be kept. Copy your text to a safe place before trying again.'));return;}dialog.current?.close();onClose();};
 const change=(value:Partial<Pick<typeof draft,'title'|'content'>>)=>{
  const device=/iPhone|iPad/.test(navigator.userAgent)?'iPhone / iPad':/Mac/.test(navigator.userAgent)?'Mac':'Browser';
  const edited={...draft,...value,updatedAt:Date.now(),device};
  const next=storeRevisionDraft(model.local,edited);
  const own=next.revisionDrafts!.find(d=>d.clock?.[next.draftActorId!]===Math.max(...next.revisionDrafts!.filter(x=>x.groupId===draft.groupId).map(x=>x.clock?.[next.draftActorId!]||0))&&d.groupId===draft.groupId)!;
  setDraft({...edited,clock:own.clock});setSaved(false);setFailed(!model.store(next));
 };
 const alternatives=activeDrafts(model.local.revisionDrafts,draft.groupId).filter(d=>draftKey(d)!==draftKey(draft));
 const choose=(d:RevisionDraft)=>{if(failed||model.error)return;setDraft(d);setBase(model.local.records.find(r=>r.id===d.sourceId)||source);setSaved(false);setNotice('');};
 const unchanged=draft.title===base.title&&draft.content===base.content;
 const save=async()=>{if(unchanged||!draft.content.trim()||failed||model.error)return;const id=crypto.randomUUID(),createdAt=Date.now();const next=saveRevisionDraft(model.local,draft,id,createdAt,timezone,en?'en':'ko');if(!model.store(next)){setFailed(true);return;}const record=next.records[0];setBase(record);setDraft({...draft,sourceId:id,title:record.title,updatedAt:createdAt,clock:completedClock(next.revisionDrafts,draft.groupId)});setSaved(true);try{const result=await fetch('/api/checkin',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});if(!result.ok)throw Error();}catch{setNotice(L('수정본은 저장됐지만 활동 시각은 갱신하지 못했습니다. 알림과 전달에서 안부를 확인해주세요.','Revision saved, but activity could not be updated. Check in from Reminders & sharing.'));}};
 return <dialog ref={dialog} className="revision-dialog" aria-labelledby="revision-heading" onCancel={e=>{e.preventDefault();close();}} onClick={e=>{if(e.target!==e.currentTarget)return;const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();}}>
  <header className="revision-header"><h2 id="revision-heading">{L('유언장 수정','Edit will')}</h2><div className="revision-actions"><button className={`primary${saved?' is-saved':''}`} disabled={unchanged||!draft.content.trim()||failed||!!model.error} onClick={()=>void save()}>{saved&&<Check size={15} aria-hidden="true"/>}{saved?L('저장 완료','Saved'):L('수정본 저장','Save revision')}</button><button autoFocus onClick={close}>{L('닫기','Close')}</button></div></header>
  <div className="revision-body"><p className="small muted revision-source">{L('기준 저장본: ','Based on: ')}<strong>{base.title||L('제목 없음','Untitled')}</strong>{base.createdAt&&<> · {savedTitle('',base.createdAt,timezone,en?'en':'ko')}</>}</p>
   {alternatives.length>0&&<section className="revision-conflicts" aria-label={L('다른 수정 초안','Other revision drafts')}><p role="status">{L('다른 수정 내용도 보관되어 있습니다. 현재 입력 중인 글은 바뀌지 않습니다. 각 초안을 확인하고 이어서 작성할 내용을 선택하세요.','Other edits have been kept. Your current text is unchanged. Review each draft and choose one to continue.')}</p>{alternatives.map((d,i)=><details key={draftKey(d)}><summary>{d.title||L('제목 없음','Untitled')} · {d.device||L('다른 기기','Another device')} · {savedTitle('',d.updatedAt,timezone,en?'en':'ko')}</summary><p className="revision-conflict-text">{d.content||L('빈 본문','Empty body')}</p><button disabled={failed||!!model.error} onClick={()=>choose(d)}>{L('이 초안 이어 쓰기','Continue this draft')} {i+1}</button></details>)}</section>}
   <p className="small muted" role="status">{syncStatus}</p>
   <WritingFields id="revision" en={en} title={draft.title} content={draft.content} mode={saved?L('저장 완료','Saved'):L('수정 중','Editing a revision')} timestamp={draft.updatedAt} timestampLabel={L('마지막 수정: ','Last edited: ')} format={n=>savedTitle('',n,timezone,en?'en':'ko')} autoTitle={savedTitle('',Date.now(),timezone,en?'en':'ko')} error={failed||!!model.error} editor={editor} onChange={change}/>
   <p className="small muted">{L('수정 초안은 기기에 자동 보관되며, 동기화 연결 시 암호화해 다른 기기와 공유됩니다. 수정본 저장은 이전 저장본과 전달 설정을 바꾸지 않습니다.','Revision drafts are kept on this device and encrypted for your other devices when sync is connected. Saving a revision keeps previous saves and sharing settings unchanged.')}</p>
   {(failed||model.error)&&<p role="alert" className="message error">{L('초안 보관에 실패했습니다. 현재 내용을 복사해 보관해주세요.','Could not keep your draft. Copy your text to a safe place.')}</p>}{notice&&<p role="status">{notice}</p>}
  </div>
 </dialog>;
}
