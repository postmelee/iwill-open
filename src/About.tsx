import {useState} from 'react';
export function About({en,restricted=true}:{en:boolean;restricted?:boolean}) {
 const [videoLoaded,setVideoLoaded]=useState(false);
 const text=(ko:string,english:string)=>en?english:ko;
 return <article className="about">
  <h1>{text('프로젝트 소개','About iwill')}</h1>
  <p className="intro-copy">{text('iwill은 유언장을 작성하고 정기적으로 다시 읽으며, 필요할 때 수정할 수 있도록 만드는 프로젝트입니다.','iwill helps you write a will, review it regularly, and update it when needed.')}</p>
  <p>{text('유언장이 아니어도 괜찮습니다. 일상의 생각이나 지나온 경험을 기록하고, 정기적으로 다시 읽는 개인 기록으로 사용할 수 있습니다. 수신인 등록과 자동 전달은 선택 사항입니다.','You can also use iwill for personal reflection: record everyday thoughts or past experiences and revisit them regularly. Adding recipients and automatic sharing are optional.')}</p>
  <section><h2>{text('만든 이유','Why we are building it')}</h2>
   <p>{text('가족이나 친구에게 전하고 싶은 말을 생각해도 바로 적기는 어렵습니다. 무엇부터 쓸지 모르거나, 나중에 해도 된다고 생각할 수 있습니다. 한번 적은 글도 시간이 지나면 생각과 상황이 달라져 수정이 필요합니다.','It can be difficult to write down what you want to tell family or friends. You may not know where to start, or decide to do it later. Even after writing, changes in your life may call for revisions.')}</p>
   <p>{text('작성한 내용을 보관하는 것만으로는 다시 읽을 계기가 부족하다고 생각했습니다. 그래서 이전에 저장한 유언장을 다시 읽고, 원본을 보관하면서 수정할 수 있도록 만들었습니다. 글을 전하는 기능은 선택해서 사용할 수 있습니다.','Storing a document does not necessarily prompt you to review it. That is why iwill lets you revisit saved wills and revise them while keeping the originals. Sharing with other people is optional.')}</p>
  </section>
  <section><h2>{text('참고한 사례','References')}</h2>
   <div className="source-story"><h3>{text('StoryCorps: 대니와 애니의 편지','StoryCorps: Danny and Annie’s letters')}</h3>
    <p>{text('StoryCorps의 대니와 애니 페라사 인터뷰에는 대니가 매일 아침 남기던 짧은 편지에 관한 대화가 있습니다. 두 사람은 일상의 기억을 녹음했고, 대니가 아픈 뒤에도 인터뷰를 남겼습니다. 일상에서 주고받은 말을 기록한 실제 사례입니다.','In a StoryCorps interview, Danny and Annie Perasa discuss the short letters Danny left each morning. They recorded everyday memories, and another interview after Danny became ill. Their interviews document words shared in daily life.')}</p>
    <a href="https://storycorps.org/animation/danny-and-annie/" target="_blank" rel="noreferrer">{text('대니와 애니 인터뷰','Danny and Annie’s interview')}</a>
   </div>
   <div className="source-story"><h3>{text('Stanford Medicine: 삶의 회고 편지','Stanford Medicine: life review letters')}</h3>
    <p>{text('Stanford Medicine의 Letter Project는 소중한 사람, 기억, 감사에 관한 질문으로 편지 작성을 돕습니다. 건강할 때도 작성하고 내용을 수정할 수 있도록 안내합니다. iwill의 작성 참고 항목과 유언장 보관도 이처럼 여러 번 작성하고 수정하는 과정을 지원하기 위한 기능입니다.','Stanford Medicine’s Letter Project provides questions about people, memories, and gratitude to help with writing a letter. It encourages writing while healthy and revising the text. iwill’s writing prompts and saved wills support repeated writing and revision.')}</p>
    <a href="https://med.stanford.edu/letter/friendsandfamily.html" target="_blank" rel="noreferrer">Who Matters Most Letter Project</a>
   </div>
   <div className="source-story"><h3>{text('Google: 휴면 계정 관리자','Google: Inactive Account Manager')}</h3>
    <p>{text('Google의 휴면 계정 관리자는 일정 기간 활동이 없을 때 선택한 사람에게 알림이나 데이터를 전달하도록 설정할 수 있습니다. iwill도 사용자가 수신인과 무응답 기한을 정합니다. 응답이 없다는 사실을 사망 확인으로 처리하지 않습니다.','Google’s Inactive Account Manager lets users arrange notifications or data sharing after a period of inactivity. iwill also lets users choose recipients and an inactivity period. A lack of response is not treated as confirmation of death.')}</p>
    <a href={`https://support.google.com/accounts/answer/3036546?hl=${en?'en':'ko'}`} target="_blank" rel="noreferrer">{text('휴면 계정 관리자 안내','About Inactive Account Manager')}</a>
   </div>
  </section>
  <p><a href="#faq">{text('개인정보·보관·법적 효력에 관한 자주 묻는 질문','FAQ: privacy, storage, and legal validity')}</a></p>
  <section><h2>{text('현재 기능과 한계','Current features and limitations')}</h2>
   <p>{text('글은 사용하는 브라우저에 저장됩니다. 암호화 동기화를 연결하면 저장본과 수정 초안을 다른 기기에서도 이어 쓸 수 있습니다. 자동 전달을 켜면 전달할 저장본을 별도로 암호화해 보관합니다. 이메일에는 안내와 링크만 담고, 수신인은 전달 조건이 충족된 뒤 패스키로 글을 엽니다.','Writing stays in your browser. Connect encrypted sync to continue saved wills and revision drafts on other devices. Automatic sharing keeps a separately encrypted copy of the save to be shared. Emails contain notices and links only. Recipients open the writing with a passkey after sharing conditions are met.')}{restricted&&text(' 현재는 초대받은 계정과 승인된 수신 주소로 이용할 수 있습니다.',' Access is currently limited to invited accounts and approved recipient addresses.')}</p>
   <p>{text('법적 효력이 있는 유언장 작성을 보장하지 않습니다. 위 사례와 기관은 참고 자료이며 iwill과 제휴하거나 이 프로젝트를 보증하지 않습니다.','iwill does not guarantee that a document is a legally valid will. The organizations above are references, not partners or endorsers of this project.')}</p>
  </section>
  <p className="small muted">{text('운영: 이태규 · iwill','Operated by Taegyu Lee · iwill')} · <a href="mailto:hello@iwill.email">hello@iwill.email</a> · <a href="https://github.com/postmelee/iwill-open" target="_blank" rel="noreferrer">{text('소스 코드 (GitHub)','Source code (GitHub)')}</a></p>
  <section id="about-i-will" aria-labelledby="about-i-will-title">
   <h2 id="about-i-will-title">I Will</h2>
   {videoLoaded?<iframe className="about-music-video"
    src={`https://www.youtube-nocookie.com/embed/r_Tb9iLEZYo?hl=${en?'en':'ko'}`}
    title="I Will — YouTube"
    loading="lazy"
    referrerPolicy="strict-origin-when-cross-origin"
    allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
    allowFullScreen/>:<div className="about-video-placeholder"><p>{text('영상을 불러오면 YouTube에 연결됩니다.','Loading the video connects to YouTube.')}</p><button onClick={()=>setVideoLoaded(true)}>{text('YouTube 영상 불러오기','Load YouTube video')}</button></div>}
   <p className="small muted about-music-links">
    <a href="https://www.youtube.com/watch?v=r_Tb9iLEZYo" target="_blank" rel="noreferrer">{text('YouTube에서 보기','Watch on YouTube')}</a>
   </p>
  </section>
 </article>;
}
