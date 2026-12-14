import {availabilityCopy} from '../shared/availability';
import {resolveInitialLocale,stripLocaleParam} from '../shared/locale';
import {AccountConsent} from './AccountConsent';
import {MailPreferences} from './MailPreferences';
import {isStorageRoute} from '../shared/storage-navigation';
import {loginReturn} from '../shared/login-return';
import {Blog,postPath,postTitle,postParagraphs,englishPostTitle,englishPostParagraphs} from './Blog';
import {PrivateRecipient} from './private/Pilot';
import {LocalWorkspace} from './private/Workspace';
import {useLocalWriting} from './private/local-store';
import {LetterView,type LetterFont} from './LetterView';
import {WritingStarters,appendStarter} from './WritingStarters';
import {revisionTitle,savedTitle} from '../shared/writing';
import {browserTimezone} from '../shared/timezone';
import React, {useState,useEffect,useRef} from 'react';
import {createRoot} from 'react-dom/client';
import {ArrowUpRight, ArrowRight, Check, Mail, Menu, X, Plus, Clock3, Search, FileText, HeartHandshake, RotateCcw, ShieldCheck, LogOut} from 'lucide-react';
import {About} from './About';
const Legal=React.lazy(()=>import('./Legal').then(m=>({default:m.Legal})));
import {FAQ} from './FAQ';
import type {State,Settings,Mail as Message} from './types';
import './tokens.css';
import './pear-components.css';
import './style.css';
import {SearchDialog} from './SearchDialog';
import {IntervalField} from './IntervalField';
import {UpcomingSchedule} from './UpcomingSchedule';
import {SharingProgress} from './SharingProgress';
import {maxCheckinDays} from '../shared/calendar';
import {validateSettings} from '../worker/domain';
import type {SearchEntry} from './search';

