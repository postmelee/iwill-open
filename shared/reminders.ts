import {calendarMonths} from './calendar';
import {validTimezone} from './timezone';
export type ReminderPreferences={revision:string|null;timezone:string;reflection_enabled:boolean;reflection_days:number;reflection_months:number;checkin_enabled:boolean;checkin_days:number;checkin_months:number};
export function validReminderPreferences(v:any):v is ReminderPreferences {
 if(!v||!validTimezone(v.timezone)||(v.revision!==null&&(typeof v.revision!=='string'||v.revision.length>100)))return false;
 return (['reflection','checkin'] as const).every(k=>typeof v[k+'_enabled']==='boolean'&&Number.isInteger(v[k+'_days'])&&v[k+'_days']>=1&&v[k+'_days']<=(k==='reflection'?365:90)&&Number.isInteger(v[k+'_months'])&&(v[k+'_months']===0||v[k+'_months']===calendarMonths[v[k+'_days']]));
}
