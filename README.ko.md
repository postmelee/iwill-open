# iwill · 마음이 닿기를

[English](README.md) · [서비스 소개](https://iwill.email/welcome/) · [웹앱 열기](https://iwill.email/?lang=ko) · [구조 문서](ARCHITECTURE.md) · [제작 배경 글](https://postmelee.github.io/blog/writing/iwill/)

**iwill**은 남기고 싶은 편지나 유언장을 쓰고, 몇 달 뒤 다시 꺼내 읽으며 여러 해에 걸쳐 고쳐 쓸 수 있도록 만든 웹 애플리케이션입니다. 패스키 기반 암호화 동기화와 수신인 동의 기반의 조건부 자동 전달을 선택해서 사용할 수 있습니다.

한 번 쓰고 봉인해 두는 도구보다, 평소처럼 지내는 동안 주기적으로 알림 링크(본문 미포함)를 받아 예전에 쓴 글을 다시 읽고 마음이 달라졌다면 이전 판본을 남긴 채 고쳐 쓰는 흐름에 초점을 맞췄습니다.

![글을 저장한 뒤 다시 읽을 시기를 선택하는 화면](images/reflect-ko.png)

## 핵심 설계

- **브라우저 우선 저장과 패스키 암호화 보관함 (`WebAuthn PRF`)**
  새 글 작성창의 미저장 초안은 브라우저에만 남습니다. 기기 간 동기화를 켜면 패스키의 WebAuthn `prf` 확장 출력에서 `HKDF-SHA256`으로 키를 도출해 저장본과 수정 초안을 기기 안에서 `AES-256-GCM`으로 암호화합니다([`src/private/passkey.ts`](src/private/passkey.ts), [`src/private/owner-crypto.ts`](src/private/owner-crypto.ts)). PRF 원본 값은 서버 요청 전에 제거됩니다.
- **시간순 덮어쓰기 없는 동시 수정 보존**
  오래 고쳐 쓰는 글의 한 문단이 기기 시계 차이로 유실되지 않도록, 수정 초안은 Vector Clock으로 인과 이력을 추적합니다. 두 기기에서 같은 글을 동시에 고치면 양쪽 초안을 모두 보존해 사용자가 직접 선택할 수 있게 합니다([`src/private/draft-sync.ts`](src/private/draft-sync.ts)).
- **분리된 수신인 암호화**
  자동 전달은 기본 꺼짐 상태입니다. 초대받은 수신인이 직접 동의하고 본인 패스키를 등록하면 기기에서 `RSA-OAEP` 키 쌍을 만들고 개인키를 수신인의 PRF 키로 감싸 보관합니다([`src/private/crypto.ts`](src/private/crypto.ts)). 전달을 켜면 선택한 저장본만 수신인별로 암호화해 업로드합니다.
- **보수적인 안부 확인과 반송 정지**
  모든 안내 메일에는 링크만 담고 글 원문이나 복호화 키는 넣지 않습니다. 메일 보안 스캐너의 링크 미리 열기(`GET`)로 안부가 확인되지 않도록 명시적인 `POST` 버튼 클릭만 활동으로 기록하며, 백그라운드 동기화는 활동 시각을 갱신하지 않습니다. 또한 발송 요청 성공과 수신 서버 도착(서명된 웹훅)을 구분해, 전달 예고 메일이 반송·실패·스팸 처리되면 다음 단계 진행을 멈춥니다([`worker/private-mail.ts`](worker/private-mail.ts), [`worker/mail-safety.ts`](worker/mail-safety.ts)).

## 보안 경계 요약

| 보호하는 대상 | 보호 범위 밖 / 신뢰가 필요한 영역 |
| --- | --- |
| 서버 DB 단독 열람·유출 (서버에 저장된 데이터와 키만으로는 보관함과 전달본 복호화 불가) | 브라우저 JS를 배포하는 호스트 서버의 악성 변조, 악성 확장 프로그램, 로컬 브라우저 프로필 접근 |
| 다시 읽기·안부 확인·전달 메일 본문을 통한 원문 노출 | 암호학적 시간 잠금 (전달 가능 시점 자체는 서버 정책으로 통제) |
| 예고 메일 반송·미도착 상태에서의 성급한 자동 공개 | 등록된 모든 패스키와 선택형 복구 키를 함께 분실한 경우 (운영자도 복구 불가) |

자세한 개인정보 경계와 취약점 제보 절차는 [`PRIVACY.md`](PRIVACY.md), [`SECURITY.md`](SECURITY.md)를 참고하세요.

## 기술 스택

- **프런트엔드:** React 19, TypeScript, Vite, Web Crypto API (`SubtleCrypto`), `@simplewebauthn/browser`
- **백엔드:** Hono (Cloudflare Workers), Cloudflare D1 (서비스 DB + 독립 삭제 원장 DB), Cron 예약 실행
- **이메일·검증:** Resend API, Svix 서명 웹훅

## 로컬 실행 및 검증

**Node.js 24 LTS**와 npm이 필요합니다.

```sh
npm ci
npm run setup
npm run dev
```

새 브라우저 프로필에서 `http://127.0.0.1:5173/#write`를 열고 **로컬 체험 시작**을 눌러 가상의 예시 글로 시험해 보세요. 로컬 모드는 로컬 D1과 앱 내 메일 미리보기를 사용하며 외부로 실제 메일을 보내지 않습니다. 실제 패스키 암호화 동작에는 WebAuthn PRF를 지원하는 브라우저와 인증기가 필요합니다.

단위 테스트, 프로덕션 빌드, 임시 로컬 Worker·D1을 띄워 검증하는 격리 통합 테스트(local·staging·약관 동의 모드)는 아래 명령으로 실행합니다.

```sh
npm test
npm run build
npm run test:private:isolated
```

자체 배포나 외부 서비스 연결 전에는 반드시 [`SELF_HOSTING.md`](SELF_HOSTING.md)를 먼저 확인하세요.

## 주요 코드 위치

- [`src/private/passkey.ts`](src/private/passkey.ts) — 패스키 등록·인증 및 WebAuthn PRF 평가
- [`src/private/owner-crypto.ts`](src/private/owner-crypto.ts), [`shared/owner-vault.ts`](shared/owner-vault.ts) — 작성자 보관함 암복호화, HKDF 문맥 분리, 복구 증명 도출
- [`src/private/draft-sync.ts`](src/private/draft-sync.ts) — Vector Clock 기반 동시 수정 초안 병합
- [`src/private/crypto.ts`](src/private/crypto.ts) — 수신인 공개키 봉인 및 전달본 암복호화
- [`worker/private-mail.ts`](worker/private-mail.ts), [`worker/reminders.ts`](worker/reminders.ts) — 단계별 예고·웹훅 기반 전달 진행 및 다시 읽기 알림
- [`migrations/`](migrations), [`retention-migrations/`](retention-migrations) — D1 스키마 및 계정 영구 삭제 원장 스키마

## 유의사항 및 라이선스

- **법적 효력:** 무응답은 사망 확인을 뜻하지 않으며, iwill에 글을 저장하는 것만으로 법적으로 유효한 유언장이나 전달 보장이 성립하지 않습니다. 중요한 문서는 독립된 사본으로 별도 보관하세요.
- **공개 스냅샷 범위:** 이 저장소는 검토용 소스 스냅샷으로 운영 환경 설정·인증값·비공개 이력·제3자 가사 및 개인 에세이 원문은 제외하거나 예시로 대체했으며, 원격 서버에서 실행 중인 코드와의 동일성을 자체 증명하지는 않습니다.
- **라이선스:** [MIT](LICENSE). 글꼴·디자인 토큰 및 외부 코드는 [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)에 기재되어 있습니다.
