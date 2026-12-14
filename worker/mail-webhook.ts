import {suppressFailedAddress} from './mail-safety';
import {Webhook} from 'svix';
type Env={DB:D1Database;ENCRYPTION_KEY?:string;RESEND_WEBHOOK_SECRET?:string};
const outcomes:Record<string,[string,number]>={
 'email.delivered':['delivered',2],
 'email.delivery_delayed':['delayed',1],
 'email.bounced':['bounced',3],
 'email.failed':['failed',3],
 'email.suppressed':['suppressed',3],
 'email.complained':['complained',4],
};
export async function receiveMailWebhook(request:Request,e:Env){
 if(!e.RESEND_WEBHOOK_SECRET)return Response.json({error:'not_configured'},{status:503});
 const raw=await request.text();if(new TextEncoder().encode(raw).length>150000)return new Response(null,{status:413});
 const id=request.headers.get('svix-id')||'';
 let event:any;
 try{
  new Webhook(e.RESEND_WEBHOOK_SECRET).verify(raw,{
   'svix-id':id,'svix-timestamp':request.headers.get('svix-timestamp')||'',
   'svix-signature':request.headers.get('svix-signature')||''
  });
  event=JSON.parse(raw);
 }catch{return Response.json({error:'invalid_signature'},{status:400});}
 const result=outcomes[event?.type];if(!result)return new Response(null,{status:204});
 const provider=event?.data?.email_id;
 if(typeof provider!=='string'||provider.length>200||!id||id.length>200)return new Response(null,{status:400});
 // Events may arrive before the send request returns; join by provider_id later.
 // Duplicate/reordered notifications cannot downgrade bounce/complaint to delivered.
 await e.DB.prepare('INSERT OR IGNORE INTO private_mail_receipts(id,provider_id,outcome,priority,received_at) VALUES (?,?,?,?,?)').bind(id,provider,result[0],result[1],Date.now()).run();
 if(e.ENCRYPTION_KEY&&['bounced','complained','suppressed'].includes(result[0]))await suppressFailedAddress({...e,ENCRYPTION_KEY:e.ENCRYPTION_KEY},provider);
 return new Response(null,{status:204});
}
