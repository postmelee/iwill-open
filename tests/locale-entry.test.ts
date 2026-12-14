import {describe,expect,it} from 'vitest';
import ko from '../domain-entry/index.html?raw';
import en from '../domain-entry/en/index.html?raw';
import {detectBrowserLocale,parseLocaleParam,resolveInitialLocale,stripLocaleParam} from '../shared/locale';

describe('landing-to-app locale resolution',()=>{
 it('prioritizes explicit ?lang=ko|en over stored and browser language',()=>{
  expect(resolveInitialLocale({search:'?lang=en',stored:'ko',languages:['ko-KR','ko']})).toBe('en');
  expect(resolveInitialLocale({search:'?lang=ko',stored:'en',languages:['en-US','en']})).toBe('ko');
  expect(parseLocaleParam('?lang=fr')).toBeNull();
  expect(resolveInitialLocale({search:'?lang=fr',stored:'en',languages:['ko-KR']})).toBe('en');
 });

 it('falls back to stored preference, then browser language, then ko',()=>{
  expect(resolveInitialLocale({search:'',stored:'en',languages:['ko-KR']})).toBe('en');
  expect(resolveInitialLocale({search:'',stored:'ko',languages:['en-US']})).toBe('ko');
  expect(resolveInitialLocale({search:'',stored:null,languages:['en-US','ko-KR']})).toBe('en');
  expect(resolveInitialLocale({search:'',stored:null,languages:['ja-JP']})).toBe('en');
  expect(resolveInitialLocale({search:'',stored:null,languages:['ko-KR','en-US']})).toBe('ko');
  expect(detectBrowserLocale([], 'en-GB')).toBe('en');
  expect(detectBrowserLocale([], 'ko')).toBe('ko');
  expect(detectBrowserLocale([], '')).toBe('ko');
 });

 it('strips only the lang query parameter while preserving pathname, other params, and hash',()=>{
  expect(stripLocaleParam('/','?lang=en','#write')).toBe('/#write');
  expect(stripLocaleParam('/','?lang=ko','#privacy')).toBe('/#privacy');
  expect(stripLocaleParam('/','?auth=region_unavailable&lang=en','#write')).toBe('/?auth=region_unavailable#write');
  expect(stripLocaleParam('/','?auth=failed','#write')).toBeNull();
  expect(stripLocaleParam('/','','#home')).toBeNull();
 });

 it('keeps locale-aware write, overview, and policy links on both landing pages',()=>{
  for(const target of ['?lang=ko#write','?lang=ko#home','?lang=ko#privacy','?lang=ko#terms']){
   expect(ko).toContain(`https://iwill.email/${target}`);
  }
  for(const target of ['?lang=en#write','?lang=en#home','?lang=en#privacy','?lang=en#terms']){
   expect(en).toContain(`https://iwill.email/${target}`);
  }
  expect(ko).toContain('https://github.com/postmelee/iwill-open');
  expect(en).toContain('https://github.com/postmelee/iwill-open');
 });
});
