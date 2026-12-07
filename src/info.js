// Short, sourced summaries for the active ingredients we have checked by hand.
// Each entry names the page it was read from. Anything not in this list gets the
// source's own Arabic ingredient summary only, and the UI says the rest is not
// covered yet instead of filling the gap with a guess.

export const INFO_CHECKED_ON = '2026-12-08';

const MOLECULES = [
  {
    id: 'paracetamol',
    aliases: ['paracetamol', 'acetaminophen', 'باراسيتامول', 'اسيتامينوفين', 'باراسيتامول'],
    use: 'مسكّن للألم وخافض للحرارة.',
    dose:
      'للبالغين: أقراص 500 مجم، قرص إلى قرصين كل 4–6 ساعات، وبحد أقصى 8 أقراص (4 جم) في 24 ساعة. سائل 500 مجم/5 مل: 5–10 مل كل 4 ساعات، بحد أقصى 4 جرعات في اليوم.',
    warnings: [
      'مش مناسب لو عندك مشكلة في الكبد أو الكلى، أو لو بتشرب كحول بكميات كبيرة.',
      'متعدّيش الحد الأقصى اليومي: الزيادة بتضر الكبد.',
      'لو بتاخد دوا تاني فيه باراسيتامول، احسب الجرعة كلها مع بعض.',
    ],
    source: { label: 'NHS — Paracetamol for adults', url: 'https://www.nhs.uk/medicines/paracetamol-for-adults/' },
  },
  {
    id: 'amoxicillin',
    aliases: ['amoxicillin', 'amoxycillin', 'أموكسيسيلين', 'اموكسيسيلين'],
    use: 'مضاد حيوي من عيلة البنسلين، بيتستخدم في عدوى بكتيرية زي عدوى الصدر والأذن والحلق.',
    dose: 'الجرعة المعتادة للبالغين: 250–500 مجم 3 مرات في اليوم. (الجرعة النهائية بيحددها الدكتور)',
    warnings: [
      'لو عندك حساسية من البنسلين، قول للدكتور قبل ما تاخده.',
      'كمّل الكورس كله حتى لو حسّيت بتحسّن.',
    ],
    source: { label: 'NHS — Amoxicillin', url: 'https://www.nhs.uk/medicines/amoxicillin/' },
  },
  {
    id: 'azithromycin',
    aliases: ['azithromycin', 'أزيثرومايسين', 'ازيثرومايسين'],
    use: 'مضاد حيوي (ماكروليد) لعلاج عدوى بكتيرية معيّنة زي عدوى الصدر والجلد والأذن.',
    dose: 'الجرعة المعتادة للبالغين: 500 مجم مرة واحدة في اليوم لمدة 3–10 أيام حسب نوع العدوى.',
    warnings: [
      'لو عندك مشكلة في القلب أو الكبد، قول للدكتور قبل ما تاخده.',
      'كمّل الكورس كله حتى لو حسّيت بتحسّن.',
    ],
    source: { label: 'NHS — Azithromycin', url: 'https://www.nhs.uk/medicines/azithromycin/' },
  },
  {
    id: 'cetirizine',
    aliases: ['cetirizine', 'cetirizin', 'سيتيريزين', 'سيتريزين'],
    use: 'مضاد هيستامين، بيتستخدم في حساسية الأنف والهرش والحبوب (الأرتيكاريا).',
    dose: '10 مجم مرة واحدة في اليوم للبالغين والأطفال من 12 سنة فأكثر.',
    warnings: [
      'ممكن يعمل نعاس — متسوقش عربية قبل ما تعرف تأثيره عليك.',
      'لو بترضع أو حامل، اسأل الدكتور أو الصيدلي الأول.',
    ],
    source: { label: 'NHS — Cetirizine', url: 'https://www.nhs.uk/medicines/cetirizine/' },
  },
  {
    id: 'metformin',
    aliases: ['metformin', 'ميتفورمين', 'ميتفورمين'],
    use: 'دوا للسكر من النوع التاني، بيقلل نسبة السكر في الدم.',
    dose: 'بيتاخد 1–3 مرات في اليوم مع الأكل. الجرعة بيحددها الدكتور.',
    warnings: [
      'مش مناسب لو عندك مشكلة كبيرة في الكلى أو الكبد، أو عدوى شديدة، أو هبوط في القلب.',
      'قلّل الكحول، واسأل الدكتور قبل أي صيام طويل.',
    ],
    source: { label: 'NHS — Metformin', url: 'https://www.nhs.uk/medicines/metformin/' },
  },
];

function normalize(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function lookupInfo(drug) {
  const haystack = normalize([drug.scientific, drug.ingredient, drug.name, drug.nameEn].join(' | '));
  if (!haystack) return null;
  for (const molecule of MOLECULES) {
    for (const alias of molecule.aliases) {
      const needle = normalize(alias);
      if (needle && haystack.includes(needle)) {
        return {
          id: molecule.id,
          use: molecule.use,
          dose: molecule.dose,
          warnings: molecule.warnings,
          source: molecule.source,
          checkedOn: INFO_CHECKED_ON,
        };
      }
    }
  }
  return null;
}
