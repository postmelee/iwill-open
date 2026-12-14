import React,{useState,useEffect,useRef} from 'react';
const starters=[
 {
  "ko": "소중한 사람에게",
  "en": "To someone dear",
  "source": "Stanford · Who Matters Most",
  "originalTitle": "Who Matters Most Letter",
  "url": "https://med.stanford.edu/letter/friendsandfamily.html",
  "descKo": "소중한 사람과 추억을 돌아보는 일곱 단계",
  "descEn": "Seven steps through relationships and memories",
  "textKo": "1. 내 삶의 소중한 사람들\n내게 중요한 사람들과 그들에게 자랑스럽게 생각하는 점을 적어보세요.\n\n2. 간직하고 싶은 순간\n삶의 중요한 순간이나 함께 보낸 평범한 날의 기억을 떠올려보세요.\n\n3. 사과하고 싶은 일\n상처를 준 일이 있다면 전하고 싶은 사과를 적어보세요. 자신의 지난 실수도 돌아봅니다.\n\n4. 용서에 관한 마음\n마음에 남은 상처와, 용서에 대해 지금 느끼는 마음을 적어보세요.\n\n5. 받은 사랑과 돌봄에 대한 감사\n고마웠던 구체적인 일과 그때의 마음을 적어보세요.\n\n6. 사랑한다는 말\n가족과 친구들에게 평소 말로 전하기 어려웠던 마음을 남겨보세요.\n\n7. 작별 인사 (선택)\n남기고 싶은 마지막 인사가 있다면 적어보세요. 불편하다면 나중으로 미뤄도 괜찮습니다.",
  "textEn": "1. People who matter\nName the important people in your life and what makes you proud of them.\n\n2. Moments to keep\nRecall meaningful milestones and ordinary moments shared with loved ones.\n\n3. An apology\nConsider any hurt you caused and what you want to say. Reflect on forgiving yourself, too.\n\n4. Forgiveness\nWrite about old hurts and how you feel about forgiveness today.\n\n5. Gratitude\nRemember specific acts of care and what they meant to you.\n\n6. Love\nPut into words the affection you want your family and friends to know.\n\n7. Goodbye (optional)\nLeave a farewell if you wish. You can postpone this step if it feels uncomfortable."
 },
 {
  "ko": "감사 편지",
  "en": "A letter of gratitude",
  "source": "UC Berkeley · Gratitude Letter",
  "originalTitle": "Gratitude Letter",
  "url": "https://ggia.berkeley.edu/practice/gratitude_letter",
  "descKo": "고마운 일과 그 일이 내 삶에 남긴 영향",
  "descEn": "A kindness and its lasting impact",
  "textKo": "고마운 ______에게,\n\n아직 충분히 전하지 못한 감사가 있습니다.\n\n당신이 내게 해준 일은…\n(구체적인 상황을 떠올려보세요.)\n\n그 일이 고마운 이유는…\n\n그 경험으로 내 삶에 달라진 점은…\n\n요즘 나는 이렇게 지내고 있습니다…\n\n지금도 당신의 마음을 떠올리는 순간은…",
  "textEn": "Dear ______,\n\nThere is something I have not fully thanked you for.\n\nWhat you did for me was…\n(Describe a particular event.)\n\nI feel grateful because…\n\nThe difference it made in my life was…\n\nThese days, my life is…\n\nI still think of your kindness when…"
 },
 {
  "ko": "내 삶 돌아보기",
  "en": "Looking back on my life",
  "source": "StoryCorps · Great Questions",
  "originalTitle": "Great Questions",
  "url": "https://storycorps.org/participate/great-questions/",
  "descKo": "어린 시절, 관계, 삶에서 배운 것",
  "descEn": "Childhood, relationships, and lessons",
  "textKo": "나의 이야기를 남기며,\n\n어린 시절을 떠올리면 생각나는 장소와 사람은…\n\n내 삶의 방향에 영향을 준 사람과 그에게 배운 것은…\n\n기쁨이나 어려움을 겪으며 달라진 나의 모습은…\n\n내가 해낸 일 중 마음에 남는 것은…\n\n지금까지의 삶에서 얻은 배움은…\n\n나를 기억할 사람들에게 전하고 싶은 이야기는…",
  "textEn": "Leaving a little of my story,\n\nPlaces and people I associate with childhood are…\n\nSomeone who shaped my direction, and what I learned from them…\n\nHow joy or hardship has changed me…\n\nAn accomplishment that still matters to me…\n\nWhat experience has taught me so far…\n\nA story I want to leave for people who remember me…"
 },
 {
  "ko": "한 해 돌아보기",
  "en": "Looking back on the year",
  "source": "YearCompass",
  "originalTitle": "YearCompass",
  "url": "https://yearcompass.com/en/",
  "descKo": "지난 한 해를 돌아보고 다음 해를 생각하기",
  "descEn": "Reflect on the past year and look ahead",
  "textKo": "한 해를 마무리하며,\n\n일정이나 사진을 보며 떠오르는 올해의 일은…\n\n가족, 관계, 일, 건강에서 기억할 변화는…\n\n잘해낸 일과 어려웠던 일은…\n\n그 과정에서 배운 점과 고마운 사람은…\n\n다음 해에도 이어가고 싶은 것은…\n\n앞으로 시간을 들이고 싶은 일과 작은 실천은…",
  "textEn": "As this year comes to a close,\n\nLooking through my calendar or photos, I remember…\n\nChanges in family, relationships, work, or health…\n\nWhat went well and what was difficult…\n\nWhat I learned and whom I feel grateful to…\n\nWhat I want to carry into next year…\n\nWhat I want to make time for, and one small step…"
 }
];
export function appendStarter(current:string,starter:string){return current ? `${current}\n\n${starter}` : starter;}
export function WritingStarters({en,hasContent,onInsert,disabled}:{en:boolean;hasContent:boolean;onInsert:(s:string)=>boolean;disabled:boolean}){
 const [selected,setSelected]=useState<number|null>(null),[message,setMessage]=useState('');
 const dialog=useRef<HTMLDialogElement>(null);
 const s=selected===null?null:starters[selected];
 useEffect(()=>{if(s)dialog.current?.showModal();},[selected]);
 const close=()=>{dialog.current?.close();setSelected(null);};
 return <section className="writing-starters" aria-labelledby="starters-heading">
  <h2 id="starters-heading">{en?'Need a place to start?':'어디서부터 쓸지 막막하다면'}</h2>
  <p className="small muted">{en?'Preview a theme, then add it to your writing. Skip any prompt you don’t need.':'주제를 골라 미리본 뒤 글에 추가해보세요. 모든 항목을 채울 필요는 없습니다.'}</p>
  <div className="starter-grid">{starters.map((item,i)=><button key={item.url} aria-haspopup="dialog" onClick={()=>{setSelected(i);setMessage('');}}><strong>{en?item.en:item.ko}</strong><span>{en?item.descEn:item.descKo}</span></button>)}</div>
  {s&&<dialog ref={dialog} className="starter-dialog" aria-labelledby="starter-preview-title" onCancel={close} onClick={e=>{if(e.target===e.currentTarget){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();}}}>
   <header className="starter-dialog-header"><div className="starter-dialog-heading"><h2 id="starter-preview-title">{en?s.en:s.ko}</h2><p className="small muted" lang="en">{s.originalTitle}</p></div><button onClick={close} autoFocus>{en?'Close':'닫기'}</button></header>
   <div className="starter-dialog-body"><p className="starter-text">{en?s.textEn:s.textKo}</p><p className="starter-source small muted">{en?'A condensed guide based on the source, adapted by iwill; not the full original worksheet. Read the original:':'출처의 주요 내용을 정리해 iwill의 작성용 초안으로 구성했습니다. 원문 전체나 공식 번역은 아닙니다. 원문 보기:'} <a href={s.url} target="_blank" rel="noreferrer">{s.source} ↗</a></p></div>
   <footer className="starter-dialog-footer"><button className="primary" disabled={disabled} onClick={()=>{if(onInsert(en?s.textEn:s.textKo)){close();setMessage(en?'Prompts added. Your existing title and text are unchanged.':'초안을 추가했습니다. 기존 제목과 내용은 그대로 유지됩니다.');}else{setMessage(en?'There is not enough room in the draft. Shorten it and try again.':'본문의 글자 수 제한을 넘습니다. 내용을 줄인 뒤 다시 시도해주세요.');}}}>{en?(hasContent?'Add to the end of my draft':'Start with these prompts'):(hasContent?'작성 중인 글 끝에 추가':'이 내용으로 시작하기')}</button>{message&&<p role="alert" className="small muted">{message}</p>}</footer>
  </dialog>}
  {!s&&message&&<p role="status" className="small muted">{message}</p>}
 </section>;
}
