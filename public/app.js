const app = document.getElementById('app');
const cache = new Map();
const BUILD = 'v14';

const esc = (value) =>
  String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const money = (value) => {
  if (value === null || value === undefined) return '';
  return Number(value).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
};

const UNIT_AR = {
  tab: 'قرص', tabs: 'قرص', tablet: 'قرص', tablets: 'قرص',
  cap: 'كبسولة', caps: 'كبسولة', capsule: 'كبسولة', capsules: 'كبسولة',
  supp: 'لبوس', supps: 'لبوس', amp: 'أمبول', amps: 'أمبول',
  sachet: 'كيس', sachets: 'كيس', vial: 'فيال', vials: 'فيال',
};

const unitLabel = (item) => {
  if (!item) return '';
  const raw = item.unitLabel || '';
  const match = raw.match(/^(\d+)\s*([A-Za-z]+)$/);
  if (match && UNIT_AR[match[2].toLowerCase()]) return `${match[1]} ${UNIT_AR[match[2].toLowerCase()]}`;
  return raw;
};

const SOURCE_LINK = (label, url) =>
  url ? `<a class="src" href="${esc(url)}" target="_blank" rel="noopener">${esc(label)} ↗</a>` : '';

// A price is only ever "published on <source date>", never "confirmed today".
const checkedLine = (item) =>
  item && item.checkedAt ? `<span class="checked">آخر تحقق من السعر: ${esc(item.checkedAt)}</span>` : '';

const flagTone = (tone) => (tone === 'ok' || tone === 'recent' ? tone : tone === 'unknown' ? 'unknown' : 'old');

const ARROW = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 18l-6-6 6-6"/></svg>`;

async function getJson(path) {
  if (cache.has(path)) return cache.get(path);
  const url = path + (path.includes('?') ? '&' : '?') + 'v=' + BUILD;
  const res = await fetch(url, { headers: { accept: 'application/json' } });
  let payload = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }
  if (!res.ok) {
    const error = new Error((payload && payload.error) || `http_${res.status}`);
    error.status = res.status;
    throw error;
  }
  cache.set(path, payload);
  return payload;
}

function skeletons(count = 4) {
  return `<div>${Array.from({ length: count }, () => '<div class="sk"></div>').join('')}</div>`;
}

function errorBlock(error) {
  if (error && error.message === 'not_found') {
    return `<div class="empty">
      <b>الدوا ده مش موجود عند المصدر</b>
      <p>ممكن الاسم مكتوب بشكل مختلف، أو الدوا مش مسجّل. جرّب تكتبه زي ما هو على العلبة.</p>
      <a class="chip" href="#/">رجوع للبحث</a>
    </div>`;
  }
  const offline = error && (error.status === 502 || error.name === 'TypeError');
  return `<div class="empty">
    <b>${offline ? 'مصدر الأسعار مش رادّ دلوقتي' : 'حصلت مشكلة'}</b>
    <p>${offline ? 'الصفحة اللي بنقرا منها الأسعار مش متاحة للحظة. جرّب تاني بعد شوية — مش بنعرض سعر من عندنا لو المصدر مش رادّ.' : 'جرّب تحدّث الصفحة أو ترجع للبحث.'}</p>
    <a class="chip" href="#/">رجوع للبحث</a>
  </div>`;
}

function notFound(query) {
  return `<div class="empty">
    <b>مفيش نتايج لـ «${esc(query)}»</b>
    <p>جرّب الاسم التجاري زي ما هو على العلبة، بالعربي أو بالإنجليزي. لو الدوا جديد أو مش متسجّل، ممكن ميكونش موجود عند المصدر.</p>
  </div>`;
}

function searchBar(value = '', compact = false) {
  return `<form class="searchbar${compact ? ' compact' : ''}" id="search-form" role="search">
    <input id="q" name="q" type="search" inputmode="search" autocomplete="off" enterkeyhint="search"
      placeholder="اسم الدواء… مثال: panadol" value="${esc(value)}" aria-label="اسم الدواء" />
    <button type="submit">ابحث ${ARROW}</button>
  </form>`;
}

