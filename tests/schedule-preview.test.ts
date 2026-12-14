import {expect,it} from 'vitest';
import {upcomingEvents} from '../src/schedule-preview';
import {DAY} from '../worker/domain';
import type {Settings} from '../src/types';
const s:Settings={timezone:'Asia/Seoul',reflection_months:0,checkin_months:0,reflection_anchor:0,checkin_anchor:0,reflection_days:30,checkin_days:7,inactivity_days:90,grace_days:7,armed:1,version_mode:'fixed',version_id:'v1',next_reflection_at:30*DAY,next_checkin_at:7*DAY,warning_at:null,last_reminder_at:null,released_at:null};
it('shows saved recurring deadlines and conditional escalation in date order',()=>{
 expect(upcomingEvents(s,0,0).map(e=>[e.kind,e.at/DAY])).toEqual([['checkin',7],['reflection',30],['warning',90],['reminder',93],['release',97]]);
});
it('omits recipient deadlines when sharing is off or complete',()=>{
 expect(upcomingEvents({...s,armed:0},0,0).map(e=>e.kind)).toEqual(['checkin','reflection']);
 expect(upcomingEvents({...s,released_at:100*DAY},0,110*DAY)).toHaveLength(2);
});
it('does not promise an immediate release after a delayed warning or reminder',()=>{
 expect(upcomingEvents(s,0,200*DAY).find(e=>e.kind==='release')?.at).toBe(207*DAY);
 expect(upcomingEvents({...s,warning_at:90*DAY},0,200*DAY).find(e=>e.kind==='release')?.at).toBe(201*DAY);
 expect(upcomingEvents({...s,warning_at:90*DAY,last_reminder_at:200*DAY},0,200*DAY).find(e=>e.kind==='release')?.at).toBe(201*DAY);
});
