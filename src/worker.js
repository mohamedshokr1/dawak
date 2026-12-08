import { ASSETS } from './assets.js';
import { FONTS } from './fonts.js';
import { search, drug, alternativesFor, ingredientSummary, priceDates, SOURCE } from './egyptdwa.js';
import { lookupInfo } from './info.js';
import { buildSwap, describe } from './swap.js';
import { parsePack, packLabel } from './util.js';

const CACHE_SECONDS = 60 * 60 * 6;
// Bumped on every deploy: a new key means readers never get a cached copy of
// older parsing after a fix ships.
const CACHE_VERSION = '2';
const DATE_LIST_LIMIT = 20;

// Local font files, served from the worker so the page needs no CDN.
const FONT_BYTES = new Map();
function fontResponse(name) {
  const encoded = FONTS[name];
  if (!encoded) return null;
  let bytes = FONT_BYTES.get(name);
  if (!bytes) {
    const binary = atob(encoded);
    bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    FONT_BYTES.set(name, bytes);
  }
  return new Response(bytes, {
    headers: {
      'content-type': 'font/woff2',
      'cache-control': 'public, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
    },
  });
}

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

function cacheKey(request) {
  const url = new URL(request.url);
  url.searchParams.set('cv', CACHE_VERSION);
  return new Request(url.toString(), { method: 'GET' });
}

async function cached(request, ctx, produce) {
  const cache = caches.default;
  const key = cacheKey(request);
  const hit = await cache.match(key);
  if (hit) return hit;
  const response = await produce();
  if (response.ok) ctx.waitUntil(cache.put(key, response.clone()));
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

// ---- dates -------------------------------------------------------------
// The source prints its own check date as dd/mm/yyyy. We never substitute
// "today" for it: the two dates are shown side by side in the UI, one is when
// the source last verified the price and the other is when we read the page.

function parseSourceDate(value) {
  const match = String(value || '').match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (!day || !month || !year || day > 31 || month > 12) return null;
  return Date.UTC(year, month - 1, day);
}

function cairoToday() {
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Africa/Cairo',
  }).format(new Date());
}

function priceFreshness(checkedAt) {
  const stamp = parseSourceDate(checkedAt);
  if (stamp === null) {
    return { days: null, tone: 'unknown', label: 'المصدر مش معلن تاريخ تحقق' };
  }
  const today = new Date();
  const midnight = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const days = Math.round((midnight - stamp) / 86400000);
  if (days <= 0) return { days, tone: 'ok', label: 'المصدر محقّق من السعر النهاردة' };
  if (days <= 30) return { days, tone: 'recent', label: `آخر تحقق قبل ${days} يوم` };
  if (days <= 90) return { days, tone: 'old', label: `آخر تحقق قبل ${days} يوم — السعر ممكن يكون اتغيّر` };
  return { days, tone: 'stale', label: `آخر تحقق قبل ${days} يوم — سعر قديم` };
}

function withDates(items, dates) {
  return items.map((item) => ({ ...item, checkedAt: dates[item.id] || '' }));
}

