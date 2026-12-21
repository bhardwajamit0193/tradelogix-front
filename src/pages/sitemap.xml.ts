import type { APIRoute } from 'astro';

/**
 * Live XML sitemap for search engines, built on each request (cached for an hour) from:
 *   - published CMS pages (home, about, contact, policies, custom pages)      → /api/pages
 *   - the shop and every active product, plus each category's shop listing   → /api/shop/sitemap
 * Private areas (login, cart, checkout, dashboard, orders, invoices, admin) are never listed.
 *
 * Site URL: PUBLIC_SITE_URL (e.g. https://www.example.com) if set, otherwise the address the request
 * came in on (honouring X-Forwarded-Host / X-Forwarded-Proto from a reverse proxy).
 */

const API_URL = import.meta.env.PUBLIC_API_URL || 'http://localhost:6543';

type Entry = { path: string; lastmod?: string | Date | null; changefreq?: string; priority?: number };

function siteOrigin(request: Request, url: URL): string {
  const configured = (import.meta.env.PUBLIC_SITE_URL || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || url.host;
  const proto = (request.headers.get('x-forwarded-proto') || url.protocol.replace(':', '')).split(',')[0].trim();
  return `${proto}://${host.split(',')[0].trim()}`;
}

const escapeXml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

const isoDate = (d?: string | Date | null) => {
  if (!d) return null;
  const date = new Date(d);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

async function getJson(path: string): Promise<any> {
  try {
    const res = await fetch(`${API_URL}${path}`, { headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const json = await res.json();
    return json?.data ?? json;
  } catch {
    return null;
  }
}

export const GET: APIRoute = async ({ request, url }) => {
  const origin = siteOrigin(request, url);
  const [pages, shop] = await Promise.all([getJson('/api/pages'), getJson('/api/shop/sitemap')]);

  const entries: Entry[] = [];
  const seen = new Set<string>();
  const add = (entry: Entry) => {
    if (seen.has(entry.path)) return;
    seen.add(entry.path);
    entries.push(entry);
  };

  // CMS pages (the API returns published pages only)
  for (const p of Array.isArray(pages) ? pages : []) {
    if (!p?.slug || p.isPublished === false || p.slug === 'shop') continue; // /shop is added below
    const isHome = p.slug === 'home';
    add({
      path: isHome ? '/' : `/${encodeURI(p.slug)}`,
      lastmod: p.updatedAt,
      changefreq: isHome ? 'daily' : 'monthly',
      priority: isHome ? 1.0 : 0.5,
    });
  }
  if (!seen.has('/')) add({ path: '/', changefreq: 'daily', priority: 1.0 });

  // Shop, categories and products
  add({ path: '/shop', changefreq: 'daily', priority: 0.9 });
  for (const c of shop?.categories || []) {
    if (c?.slug) add({ path: `/shop?category=${encodeURIComponent(c.slug)}`, changefreq: 'weekly', priority: 0.7 });
  }
  for (const pr of shop?.products || []) {
    if (pr?.slug) add({ path: `/shop/${encodeURIComponent(pr.slug)}`, lastmod: pr.updatedAt, changefreq: 'weekly', priority: 0.8 });
  }

  const body =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    entries
      .map((e) => {
        const lastmod = isoDate(e.lastmod);
        return [
          '  <url>',
          `    <loc>${escapeXml(origin + e.path)}</loc>`,
          lastmod ? `    <lastmod>${lastmod}</lastmod>` : '',
          e.changefreq ? `    <changefreq>${e.changefreq}</changefreq>` : '',
          typeof e.priority === 'number' ? `    <priority>${e.priority.toFixed(1)}</priority>` : '',
          '  </url>',
        ].filter(Boolean).join('\n');
      })
      .join('\n') +
    '\n</urlset>\n';

  return new Response(body, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  });
};
