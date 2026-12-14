import {describe,it,expect} from 'vitest';
import {canonicalResponse} from '../worker/canonical-origin';
const origin='https://iwill.email';
describe('domain cutover after test-data reset',()=>{
 it('serves the canonical app and keeps local tests working',()=>{
  expect(canonicalResponse(new Request(origin+'/api/config'),origin)).toBeNull();
  expect(canonicalResponse(new Request('http://localhost:8787/api/config'),'http://localhost:8787')).toBeNull();
 });
 it('does not forward old OAuth codes or invitation tokens',()=>{
  const r=canonicalResponse(new Request('https://legacy.example.org/?token=secret#private-receive/secret'),origin)!;
  expect(r.status).toBe(302);expect(r.headers.get('location')).toBe(origin+'/#home');
  expect(r.headers.get('cache-control')).toBe('no-store');
  expect(canonicalResponse(new Request('https://legacy.example.org/api/auth/callback?code=old'),origin)!.status).toBe(410);
 });
 it('blocks old-origin API access, mutations, and unconfigured hosts',()=>{
  for(const method of ['GET','POST','DELETE'])expect(canonicalResponse(new Request('https://legacy.example.org/api/state',{method}),origin)!.status).toBe(410);
  expect(canonicalResponse(new Request('https://unknown.example/api/config'),origin)!.status).toBe(404);
 });
 it('only preserves POST on the exact existing signed webhook endpoint',()=>{
  expect(canonicalResponse(new Request('https://legacy.example.org/api/mail/webhook',{method:'POST'}),origin)).toBeNull();
  expect(canonicalResponse(new Request('https://legacy.example.org/api/mail/webhook'),origin)!.status).toBe(410);
  expect(canonicalResponse(new Request('https://evil.example/api/mail/webhook',{method:'POST'}),origin)!.status).toBe(404);
 });
});
