import type {Settings,State} from './types';
import {sharingStage} from './sharing-progress';
export function SharingProgress({settings,data,changed,L}:{settings:Settings;data:State;changed:boolean;L:(ko:string,en:string)=>string}){
 const stage=changed?-1:sharingStage(data.settings,data.user.last_activity_at,data.now);
 const days=(n:number)=>Number.isFinite(n)?L(`${n}일`,`${n} days`):'—';
 const steps=[
  [L('활동 확인','Activity confirmed'),L('글 저장 · 안부 확인','Save or check in')],
  [L(`${days(settings.inactivity_days)} 무응답`,`${days(settings.inactivity_days)} inactive`),L('내게 전달 예고','Notice sent to you')],
  [L(`${days(settings.grace_days)} 유예`,`${days(settings.grace_days)} grace`),L('추가 확인 후 대기','Reminder and wait')],
  [L('유언장 전달','Share your will'),L('동의한 수신인에게','With confirmed recipients')],
 ];
 const current=[L('무응답 기한까지 대기 중','Waiting for inactivity deadline'),L('전달 예고 실행 대기','Sharing notice is due'),L('유예기간 · 응답 대기 중','Grace period · awaiting response'),L('전달 완료','Sharing complete')];
 return <section className="sharing-flow" aria-labelledby="sharing-flow-title">
  <div className="flow-heading"><h2 id="sharing-flow-title">{L('자동 전달 과정','Automatic sharing process')}</h2><span className="badge neutral">{changed?L('설정 미리보기','Settings preview'):stage===3?L('전달 완료','Shared'):settings.armed?L('자동 전달 켜짐','Sharing on'):L('자동 전달 꺼짐','Sharing off')}</span></div>
  <p className="flow-context">{changed?L('수정 중인 설정입니다. 저장 전에는 실제 진행 상태에 반영되지 않습니다.','Unsaved settings. These changes do not affect the actual progress until saved.'):L('현재 저장된 설정과 실제 진행 상태입니다.','Your saved settings and actual progress.')}</p>
  <ol className="delivery-progress">
   {steps.map(([title,description],i)=><li key={i} className={stage===i?'is-current':stage>i?'is-complete':''} aria-current={stage===i?'step':undefined}>
    <span className="progress-node" aria-hidden="true">{stage>i?'✓':i+1}</span>
    <div className="progress-copy"><strong>{title}</strong><span>{description}</span>{stage===i&&<span className="progress-current">{L('현재 단계','Current step')}</span>}</div>
   </li>)}
  </ol>
  {(changed||stage>=0)&&<p className="progress-status" role="status">{changed?L('저장 후 진행 상태를 표시합니다.','Progress appears after saving.'):current[stage]}</p>}
  <p>{L('전달 전에 활동이 확인되면 대기가 취소되고 기간이 다시 시작됩니다.','Activity before sharing cancels the pending release and restarts the inactivity period.')}</p>
 </section>;
}