function wireSearch() {
  const form = document.getElementById('search-form');
  if (!form) return;
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const value = document.getElementById('q').value.trim();
    if (value.length < 2) return;
    location.hash = `#/s/${encodeURIComponent(value)}`;
  });
}

function renderHome() {
  app.innerHTML = `
    <section class="hero fade">
      <span class="eyebrow">أسعار الأدوية في مصر</span>
      <h1>اعرف سعر الدوا،<br />ولاقي <span class="hl">بديله الأرخص</span>.</h1>
      <p>اكتب اسم الدواء وتشوف سعره، بتاريخ آخر تحقق من المصدر، وأرخص بديل بنفس المادة الفعالة ونفس التركيز.</p>
    </section>
    ${searchBar()}
    <div class="chips">
      ${['panadol', 'أوجمنتين', 'كونجستال', 'فولتارين', 'زيرتك'].map((item) => `<a class="chip" href="#/s/${encodeURIComponent(item)}">${esc(item)}</a>`).join('')}
    </div>

    <div class="claims">
      <div class="claim"><span class="n">١</span><span><b>سعر منشور، مش سعر مؤكد</b><span>تحت كل سعر مكتوب تاريخ آخر تحقق عند المصدر، والتاريخ اللي قرينا فيه الصفحة. لو مفيش سعر معلن، بنقول كده ومش بنخمّن.</span></span></div>
      <div class="claim"><span class="n">٢</span><span><b>بديل مشابه، مش تبديل</b><span>بنطابق المادة والتركيز والشكل والإطلاق، وبنعرض الفرق في الجرعة وطريقة الإعطاء. قرار التبديل للصيدلي.</span></span></div>
      <div class="claim"><span class="n">٣</span><span><b>معلومات بمصدرها</b><span>الاستخدام والجرعة والتحذيرات من صفحات موثوقة، وكل واحدة معاها لينك مصدرها.</span></span></div>
    </div>

    <div class="note">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 8v5M12 17h.01" /><circle cx="12" cy="12" r="9" /></svg>
      <span>دواك مش استشارة طبية. قبل ما تبدّل دوا، اسأل الدكتور أو الصيدلي.</span>
    </div>
  `;
  wireSearch();
}

function renderSearch(query) {
  app.innerHTML = `
    <div class="fade">
      ${searchBar(query, true)}
      <div class="stitle"><h2>نتايج البحث</h2><small id="count"></small></div>
      <div id="results">${skeletons(5)}</div>
    </div>
  `;
  wireSearch();

  getJson(`/api/search?q=${encodeURIComponent(query)}`)
    .then((data) => {
      const items = data.items || [];
      const count = document.getElementById('count');
      if (count) count.textContent = items.length ? `${items.length} نتيجة` : '';
      const results = document.getElementById('results');
      if (!items.length) {
        results.innerHTML = notFound(query);
        return;
      }
      results.innerHTML = `<div class="list">${items
        .map(
          (item) => `<a class="row" href="#/d/${esc(item.id)}">
            <span class="body">
              <span class="name">${esc(item.name)}</span>
              <span class="sub">${esc([item.ingredient, item.company].filter(Boolean).join(' · ') || item.category || '')}</span>
              ${checkedLine(item)}
            </span>
            <span class="side">
              <span class="price">${item.price !== null ? `${money(item.price)}<small>ج.م</small>` : '<span class="nop">غير مؤكد</span>'}</span>
            </span>
          </a>`
        )
        .join('')}</div>
        <p class="small muted listnote">الأسعار دي منشورة عند المصدر، وتحت كل سعر تاريخ آخر تحقق من صفحة الدوا نفسه — مفيش سعر هنا مؤكد لحظة العرض.</p>`;
    })
    .catch((error) => {
      document.getElementById('results').innerHTML = errorBlock(error);
    });
}

