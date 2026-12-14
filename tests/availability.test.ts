import {it,expect} from 'vitest';
import {signupRegionExcluded} from '../shared/availability';
import {privatePublic} from '../worker/private';
it('covers EU/EEA, UK and separately coded EU territories without treating language as country',()=>{
 for(const code of ['DE','fr','GB','IS','LI','NO','AX','GF','GP','MQ','RE','MF','YT'])expect(signupRegionExcluded(code)).toBe(true);
 for(const code of ['KR','US','JP','CA','AU','CH','JE','en',undefined,'XX'])expect(signupRegionExcluded(code)).toBe(false);
});
it('rejects recipient enrollment before any DB mutation but preserves existing open routes',async()=>{
 let reads=0;const env={DB:{prepare(){reads++;return {bind(){return {first:async()=>null};}};}}};
 for(const path of ['/register/options','/register/verify']){
  const r=new Request('https://iwill.test'+path,{method:'POST',body:'{}'});Object.defineProperty(r,'cf',{value:{country:'DE'}});
  const response=await privatePublic.fetch(r,env as any);expect(response.status).toBe(403);expect(await response.json()).toEqual({error:'region_unavailable'});
 }
 expect(reads).toBe(0);
 const r=new Request('https://iwill.test/open/options',{method:'POST',body:JSON.stringify({rid:'existing'})});Object.defineProperty(r,'cf',{value:{country:'DE'}});
 expect((await privatePublic.fetch(r,env as any)).status).toBe(404);expect(reads).toBe(1);
});
