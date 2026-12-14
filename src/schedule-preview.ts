import {DAY} from '../worker/domain';
import type {Settings} from './types';
export type UpcomingEvent={kind:'reflection'|'checkin'|'warning'|'reminder'|'release';at:number;estimated:boolean};
export function upcomingEvents(s:Settings,lastActivity:number,now:number):UpcomingEvent[]{
 const events:UpcomingEvent[]=[{kind:'reflection',at:s.next_reflection_at,estimated:false},{kind:'checkin',at:s.next_checkin_at,estimated:false}];
 if(!s.armed||s.released_at)return events.sort((a,b)=>a.at-b.at);
 const warning=s.warning_at??Math.max(now,lastActivity+s.inactivity_days*DAY);
 if(!s.warning_at)events.push({kind:'warning',at:lastActivity+s.inactivity_days*DAY,estimated:true});
 const reminder=s.last_reminder_at??Math.max(now,warning+Math.max(1,Math.floor(s.grace_days/2))*DAY);
 if(!s.last_reminder_at)events.push({kind:'reminder',at:reminder,estimated:true});
 events.push({kind:'release',at:Math.max(warning+s.grace_days*DAY,reminder+DAY),estimated:true});
 return events.sort((a,b)=>a.at-b.at);
}
