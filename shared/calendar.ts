import {Temporal} from '@js-temporal/polyfill';
import {DEFAULT_TIMEZONE} from './timezone';
export const DAY_MS=86_400_000;
export const calendarMonths:Record<number,number>={30:1,60:2,90:3,180:6,365:12};
const zoned=(instant:number,zone:string)=>Temporal.Instant.fromEpochMilliseconds(instant).toZonedDateTimeISO(zone);
export function calendarDate(anchor:number,months:number,timeZone=DEFAULT_TIMEZONE):number {
 // Work from the original local date: clamp month ends without losing the anchor.
 // Compatible disambiguation moves gaps forward and chooses the first overlap.
 return zoned(anchor,timeZone).toPlainDateTime().add({months},{overflow:'constrain'})
  .toZonedDateTime(timeZone,{disambiguation:'compatible'}).epochMilliseconds;
}
export function nextCalendarDate(anchor:number,months:number,after:number,timeZone=DEFAULT_TIMEZONE):number {
 const a=zoned(anchor,timeZone),b=zoned(after,timeZone);
 let step=Math.max(1,Math.floor(((b.year-a.year)*12+b.month-a.month)/months));
 while(calendarDate(anchor,step*months,timeZone)<=after)step++;
 return calendarDate(anchor,step*months,timeZone);
}
export function maxCheckinDays(days:number,months:number){return months?({1:31,2:62,3:92}[months]??months*31):days;}