function altRow(item, currentUnitPrice, showSaving = true) {
  let saving = null;
  if (showSaving && item.sameForm && currentUnitPrice && item.unitPrice) saving = Math.round((1 - item.unitPrice / currentUnitPrice) * 100);
  const isBest = saving !== null && saving > 0;
  return `<a class="row${isBest ? ' best' : ''}" href="#/d/${esc(item.id)}">
    <span class="body">
      <span class="name">${esc(item.name)}</span>
      <span class="sub">${esc([item.company, item.form, item.release].filter(Boolean).join(' · ') || unitLabel(item) || '')}</span>
      ${checkedLine(item)}
    </span>
    <span class="side">
      <span class="price">${item.price !== null ? `${money(item.price)}<small>ج.م</small>` : '<span class="nop">غير مؤكد</span>'}</span>
      ${saving !== null && saving > 0 ? `<span class="badge">توفير ${saving}%</span>` : ''}
    </span>
  </a>`;
}

// The comparison shown before anyone treats two products as interchangeable.
function swapBlock(swap, combination) {
  if (!swap || !swap.rows || !swap.rows.length) return '';
  const altName = swap.alternative ? 'البديل الأرخص' : 'مفيش بديل';
  const rows = swap.rows
    .map(
      (row) => `<div class="srow${row.diff ? ' diff' : ''}">
        <span class="swk">${esc(row.label)}</span>
        <span class="sa">${esc(row.a)}</span>
        <span class="sb">${esc(row.b)}</span>
      </div>`
    )
    .join('');
  const flag = swap.alternative
    ? swap.differences.length
      ? `<p class="swap-flag">فيه فرق بينهم في: ${swap.differences.map((item) => esc(item)).join('، ')}.</p>`
      : `<p class="swap-flag">البيانات المنشورة متطابقة، وده مش معناه إن التبديل آمن — راجع الصيدلي.</p>`
    : `<p class="swap-flag">مفيش بديل بنفس الشكل والتركيز والإطلاق عند المصدر، فمفيش مقارنة تبديل هنا.</p>`;
  const dose = swap.dose
    ? `<div class="swap-dose"><h3>الجرعة المعتادة من المصدر</h3><p>${esc(swap.dose.text)}</p>${SOURCE_LINK(swap.dose.source.label, swap.dose.source.url)}</div>`
    : `<div class="swap-dose"><h3>الجرعة المعتادة</h3><p class="muted">الجرعة للدوا ده مش متحققة عندنا لسه، فمش بنكتبها من دماغنا. الجرعة الصح في النشرة اللي جوه العلبة وعند الصيدلي.</p></div>`;
  return `<div class="stitle"><h2>قبل ما تبدّل</h2><small>الفرق بين الدوا ده والبديل</small></div>
    <div class="card swap-card">
      <div class="shead"><span class="swk">الخاصية</span><span class="sa">الدوا ده</span><span class="sb">${esc(altName)}</span></div>
      ${rows}
      ${flag}
      ${combination ? `<p class="swap-flag">الدوا ده فيه أكتر من مادة فعالة. المصدر بيجمّع الأدوية بالتركيز الأساسي، فاتأكد إن البديل فيه نفس المواد بنفس التركيز — الصيدلي هو اللي يحدد.</p>` : ''}
      ${dose}
      <p class="swap-note">نفس المادة الفعالة ونفس التركيز مش معناهم إن الدواين بديلين لبعض. الفرق في الشكل والجرعة وطريقة الإعطاء والإطلاق بيغيّر الاستخدام، وقرار الاستبدال يرجع للصيدلي مش للأداة.</p>
    </div>`;
}

