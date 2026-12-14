import {describe,it,expect} from 'vitest';
import {searchEntries,searchExcerpt,type SearchEntry} from '../src/search';
const entries:SearchEntry[]=[
 {id:'settings',title:'알림과 전달 설정',body:'회고 메일과 안부 확인 주기를 설정합니다.',keywords:'reminders settings',route:'settings',kind:'page'},
 {id:'write',title:'유언장 작성',body:'초안을 저장합니다.',keywords:'write will',route:'write',kind:'page'},
 {id:'v1',title:'가족에게',body:'고마운 기억을 기록합니다.',route:'versions',kind:'version'},
];
describe('local search',()=>{
 it('shows only navigation pages for an empty query',()=>expect(searchEntries(entries,'').map(e=>e.id)).toEqual(['settings','write']));
 it('supports Korean and English keywords without case sensitivity',()=>{
  expect(searchEntries(entries,'안부')[0].id).toBe('settings');
  expect(searchEntries(entries,'REMINDERS')[0].id).toBe('settings');
 });
 it('requires every search word and includes private records supplied by the session',()=>{
  expect(searchEntries(entries,'안부 주기')).toHaveLength(1);
  expect(searchEntries(entries,'안부 가족')).toHaveLength(0);
  expect(searchEntries(entries,'기억')[0].id).toBe('v1');
  expect(searchEntries(entries.filter(e=>e.kind==='page'),'기억')).toHaveLength(0);
 });
 it('keeps excerpts short around a match',()=>{
  const text='앞'.repeat(200)+'찾는단어'+'뒤'.repeat(200);
  const result=searchExcerpt(text,'찾는단어');
  expect(result).toContain('찾는단어');
  expect(result.length).toBeLessThanOrEqual(152);
 });
});