async function api(path:string,method='GET',body?:unknown){
 const response=await fetch(`/api${path}`,{method,headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined});
 const data:any=await response.json();
 if(!response.ok)throw new Error(data.error||'server_error');
 return data;
}
const routes=['home','write','versions','people','settings','inbox','faq','about','blog'];
function App(){
 const [locale,setLocale]=useState(()=>resolveInitialLocale({search:location.search,stored:localStorage.getItem('iwill-locale'),languages:navigator.languages,language:navigator.language}));
 const en=locale==='en', L=(ko:string,eng:string)=>en?eng:ko;
 const [theme,setTheme]=useState(localStorage.getItem('iwill-theme')||'light');
 const [route,setRoute]=useState(location.hash.slice(1)||'home');
 const [mobile,setMobile]=useState(false);
 const [activeSection,setActiveSection]=useState('how');
 useEffect(()=>{
  if(route!=='home'&&route!=='blog')return;
  const sections=(route==='blog'?['blog-latest','blog-topics','blog-writing']:['how','explore','start']).map(id=>document.getElementById(id)).filter((el):el is HTMLElement=>!!el);
  let frame=0;
  const update=()=>{
   frame=0;
   const readingLine=Math.min(200,window.innerHeight*0.3);
   let current=sections[0]?.id||'how';
   for(const section of sections){if(section.getBoundingClientRect().top<=readingLine)current=section.id;}
   setActiveSection(current);
  };
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(update);};
  addEventListener('scroll',schedule,{passive:true});
  addEventListener('resize',schedule);
  const observer=new ResizeObserver(schedule);
  const main=document.getElementById('main-content');if(main)observer.observe(main);
  update();
  return()=>{removeEventListener('scroll',schedule);removeEventListener('resize',schedule);observer.disconnect();cancelAnimationFrame(frame);};
 },[route,locale]);
 const [searchOpen,setSearchOpen]=useState(false);
 const [config,setConfig]=useState({local:false,google:false,emailMode:'preview',environment:''});
 const [data,setData]=useState<State|null>(null),[loaded,setLoaded]=useState(false);
 const localModel=useLocalWriting(data?.user.id??null);
 const [draft,setDraft]=useState(''),[dirty,setDirty]=useState(false),[saveStatus,setSaveStatus]=useState('saved');
 const [error,setError]=useState(''),[notice,setNotice]=useState('');
 const [busy,setBusy]=useState(false),[versionName,setVersionName]=useState('');
 const [savedRecord,setSavedRecord]=useState<string|null>(null);
 const [letterFont,setLetterFont]=useState<LetterFont>(()=>{const f=localStorage.getItem('iwill-letter-font');return f==='plain'||f==='nanum'||f==='caveat'||f==='original'?f:'original';});
 useEffect(()=>{localStorage.setItem('iwill-letter-font',letterFont);},[letterFont]);
 const [mail,setMail]=useState<Message|null>(null);
 const [action,setAction]=useState(new URLSearchParams(location.search).get('action'));
 const [actionState,setActionState]=useState('loading');
 const token=useRef(new URLSearchParams(location.search).get('token'));
 const queue=useRef<Promise<unknown>>(Promise.resolve());
 const dialogRef=useRef<HTMLDialogElement>(null);
 const editorRef=useRef<HTMLTextAreaElement>(null);
 const latestDraft=useRef(draft);latestDraft.current=draft;
 const latestTitle=useRef(versionName);latestTitle.current=versionName;
 const labels=[L('소개','Introduction'),L('유언장 작성','Write your will'),L('저장한 유언장','Saved wills'),L('수신인','Recipients'),L('알림과 전달','Reminders & sharing'),L('로컬 메일함','Local mailbox'),L('자주 묻는 질문','FAQ'),L('프로젝트 소개','About'),L('블로그','Blog')];
 const date=(n:number)=>new Intl.DateTimeFormat(en?'en-US':'ko-KR',{timeZone:data?.settings.timezone||browserTimezone(),year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}).format(n);
 const errorText=(code:string)=>({
  unauthorized:L('먼저 로그인해주세요.','Please sign in first.'),
  invalid_settings:L('주기를 확인해주세요. 무응답 기한은 안부 주기보다 길어야 합니다.','Check the intervals. Inactivity must be longer than the check-in interval.'),
  needs_recipient_and_version:L('확인된 수신인과 전달할 유언장을 먼저 지정해주세요.','Select a will and confirm at least one recipient first.'),
  invalid_content:L('본문을 입력해주세요. 최대 30,000자까지 저장할 수 있습니다.','Enter a letter of up to 30,000 characters.'),
  invalid_recipient:L('이름과 이메일 주소를 확인해주세요.','Check the name and email address.'),
  link_expired:L('이미 사용했거나 만료된 링크입니다.','This link has expired or has already been used.'),
  recipient_limit:L('수신인은 최대 10명까지 추가할 수 있습니다.','You can add up to 10 recipients.'),
 }[code]||L('요청을 완료하지 못했습니다. 네트워크 연결을 확인하고 다시 시도해주세요.','Could not complete the request. Check your connection and try again.'));
 async function refresh(initial=false){
  try{const s=await api('/state');setData(s);if(initial){setDraft(s.draft?.content||'');setVersionName(s.draft?.title||'');setDirty(false);}}
  catch(e){if((e as Error).message==='unauthorized')setData(null);else throw e;}
  finally{setLoaded(true);}
 }
 useEffect(()=>{api('/config').then(setConfig).catch(()=>setError(L('서비스에 연결하지 못했습니다. 잠시 후 다시 시도해주세요.','Could not connect to the service. Please try again shortly.')));refresh(true).catch(e=>setError(errorText(e.message)));},[]);
 useEffect(()=>{const update=()=>{setRoute(location.hash.slice(1)||'home');setMobile(false);window.scrollTo(0,0);};addEventListener('hashchange',update);return()=>removeEventListener('hashchange',update);},[]);
 useEffect(()=>{document.documentElement.lang=locale;document.title=en?'iwill — Write and manage your will':'iwill — 유언장 작성과 관리';localStorage.setItem('iwill-locale',locale);if(data)api('/locale','PUT',{locale}).catch(()=>{});},[locale,!!data]);
 useEffect(()=>{document.documentElement.dataset.theme=theme;localStorage.setItem('iwill-theme',theme);},[theme]);
 useEffect(()=>{
  if(new URLSearchParams(location.search).get('auth')==='region_unavailable')setError(availabilityCopy[en?'en':'ko']);
  if(new URLSearchParams(location.search).get('auth')==='not_allowed')setError(L('이용이 허용된 Google 계정으로 로그인해주세요.','Sign in with an approved Google account.'));
  if(new URLSearchParams(location.search).get('auth')==='failed')setError(L('Google 로그인 확인에 실패했습니다. 다시 시도해주세요.','Google sign-in could not be verified. Please try again.'));
  if(action&&token.current){history.replaceState({},'',location.pathname+location.hash);api(`/action?token=${encodeURIComponent(token.current)}`).then(result=>{setAction(result.purpose);setActionState('ready');}).catch(()=>setActionState('expired'));}
  else{const clean=stripLocaleParam(location.pathname,location.search,location.hash);if(clean)history.replaceState({},'',clean);}
 },[]);
 useEffect(()=>{if(!notice)return;const t=setTimeout(()=>setNotice(''),4500);return()=>clearTimeout(t);},[notice]);
 useEffect(()=>{if(mail)dialogRef.current?.showModal();},[mail]);
 async function run(fn:()=>Promise<unknown>){setError('');setBusy(true);try{await fn();}catch(e){setError(errorText((e as Error).message));}finally{setBusy(false);}}
 function saveDraft(content:string,title=versionName){
  setSaveStatus('saving');
  const task=queue.current.catch(()=>{}).then(()=>api('/draft','PUT',{content,title}));
  queue.current=task;
  return task.then(()=>{if(latestDraft.current===content&&latestTitle.current===title){setDirty(false);setSaveStatus('saved');}return refresh();}).catch(e=>{setSaveStatus('error');throw e;});
 }
 useEffect(()=>{if(!data||!dirty)return;const t=setTimeout(()=>{saveDraft(draft).catch(e=>setError(errorText(e.message)));},700);return()=>clearTimeout(t);},[draft,versionName,dirty,!!data]);
 useEffect(()=>{const guard=(e:BeforeUnloadEvent)=>{if(dirty){e.preventDefault();e.returnValue='';}};addEventListener('beforeunload',guard);return()=>removeEventListener('beforeunload',guard);},[dirty]);
 const go=(r:string)=>{location.hash=r;setMobile(false);};
 useEffect(()=>{const shortcut=(e:KeyboardEvent)=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();if(!mail)setSearchOpen(v=>!v);}};addEventListener('keydown',shortcut);return()=>removeEventListener('keydown',shortcut);},[mail]);
 async function login(){await api('/auth/demo','POST',{timezone:browserTimezone()});await refresh(true);go('write');}
 const edit=(v:string)=>{setDraft(v);setSavedRecord(null);setDirty(true);setSaveStatus('saving');};
 const selectVersion=async(vid:string)=>{if(!data)return;await api('/settings','PUT',{...data.settings,armed:!!data.settings.armed,version_mode:'fixed',version_id:vid});await refresh();setNotice(L('전달할 유언장을 선택했습니다.','Will selected for sharing.'));};
 const kindLabel=(kind:string)=>({reflection:L('유언장 다시 읽기','Review your will'),checkin:L('안부 확인','Check-in'),warning:L('전달 예고','Sharing notice'),reminder:L('추가 안부 확인','Final check-in'),release:L('전달','Sharing'),invitation:L('수신인 초대','Invitation')}[kind]||kind);
 const pageDescriptions=[
  L('유언장 작성, 유언장 저장, 이메일 알림과 자동 전달 안내','Write a will, save wills, and configure email reminders and sharing'),
  L('제목과 본문 자동 저장, 유언장 저장','Autosave your title and text, then save wills'),
  L('글별 저장 이력 읽기, 이 유언장 수정하기, 전달할 저장본 선택','Read saved history, edit a will, choose a save to share'),
  L('수신인 이름과 이메일 등록, 수신 동의 확인','Add recipient names and emails, confirm invitations'),
  L('유언장 다시 읽기와 안부 확인 주기, 무응답 기한, 유예기간, 자동 전달','Will review and check-in intervals, inactivity period, grace period, automatic sharing'),
  L('메일 미리보기, 수신인 초대, 안부 확인, 시간 시뮬레이션','Email previews, invitations, check-in, time simulation'),
  L('개인정보, 암호화, 보관, 삭제, 백업, 자동 전달, 법적 효력','Privacy, encryption, retention, deletion, backups, automatic sharing, legal validity'),
  L('프로젝트 목적과 실제 사례. StoryCorps 대니와 애니, Stanford Letter Project, Google 휴면 계정 관리자','Project purpose and references. StoryCorps Danny and Annie, Stanford Letter Project, Google Inactive Account Manager'),
  L('프로젝트 이야기와 모든 글','Project stories and writing')
 ];
 const searchCatalog:SearchEntry[]=[
  {id:'storage',title:L('보관과 동기화','Storage & sync'),body:L('암호화 백업, 기기 연결, 패스키와 복구 키 관리, 파일 가져오기','Encrypted backup, devices, passkeys, recovery keys and file import'),keywords:'backup sync recovery settings',route:'storage',kind:'page'},
  {id:postPath,title:en?englishPostTitle:postTitle,body:(en?englishPostParagraphs:postParagraphs).join(' '),keywords:'이태규 Taegyu Lee 프로젝트 이야기 Project stories blog',route:postPath,kind:'page'},
  ...routes.map((r,i)=>({id:r,title:labels[i],body:pageDescriptions[i],keywords:r,route:r,kind:'page' as const})).filter(p=>p.route!=='inbox'||config.local),
  ...(data?[
   {id:'draft',title:L('현재 초안','Current draft'),body:localModel.local.content,route:'write',kind:'draft' as const},
   ...localModel.local.records.map(v=>({id:`local-${v.id}`,title:v.title,body:v.content,route:`versions/local/${encodeURIComponent(v.id)}`,kind:'version' as const})),
   ...data.versions.map(v=>({id:`version-${v.id}`,title:v.label,body:v.content,route:'versions',kind:'version' as const,referenceId:v.id})),
   ...data.recipients.map(r=>({id:`recipient-${r.id}`,title:r.name,body:r.email,route:'legacy-people',kind:'recipient' as const,referenceId:r.id})),
   ...(config.local?data.deliveries:[]).map(m=>({id:`mail-${m.id}`,title:m.subject,body:`${m.recipient} ${m.body}`,route:'inbox',kind:'mail' as const,referenceId:m.id}))
  ]:[])
 ];
 const openSearchResult=(entry:SearchEntry)=>{
  setSearchOpen(false);setAction(null);go(entry.route);
  if(entry.kind==='version'&&entry.referenceId)go(`versions/${encodeURIComponent(entry.referenceId)}`);
  if(entry.kind==='mail')setMail(data?.deliveries.find(m=>m.id===entry.referenceId)||null);
 };
 const authBox=<section className="auth-box"><Mail size={26}/><h2>{L('로그인','Sign in')}</h2><p>{L('Google 계정으로 로그인하고 시작하세요. 작성한 글은 이 브라우저에 저장되며, 다른 기기에서 이어 쓰려면 암호화 동기화를 켤 수 있습니다.','Sign in with Google to get started. Your writing stays in this browser, and you can turn on encrypted sync to continue on other devices.')}</p>
  <p className="small muted">{availabilityCopy[en?'en':'ko']}</p>
  <p className="small muted"><a href="#home">{L('사용 방법','How it works')}</a> · <a href="#faq">{L('자주 묻는 질문','FAQ')}</a> · <a href="#privacy">{L('개인정보처리방침','Privacy notice')}</a> · <a href="#terms">{L('이용약관','Terms of use')}</a></p>
  {config.google?<a className="button primary" href={`/api/auth/google?timezone=${encodeURIComponent(browserTimezone())}&return=${encodeURIComponent(loginReturn(route))}`}>{L('Google로 계속하기','Continue with Google')}</a>:<button disabled>{L('Google 로그인 · 설정 필요','Google sign-in · setup required')}</button>}
  {config.local&&<button className="primary" disabled={busy} onClick={()=>run(login)}>{L('로컬 체험 시작','Start local demo')} <ArrowRight size={16}/></button>}
  {config.local&&<p className="small muted">{L('로컬 체험은 공유 테스트 계정입니다. 실제 민감정보 대신 예시 글로 확인해주세요.','The local demo uses a shared test account. Use sample writing, not sensitive information.')}</p>}</section>;
 return <>
  <a className="skip-link" href="#main-content" onClick={e=>{e.preventDefault();document.getElementById('main-content')?.focus();}}>{L('본문으로 이동','Skip to content')}</a>
  <header className="site-header"><a href="#home" className="wordmark" aria-label="iwill home">iwill</a>
   <div className="header-tools">
    <button className="search-trigger" aria-label={L('검색','Search')} aria-keyshortcuts="Meta+K Control+K" onClick={()=>setSearchOpen(true)}><Search size={16}/><span>{L('검색','Search')}</span><kbd className="search-shortcut">⌘K</kbd></button>
    <button className="theme-toggle" role="switch" aria-checked={theme==='dark'} aria-label={L('어두운 테마','Dark mode')} onClick={()=>setTheme(theme==='light'?'dark':'light')}><svg className="theme-sun" viewBox="0 0 20 20" width="18" height="18" fill="currentColor" aria-hidden="true"><path fillRule="evenodd" d="M10 2a1 1 0 011 1v1a1 1 0 11-2 0V3a1 1 0 011-1zm4 8a4 4 0 11-8 0 4 4 0 018 0zm-.464 4.95l.707.707a1 1 0 001.414-1.414l-.707-.707a1 1 0 00-1.414 1.414zm2.12-10.607a1 1 0 010 1.414l-.706.707a1 1 0 11-1.414-1.414l.707-.707a1 1 0 011.414 0zM17 11a1 1 0 100-2h-1a1 1 0 100 2h1zm-7 4a1 1 0 011 1v1a1 1 0 11-2 0v-1a1 1 0 011-1zM5.05 6.464A1 1 0 106.465 5.05l-.708-.707a1 1 0 00-1.414 1.414l.707.707zm1.414 8.486l-.707.707a1 1 0 01-1.414-1.414l.707-.707a1 1 0 011.414 1.414zM4 11a1 1 0 100-2H3a1 1 0 000 2h1z" clipRule="evenodd"/></svg><svg className="theme-moon" viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"/></svg><span className="theme-knob" aria-hidden="true"/></button>
    <div className="language-switch" role="group" aria-label={L('언어','Language')}><a href="#" lang="ko" aria-current={!en?'true':undefined} onClick={e=>{e.preventDefault();setLocale('ko');}}>한국어</a><a href="#" lang="en" aria-current={en?'true':undefined} onClick={e=>{e.preventDefault();setLocale('en');}}>English</a></div>
    <button className="mobile-menu-toggle" aria-label={L('메뉴','Menu')} aria-expanded={mobile} aria-controls="sidebar" onClick={()=>setMobile(!mobile)}>{L('메뉴','Menu')}{mobile?<X size={16}/>:<Menu size={16}/>}</button>
   </div>
  </header>
  <aside id="sidebar" className={`sidebar ${mobile?'is-open':''}`}><nav aria-label={L('주 메뉴','Main navigation')}><ul className="page-navigation">
   {routes.map((r,i)=>r==='inbox'&&!config.local?null:<li key={r}><a href={`#${r}`} onClick={()=>setMobile(false)} aria-current={(route===r||(r==='versions'&&(route.startsWith('versions/')||route==='legacy-versions'))||(r==='blog'&&route.startsWith('blog/')))?'page':undefined}>{labels[i]}{r==='inbox'&&!!data?.deliveries.length&&<span className="count">{data.deliveries.length}</span>}</a>
    {r==='home'&&route==='home'&&<ul className="toc-outline">{[['how',L('사용 방법','How it works')],['explore',L('둘러보기','Explore')],['start',L('시작하기','Get started')]].map(([anchor,label])=><li key={anchor}><a href={`#${anchor}`} aria-current={activeSection===anchor?'location':undefined} onClick={e=>{e.preventDefault();document.getElementById(anchor)?.scrollIntoView({behavior:'smooth'});setMobile(false);}}>{label}</a></li>)}</ul>}
    {r==='blog'&&route==='blog'&&<ul className="toc-outline">{[['blog-latest',L('최근 글','Latest')],['blog-topics',L('카테고리','Topics')],['blog-writing',L('모든 글','Writing')]].map(([anchor,label])=><li key={anchor}><a href={`#${anchor}`} aria-current={activeSection===anchor?'location':undefined} onClick={e=>{e.preventDefault();document.getElementById(anchor)?.scrollIntoView({behavior:'smooth'});setMobile(false);}}>{label}</a></li>)}</ul>}
   </li>)}
  </ul></nav>
  {data&&<div className="sidebar-account" role="group" aria-label={L('로그인한 계정','Signed-in account')}>
   {data.user.name&&<span className="sidebar-account-name">{data.user.name}</span>}
   <span className="sidebar-account-email">{data.user.email.split('@')[0]}<wbr/>{data.user.email.includes('@')&&`@${data.user.email.split('@').slice(1).join('@')}`}</span>
   <a className="account-settings-link" href="#storage" aria-current={isStorageRoute(route)?'page':undefined} onClick={()=>setMobile(false)}>{L('보관과 동기화','Storage & sync')}</a>
   <button className="logout" onClick={()=>run(async()=>{if(dirty)await saveDraft(draft);await api('/auth/logout','POST');setData(null);go('home');})}><LogOut size={13}/>{L('로그아웃','Sign out')}</button>
  </div>}</aside>
  <main className="page-layout" id="main-content" tabIndex={-1}>
   {error&&<div className="message error" role="alert">{error}<button className="icon-button" onClick={()=>setError('')} aria-label={L('닫기','Dismiss')}><X size={16}/></button></div>}
   {route.startsWith('private-receive/')?<PrivateRecipient key={route.split('/')[1]} en={en} route={route}/>:action?<section className="action-page"><h1>{L(action==='recipient'?'유언장 수신에 동의하시나요?':'잘 지내고 계신가요?',action==='recipient'?'Do you agree to receive this will?':'How have you been?')}</h1><p>{L('이 페이지를 여는 것만으로는 확인되지 않습니다. 아래 버튼을 직접 눌러주세요.','Opening this page does not confirm anything. Please use the button below.')}</p>
    {actionState==='expired'?<p className="message error">{errorText('link_expired')}</p>:actionState==='done'?<p className="message"><Check size={18}/>{L('확인했습니다. 고맙습니다.','Confirmed. Thank you.')}</p>:<button className="primary" disabled={actionState!=='ready'||busy} onClick={()=>run(async()=>{await api('/action','POST',{token:token.current});setActionState('done');await refresh();})}>{L(action==='recipient'?'수신에 동의합니다':'잘 지내고 있어요',action==='recipient'?'I agree to receive it':'I’m doing well')}</button>}
    <button className="text-button" onClick={()=>{setAction(null);token.current=null;go('home');}}>{L('홈으로 돌아가기','Back to home')} <ArrowRight size={15}/></button></section>
   :route==='home'?<>
    <section className="home-intro"><h1 className="sr-only">{L('iwill — 유언장 작성과 관리','iwill — Write and manage your will')}</h1>
     <img className="hero-logo" src="/favicon.svg?v=heart" alt="" width="120" height="120"/>
     <p className="lede intro-copy">{en?<>iwill is a web service for <a href="#write">writing</a>, updating, and regularly <a href="#versions">reviewing your will</a>.</>:<>iwill은 유언장을 <a href="#write">작성하고</a> 수정하며, 정기적으로 <a href="#versions">다시 읽을 수 있는</a> 웹서비스입니다.</>}</p>
     <p className="muted">{L('거창한 유언장이 아니어도 괜찮습니다. 전하고 싶은 편지나 일상의 생각을 적고 시간이 지난 뒤 다시 꺼내 읽어보세요. 수신인과 자동 전달은 필요할 때 설정할 수 있습니다.','It doesn’t have to be a formal will. Write a letter or everyday thoughts you want to revisit over time—recipients and automatic sharing are optional.')}</p>
    </section>
    <section className="home-section" id="how"><h2>{L('사용 방법','How it works')}</h2><p>{L('유언장을 작성하고 ‘새 유언장 저장’을 눌러보세요. 필요할 때 수신인과 자동 전달을 설정하세요.','Write your will and select “Save new will”. Set recipients and automatic sharing when you need them.')}</p>
     <ol className="steps-panel">{[[L('유언장 작성','Write your will'),L('작성 중인 내용은 이 브라우저에 자동 저장됩니다. 유언장을 저장하면 다시 읽거나 편지지로 볼 수 있습니다.','Your draft saves in this browser. Save a will to revisit it or view it on letter paper.')],[L('정기적으로 다시 읽기','Revisit your writing'),L('글을 저장한 뒤 원하는 주기를 고르면 내 이메일로 저장 목록 링크가 도착합니다. 글은 메일에 담지 않습니다.','Choose a schedule after saving. We’ll email you a link to your saved writing, without the text itself.')],[L('수신인 설정','Set recipients'),L('초대 링크를 받은 사람이 수신에 동의하고 패스키를 등록합니다. 지금 글이 공개되지는 않습니다.','The recipient accepts the invitation and registers a passkey. Your writing is not revealed now.')],[L('자동 전달 설정','Set up automatic sharing'),L('저장한 유언장과 무응답 기한을 선택합니다. 자동 전달을 켜면 선택한 글만 암호화해 서버에 보관합니다.','Choose a saved will and inactivity period. Enabling sharing uploads only that will, encrypted on your device.')]].map(([title,body],i)=><li key={i}><span className="step-number">0{i+1}</span><div><a href={['#write','#settings','#people','#settings'][i]}>{title}</a><p>{body}</p></div></li>)}</ol>
     <p className="small muted">{L('다른 기기에서도 이어 쓰려면 ','To continue on another device, set up ')}<a href="#storage">{L('보관과 동기화','Storage & sync')}</a>{L('에서 패스키로 암호화 동기화를 연결하세요. 새 글 작성 중인 초안은 이 브라우저에만 남습니다.',' with a passkey. Unsaved drafts in the new-writing screen stay in this browser.')}</p>
     <p><a href="#write">{L('유언장 작성','Write your will')}</a>{L('부터 시작하세요. 수신인과 자동 전달은 나중에 설정해도 됩니다.',' to get started. You can set recipients and automatic sharing later.')}</p>
    </section>
    <section className="home-section" id="explore"><h2>{L('둘러보기','Explore')}</h2>
     <div className="explore-grid">
      <a className="explore-card" href="#versions"><h3>{L('저장한 유언장','Saved wills')}</h3><p>{L('이전에 저장한 유언장을 다시 읽거나 해당 내용으로 수정합니다.','Read previously saved wills or use them to start editing.')}</p></a>
      <a className="explore-card" href="#people"><h3>{L('수신인','Recipients')}</h3><p>{L('글을 받을 사람을 등록하고 수신 동의를 확인합니다.','Add people to receive your writing and check their consent.')}</p></a>
      <a className="explore-card" href="#settings"><h3>{L('알림과 전달','Reminders & sharing')}</h3><p>{L('다시 읽기·안부 확인 이메일과 자동 전달 조건을 설정합니다.','Set review and check-in emails, and automatic sharing conditions.')}</p></a>
      <a className="explore-card" href="#faq"><h3>{L('자주 묻는 질문','FAQ')}</h3><p>{L('개인정보, 보관 방식과 법적 효력에 관한 안내를 확인합니다.','Learn about privacy, storage, and legal validity.')}</p></a>
     </div>
    </section>

    <section className="home-section" id="start">
     <h2>{L('시작하기','Get started')}</h2>
     <p>{L('전하고 싶은 말을 적고, 저장한 유언장을 편지지로 만나보세요. 필요할 때 수신인과 자동 전달을 설정할 수 있습니다.','Write what you want to share and view saved wills on letter paper. Set up recipients and automatic sharing when you need them.')}</p>
     <div className="actions home-actions"><a href="#write" className="start-link">{L('유언장 작성','Write your will')}</a><a href="#about" className="start-link">{L('프로젝트 소개','About the project')}</a></div>
    </section>
    <div className="quiet-note"><ShieldCheck size={17}/><p>{L('민감한 개인정보는 필요한 범위에서만 작성하세요. 저장한 글의 보관·전달 방식과 법적 효력은 이용 안내에서 확인할 수 있습니다.','Include sensitive personal information only when necessary. Read how your writing is stored and shared, and what to know about legal validity.')} <a href="#faq">{L('자세히 알아보기','Learn more')}</a></p></div>
   </>:route==='blog'||route.startsWith('blog/')?<Blog en={en} route={route}/>:route==='about'?<About en={en} restricted={!!config.environment&&(config.environment!=='production'||config.emailMode!=='public')}/>:route==='faq'?<FAQ en={en}/>:route.startsWith('mail-preferences/')?<MailPreferences en={en} token={route.split('/')[1]||''}/>:route==='privacy'||route==='terms'?<React.Suspense fallback={<p>{L('불러오는 중…','Loading…')}</p>}><Legal en={en} kind={route}/></React.Suspense>:!loaded?<p>{L('불러오는 중…','Loading…')}</p>:!data?authBox:data.legal?.required&&!isStorageRoute(route)?<AccountConsent key={data.user.id} en={en} state={data.legal} onDone={()=>refresh()}/>:(route==='write'||route==='versions'||route.startsWith('versions/local/')||route==='people'||route==='settings'||isStorageRoute(route))?<LocalWorkspace onPreferencesSaved={()=>refresh()} key={data.user.id} en={en} timezone={data.settings.timezone} route={route} model={localModel} legacyCount={data.versions.length}/>:route==='legacy-write'?<><p className="message">{L('이전 작성 화면입니다. 여기서 수정하면 기존 방식으로 서버에 저장됩니다.','Previous editor: changes here are saved to the server using the existing method.')} <a href="#write">{L('작성 화면으로 이동','Open editor')}</a></p>
    <PageTitle title={L('유언장 작성','Write your will')} sub={L('유언장이 아니어도 괜찮습니다. 일상의 생각이나 기억하고 싶은 일을 적고, 나중에 다시 읽어보세요.','It doesn’t have to be a will. Write down thoughts or experiences you’d like to revisit.')}/>
    <WritingStarters en={en} hasContent={!!draft} disabled={busy} onInsert={text=>{const next=appendStarter(draft,text);if(next.length>30000){setNotice(L('초안을 추가하면 30,000자를 넘습니다. 내용을 줄인 뒤 다시 시도해주세요.','Adding these prompts would exceed 30,000 characters. Shorten the draft and try again.'));return false;}edit(next);requestAnimationFrame(()=>{const editor=editorRef.current;if(editor){editor.focus();editor.setSelectionRange(next.length,next.length);editor.scrollTop=editor.scrollHeight;editor.scrollIntoView({block:'center'});}});return true;}}/>
    <div className="draft-title-group draft-title">
     <div className="draft-field-heading"><label htmlFor="draft-title">{L('제목','Title')}</label><TitlePreview title={versionName} timezone={data.settings.timezone} offset={data.user.clock_offset} en={en}/></div>
     <input id="draft-title" value={versionName} maxLength={80} aria-describedby="title-help" onChange={e=>{setVersionName(e.target.value);setSavedRecord(null);setDirty(true);setSaveStatus('saving');}} placeholder={L('제목을 입력하세요 (선택)','Enter a title (optional)')}/>
    </div>
    <div className="draft-field-heading draft-body-heading"><label htmlFor="draft-body">{L('본문','Body')}</label><div className="draft-meta"><span className={`save-state ${saveStatus==='error'?'danger':''}`} role="status">{saveStatus==='saving'?<Clock3 size={13}/>:<Check size={13}/>} {L(saveStatus==='saving'?'저장 중…':saveStatus==='error'?'저장 실패':'자동 저장됨',saveStatus==='saving'?'Saving…':saveStatus==='error'?'Save failed':'Autosaved')}</span><span className="draft-count">{draft.length.toLocaleString()} / 30,000</span></div></div>
    <textarea id="draft-body" ref={editorRef} className="letter-editor" maxLength={30000} value={draft} onChange={e=>edit(e.target.value)} placeholder={L('유언장 내용을 입력하세요.','Enter your will here.')}/>
    <section className="save-version"><button className="primary" disabled={busy||!draft.trim()} onClick={()=>run(async()=>{await saveDraft(draft);const v=await api('/versions','POST',{content:draft,label:versionName});await refresh();setSavedRecord(v.id);})}><Plus size={15}/>{L('유언장 저장','Save will')}</button>
     {savedRecord&&<p role="status">{L('유언장을 저장했습니다.','Will saved.')} <a href={`#versions/${encodeURIComponent(savedRecord)}`}>{L('저장한 유언장 보기','View saved will')}</a></p>}
    </section>
    <div className="writing-notes small muted">
     <p>{L('새 유언장을 저장해도 이전에 저장한 유언장은 유지되며, 글을 저장하면 마지막 활동 시각이 갱신됩니다.','Previously saved wills stay unchanged, and saving your writing updates your last activity.')}</p>
     <p className="writing-legal"><ShieldCheck size={16} aria-hidden="true"/><span>{L('이 서비스에 저장하는 것만으로 법적으로 유효한 유언장이 되지는 않습니다.','Saving here does not by itself create a legally valid will.')} <a href="#faq">{L('자주 묻는 질문','FAQ')}</a></span></p>
    </div>
   </>:route==='legacy-versions'?<>
    <PageTitle title={L('저장한 유언장','Saved wills')} sub={L('이전에 저장한 유언장을 읽고, 해당 내용으로 수정하거나 전달할 유언장으로 선택합니다.','Read previously saved wills, use them to start editing, or select a will for sharing.')}/>
    {!data.versions.length?<Empty icon={<FileText/>} text={L('아직 저장한 유언장이 없습니다.','No saved wills yet.')} action={<a href="#write">{L('유언장 작성','Write your will')} →</a>}/>:<>
     <div className="version-list">{data.versions.map((v,i)=><a key={v.id} className="version-row" href={`#versions/${encodeURIComponent(v.id)}`}><span className="version-number">{String(data.versions.length-i).padStart(2,'0')}</span><span><strong>{v.label}</strong><small>{date(v.created_at)}</small></span>{(data.settings.version_mode==='latest'?i===0:data.settings.version_id===v.id)&&<span className="badge">{data.settings.version_mode==='latest'?L('최신 · 전달할 유언장','Latest · will to share'):L('전달할 유언장','Will to share')}</span>}<ArrowUpRight size={15}/></a>)}</div>
    </>}
   </>:route.startsWith('versions/')?(()=>{const v=data.versions.find(v=>encodeURIComponent(v.id)===route.split('/')[1]);if(!v)return <><h1>{L('유언장을 찾을 수 없습니다.','Will not found.')}</h1><a href="#versions">{L('저장한 유언장으로 돌아가기','Back to saved wills')}</a></>;return <section className="will-detail"><a className="back-link" href="#legacy-versions">← {L('저장한 유언장','Saved wills')}</a><h1>{v.label}</h1><p className="small muted">{date(v.created_at)}</p><nav className="will-view-switch" aria-label={L('보기 방식','View mode')}><a href={`#versions/${encodeURIComponent(v.id)}`} aria-current={!route.endsWith('/letter')?'page':undefined}>{L('원문','Original text')}</a><a href={`#versions/${encodeURIComponent(v.id)}/letter`} aria-current={route.endsWith('/letter')?'page':undefined}>{L('편지지','Letter paper')}</a></nav>{route.endsWith('/letter')?<LetterView title={v.label} content={v.content} font={letterFont} onFont={setLetterFont} en={en}/>:<div className="version-preview"><p className="letter-content">{v.content.trimEnd()}</p></div>}{!route.endsWith('/letter')&&<><div className="button-row"><button disabled={busy||(data.settings.version_mode==='fixed'&&data.settings.version_id===v.id)} onClick={()=>run(()=>selectVersion(v.id))}><Check size={15}/>{data.settings.version_mode==='latest'?L('이 유언장으로 계속 전달','Keep sharing this will'):L('전달할 유언장으로 선택','Select will to share')}</button><button disabled={busy} onClick={()=>run(async()=>{if(dirty)await saveDraft(draft);const title=revisionTitle(v.label,locale);edit(v.content);setVersionName(title);await saveDraft(v.content,title);go('legacy-write');setNotice(L('선택한 유언장으로 제목과 내용을 불러왔습니다.','Loaded the selected will’s title and text for editing.'));})}><RotateCcw size={15}/>{L('이 내용으로 수정하기','Edit from this will')}</button></div><div className="will-action-notes small muted"><p>{L('전달할 유언장을 선택하면, 이후 전달에는 이 유언장이 사용됩니다.','Selecting this will sets it as the will to use for future sharing.')}</p><p>{L('‘이 내용으로 수정하기’를 누르면 작성 중인 제목과 내용을 이 유언장으로 바꿉니다. 저장한 원본은 그대로 유지됩니다.','“Edit from this will” replaces your current draft’s title and text with this will. The saved original stays unchanged.')}</p></div></>}</section>;})():route==='legacy-people' ?<People data={data} L={L} busy={busy} run={run} refresh={refresh}/>:route==='legacy-settings'?<><p className="small muted">{L('이 화면은 기존 서버 저장본의 전달 설정입니다. 로컬 작성본은 알림과 전달에서 설정하세요.','These settings apply to existing server copies. Configure local writing in Reminders & sharing.')} <a href="#write">{L('유언장 작성','Write your will')}</a></p><SettingsPage key={JSON.stringify(data.settings)} data={data} L={L} busy={busy} run={run} refresh={refresh} date={date} onViewVersion={id=>go(`versions/${encodeURIComponent(id)}`)}/></>:route==='inbox'?<>
    <PageTitle title={L('로컬 메일함','Local mailbox')} sub={L('외부로 보내지 않은 이메일 미리보기입니다. 확인 버튼도 직접 시험할 수 있습니다.','Email previews that haven’t been sent. You can test their confirmation buttons, too.')}/>
    {config.local&&<div className="simulation"><h2>{L('시간 시뮬레이션','Time simulation')}</h2><p>{L('테스트 시각','Test time')}: {date(data.now)}</p><div className="button-row"><button disabled={busy} onClick={()=>run(async()=>{await api('/dev/sample','POST');await refresh();})}>{L('두 메일 미리보기','Preview both emails')}</button>{[1,7,30,90].map(days=><button key={days} disabled={busy} onClick={()=>run(async()=>{await api('/dev/run','POST',{days});await refresh();})}>+{days}{L('일',' days')}</button>)}<button disabled={busy} onClick={()=>run(async()=>{await api('/dev/reset-clock','POST');await refresh();})}><RotateCcw size={14}/>{L('시계 초기화','Reset clock')}</button></div><p className="small muted">{L('시간 이동은 활동으로 기록되지 않습니다. 시계를 초기화하면 자동 전달이 꺼집니다.','Advancing time does not count as activity. Resetting the clock switches automatic sharing off.')}</p></div>}
    {!data.deliveries.length?<Empty icon={<Mail/>} text={L('아직 메일이 없습니다.','No emails yet.')} action={L('시간 시뮬레이션에서 미리보기를 생성할 수 있습니다.','Generate a preview using the time simulation.')}/>:<div className="mail-list">{data.deliveries.map(m=><button className="mail-row" key={m.id} onClick={()=>setMail(m)}><span className="mail-icon"><Mail size={18}/></span><span><span className="mail-kind">{kindLabel(m.kind)}</span><strong>{m.subject}</strong><small>{m.recipient} · {date(m.created_at)}</small></span><ArrowUpRight size={15}/></button>)}</div>}
   </>:<PageTitle title={L('페이지를 찾지 못했습니다.','Page not found.')} sub={L('메뉴에서 페이지를 선택해주세요.','Choose a page from the navigation.')}/>}
   <footer className="site-footer"><p className="footer-local-note">{L('전하고 싶은 말을 남기고, 오래 간직하세요.','Keep the words you want to share.')}</p><nav className="footer-nav" aria-label={L('하단 메뉴','Footer navigation')}>{routes.filter(r=>r!=='inbox').map(r=><a key={r} href={`#${r}`}>{labels[routes.indexOf(r)]}</a>)}</nav><nav className="legal-links small muted" aria-label={L('정책 안내','Policies')}><a href="#privacy">{L('개인정보처리방침','Privacy notice')}</a><a href="#terms">{L('이용약관','Terms of use')}</a><a href="mailto:hello@iwill.email">{L('문의','Contact')}</a></nav><a className="footer-author" href="#about"><img src="/favicon.svg?v=heart" alt="" width="32" height="32"/><span><span className="muted">by</span> iwill</span></a></footer>
  </main>
  {searchOpen&&<SearchDialog entries={searchCatalog} en={en} onClose={()=>setSearchOpen(false)} onSelect={openSearchResult}/>}
  {notice&&<div className="toast" role="status"><Check size={16}/>{notice}</div>}
  {mail&&<dialog ref={dialogRef} className={`modal ${mail.kind==='invitation'?'invitation-preview':''}`} aria-modal="true" aria-labelledby="mail-title" onCancel={()=>setMail(null)}><div className="modal-top"><span>{L('이메일 미리보기','Email preview')}</span><button autoFocus className="icon-button" aria-label={L('닫기','Close')} onClick={()=>setMail(null)}><X size={20}/></button></div><h2 id="mail-title">{mail.subject}</h2><p className="small muted">{L('받는 사람','To')}: {mail.recipient}<br/>{date(mail.created_at)}</p><p className="letter-content">{mail.body.trimEnd()}</p>{mail.actionUrl&&<a className="button primary" href={mail.actionUrl} onClick={()=>setMail(null)}>{L(mail.kind==='invitation'?'초대 확인하기':'안부 확인 페이지',mail.kind==='invitation'?'Review invitation':'Open check-in')} <ArrowRight size={15}/></a>}{mail.kind==='invitation'&&<nav className="invitation-links" aria-label={L('iwill 이용 안내','About iwill')}><a href={mail.aboutUrl||'#about'} onClick={()=>setMail(null)}>{L('iwill 소개','About iwill')}</a><a href={mail.faqUrl||'#faq'} onClick={()=>setMail(null)}>{L('자주 묻는 질문','FAQ')}</a></nav>}<p className="small muted">{L('이 메일은 외부로 발송되지 않았습니다.','This email was not sent externally.')}</p></dialog>}
 </>;
}
function PageTitle({title,sub}:{title:string;sub:string}){return <div className="page-intro"><h1>{title}</h1><p>{sub}</p></div>;}
function Empty({icon,text,action}:{icon:React.ReactNode;text:string;action:React.ReactNode}){return <div className="empty">{icon}<h2>{text}</h2><div className="small muted">{action}</div></div>;}
type Props={data:State;L:(ko:string,en:string)=>string;busy:boolean;run:(fn:()=>Promise<unknown>)=>Promise<void>;refresh:()=>Promise<void>};
function People({data,L,busy,run,refresh}:Props){
 const [name,setName]=useState(''),[email,setEmail]=useState('');
 const [removeId,setRemoveId]=useState<string|null>(null);
 return <><PageTitle title={L('수신인','Recipients')} sub={L('받을 사람도 먼저 동의합니다. 초대만으로 글이 공개되지는 않습니다.','Recipients agree first. An invitation does not reveal your letter.')}/>
 <form className="recipient-form" onSubmit={e=>{e.preventDefault();run(async()=>{await api('/recipients','POST',{name,email});setName('');setEmail('');await refresh();});}}><label>{L('이름','Name')}<input required maxLength={80} value={name} onChange={e=>setName(e.target.value)} placeholder={L('수신인 이름','Recipient name')}/></label><label>{L('이메일','Email')}<input required type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="name@example.com"/></label><button className="primary" disabled={busy}><Plus size={16}/>{L('수신인 추가','Add recipient')}</button></form>
 <p className="small muted">{L('초대 메일은 로컬 메일함에서 확인할 수 있습니다. 최대 10명까지 추가할 수 있습니다.','Find the invitation in the local mailbox. Add up to 10 recipients.')}</p>
 {!data.recipients.length?<Empty icon={<HeartHandshake/>} text={L('등록된 수신인이 없습니다.','No recipients added.')} action={L('수신인을 정하지 않아도 글을 쓰고 다시 읽을 수 있습니다.','You can write and reflect without choosing a recipient.')}/>:<div className="people-list">{data.recipients.map(r=><div className="person" key={r.id}><div className="avatar">{r.name.slice(0,1)}</div><div><strong>{r.name}</strong><small>{r.email}</small></div><span className={`badge ${r.verified_at?'':'neutral'}`}>{L(r.verified_at?'확인됨':'동의 대기',r.verified_at?'Confirmed':'Pending')}</span>{removeId===r.id?<div className="button-row"><button className="danger" onClick={()=>run(async()=>{await api(`/recipients/${r.id}`,'DELETE');setRemoveId(null);await refresh();})}>{L('삭제 확인','Confirm removal')}</button><button onClick={()=>setRemoveId(null)}>{L('취소','Cancel')}</button></div>:<button className="icon-button" aria-label={L(`${r.name} 삭제`,`Remove ${r.name}`)} onClick={()=>setRemoveId(r.id)}><X size={16}/></button>}</div>)}</div>}
 <div className="quiet-note"><ShieldCheck size={17}/><p>{L('확인된 수신인에게만 선택한 유언장을 전달합니다. 마지막 확인 수신인을 삭제하면 자동 전달이 꺼집니다.','Only confirmed recipients receive the selected will. Removing the last confirmed recipient turns automatic sharing off.')}</p></div></>;
}
function SettingsPage({data,L,busy,run,refresh,date,onViewVersion}:Props&{date:(n:number)=>string;onViewVersion:(id:string)=>void}){
 const [s,setS]=useState<Settings>(data.settings);
 const set=(k:keyof Settings,v:number)=>setS(previous=>({...previous,[k]:v}));
 const ready=(s.version_mode==='latest'?data.versions.length>0:!!s.version_id)&&data.recipients.some(r=>r.verified_at);
 const changed=JSON.stringify(s)!==JSON.stringify(data.settings);
 const valid=validateSettings(s);
 const resolvedVersion=s.version_mode==='latest'?data.versions[0]:data.versions.find(v=>v.id===s.version_id);
 return <><PageTitle title={L('알림과 전달 설정','Reminders and sharing')} sub={L('이메일 주기와 무응답 시 전달 조건을 설정합니다.','Set email intervals and conditions for sharing after inactivity.')}/>
 <SharingProgress settings={s} data={data} changed={changed} L={L}/>
 <div className="activity-panel"><div className="activity-summary"><span>{L('마지막 활동','Last activity')}<strong>{date(data.user.last_activity_at)}</strong></span><button disabled={busy} onClick={()=>run(async()=>{await api('/checkin','POST');await refresh();})}><Check size={16}/>{L('잘 지내고 있어요','I’m doing well')}</button></div><UpcomingSchedule data={data} L={L} date={date}/></div>
 {data.settings.released_at&&<p className="message">{L('전달 미리보기가 생성되었습니다. 새로 활성화하려면 설정을 저장해주세요. 이미 전송된 이메일은 회수할 수 없습니다.','Sharing previews were generated. Save settings to re-arm. Emails already sent cannot be recalled.')}</p>}
 {data.settings.warning_at&&!data.settings.released_at&&<p className="message">{L('현재 전달 유예기간입니다. 안부를 확인하면 대기가 취소됩니다.','A sharing grace period is active. Checking in cancels the pending release.')}</p>}
 <form onSubmit={e=>{e.preventDefault();if(!valid)return;run(async()=>{await api('/settings','PUT',{...s,armed:!!s.armed});await refresh();});}}>
 <section className="settings-section"><h2>{L('시간대','Time zone')}</h2>
 <label className="field">{L('날짜 표시 및 일정 계산','Dates and scheduling')}<select value={s.timezone} onChange={e=>setS(previous=>({...previous,timezone:e.target.value}))}>
 {[...new Set(['Asia/Seoul','America/Los_Angeles',browserTimezone(),s.timezone,'UTC',...Intl.supportedValuesOf('timeZone')])].map(zone=><option key={zone} value={zone}>{zone==='Asia/Seoul'?L('한국 시간','Korea time')+' · '+zone:zone==='America/Los_Angeles'?L('태평양 시간','Pacific time')+' · '+zone:zone}</option>)}
 </select></label><p className="small muted">{L('언어와 별도로 저장됩니다. 시간대를 변경하면 저장 시점부터 이메일 주기를 다시 계산합니다. 월·년 주기는 현지 시각을 유지하고 서머타임을 반영합니다. 일 단위 주기는 24시간 간격입니다.','Saved independently of language. Changing the time zone restarts email intervals when you save. Monthly and yearly schedules keep local time and adjust for daylight saving. Day-based intervals use 24-hour days.')}</p>
 </section>
 <section className="settings-section"><h2>{L('이메일 주기','Email intervals')}</h2>
  <IntervalField name="reflection_days" value={s.reflection_days} months={s.reflection_months} onChange={(v,months=0)=>setS(previous=>({...previous,reflection_days:v,reflection_months:months}))} L={L} title={L('유언장 다시 읽기','Review your will')} help={L('전달할 유언장 설정에 따라 저장한 유언장을 받습니다.','Receive a saved will using your will-to-share setting.')}/>
  <IntervalField name="checkin_days" value={s.checkin_days} months={s.checkin_months} onChange={(v,months=0)=>setS(previous=>({...previous,checkin_days:v,checkin_months:months}))} L={L} title={L('안부 확인','Check-in')} help={L('안부 확인 버튼이 있는 이메일을 받습니다.','Receive an email with a check-in button.')}/>
 </section>
 <section className="settings-section"><h2>{L('수신인에게 전달','Sharing with recipients')}</h2>
 <div className="setting-row"><label htmlFor="armed"><strong>{L('자동 전달','Automatic sharing')}</strong><small>{L('기본은 꺼짐입니다. 확인된 수신인과 저장한 유언장이 필요합니다.','Off by default. Requires a confirmed recipient and a saved will.')}</small></label><input id="armed" type="checkbox" role="switch" checked={!!s.armed} disabled={!ready} onChange={e=>set('armed',e.target.checked?1:0)}/></div>
 <label className="field">{L('전달할 유언장','Will to share')}<select aria-describedby="version-help" value={s.version_mode==='latest'?'latest':s.version_id||''} onChange={e=>{
  const value=e.target.value;
  setS(previous=>({...previous,version_mode:value==='latest'?'latest':'fixed',version_id:value==='latest'?null:value||null,armed:value?previous.armed:0}));
 }}><option value="">{L('유언장을 선택해주세요','Choose a will')}</option><option value="latest">{L('항상 최신 유언장','Always use the latest saved will')}</option><optgroup label={L('특정 유언장','Specific will')}>{data.versions.map(v=><option key={v.id} value={v.id}>{v.label}</option>)}</optgroup></select></label>
 <p id="version-help" className="small muted">{s.version_mode==='latest'?L('‘유언장 저장’으로 남긴 가장 최근 유언장을 전달합니다. 새 유언장을 저장하면 자동으로 바뀌며, 작성 중인 내용은 포함하지 않습니다.','Shares the latest will saved with “Save will”. Saving a new will updates the selection automatically. Your current draft is excluded.'):L('선택한 유언장을 계속 전달합니다. 새 유언장을 저장해도 바뀌지 않습니다.','Keeps sharing the selected will, even when you save a new one.')}{s.version_mode==='latest'&&!data.versions.length&&<> {L('작성 화면에서 먼저 ‘유언장 저장’을 눌러주세요.','Select “Save will” on the writing page first.')}</>}</p>
 {s.version_mode==='latest'&&<p className="resolved-version small muted">{L('현재 선택: ','Current selection: ')}{resolvedVersion?<button type="button" className="version-link" title={date(resolvedVersion.created_at)} onClick={()=>onViewVersion(resolvedVersion.id)}>{resolvedVersion.label}</button>:L('저장한 유언장 없음','No saved will')}</p>}
 <IntervalField name="inactivity_days" value={s.inactivity_days} onChange={v=>set('inactivity_days',v)} minimum={Number.isFinite(s.checkin_days)?maxCheckinDays(s.checkin_days,s.checkin_months)+1:2} L={L} title={L('무응답 기한','Inactivity period')} help={L('마지막 활동 이후의 기간입니다. 안부 확인 주기보다 길어야 합니다.','Time since your last activity. Must be longer than the check-in interval.')}/>
 <IntervalField name="grace_days" value={s.grace_days} onChange={v=>set('grace_days',v)} L={L} title={L('추가 유예기간','Additional grace period')} help={L('전달 예고 이후 응답을 기다립니다. 추가 확인 후 최소 하루가 지나야 전달합니다.','Wait for a response after the notice. Sharing is at least one day after the reminder.')}/>
 <p className="small muted">{L('무응답은 사망 확인을 뜻하지 않습니다. 확인 버튼·새 로그인·글 저장·설정 저장은 활동으로 기록됩니다. 메일 열람, 링크 접속, 자동 세션 갱신은 기록되지 않습니다.','Inactivity is not confirmation of death. Check-ins, a new sign-in, writing and saving settings count as activity. Email opens, link visits and automatic session refreshes do not.')}</p>
 </section>
 {!valid&&<p className="danger small" role="alert">{L('주기를 표시된 범위 안의 정수로 입력해주세요. 무응답 기한은 안부 확인 주기보다 길어야 합니다.','Enter whole days within the shown ranges. Inactivity must be longer than the check-in interval.')}</p>}
 <div className="button-row"><button className="primary" disabled={busy||!valid}>{L('설정 저장','Save settings')} <Check size={15}/></button><span className="small muted">{L('저장하면 전달 대기도 취소됩니다.','Saving also cancels pending sharing.')}</span></div></form>
 </>;
}
createRoot(document.getElementById('root')!).render(<App/>);

function TitlePreview({title,timezone,offset,en}:{title:string;timezone:string;offset:number;en:boolean}) {
 const [now,setNow]=useState(Date.now());
 useEffect(()=>{
  if(title.trim())return;
  let timer:ReturnType<typeof setTimeout>;
  const update=()=>{const current=Date.now();setNow(current);timer=setTimeout(update,60000-((current+offset)%60000));};
  update();return()=>clearTimeout(timer);
 },[title,offset]);
 return <p id="title-help" className="small muted">{title.trim()?(en?'Your entered title will be used.':'입력한 제목으로 저장합니다.'):<>{en?'Automatic title: ':'자동 제목: '}{savedTitle('',now+offset,timezone,en?'en':'ko')} <span>({en?'based on the save time':'저장 시각 기준'})</span></>}</p>;
}
