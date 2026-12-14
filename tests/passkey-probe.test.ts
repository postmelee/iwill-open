import {expect,it} from 'vitest';
import {random,encode,seal,open,parseFixture} from '../experiments/passkey-prf/crypto';
it('recovers an exported sample using identical simulated PRF output in a fresh context',async()=>{
 const output=random(32),salt=random(32);
 const fixture={version:1,origin:'https://probe.example',credentialId:encode(random(32)),salt:encode(salt),...await seal(output,salt)};
 const imported=parseFixture(JSON.stringify(fixture),'https://probe.example');
 await expect(open(new Uint8Array(output),imported)).resolves.toBeUndefined();
});
it('rejects a different PRF output, altered ciphertext, salt and origin',async()=>{
 const output=random(32),salt=random(32);
 const fixture={version:1,origin:'https://probe.example',credentialId:encode(random(32)),salt:encode(salt),...await seal(output,salt)};
 await expect(open(random(32),fixture)).rejects.toThrow();
 await expect(open(output,{...fixture,ciphertext:encode(random(128))})).rejects.toThrow();
 await expect(open(output,{...fixture,salt:encode(random(32))})).rejects.toThrow();
 expect(()=>parseFixture(JSON.stringify(fixture),'https://other.example')).toThrow();
});
