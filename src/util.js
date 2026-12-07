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
  'tab', 'tabs', 'tablet', 'tablets', 'cap', 'caps', 'capsule', 'capsules', 'supp', 'supps', 'amp', 'amps', 'sachet', 'sachets', 'vial', 'vials',
];

export function parsePack(input) {
  if (!input) return null;
  const text = normalizeDigits(input);
  const re = new RegExp(`(\\d+)\\s*(${SOLID_UNITS.join('|')})`);
  const match = text.match(re);
  if (!match) return null;
  const count = Number(match[1]);
  if (!count) return null;
  return { count, unit: match[2] };
}

// Detects the dosage form from the product name, in Arabic.
const FORM_RULES = [
  [['شراب', 'susp', 'syrup', 'syr'], 'شراب'],
  [['قطرة', 'قطره', 'drops', 'eye drop'], 'قطرة'],
  [['امبول', 'أمبول', 'amp', 'vial', 'فيال', 'حقن', 'inj'], 'حقن'],
  [['لبوس', 'اقماع', 'أقماع', 'تحاميل', 'supp', 'suppositor'], 'لبوس'],
  [['مرهم', 'كريم', 'cream', 'ointment', 'gel', 'جل'], 'مرهم/كريم'],
  [['بخاخ', 'spray', 'استنشاق', 'inhaler'], 'بخاخ'],
  [['كبسول', 'cap', 'caplet'], 'كبسولات'],
  [['اقراص', 'أقراص', 'قرص', 'tab', 'f.c', 'tablet'], 'أقراص'],
  [['اكياس', 'أكياس', 'sachet', 'sach'], 'أكياس'],
];

export function parseForm(input) {
  if (!input) return '';
  const text = String(input).toLowerCase();
  for (const [needles, label] of FORM_RULES) {
    if (needles.some((needle) => text.includes(needle))) return label;
  }
  return '';
}
