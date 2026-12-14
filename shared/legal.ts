// Bump the version whenever the reviewed text or attestation changes.
export const LEGAL_VERSION = '2026-10-24';
// Publication is a separate release step; never backdate acceptance or the effective date.
export const LEGAL_PUBLISHED = true;
export const LEGAL_EFFECTIVE_DATE: string | null = '2026-10-24';
export type LegalState = {required:boolean;version:string;preview:boolean;acceptedAt:number|null;available:boolean};
export function validAcceptance(b:any){return b?.version===LEGAL_VERSION && b.adult===true && b.terms===true && b.privacyRead===true && ['ko','en'].includes(b.locale);}
