// «قبل ما تبدّل»: the comparison the app shows before anyone treats two products
// as interchangeable.
//
// Every value comes from what the source publishes about the product itself (its
// name, strength and pack) or from the sourced molecule notes in info.js. When
// the source does not state something, the field stays empty and the UI says so.
// Same active ingredient and same strength are never presented as "one replaces
// the other": the form, the route, the release and the dose are shown next to
// each other, and the swap decision is left to the pharmacist.

import { parseForm, parsePack, parseStrength, packLabel } from './util.js';

// Route follows from the dosage form. This is a plain mapping of the form the
// source names, nothing else, and the UI labels it as derived from the form.
const ROUTE_BY_FORM = {
  'أقراص': 'فموي (بلع)',
  'كبسولات': 'فموي (بلع)',
  'شراب': 'فموي (سائل)',
  'أكياس': 'فموي (مذاب في ماء)',
  'لبوس': 'شرجي',
  'حقن': 'حقن — عضل أو وريد حسب النشرة',
  'قطرة': 'قطرة — عين أو أنف حسب النوع',
  'مرهم/كريم': 'موضعي على الجلد',
  'بخاخ': 'استنشاق أو أنف حسب النوع',
};

// Release is only claimed when the product's own name says it.
const EXTENDED = /(?:^|[^a-z])(xr|sr|er|cr|mr|xl|la)(?:[^a-z]|$)|retard|extended|sustained|long[\s-]?acting|prolonged|ممتد|طويل المفعول|مديد|اكس\s*(?:ار|إر|أر)|إكس\s*(?:ار|إر)/;
const IMMEDIATE = /(?:^|[^a-z])(ir)(?:[^a-z]|$)|immediate[\s-]?release|فوري/;

export function releaseOf(...names) {
  const text = names.filter(Boolean).join(' ').toLowerCase();
  if (!text) return '';
  if (EXTENDED.test(text)) return 'ممتد / طويل المفعول';
  if (IMMEDIATE.test(text)) return 'فوري';
  return '';
}

export function releaseKeyOf(...names) {
  const label = releaseOf(...names);
  if (label.startsWith('ممتد')) return 'extended';
  if (label === 'فوري') return 'immediate';
  return '';
}

export function routeOf(form) {
  return ROUTE_BY_FORM[form] || '';
}

const UNIT_LABEL = { mg: 'مجم', g: 'جم', ml: 'مل' };
// The strength is printed in the product name, not as its own field, so it is
// read from the name when the source does not separate it.
function strengthLabel(item, name) {
  if (item.strength) return item.strength;
  const parsed = parseStrength(name);
  if (!parsed) return '';
  return `${parsed.value} ${UNIT_LABEL[parsed.unit] || parsed.unit}`;
}

export function describe(item) {
  const name = [item.name, item.nameEn].filter(Boolean).join(' ');
  const form = item.form || parseForm(name);
  const pack = item.pack || parsePack(name);
  const release = releaseOf(name);
  return {
    form,
    strength: strengthLabel(item, name),
    pack: packLabel(pack),
    route: routeOf(form),
    release,
    releaseKey: releaseKeyOf(name),
    checkedAt: item.priceCheckedAt || item.checkedAt || '',
    price: item.price === undefined ? null : item.price,
  };
}

const UNKNOWN = 'مش مذكور عند المصدر';

export function buildSwap({ current, alternative, dose, strengthLabel }) {
  const a = describe(current);
  const b = alternative ? describe(alternative) : null;
  const cell = (value, fallback = UNKNOWN) => value || fallback;
  const rows = [
    { key: 'form', label: 'الشكل الدوائي', a: cell(a.form), b: b ? cell(b.form) : '—' },
    {
      key: 'strength',
      label: strengthLabel ? 'التركيز (تصنيف المصدر)' : 'التركيز',
      a: cell(strengthLabel || a.strength),
      b: b ? cell(strengthLabel || b.strength) : '—',
    },
    { key: 'route', label: 'طريقة الإعطاء', a: cell(a.route, 'مستنتج من الشكل'), b: b ? cell(b.route, 'مستنتج من الشكل') : '—' },
    { key: 'release', label: 'الإطلاق', a: cell(a.release), b: b ? cell(b.release) : '—' },
    { key: 'pack', label: 'العلبة', a: cell(a.pack), b: b ? cell(b.pack) : '—' },
  ].map((row) => ({ ...row, diff: Boolean(b) && row.a !== row.b }));

  return {
    current: a,
    alternative: b,
    rows,
    differences: rows.filter((row) => row.diff).map((row) => row.label),
    dose: dose || null,
  };
}
