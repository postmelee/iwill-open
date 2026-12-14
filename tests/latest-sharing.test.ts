import {test,expect} from 'vitest';
import {latestSaved,isNewer} from '../src/private/latest-sharing';
test('latest sharing selects saved revisions deterministically and ignores undated imported copies',()=>{
 const a={id:'a',title:'A',content:'Saved',createdAt:1},b={...a,id:'b',createdAt:2,rootId:'a'},c={...a,id:'c',createdAt:2};
 expect(latestSaved([a,b,c,{id:'draft',title:'Undated',content:'text'}])).toEqual(c);
 expect(latestSaved([c,b,a])).toEqual(c);
 expect(isNewer(b,{source_id:'a',source_created_at:1})).toBe(true);
 expect(isNewer(a,{source_id:'b',source_created_at:2})).toBe(false);
 expect(isNewer(c,{source_id:'c',source_created_at:2})).toBe(false);
});
