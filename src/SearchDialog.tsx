import {useEffect, useRef, useState} from 'react';
import {Search} from 'lucide-react';
import {searchEntries, searchExcerpt, type SearchEntry} from './search';

export function SearchDialog({entries,en,onClose,onSelect}:{
 entries: SearchEntry[]; en: boolean; onClose:()=>void; onSelect:(entry:SearchEntry)=>void;
}) {
 const dialog=useRef<HTMLDialogElement>(null);
 const input=useRef<HTMLInputElement>(null);
 const [query,setQuery]=useState('');
 const [active,setActive]=useState(0);
 const results=searchEntries(entries,query);
 const selected=Math.min(active,Math.max(0,results.length-1));
 useEffect(()=>{dialog.current?.showModal();input.current?.focus();},[]);
 useEffect(()=>{document.getElementById(`search-result-${selected}`)?.scrollIntoView({block:'nearest'});},[selected]);
 const kinds=en?{page:'Page',draft:'Draft',version:'Saved will',recipient:'Recipient',mail:'Email'}:{page:'페이지',draft:'초안',version:'저장한 유언장',recipient:'수신인',mail:'이메일'};
 return <dialog ref={dialog} className="search-dialog" aria-label={en?'Search iwill':'iwill 검색'} onCancel={onClose} onClick={e=>{if(e.target===e.currentTarget){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)onClose();}}}>
  <div className="search-head"><Search size={18}/><input ref={input} type="search" value={query}
   aria-label={en?'Search query':'검색어'} placeholder={en?'Search pages and your content…':'페이지와 내 콘텐츠 검색…'}
   role="combobox" aria-autocomplete="list" aria-expanded="true" aria-controls="search-results"
   aria-activedescendant={results.length?`search-result-${selected}`:undefined}
   onChange={e=>{setQuery(e.target.value);setActive(0);}}
   onKeyDown={e=>{
    if(e.key==='ArrowDown'){e.preventDefault();setActive((selected+1)%Math.max(results.length,1));}
    if(e.key==='ArrowUp'){e.preventDefault();setActive((selected-1+results.length)%Math.max(results.length,1));}
    if(e.key==='Enter'&&results[selected]){e.preventDefault();onSelect(results[selected]);}
   }}/><button className="search-close" aria-label={en?'Close search':'검색 닫기'} onClick={onClose}><kbd>Esc</kbd></button></div>
  <p className="search-status" role="status">{query.trim()?(en?`${results.length} ${results.length===1?'result':'results'}`:`검색 결과 ${results.length}개`):(en?'Pages · Your content is searched only in this browser session.':'페이지 · 내 콘텐츠는 현재 브라우저 세션에서만 검색합니다.')}</p>
  <div className="search-results" id="search-results" role="listbox" aria-label={en?'Search results':'검색 결과'}>
   {results.map((entry,i)=><a key={entry.id} id={`search-result-${i}`} className="search-result" role="option" aria-selected={selected===i}
    href={`#${entry.route}`} onMouseEnter={()=>setActive(i)} onClick={e=>{e.preventDefault();onSelect(entry);}}>
    <small>{kinds[entry.kind]}</small><strong>{entry.title}</strong><p>{searchExcerpt(entry.body,query)}</p>
   </a>)}
  </div>
  {!results.length&&<p className="search-status">{en?'No matches. Try a page name or another word.':'검색 결과가 없습니다. 페이지 이름이나 다른 단어를 입력해보세요.'}</p>}
  <div className="search-help"><span>↑ ↓ {en?'Move':'이동'}</span><span>↵ {en?'Open':'열기'}</span><span>Esc {en?'Close':'닫기'}</span></div>
 </dialog>;
}
