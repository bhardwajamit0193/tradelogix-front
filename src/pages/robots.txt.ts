import type { APIRoute } from 'astro';

/**
 * robots.txt with the absolute sitemap URL. Customer-only areas are excluded from crawling; the admin
 * panel is deliberately not listed (naming it here would advertise its address — its pages send
 * "noindex, nofollow" instead). Site URL: PUBLIC_SITE_URL if set, otherwise the request's own address.
 */
export const GET: APIRoute = ({ request, url }) => {
  const configured = (import.meta.env.PUBLIC_SITE_URL || '').trim().replace(/\/+$/, '');
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || url.host;
  const proto = (request.headers.get('x-forwarded-proto') || url.protocol.replace(':', '')).split(',')[0].trim();
  const origin = configured || `${proto}://${host.split(',')[0].trim()}`;

  const body = [
    'User-agent: *',
    'Disallow: /dashboard',
    'Disallow: /checkout',
    'Disallow: /cart',
    'Disallow: /login',
    'Disallow: /orders',
    'Disallow: /invoice',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');

  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
};