async function handleSearch(url, ctx) {
  const query = (url.searchParams.get('q') || '').trim().slice(0, 80);
  if (query.length < 2) return text('query_too_short');
  return cached(new Request(url.toString()), ctx, async () => {
    const result = await search(query);
    const dates = await priceDates(result.items.map((item) => item.id), { limit: DATE_LIST_LIMIT });
    return json({
      query: result.query,
      items: withDates(result.items, dates),
      readAt: cairoToday(),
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
    const currentPackLabel = packLabel(ownPack);
    const form = record.form || '';
    const info = lookupInfo(record);
    // A combination product carries more than one active ingredient. The source
    // groups products by the first ingredient's strength, so a plain product can
    // land in the same group; the UI says so instead of implying equivalence.
    const combination = (record.strength || '').includes('+') || (record.scientific || '').includes('+');

    const currentMeta = describe({
      name: record.name,
      nameEn: record.nameEn,
      form,
      strength: record.strength,
      pack: ownPack,
      price: record.price,
      priceCheckedAt: record.priceCheckedAt,
    });

    // Same ingredient and same strength are the starting point, not the answer.
    // A product only counts as a like-for-like alternative when the form and the
    // release match too; everything else is shown separately and without a
    // saving figure.
    const described = alternatives.items.map((item) => {
      const meta = describe(item);
      return {
        ...item,
        form: meta.form,
        strength: meta.strength,
        route: meta.route,
        release: meta.release,
        releaseKey: meta.releaseKey,
        sameForm: Boolean(form && meta.form && meta.form === form),
      };
    });

    const byUnit = (a, b) => {
      const left = a.unitPrice ?? a.price ?? Number.POSITIVE_INFINITY;
      const right = b.unitPrice ?? b.price ?? Number.POSITIVE_INFINITY;
      return left - right;
    };

    const sameFormItems = described.filter((item) => item.sameForm);
    const comparable = sameFormItems.filter((item) => item.releaseKey === currentMeta.releaseKey).sort(byUnit);
    // Both sides have to state a release before we can call them different.
    const releaseMismatch = sameFormItems
      .filter((item) => item.releaseKey && currentMeta.releaseKey && item.releaseKey !== currentMeta.releaseKey)
      .sort(byUnit);
    const releaseUnclear = sameFormItems
      .filter((item) => item.releaseKey !== currentMeta.releaseKey && !(item.releaseKey && currentMeta.releaseKey))
      .sort(byUnit);
    const otherForm = described.filter((item) => !item.sameForm).sort(byUnit);

    const cheapest = comparable.find((item) => item.price !== null) || null;
    let saving = null;
    let savingBasis = '';
    if (cheapest && currentUnitPrice && cheapest.unitPrice) {
      saving = Math.round((1 - cheapest.unitPrice / currentUnitPrice) * 100);
      savingBasis = 'unit';
    } else if (cheapest && record.price && cheapest.price) {
      saving = Math.round((1 - cheapest.price / record.price) * 100);
      savingBasis = 'pack';
    }

    // The source groups products by active ingredient and strength, and that
    // group label is the source's own statement that these two share a strength.
    // Combination products often print only one component in their name, so the
    // group label is used for the comparison instead of a name-parsed number.
    const sharedStrength = (alternatives.groupLabel || '')
      .replace(record.ingredient || '', '')
      .replace(/\(\s*\d+\s*\)\s*$/, '')
      .trim();

    const shown = [...comparable, ...releaseMismatch, ...releaseUnclear, ...otherForm].slice(0, 14);
    // A second record of the same product is not an alternative; it is shown on
    // its own line, with its own price and its own check date.
    const dupes = (alternatives.duplicates || []).slice(0, 4);
    const dates = await priceDates([...shown.map((item) => item.id), ...dupes.map((item) => item.id)], {
      limit: DATE_LIST_LIMIT,
    });
    const withDate = (list) => withDates(list, dates);
    const pricedCheapest = cheapest ? { ...cheapest, checkedAt: dates[cheapest.id] || '' } : null;

    return json({
      drug: record,
      alternatives: {
        comparable: withDate(comparable).slice(0, 14),
        releaseMismatch: withDate(releaseMismatch).slice(0, 6),
        releaseUnclear: withDate(releaseUnclear).slice(0, 6),
        otherForm: withDate(otherForm).slice(0, 10),
        duplicates: withDate(dupes),
        total: alternatives.items.length,
        source: { name: SOURCE.name, url: alternatives.sourceUrl || record.sourceUrl },
      },
      info,
      ingredientSummary: summary && summary.intro ? summary : null,
      priceSource: { name: SOURCE.name, url: record.sourceUrl, checkedAt: record.priceCheckedAt },
      freshness: priceFreshness(record.priceCheckedAt),
      combination,
      readAt: cairoToday(),
      swap: buildSwap({
        current: {
          name: record.name,
          nameEn: record.nameEn,
          form,
          strength: record.strength,
          pack: ownPack,
          price: record.price,
          priceCheckedAt: record.priceCheckedAt,
        },
        alternative: pricedCheapest,
        strengthLabel: pricedCheapest ? sharedStrength : '',
        dose: info ? { text: info.dose, source: info.source, checkedOn: info.checkedOn } : null,
      }),
      cheapest: pricedCheapest,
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
      if (path.startsWith('/f/')) {
        const font = fontResponse(path.slice(3));
        if (font) return font;
        return text('not_found', 404);
      }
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
