import {useEffect,useState} from 'react';
export function MailPreferences({en,token}:{en:boolean;token:string}){
 const L=(ko:string,eng:string)=>en?eng:ko;
 const [loaded,setLoaded]=useState(false),[scope,setScope]=useState<string|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[done,setDone]=useState(false);
 async function request(body:object){const r=await fetch('/api/mail/preferences',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,...body})});if(!r.ok)throw Error();return r.json() as Promise<{scope:string|null}>;}
 useEffect(()=>{let active=true;setLoaded(false);setError('');request({action:'read'}).then(s=>{if(active){setScope(s.scope);setLoaded(true);}}).catch(()=>{if(active)setError(L('링크를 확인할 수 없습니다. hello@iwill.email로 문의해주세요.','This link could not be verified. Contact hello@iwill.email.'));});return()=>{active=false;};},[token,en]);
 async function block(next:string){setBusy(true);setError('');try{const saved=await request({scope:next});setScope(saved.scope);setDone(true);}catch{setError(L('저장하지 못했습니다. 다시 시도해주세요.','Could not save. Please try again.'));}finally{setBusy(false);}}
 return <section className="about"><h1>{L('메일 수신 관리','Email preferences')}</h1><p className="intro-copy">{L('이 메일을 받은 주소의 수신을 관리합니다.','Manage delivery to the address that received this email.')}</p>
 <p>{L('링크를 여는 것만으로 설정이 바뀌지 않습니다. 초대 차단은 기존에 동의한 전달에 영향을 주지 않습니다. 모든 메일을 차단하면 안부 확인과 전달 안내도 멈추며, 이 주소가 포함된 자동 전달은 진행되지 않을 수 있습니다.','Opening this link does not change preferences. Blocking invitations leaves previously accepted sharing intact. Blocking all emails also stops check-ins and sharing notices, and may pause automatic sharing involving this address.')}</p>
 {loaded&&<div className="button-row"><button disabled={busy||scope==='invitations'||scope==='all'} onClick={()=>block('invitations')}>{L(scope?'초대 메일 차단됨':'초대 메일 차단',scope?'Invitations blocked':'Block invitations')}</button><button disabled={busy||scope==='all'} onClick={()=>block('all')}>{L(scope==='all'?'모든 메일 차단됨':'모든 메일 차단',scope==='all'?'All emails blocked':'Block all emails')}</button></div>}
 {done&&<p role="status">{L('수신 설정을 저장했습니다. 글과 패스키는 삭제하지 않았습니다.','Email preferences saved. Writing and passkeys have not been deleted.')}</p>}
 {error&&<p role="alert">{error}</p>}
 <p className="small muted">{L('원치 않는 초대 신고, 차단 해제 또는 정보 삭제는 ','To report unwanted invitations, unblock mail or request data deletion, contact ')}<a href="mailto:hello@iwill.email">hello@iwill.email</a>{L('로 문의해주세요. 유언장이나 복구 키를 보내지 마세요.','. Do not send your writing or recovery key.')}</p></section>;
}
