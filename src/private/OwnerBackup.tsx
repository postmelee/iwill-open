import {useEffect,useRef,useState} from 'react';
import {deletedSourceIds,moveGroup} from './trash';
import {Check} from 'lucide-react';
import type {StorageDestination} from '../../shared/storage-navigation';
import {request,register,authenticate,supported,type RegistrationPhase} from './passkey';
import {registrationMessage} from './passkey-copy';
import {bytes,b64,un64} from './crypto';
import {decryptLibrary,encryptLibrary,mergeLibraries,libraryOf,wrapMaster,unwrapMaster,recoveryProof,parseRecovery,type VaultContext,type RecoveryFile} from './owner-crypto';
import {readDevice,saveDevice,forgetDevice} from './owner-device';
import type {LocalModel} from './local-store';
type State={exists:boolean;hasRecovery?:boolean;userId?:string;context?:VaultContext;revision?:number;updatedAt?:number;devices?:{id:string;label:string;created_at:number}[];keys?:{id:string;label:string;created_at:number}[]};
type Session={context:VaultContext;master:Uint8Array;grant:string;deviceId?:string};
type Pending={context:VaultContext;master:Uint8Array;recovery:Uint8Array};
const api=(path:string,body?:unknown)=>request('owner/vault/'+path,body);
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
function download(value:unknown,name:string){const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
export function useOwnerBackup(model:LocalModel){
 const [state,setState]=useState<State|null>(null),[error,setError]=useState(''),[status,setStatus]=useState('locked'),[busy,setBusy]=useState(false),[pending,setPending]=useState<Pending|null>(null),[unlocked,setUnlocked]=useState(false),[remembered,setRemembered]=useState(false),[opening,setOpening]=useState(true),[personal,setPersonal]=useState(false);
 const [registrationPhase,setRegistrationPhase]=useState<RegistrationPhase|null>(null);
 const live=useRef(model);live.current=model;
 const session=useRef<Session|null>(null),pendingRef=useRef<Pending|null>(null),running=useRef(false),mounted=useRef(true),lastActivity=useRef(Date.now());
 const clearPending=()=>{pendingRef.current?.master.fill(0);pendingRef.current?.recovery.fill(0);pendingRef.current=null;setPending(null);};
 const lock=()=>{
  const old=session.current;session.current=null;old?.master.fill(0);
  clearPending();setUnlocked(false);setRemembered(false);setStatus('locked');
  if(old)void api('lock',{grant:old.grant}).catch(()=>{});
 };
 const refresh=async()=>{const s=await api('state');if(mounted.current)setState(s);return s as State;};

 const sync=async()=>{
  const s=session.current;if(!s||running.current||!live.current.ready)return;
  running.current=true;setStatus('syncing');setError('');
  const active=()=>mounted.current&&session.current===s;
  try{
   if(live.current.error)throw Error('local_storage');
   for(let attempt=0;attempt<3;attempt++){
    const remote=await api('read',{grant:s.grant});if(!active())return;
    const records=await decryptLibrary(s.master,remote.payload,s.context);if(!active())return;
    const merged=await mergeLibraries(records,libraryOf(live.current.local));if(!active())return;
    if(!same(records,merged)||!same(remote.deletedSources,deletedSourceIds(merged))){
     const payload=await encryptLibrary(s.master,merged,s.context);if(!active())return;
     try{await api('write',{grant:s.grant,revision:remote.revision,payload,clientVersion:3,deletedSources:deletedSourceIds(merged)});}catch(e){if(e instanceof Error&&e.message==='vault_conflict')continue;throw e;}
    }
    if(!active())return;
    // Never replace a draft or a record saved while the network was in flight.
    let local=live.current;
    let combined=await mergeLibraries(merged,libraryOf(local.local));
    while(active()&&local!==live.current){local=live.current;combined=await mergeLibraries(merged,libraryOf(local.local));}
    if(!active())return;
    if(local.error)throw Error('local_storage');
    if(!same(libraryOf(local.local),combined)&&!local.store({...local.local,...combined}))throw Error('local_storage');
    setStatus(same(combined,merged)?'synced':'pending');return;
   }
   throw Error('vault_conflict');
  }catch(e){if(active()){const code=e instanceof Error?e.message:'sync_failed';setError(code);setStatus('pending');if(code==='vault_locked'){if(s.deviceId)void forgetDevice(s.context.userId).catch(()=>{});lock();}}}
  finally{running.current=false;}
 };
 // Persist deletions under the same optimistic revision guard before changing
 // local UI, so a simultaneous sharing change cannot silently delete its source.
 const trashGroup=async(id:string,restore=false)=>{
  if(running.current||live.current.error)throw Error('retry');
  const meta=await refresh(),s=session.current;
  if(meta.exists&&!s)throw Error('vault_locked');
  const original=live.current;
  if(!s){if(!original.store(moveGroup(original.local,id,restore)))throw Error('local_storage');return;}
  running.current=true;setBusy(true);setError('');
  try{
   const remote=await api('read',{grant:s.grant});
   const merged=await mergeLibraries(await decryptLibrary(s.master,remote.payload,s.context),libraryOf(original.local));
   if(session.current!==s||live.current!==original)throw Error('retry');
   const changed=moveGroup({...original.local,...merged},id,restore);
   const library=libraryOf(changed),payload=await encryptLibrary(s.master,library,s.context);
   await api('write',{grant:s.grant,revision:remote.revision,payload,clientVersion:3,deletedSources:deletedSourceIds(library)});
   if(session.current!==s)throw Error('retry');
   const current=live.current,combined=await mergeLibraries(library,libraryOf(current.local));
   if(!current.store({...current.local,...combined,selected:changed.selected}))throw Error('local_storage');
   setStatus('synced');
  }catch(e){setError(e instanceof Error?e.message:'sync_failed');throw e;}
  finally{running.current=false;setBusy(false);}
 };
 const actions=useRef({sync,lock});actions.current={sync,lock};
 useEffect(()=>{
  if(!unlocked)return;
  setStatus('pending');
  const timeout=setTimeout(()=>void actions.current.sync(),1500);return()=>clearTimeout(timeout);
 },[model.local.records,model.local.revisionDrafts,model.local.lifecycle,unlocked]);
 useEffect(()=>{
  const tick=setInterval(()=>{if(session.current&&!session.current.deviceId&&Date.now()-lastActivity.current>15*60000)actions.current.lock();else if(document.visibilityState==='visible')void actions.current.sync();},15000);
  const activity=()=>{lastActivity.current=Date.now();};
  const resume=()=>{if(document.visibilityState==='visible')void actions.current.sync();};
  addEventListener('pointerdown',activity);addEventListener('keydown',activity);addEventListener('online',resume);document.addEventListener('visibilitychange',resume);
  return()=>{clearInterval(tick);removeEventListener('pointerdown',activity);removeEventListener('keydown',activity);removeEventListener('online',resume);document.removeEventListener('visibilitychange',resume);};
 },[]);
 const work=async(fn:()=>Promise<void>)=>{setBusy(true);setError('');try{await fn();}catch(e){setError(e instanceof Error?e.message:'failed');}finally{if(mounted.current){setBusy(false);setRegistrationPhase(null);}}};
 const activate=async(s:Session)=>{
  if(!mounted.current)throw Error('cancelled');
  const remote=await api('read',{grant:s.grant});await decryptLibrary(s.master,remote.payload,s.context);
  await refresh();
  if(!mounted.current)throw Error('cancelled');
  session.current?.master.fill(0);session.current=s;lastActivity.current=Date.now();setUnlocked(true);setRemembered(!!s.deviceId);setPersonal(!!s.deviceId);await sync();
 };
 // Remembering is an explicit, per-browser opt-in. A Google session is still
 // required by every API request. No credential or plaintext key goes to the server.
 const remember=async()=>{
  const s=session.current;if(!s)throw Error('vault_locked');if(s.deviceId)return;
  const label=/iPhone|iPad/.test(navigator.userAgent)?'iPhone / iPad':/Mac/.test(navigator.userAgent)?'Mac':'Browser';
  const device=await api('device/register',{grant:s.grant,label});
  try{
   if(!mounted.current||session.current!==s)throw Error('cancelled');
   await saveDevice(s.context,{...device,master:s.master});
   if(!mounted.current||session.current!==s){await forgetDevice(s.context.userId);throw Error('cancelled');}
   const oldGrant=s.grant;s.grant=device.token;s.deviceId=device.id;setRemembered(true);setPersonal(true);
   void api('lock',{grant:oldGrant}).catch(()=>{});await refresh();
  }catch(e){await forgetDevice(s.context.userId).catch(()=>{});await api('device/revoke',{grant:s.grant,id:device.id}).catch(()=>{});throw e;}
 };
 const disconnect=()=>work(async()=>{
  const s=session.current;if(!s)return;
  if(s.deviceId){await forgetDevice(s.context.userId);try{await api('device/revoke',{grant:s.grant,id:s.deviceId});}finally{lock();setPersonal(false);}}
  else lock();
  await refresh();
 });
 const revokeDevice=(id:string)=>work(async()=>{
  const s=session.current;if(!s)throw Error('vault_locked');
  await api('device/revoke',{grant:s.grant,id});
  if(s.deviceId===id){await forgetDevice(s.context.userId);lock();setPersonal(false);}await refresh();
 });
 useEffect(()=>{
  mounted.current=true;let cancelled=false;
  void (async()=>{
   try{
    const meta=await refresh();if(cancelled||!meta.context)return;
    const device=await readDevice(meta.context);if(!device)return;
    try{
     if(cancelled)return;
     const master=new Uint8Array(device.master);
     try{await activate({context:meta.context,master,grant:device.token,deviceId:device.id});}catch(e){if(session.current?.master!==master)master.fill(0);throw e;}
    }catch(e){
     if(!cancelled){if(e instanceof Error&&e.message==='vault_locked')await forgetDevice(meta.context.userId);throw e;}
    }finally{device.master.fill(0);}
   }catch(e){if(!cancelled)setError(e instanceof Error?e.message:'connection');}
   finally{if(!cancelled)setOpening(false);}
  })();
  return()=>{cancelled=true;mounted.current=false;session.current?.master.fill(0);session.current=null;pendingRef.current?.master.fill(0);pendingRef.current?.recovery.fill(0);};
 },[]);
 const recoveryDownload=()=>{const p=pendingRef.current;if(p)download({format:'iwill-owner-recovery-v1',origin:location.origin,context:p.context,secret:b64(p.recovery)} satisfies RecoveryFile,'iwill-recovery-key.json');};
 const setup=(label:string)=>work(async()=>{
  if(!supported())throw Error('prf_unsupported');
  if(live.current.error)throw Error('local_storage');
  const state=await refresh();if(!mounted.current)return;if(state.exists)throw Error('already_created');
  const context={id:crypto.randomUUID(),userId:state.userId!,salt:b64(bytes(32))},master=bytes(32);
  try{
   const payload=await encryptLibrary(master,libraryOf(live.current.local),context);
   const start=await api('register/options',{});
   if(!mounted.current)throw Error('cancelled');
   const pass=await register(start.options,un64(context.salt),setRegistrationPhase);
   try{
    if(!mounted.current)throw Error('cancelled');
    const wrappedKey=await wrapMaster(master,pass.secret,context,'passkey');
    if(!mounted.current)throw Error('cancelled');
    const saved=await api('register/verify',{id:start.id,label,response:pass.response,vaultId:context.id,salt:context.salt,payload,wrappedKey});
    const activeMaster=new Uint8Array(master);
    try{await activate({context,master:activeMaster,grant:saved.grant});if(personal)await remember();}catch(e){if(session.current?.master!==activeMaster)activeMaster.fill(0);throw e;}
   }finally{pass.secret.fill(0);}
  }finally{master.fill(0);if(mounted.current)void refresh().catch(()=>{});}
 });
 const unlock=()=>work(async()=>{
  const s=await refresh();if(!s.context)throw Error('vault_unavailable');
  const start=await api('unlock/options',{}),pass=await authenticate(start.options,s.context.salt);
  try{const verified=await api('unlock/verify',{id:start.id,response:pass.response});const master=await unwrapMaster(verified.wrappedKey,pass.secret,s.context,'passkey');try{await activate({context:s.context,master,grant:verified.grant});if(personal)await remember();}catch(e){if(session.current?.master!==master)master.fill(0);throw e;}}finally{pass.secret.fill(0);}
 });
 const recover=(file?:File)=>work(async()=>{
  if(!file)return;if(file.size>10000)throw Error('wrong_recovery');
  const s=await refresh();if(!s.context)throw Error('vault_unavailable');
  const secret=parseRecovery(JSON.parse(await file.text()),s.context);
  try{const verified=await api('recover',{proof:await recoveryProof(secret,s.context)});const master=await unwrapMaster(verified.wrappedKey,secret,s.context,'recovery');try{await activate({context:s.context,master,grant:verified.grant});if(personal)await remember();}catch(e){if(session.current?.master!==master)master.fill(0);throw e;}}finally{secret.fill(0);}
 });
 const addKey=(label:string)=>work(async()=>{
  const s=session.current;if(!s)throw Error('vault_locked');
  const start=await api('register/options',{grant:s.grant}),pass=await register(start.options,un64(s.context.salt),setRegistrationPhase);
  try{if(!mounted.current||session.current!==s)throw Error('cancelled');const wrappedKey=await wrapMaster(s.master,pass.secret,s.context,'passkey');if(!mounted.current||session.current!==s)throw Error('cancelled');await api('register/verify',{id:start.id,label,response:pass.response,grant:s.grant,wrappedKey});await refresh();}finally{pass.secret.fill(0);}
 });
 const removeKey=(id:string)=>work(async()=>{const s=session.current;if(!s)throw Error('vault_locked');await api('remove-key',{grant:s.grant,id});if(s.deviceId){await forgetDevice(s.context.userId);lock();}await refresh();});
 const removeBackup=()=>work(async()=>{const s=session.current;if(!s)throw Error('vault_locked');await api('delete',{grant:s.grant});await forgetDevice(s.context.userId).catch(()=>{});lock();clearPending();await refresh();});
 const prepareRecovery=()=>{const s=session.current;if(!s)return;clearPending();const p={context:s.context,master:new Uint8Array(s.master),recovery:bytes(32)};pendingRef.current=p;setPending(p);};
 const replaceRecovery=()=>work(async()=>{
  const p=pendingRef.current,s=session.current;if(!p||!s)throw Error('vault_locked');
  const recoveryBox=await wrapMaster(p.master,p.recovery,p.context,'recovery');
  const proof=await recoveryProof(p.recovery,p.context);
  const recoveryHash=b64(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(proof))));
  if(!mounted.current||session.current!==s||pendingRef.current!==p)throw Error('cancelled');
  await api('recovery',{grant:s.grant,recoveryBox,recoveryHash});clearPending();if(s.deviceId){await forgetDevice(s.context.userId);lock();}await refresh();
 });

 return {trashGroup,state,error,status,registrationPhase,busy:busy||opening||status==='syncing',opening,personal,setPersonal,remembered,remember:()=>work(remember),disconnect,revokeDevice,deviceId:session.current?.deviceId,pending,unlocked,recoveryDownload,setup,unlock,recover,addKey,removeKey,lock,sync,refresh,clearPending,removeBackup,prepareRecovery,replaceRecovery};
}
export function OwnerBackup({vault,en,returnTo}:{vault:ReturnType<typeof useOwnerBackup>;en:boolean;returnTo?:StorageDestination}){
 const L=(ko:string,eng:string)=>en?eng:ko;
 const [downloaded,setDownloaded]=useState(false),[confirmed,setConfirmed]=useState(false);
 const upload=useRef<HTMLInputElement>(null);
 const {state,busy,pending,unlocked,status,error}=vault;
 const returnLabel=returnTo?.kind==='write'?L('작성으로 돌아가기','Back to writing'):returnTo?.kind==='letter'?L('편지지로 돌아가기','Back to letter paper'):returnTo?.kind==='will'?L('유언장으로 돌아가기','Back to will'):L('저장한 유언장으로 돌아가기','Back to saved wills');
 const messages:Record<string,string>={
  client_update_required:L('앱을 새로고침한 뒤 다시 동기화해주세요. 기존 글과 초안은 유지됩니다.','Reload the app, then sync again. Existing writing and drafts are kept.'),
  device_limit:L('자동 열기는 최대 16개 브라우저에 연결할 수 있습니다. 사용하지 않는 기기의 연결을 해제해주세요.','You can connect up to 16 browsers. Disconnect an unused device first.'),
  device_storage:L('이 브라우저에 자동 열기 정보를 보관하지 못했습니다. 패스키로 열기는 계속 사용할 수 있습니다. 일반 브라우징 모드와 저장 공간을 확인해주세요.','This browser could not store automatic access. You can still unlock with a passkey. Check regular browsing mode and available storage.'),
  prf_unsupported:L('이 환경에서는 패스키 암호화를 사용할 수 없습니다. 지원 브라우저를 사용하거나 기존 복구 키 파일로 열어주세요. 로컬 글은 그대로 사용할 수 있습니다.','Passkey encryption is unavailable here. Use a supported browser or an existing recovery key file. Local writing remains available.'),
  wrong_recovery:L('이 계정·주소·백업에 맞는 복구 키 파일인지 확인해주세요.','Check that the recovery key belongs to this account, site and backup.'),
  vault_locked:L('동기화 잠금이 해제되어야 합니다. 패스키나 복구 키로 다시 열어주세요.','Unlock sync again with your passkey or recovery key.'),
  vault_full:L('암호화 백업 용량 한도(약 900KB)를 초과했습니다. 로컬 글은 유지됩니다.','Encrypted backup exceeds its limit (about 900 KB). Local writing is unchanged.'),
  local_storage:L('기기 저장소를 확인해주세요. 기존 글을 지우지 말고 로컬 백업을 보관하세요.','Check device storage. Keep your existing writing and save a local backup.'),
  vault_conflict:L('다른 기기에서 저장 중입니다. 잠시 후 다시 동기화해주세요.','Another device is saving. Try syncing again shortly.'),
  key_limit:L('작성자 패스키는 최대 8개까지 등록할 수 있습니다.','You can register up to eight owner passkeys.'),
  already_created:L('이미 백업이 있습니다. 패스키로 열어주세요.','A backup already exists. Unlock it with your passkey.'),
 };
 return <section className="owner-backup" aria-labelledby="owner-sync-heading">
 <div className="sync-action-card">
 <h2 id="owner-sync-heading">{L('암호화 동기화','Encrypted sync')}</h2>
 {unlocked?<div className="sync-status-copy" role="status">
 <p className={`sync-result${status==='synced'&&!error?' is-complete':''}`}>{status==='synced'&&!error&&<Check size={20} aria-hidden="true"/>}{error?L('동기화를 완료하지 못했습니다','Sync could not finish'):status==='synced'?L('동기화 완료','Sync complete'):status==='syncing'?L('동기화 중…','Syncing…'):L('동기화 대기 중','Waiting to sync')}</p>
 <p>{error?L('이 기기에 저장된 글은 유지됩니다.','Writing saved on this device is kept.'):status==='synced'?L('저장한 유언장과 수정 초안이 최신 상태입니다.','Your saved wills and revision drafts are up to date.'):L('저장한 유언장과 수정 초안의 변경 사항을 확인하고 있습니다.','Checking changes to your saved wills and revision drafts.')}</p>
 </div>:<p>{vault.opening?L('이 기기의 동기화 연결을 확인하고 있습니다…','Checking this device’s sync connection…'):!state?L('동기화 연결 상태를 확인해주세요.','Check your sync connection.'):state.exists?L('패스키로 잠금을 해제하면 저장한 유언장과 수정 초안을 동기화합니다.','Unlock with your passkey to sync saved wills and revision drafts.'):L('다른 기기에서도 내 글을 안전하게 이어 쓰기 위해 패스키를 등록합니다. 서버에 보관된 데이터와 키만으로는 운영자도 글을 읽을 수 없습니다.','Register a passkey to continue your writing securely on other devices. Server data and keys alone cannot let the operator read it.')}</p>}
 {error&&<p className="action-feedback" role="alert">{messages[error]||L('완료하지 못했습니다. 인증과 연결을 확인한 뒤 다시 시도해주세요. 기존 글은 유지됩니다.','Could not finish. Check authentication and your connection, then retry. Existing writing is kept.')}</p>}
 {!unlocked&&!vault.opening&&<fieldset className="device-choice"><legend>{L('이 브라우저에서 글 열기','Open writing in this browser')}</legend>
 <label><input type="radio" name="owner-device-mode" checked={!vault.personal} disabled={busy} onChange={()=>vault.setPersonal(false)}/><span>{L('공용 기기 · 연결을 기억하지 않음','Shared device · don’t remember this connection')}</span></label>
 <label><input type="radio" name="owner-device-mode" checked={vault.personal} disabled={busy} onChange={()=>vault.setPersonal(true)}/><span>{L('개인 기기 · 한 번 인증 후 자동으로 열기','Personal device · verify once, then open automatically')}</span></label>
 <p className="small muted">{vault.personal?L('내 기기에서만 선택하세요. 로그인된 이 브라우저에 접근하는 사람도 글을 열 수 있습니다.','Choose only on your own device. Anyone with access to this signed-in browser can open your writing.'):L('공용 컴퓨터에서는 비공개 창을 사용하고, 이용 후 닫아주세요.','On a shared computer, use a private window and close it when finished.')}</p></fieldset>}
 {!state?<button disabled={busy} onClick={()=>void vault.refresh().catch(()=>{})}>{L('연결 다시 확인','Retry connection')}</button>:!state.exists?<>
 <button className="primary" disabled={busy} onClick={()=>void vault.setup(L('내 글 동기화','My writing sync'))}>{busy?L('패스키 확인 중…','Checking passkey…'):L('패스키로 동기화 시작','Start sync with a passkey')}</button>
 </>:null}
 {!state?.exists&&!busy&&<p className="small muted">{L('Face ID·Touch ID 등으로 등록합니다. 기기에 따라 암호화 준비를 위해 인증을 한 번 더 요청할 수 있습니다.','Register using Face ID, Touch ID or your device’s unlock method. Some devices ask you to verify once more to prepare encryption.')}</p>}
 {vault.registrationPhase&&<p className="action-feedback" role="status">{registrationMessage(en,vault.registrationPhase)}</p>}
 {pending&&unlocked&&<div className="backup-setup">
 <p>{L('복구 키는 패스키를 사용할 수 없을 때 글을 여는 선택형 수단입니다. 파일을 안전한 곳에 보관하고 다른 사람과 공유하지 마세요.','A recovery key is an optional way to open your writing when your passkeys are unavailable. Store the file safely and do not share it.')}</p>
 <button disabled={busy} onClick={()=>{vault.recoveryDownload();setDownloaded(true);}}>{L('복구 키 파일 다운로드','Download recovery key')}</button>
 <label className="backup-confirm"><input type="checkbox" checked={confirmed} disabled={!downloaded||busy} onChange={e=>setConfirmed(e.target.checked)}/><span>{L('복구 키를 안전한 곳에 보관했습니다.','I have stored the recovery key safely.')}</span></label>
 {state?.hasRecovery&&<p>{L('새 복구 키를 적용하면 이전 복구 키는 더 이상 사용할 수 없습니다.','Replacing the recovery key makes the previous key unusable.')}</p>}
 <div className="button-row"><button disabled={busy||!confirmed} onClick={()=>void vault.replaceRecovery()}>{state?.hasRecovery?L('새 복구 키 적용','Replace recovery key'):L('복구 키 사용하기','Enable recovery key')}</button><button disabled={busy} onClick={vault.clearPending}>{L('취소','Cancel')}</button></div></div>}
 {state?.exists&&!unlocked&&<>
 <div className="button-row"><button className="primary" disabled={busy} onClick={()=>void vault.unlock()}>{L('패스키로 동기화 잠금 해제','Unlock sync with passkey')}</button>{state.hasRecovery&&<button disabled={busy} onClick={()=>upload.current?.click()}>{L('복구 키로 열기','Use recovery key')}</button>}</div>

 </>}
 {unlocked&&<>
 <div className="button-row">{returnTo&&<a className="button sync-return" href={`#${returnTo.route}`}>← {returnLabel}</a>}<button disabled={busy||status==='syncing'} onClick={()=>void vault.sync()}>{L('지금 동기화','Sync now')}</button></div>
 </>}
 </div>
 {unlocked&&<>
 <details><summary>{L('이 기기의 연결','This device’s connection')}</summary>
 <p>{vault.remembered?L('개인 기기로 연결했습니다. 다음 로그인에도 자동으로 열립니다.','Connected as a personal device. Writing opens automatically on your next sign-in.'):L('공용 기기로 연결했습니다. 다시 방문하거나 15분간 사용하지 않으면 인증이 필요합니다.','Connected in shared mode. Verify again after returning or 15 minutes of inactivity.')}</p>
 <div className="button-row"><button disabled={busy||status==='syncing'} onClick={()=>void vault.disconnect()}>{vault.remembered?L('이 기기 연결 해제','Disconnect this device'):L('동기화 잠그기','Lock sync')}</button>{!vault.remembered&&<button disabled={busy||status==='syncing'} onClick={()=>void vault.remember()}>{L('개인 기기로 연결','Connect as a personal device')}</button>}</div>
 <p className="small muted">{L('연결을 해제해도 이미 이 브라우저에 저장된 글은 남습니다. 개인 기기에서는 이 브라우저에 접근하는 사람도 글을 열 수 있습니다.','Disconnecting does not erase writing already saved here. Anyone with access to a personal browser can open your writing.')}</p></details>
 <details><summary>{L('기기 변경과 패스키 관리','Devices & passkeys')}</summary><p>{L('새 기기에서 같은 Google 계정으로 로그인한 뒤, 동기화된 패스키 또는 복구 키 파일로 열어주세요. 복구 키로 열었다면 새 작성자 패스키를 등록하세요.','Sign in to the same Google account on your new device, then use a synced passkey or the recovery key file. After recovery, register a new owner passkey.')}</p>
 <p>{L('자동으로 열리는 개인 기기','Personal devices with automatic access')}</p><ul className="backup-key-list">{state?.devices?.map(d=><li key={d.id}><span>{d.label}{d.id===vault.deviceId?' · '+L('이 브라우저','This browser'):''} · {new Intl.DateTimeFormat(en?'en':'ko',{dateStyle:'medium'}).format(d.created_at)}</span><button disabled={busy} onClick={()=>void vault.revokeDevice(d.id)}>{L('연결 해제','Disconnect')}</button></li>)}</ul>
 <p className="small muted">{L('연결 해제는 이후 동기화를 차단합니다. 이미 기기에 저장된 글은 지우지 않습니다. 작성자 패스키를 해제하거나 복구 키를 변경하면 모든 개인 기기를 다시 연결해야 합니다.','Disconnecting stops future sync; it does not erase writing already saved on a device. Revoking an owner passkey or replacing a recovery key disconnects all personal devices.')}</p>
 <button disabled={busy||(state?.keys?.length??0)>=8} onClick={()=>{const label=prompt(L('이 패스키를 구분할 이름 (예: iCloud 암호)','Name this passkey (e.g. iCloud Passwords)'));if(label?.trim())void vault.addKey(label.slice(0,80));}}>{L('작성자 패스키 추가','Add owner passkey')}</button>
 <ul className="backup-key-list">{state?.keys?.map(k=><li key={k.id}><span>{k.label} · {new Intl.DateTimeFormat(en?'en':'ko',{dateStyle:'medium'}).format(k.created_at)}</span>{state.keys!.length>1&&<button disabled={busy} onClick={()=>{if(confirm(L('이 작성자 패스키의 백업 접근 권한을 해제할까요? 수신인 패스키는 유지됩니다.','Revoke this owner passkey’s backup access? Recipient passkeys are unchanged.')))void vault.removeKey(k.id);}}>{L('접근 해제','Revoke access')}</button>}</li>)}</ul>
 </details><details><summary>{L('복구 키 (선택)','Recovery key (optional)')}</summary><p>{state?.hasRecovery?L('복구 키가 설정되어 있습니다. 기존 파일을 계속 사용할 수 있습니다.','A recovery key is configured. Your existing file remains valid.'):L('복구 파일 없이도 동기화를 사용할 수 있습니다. 모든 패스키를 잃을 경우를 대비해 복구 키를 추가할 수 있습니다.','Sync works without a recovery file. You can add a recovery key in case you lose all your passkeys.')}</p>
 <button disabled={busy||!!pending} onClick={()=>{setDownloaded(false);setConfirmed(false);vault.prepareRecovery();}}>{state?.hasRecovery?L('복구 키 다시 발급','Replace recovery key'):L('복구 키 추가 (선택)','Add recovery key (optional)')}</button></details>
 <details><summary>{L('서버 백업 삭제','Delete server backup')}</summary><p>{L('이 기기의 글·수신인 패스키·자동 전달용 암호문은 유지합니다. 작성자 백업과 그 접근 키만 서버에서 삭제합니다.','Local writing, recipient passkeys and automatic-sharing ciphertext are kept. Only the owner backup and its access keys are deleted from the server.')}</p><button disabled={busy||status==='syncing'} onClick={()=>{if(confirm(L('서버의 작성자 백업을 삭제할까요? 이 기기의 글은 유지되지만 다른 기기에서는 백업을 가져올 수 없습니다.','Delete your owner backup from the server? Local writing stays, but other devices cannot retrieve this backup.')))void vault.removeBackup();}}>{L('서버 백업 삭제','Delete server backup')}</button></details>
 </>}
 <input ref={upload} type="file" accept=".json,application/json" hidden onChange={e=>{void vault.recover(e.target.files?.[0]);e.target.value='';}}/>
 <details><summary>{L('암호화와 복구 안내','Encryption & recovery')}</summary><p>{L('저장본과 수정 초안은 기기에서 암호화합니다. 서버의 데이터와 키만으로는 글을 열 수 없습니다. 새 글 작성창의 초안은 이 기기에만 남습니다. 수신인과 자동 전달 설정은 별개입니다.','Saved wills and revision drafts are encrypted on your device. Server data and keys alone cannot open them. The new-writing draft stays on this device. Recipients and automatic sharing are separate.')}</p><p>{L('브라우저 데이터를 지우거나 비공개 창을 닫으면 다시 연결해야 합니다. 모든 패스키를 잃으면 복구 키가 있어야 서버의 글을 열 수 있습니다. 복구 키는 잠금을 연 뒤 선택해서 추가할 수 있습니다.','Reconnect after clearing browser data or closing a private window. If all passkeys are lost, a recovery key is required to open server copies. You can optionally add one after unlocking.')}</p></details>

 </section>;
}
