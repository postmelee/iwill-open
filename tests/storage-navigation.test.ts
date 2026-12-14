import {expect,it} from 'vitest';
import {isStorageRoute,storageHref,storageReturn} from '../shared/storage-navigation';

it('keeps context only on writing entry links, including after reload',()=>{
 for(const route of ['write','versions','versions/local/will-1','versions/local/will-1/letter']){
  const href=storageHref(route);
  expect(isStorageRoute(href.slice(1))).toBe(true);
  expect(storageReturn(href.slice(1))?.route).toBe(route);
 }
 expect(storageReturn(storageHref('write').slice(1))?.kind).toBe('write');
 expect(storageReturn(storageHref('versions/local/will-1/letter').slice(1))?.kind).toBe('letter');
});

it('does not invent a return destination for menu or unrelated entries',()=>{
 for(const route of [undefined,'home','settings','storage'])expect(storageHref(route)).toBe('#storage');
 expect(storageReturn('storage')).toBeUndefined();
 expect(isStorageRoute('storage-other')).toBe(false);
});

it('rejects external, ambiguous and malformed return destinations',()=>{
 for(const value of ['https://example.com','//example.com','javascript:alert(1)','versions/local/bad%','../write','storage','write&from=versions']){
  expect(storageReturn('storage?from='+encodeURIComponent(value))).toBeUndefined();
 }
 expect(storageReturn('storage?from=write&from=versions')).toBeUndefined();
 expect(storageReturn('home?from=write')).toBeUndefined();
});
