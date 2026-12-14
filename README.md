# iwill

[한국어](README.ko.md) · [Try iwill](https://iwill.email/) · [How it works](https://iwill.email/welcome/en/)

Write a letter you can come back to. Keep the first version, revise it on another device, or ask for an occasional reminder to read it again. Sharing is optional.

![The optional reminder after saving a letter](images/reflect-en.png)

## Run locally

Use Node.js 24 and npm. From a clean checkout:

```sh
npm ci
npm run setup
npm run dev
```

Open http://127.0.0.1:5173 in a fresh browser profile. Use fictional writing. The demo uses local D1 and preview mail. Real passkey operations require a compatible authenticator with WebAuthn PRF support. See [self-hosting](SELF_HOSTING.md) before configuring any external services.

## What to review

- [Owner vault](src/private/owner-crypto.ts) and [draft merging](src/private/draft-sync.ts). New unsaved writing stays in the browser. Saved versions and revision drafts can sync in encrypted form.
- [Recipient encryption](src/private/crypto.ts) and [delivery checks](worker/private-mail.ts). A recipient registers a separate passkey. The email contains a link. The browser decrypts the released copy.
- [Reading reminders](worker/reminders.ts) use one schedule across saved writing. A reminder can be enabled without configuring delivery.

Inactivity can have many causes. Delivery rules cannot establish death, guarantee receipt or make a document a legally valid will. Keep independent copies of important documents.

This is a reviewed source snapshot. Deployment configuration, user data, private history, site verification values, song lyrics and personal essay text are omitted or replaced. The legacy host is a placeholder. This repository does not attest to the code running on a particular server.

[Architecture](ARCHITECTURE.md) · [Privacy boundaries](PRIVACY.md) · [Report a vulnerability](SECURITY.md) · [MIT](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)
