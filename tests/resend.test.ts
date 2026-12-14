import {describe,it,expect,vi} from 'vitest';
import {resendMessage,sendResendNotice,mailAllowed} from '../worker/resend';
const e={APP_ORIGIN:'https://legacy.example.org',MAIL_SEND_ENABLED:'true',MAIL_TEST_RECIPIENTS:'receiver@example.com',RESEND_API_KEY:'test-secret'};
const n={kind:'test' as const,locale:'ko' as const,recipient:'receiver@example.com'};
describe('Resend notices',()=>{
 it('sends only fixed notices, never will text, attachments, keys or caller links',()=>{
  for(const locale of ['ko','en'] as const)for(const kind of ['test','reflection','checkin'] as const){
   const message=resendMessage(e,{...n,locale,kind,...{body:'PRIVATE_BODY',title:'PRIVATE_TITLE',key:'PRIVATE_KEY',attachments:['PRIVATE_IMAGE'],actionUrl:'https://evil.invalid'}});
   expect(JSON.stringify(message)).not.toMatch(/PRIVATE_|evil.invalid|attachments/);
   expect(message.from).toBe('iwill <notify@iwill.email>');expect(message.reply_to).toBe('hello@iwill.email');
   expect(message.text).toContain('/#faq');
  }
 });
 it('blocks network calls before explicitly enabled, configured and allowlisted',async()=>{
  const f=vi.fn();
  await expect(sendResendNotice({...e,MAIL_SEND_ENABLED:'false'},n,'event',f)).rejects.toThrow('mail_disabled');
  await expect(sendResendNotice({...e,MAIL_TEST_RECIPIENTS:''},n,'event',f)).rejects.toThrow('recipient_not_allowlisted');
  await expect(sendResendNotice({...e,RESEND_API_KEY:''},n,'event',f)).rejects.toThrow('mail_not_connected');
  expect(f).not.toHaveBeenCalled();
 });
 it('uses a stable deduplication key and no Gmail authentication',async()=>{
  const f=vi.fn().mockResolvedValue(Response.json({id:'message'}));
  expect(await sendResendNotice(e,n,'event-1',f)).toEqual({id:'message',status:'accepted'});
  expect(f.mock.calls[0][0]).toBe('https://api.resend.com/emails');
  expect(f.mock.calls[0][1].headers['Idempotency-Key']).toBe('iwill/event-1');
 });
 it('does not retry or expose provider responses on failures',async()=>{
  for(const [status,error] of [[429,'mail_rate_limited'],[500,'mail_send_uncertain'],[403,'mail_send_rejected']] as const){
   const f=vi.fn().mockResolvedValue(new Response('secret provider detail',{status}));
   await expect(sendResendNotice(e,n,'event',f)).rejects.toThrow(error);expect(f).toHaveBeenCalledTimes(1);
  }
 });
});

it('opens delivery only with both production mode and explicit public mail, preserving nonempty allowlists',async()=>{
 const base={...e,MAIL_TEST_RECIPIENTS:''};
 const send=vi.fn().mockResolvedValue(Response.json({id:'public-message'}));
 for(const env of [base,{...base,APP_ENV:'production'},{...base,APP_ENV:'staging',PUBLIC_MAIL_ENABLED:'true'},{...base,APP_ENV:'prod',PUBLIC_MAIL_ENABLED:'true'}]){
  expect(mailAllowed(env,n.recipient)).toBe(false);
  await expect(sendResendNotice(env,n,'public',send)).rejects.toThrow('recipient_not_allowlisted');
 }
 expect(send).not.toHaveBeenCalled();
 const publicEnv={...base,APP_ENV:'production',PUBLIC_MAIL_ENABLED:'true'};
 expect(mailAllowed(publicEnv,n.recipient)).toBe(true);
 await expect(sendResendNotice(publicEnv,n,'public',send)).resolves.toEqual({id:'public-message',status:'accepted'});
 expect(mailAllowed({...publicEnv,MAIL_TEST_RECIPIENTS:'other@example.com'},n.recipient)).toBe(false);
});
