// Cloudflare Worker entry for Bloom chat ratings. Only /api/bloom-ratings*
// is handled here; other routes stay with static assets (run_worker_first).
import { handleRatingsRequest, handleVisitorCount } from './bloom-ratings-lib.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = new URL(request.url).origin;
    if (url.pathname === '/api/bloom-ratings' || url.pathname === '/api/bloom-ratings/export') {
      return handleRatingsRequest(request, env);
    }
    if (url.pathname === '/api/visitor-count') {
      return handleVisitorCount(request, env, origin);
    }
    if (env.ASSETS) return env.ASSETS.fetch(request);
    return new Response('Not found', { status: 404 });
  }
};
