import {useEffect,useState} from 'react';
import {Check} from 'lucide-react';
import {IntervalField} from '../IntervalField';
import {savedTitle} from '../../shared/writing';
import {validReminderPreferences,type ReminderPreferences} from '../../shared/reminders';
import {request} from './passkey';

type Schedule=ReminderPreferences & {next_reflection_at:number|null;paused:string[]};

export function ReflectionPrompt({en,onDismiss}:{en:boolean;onDismiss:()=>void}){
 const L=(ko:string,eng:string)=>en?eng:ko;
 const [schedule,setSchedule]=useState<Schedule>();
 const [interval,setIntervalValue]=useState({reflection_days:180,reflection_months:6});
 const [busy,setBusy]=useState(false);
 const [failed,setFailed]=useState(false);
 useEffect(()=>{
  let active=true;
  request('owner/reminders').then(value=>{if(active)setSchedule(value);})
   .catch(()=>{if(active)setFailed(true);});
  return ()=>{active=false;};
 },[]);
 const manage=<a href="#settings">{L('알림과 전달 설정','Manage reminders')}</a>;
 if(failed||schedule?.paused.length)return <p className="small" role="status">
  {failed?L('다시 읽기 알림 상태를 확인해주세요.','Please check your reminder settings.'):L('일시 중지된 알림이 있습니다.','Some reminders are paused.')} {manage}
 </p>;
 if(!schedule)return null;
 if(schedule.reflection_enabled)return <p className="small reflection-next" role="status">
  <Check aria-hidden="true" size={16}/>{L('다음 다시 읽기 메일 · ','Next reading reminder · ')}
  {savedTitle('',schedule.next_reflection_at!,schedule.timezone,en?'en':'ko')} ({schedule.timezone}) {manage}
 </p>;
 const valid=validReminderPreferences({...schedule,...interval});
 return <section className="sync-action-card reflection-prompt" aria-labelledby="reflection-title">
  <h2 id="reflection-title">{L('이 마음을 언제 다시 읽어볼까요?','When would you like to read this again?')}</h2>
  <p>{L('선택한 주기마다 내 이메일로 저장 목록 링크를 보내드려요. 모든 저장본에 공통으로 적용됩니다.','Get a recurring email with a link to your saved writing. One schedule covers all your saved wills.')}</p>
  <fieldset disabled={busy}>
   <IntervalField name="reflection_days" title={L('다시 읽기 주기','Remind me')} help="" value={interval.reflection_days} months={interval.reflection_months} L={L} onChange={(days,months=0)=>setIntervalValue({reflection_days:days,reflection_months:months})}/>
   <div className="button-row">
    <button type="button" className="primary" disabled={!valid||busy} onClick={async()=>{
     if(!valid||busy)return;
     setBusy(true);
     try{setSchedule(await request('owner/reminders/reflection',{revision:schedule.revision,...interval}));}
     catch{setFailed(true);}
     finally{setBusy(false);}
    }}>{busy?L('설정 중…','Saving…'):L('다시 읽기 알림 받기','Turn on reminders')}</button>
    <button type="button" className="text-link" onClick={onDismiss}>{L('다음에 설정하기','Maybe later')}</button>
   </div>
  </fieldset>
 </section>;
}
