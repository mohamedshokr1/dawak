// Small text helpers shared by the source parsers.

const NAMED = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  times: '×', middot: '·', ndash: '–', mdash: '—', hellip: '…',
};

export function decodeEntities(input) {
  if (!input) return '';
  return String(input)
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&([a-z]+);/gi, (match, name) => {
      const key = name.toLowerCase();
      return Object.prototype.hasOwnProperty.call(NAMED, key) ? NAMED[key] : match;
    });
}

export function stripTags(input) {
  if (!input) return '';
  return String(input).replace(/<[^>]*>/g, ' ');
}

export function clean(input) {
  return decodeEntities(stripTags(input)).replace(/\s+/g, ' ').trim();
}

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export function normalizeDigits(input) {
  if (!input) return '';
  return String(input).replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)));
}

export function parseNumber(input) {
  const text = normalizeDigits(input).replace(/,/g, '');
  const match = text.match(/(\d+(?:\.\d+)?)/);
  return match ? Number(match[1]) : null;
}

// "13.5 جنيه" -> 13.5 ; "" -> null
export function parsePrice(input) {
  if (!input) return null;
  const value = parseNumber(input);
  if (value === null || !Number.isFinite(value)) return null;
  return value;
}

export function money(value) {
  if (value === null || value === undefined) return '';
  const rounded = Math.round(value * 100) / 100;
  return rounded.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

// Normalises a strength such as "500 مجم" or "500mg" to {value: 500, unit: 'mg'}.
export function parseStrength(input) {
  if (!input) return null;
  const text = normalizeDigits(input).toLowerCase().replace(/\s+/g, '');
  const match = text.match(/(\d+(?:\.\d+)?)(مجم|مغ|ملجم|جم|mg|ml|gm|g|%|iu|مليونوحدة|وحدة)/);
  if (!match) return null;
  const value = Number(match[1]);
  let unit = match[2];
  if (unit === 'مجم' || unit === 'مغ' || unit === 'ملجم' || unit === 'mg') unit = 'mg';
  else if (unit === 'جم' || unit === 'gm' || unit === 'g') unit = 'g';
  else if (unit === 'مل' || unit === 'ml') unit = 'ml';
  return { value, unit };
}

export function strengthKey(input) {
  const parsed = parseStrength(input);
  if (!parsed) return normalizeDigits(input || '').toLowerCase().replace(/\s+/g, '');
  return `${parsed.value}${parsed.unit}`;
}

// Pulls the pack size out of a product name: "20 قرص" -> {count: 20, unit: 'قرص'}
const SOLID_UNITS = [
  'قرص', 'اقراص', 'أقراص', 'كبسولة', 'كبسولات', 'لبوس', 'امبول', 'أمبول', 'فيال', 'قمع', 'شريط', 'اكياس', 'أكياس',
  'tab', 'tabs', 'tablet', 'tablets', 'cap', 'caps', 'caplet', 'caplets', 'capsule', 'capsules', 'supp', 'supps', 'amp', 'amps', 'sachet', 'sachets', 'vial', 'vials',
];

export function parsePack(input) {
  if (!input) return null;
  const text = normalizeDigits(input);
  // The source writes the pack in several ways: "24 tablets", "24 f.c. tabs.",
  // "18 er tablets". The count and the unit are allowed a couple of short words
  // between them; nothing else is.
  const re = new RegExp(`(\\d+)\\s*(?:[a-z.%]+\\s*){0,3}(${SOLID_UNITS.join('|')})`);
  const match = text.match(re);
  if (!match) return null;
  const count = Number(match[1]);
  if (!count) return null;
  return { count, unit: match[2] };
}

// Detects the dosage form from the product name. Latin needles are matched on
// word boundaries so a brand such as "glucophage" cannot be read as a gel, and
// short Arabic words are matched as whole words for the same reason.
const FORM_RULES = [
  [/شراب|susp|syrup|(?<![a-z])syr(?![a-z])/, 'شراب'],
  [/قطرة|قطره|(?<![a-z])drops?(?![a-z])|eye drop/, 'قطرة'],
  [/امبول|أمبول|(?<![a-z])amps?(?![a-z])|(?<![a-z])vials?(?![a-z])|فيال|حقن|(?<![a-z])inj(?![a-z])/, 'حقن'],
  [/لبوس|اقماع|أقماع|تحاميل|(?<![a-z])supps?(?![a-z])|suppositor/, 'لبوس'],
  [/مرهم|كريم|(?<![a-z])cream(?![a-z])|ointment|(?<![a-z])gel(?![a-z])|(?<![ء-ي])جيل(?![ء-ي])/, 'مرهم/كريم'],
  [/بخاخ|(?<![a-z])spray(?![a-z])|استنشاق|inhaler/, 'بخاخ'],
  [/كبسول|(?<![a-z])caps?(?![a-z])|caplet/, 'كبسولات'],
  [/اقراص|أقراص|قرص|(?<![a-z])tabs?(?![a-z])|(?<![a-z])tablets?(?![a-z])|tablet|(?<![a-z])f\.?c(?![a-z])/, 'أقراص'],
  [/اكياس|أكياس|(?<![a-z])sachets?(?![a-z])|sach/, 'أكياس'],
];

export function parseForm(input) {
  if (!input) return '';
  const text = String(input).toLowerCase();
  for (const [pattern, label] of FORM_RULES) {
    if (pattern.test(text)) return label;
  }
  return '';
}

const PACK_UNIT_AR = {
  'قرص': 'قرص', 'اقراص': 'قرص', 'أقراص': 'قرص', 'كبسولة': 'كبسولة', 'كبسولات': 'كبسولة',
  'لبوس': 'لبوس', 'امبول': 'أمبول', 'أمبول': 'أمبول', 'فيال': 'فيال', 'قمع': 'لبوس',
  'شريط': 'شريط', 'اكياس': 'كيس', 'أكياس': 'كيس',
  tab: 'قرص', tabs: 'قرص', tablet: 'قرص', tablets: 'قرص',
  cap: 'كبسولة', caps: 'كبسولة', capsule: 'كبسولة', capsules: 'كبسولة', caplet: 'قرص', caplets: 'قرص',
  supp: 'لبوس', supps: 'لبوس', amp: 'أمبول', amps: 'أمبول',
  sachet: 'كيس', sachets: 'كيس', vial: 'فيال', vials: 'فيال',
};

// "20 tab" -> "20 قرص" ; anything we do not know is left as the source wrote it.
export function packLabel(pack) {
  if (!pack || !pack.count) return '';
  return `${pack.count} ${PACK_UNIT_AR[pack.unit] || pack.unit}`;
}

// The source prints a placeholder when it has no value yet, such as "(n/a yet)".
const PLACEHOLDER = /\(\s*n\s*\/?\s*a[^)]*\)/gi;

