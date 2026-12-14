import {savedTitle} from '../../shared/writing';
export type SharingJob={inactivity_days:number;grace_days:number;activity_at:number;warning_at:number|null;reminder_at:number|null;released_at:number|null};
export function privateSharingStage(job:SharingJob|null,lastActivity:number,now:number){
 if(!job)return -1;
 if(job.released_at)return 3;
 if(job.warning_at&&job.activity_at===lastActivity)return 2;
 return now>=lastActivity+job.inactivity_days*86400000?1:0;
}
export function SharingOverview({state,en,timezone}:{state:{job:SharingJob|null;lastActivityAt:number;now:number}|null;en:boolean;timezone:string}){
 const L=(ko:string,eng:string)=>en?eng:ko;
 const job=state?.job,stage=state?privateSharingStage(job||null,state.lastActivityAt,state.now):-1;
 const steps=[
  [L('활동 확인','Activity confirmed'),L('글 저장 · 안부 확인','Save or check in')],
  [job?L(`${job.inactivity_days}일 무응답`,`${job.inactivity_days} days inactive`):L('무응답 기한','Inactivity period'),L('내게 전달 예고','Notice sent to you')],
  [job?L(`${job.grace_days}일 유예`,`${job.grace_days} days grace`):L('추가 유예기간','Grace period'),L('추가 확인 후 대기','Reminder and wait')],
  [L('유언장 전달','Share your will'),L('수신인이 패스키로 열기','Recipients open with a passkey')],
 ];
 const statuses=[L('무응답 기한까지 대기 중','Waiting for inactivity deadline'),L('전달 예고 처리 대기','Sharing notice is due'),L('유예기간 · 응답 대기 중','Grace period · awaiting response'),L('전달 조건 충족 · 수신인 열람 가능','Released · recipients may open')];
 return <section className="sharing-flow" aria-labelledby="sharing-flow-title">
  <div className="flow-heading"><h2 id="sharing-flow-title">{L('자동 전달 과정','Automatic sharing process')}</h2><span className="badge neutral">{!state?L('확인 중','Loading'):stage===3?L('열람 가능','Available'):job?L('자동 전달 켜짐','Sharing on'):L('자동 전달 꺼짐','Sharing off')}</span></div>
  <p className="flow-context">{L('현재 적용 중인 전달 설정입니다. 아래에서 변경한 뒤 저장해주세요.','This is your current sharing plan. Save changes below to apply them.')}</p>
  <ol className="delivery-progress">{steps.map(([title,description],i)=><li key={i} className={stage===i?'is-current':stage>i?'is-complete':''} aria-current={stage===i?'step':undefined}><span className="progress-node" aria-hidden="true">{stage>i?'✓':i+1}</span><div className="progress-copy"><strong>{title}</strong><span>{description}</span>{stage===i&&<span className="progress-current">{L('현재 단계','Current step')}</span>}</div></li>)}</ol>
  {stage>=0&&<p className="progress-status" role="status">{statuses[stage]}</p>}
  <p>{L('전달 전에 안부를 확인하면 대기가 취소되고 기간이 다시 시작됩니다. 이메일이 반송되거나 도착이 확인되지 않으면 다음 단계로 진행하지 않습니다.','Checking in before release restarts the inactivity period. Bounced or unconfirmed notices prevent progress to the next stage.')}</p>
  {state&&job&&stage<2&&<p className="sharing-next">{L('다음 전달 예고 기준: ','Next notice due: ')}{savedTitle('',state.lastActivityAt+job.inactivity_days*86400000,timezone,en?'en':'ko')}</p>}
 </section>;
}
