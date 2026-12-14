import {renderNotice,validMailAddress,type Notice} from './mail-notice';
export {renderNotice,type Notice,type NoticeKind} from './mail-notice';
/** Dedicated operator Gmail only. Never pass stored delivery bodies or will objects here. */
export type GmailEnv={APP_ORIGIN:string;GMAIL_SEND_ENABLED?:string;GMAIL_SENDER?:string;GMAIL_TEST_RECIPIENTS?:string;GMAIL_CLIENT_ID?:string;GMAIL_CLIENT_SECRET?:string;GMAIL_REFRESH_TOKEN?:string};
const base64=(s:string)=>{const bytes=new TextEncoder().encode(s);let out='';for(const b of bytes)out+=String.fromCharCode(b);return btoa(out);};
export function buildNoticeMessage(e:GmailEnv,n:Notice){
 if(!e.GMAIL_SENDER||!validMailAddress(e.GMAIL_SENDER)||!e.GMAIL_SENDER.toLowerCase().endsWith('@gmail.com'))throw Error('invalid_sender');
 const {subject,text}=renderNotice(e.APP_ORIGIN,n);
 const mime=[`From: iwill <${e.GMAIL_SENDER}>`,`To: ${n.recipient}`,`Subject: =?UTF-8?B?${base64(subject)}?=`,'MIME-Version: 1.0','Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',base64(text).match(/.{1,76}/g)!.join('\r\n')].join('\r\n');
 return base64(mime).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
}
/** One attempt only: Gmail send has no idempotency key; ambiguous failures must not auto-retry. */
export async function sendGmailNotice(e:GmailEnv,n:Notice,fetcher:typeof fetch=fetch){
 if(e.GMAIL_SEND_ENABLED!=='true')throw Error('gmail_disabled');
 const allowed=(e.GMAIL_TEST_RECIPIENTS||'').split(',').map(s=>s.trim().toLowerCase()).filter(Boolean);
 if(!allowed.includes(n.recipient.toLowerCase()))throw Error('recipient_not_allowlisted');
 const raw=buildNoticeMessage(e,n);
 if(!e.GMAIL_CLIENT_ID||!e.GMAIL_CLIENT_SECRET||!e.GMAIL_REFRESH_TOKEN)throw Error('gmail_not_connected');
 const auth=await fetcher('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({client_id:e.GMAIL_CLIENT_ID,client_secret:e.GMAIL_CLIENT_SECRET,refresh_token:e.GMAIL_REFRESH_TOKEN,grant_type:'refresh_token'})});
 if(!auth.ok)throw Error('gmail_reconnect_required');
 const token=await auth.json() as {access_token?:string};if(!token.access_token)throw Error('gmail_reconnect_required');
 let response:Response;
 try{response=await fetcher('https://gmail.googleapis.com/gmail/v1/users/me/messages/send',{method:'POST',headers:{Authorization:`Bearer ${token.access_token}`,'Content-Type':'application/json'},body:JSON.stringify({raw})});}catch{throw Error('gmail_send_uncertain');}
 if(!response.ok)throw Error(response.status>=500?'gmail_send_uncertain':'gmail_send_rejected');
 const result=await response.json() as {id?:string};if(!result.id)throw Error('gmail_send_uncertain');
 return {id:result.id,status:'accepted' as const}; // API acceptance is not proof of inbox delivery.
}