function renderDetail(id) {
  app.innerHTML = `
    <div class="fade">
      <a class="back" href="#/">← رجوع للبحث</a>
      <div id="detail">${skeletons(3)}</div>
    </div>
  `;

  getJson(`/api/drug?id=${encodeURIComponent(id)}`)
    .then((data) => {
      const drug = data.drug || {};
      const groups = data.alternatives || {};
      const comparable = groups.comparable || [];
      const releaseMismatch = groups.releaseMismatch || [];
      const releaseUnclear = groups.releaseUnclear || [];
      const otherForm = groups.otherForm || [];
      const dupes = groups.duplicates || [];
      const alternativesTotal = groups.total || 0;
      const info = data.info;
      const summary = data.ingredientSummary;
      const currentUnit = data.currentUnitPrice;
      const fresh = data.freshness || {};

      const head = `
        <section class="dhead">
          <h1>${esc(drug.name)}</h1>
          ${drug.nameEn && drug.nameEn !== drug.name ? `<div class="en">${esc(drug.nameEn)}</div>` : ''}
          <div class="tags">
            ${drug.form ? `<span class="tag">${esc(drug.form)}</span>` : ''}
            ${drug.strength ? `<span class="tag">${esc(drug.strength)}</span>` : ''}
            ${drug.category ? `<span class="tag">${esc(drug.category)}</span>` : ''}
            ${drug.company ? `<span class="tag">${esc(drug.company)}</span>` : ''}
          </div>
        </section>`;

      const priceCard =
        drug.price !== null
          ? `<div class="price-card">
              <div class="label">سعر العلبة · منشور عند المصدر</div>
              <div class="amount">${money(drug.price)}<small>ج.م</small></div>
              <div class="stamp">
                <span class="pflag ${flagTone(fresh.tone)}">${esc(fresh.label || '')}</span>
                <div class="plines">
                  <div>تاريخ السعر عند المصدر: <b>${esc(drug.priceCheckedAt || 'غير معلن')}</b></div>
                  <div>إحنا قرينا الصفحة النهاردة: <b>${esc(data.readAt || '')}</b></div>
                  <div class="pnote">ده سعر منشور بتاريخه، مش سعر مؤكد لحظة العرض.</div>
                  ${data.currentPackLabel ? `<div>${esc(data.currentPackLabel)}${currentUnit ? ` · ${money(currentUnit)} ج.م للوحدة` : ''}</div>` : ''}
                </div>
              </div>
            </div>`
          : `<div class="price-card missing">
              <div class="label">السعر · منشور عند المصدر</div>
              <div class="amount">السعر غير مؤكد</div>
              <div class="stamp">صفحة المصدر مش منشورة فيها سعر للدوا ده، فمش بنكتب رقم من عندنا ومش بنقول إن السعر مؤكد.</div>
            </div>`;

      const saveCard =
        data.saving !== null && data.saving > 0 && data.cheapest
          ? `<a class="save-card" href="#/d/${esc(data.cheapest.id)}">
              <span class="txt">
                <b>أرخص بديل: ${esc(data.cheapest.name)}</b>
                <span>${data.cheapest.price !== null ? `${money(data.cheapest.price)} ج.م للعلبة` : ''}${data.cheapest.checkedAt ? ` · آخر تحقق ${esc(data.cheapest.checkedAt)}` : ''}</span>
                <span>نفس المادة والتركيز والشكل — شوف الفروق تحت قبل أي تبديل</span>
              </span>
              <span class="pct"><b>${data.saving}%</b><small>توفير</small></span>
            </a>`
          : '';

      const altList = alternativesTotal
        ? `${comparable.length ? `<div class="stitle"><h2>بدائل مطابقة</h2><small>نفس المادة والتركيز والشكل</small></div>
           <div class="list">${comparable.map((item) => altRow(item, currentUnit)).join('')}</div>` : ''}
           ${releaseMismatch.length ? `<div class="stitle"><h2>نفس الشكل، إطلاق مختلف</h2><small>${releaseMismatch.length} دوا</small></div>
           <div class="list">${releaseMismatch.map((item) => altRow(item, null, false)).join('')}</div>
           <p class="small muted listnote">الشكل والتركيز واحد، بس الإطلاق مختلف (ممتد/فوري). دي مش بديل مباشر: الممتد بيتاخد بجرعات ومواعيد مختلفة، فمفيش نسبة توفير هنا.</p>` : ''}
           ${releaseUnclear.length ? `<div class="stitle"><h2>نفس الشكل، الإطلاق مش مؤكد</h2><small>${releaseUnclear.length} دوا</small></div>
           <div class="list">${releaseUnclear.map((item) => altRow(item, null, false)).join('')}</div>
           <p class="small muted listnote">الإطلاق (فوري/ممتد) مش مذكور أو مش متأكد إنه زي الدوا ده، فمش بنعتبره بديل مطابق ومش بنحسب له توفير. اتأكد من الصيدلي.</p>` : ''}
           ${otherForm.length ? `<div class="stitle"><h2>نفس المادة بشكل تاني</h2><small>${otherForm.length} دوا</small></div>
           <div class="list">${otherForm.map((item) => altRow(item, null, false)).join('')}</div>
           <p class="small muted listnote">دي أشكال مختلفة (لبوس/كبسولات/شراب)، مش بديل مباشر عن الشكل اللي بتاخده، فمفيش نسبة توفير هنا.</p>` : ''}
           ${!comparable.length ? `<p class="small muted listnote">مفيش بديل مطابق تمامًا (نفس المادة والتركيز والشكل والإطلاق) عند المصدر.</p>` : ''}
           <p class="small muted listnote">الترتيب بأرخص سعر للوحدة (القرص/اللبوس) عشان المقارنة تبقى عادلة مهما كان حجم العلبة. وتحت كل سعر تاريخ آخر تحقق من صفحة الدوا نفسه. ${SOURCE_LINK('مصدر البدائل', groups.source && groups.source.url)}</p>`
        : `<div class="stitle"><h2>بدائل</h2></div>
           <div class="empty"><b>مفيش بدائل مسجّلة بنفس التركيز</b><p>المصدر مفيهوش دوا تاني بنفس المادة الفعالة والتركيز ده. اسأل الصيدلي عن بديل مناسب.</p></div>`;

      const infoBlock = info
        ? `<div class="stitle"><h2>معلومات الدواء</h2><small>مراجعة ${esc(info.checkedOn)}</small></div>
           <div class="info-grid">
             <div class="card info-card"><h3>بيتستخدم في إيه</h3><p>${esc(info.use)}</p></div>
             <div class="card info-card"><h3>الجرعة المعتادة</h3><p>${esc(info.dose)}</p></div>
             <div class="card info-card"><h3>أهم التحذيرات</h3><ul>${info.warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>
               ${SOURCE_LINK(info.source.label, info.source.url)}
             </div>
           </div>`
        : `<div class="stitle"><h2>معلومات الدواء</h2></div>
           ${summary && summary.intro ? `<div class="card info-card"><h3>المادة الفعالة: ${esc(drug.ingredient)}</h3><p>${esc(summary.intro)}</p>${SOURCE_LINK('صفحة المادة الفعالة', summary.sourceUrl)}</div>` : ''}
           <div class="warn" style="margin-top:10px">الجرعة والتحذيرات للدوا ده مش متحققة عندنا لسه، فمش بنكتبها من دماغنا. اسأل الصيدلي أو الدكتور، واقرا النشرة اللي جوه العلبة.</div>`;

      const facts = `
        <div class="stitle"><h2>بيانات الدوا</h2></div>
        <div class="card info-card">
          <dl class="kv">
            ${drug.ingredient ? `<dt>المادة الفعالة</dt><dd>${esc(drug.ingredient)} ${esc(drug.strength || '')}</dd>` : ''}
            ${drug.form ? `<dt>الشكل</dt><dd>${esc(drug.form)}</dd>` : ''}
            ${data.swap && data.swap.current && data.swap.current.route ? `<dt>طريقة الإعطاء</dt><dd>${esc(data.swap.current.route)} <span class="muted">(مستنتج من الشكل)</span></dd>` : ''}
            ${data.swap && data.swap.current && data.swap.current.release ? `<dt>الإطلاق</dt><dd>${esc(data.swap.current.release)}</dd>` : ''}
            ${drug.company ? `<dt>الشركة</dt><dd>${esc(drug.company)}</dd>` : ''}
            ${drug.scientific ? `<dt>الاسم العلمي</dt><dd dir="ltr" style="text-align:start">${esc(drug.scientific)}</dd>` : ''}
            ${drug.dataUpdatedAt ? `<dt>آخر تحديث للبيانات</dt><dd>${esc(drug.dataUpdatedAt)}</dd>` : ''}
            ${drug.priceCheckedAt ? `<dt>آخر تحقق من السعر</dt><dd>${esc(drug.priceCheckedAt)}</dd>` : ''}
          </dl>
          ${SOURCE_LINK('صفحة الدوا عند المصدر', drug.sourceUrl)}
        </div>`;

      document.getElementById('detail').innerHTML = `
        ${head}
        <div class="detail-top">
          ${priceCard}
          ${saveCard}
        </div>
        ${swapBlock(data.swap, data.combination)}
        ${dupes.length ? `<p class="small muted listnote">المصدر عنده سجل تاني لنفس المنتج بسعر مختلف: ${dupes.map((d) => `${d.price !== null ? `${money(d.price)} ج.م` : 'من غير سعر'}${d.checkedAt ? ` (آخر تحقق ${esc(d.checkedAt)})` : ''}`).join(' · ')}. بنعرض سجل واحد للدوا ومش بنعتبر السجل التاني بديل.</p>` : ''}
        ${altList}
        ${infoBlock}
        <div class="warn">دواك مش استشارة طبية. المعلومات للتوعية بس، والسعر ممكن يتغيّر في أي وقت. الموقع مش بيفحص تعارضات الدوا مع أدوية تانية، ولا جرعات الأطفال والحمل والكلى والكبد. اسأل الدكتور أو الصيدلي قبل ما تبدأ أو تبدّل أي دوا.</div>
        <p class="small muted reportlink">البيانات دي متقراة من صفحة المصدر، ولو فيها غلط (سعر، مادة فعالة، اسم) قولنا: <a href="${reportUrl(data.drug)}" target="_blank" rel="noopener">بلّغ عن غلط في البيانات</a>. اللينك بيفتح بلاغ على GitHub وفيه اسم الدوا والرابط جاهزين.</p>
        ${facts}
        <p class="small muted listnote" style="margin-top:14px">الأسعار والبيانات مقروءة دلوقتي من ${esc((data.priceSource && data.priceSource.name) || 'المصدر')} — تاريخ آخر تحقق للسعر عند المصدر: ${esc(drug.priceCheckedAt || 'غير معلن')}، وإحنا قريناها ${esc(data.readAt || '')}.</p>
      `;
      document.title = `${drug.name} — سعره وبدائله | دواك`;
    })
    .catch((error) => {
      document.getElementById('detail').innerHTML = errorBlock(error);
    });
}

