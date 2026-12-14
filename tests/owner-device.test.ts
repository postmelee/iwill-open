import {describe,it,expect,vi} from 'vitest';
import {sealDevice,openDevice} from '../src/private/owner-device';
import {bytes} from '../src/private/crypto';
vi.stubGlobal('location',{origin:'https://iwill.test'});
const context={id:'vault-one',userId:'owner-one',salt:'salt'};
describe('remembered owner device encryption',()=>{
 it('persists only a non-exportable wrapping key and sealed access, preserving the master',async()=>{
  const access={id:'device',token:'access-token',master:bytes(32)};
  const stored=await sealDevice(context,access);
  expect(stored.key.extractable).toBe(false);
  await expect(crypto.subtle.exportKey('raw',stored.key)).rejects.toThrow();
  expect(JSON.stringify(stored)).not.toContain(access.token);
  const copy=structuredClone(stored);
  expect(await openDevice(copy,context)).toEqual(access);
 });
 it('binds to account, backup and origin; rejects changed ciphertext',async()=>{
  const stored=await sealDevice(context,{id:'d',token:'t',master:bytes(32)});
  await expect(openDevice(stored,{...context,userId:'other'})).rejects.toThrow();
  await expect(openDevice(stored,{...context,id:'other'})).rejects.toThrow();
  await expect(openDevice(stored,{...context,salt:'other'})).rejects.toThrow();
  vi.stubGlobal('location',{origin:'https://other.test'});
  await expect(openDevice(stored,context)).rejects.toThrow();
  vi.stubGlobal('location',{origin:'https://iwill.test'});
  stored.box.data=(stored.box.data[0]==='A'?'B':'A')+stored.box.data.slice(1);
  await expect(openDevice(stored,context)).rejects.toThrow();
 });
});
