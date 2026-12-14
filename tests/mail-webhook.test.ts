import {it,expect,vi} from 'vitest';
import {Webhook} from 'svix';
import {receiveMailWebhook} from '../worker/mail-webhook';
const secret='whsec_'+btoa('x'.repeat(32));
const raw=JSON.stringify({type:'email.bounced',data:{email_id:'provider',to:['private@example.com'],subject:'PRIVATE',bounce:{message:'PRIVATE_DETAIL'}}});
function req(body=raw,date=new Date(),signature?:string){return new Request('https://iwill.example/api/mail/webhook',{method:'POST',body,headers:{'svix-id':'event','svix-timestamp':String(Math.floor(date.getTime()/1000)),'svix-signature':signature||new Webhook(secret).sign('event',date,raw)}});}
function env(){const run=vi.fn().mockResolvedValue({});const bind=vi.fn().mockReturnValue({run});return {RESEND_WEBHOOK_SECRET:secret,DB:{prepare:vi.fn().mockReturnValue({bind})} as any,bind};}
it('rejects absent configuration, forged/tampered/stale signatures before database access',async()=>{
 const e=env();expect((await receiveMailWebhook(req(),{...e,RESEND_WEBHOOK_SECRET:undefined})).status).toBe(503);
 for(const r of [req(raw,new Date(),'v1,fake'),req(raw+' '),req(raw,new Date(Date.now()-600000))])expect((await receiveMailWebhook(r,e)).status).toBe(400);
 expect(e.bind).not.toHaveBeenCalled();
});
it('persists only verified event identifiers and outcome, never raw content',async()=>{
 const e=env();expect((await receiveMailWebhook(req(),e)).status).toBe(204);
 expect(e.bind.mock.calls[0].slice(0,4)).toEqual(['event','provider','bounced',3]);
 expect(JSON.stringify(e.bind.mock.calls)).not.toMatch(/PRIVATE|private@example/);
});
