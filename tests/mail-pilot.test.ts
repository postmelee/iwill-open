import {describe,it,expect,vi} from 'vitest';
import {Hono} from 'hono';
import {privateOwner} from '../worker/private';
const app=new Hono<any>();
app.use('*',async(c,next)=>{c.set('user',{id:'tester'});await next();});app.route('/',privateOwner);
const DB={prepare:(sql:string)=>({bind:()=>({first:async()=>sql.includes('FROM users')?{email:'owner@example.com',locale:'en'}:null,run:async()=>({meta:{changes:1}})})})};
const env={DB,ENCRYPTION_KEY:btoa('a'.repeat(32)),APP_ENV:'staging',TEST_TOOLS_ENABLED:'true',APP_ORIGIN:'https://iwill.example',MAIL_SEND_ENABLED:'true',RESEND_API_KEY:'fake',MAIL_TEST_RECIPIENTS:'owner@example.com,hello@iwill.email'};
const request=(body:any,e:any=env)=>app.request('/test/mail',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)},e);
describe('pilot mail tests',()=>{
 it('is disabled outside staging or without explicit enablement',async()=>{
  expect((await request({target:'self'},{...env,APP_ENV:'production'})).status).toBe(403);
  for(const path of ['/test/mail','/test/advance','/test/reset','/test/bounce'])expect((await app.request(path,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'},{...env,TEST_TOOLS_ENABLED:'false',MAIL_DIAGNOSTICS:'true'})).status).toBe(403);
  expect((await request({target:'self'},{...env,MAIL_SEND_ENABLED:'false'})).status).toBe(403);
 });
 it('rejects arbitrary destinations',async()=>{expect((await request({target:'someone@example.com'})).status).toBe(400);});
 it('ignores supplied private content and uses fixed targets and stable keys',async()=>{
  const fetcher=vi.spyOn(globalThis,'fetch').mockResolvedValue(Response.json({id:'test'}));
  try{
   await request({target:'routing',recipient:'evil@example.com',body:'PRIVATE',key:'SECRET'});
   await request({target:'routing'});
   const first=fetcher.mock.calls[0][1]!;const payload=JSON.parse(String(first.body));
   expect(payload.to).toEqual(['hello@iwill.email']);expect(String(first.body)).not.toMatch(/PRIVATE|SECRET|evil@example/);
   expect(first.headers).toEqual(fetcher.mock.calls[1][1]!.headers);
  }finally{fetcher.mockRestore();}
 });
});
