// Cloudflare Worker: Last.fm API proxy. Holds the API key as a secret.
const ALLOWED_ORIGINS = [
  'https://lokiimp.me',
  'https://sgunshor.github.io',
  'http://localhost:5500',
  'http://127.0.0.1:5500',
];
const ALLOWED_METHODS = new Set([
  'user.getfriends', 'user.gettopartists', 'user.gettoptracks', 'user.gettopalbums',
  'artist.getinfo', 'artist.gettoptags', 'track.getinfo',
]);

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowed = ALLOWED_ORIGINS.includes(origin);
    const cors = {
      'Access-Control-Allow-Origin': allowed ? origin : ALLOWED_ORIGINS[0],
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Vary': 'Origin',
    };
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (request.method !== 'GET') return new Response('Method not allowed', { status: 405, headers: cors });
    if (!allowed) return new Response('Forbidden', { status: 403, headers: cors });

    const incoming = new URL(request.url);
    const method = (incoming.searchParams.get('method') || '').toLowerCase();
    if (!ALLOWED_METHODS.has(method)) return new Response('Method not allowed', { status: 400, headers: cors });

    const target = new URL('https://ws.audioscrobbler.com/2.0/');
    incoming.searchParams.forEach((v, k) => { if (k !== 'api_key') target.searchParams.set(k, v); });
    target.searchParams.set('api_key', env.LASTFM_KEY);
    if (!target.searchParams.has('format')) target.searchParams.set('format', 'json');

    const upstream = await fetch(target.toString(), { cf: { cacheTtl: 300, cacheEverything: true } });
    const headers = new Headers(cors);
    headers.set('Content-Type', upstream.headers.get('Content-Type') || 'application/json');
    return new Response(upstream.body, { status: upstream.status, headers });
  },
};