export function stripPlaceholders(input) {
  if (!input) return '';
  return String(input).replace(PLACEHOLDER, ' ').replace(/\s+/g, ' ').trim();
}

// The source carries the same product under two spellings: "بنادول ادفانس" and
// "بانادول ادفانس", or "24 caplets" and "24 f.c. tabs.". This keeps the part of
// a name that identifies the product (brand and line) and takes out the dosage
// form, the strength and the pack wording, so those two spellings land together.
const NAME_FORM_WORDS = /\b(tab|tabs|tablet|tablets|cap|caplet|caplets|caps|capsule|capsules|f\.?c\.?|fc|sachet|sachets|supp|supps|amp|amps|vial|vials|syrup|susp|syr|drops?|cream|ointment|gel|spray|inhaler|inj)\b|أقراص|اقراص|قرص|كبسولات|كبسولة|اكياس|أكياس|كيس|شراب|قطرة|قطره|لبوس|تحاميل|امبول|أمبول|فيال|مرهم|كريم|بخاخ/g;

export function nameKey(...names) {
  const text = names.filter(Boolean).join(' ').toLowerCase();
  return normalizeDigits(text)
    .replace(/[\u064B-\u0652\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(NAME_FORM_WORDS, ' ')
    .replace(/(\d+(?:\.\d+)?)\s*(mg|gm|g|ml|%|iu|مجم|مغ|ملجم|جم|مل)/g, ' ')
    .replace(/[^a-z\u0621-\u064A0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Two source records are the same product when the brand and line, the strength
// and the pack size agree. The release form is left in the name on purpose: an
// extended-release product is not the same product as the immediate one.
export function productKey(item) {
  if (!item) return '';
  // The English name is the one the source prints consistently for both records
  // of a product; the Arabic one is spelled two ways. Fall back to the Arabic
  // name only when there is no English one.
  const key = item.nameEn ? nameKey(item.nameEn) : nameKey(item.name || '');
  if (!key) return '';
  // List cards carry the strength inside the name, product pages carry it in its
  // own field; both are read the same way so the two records of one product get
  // the same key.
  const strength =
    item.strengthKey || strengthKey(item.strength || '') || strengthKey(item.nameEn || item.name || '') || '';
  const pack = parsePack(item.nameEn || item.name || '');
  return [key, strength, pack ? pack.count : ''].join('|');
}
