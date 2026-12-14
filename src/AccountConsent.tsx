import {useState} from 'react';
import type {LegalState} from '../shared/legal';
export function AccountConsent({en,state,onDone}:{en:boolean;state:LegalState;onDone:()=>Promise<void>}){
 const L=(ko:string,eng:string)=>en?eng:ko;
 const [adult,setAdult]=useState(false),[terms,setTerms]=useState(false),[privacyRead,setPrivacy]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function accept(){
  if(!adult||!terms||!privacyRead||busy||!state.available)return;
  setBusy(true);setError('');
  try{const r=await fetch('/api/legal/accept',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({version:state.version,adult,terms,privacyRead,locale:en?'en':'ko'})});if(!r.ok)throw Error();await onDone();}
  catch{setError(L('확인 내용을 저장하지 못했습니다. 새로고침 후 다시 확인해주세요.','Could not save your confirmation. Refresh and review it again.'));}finally{setBusy(false);}
 }
 return <section className="about consent-page"><h1>{L('이용 전 확인','Before you continue')}</h1>
 <p className="intro-copy">{L('이용 대상과 약관을 확인해주세요.','Please review eligibility and the terms of use.')}</p>
 {state.preview&&<p className="message">{L('공개 전 시험 화면입니다. 이번 기록은 검토안 확인 기록이며, 정식 약관 동의를 대신하지 않습니다.','This is a pre-launch test. Confirmation of this draft is recorded separately and does not replace acceptance of the final terms.')}</p>}
 {!state.available?<p role="status">{L('최종 약관을 준비 중입니다. 기존 자료는 보관과 동기화에서 확인할 수 있습니다.','The final terms are being prepared. You can access existing records in Storage & sync.')}</p>:<form onSubmit={e=>{e.preventDefault();void accept();}}>
 <label className="consent-choice"><input type="checkbox" checked={adult} onChange={e=>setAdult(e.target.checked)}/><span>{L('만 18세 이상이며 거주지 법률상 성년입니다.','I am at least 18 and legally an adult where I live.')}</span></label>
 <label className="consent-choice"><input type="checkbox" checked={terms} onChange={e=>setTerms(e.target.checked)}/><span><a href="#terms" target="_blank" rel="noopener">{L('이용약관','Terms of use')}</a>{L(state.preview?' 검토안을 확인했습니다.':'에 동의합니다.',state.preview?' draft reviewed.':' — I agree.')}</span></label>
 <label className="consent-choice"><input type="checkbox" checked={privacyRead} onChange={e=>setPrivacy(e.target.checked)}/><span><a href="#privacy" target="_blank" rel="noopener">{L('개인정보처리방침','Privacy notice')}</a>{L('을 읽었습니다.',' — I have read it.')}</span></label>
 <p className="small muted">{L('생년월일이나 신분증은 수집하지 않습니다. 개인정보처리방침 확인은 선택 기능이나 국외 이전에 대한 포괄 동의가 아닙니다.','We do not collect your birth date or ID. Reading the privacy notice is not blanket consent to optional features or international transfers.')}</p>
 <button className="primary" disabled={!adult||!terms||!privacyRead||busy} type="submit">{busy?L('저장 중…','Saving…'):L('확인하고 계속하기','Confirm and continue')}</button>
 </form>}
 {error&&<p role="alert">{error}</p>}
 <p className="small"><a href="#storage">{L('자료 내보내기·계정 관리','Export data or delete account')} →</a></p>
 </section>;
}
