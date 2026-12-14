export type SearchEntry = {
 id: string; title: string; body: string; keywords?: string; route: string;
 kind: 'page' | 'draft' | 'version' | 'recipient' | 'mail'; referenceId?: string;
};
const normalize = (s: string) => s.normalize('NFKC').toLocaleLowerCase().trim();
export function searchEntries(entries: SearchEntry[], query: string): SearchEntry[] {
 const terms = normalize(query).split(/\s+/).filter(Boolean);
 if (!terms.length) return entries.filter(e => e.kind === 'page');
 return entries
  .filter(e => terms.every(t => normalize(`${e.title} ${e.body} ${e.keywords || ''}`).includes(t)))
  .sort((a, b) => {
   const score = (e: SearchEntry) => terms.reduce((n,t) => n + (normalize(e.title).includes(t) ? 2 : 0), 0);
   return score(b) - score(a);
  }).slice(0, 30);
}
export function searchExcerpt(body: string, query: string) {
 const clean = body.replace(/\s+/g, ' ').trim();
 const term = normalize(query).split(/\s+/).find(Boolean);
 const at = term ? normalize(clean).indexOf(term) : 0;
 const start = Math.max(0, at - 35);
 return `${start ? '…' : ''}${clean.slice(start, start + 150)}${clean.length > start + 150 ? '…' : ''}`;
}
