export type AccessEnv={APP_ENV?:string;TESTER_EMAILS?:string;LEGACY_WRITES?:string};
export function allowedTester(env:AccessEnv,email:string){
 if(env.APP_ENV==='production'||env.APP_ENV==='local')return true;
 if(env.APP_ENV!=='staging')return false;
 return (env.TESTER_EMAILS||'').split(',').map(s=>s.trim().toLowerCase()).filter(Boolean).includes(email.toLowerCase());
}
export function legacyWriteBlocked(env:AccessEnv,path:string,method:string){
 return env.LEGACY_WRITES==='false'&&!['GET','HEAD','OPTIONS'].includes(method)&&['/api/draft','/api/versions','/api/settings','/api/recipients'].some(p=>path===p||path.startsWith(p+'/'));
}
