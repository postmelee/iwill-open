import {renderNotice,type Notice} from './mail-notice';

export type ResendEnv={
 APP_ORIGIN:string;
 APP_ENV?:string;
 PUBLIC_MAIL_ENABLED?:string;
 RESEND_API_KEY?:string;
 MAIL_SEND_ENABLED?:string;
 MAIL_TEST_RECIPIENTS?:string;
};

/** Public delivery is explicit; missing/mistyped environments remain deny-by-default. */
export function mailAllowed(e:ResendEnv,email:string){
 const allowed=(e.MAIL_TEST_RECIPIENTS||'').split(',').map(s=>s.trim().toLowerCase()).filter(Boolean);
 if(allowed.length)return allowed.includes(email.trim().toLowerCase());
 return e.APP_ENV==='production'&&e.PUBLIC_MAIL_ENABLED==='true';
}

/** Keep incoming mail at the root domain on Cloudflare; Resend only handles sending. */
export function resendMessage(e:ResendEnv,n:Notice){
 const {subject,text}=renderNotice(e.APP_ORIGIN,n);
 return {from:'iwill <notify@iwill.email>',to:[n.recipient],reply_to:'hello@iwill.email',subject,text};
}

/** Stable event ID must be reused on retry. Resend's deduplication window is 24 hours. */
export async function sendResendNotice(e:ResendEnv,n:Notice,eventId:string,fetcher:typeof fetch=fetch){
 if(e.MAIL_SEND_ENABLED!=='true')throw Error('mail_disabled');
 if(!mailAllowed(e,n.recipient))throw Error('recipient_not_allowlisted');
 if(!/^[a-zA-Z0-9_-]{1,120}$/.test(eventId))throw Error('invalid_mail_event');
 const payload=resendMessage(e,n);
 if(!e.RESEND_API_KEY)throw Error('mail_not_connected');
 let response:Response;
 try{
  response=await fetcher('https://api.resend.com/emails',{
   method:'POST',signal:AbortSignal.timeout(20000),headers:{Authorization:`Bearer ${e.RESEND_API_KEY}`,'Content-Type':'application/json','Idempotency-Key':`iwill/${eventId}`},
   body:JSON.stringify(payload)
  });
 }catch{throw Error('mail_send_uncertain');}
 if(!response.ok)throw Error(response.status===429?'mail_rate_limited':response.status>=500?'mail_send_uncertain':'mail_send_rejected');
 let result:{id?:string};try{result=await response.json();}catch{throw Error('mail_send_uncertain');}
 if(typeof result.id!=='string'||!result.id)throw Error('mail_send_uncertain');
 return {id:result.id,status:'accepted' as const};
}
