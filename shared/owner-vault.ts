export const VAULT_MAX_DATA = 1_200_000;
export const VAULT_MAX_REQUEST = 1_250_000;
export type VaultBox={iv:string;data:string};
export function validVaultBox(v:unknown,max=VAULT_MAX_DATA):v is VaultBox {
 const b=v as VaultBox;
 return !!b&&typeof b.iv==='string'&&/^[A-Za-z0-9+/]{16}$/.test(b.iv)&&typeof b.data==='string'&&b.data.length>=24&&b.data.length<=max&&b.data.length%4===0&&/^[A-Za-z0-9+/]+={0,2}$/.test(b.data);
}
export const validSalt=(s:unknown):s is string=>typeof s==='string'&&/^[A-Za-z0-9+/]{43}=$/.test(s);
