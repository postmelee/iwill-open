import React,{useEffect,useRef,useState} from 'react';
import {constrain,pinch,swipe,canSwipe,type Point,type View} from './letter-gestures';

export function LetterLightbox({pages,index,onIndex,onClose,en}:{pages:string[];index:number;onIndex:(i:number)=>void;onClose:()=>void;en:boolean}){
 const dialog=useRef<HTMLDialogElement>(null),viewport=useRef<HTMLDivElement>(null);
 const [size,setSize]=useState({width:1,height:1});
 const [view,setView]=useState<View>({scale:1,x:0,y:0});
 const current=useRef(view),points=useRef(new Map<number,Point>()),start=useRef<Point|null>(null),hadPinch=useRef(false),startedFitted=useRef(false);
 const backgroundDown=useRef(false),moved=useRef(false);
 const fit=Math.min(size.width/1240,size.height/1754),pw=1240*fit,ph=1754*fit;
 const update=(next:View)=>{const value=constrain(next,size.width,size.height,pw,ph);current.current=value;setView(value);};
 const reset=()=>{current.current={scale:1,x:0,y:0};setView(current.current);points.current.clear();start.current=null;};
 useEffect(()=>{const previous=document.activeElement as HTMLElement|null;dialog.current?.showModal();return()=>{dialog.current?.close();previous?.focus({preventScroll:true});};},[]);
 useEffect(()=>{const el=viewport.current;if(!el)return;const observer=new ResizeObserver(()=>{setSize({width:el.clientWidth,height:el.clientHeight});reset();});observer.observe(el);return()=>observer.disconnect();},[]);
 useEffect(()=>{reset();},[index]);
 const move=(delta:number)=>onIndex(Math.max(0,Math.min(pages.length-1,index+delta)));
 const point=(e:React.PointerEvent):Point=>{const rect=viewport.current!.getBoundingClientRect();return{x:e.clientX-rect.left-size.width/2,y:e.clientY-rect.top-size.height/2};};
 const outsidePaper=(p:Point)=>Math.abs(p.x-current.current.x)>pw*current.current.scale/2||Math.abs(p.y-current.current.y)>ph*current.current.scale/2;
 const down=(e:React.PointerEvent<HTMLDivElement>)=>{if(e.pointerType==='mouse'&&e.button!==0)return;e.currentTarget.setPointerCapture(e.pointerId);points.current.set(e.pointerId,point(e));if(points.current.size===1){start.current=point(e);moved.current=false;hadPinch.current=false;startedFitted.current=current.current.scale===1;}else hadPinch.current=true;};
 const drag=(e:React.PointerEvent<HTMLDivElement>)=>{
  if(!points.current.has(e.pointerId))return;
  if(start.current&&Math.hypot(point(e).x-start.current.x,point(e).y-start.current.y)>8)moved.current=true;
  const before=[...points.current.values()],old=points.current.get(e.pointerId)!;points.current.set(e.pointerId,point(e));const after=[...points.current.values()];
  if(after.length===2){const center=(p:Point[])=>({x:(p[0].x+p[1].x)/2,y:(p[0].y+p[1].y)/2});const distance=(p:Point[])=>Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y);const d=distance(before);if(d>0)update(pinch(current.current,center(before),center(after),distance(after)/d));}
  else if(after.length===1&&current.current.scale>1){const p=point(e);update({...current.current,x:current.current.x+p.x-old.x,y:current.current.y+p.y-old.y});}
 };
 const end=(e:React.PointerEvent<HTMLDivElement>,cancel=false)=>{
  if(!points.current.has(e.pointerId))return;
  if(!cancel&&!hadPinch.current&&!moved.current&&points.current.size===1&&start.current&&outsidePaper(start.current)&&outsidePaper(point(e))){onClose();return;}
  if(canSwipe(startedFitted.current,hadPinch.current,cancel,points.current.size,current.current.scale)&&start.current){const p=point(e);const delta=swipe(p.x-start.current.x,p.y-start.current.y);if(delta)move(delta);}
  points.current.delete(e.pointerId);if(cancel){hadPinch.current=true;start.current=null;}if(!points.current.size)start.current=null;
 };
 const zoom=view.scale>1;
 return <dialog ref={dialog} className="letter-lightbox" aria-label={en?'Enlarged letter':'편지지 확대 보기'} onCancel={e=>{e.preventDefault();onClose();}} onPointerDown={e=>{backgroundDown.current=(e.target===e.currentTarget||(e.target as HTMLElement).classList.contains('letter-lightbox-stage'));}} onPointerUp={e=>{if(backgroundDown.current&&(e.target===e.currentTarget||(e.target as HTMLElement).classList.contains('letter-lightbox-stage')))onClose();backgroundDown.current=false;}} onKeyDown={e=>{if(e.key==='ArrowLeft'){e.preventDefault();move(-1);}if(e.key==='ArrowRight'){e.preventDefault();move(1);}}}>
  <div className="letter-lightbox-toolbar"><span aria-live="polite">{en?`Page ${index+1} of ${pages.length}`:`${pages.length}쪽 중 ${index+1}쪽`}</span><div><a className="letter-download" href={pages[index]} download={`iwill-letter-${index+1}.png`} aria-label={en?'Download this page · PNG':'이 페이지 다운로드 · PNG'}>{en?'Download PNG':'PNG 다운로드'}</a><button onClick={onClose}>{en?'Close':'닫기'}</button></div></div>
  <div className="letter-lightbox-stage"><div ref={viewport} className={`letter-lightbox-viewport gesture-viewport ${zoom?'is-zoomed':''}`} onPointerDown={down} onPointerMove={drag} onPointerUp={e=>end(e)} onPointerCancel={e=>end(e,true)} onLostPointerCapture={e=>end(e,true)}>
   <img draggable={false} style={{width:pw,height:ph,transform:`translate(-50%, -50%) translate(${view.x}px, ${view.y}px) scale(${view.scale})`}} src={pages[index]} alt={en?`Letter page ${index+1}`:`편지지 ${index+1}쪽`} />
  </div>
  {pages.length>1&&<nav className="letter-side-navigation" style={{width:Math.min(size.width,pw)+128}} aria-label={en?'Letter pages':'편지지 페이지'}><button disabled={index===0} onClick={()=>move(-1)} aria-label={en?'Previous page':'이전 페이지'}>←</button><button disabled={index===pages.length-1} onClick={()=>move(1)} aria-label={en?'Next page':'다음 페이지'}>→</button></nav>}</div>
  <p className="letter-gesture-hint small muted"><span className="letter-touch-hint">{en?'Pinch to zoom; drag to move. Swipe between pages when fitted to the screen.':'두 손가락으로 확대·축소하고, 확대한 뒤 끌어서 이동하세요. 화면에 맞춘 상태에서는 좌우로 넘길 수 있습니다.'}</span><span className="letter-key-hint">{en?'Use ← → to turn pages. Press Esc or click outside the paper to close.':'← → 방향키로 페이지를 넘기세요. Esc 또는 편지지 바깥을 누르면 닫힙니다.'}</span></p>
  <div className="letter-lightbox-footer">{pages.length>1&&<nav aria-label={en?'Letter pages':'편지지 페이지'}><button disabled={index===0} onClick={()=>move(-1)} aria-label={en?'Previous page':'이전 페이지'}>← {en?'Previous':'이전'}</button><button disabled={index===pages.length-1} onClick={()=>move(1)} aria-label={en?'Next page':'다음 페이지'}>{en?'Next':'다음'} →</button></nav>}</div>
 </dialog>;
}
