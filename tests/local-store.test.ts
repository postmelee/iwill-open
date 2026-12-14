import {describe,it,expect} from 'vitest';
import {emptyWriting,parseWriting,mergeBackup} from '../src/private/local-store';
describe('local backup preservation',()=>{
 it('reads original pilot storage without timestamps',()=>expect(parseWriting({title:'a',content:'b',records:[{id:'old',title:'saved',content:'body'}],selected:'old'}).records[0].createdAt).toBeUndefined());
 it('keeps current draft and conflicting saved IDs',()=>{const current={title:'current',content:'keep',selected:'a',records:[{id:'a',title:'original',content:'keep'}]};let n=0;const result=mergeBackup(current,{title:'backup draft',content:'import',selected:'a',records:[{id:'a',title:'different',content:'new'}]},()=>`new-${++n}`);expect(result.title).toBe('current');expect(result.content).toBe('keep');expect(result.records).toHaveLength(3);expect(result.records[0]).toEqual(current.records[0]);expect(new Set(result.records.map(r=>r.id)).size).toBe(3);});
 it('deduplicates repeated imports',()=>{const backup={...emptyWriting(),content:'draft',records:[{id:'a',title:'title',content:'body'}]};let n=0;const first=mergeBackup(emptyWriting(),backup,()=>`new-${++n}`);expect(mergeBackup(first,backup,()=>`new-${++n}`).records).toHaveLength(2);});
 it('rejects malformed, oversized and duplicate records',()=>{expect(()=>parseWriting({})).toThrow();expect(()=>parseWriting({...emptyWriting(),content:'x'.repeat(30001)})).toThrow();expect(()=>parseWriting({...emptyWriting(),records:[{id:'a',title:'',content:''},{id:'a',title:'',content:''}]})).toThrow();});
});

it('preserves optional draft origin and edit time without changing saved wills',()=>{
 const record={id:'saved',title:'Original',content:'Body',createdAt:100};
 const data={...emptyWriting(),title:'Edited',content:'Changed',draftSourceId:'saved',draftUpdatedAt:200,records:[record]};
 expect(parseWriting(data)).toEqual(data);
 const merged=mergeBackup(data,{...emptyWriting(),records:[{id:'remote',title:'Remote',content:'Other'}]},()=> 'new');
 expect(merged.draftSourceId).toBe('saved');expect(merged.draftUpdatedAt).toBe(200);expect(merged.records[0]).toEqual(record);
 expect(parseWriting({...data,draftSourceId:'missing'}).draftSourceId).toBeUndefined();
 expect(()=>parseWriting({...data,draftUpdatedAt:-1})).toThrow();
 expect(()=>parseWriting({...data,draftSourceId:123})).toThrow();
});
