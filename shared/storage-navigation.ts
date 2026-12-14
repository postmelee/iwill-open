export type StorageDestination={route:string;kind:'write'|'versions'|'will'|'letter'};

function destination(value:unknown):StorageDestination|undefined {
 if(value==='write'||value==='versions')return {route:value,kind:value};
 if(typeof value!=='string'||value.length>650)return;
 const match=/^versions\/local\/([\w.%~-]+)(\/letter)?$/.exec(value);
 if(!match)return;
 try{decodeURIComponent(match[1]);}catch{return;}
 return {route:value,kind:match[2]?'letter':'will'};
}

export const isStorageRoute=(route:unknown):route is 'storage'|`storage?${string}`=>typeof route==='string'&&(route==='storage'||route.startsWith('storage?'));

// Context belongs to the entry link, not browser history: menu/search entries
// have no return target, and refreshing or changing language keeps a valid one.
export function storageReturn(route:unknown):StorageDestination|undefined {
 if(!isStorageRoute(route))return;
 const params=new URLSearchParams(route.split('?').slice(1).join('?'));
 return params.getAll('from').length===1?destination(params.get('from')):undefined;
}

export function storageHref(from?:string){
 const target=destination(from);
 return target?'#storage?from='+encodeURIComponent(target.route):'#storage';
}
