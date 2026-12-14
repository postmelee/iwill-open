import {afterEach,beforeEach,expect,it,vi} from 'vitest';
vi.mock('@simplewebauthn/browser',()=>({startRegistration:vi.fn(),startAuthentication:vi.fn()}));
import {startRegistration,startAuthentication} from '@simplewebauthn/browser';
import {register} from '../src/private/passkey';
const create=vi.mocked(startRegistration),get=vi.mocked(startAuthentication);
const salt=new Uint8Array(32).fill(3),secret=()=>new Uint8Array(32).fill(9).buffer;
beforeEach(()=>{vi.resetAllMocks();vi.stubGlobal('isSecureContext',true);vi.stubGlobal('PublicKeyCredential',class{});vi.stubGlobal('location',{hostname:'iwill.email'});});
afterEach(()=>vi.unstubAllGlobals());
it('uses creation PRF output without another prompt and never returns it in the server response',async()=>{
 create.mockResolvedValue({id:'key',clientExtensionResults:{prf:{enabled:true,results:{first:secret()}}}} as any);
 const phases:string[]=[];const result=await register({},salt,p=>phases.push(p));
 expect(get).not.toHaveBeenCalled();expect(result.secret).toEqual(new Uint8Array(32).fill(9));expect(result.response.clientExtensionResults).toEqual({});
 expect(create.mock.calls[0][0].optionsJSON.extensions).toEqual({prf:{eval:{first:salt}}});expect(phases).toEqual(['creating','securing']);
});
it('uses the same salt and only the newly created credential when creation has no PRF result',async()=>{
 create.mockResolvedValue({id:'new-key',clientExtensionResults:{prf:{enabled:true}}} as any);
 get.mockResolvedValue({clientExtensionResults:{prf:{results:{first:secret()}}}} as any);
 const phases:string[]=[];const result=await register({},salt,p=>phases.push(p));
 expect(get.mock.calls[0][0].optionsJSON).toMatchObject({rpId:'iwill.email',allowCredentials:[{type:'public-key',id:'new-key'}],userVerification:'required',extensions:{prf:{eval:{first:salt}}}});
 expect(phases).toEqual(['creating','confirming','securing']);expect(result.response.clientExtensionResults).toEqual({});
});
it('rejects invalid creation output instead of silently switching encryption keys',async()=>{
 create.mockResolvedValue({id:'key',clientExtensionResults:{prf:{results:{first:new ArrayBuffer(16)}}}} as any);
 await expect(register({},salt)).rejects.toThrow('prf_unsupported');expect(get).not.toHaveBeenCalled();
});
it('does not report success if the second prompt is cancelled or PRF is unavailable',async()=>{
 create.mockResolvedValue({id:'key',clientExtensionResults:{}} as any);get.mockRejectedValueOnce(new Error('cancelled'));
 await expect(register({},salt)).rejects.toThrow('cancelled');
 get.mockResolvedValue({clientExtensionResults:{}} as any);await expect(register({},salt)).rejects.toThrow('prf_unsupported');
});
