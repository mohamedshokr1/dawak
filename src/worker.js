import { ASSETS } from './assets.js';
import { search, drug, alternativesFor, ingredientSummary, SOURCE } from './egyptdwa.js';
import { lookupInfo } from './info.js';
import { parsePack } from './util.js';

const CACHE_SECONDS = 60 * 60 * 6;

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': `public, max-age=${CACHE_SECONDS}`,
      ...extraHeaders,
    },
  });
}

function text(message, status = 400) {
  return json({ error: message }, status, { 'cache-control': 'no-store' });
}

async function cached(request, ctx, produce) {
  const cache = caches.default;
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await produce();
  if (response.ok) ctx.waitUntil(cache.put(request, response.clone()));
  return response;
}

function asset(path) {
  const file = ASSETS[path] || ASSETS['/index.html'];
  if (!file) return new Response('not found', { status: 404 });
  return new Response(file.body, {
    headers: {
      'content-type': file.type,
      'cache-control': /\.(png|jpg|jpeg|webp|svg|ico)$/.test(path) ? 'public, max-age=86400' : 'public, max-age=0, must-revalidate',
    },
  });
}

async function handleSearch(url, ctx) {
  const query = (url.searchParams.get('q') || '').trim().slice(0, 80);
  if (query.length < 2) return text('query_too_short');
  return cached(new Request(url.toString()), ctx, async () => {
    const result = await search(query);
    return json({
      query: result.query,
      items: result.items,
      source: { name: SOURCE.name, url: result.sourceUrl },
      fetchedAt: new Date().toISOString(),
    });
  });
}

async function handleDrug(url, ctx) {
  const id = (url.searchParams.get('id') || '').trim();
  if (!/^\d{1,9}$/.test(id)) return text('bad_id');
  return cached(new Request(url.toString()), ctx, async () => {
    const record = await drug(id);
    const [alternatives, summary] = await Promise.all([
      alternativesFor(record).catch(() => ({ items: [], sourceUrl: '' })),
      ingredientSummary(record.ingredientSlug).catch(() => null),
    ]);

    const ownPack = parsePack(record.name) || parsePack(record.nameEn);
    const currentUnitPrice = ownPack && record.price ? Math.round((record.price / ownPack.count) * 100) / 100 : null;
    const currentPackLabel = ownPack ? `${ownPack.count} ${ownPack.unit}` : '';
    const form = record.form || '';
    const items = alternatives.items.map((item) => ({
      ...item,
      sameForm: Boolean(form && item.form && item.form === form),
    }));
    items.sort((a, b) => {
      if (a.sameForm !== b.sameForm) return a.sameForm ? -1 : 1;
      const left = a.unitPrice ?? a.price ?? Number.POSITIVE_INFINITY;
      const right = b.unitPrice ?? b.price ?? Number.POSITIVE_INFINITY;
      return left - right;
    });
    const sameFormItems = items.filter((item) => item.sameForm && item.price !== null);
    const cheapest = sameFormItems[0] || null;
    let saving = null;
    let savingBasis = '';
    if (cheapest && currentUnitPrice && cheapest.unitPrice) {
      saving = Math.round((1 - cheapest.unitPrice / currentUnitPrice) * 100);
      savingBasis = 'unit';
    } else if (cheapest && record.price && cheapest.price) {
      saving = Math.round((1 - cheapest.price / record.price) * 100);
      savingBasis = 'pack';
    }

    return json({
      drug: record,
      alternatives: {
        items: items.slice(0, 14),
        total: alternatives.items.length,
        sameFormCount: sameFormItems.length,
        source: { name: SOURCE.name, url: alternatives.sourceUrl || record.sourceUrl },
      },
      info: lookupInfo(record),
      ingredientSummary: summary && summary.intro ? summary : null,
      priceSource: { name: SOURCE.name, url: record.sourceUrl, checkedAt: record.priceCheckedAt },
      cheapest,
      saving,
      savingBasis,
      currentUnitPrice,
      currentPackLabel,
      fetchedAt: new Date().toISOString(),
    });
  });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: { allow: 'GET, HEAD, OPTIONS' } });
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return text('method_not_allowed', 405);
    }

    try {
      if (path === '/api/search') return await handleSearch(url, ctx);
      if (path === '/api/drug') return await handleDrug(url, ctx);
      if (path === '/api/health') {
        return json({ ok: true, service: 'dawak', time: new Date().toISOString() });
      }
      if (path.startsWith('/api/')) return text('not_found', 404);
      if (path === '/' || path === '') return asset('/index.html');
      if (ASSETS[path]) return asset(path);
      return asset('/index.html');
    } catch (error) {
      if (error && error.status === 404) return json({ error: 'not_found' }, 404, { 'cache-control': 'no-store' });
      const message = error && error.name === 'AbortError' ? 'source_timeout' : 'source_unreachable';
      return json({ error: message, detail: String((error && error.message) || error) }, 502, {
        'cache-control': 'no-store',
      });
    }
  },
};
