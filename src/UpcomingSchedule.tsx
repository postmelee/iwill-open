import type {State} from './types';
import {upcomingEvents,type UpcomingEvent} from './schedule-preview';
export function UpcomingSchedule({data,L,date}:{data:State;L:(ko:string,en:string)=>string;date:(n:number)=>string}){
 const labels={reflection:L('유언장 다시 읽기','Review your will'),checkin:L('안부 확인','Check-in'),warning:L('전달 예고','Sharing notice'),reminder:L('추가 안부 확인','Final check-in'),release:L('수신인에게 전달','Share with recipients')};
 const scheduled=upcomingEvents(data.settings,data.user.last_activity_at,data.now);
 const order:UpcomingEvent['kind'][]=['checkin','reflection','warning','reminder','release'];
 const recorded:Partial<Record<UpcomingEvent['kind'],number|null>>={warning:data.settings.warning_at,reminder:data.settings.last_reminder_at,release:data.settings.released_at};
 return <section className="upcoming-schedule" aria-labelledby="upcoming-title">
  <h3 id="upcoming-title">{L('다음 일정','Upcoming schedule')}</h3>
  <p>{data.settings.timezone} · {L('현재 저장된 설정 기준입니다. 월·년 주기는 기준일을 유지하고, 없는 날짜는 말일로 조정합니다.','Based on saved settings. Monthly and yearly schedules keep their anchor date, using the last day when needed.')}</p>
  <dl>{order.map(kind=>{
   const event=scheduled.find(event=>event.kind===kind);
   const completed=recorded[kind]!=null;
   const at=recorded[kind]??event?.at;
   return <div key={kind}>
    <dt>{labels[kind]}</dt>
    <dd>{at!=null?<><time dateTime={new Date(at).toISOString()}>{date(at)}</time>{completed?<span className="badge neutral">{L('완료','Completed')}</span>:at<=data.now?<span className="badge neutral">{L('실행 대기','Due')}</span>:event?.estimated&&<span className="badge neutral">{L('예상','Estimated')}</span>}</>:<span className="muted">{data.settings.released_at?L('예정 없음 · 전달 완료','Not scheduled · sharing complete'):L('설정되지 않음','Not scheduled')}</span>}</dd>
   </div>;
  })}</dl>
  <p>{L('전달 예상일은 활동이 없을 때를 기준으로 합니다. 실제 예고·추가 확인 시점에 따라 늦어질 수 있습니다.','Sharing estimates assume no new activity. Delayed notices or reminders can postpone sharing.')}</p>
  <p>{L('로컬에서는 시간 시뮬레이션 실행 시 메일 미리보기가 생성됩니다.','Locally, running the time simulation generates email previews.')}{data.user.clock_offset!==0&&<> {L('시뮬레이션 시각','Simulation time')}: {date(data.now)}.</>}</p>
 </section>;
}
