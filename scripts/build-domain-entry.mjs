import { copyFile, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const appMode = process.argv.includes('--app');
const output = path.join(root, appMode ? 'dist/welcome' : 'domain-dist');
await mkdir(path.join(output, 'en'), { recursive: true });
// Explicit allowlist: never publish the app build, local data, documents or secrets.
const assets = [
  ['domain-entry/index.html', 'index.html'],
  ['domain-entry/en/index.html', 'en/index.html'],
  ['domain-entry/style.css', 'style.css'],
  ['domain-entry/_headers', '_headers'],
  ['domain-entry/robots.txt', 'robots.txt'],
  ['src/tokens.css', 'tokens.css'],
  ['public/favicon.svg', 'favicon.svg'],
];
const allowed = new Set(assets.map(([, target]) => target));
for (const entry of await readdir(output, { recursive: true, withFileTypes: true })) {
  const relative = path.relative(output, path.join(entry.parentPath, entry.name));
  if (entry.isSymbolicLink() || (!entry.isDirectory() && !allowed.has(relative))) {
    throw new Error(`Unexpected output entry: ${relative}. Review it before publishing.`);
  }
}
for (const [source, target] of assets) {
  if (appMode && target === '_headers') continue; // App-wide headers are managed in public/_headers.
  if (appMode && target.endsWith('.html')) {
    const language = target.startsWith('en/') ? 'en' : 'ko';
    const canonical = `https://iwill.email/welcome/${language === 'en' ? 'en/' : ''}`;
    const description = language === 'en'
      ? 'Write and revisit your words. Keep saved writing in sync with encryption, and prepare to share it with the people you care about.'
      : '전하고 싶은 말을 쓰고 다시 읽으세요. 저장한 글을 암호화해 동기화하고, 소중한 사람에게 전할 준비를 하세요.';
    const html = (await readFile(path.join(root, source), 'utf8'))
      .replaceAll('href="/en/"','href="/welcome/en/"')
      .replaceAll('href="/"','href="/welcome/"')
      .replaceAll('href="/tokens.css"','href="/welcome/tokens.css"')
      .replaceAll('href="/style.css"','href="/welcome/style.css"')
      .replaceAll('href="https://iwill.email/', 'href="/')
      // Only the deployed app landing is indexable; standalone previews stay noindex.
      .replace('<meta name="robots" content="noindex, nofollow">', [
        '<meta name="robots" content="index, follow">',
        `<meta name="description" content="${description}">`,
        `<link rel="canonical" href="${canonical}">`,
        '<link rel="alternate" hreflang="ko" href="https://iwill.email/welcome/">',
        '<link rel="alternate" hreflang="en" href="https://iwill.email/welcome/en/">',
        '<link rel="alternate" hreflang="x-default" href="https://iwill.email/welcome/">',
        '<meta property="og:type" content="website">',
        '<meta property="og:site_name" content="iwill">',
        `<meta property="og:title" content="${language === 'en' ? 'iwill · May these words reach you' : 'iwill · 마음이 닿기를'}">`,
        `<meta property="og:description" content="${description}">`,
        `<meta property="og:url" content="${canonical}">`,
      ].join('\n  '));
    await writeFile(path.join(output, target), html);
  } else await copyFile(path.join(root, source), path.join(output, target));
}
console.log(appMode ? 'Built /welcome/ and /welcome/en/ landing pages alongside the app.' : 'Prepared standalone local landing preview.');