function renderAbout() {
  app.innerHTML = `
    <div class="fade">
      <a class="back" href="#/">← رجوع</a>
      <div class="dhead"><h1>مصادرنا</h1></div>
      <div class="stitle"><h2>الأسعار</h2></div>
      <div class="card info-card">
        <h3>من فين السعر</h3>
        <p>هيئة الدواء المصرية مش بتنشر أرقام أسعار على موقعها؛ اللي بتعرضه بيانات التسجيل وحالة السعر. عشان كده الأسعار هنا متجمّعة من <a href="https://egyptdwa.com" target="_blank" rel="noopener" style="color:#0c5c46">إيجيبت دواء</a>، وكل سعر معاه تاريخ آخر تحقق من صفحة الدوا نفسها، وبيظهر تحت السعر في كل صفحة.</p>
      </div>
      <div class="card info-card">
        <h3>سعر منشور، مش سعر مؤكد النهاردة</h3>
        <p>تحت كل سعر بنكتب حاجتين مختلفتين: تاريخ آخر تحقق عند المصدر، والتاريخ اللي إحنا قرينا فيه الصفحة. لو تاريخ المصدر قديم، بنقول كده بصراحة جنب السعر. مفيش سعر هنا بيتعرض كأنه مؤكد لحظة العرض.</p>
      </div>
      <div class="card info-card">
        <h3>لو السعر مش مؤكد</h3>
        <p>لو الصفحة مش منشورة فيها سعر، بنكتب «السعر غير مؤكد» بدل ما نخمّن رقم.</p>
      </div>
      <div class="card info-card">
        <h3>البدائل مش تبديل</h3>
        <p>نفس المادة الفعالة ونفس التركيز لوحدهم مش معناهم إن الدواين بديلين لبعض. عشان كده كل صفحة فيها بلوك «قبل ما تبدّل» بيقارن الشكل الدوائي، والتركيز، وطريقة الإعطاء، والإطلاق (فوري/ممتد)، وحجم العلبة، والجرعة من المصدر. ونفس الشكل بإطلاق مختلف بنعرضه في مجموعة لوحده من غير نسبة توفير. قرار الاستبدال يرجع للصيدلي مش للأداة.</p>
      </div>
      <div class="card info-card">
        <h3>معلومات الدواء</h3>
        <p>الاستخدام من ملخص المادة الفعالة عند نفس المصدر. الجرعة والتحذيرات بس للمواد اللي راجعناها من صفحة موثوقة (NHS)، وكل واحدة معاها لينك مصدرها. أي دوا لسه مراجعناهوش، بنقول إننا مش متحققين منه بدل ما نألّف.</p>
      </div>
      <div class="warn">دواك مش بديل عن الدكتور أو الصيدلي، ومش بيقولك توقف دوا أو تبدّله.</div>
    </div>
  `;
  document.title = 'مصادرنا | دواك';
}

