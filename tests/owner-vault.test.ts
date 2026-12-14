import {test,expect} from 'vitest';
import {bytes,b64} from '../src/private/crypto';
import {encryptRecords,decryptRecords,wrapMaster,unwrapMaster,recoveryProof,mergeRecords} from '../src/private/owner-crypto';
import {validVaultBox} from '../shared/owner-vault';
const context=()=>({id:crypto.randomUUID(),userId:'owner-a',salt:b64(bytes(32))});
test('owner passkey and recovery independently unlock the same saved wills',async()=>{
 const v=context(),master=bytes(32),prf=bytes(32),recovery=bytes(32);
 const records=[{id:'one',title:'나의 이야기',content:'only my browser sees this',createdAt:1}];
 const payload=await encryptRecords(master,records,v),pass=await wrapMaster(master,prf,v,'passkey'),backup=await wrapMaster(master,recovery,v,'recovery');
 expect(await decryptRecords(await unwrapMaster(pass,prf,v,'passkey'),payload,v)).toEqual(records);
 expect(await decryptRecords(await unwrapMaster(backup,recovery,v,'recovery'),payload,v)).toEqual(records);
 expect(JSON.stringify({payload,pass,backup})).not.toContain(records[0].content);
 await expect(unwrapMaster(pass,recovery,v,'passkey')).rejects.toThrow();
 await expect(unwrapMaster(backup,prf,v,'recovery')).rejects.toThrow();
 await expect(decryptRecords(master,payload,{...v,userId:'other'})).rejects.toThrow();
 await expect(decryptRecords(master,payload,{...v,id:'other-vault'})).rejects.toThrow();
 const proof=await recoveryProof(recovery,v);
 expect(proof).not.toEqual(b64(recovery));
 await expect(unwrapMaster(backup,Uint8Array.from(atob(proof),x=>x.charCodeAt(0)),v,'recovery')).rejects.toThrow();
});
test('ciphertext tampering and wrong PRF do not expose plaintext',async()=>{
 const v=context(),master=bytes(32),box=await encryptRecords(master,[],v);
 await expect(decryptRecords(bytes(32),box,v)).rejects.toThrow();
 await expect(decryptRecords(master,{...box,data:(box.data[0]==='A'?'B':'A')+box.data.slice(1)},v)).rejects.toThrow();
});
test('large encrypted libraries work without spreading all bytes onto the stack',async()=>{
 const v=context(),master=bytes(32),records=Array.from({length:10},(_,i)=>({id:String(i),title:'saved',content:'a'.repeat(30000)}));
 const box=await encryptRecords(master,records,v);
 expect(validVaultBox(box)).toBe(true);expect(await decryptRecords(master,box,v)).toEqual(records);
 await expect(encryptRecords(master,[...records,...records.map(r=>({...r,id:'b'+r.id,content:'가'.repeat(30000)}))],v)).rejects.toThrow('vault_full');
});
test('two devices converge and preserve conflicting immutable records without duplicates',async()=>{
 const a=[{id:'x',title:'one',content:'first'}],b=[{id:'x',title:'two',content:'second'},{id:'y',title:'new',content:'third'}];
 const combined=await mergeRecords(a,b);
 expect(combined).toHaveLength(3);expect(await mergeRecords(b,a)).toEqual(combined);
 expect(await mergeRecords(combined,a)).toEqual(combined);
 expect(await mergeRecords(combined,b)).toEqual(combined);
 expect(new Set(combined.map(x=>x.id)).size).toBe(3);
});
