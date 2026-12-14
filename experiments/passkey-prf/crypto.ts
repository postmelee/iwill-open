// Isolated feasibility probe, not production key management or authentication.
export const sample = 'iwill PRF test · 테스트 문장입니다. No personal data.';
const context = new TextEncoder().encode('iwill/prf-probe/v1');
export const random = (length: number) => crypto.getRandomValues(new Uint8Array(length));
export const encode = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
export const decode = (value: string) => Uint8Array.from(atob(value), c => c.charCodeAt(0));
export type Fixture = {
  version: 1; origin: string; credentialId: string; salt: string;
  iv: string; ciphertext: string;
};
async function key(secret: Uint8Array, salt: Uint8Array) {
  const material = await crypto.subtle.importKey('raw', new Uint8Array(secret), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    {name:'HKDF', hash:'SHA-256', salt:new Uint8Array(salt), info:context},
    material, {name:'AES-GCM',length:256}, false, ['encrypt','decrypt'],
  );
}
export async function seal(secret: Uint8Array, salt: Uint8Array) {
  const iv = random(12);
  const ciphertext = await crypto.subtle.encrypt(
    {name:'AES-GCM',iv,additionalData:context}, await key(secret,salt), new TextEncoder().encode(sample),
  );
  return {iv:encode(iv),ciphertext:encode(new Uint8Array(ciphertext))};
}
export async function open(secret: Uint8Array, fixture: Pick<Fixture,'salt'|'iv'|'ciphertext'>) {
  const plaintext = await crypto.subtle.decrypt(
    {name:'AES-GCM',iv:decode(fixture.iv),additionalData:context},
    await key(secret,decode(fixture.salt)),decode(fixture.ciphertext),
  );
  if (new TextDecoder().decode(plaintext)!==sample) throw new Error('Test text mismatch');
}
export function parseFixture(text: string, origin: string): Fixture {
  const f = JSON.parse(text);
  if(f.version!==1 || f.origin!==origin) throw new Error('Use the same origin as the original test.');
  for(const field of ['credentialId','salt','iv','ciphertext']) {
    if(typeof f[field]!=='string' || f[field].length>4096) throw new Error('Invalid test file');
    decode(f[field]);
  }
  if(decode(f.salt).length!==32 || decode(f.iv).length!==12 ||
     !decode(f.credentialId).length || decode(f.ciphertext).length<16) throw new Error('Invalid test file');
  return f;
}
