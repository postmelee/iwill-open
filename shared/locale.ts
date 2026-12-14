export type Locale = 'ko' | 'en';

export function parseLocaleParam(search: string): Locale | null {
  const lang = new URLSearchParams(search).get('lang');
  return lang === 'ko' || lang === 'en' ? lang : null;
}

export function detectBrowserLocale(languages?: readonly string[], language?: string): Locale {
  const candidates = languages?.length ? languages : language ? [language] : [];
  for (const raw of candidates) {
    const normalized = raw.trim().toLowerCase();
    if (!normalized) continue;
    return normalized === 'ko' || normalized.startsWith('ko-') ? 'ko' : 'en';
  }
  return 'ko';
}

export function resolveInitialLocale(options: {
  search: string;
  stored: string | null;
  languages?: readonly string[];
  language?: string;
}): Locale {
  const fromUrl = parseLocaleParam(options.search);
  if (fromUrl) return fromUrl;
  if (options.stored === 'ko' || options.stored === 'en') return options.stored;
  return detectBrowserLocale(options.languages, options.language);
}

export function stripLocaleParam(pathname: string, search: string, hash: string): string | null {
  const params = new URLSearchParams(search);
  if (!params.has('lang')) return null;
  params.delete('lang');
  const next = params.toString();
  return `${pathname}${next ? `?${next}` : ''}${hash}`;
}
