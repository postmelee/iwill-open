// Display metadata only. Never use these strings as credential IDs or key material.
export function passkeyLabel(email:string,name:string|undefined,role:'owner'|'recipient'){
 const clean=(value:string)=>value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').trim();
 const account=clean(email);
 const purpose=role==='owner'?'iwill sync':'iwill receive';
 return {userName:`${account} · ${purpose}`,userDisplayName:`${clean(name||'')||account} · ${purpose}`};
}
