import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync, mkdirSync } from 'node:fs';
if (!existsSync('.dev.vars')) {
  writeFileSync('.dev.vars', `LOCAL_DEMO=true\nAPP_ORIGIN=http://127.0.0.1:5173\nENCRYPTION_KEY=${randomBytes(32).toString('base64')}\n`, {mode: 0o600});
  console.log('Created local-only settings and encryption key in .dev.vars.');
}
// Wrangler requires its static assets directory even before the first Vite build.
mkdirSync('dist', {recursive:true});
