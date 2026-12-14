import {startRegistration,startAuthentication} from '@simplewebauthn/browser';
import {bytes,un64} from './crypto';
export async function request(path:string,body?:unknown){const r=await fetch('/api/private/'+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});const v:any=await r.json();if(!r.ok)throw new Error(v.error||'request_failed');return v;}
export const supported=()=>isSecureContext&&typeof PublicKeyCredential!=='undefined'&&!!crypto.subtle;
const clean=(response:any)=>({...response,clientExtensionResults:{}}); // Never transmit PRF output.
const prf=(response:any)=>{const first=response.clientExtensionResults?.prf?.results?.first;if(!(first instanceof ArrayBuffer)||first.byteLength!==32)throw new Error('prf_unsupported');return new Uint8Array(first);};
const url64=(v:Uint8Array)=>btoa(String.fromCharCode(...v)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
export type RegistrationPhase='creating'|'confirming'|'securing';
export async function register(options:any,salt:Uint8Array,onPhase?:(phase:RegistrationPhase)=>void){
 if(!supported())throw new Error('prf_unsupported');
 onPhase?.('creating');
 const response=await startRegistration({optionsJSON:{...options,extensions:{prf:{eval:{first:salt}}} as any}});
 // Some authenticators return the same PRF at creation; others need a separate assertion.
 if(response.clientExtensionResults?.prf?.results){
  const secret=prf(response);onPhase?.('securing');
  return {response:clean(response),secret};
 }
 onPhase?.('confirming');
 const output=await startAuthentication({optionsJSON:{challenge:url64(bytes(32)),rpId:location.hostname,allowCredentials:[{type:'public-key',id:response.id}],userVerification:'required',extensions:{prf:{eval:{first:salt}}} as any}});
 const secret=prf(output);onPhase?.('securing');
 return {response:clean(response),secret};
}
export async function authenticate(options:any,salt:string){
 if(!supported())throw new Error('prf_unsupported');
 const response=await startAuthentication({optionsJSON:{...options,extensions:{prf:{eval:{first:un64(salt)}}} as any}});
 return {response:clean(response),secret:prf(response)};
}
