<p align="center">
  <a href="https://dawak.fkdc60.workers.dev/"><img src="docs/desktop.jpg" alt="Dawak on desktop" width="640"></a>
  &nbsp;&nbsp;
  <a href="https://dawak.fkdc60.workers.dev/"><img src="docs/mobile.png" alt="Dawak on mobile" width="188"></a>
</p>

<p align="center">
  <img src="assets/header.svg" alt="Dawak — medicine prices and cheaper alternatives for Egypt" width="100%" />
</p>

# دواك · Dawak

Arabic-first web app that looks up an Egyptian medicine, shows its price, lists the **cheaper alternatives with the same active ingredient and the same strength**, and prints drug information with a source next to it.

**Live:** https://dawak.fkdc60.workers.dev

---

## What it does

- Search by trade name, Arabic or English.
- For each medicine: price, active ingredient, strength, dosage form, manufacturer.
- Cheaper alternatives with the same active ingredient and strength, sorted by price per unit (per tablet/suppository), not by box price, so a 20-tablet box and a 24-tablet box are compared fairly.
- A "before you swap" block on every medicine page: dosage form, strength, route, release (immediate or extended), pack size and the usual dose, side by side with the cheapest alternative, plus a plain line that the swap decision belongs to the pharmacist.
- Drug information (use, usual dose, key warnings), each block carrying the page it was read from.
- A standing notice that this is not medical advice.

## Where the data comes from

