import {it,expect} from 'vitest';
import {calendarDate,nextCalendarDate,DAY_MS} from '../shared/calendar';
import {validateSettings} from '../worker/domain';
const t=(v:string)=>Date.parse(v+'+09:00');
it('clamps January 31 to February then restores March 31',()=>{
 const anchor=t('2027-01-31T09:00:00');
 expect(calendarDate(anchor,1)).toBe(t('2027-02-28T09:00:00'));
 expect(nextCalendarDate(anchor,1,t('2027-02-28T09:00:00'))).toBe(t('2027-03-31T09:00:00'));
});
it('preserves leap-day anchors over years',()=>{
 const anchor=t('2024-02-29T00:15:00');
 expect(calendarDate(anchor,12)).toBe(t('2025-02-28T00:15:00'));
 expect(calendarDate(anchor,48)).toBe(t('2028-02-29T00:15:00'));
});
it('uses calendar quarters, including year rollover and Korea date boundaries',()=>{
 const anchor=t('2027-11-30T00:05:00');
 expect(calendarDate(anchor,3)).toBe(t('2028-02-29T00:05:00'));
 expect(calendarDate(anchor,6)).toBe(t('2028-05-30T00:05:00'));
});
it('skips missed calendar occurrences without changing the anchor',()=>{
 const anchor=t('2027-01-31T09:00:00');
 expect(nextCalendarDate(anchor,1,t('2027-06-02T12:00:00'))).toBe(t('2027-06-30T09:00:00'));
 expect(nextCalendarDate(anchor,3,t('2028-02-01T12:00:00'))).toBe(t('2028-04-30T09:00:00'));
 expect(calendarDate(anchor,1)).not.toBe(anchor+30*DAY_MS);
});
it('validates calendar units and keeps inactivity longer than the longest check-in period',()=>{
 const s={reflection_days:365,reflection_months:12,checkin_days:30,checkin_months:1,inactivity_days:32,grace_days:7};
 expect(validateSettings(s)).toBe(true);
 expect(validateSettings({...s,inactivity_days:31})).toBe(false);
 expect(validateSettings({...s,reflection_months:1})).toBe(false);
 expect(validateSettings({...s,reflection_months:-1})).toBe(false);
 expect(validateSettings({...s,reflection_months:0})).toBe(true);
});
it('keeps Pacific wall time across spring and fall DST',()=>{
 const zone='America/Los_Angeles';
 expect(calendarDate(Date.parse('2027-02-28T09:00:00-08:00'),1,zone)).toBe(Date.parse('2027-03-28T09:00:00-07:00'));
 expect(calendarDate(Date.parse('2027-10-28T09:00:00-07:00'),1,zone)).toBe(Date.parse('2027-11-28T09:00:00-08:00'));
});
it('resolves missing and repeated Pacific clock times consistently',()=>{
 const zone='America/Los_Angeles';
 expect(calendarDate(Date.parse('2027-02-14T02:30:00-08:00'),1,zone)).toBe(Date.parse('2027-03-14T03:30:00-07:00'));
 expect(calendarDate(Date.parse('2027-10-07T01:30:00-07:00'),1,zone)).toBe(Date.parse('2027-11-07T01:30:00-07:00'));
});
it('preserves Pacific month-end and leap-day anchors',()=>{
 const zone='America/Los_Angeles',anchor=Date.parse('2028-01-31T23:30:00-08:00');
 expect(calendarDate(anchor,1,zone)).toBe(Date.parse('2028-02-29T23:30:00-08:00'));
 expect(nextCalendarDate(anchor,1,Date.parse('2028-02-29T23:30:00-08:00'),zone)).toBe(Date.parse('2028-03-31T23:30:00-07:00'));
 expect(calendarDate(Date.parse('2028-02-29T09:00:00-08:00'),12,zone)).toBe(Date.parse('2029-02-28T09:00:00-08:00'));
});
