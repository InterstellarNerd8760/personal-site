// Cloudflare Worker entry. API handlers are independent of static assets.
import { handleRatingsRequest } from './bloom-ratings-lib.js';
import { handleHomepageVisit } from './homepage-visit.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/bloom-ratings' || url.pathname === '/api/bloom-ratings/export') {
      return handleRatingsRequest(request, env);
    }
    if (url.pathname === '/api/homepage-visit') return handleHomepageVisit(request, env);
    if (env.ASSETS) return env.ASSETS.fetch(request);
    return new Response('Not found', { status: 404 });
  }
};
