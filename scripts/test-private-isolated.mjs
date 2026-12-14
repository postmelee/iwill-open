// Disposable loopback Worker and D1. Never uses the app's .dev.vars or database.
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {randomBytes} from 'node:crypto';
const root=fileURLToPath(new URL('../',import.meta.url));
const temp=await mkdtemp(join(tmpdir(),'iwill-private-test-'));
const wrangler=resolve(root,'node_modules/wrangler/bin/wrangler.js');
const env={...process.env,WRANGLER_SEND_METRICS:'false'};
let worker;
function run(file,args,extra={}){
 return new Promise((res,rej)=>{
  const p=spawn(process.execPath,[file,...args],{cwd:temp,env:{...env,...extra},stdio:'inherit'});
  p.on('error',rej);p.on('exit',code=>code===0?res():rej(Error(`Command failed (${code})`)));
 });
}
async function stop(){if(worker&&worker.exitCode===null){const done=new Promise(r=>worker.once('exit',r));worker.kill('SIGTERM');await done;}worker=undefined;}
try{
 await writeFile(join(temp,'.dev.vars'),`ENCRYPTION_KEY=${randomBytes(32).toString('base64')}\n`,{mode:0o600});
 for(const mode of ['local','staging','legal']){
  const probe=createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
  const origin=`http://127.0.0.1:${port}`;
  const config=join(temp,'wrangler.json');
  await writeFile(config,JSON.stringify({name:'iwill-private-test',main:resolve(root,'worker/index.ts'),compatibility_date:'2026-10-20',vars:{LOCAL_DEMO:'true',APP_ENV:mode==='legal'?'staging':mode,LEGAL_ENFORCEMENT:mode==='legal'?'required':'off',TEST_TOOLS_ENABLED:'true',APP_ORIGIN:origin,TESTER_EMAILS:'you@local.test'},d1_databases:[{binding:'DB',database_name:'iwill-test',database_id:'00000000-0000-0000-0000-000000000001',migrations_dir:resolve(root,'migrations')}]}));
  const common=['--config',config,'--persist-to',join(temp,'state')];
  await run(wrangler,['d1','migrations','apply','iwill-test','--local',...common]);
  let output='';
  worker=spawn(process.execPath,[wrangler,'dev','--local','--ip','127.0.0.1','--port',String(port),'--inspector-port','0',...common],{cwd:temp,env,stdio:['ignore','pipe','pipe']});
  worker.stdout.on('data',b=>{output=(output+b).slice(-8000);});worker.stderr.on('data',b=>{output=(output+b).slice(-8000);});
  const deadline=Date.now()+45000;let ready=false;
  while(Date.now()<deadline){
   if(worker.exitCode!==null)throw Error('Isolated Worker exited before ready');
   try{ready=(await fetch(origin+'/api/config')).ok;}catch{}
   if(ready)break;await new Promise(r=>setTimeout(r,200));
  }
  if(!ready)throw Error('Isolated Worker did not start: '+output.replace(/ENCRYPTION_KEY[^\n]*/g,'[redacted]'));
  console.log(`Testing private delivery in isolated ${mode} mode`);
  await run(resolve(root,'tests/private-api.mjs'),[],{TEST_BASE:origin,TEST_STAGING:String(mode!=='local'),TEST_LEGAL:String(mode==='legal'),TEST_VARIANT:mode});
  await stop();
 }
}finally{await stop();await rm(temp,{recursive:true,force:true});}
