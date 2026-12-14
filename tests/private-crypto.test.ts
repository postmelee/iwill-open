import {test,expect} from 'vitest';
import {bytes,recipientKeys,sealWill,openWill} from '../src/private/crypto';
test('recipient PRF decrypts snapshot; incorrect key and modified payload fail',async()=>{
 const secret=bytes(32),keys=await recipientKeys(secret,bytes(32));
 const value={title:'비공개 제목',content:'Private writing · 나의 글'};
 const sealed=await sealWill(value,[{id:'one',public_key:JSON.stringify(keys.publicKey)}]);
 expect(await openWill(secret,keys.vault,sealed.envelopes.one,sealed.payload)).toEqual(value);
 await expect(openWill(bytes(32),keys.vault,sealed.envelopes.one,sealed.payload)).rejects.toThrow();
 const bad={...sealed.payload,data:(sealed.payload.data[0]==='A'?'B':'A')+sealed.payload.data.slice(1)};
 await expect(openWill(secret,keys.vault,sealed.envelopes.one,bad)).rejects.toThrow();
 const other=await recipientKeys(bytes(32),bytes(32));
 expect(JSON.stringify(sealed)).not.toContain(value.content);
 expect(other.publicKey.n).not.toEqual(keys.publicKey.n);
});
