# Run an independent instance

## Local demo

Use Node.js 24, npm, a fresh checkout and a compatible browser. Run `npm ci`, then `npm run setup`. Setup creates a local-only .dev.vars with a random key if absent, prepares dist and applies the local D1 migrations. Run `npm run dev`. Vite serves http://127.0.0.1:5173 and proxies /api to the local Worker on 8787. Select **Start local demo**. Do not expose these ports. Demo accounts are shared. Use fictional writing only.

## Verification

- `npm run build` checks types and builds the app and both welcome pages.
- `npm test` runs the unit suite.
- `npm run test:private:isolated` starts temporary local Workers with synthetic data and a disposable database.
- `npm run test:local` needs the running demo above. It resets its local test profile. Never point it at another instance.

## Hosting checklist

The included wrangler.jsonc targets local development. Prepare a separate configuration under your own account before any deployment.

1. Choose a permanent HTTPS origin before registering passkeys. Change the Worker name, APP_ORIGIN, site-specific links, canonical host checks, sender and reply addresses, sitemap, policy text, support contact and branding. Review every occurrence of iwill.email. Never reuse another operator’s OAuth callback, mail domain or policies.
2. Create independent D1 bindings DB and ERASURE_DB. Apply migrations/ to DB and retention-migrations/ to ERASURE_DB. Bind ASSETS to dist. Back up both stores independently and reconcile erasures before serving a restored database.
3. Set LOCAL_DEMO=false, LEGACY_WRITES=false, TEST_TOOLS_ENABLED=false and MAIL_SEND_ENABLED=false. Start with APP_ENV=staging and TESTER_EMAILS restricted to your own testers. Configure AUTH_LIMITER for authentication and private endpoints. Review consent text and versioning before setting LEGAL_ENFORCEMENT=required.
4. Store a fresh 32-byte base64 ENCRYPTION_KEY and your GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET as Worker secrets. Register /api/auth/callback on your origin. Never commit credentials. Keep the encryption key stable and backed up securely.
5. For mail, verify your own sender domain and set RESEND_API_KEY and RESEND_WEBHOOK_SECRET as secrets. Register /api/mail/webhook for delivery status events. Start with MAIL_TEST_RECIPIENTS restricted to addresses you control before enabling MAIL_SEND_ENABLED. Configure scheduled events and test bounces, delays, check-ins and cancellation using synthetic data.
6. Build, review and deploy with your own configuration. APP_ENV=production opens account access. PUBLIC_MAIL_ENABLED=true with an empty mail allowlist enables broader delivery. Review abuse limits, monitoring, legal requirements and restore procedures before either change.

A successful local run does not validate external provider settings or real-device passkey support.
