import {mailSuppressed} from './mail-safety';
import {calendarDate,nextCalendarDate,DAY_MS} from '../shared/calendar';
import {validReminderPreferences} from '../shared/reminders';
import {mailInsert,dispatchMail,mailAllowed,type MailEnv} from './private-mail';
export type ReminderKind='reflection'|'checkin';
const kinds:ReminderKind[]=['reflection','checkin'];
const q=(e:MailEnv,s:string,...a:unknown[])=>e.DB.prepare(s).bind(...a);
const failures="('failed','bounced','suppressed','complained')";
export async function reminderPreferences(e:MailEnv,user:string){
 const row=await q(e,'SELECT * FROM private_reminder_settings WHERE user_id=?',user).first<any>();
 const old= row||await q(e,'SELECT timezone,reflection_days,reflection_months,checkin_days,checkin_months FROM settings WHERE user_id=?',user).first<any>();
 const value={revision:row?.revision||null,timezone:old?.timezone||'Asia/Seoul',reflection_enabled:!!row?.reflection_enabled,checkin_enabled:!!row?.checkin_enabled,reflection_days:old?.reflection_days||30,reflection_months:old?.reflection_months??1,checkin_days:old?.checkin_days||7,checkin_months:old?.checkin_months||0};
 const failed=row?await q(e,`SELECT DISTINCT kind FROM private_mail_status WHERE user_id=? AND schedule_id=? AND delivery_status IN ${failures}`,user,row.revision).all<{kind:string}>():{results:[]};
 return {...value,next_reflection_at:row?.reflection_enabled?row.next_reflection_at:null,next_checkin_at:row?.checkin_enabled?row.next_checkin_at:null,paused:failed.results.map(r=>r.kind)};
}
// Quick opt-in accepts no writing or sharing fields. Never restart paused mail.
export async function enableReflection(e:MailEnv,user:string,input:{revision:unknown;reflection_days:number;reflection_months:number},now:number){
 const current=await reminderPreferences(e,user);
 if(!input||current.revision!==input.revision||current.reflection_enabled||current.paused.length)throw Error('reminder_settings_changed');
 await saveReminderPreferences(e,user,{...current,reflection_enabled:true,reflection_days:input.reflection_days,reflection_months:input.reflection_months},now,true);
 return reminderPreferences(e,user);
}
export async function saveReminderPreferences(e:MailEnv,user:string,v:unknown,now:number,quick=false){
 if(!validReminderPreferences(v))throw Error('invalid_reminder_settings');
 const owner=await q(e,'SELECT email FROM users WHERE id=?',user).first<{email:string}>();
 if((v.reflection_enabled||v.checkin_enabled)&&(!owner||!mailAllowed(e,owner.email)))throw Error('recipient_not_allowlisted');
 if((v.reflection_enabled||v.checkin_enabled)&&owner&&await mailSuppressed(e,owner.email,'checkin'))throw Error('mail_suppressed');
 if((v.reflection_enabled||v.checkin_enabled)&&(e.MAIL_SEND_ENABLED!=='true'||!e.RESEND_API_KEY))throw Error('mail_not_connected');
 const old=await q(e,'SELECT * FROM private_reminder_settings WHERE user_id=?',user).first<any>();
 if((old?.revision||null)!==v.revision)throw Error('reminder_settings_changed');
 const paused=old?(await reminderPreferences(e,user)).paused:[];
 if(quick&&old&&(paused.length||await q(e,"SELECT 1 FROM private_mail_status WHERE user_id=? AND schedule_id=? AND status='pending' LIMIT 1",user,old.revision).first()))throw Error('reminder_settings_changed');
 const columns=['timezone','reflection_enabled','reflection_days','reflection_months','checkin_enabled','checkin_days','checkin_months'] as const;
 if(old&&!paused.length&&columns.every(k=>typeof v[k]==='boolean'?Number(v[k])===old[k]:v[k]===old[k]))return;
 const revision=crypto.randomUUID();
 const dates=kinds.flatMap(k=>{
  const same=old&&!paused.includes(k)&&old.timezone===v.timezone&&!!old[k+'_enabled']===v[`${k}_enabled`]&&old[k+'_days']===v[`${k}_days`]&&old[k+'_months']===v[`${k}_months`];
  const anchor=same?old[k+'_anchor']:now;
  return [anchor,same?old['next_'+k+'_at']:v[`${k}_months`]?calendarDate(anchor,v[`${k}_months`],v.timezone):anchor+v[`${k}_days`]*DAY_MS];
 });
 await e.DB.batch([
  q(e,`INSERT INTO private_reminder_settings (user_id,revision,timezone,reflection_enabled,reflection_days,reflection_months,checkin_enabled,checkin_days,checkin_months,reflection_anchor,next_reflection_at,checkin_anchor,next_checkin_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET revision=excluded.revision,timezone=excluded.timezone,reflection_enabled=excluded.reflection_enabled,reflection_days=excluded.reflection_days,reflection_months=excluded.reflection_months,checkin_enabled=excluded.checkin_enabled,checkin_days=excluded.checkin_days,checkin_months=excluded.checkin_months,reflection_anchor=excluded.reflection_anchor,next_reflection_at=excluded.next_reflection_at,checkin_anchor=excluded.checkin_anchor,next_checkin_at=excluded.next_checkin_at WHERE private_reminder_settings.revision IS ? AND private_reminder_settings.next_reflection_at IS ? AND private_reminder_settings.next_checkin_at IS ?`,user,revision,...columns.map(k=>typeof v[k]==='boolean'?Number(v[k]):v[k]),...dates,v.revision,old?.next_reflection_at??null,old?.next_checkin_at??null),
  q(e,"UPDATE private_mail_outbox SET status='cancelled',notice='' WHERE user_id=? AND schedule_id IS NOT NULL AND schedule_id<>? AND status='pending' AND EXISTS (SELECT 1 FROM private_reminder_settings WHERE user_id=? AND revision=?)",user,revision,user,revision),
  q(e,'UPDATE settings SET timezone=? WHERE user_id=? AND EXISTS (SELECT 1 FROM private_reminder_settings WHERE user_id=? AND revision=?)',v.timezone,user,user,revision)
 ]);
 const current=await q(e,'SELECT revision FROM private_reminder_settings WHERE user_id=?',user).first<{revision:string}>();
 if(current?.revision!==revision)throw Error('reminder_settings_changed');
}
/** Independent of recipient passkeys and sharing snapshots. Missed runs coalesce into one notice. */
export async function recurringNoticeTick(e:MailEnv,u:{id:string;clock_offset:number}){
 if(e.MAIL_SEND_ENABLED!=='true')return;
 const s=await q(e,'SELECT s.*,u.email,u.locale FROM private_reminder_settings s JOIN users u ON s.user_id=u.id WHERE s.user_id=?',u.id).first<any>();
 if(!s)return;
 const now=Date.now()+u.clock_offset;
 for(const kind of kinds){
  const due=s['next_'+kind+'_at'];
  if(!s[kind+'_enabled']||due>now)continue;
  const blocked=await q(e,`SELECT id FROM private_mail_status WHERE user_id=? AND schedule_id=? AND kind=? AND (status='pending' OR delivery_status IN ${failures}) LIMIT 1`,u.id,s.revision,kind).first();
  if(blocked)continue;
  const event=`recurring-${s.revision}-${kind}-${due}`;
  const guard=`EXISTS (SELECT 1 FROM private_reminder_settings WHERE user_id=? AND revision=? AND ${kind}_enabled=1 AND next_${kind}_at=?)`;
  const args=[u.id,s.revision,due];
  const next=s[kind+'_months']?nextCalendarDate(s[kind+'_anchor'],s[kind+'_months'],now,s.timezone):due+(Math.floor((now-due)/(s[kind+'_days']*DAY_MS))+1)*s[kind+'_days']*DAY_MS;
  const insert=await mailInsert(e,u.id,{kind,locale:s.locale==='ko'?'ko':'en',recipient:s.email},event,null,null,guard,args,{id:s.revision,due});
  await e.DB.batch([insert,q(e,`UPDATE private_reminder_settings SET next_${kind}_at=? WHERE user_id=? AND revision=? AND next_${kind}_at=?`,next,...args)]);
 }
 await dispatchMail(e,u.id);
}

/** User-triggered preview: fixed notice to the authenticated owner; never advances schedules. */
export async function previewReminder(e:MailEnv,user:string,kind:unknown){
 if(kind!=='reflection'&&kind!=='checkin')throw Error('invalid_reminder_kind');
 if(e.MAIL_SEND_ENABLED!=='true'||!e.RESEND_API_KEY)throw Error('mail_not_connected');
 const owner=await q(e,'SELECT email,locale FROM users WHERE id=?',user).first<{email:string;locale:string}>();
 if(!owner||!mailAllowed(e,owner.email))throw Error('recipient_not_allowlisted');
 const id=`preview-${user}-${kind}-${Math.floor(Date.now()/3600000)}`;
 await (await mailInsert(e,user,{kind,locale:owner.locale==='ko'?'ko':'en',recipient:owner.email},id)).run();
 await dispatchMail(e,user,fetch,id);
 return await q(e,'SELECT status,delivery_status FROM private_mail_status WHERE id=? AND user_id=?',id,user).first<{status:string;delivery_status:string}>();
}
