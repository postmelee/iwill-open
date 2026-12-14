import {isStorageRoute,storageHref,storageReturn} from './storage-navigation';
// Accept destinations, never caller-supplied URLs.
export function loginReturn(value:unknown):string{
 if(isStorageRoute(value))return storageHref(storageReturn(value)?.route).slice(1);
 return value==='versions'||value==='settings'?value:'write';
}
