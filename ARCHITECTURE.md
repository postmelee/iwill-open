# From a letter to a notification

```mermaid
flowchart TB
  A[Author browser] -->|new draft| L[Browser storage]
  A -->|optional encrypted vault| W[Worker]
  A -->|separate encrypted delivery copy| W
  W --> D[(D1)]
  C[Scheduled event] --> W
  W -->|notice and link| M[Mail provider]
  M -->|signed status event| W
  R[Recipient browser] -->|passkey authentication| W
  W -->|after release only| R
  R -->|local decryption| P[Readable copy]
```

1. Account login establishes a session. The author vault uses a random master key. WebAuthn PRF output or an optional recovery secret protects it via HKDF and AES-GCM. See [owner crypto](src/private/owner-crypto.ts), [device access](src/private/owner-device.ts) and [vault API](worker/owner-vault.ts).
2. Concurrent revision drafts are merged in the client. [Tests](tests/draft-sync.test.ts) cover competing edits. A draft is never the release selection.
3. The recipient creates an RSA-OAEP key pair. The recipient’s passkey protects the private key. The author encrypts a delivery copy and wraps its data key for each recipient. See [recipient crypto](src/private/crypto.ts).
4. The Worker enforces release timing and checks delivery state. Review [mail steps](worker/private-mail.ts), [webhook processing](worker/mail-webhook.ts) and [recipient routes](worker/private.ts) together. The timing decision depends on the server and mail provider. Cryptography alone does not enforce time.
5. The [reminder scheduler](worker/reminders.ts) also handles optional reading reminders. A link visit does not confirm a check-in.
