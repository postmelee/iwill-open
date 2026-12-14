# iwill

[English](README.md) · [서비스 열기](https://iwill.email/) · [사용 방법](https://iwill.email/welcome/)

지금의 마음을 편지로 남기고, 시간이 지나면 다시 읽어 보세요. 처음 쓴 글을 간직하면서 다른 기기에서 고쳐 쓸 수 있습니다. 누군가에게 전달할지는 나중에 정해도 됩니다.

![글을 저장한 뒤 다시 읽을 시기를 선택하는 화면](images/reflect-ko.png)

## 내 컴퓨터에서 실행하기

Node.js 24와 npm을 설치한 뒤 저장소에서 다음 명령을 실행하세요.

```sh
npm ci
npm run setup
npm run dev
```

새 브라우저 프로필에서 http://127.0.0.1:5173 을 열어 예시 글로 시험하세요. 데모는 로컬 D1과 메일 미리보기를 사용합니다. 실제 패스키 암호화에는 WebAuthn PRF를 지원하는 인증 수단이 필요합니다. 외부 서비스를 연결하기 전에는 [설치 안내](SELF_HOSTING.md)를 확인하세요.

## 코드 살펴보기

- [작성자 보관함](src/private/owner-crypto.ts)과 [수정 초안 병합](src/private/draft-sync.ts) — 새 글의 초안은 브라우저에 남습니다. 저장본과 수정 초안은 선택에 따라 암호화해 동기화합니다.
- [수신인 암호화](src/private/crypto.ts)와 [전달 조건](worker/private-mail.ts) — 수신인은 별도 패스키를 등록하고, 전달 후 메일의 링크를 열어 브라우저에서 복호화합니다.
- [다시 읽기 알림](worker/reminders.ts) — 저장한 글 전체에 같은 주기를 적용합니다. 자동 전달을 켜지 않아도 받을 수 있습니다.

무응답만으로 사망 여부를 알 수 없습니다. 메일 수신이나 유언장의 법적 효력을 보장하지 않습니다. 중요한 문서는 별도로 보관하세요.

공개본에서는 운영 설정과 데이터, 비공개 개발 이력, 사이트 인증값, 노래 가사와 개인 에세이 원문을 제외했습니다. 이전 서비스 주소는 예시 주소로 바꿨습니다. 특정 서버에서 이 코드가 그대로 실행된다는 사실까지 증명하지는 않습니다.

[구조도](ARCHITECTURE.md) · [개인정보 보호 범위](PRIVACY.md) · [보안 제보](SECURITY.md) · [MIT](LICENSE) · [제삼자 고지](THIRD_PARTY_NOTICES.md)
