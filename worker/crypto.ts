const enc = new TextEncoder();
const b64 = (v: Uint8Array) => btoa(String.fromCharCode(...v));
const unb64 = (v: string) => Uint8Array.from(atob(v), c=>c.charCodeAt(0));
export const randomToken = () => b64(crypto.getRandomValues(new Uint8Array(32))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
export async function hash(value: string) {
 return b64(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(value))));
}
async function key(secret: string) {
 if (!secret) throw new Error('ENCRYPTION_KEY is required. Run npm run setup.');
 return crypto.subtle.importKey('raw', unb64(secret), 'AES-GCM', false, ['encrypt','decrypt']);
}
export async function encrypt(value: string, secret: string) {
 const iv = crypto.getRandomValues(new Uint8Array(12));
 const data = await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(secret),enc.encode(value));
 return `${b64(iv)}.${b64(new Uint8Array(data))}`;
}
export async function decrypt(value: string, secret: string) {
 const [iv,data]=value.split('.');
 return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(iv)},await key(secret),unb64(data)));
}
