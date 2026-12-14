import {describe,it,expect} from 'vitest';
import {revisionTitle,savedTitle,matchingSavedWill,writingContext} from '../shared/writing';
describe('writing titles',()=>{
 it('uses selected timezone across date boundaries and Pacific DST',()=>{
  const winter=Date.parse('2026-01-01T07:30:00Z');
  expect(savedTitle('',winter,'America/Los_Angeles','en')).toContain('Dec 31, 2025');
  expect(savedTitle('  ',winter,'Asia/Seoul','en')).toContain('Jan 1, 2026');
  expect(savedTitle('',Date.parse('2026-07-01T07:30:00Z'),'America/Los_Angeles','en')).toContain('12:30 AM');
  expect(savedTitle(' My title ',winter,'Asia/Seoul','en')).toBe('My title');
 });
 it('uses minute precision in Korean and English',()=>{
  for(const locale of ['ko','en']) {
   const first=savedTitle('',Date.parse('2026-07-01T07:30:01Z'),'Asia/Seoul',locale);
   expect(first).toBe(savedTitle('',Date.parse('2026-07-01T07:30:59Z'),'Asia/Seoul',locale));
   expect(first).not.toBe(savedTitle('',Date.parse('2026-07-01T07:31:00Z'),'Asia/Seoul',locale));
   expect(first).not.toMatch(/\d{2}:\d{2}:\d{2}/);
  }
 });
 it('adds only one suffix across repeated edits and language changes',()=>{
  expect(revisionTitle('기록','ko')).toBe('기록 · 수정본');
  expect(revisionTitle('기록 · 수정본 · Revised','ko')).toBe('기록 · 수정본');
  expect(revisionTitle('기록 · 수정본','en')).toBe('기록 · Revised');
  expect(revisionTitle('a'.repeat(80),'en')).toHaveLength(80);
 });
});

describe('saved draft recognition',()=>{
 const record={id:'saved',title:'My will',content:'A thought.\n',createdAt:Date.parse('2026-10-23T08:00:00Z')};
 it('recognizes an existing save regardless of list order and trimmed title',()=>{
  expect(matchingSavedWill({title:' My will ',content:record.content},[{...record,id:'other',content:'Other'},record],'Asia/Seoul')).toBe(record);
 });
 it('allows title-only and body-only edits, but recognizes undo',()=>{
  expect(matchingSavedWill({title:'New title',content:record.content},[record],'Asia/Seoul')).toBeUndefined();
  expect(matchingSavedWill({title:record.title,content:'A thought.'},[record],'Asia/Seoul')).toBeUndefined();
  expect(matchingSavedWill(record,[record],'Asia/Seoul')).toBe(record);
 });
 it('recognizes blank-title saves using their original timestamp in either language',()=>{
  for(const locale of ['ko','en']){
   const automatic={...record,title:savedTitle('',record.createdAt,'Asia/Seoul',locale)};
   expect(matchingSavedWill({title:' ',content:record.content},[automatic],'Asia/Seoul')).toBe(automatic);
  }
  expect(matchingSavedWill({title:'',content:record.content},[record],'Asia/Seoul')).toBeUndefined();
 });
 it('never marks an empty draft as saved',()=>{
  expect(matchingSavedWill({title:'My will',content:'  '},[{...record,content:'  '}],'Asia/Seoul')).toBeUndefined();
 });
});

describe('writing context',()=>{
 const record={id:'a',title:'Same title',content:'Original',createdAt:1000};
 it('does not infer editing from a matching title alone',()=>{
  expect(writingContext({title:record.title,content:'New writing'},[record],'UTC').mode).toBe('new');
 });
 it('keeps revision identity after renaming and reopening',()=>{
  const draft={title:'Renamed',content:'Changed',draftSourceId:'a',draftUpdatedAt:2000};
  expect(writingContext(draft,[record],'UTC')).toMatchObject({mode:'revision',timestamp:2000,timestampKind:'edited',source:record});
 });
 it('uses saved timestamps only when no edit time is known',()=>{
  expect(writingContext(record,[record],'UTC')).toMatchObject({mode:'saved',timestamp:1000,timestampKind:'saved'});
  expect(writingContext({...record,draftUpdatedAt:2000},[record],'UTC')).toMatchObject({mode:'saved',timestamp:2000,timestampKind:'edited'});
 });
 it('does not invent timestamps or sources for old drafts',()=>{
  expect(writingContext({title:'',content:'Old draft'},[record],'UTC')).toMatchObject({mode:'new',timestamp:undefined,source:undefined});
 });
});
