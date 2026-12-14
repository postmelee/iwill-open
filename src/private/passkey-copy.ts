import type {RegistrationPhase} from './passkey';

export function registrationMessage(en:boolean,phase:RegistrationPhase){
 const messages={
  creating:['기기의 안내에 따라 패스키를 등록해주세요.','Follow your device’s prompt to register a passkey.'],
  confirming:['암호화 준비를 위해 방금 등록한 패스키로 한 번 더 인증해주세요. 글을 여는 단계는 아닙니다.','Verify once more with the passkey you just created to prepare encryption. This does not open any writing.'],
  securing:['암호화 설정을 저장하고 있습니다…','Saving encryption setup…'],
 };
 return messages[phase][en?1:0];
}
