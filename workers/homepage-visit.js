// Separate one-row aggregate. Do not read Bloom conversations or store a visitor identifier.
const ORIGINS = new Set(['https://westonrosch.com', 'https://www.westonrosch.com']);
const NO_CACHE = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

export const increment = 'UPDATE homepage_visit_counter SET visits = visits + 1 WHERE id = 1 RETURNING visits';
const answer = (body, status = 200, extra = {}) =>
  Response.json(body, { status, headers: { ...NO_CACHE, ...extra } });

export async function handleHomepageVisit(request, env) {
  if (request.method !== 'POST') return answer({ error: 'Method not allowed' }, 405, { Allow: 'POST' });
  const url = new URL(request.url);
  const local = ['localhost', '127.0.0.1'].includes(url.hostname);
  if ((!local && !ORIGINS.has(url.origin)) || request.headers.get('Origin') !== url.origin ||
      request.headers.get('Sec-Fetch-Site') === 'cross-site') return answer({ error: 'Not allowed' }, 403);
  // Public guestbook counter, not an analytics or abuse-resistant unique-user measure.
  try {
    const visits = await env.BLOOM_RATINGS?.prepare(increment).first('visits');
    if (Number.isSafeInteger(visits) && visits > 0) return answer({ visits });
  } catch {
    // Fail closed before migration or when the database is unavailable.
  }
  return answer({ error: 'Counter unavailable' }, 503);
}
