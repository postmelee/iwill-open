import {useEffect,useState} from 'react';
import {localKey} from './local-store';
import {forgetDevice} from './owner-device';
export function AccountDeletion({en,userId}:{en:boolean;userId:string}){
 const L=(ko:string,eng:string)=>en?eng:ko;
 const [state,setState]=useState<{email:string;authorized:boolean}|null>(null),[email,setEmail]=useState(''),[checked,setChecked]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(location.hash.includes('deletion=wrong-account')?L('현재 로그인한 Google 계정과 일치하지 않습니다. 삭제할 계정을 다시 확인해주세요.','That Google account does not match the signed-in account. Confirm the account you want to delete.'): '');
 useEffect(()=>{let live=true;void fetch('/api/account/deletion').then(async r=>{if(!r.ok)throw Error();const s=await r.json() as {email:string;authorized:boolean};if(live)setState(s);}).catch(()=>{if(live)setError(L('계정 확인을 불러오지 못했습니다. 새로고침 후 다시 시도해주세요.','Could not verify the account. Reload and try again.'));});return()=>{live=false;};},[userId]);
 const remove=async()=>{
  if(busy||!state?.authorized||email!==state.email||!checked)return;
  if(!confirm(L('이 계정과 서버 데이터를 영구 삭제할까요? 이 작업은 되돌릴 수 없습니다.','Permanently delete this account and its server data? This cannot be undone.')))return;
  setBusy(true);setError('');
  try{const r=await fetch('/api/account/delete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,confirmation:'DELETE'})});if(!r.ok)throw Error('reauth');
   try{localStorage.removeItem(localKey(userId));await forgetDevice(userId);}catch{/* Server deletion is complete even if local storage is inaccessible. */}
   location.hash='home';location.reload();
  }catch{setState(s=>s?{...s,authorized:false}:s);setError(L('삭제하지 못했습니다. Google에서 같은 계정을 다시 확인한 뒤 시도해주세요.','Deletion did not complete. Confirm the same Google account again, then retry.'));setBusy(false);}
 };
 return <section className="storage-files"><h2>{L('계정과 데이터','Account & data')}</h2><details className="local-backup" open={state?.authorized||undefined}><summary>{L('계정 삭제','Delete account')}</summary>
 <p>{L('계정을 삭제하면 서버의 암호화 백업, 작성자·수신인 접근 권한, 자동 전달본, 예약과 로그인 세션을 삭제합니다. 계정 삭제에는 휴지통이 없습니다.','Deleting your account removes encrypted backups, owner and recipient access, sharing copies, schedules and sign-in sessions from the service database. Account deletion has no Trash.')}</p>
 <p className="small muted">{L('다른 기기에 남은 글, 내보낸 파일, 이미 받은 이메일은 원격으로 지울 수 없습니다. 기기의 암호 관리자에 저장된 패스키도 직접 정리해주세요. 제공업체 백업의 잔존 기간은 보관 안내를 확인하세요.','Writing on other devices, exported files and received emails cannot be erased remotely. Remove saved passkeys from your password manager yourself. See retention details for provider backups.')}</p>
 {state&&<p>{L('삭제할 계정: ','Account to delete: ')}<strong>{state.email}</strong></p>}
 {state&&!state.authorized?<a className="button" href="/api/auth/google?intent=delete">{L('Google에서 삭제할 계정 확인','Confirm account with Google')}</a>:state&&<>
 <label className="field">{L('확인을 위해 위 이메일을 입력하세요','Type the email above to confirm')}<input type="email" value={email} disabled={busy} onChange={e=>setEmail(e.target.value)} autoComplete="off"/></label>
 <label className="backup-confirm"><input type="checkbox" checked={checked} disabled={busy} onChange={e=>setChecked(e.target.checked)}/><span>{L('서버 데이터와 자동 전달이 삭제되며 되돌릴 수 없음을 이해했습니다.','I understand server data and automatic sharing will be deleted permanently.')}</span></label>
 <button disabled={busy||!checked||email!==state.email} onClick={()=>void remove()}>{busy?L('삭제 중…','Deleting…'):L('계정 영구 삭제','Permanently delete account')}</button>
 </>}{error&&<p role="alert">{error}</p>}</details>
 <details className="local-backup"><summary>{L('보관기간 안내','Retention details')}</summary><p className="small muted">{L('글과 암호화 백업은 직접 삭제할 때까지 보관합니다. 휴지통은 30일 동안 복원할 수 있으며 만료한 본문은 다음 동기화 때 제거합니다. 메일 발송·실패 이력은 30일 후 정리합니다. 반송 후 자동 발송을 막는 최소 상태는 해당 전달·알림 설정이 바뀔 때까지 유지합니다.','Writing and encrypted backups remain until you delete them. Trash can be restored for 30 days; expired text is removed at the next sync. Email history is cleared after 30 days. Minimal delivery-blocking state remains until the associated sharing or reminder settings change.')}</p><p className="small muted">{L('서비스 DB 삭제는 공급업체의 복구용 백업이나 이미 발송한 메일의 즉시 삭제를 뜻하지 않습니다. 현재 Cloudflare D1 무료 플랜의 복구 이력은 7일입니다. 삭제한 계정이 복원되지 않도록 글·이메일 없이 계정 식별자와 삭제 요청 시각만 별도 저장소에 30일 보관합니다. 그 저장소의 복구 백업에는 최대 7일 더 남을 수 있습니다. Resend의 이메일·로그 보관기간은 무료 플랜 기준 30일이며, 별도 복구 백업은 7일간 유지됩니다. 문의: hello@iwill.email','Deletion from the service database does not immediately erase provider recovery backups or sent emails. The current Cloudflare D1 Free plan keeps recovery history for 7 days. To prevent deleted accounts from returning after a restore, a separate store retains only account IDs and deletion request times for 30 days, without writing or email addresses. Its recovery backups may retain those records for up to 7 additional days. Resend retains email and log data for 30 days on its Free plan, with separate recovery backups retained for 7 days. Contact: hello@iwill.email')}</p></details></section>;
}
