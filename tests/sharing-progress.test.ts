import {it,expect} from 'vitest';
import {sharingStage} from '../src/sharing-progress';
import {DAY} from '../worker/domain';
import type {Settings} from '../src/types';
const s={armed:1,inactivity_days:90,warning_at:null,released_at:null} as Settings;
it('shows no active stage when disabled, even after the deadline',()=>expect(sharingStage({...s,armed:0},0,100*DAY)).toBe(-1));
it('distinguishes waiting, notice due, and an actual grace period',()=>{
 expect(sharingStage(s,0,89*DAY)).toBe(0);
 expect(sharingStage(s,0,90*DAY)).toBe(1);
 expect(sharingStage({...s,warning_at:90*DAY},0,99*DAY)).toBe(2);
});
it('only shows completion after a recorded release',()=>{
 expect(sharingStage({...s,released_at:99*DAY},0,100*DAY)).toBe(3);
});
