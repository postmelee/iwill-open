import {LEGAL_VERSION,LEGAL_PUBLISHED,validAcceptance,type LegalState} from '../shared/legal';
export type LegalEnv={DB:D1Database;LEGAL_ENFORCEMENT?:string;APP_ENV?:string};
export function legalConfig(e:LegalEnv){return {enabled:['required','preview'].includes(e.LEGAL_ENFORCEMENT||''),preview:!LEGAL_PUBLISHED,available:LEGAL_PUBLISHED||(e.LEGAL_ENFORCEMENT==='preview'&&e.APP_ENV!=='production'),version:LEGAL_VERSION};}
export async function legalState(e:LegalEnv,user:string):Promise<LegalState>{
 const required=e.LEGAL_ENFORCEMENT==='required'||e.LEGAL_ENFORCEMENT==='preview';
 const preview=!LEGAL_PUBLISHED;
 const available=!required||legalConfig(e).available;
 const row=required?await e.DB.prepare('SELECT accepted_at FROM legal_acceptances WHERE user_id=? AND version=? AND scope=?').bind(user,LEGAL_VERSION,preview?'preview':'published').first<{accepted_at:number}>():null;
 return {required:required&&(!row||!available),version:LEGAL_VERSION,preview,acceptedAt:row?.accepted_at??null,available};
}
export async function acceptLegal(e:LegalEnv,user:string,b:unknown){
 const state=await legalState(e,user);
 if(!state.available)throw Error('policy_not_published');
 if(!validAcceptance(b))throw Error('invalid_acceptance');
 if(!['required','preview'].includes(e.LEGAL_ENFORCEMENT||''))throw Error('policy_not_active');
 const body=b as {locale:string};
 await e.DB.prepare('INSERT OR IGNORE INTO legal_acceptances(user_id,version,scope,accepted_at,locale,adult,terms,privacy_read) VALUES (?,?,?,?,?,1,1,1)').bind(user,LEGAL_VERSION,state.preview?'preview':'published',Date.now(),body.locale).run();
 return legalState(e,user);
}
// Preserve access, export, security cleanup, check-ins and stopping delivery.
// Existing schedules continue; no consent is fabricated for existing users.
export function needsLegal(path:string,method:string){
 if(['GET','HEAD','OPTIONS','DELETE'].includes(method))return false;
 if(['/api/checkin','/api/locale','/api/private/owner/checkin','/api/private/owner/off'].includes(path))return false;
 if(path.startsWith('/api/private/owner/vault/'))return ['/write','/register/options','/register/verify','/device/register','/recovery'].some(s=>path.endsWith(s));
 return true;
}
