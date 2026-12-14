import React,{useEffect,useRef,useState} from 'react';
import {createLetterZip} from './letter-download';
import {LetterLightbox} from './LetterLightbox';
import {PAPER,paginate} from './letter-layout';
import {renderLetterPage} from './letter-renderer';
export type LetterFont='original'|'plain'|'nanum'|'caveat';
export const fontFamily=(font:LetterFont)=>font==='original'?'"Iwill Homemade Apple", "Iwill Nanum", cursive':font==='nanum'?'"Iwill Nanum", sans-serif':font==='caveat'?'"Iwill Caveat", "Iwill Nanum", sans-serif':'sans-serif';
export function FontSelect({font,onChange,en}:{font:LetterFont;onChange:(v:LetterFont)=>void;en:boolean}){
 return <label className="font-select">{en?'Writing font':'글꼴'}<select value={font} onChange={e=>onChange(e.target.value as LetterFont)}><option value="original">{en?'Original · Homemade Apple':'원본 필기체 · Homemade Apple'}</option><option value="plain">{en?'Default':'기본 글꼴'}</option><option value="nanum">{en?'Nanum Pen · Korean':'나눔손글씨 펜 · 한국어'}</option><option value="caveat">Caveat · English</option></select></label>;
}
export function LetterView({title,content,font,onFont,en}:{title:string;content:string;font:LetterFont;onFont:(f:LetterFont)=>void;en:boolean}){
 const pageButtons=useRef<(HTMLButtonElement|null)[]>([]);
 const opened=useRef({index:0,x:0,y:0});
 const openPage=(index:number)=>{opened.current={index,x:window.scrollX,y:window.scrollY};setExpanded(index);};
 const closePage=()=>{
  const last=expanded;setExpanded(null);
  requestAnimationFrame(()=>{
   if(last===null)return;
   const button=pageButtons.current[last];button?.focus({preventScroll:true});
   if(last===opened.current.index)window.scrollTo({left:opened.current.x,top:opened.current.y,behavior:'instant'});
   else {button?.scrollIntoView({block:'nearest',inline:'center',behavior:'instant'});window.scrollTo({left:opened.current.x,top:opened.current.y,behavior:'instant'});}
  });
 };
 const [downloading,setDownloading]=useState(false),[downloadError,setDownloadError]=useState(false);
 const downloadAll=async()=>{
  if(downloading||!pages.length)return;
  setDownloading(true);setDownloadError(false);
  try{
   const images=await Promise.all(pages.map(async url=>{const response=await fetch(url);if(!response.ok)throw Error('image');return response.blob();}));
   const bytes=await createLetterZip(images);
   const url=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:'application/zip'}));
   const link=document.createElement('a');link.href=url;link.download='iwill-letters.zip';link.click();
   setTimeout(()=>URL.revokeObjectURL(url),60000);
  }catch{setDownloadError(true);}finally{setDownloading(false);}
 };
 const [demo,setDemo]=useState(false);
 const [expanded,setExpanded]=useState<number|null>(null);
 const [pages,setPages]=useState<string[]>([]),[error,setError]=useState(false),[lined,setLined]=useState(()=>localStorage.getItem('iwill-letter-lines')!=='off');
 useEffect(()=>{localStorage.setItem('iwill-letter-lines',lined?'on':'off');},[lined]);
 const [shaded,setShaded]=useState(()=>localStorage.getItem('iwill-letter-shading')!=='off');
 useEffect(()=>{localStorage.setItem('iwill-letter-shading',shaded?'on':'off');},[shaded]);
 useEffect(()=>{
  let stopped=false;const urls:string[]=[];setExpanded(null);setPages([]);setError(false);
  (async()=>{
   if(font!=='plain')await document.fonts.load('32px "Iwill Nanum"');
   if(font==='original')await document.fonts.load('32px "Iwill Homemade Apple"');
   if(font==='caveat')await document.fonts.load('32px "Iwill Caveat"');
   const canvas=document.createElement('canvas');canvas.width=PAPER.width;canvas.height=PAPER.height;
   const ctx=canvas.getContext('2d');if(!ctx)throw Error('canvas');
   ctx.font=`${PAPER.fontSize}px ${fontFamily(font)}`;
   const sample=Array.from({length:60},(_,i)=>en?`${i+1}. A quiet moment, a kind word, a memory to keep.`:`${i+1}. 함께한 시간과 고마운 마음을 오래 기억하고 싶습니다.`).join('\n');
   const sheets=paginate(demo?(en?'A letter to remember · Example':'기억하고 싶은 순간 · 체험 예시'):title,demo?sample:content.trimEnd(),s=>ctx.measureText(s).width);
   for(let p=0;p<sheets.length;p++){
    if(stopped)return;
    const rendered=await renderLetterPage(sheets[p],fontFamily(font),lined,p+1,sheets.length,shaded);
    const blob=await new Promise<Blob>((resolve,reject)=>rendered.toBlob(b=>b?resolve(b):reject(Error('export')),'image/png'));
    if(stopped)return;urls.push(URL.createObjectURL(blob));
   }
   if(!stopped)setPages([...urls]);
  })().catch(()=>{if(!stopped)setError(true);});
  return()=>{stopped=true;urls.forEach(URL.revokeObjectURL);};
 },[title,content,font,lined,shaded,demo,en]);
 return <section className="letter-view" aria-label={en?'Letter preview':'편지지 미리보기'}><div className="letter-controls"><FontSelect font={font} onChange={onFont} en={en}/><label><input type="checkbox" checked={lined} onChange={e=>setLined(e.target.checked)}/>{en?'Ruled paper':'줄 편지지'}</label><label><input type="checkbox" checked={shaded} onChange={e=>setShaded(e.target.checked)}/>{en?'Paper shading':'종이 명암'}</label></div><button className="letter-demo-toggle" aria-pressed={demo} onClick={()=>setDemo(!demo)}>{demo?(en?'Return to my letter':'내 편지지로 돌아가기'):(en?'Try a multi-page example':'여러 장 예시 보기')}</button>{demo&&<p className="small muted" role="status">{en?'Example only. Your saved will is unchanged. Tap a page to try zooming and swiping.':'체험용 예시입니다. 저장한 유언장은 바뀌지 않습니다. 페이지를 눌러 확대와 넘기기를 체험하세요.'}</p>}{error?<p role="alert">{en?'Could not load the font or create images. Reload the page to try again.':'글꼴 또는 이미지 생성에 실패했습니다. 페이지를 새로고침해 다시 시도해주세요.'}</p>:!pages.length?<p role="status">{en?'Preparing pages…':'편지지를 준비하고 있습니다…'}</p>:<><div className="letter-gallery-toolbar"><span className="small muted">{en?`${pages.length} ${pages.length===1?'page':'pages'} · Tap to enlarge`:`${pages.length}쪽 · 눌러서 크게 보기`}</span><button disabled={downloading} onClick={downloadAll}>{downloading?(en?'Preparing ZIP…':'ZIP 준비 중…'):(en?'Download all · ZIP':'전체 다운로드 · ZIP')}</button></div>{downloadError&&<p role="alert" className="small">{en?'Could not prepare the download. Please try again.':'다운로드를 준비하지 못했습니다. 다시 시도해주세요.'}</p>}<div className="letter-gallery" role="region" aria-label={en?'Letter pages':'편지지 페이지'} tabIndex={0}>{pages.map((url,i)=><figure key={url}><button ref={el=>{pageButtons.current[i]=el;}} className="letter-page-open" onClick={()=>openPage(i)} aria-label={en?`Enlarge page ${i+1}`:`${i+1}쪽 확대해서 보기`}><img src={url} alt={en?`Letter page ${i+1} of ${pages.length}`:`편지지 ${pages.length}쪽 중 ${i+1}쪽`}/></button><figcaption><a href={url} download={`iwill-letter-${i+1}.png`}>{en?`Download page ${i+1} · PNG`:`${i+1}쪽 이미지 다운로드 · PNG`}</a></figcaption></figure>)}</div></>}{expanded!==null&&pages[expanded]&&<LetterLightbox pages={pages} index={expanded} onIndex={setExpanded} onClose={closePage} en={en}/>}</section>;
}
