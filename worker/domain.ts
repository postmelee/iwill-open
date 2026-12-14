import {calendarMonths,maxCheckinDays} from '../shared/calendar';
import {intervalRules} from '../shared/intervals';
export const DAY = 86_400_000;
export type Schedule = {
 reflection_months?:number; checkin_months?:number; reflection_anchor?:number; checkin_anchor?:number;
 reflection_days: number; checkin_days: number; inactivity_days: number; grace_days: number;
 armed: number; version_id: string | null; version_mode: 'fixed' | 'latest'; next_reflection_at: number; next_checkin_at: number;
 warning_at: number | null; last_reminder_at: number | null; released_at: number | null;
};
export type Step = 'reflection' | 'checkin' | 'warning' | 'reminder' | 'release';
export function plan(s: Schedule, lastActivity: number, now: number): Step[] {
 const result: Step[] = [];
 if (now >= s.next_reflection_at) result.push('reflection');
 if (now >= s.next_checkin_at) result.push('checkin');
 if (!s.armed || (s.version_mode !== 'latest' && !s.version_id) || s.released_at) return result;
 if (now < lastActivity + s.inactivity_days * DAY) return result;
 // A missed scheduler run never skips warnings. Grace starts when warning is created.
 if (!s.warning_at) return [...result, 'warning'];
 if (!s.last_reminder_at && now >= s.warning_at + Math.max(1, Math.floor(s.grace_days / 2)) * DAY)
   return [...result, 'reminder'];
 // Even after downtime there must be at least a day after the last reminder.
 if (s.last_reminder_at && now >= s.warning_at + s.grace_days * DAY && now >= s.last_reminder_at + DAY)
   return [...result, 'release'];
 return result;
}
export function validateSettings(v: Record<string, unknown>) {
 for (const [key,{min,max}] of Object.entries(intervalRules))
   if (!Number.isInteger(v[key]) || Number(v[key]) < min || Number(v[key]) > max) return false;
 for(const name of ['reflection','checkin']){
  const months=v[`${name}_months`]??0;
  if(!Number.isInteger(months)||Number(months)<0||(months!==0&&calendarMonths[Number(v[`${name}_days`])]!==months))return false;
 }
 return Number(v.inactivity_days) > maxCheckinDays(Number(v.checkin_days),Number(v.checkin_months)||0);
}
