import type {LocalWill} from './local-store';

export function revisionLineage(id:string,source?:LocalWill){
 return source?{rootId:source.rootId||source.id,parentId:source.id}:{rootId:id};
}

/** Never infer relationships from titles or overwrite immutable saved copies. */
export function groupWills(records:LocalWill[]){
 const groups=new Map<string,LocalWill[]>();
 const sorted=records.map((will,index)=>({will,index})).sort((a,b)=>(b.will.createdAt??0)-(a.will.createdAt??0)||a.index-b.index);
 for(const {will} of sorted){const id=will.rootId||will.id;const group=groups.get(id)||[];group.push(will);groups.set(id,group);}
 return [...groups].map(([id,versions])=>({id,latest:versions[0],previous:versions.slice(1)}));
}
