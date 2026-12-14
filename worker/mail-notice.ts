/** Only fixed notices and app links; never accepts will content or decryption keys. */
export type NoticeKind='reflection'|'checkin'|'test'|'invitation'|'warning'|'reminder'|'release';
export type Notice={kind:NoticeKind;locale:'ko'|'en';recipient:string;recipientId?:string;invitationToken?:string;preferenceToken?:string};
export const validMailAddress=(s:string)=>s.length<=254&&/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(s);
export function renderNotice(origin:string,n:Notice){
 const url=new URL(origin);if(url.protocol!=='https:'||url.origin!==origin)throw Error('invalid_mail_origin');
 if(!validMailAddress(n.recipient))throw Error('invalid_recipient');
 const ko=n.locale==='ko';let action=origin+'/#settings';
 if(n.kind==='reflection')action=origin+'/#versions';
 if(n.kind==='invitation'||n.kind==='release'){
  if(!n.recipientId||!/^[-a-zA-Z0-9]{1,200}$/.test(n.recipientId))throw Error('invalid_recipient_id');
  action=origin+'/#private-receive/'+n.recipientId;
  if(n.kind==='invitation'){
   if(!n.invitationToken||!/^[-_a-zA-Z0-9]{43}$/.test(n.invitationToken))throw Error('invalid_invitation_token');
   action+='/'+n.invitationToken;
  }
 }
 const copy:Record<NoticeKind,[string,string,string]>={
  reflection:ko?['그때의 마음을 다시 읽어볼 시간입니다','그때 남겨 둔 마음은 지금도 같으신가요? 저장한 글을 골라 천천히 읽어보세요. 다른 기기에서는 암호화 동기화를 열어주세요. 이 메일에는 글의 제목과 본문, 복호화 키가 포함되지 않습니다.','저장한 글 다시 읽기']:['A moment to revisit your words','Do you still feel the way you did when you wrote them? Choose a letter from your saved writing and take your time reading it. On another device, unlock encrypted sync first. This email contains no title, writing or decryption key.','Revisit my writing'],
  checkin:ko?['잘 지내고 계신가요?','잠시 안부를 알려주세요. 로그인한 뒤 ‘잘 지내고 있어요’를 누르면 마지막 활동 시각이 갱신되고, 전달 전이라면 대기가 취소됩니다. 이 이메일에는 원문이나 복호화 키가 포함되지 않습니다.','안부 확인하러 가기']:['How have you been?','Take a moment to check in. After signing in, select “I’m doing well” to update your activity and cancel pending sharing before release. This email contains neither your writing nor a decryption key.','Go to check in'],
  test:ko?['iwill 메일 연결 테스트','iwill의 안내 메일 연결을 확인하는 테스트입니다. 유언장 내용은 포함되지 않습니다.','iwill 열기']:['iwill email connection test','This tests iwill notifications. No will content is included.','Open iwill'],
  invitation:ko?['iwill 수신인 초대','iwill은 전하고 싶은 말과 기억을 남기는 서비스입니다. 초대를 확인하고 수신에 동의한 뒤 패스키를 등록하면, 전달 조건이 충족되었을 때 글을 열 수 있습니다. 지금 글이 공개되지는 않습니다. 모르는 초대라면 동의하지 않으셔도 됩니다.','초대 확인하기']:['Invitation from iwill','iwill helps people preserve words and memories. Review the invitation, consent and register a passkey to open the writing when sharing conditions are met. The writing is not available now. You can ignore an invitation you do not recognize.','Review invitation'],
  warning:ko?['iwill 자동 전달 예고','설정한 무응답 기한이 지나 유예기간이 시작되었습니다. 앱에서 안부를 확인하면 전달 대기가 취소됩니다. 링크를 여는 것만으로는 안부가 확인되지 않습니다.','안부 확인하러 가기']:['iwill sharing notice','Your inactivity period has elapsed and the grace period has started. Check in inside the app to cancel pending sharing. Opening this link alone does not check you in.','Go to check in'],
  reminder:ko?['iwill 전달 전 추가 확인','자동 전달을 기다리고 있습니다. 전달을 원하지 않으면 앱에서 안부를 확인해주세요. 링크를 여는 것만으로는 안부가 확인되지 않습니다.','안부 확인하러 가기']:['iwill final check-in reminder','Automatic sharing is pending. Check in inside the app to cancel it. Opening this link alone does not check you in.','Go to check in'],
  release:ko?['iwill에 남겨진 글을 열 수 있습니다','전달 조건이 충족되었습니다. 등록한 패스키로 글을 열어보세요. 이 이메일에는 글의 내용이나 복호화 키가 포함되지 않습니다.','패스키로 글 열기']:['Writing is ready on iwill','The sharing conditions have been met. Use your registered passkey to open the writing. This email contains neither the writing nor a decryption key.','Open with your passkey']
 };
 const [subject,body,label]=copy[n.kind];
 if(n.preferenceToken&&!/^[-_a-zA-Z0-9]{43}$/.test(n.preferenceToken))throw Error('invalid_preference_token');
 const preferences=n.preferenceToken?`\n\n${ko?'원치 않는 초대 차단 · 메일 수신 관리':'Block unwanted invitations · Email preferences'}: ${origin}/#mail-preferences/${n.preferenceToken}`:'';
 return {subject,text:`${body}\n\n${label}\n${action}\n\n${ko?'프로젝트 소개':'About iwill'}: ${origin}/#about\n${ko?'자주 묻는 질문':'FAQ'}: ${origin}/#faq${preferences}`};
}
