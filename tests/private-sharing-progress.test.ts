import {describe,it,expect} from 'vitest';
import {privateSharingStage,type SharingJob} from '../src/private/SharingOverview';
const day=86400000, activity=1700000000000;
const job:SharingJob={inactivity_days:90,grace_days:7,activity_at:activity,warning_at:null,reminder_at:null,released_at:null};
describe('private sharing progress',()=>{
 it('shows no current stage when sharing is off',()=>expect(privateSharingStage(null,activity,activity+100*day)).toBe(-1));
 it('separates waiting from a due notice',()=>{expect(privateSharingStage(job,activity,activity+89*day)).toBe(0);expect(privateSharingStage(job,activity,activity+90*day)).toBe(1);});
 it('does not infer release from elapsed time',()=>expect(privateSharingStage({...job,warning_at:activity+90*day},activity,activity+120*day)).toBe(2));
 it('shows a new check-in immediately even before the scheduler resets a warning',()=>expect(privateSharingStage({...job,warning_at:activity+90*day},activity+91*day,activity+91*day)).toBe(0));
 it('keeps an already released will available after later activity',()=>expect(privateSharingStage({...job,released_at:activity+98*day},activity+99*day,activity+99*day)).toBe(3));
});
