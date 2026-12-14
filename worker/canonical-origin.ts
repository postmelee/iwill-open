/** The old origin is retired after the operator-approved test-account reset. */
export function canonicalResponse(request: Request, origin: string): Response | null {
  if (origin !== 'https://iwill.email') return null; // Local/test deployments keep their own origin.
  const url = new URL(request.url);
  if (url.origin === origin) return null;
  if (url.origin !== 'https://legacy.example.org') {
    return new Response('Not found', {status: 404});
  }
  // Keep the existing signed provider webhook during the domain transition.
  if (url.pathname === '/api/mail/webhook' && request.method === 'POST') return null;
  const headers = {'Cache-Control':'no-store', 'Referrer-Policy':'no-referrer'};
  if (url.pathname.startsWith('/api/') || !['GET', 'HEAD'].includes(request.method)) {
    return Response.json({error:'site_moved', url:origin}, {status:410, headers});
  }
  // Explicit fragment prevents a browser from carrying an old invitation token across.
  return new Response(null, {status:302, headers:{...headers, Location:origin+'/#home'}});
}