// The simplest report route that works without a server or a login: a GitHub
// issue form on the repo, pre-filled with the medicine and the page it came from.
function reportUrl(drug) {
  const name = (drug && drug.name) || '';
  const id = (drug && drug.id) || '';
  const title = `خطأ في بيانات: ${name} (${id})`;
  const body = `الدوا: ${name}\nالـid: ${id}\nالرابط: ${location.href}\n\nإيه الغلط؟\n`;
  return 'https://github.com/mohamedshokr1/dawak/issues/new?labels=data'
    + '&title=' + encodeURIComponent(title)
    + '&body=' + encodeURIComponent(body);
}

function route() {
  const hash = location.hash.replace(/^#/, '') || '/';
  const parts = hash.split('/').filter(Boolean);

  if (!parts.length) {
    document.title = 'دواك — اعرف سعر الدوا وبديله الأرخص';
    renderHome();
    return;
  }
  if (parts[0] === 's' && parts[1]) {
    const query = decodeURIComponent(parts.slice(1).join('/'));
    document.title = `${query} — نتايج البحث | دواك`;
    renderSearch(query);
    window.scrollTo({ top: 0 });
    return;
  }
  if (parts[0] === 'd' && parts[1]) {
    renderDetail(parts[1]);
    window.scrollTo({ top: 0 });
    return;
  }
  if (parts[0] === 'about') {
    renderAbout();
    return;
  }
  renderHome();
}

window.addEventListener('hashchange', route);
route();
