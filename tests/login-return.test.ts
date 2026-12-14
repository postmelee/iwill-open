import {expect,it} from 'vitest';
import {loginReturn} from '../shared/login-return';
it('preserves known app destinations and rejects arbitrary redirects',()=>{
 expect(loginReturn('storage')).toBe('storage');
 expect(loginReturn('versions')).toBe('versions');expect(loginReturn('settings')).toBe('settings');
 for(const value of ['https://evil.example','//evil.example','#settings',undefined,null,'private-receive/key'])expect(loginReturn(value)).toBe('write');
});
it('preserves only validated storage entry context through sign-in',()=>{
 expect(loginReturn('storage?from=write')).toBe('storage?from=write');
 expect(loginReturn('storage?from=versions')).toBe('storage?from=versions');
 expect(loginReturn('storage?from=https%3A%2F%2Fevil.example')).toBe('storage');
 expect(loginReturn('storage?from=write&from=versions')).toBe('storage');
});
