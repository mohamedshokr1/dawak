// Live reader for the Egyptian drug price pages we cite as our price source.
// Nothing here invents a value: every field comes from the page it is read from,
// and pages that do not carry a field leave it empty.

import { clean, decodeEntities, parseNumber, parsePrice, parseStrength, parsePack, parseForm, strengthKey, packLabel, stripPlaceholders, productKey } from './util.js';

const BASE = 'https://egyptdwa.com';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

export const SOURCE = {
  name: 'إيجيبت دواء',
  site: BASE,
};

async function fetchPage(path, { timeoutMs = 9000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(BASE + path, {
      headers: {
        'user-agent': UA,
        accept: 'text/html,application/xhtml+xml',
        'accept-language': 'ar,en;q=0.8',
      },
      signal: controller.signal,
      cf: { cacheTtl: 600, cacheEverything: true },
    });
    if (!res.ok) {
      const error = new Error(`source responded ${res.status}`);
      error.status = res.status;
      throw error;
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

function cardBlocks(html) {
  const blocks = [];
  const re = /<a href="\/m\/(\d+)"[^>]*class="[^"]*drug-card[^"]*"[\s\S]*?<\/a>/g;
  let match;
  while ((match = re.exec(html)) !== null) {
    blocks.push({ id: match[1], html: match[0] });
  }
  return blocks;
}

function parseCard(block) {
  const nameAr = stripPlaceholders(clean((block.html.match(/<span class="drug-card-name[^"]*">([\s\S]*?)<\/span>/) || [])[1] || ''));
  const nameEn = stripPlaceholders(clean((block.html.match(/<bdi class="drug-card-en[^"]*"[^>]*>([\s\S]*?)<\/bdi>/) || [])[1] || ''));
  const category = clean((block.html.match(/drug-card-cat[^>]*>(?:<i[^>]*><\/i>)?([\s\S]*?)<\/small>/) || [])[1] || '');
  const meta = clean((block.html.match(/<small class="text-body-secondary d-block text-truncate">([\s\S]*?)<\/small>/) || [])[1] || '');
  const priceText = clean((block.html.match(/<b class="text-nowrap">([\s\S]*?)<\/b>/) || [])[1] || '');
  const image = (block.html.match(/<img src="([^"]+)"/) || [])[1] || '';
  const metaParts = meta.split('·').map((part) => part.trim());
  let ingredient = '';
  let company = '';
  if (metaParts.length > 1) {
    [ingredient, company] = metaParts;
  } else if (meta && /\+/.test(meta)) {
    ingredient = meta;
  } else {
    company = meta;
  }
  return {
    id: block.id,
    name: nameAr || nameEn,
    nameEn: nameEn || '',
    category,
    ingredient,
    company,
    price: parsePrice(priceText),
    image: image ? (image.startsWith('http') ? image : BASE + image) : '',
  };
}

export async function search(query) {
  const html = await fetchPage(`/?s=${encodeURIComponent(query)}`);
  const items = cardBlocks(html).map(parseCard).filter((item) => item.name);
  return { query, items, sourceUrl: `${BASE}/?s=${encodeURIComponent(query)}` };
}

function tableRows(html) {
  const rows = {};
  const re = /<tr>\s*<th[^>]*>([\s\S]*?)<\/th>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<\/tr>/g;
  let match;
  while ((match = re.exec(html)) !== null) {
    rows[clean(match[1])] = match[2];
  }
  return rows;
}

function parseAlternatives(html) {
  const out = [];
  const re = /<a href="\/m\/(\d+)"[^>]*data-alt="\d+"[^>]*data-match="([^"]*)"[^>]*data-saving="([^"]*)"[\s\S]*?<\/a>/g;
  let match;
  while ((match = re.exec(html)) !== null) {
    const block = match[0];
    const name = clean((block.match(/<span>([\s\S]*?)<\/span>/) || [])[1] || '');
    const priceText = clean((block.match(/<b class="text-nowrap">([\s\S]*?)<\/b>/) || [])[1] || '');
    const unitText = clean((block.match(/<small class="d-block[^"]*">([\s\S]*?)<\/small>/) || [])[1] || '');
    const pack = parsePack(name);
    const price = parsePrice(priceText);
    out.push({
      id: match[1],
      name,
      price,
      match: match[2],
      saving: parseNumber(match[3]),
      unitLabel: unitText,
      unitPrice: pack && price ? Math.round((price / pack.count) * 100) / 100 : null,
      form: parseForm(name),
    });
  }
  return out;
}

export async function drug(id) {
  const html = await fetchPage(`/m/${encodeURIComponent(id)}`);
  const rows = tableRows(html);
  const ingredientCell = rows['المادة الفعالة'] || '';
  const ingredientText = clean(ingredientCell);
  const firstLink = clean((ingredientCell.match(/<a [^>]*>([\s\S]*?)<\/a>/) || [])[1] || '');
  // A combination product lists every substance in one cell ("A + B + C"). That
  // cell carries no strength, and whatever follows the first link is the rest of
  // the substance list, not a concentration — so it is kept as the ingredient
  // and never shown in the strength field.
  const combinationCell = ingredientText.includes('+');
  const ingredientAr = combinationCell ? ingredientText : firstLink || ingredientText;
  const strengthCell = combinationCell ? '' : clean(ingredientCell.replace(/<a [^>]*>[\s\S]*?<\/a>/, ''));
  // Only a cell that prints a strength counts as one.
  const strength = parseStrength(strengthCell) ? strengthCell : '';
  const slug = (html.match(/href="\/ingredient\/([a-z0-9-]+)"/) || [])[1] || '';
  const priceText = clean(rows['السعر الحالي'] || '');
  const title = stripPlaceholders(clean((html.match(/<title>سعر ([\s\S]*?)<\/title>/) || [])[1] || ''));
  const image = (html.match(/\/uploads\/drugs\/[^"]+?\.(?:jpg|jpeg|png|webp)/) || [])[0] || '';
  const nameAr = stripPlaceholders(clean(rows['الاسم العربي'] || '')) || title;
  const nameEn = stripPlaceholders(clean(rows['الاسم الإنجليزي'] || '')) || title;
  const alternatives = parseAlternatives(html);
  // Some pages leave the strength cell empty; the product name still carries it.
  const parsedStrength = parseStrength(strength) || parseStrength(nameAr) || parseStrength(nameEn);
  const UNIT_AR = { mg: 'مجم', g: 'جم', ml: 'مل' };
  const strengthText = strength || (parsedStrength ? `${parsedStrength.value} ${UNIT_AR[parsedStrength.unit] || parsedStrength.unit}` : '');

  return {
    id,
    name: nameAr,
    nameEn,
    scientific: clean(rows['الاسم العلمي'] || ''),
    ingredient: ingredientAr,
    strength: strengthText,
    strengthKey: parsedStrength ? `${parsedStrength.value}${parsedStrength.unit}` : '',
    form: parseForm(nameAr) || parseForm(nameEn),
    category: clean(rows['التصنيف'] || ''),
    company: clean(rows['الشركة المصنّعة'] || ''),
    price: parsePrice(priceText),
    priceText: priceText || '',
    priceCheckedAt: clean(rows['آخر تحقق من السعر'] || ''),
    dataUpdatedAt: clean(rows['آخر تحديث لبيانات الدواء'] || ''),
    image: image ? BASE + image : '',
    ingredientSlug: slug,
    alternatives,
    sourceUrl: `${BASE}/m/${id}`,
  };
}

// The "last checked" date lives on each product's own page, not on the list
// cards, so a list of prices only carries dates when we read those pages. A page
// we cannot read leaves its date empty; no date is ever filled in from another
// product or from today's date.
export async function priceDates(ids, { limit = 10 } = {}) {
  const wanted = [...new Set((ids || []).filter(Boolean))].slice(0, limit);
  const out = {};
  await Promise.all(
    wanted.map(async (id) => {
      try {
        const html = await fetchPage(`/m/${encodeURIComponent(id)}`, { timeoutMs: 6000 });
        const checked = clean(tableRows(html)['آخر تحقق من السعر'] || '');
        if (checked) out[id] = checked;
      } catch {
        // unreadable page: the date stays unknown rather than guessed
      }
    })
  );
  return out;
}

// The ingredient page groups every product that shares an active ingredient by
// strength. We use the group that matches this product's strength, which is the
// "same active ingredient and same strength" list the app promises.
// The source lists one product twice, under two spellings and sometimes at two
// prices, and the two records do not always sit in the same ingredient list. The
// search index does hold both, so it is asked for the product's own name.
async function sameProductRecords(record, currentKey, seenIds) {
  const query = (record.nameEn || record.name || '').trim();
  if (!query || !currentKey) return [];
  let cards = [];
  try {
    const result = await search(query);
    cards = result.items || [];
  } catch {
    return [];
  }
  const out = [];
  for (const card of cards) {
    if (!card || !card.id || seenIds.has(card.id)) continue;
    if (productKey(card) !== currentKey) continue;
    seenIds.add(card.id);
    out.push({ id: card.id, name: card.name, price: card.price });
  }
  return out;
}

export async function alternativesFor(drugRecord) {
  if (!drugRecord.ingredientSlug) return { items: [], sourceUrl: '' };
  const html = await fetchPage(`/ingredient/${drugRecord.ingredientSlug}`);
  const sourceUrl = `${BASE}/ingredient/${drugRecord.ingredientSlug}`;
  const groups = [];
  const groupRe = /<h2 class="ios-h">([\s\S]*?)<\/h2>([\s\S]*?)(?=<h2 class="ios-h">|<footer|<\/main>)/g;
  let match;
  while ((match = groupRe.exec(html)) !== null) {
    const label = clean(match[1]);
    const items = cardBlocks(match[2]).map(parseCard);
    if (items.length) groups.push({ label, items });
  }

  const wanted = drugRecord.strengthKey || strengthKey(drugRecord.strength);
  // Without a strength there is nothing to match on: taking the first group
  // would silently compare a 500 mg product against 1000 mg products.
  let group = null;
  if (wanted) {
    group = groups.find((candidate) => {
      const parsed = parseStrength(candidate.label);
      return parsed && strengthKey(candidate.label) === wanted;
    });
    if (!group && drugRecord.strength) {
      group = groups.find((candidate) => candidate.label.includes(drugRecord.strength.replace(/\s+/g, ''))) || null;
    }
  }

  const base = group ? group.items : drugRecord.alternatives;
  // The source files the same product twice under two spellings, sometimes at two
  // different prices. A second record of the product being looked at is not an
  // alternative to itself: it is collected separately and named on the page.
  const currentKey = productKey(drugRecord);
  const duplicates = [];
  const seenIds = new Set([drugRecord.id]);
  const seen = new Set();
  const items = [];
  for (const item of base) {
    if (!item || !item.id || seenIds.has(item.id)) continue;
    const key = productKey(item);
    if (key && currentKey && key === currentKey) {
      seenIds.add(item.id);
      duplicates.push({ id: item.id, name: item.name, price: item.price });
      continue;
    }
    seenIds.add(item.id);
    if (key) {
      if (seen.has(key)) continue;
      seen.add(key);
    }
    const pack = parsePack(item.nameEn || item.name);
    items.push({
      id: item.id,
      name: item.name,
      company: item.company || '',
      price: item.price,
      unitPrice: pack && item.price ? Math.round((item.price / pack.count) * 100) / 100 : null,
      unitLabel: packLabel(pack),
      form: parseForm(item.name),
    });
  }
  items.sort((a, b) => {
    const left = a.unitPrice ?? a.price ?? Number.POSITIVE_INFINITY;
    const right = b.unitPrice ?? b.price ?? Number.POSITIVE_INFINITY;
    return left - right;
  });
  for (const extra of await sameProductRecords(drugRecord, currentKey, seenIds)) {
    duplicates.push(extra);
  }

  const cheapest = items.find((item) => item.price !== null) || null;
  const reference = drugRecord.price && items.length && cheapest ? cheapest : null;
  return {
    items,
    duplicates,
    sourceUrl,
    groupLabel: group ? group.label : '',
    cheapest: reference,
  };
}

export async function ingredientSummary(slug) {
  if (!slug) return null;
  const html = await fetchPage(`/ingredient/${slug}`);
  const sourceUrl = `${BASE}/ingredient/${slug}`;
  const heading = clean((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || '');
  const introMatch = html.match(/<p[^>]*class="[^"]*(?:lead|text-body-secondary)[^"]*"[^>]*>([\s\S]*?)<\/p>/);
  const intro = clean((introMatch || [])[1] || '');
  const scientific = clean((html.match(/<span[^>]*dir="ltr"[^>]*>([\s\S]*?)<\/span>/) || [])[1] || '');
  return { heading, intro, scientific, sourceUrl };
}
