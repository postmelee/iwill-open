# iwill

[한국어](README.ko.md) · [Overview](https://iwill.email/welcome/en/) · [Open app](https://iwill.email/?lang=en) · [Architecture](ARCHITECTURE.md)

**iwill** is a web application for writing letters or a personal will that you revisit and revise over the years—with optional passkey-encrypted sync and delayed delivery to people who have opted in.

Most digital will or future-letter tools assume you write something once and lock it away. iwill starts from the opposite habit: write a draft while life is ordinary, get a periodic email link (never the text itself) to reread it months later, and revise it as your thoughts change without overwriting earlier versions.

![Choosing a reminder schedule after saving a letter](images/reflect-en.png)

## How it works & design choices

- **Local-first drafts, passkey-encrypted vault (`WebAuthn PRF`)**
  New unsaved writing stays in browser storage. When you turn on cross-device sync, the browser evaluates the WebAuthn `prf` extension on your passkey, derives wrapping keys via `HKDF-SHA256`, and encrypts saved versions and revision drafts with `AES-256-GCM` ([`src/private/passkey.ts`](src/private/passkey.ts), [`src/private/owner-crypto.ts`](src/private/owner-crypto.ts)). Raw PRF output is stripped before requests leave the device.
- **No silent overwrites across devices**
  Letters rewritten over years should not lose a paragraph to wall-clock skew. Revision drafts track causal history with vector clocks so concurrent edits on two devices both survive side by side until you choose what to keep ([`src/private/draft-sync.ts`](src/private/draft-sync.ts)).
- **Separate recipient encryption**
  Sharing is off by default. An invited recipient must explicitly opt in and register their own passkey, generating an `RSA-OAEP` key pair whose private key is wrapped on-device with their PRF key ([`src/private/crypto.ts`](src/private/crypto.ts)). Enabling automatic sharing encrypts only the selected save for confirmed recipients.
- **Conservative inactivity checks**
  Emails carry links and notices only—never plaintext writing or decryption keys. Check-in links require an explicit `POST` confirmation so mail scanners and link prefetchers cannot reset your activity timer, and background sync does not count as activity. Before advancing past warning stages, iwill requires signed delivery confirmation from the mail provider and halts progression on bounces, failures, or spam complaints ([`worker/private-mail.ts`](worker/private-mail.ts), [`worker/mail-safety.ts`](worker/mail-safety.ts)).

## Trust model at a glance

| Protected against | Out of scope / residual trust |
| --- | --- |
| Passive database inspection (server-stored data and keys alone cannot decrypt owner vaults or private delivery copies) | Active compromise of the host serving browser JavaScript, malicious browser extensions, or local profile access |
| Plaintext exposure in reminder, check-in, or release emails | Cryptographic time-lock guarantees (release timing is enforced by server policy, not a time-lock puzzle) |
| Accidental premature release when warning emails bounce or go unconfirmed | Lost passkeys without an enrolled recovery key (the operator cannot recover encrypted vaults) |

See [`PRIVACY.md`](PRIVACY.md) and [`SECURITY.md`](SECURITY.md) for full details and vulnerability reporting.

## Stack

- **Frontend:** React 19, TypeScript, Vite, Web Crypto API (`SubtleCrypto`), `@simplewebauthn/browser`
- **Backend:** Hono on Cloudflare Workers, Cloudflare D1 (application DB + independent erasure ledger), scheduled cron checks
- **Mail & verification:** Resend API, Svix-signed delivery webhooks

## Run and verify locally

Requires **Node.js 24 LTS** and npm.

```sh
npm ci
npm run setup
npm run dev
```

Open `http://127.0.0.1:5173/#write` in a fresh browser profile and click **Start local demo** using synthetic text. Local mode uses a local D1 database and an in-app mailbox preview instead of sending external emails. Hardware/OS passkey encryption requires an authenticator and browser that support WebAuthn PRF.

To run the unit suite, production build, and isolated Worker/D1 integration tests (local, staging, and legal-consent modes):

```sh
npm test
npm run build
npm run test:private:isolated
```

Before deploying or connecting external providers, read [`SELF_HOSTING.md`](SELF_HOSTING.md).

## Where to read the code

- [`src/private/passkey.ts`](src/private/passkey.ts) — WebAuthn registration, authentication, and PRF evaluation
- [`src/private/owner-crypto.ts`](src/private/owner-crypto.ts) & [`shared/owner-vault.ts`](shared/owner-vault.ts) — Owner vault encryption, HKDF contexts, and optional recovery proofs
- [`src/private/draft-sync.ts`](src/private/draft-sync.ts) — Vector-clock causal merge for concurrent revision drafts
- [`src/private/crypto.ts`](src/private/crypto.ts) — Recipient key wrapping and content envelope encryption
- [`worker/private-mail.ts`](worker/private-mail.ts) & [`worker/reminders.ts`](worker/reminders.ts) — Staged warnings, webhook-gated progression, and reading reminders
- [`migrations/`](migrations) & [`retention-migrations/`](retention-migrations) — D1 schema and independent account-erasure ledger

## Notes & license

- **Not a legal will:** Inactivity does not establish death, and saving text in iwill does not create a legally valid will or guarantee delivery. Keep independent copies of critical documents.
- **Reviewed source snapshot:** This repository omits production credentials/bindings, internal operator logs, site-verification tokens, and third-party song lyrics/essay text from the hosted service, and cannot by itself prove what code a remote server is currently serving.
- **License:** [MIT](LICENSE). Fonts, design tokens, and adapted components are documented in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).
