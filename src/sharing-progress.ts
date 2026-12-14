import {DAY} from '../worker/domain';
import type {Settings} from './types';
export function sharingStage(s:Settings,lastActivity:number,now:number):number {
 if(s.released_at)return 3;
 if(!s.armed)return -1;
 if(s.warning_at)return 2;
 return now>=lastActivity+s.inactivity_days*DAY?1:0;
}