| Data | Source | Notes |
| --- | --- | --- |
| Price, active ingredient, strength, company, category | [egyptdwa.com](https://egyptdwa.com) drug pages | Read live per request. Every price is shown with the **last-checked date published on that page**. If a page has no price, the app says the price is unconfirmed instead of showing a number. Two dates sit under every price: the date the source last checked it, and the date we read the page. A published price is never presented as confirmed at the moment you look. |
| Cheaper alternatives | egyptdwa.com ingredient pages | Grouped by active ingredient and strength. |
| Ingredient summary | egyptdwa.com ingredient page | Shown when we have no reviewed dose/warning text. |
| Use, dose, warnings | NHS medicines pages (linked per molecule) | Covered today: paracetamol, amoxicillin, azithromycin, cetirizine, metformin. Other medicines deliberately show "not verified yet" instead of guessed text. |

Egypt's Drug Authority (EDA) does not publish price numbers on its public drug search — it exposes registration data and a price status, not a figure. That is why prices here are read from a price tracker that states when it last checked each price, and why the check date is printed on every screen.

## Architecture

```
public/            static front-end (Arabic RTL, mobile first)
  index.html
  styles.css
  app.js
src/
  worker.js        router: static assets + JSON API
  egyptdwa.js      live page reader (search, drug, ingredient groups)
  info.js          reviewed ingredient summaries with sources
  swap.js          "before you swap" comparison (form, route, release, pack)
  util.js          text, price, strength and pack helpers
  assets.js        generated: front-end inlined for the worker
scripts/
  build.mjs        builds dist/
  deploy.sh        deploys dist/ to Cloudflare Workers
assets/header.svg  animated banner
```

## Design

The interface is built from [`style.json`](style.json): paper background, deep green for the price, one lime accent, flat surfaces, no glow. The price is the largest element on every screen. Three references set the direction: Wise (the number is the hero), Capsule (calm flat colour blocks), Careem in Arabic (RTL mobile rhythm).

### API

| Endpoint | Returns |
| --- | --- |
| `GET /api/search?q=panadol` | matching medicines with price and ingredient |
| `GET /api/drug?id=24474` | one medicine, its alternatives, reviewed info and source links |
| `GET /api/health` | service status |

## Run and deploy

```bash
node scripts/build.mjs          # build dist/
CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... ./scripts/deploy.sh dawak
```

No build step is needed to read the code; the worker modules are plain ES modules.

## Limits worth knowing

- Prices change. A price is only as fresh as the date printed under it.
- The price source is a third-party tracker, not the manufacturer or the pharmacy counter.
- Reviewed dose/warning text covers five molecules so far. Everything else points to the pharmacist and the leaflet inside the box.
- Same active ingredient and same strength do not make two products interchangeable. Form, dose, route and release change how a medicine is used, so the app shows them side by side instead of implying a swap. A same-form product whose release is not stated is kept out of the matching group and gets no saving figure.
- Alternatives are alternatives, not recommendations. Switching a medicine is a doctor's or pharmacist's call.
- The source sometimes lists the same product twice, under two spellings and sometimes at two prices. The app shows one record for the medicine you opened and names the other record's price and check date on the page, instead of counting it as a cheaper alternative.
- What it does not cover: interactions with your other medicines, contraindications for your condition, and dosing for children, pregnancy, breastfeeding, kidney or liver problems. Those need the leaflet, the pharmacist or the doctor.

## Disclaimer

Dawak is a price comparison and general-information tool. It is not medical advice, not a diagnosis, and not a substitute for a doctor, a pharmacist or the leaflet inside the box. It does not check whether a medicine is safe alongside the other medicines you take.

---

<div dir="rtl">

# دواك

موقع عربي بيدوّر على الدوا في مصر، ويوريك سعره، و**أرخص بديل بنفس المادة الفعالة ونفس التركيز**، ومعاه معلومات الدواء بمصدرها.

**الموقع:** https://dawak.fkdc60.workers.dev

## بيعمل إيه

- بحث بالاسم التجاري بالعربي أو الإنجليزي.
- لكل دوا: السعر، المادة الفعالة، التركيز، الشكل، الشركة المصنّعة.
- أرخص بدائل بنفس المادة والتركيز، مرتبة بسعر الوحدة (القرص) مش سعر العلبة، عشان المقارنة تبقى عادلة.
- بلوك «قبل ما تبدّل» في كل صفحة: الشكل الدوائي، التركيز، طريقة الإعطاء، الإطلاق (فوري/ممتد)، حجم العلبة والجرعة، جنب أرخص بديل، وسطر واضح إن قرار التبديل للصيدلي مش للأداة.
- معلومات الدواء: الاستخدام، الجرعة المعتادة، أهم التحذيرات، وكل جزء معاه صفحة مصدره.
- تنبيه ثابت إن ده مش استشارة طبية.

## البيانات جاية منين

| البيانات | المصدر | ملاحظات |
| --- | --- | --- |
| السعر، المادة الفعالة، التركيز، الشركة، التصنيف | صفحات الأدوية على [إيجيبت دواء](https://egyptdwa.com) | بتتقرا لايف مع كل طلب، وكل سعر معاه **تاريخ آخر تحقق** منشور على نفس الصفحة. لو الصفحة مفيهاش سعر، الموقع بيقول إن السعر غير مؤكد بدل ما يحط رقم. وتحت كل سعر تاريخين: تاريخ آخر تحقق عند المصدر، والتاريخ اللي إحنا قرينا فيه الصفحة. السعر المنشور مش بيتعرض كأنه مؤكد لحظة العرض. |
| البدائل الأرخص | صفحات المواد الفعالة عند نفس المصدر | مجمّعة بالمادة الفعالة والتركيز. |
| ملخص المادة الفعالة | صفحة المادة عند نفس المصدر | بيظهر لما ميكونش عندنا نص جرعة/تحذيرات مراجع. |
| الاستخدام، الجرعة، التحذيرات | صفحات أدوية NHS (لينك لكل مادة) | متاح دلوقتي لـ: باراسيتامول، أموكسيسيلين، أزيثرومايسين، سيتيريزين، ميتفورمين. أي دوا تاني بنقول صراحة إننا لسه ما تحققناش منه بدل ما نألّف. |

هيئة الدواء المصرية مش بتنشر أرقام أسعار على بحثها العام — بتعرض بيانات التسجيل وحالة السعر، مش رقم. عشان كده الأسعار هنا متقراة من متتبّع أسعار بيقول آخر مرة تحقق فيها من كل سعر، وتاريخ التحقق مطبوع في كل شاشة.

## التصميم

الواجهة مبنية من [`style.json`](style.json): ورق فاتح، أخضر غامق للسعر، لمسة ليمون واحدة، أسطح مسطّحة بدون جلو. السعر هو أكبر عنصر في كل شاشة. الاتجاه جاي من تلات مراجع: Wise (الرقم هو البطل)، Capsule (بلوكات لون مسطحة وهادية)، وكريم بالعربي (إيقاع الموبايل في RTL).

## التشغيل والنشر

```bash
node scripts/build.mjs
CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... ./scripts/deploy.sh dawak
```

## حدود لازم تعرفها

- الأسعار بتتغيّر، والسعر قديم بقدر تاريخ آخر تحقق المكتوب تحته.
- مصدر السعر متتبّع أسعار طرف تالت، مش المصنّع ولا الصيدلية.
- نصوص الجرعة والتحذيرات المراجعة بتغطي خمس مواد لحد دلوقتي، والباقي بيحوّلك للصيدلي وللنشرة اللي جوه العلبة.
- نفس المادة ونفس التركيز مش معناهم إن الدواين بديلين لبعض. الشكل والجرعة وطريقة الإعطاء والإطلاق بيغيّروا الاستخدام، والموقع بيعرضهم جنب بعض بدل ما يوحي بتبديل. والدوا اللي شكله زي بعض بس إطلاقه مش مذكور بيتحط في مجموعة لوحده من غير نسبة توفير.
- البديل بديل، مش توصية. تغيير أي دوا قرار الدكتور أو الصيدلي.
- المصدر ساعات بيسجّل نفس المنتج مرتين، باسمين مختلفين وأحيانًا بسعرين مختلفين. الموقع بيعرض سجل واحد للدوا اللي فتحته، وبيذكر سعر السجل التاني وتاريخ تحققه جوه الصفحة، بدل ما يحسبه بديل أرخص.
- اللي مش مغطى: التعارضات مع الأدوية التانية اللي بتاخدها، والممنوعات لحالتك، وجرعات الأطفال والحمل والرضاعة والكلى والكبد. الحاجات دي محتاجة النشرة أو الصيدلي أو الدكتور.

## تنبيه

دواك أداة مقارنة أسعار ومعلومات عامة. مش استشارة طبية، ومش تشخيص، ومش بديل عن الدكتور أو الصيدلي أو النشرة اللي جوه العلبة. ومش بيفحص إذا كان الدوا متعارض مع أدوية تانية بتاخدها.

</div>
