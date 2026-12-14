import {describe,it,expect,vi} from 'vitest';
import {buildNoticeMessage,renderNotice,sendGmailNotice,type NoticeKind} from '../worker/gmail';
const origin='https://legacy.example.org';
const env={APP_ORIGIN:origin,GMAIL_SENDER:'test@gmail.com',GMAIL_SEND_ENABLED:'true',GMAIL_TEST_RECIPIENTS:'receiver@example.com',GMAIL_CLIENT_ID:'client',GMAIL_CLIENT_SECRET:'secret',GMAIL_REFRESH_TOKEN:'refresh'};
const n={kind:'test' as const,locale:'ko' as const,recipient:'receiver@example.com'};
describe('dedicated Gmail notices',()=>{
 it('cannot send a supplied will, key, subject, body or arbitrary link',()=>{
  for(const locale of ['ko','en'] as const)for(const kind of ['test','invitation','warning','reminder','release'] as NoticeKind[]){
   const result=renderNotice(origin,{...n,locale,kind,recipientId:'recipient-id',invitationToken:'a'.repeat(43),...{body:'PRIVATE_WILL',subject:'PRIVATE_TITLE',key:'PRIVATE_KEY',actionUrl:'https://evil.invalid'}});
   expect(JSON.stringify(result)).not.toMatch(/PRIVATE_|evil.invalid/);
   expect(result.text).toContain(origin+'/#faq');expect(result.text).toContain(origin+'/#about');
  }
 });
 it('rejects header injection and foreign origins',()=>{
  expect(()=>buildNoticeMessage(env,{...n,recipient:'x@example.com\r\nBcc: victim@example.com'})).toThrow();
  expect(()=>renderNotice(origin+'/evil',n)).toThrow();
  expect(()=>buildNoticeMessage({...env,GMAIL_SENDER:'bad\r\n@gmail.com'},n)).toThrow();
 });
 it('never contacts Google while disabled or not allowlisted',async()=>{
  const f=vi.fn();await expect(sendGmailNotice({...env,GMAIL_SEND_ENABLED:'false'},n,f)).rejects.toThrow('gmail_disabled');
  await expect(sendGmailNotice({...env,GMAIL_TEST_RECIPIENTS:''},n,f)).rejects.toThrow('recipient_not_allowlisted');expect(f).not.toHaveBeenCalled();
 });
 it('sends UTF-8 MIME using only token refresh and send APIs',async()=>{
  const f=vi.fn().mockResolvedValueOnce(Response.json({access_token:'access'})).mockResolvedValueOnce(Response.json({id:'message'}));
  expect(await sendGmailNotice(env,n,f)).toEqual({id:'message',status:'accepted'});
  const mime=Buffer.from(JSON.parse(f.mock.calls[1][1].body).raw,'base64url').toString();
  expect(mime).toContain('Content-Type: text/plain; charset=UTF-8');expect(mime).not.toContain('attachment');
  const body=Buffer.from(mime.split('\r\n\r\n')[1],'base64').toString();expect(body).toContain('메일 연결');
 });
 it('does not retry an ambiguous send or leak provider errors',async()=>{
  const f=vi.fn().mockResolvedValueOnce(Response.json({access_token:'access'})).mockRejectedValueOnce(Error('provider secret'));
  await expect(sendGmailNotice(env,n,f)).rejects.toThrow('gmail_send_uncertain');expect(f).toHaveBeenCalledTimes(2);
 });
 it('requires reconnection on failed token refresh',async()=>{
  const f=vi.fn().mockResolvedValueOnce(Response.json({error:'invalid_grant'},{status:400}));
  await expect(sendGmailNotice(env,n,f)).rejects.toThrow('gmail_reconnect_required');expect(f).toHaveBeenCalledTimes(1);
 });
});
