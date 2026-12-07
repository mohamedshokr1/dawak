const app = document.getElementById('app');
const cache = new Map();
const BUILD = 'v12';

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
      <div class="claim"><span class="n">١</span><span><b>السعر بتاريخه</b><span>كل سعر معاه يوم آخر تحقق من صفحة المصدر. لو مفيش سعر معلن، بنقول كده ومش بنخمّن.</span></span></div>
      <div class="claim"><span class="n">٢</span><span><b>بديل بنفس التركيز</b><span>بنطابق المادة الفعالة والتركيز والشكل، ونقارن سعر الوحدة مش سعر العلبة.</span></span></div>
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
            </span>
            <span class="side">
              <span class="price">${item.price !== null ? `${money(item.price)}<small>ج.م</small>` : '—'}</span>
            </span>
          </a>`
        )
        .join('')}</div>`;
    })
    .catch((error) => {
      document.getElementById('results').innerHTML = errorBlock(error);
    });
}

function altRow(item, currentUnitPrice) {
  let saving = null;
  if (item.sameForm && currentUnitPrice && item.unitPrice) saving = Math.round((1 - item.unitPrice / currentUnitPrice) * 100);
  const isBest = saving !== null && saving > 0;
  return `<a class="row${isBest ? ' best' : ''}" href="#/d/${esc(item.id)}">
    <span class="body">
      <span class="name">${esc(item.name)}</span>
      <span class="sub">${esc([item.company, item.form].filter(Boolean).join(' · ') || unitLabel(item) || '')}</span>
    </span>
    <span class="side">
      <span class="price">${item.price !== null ? `${money(item.price)}<small>ج.م</small>` : '—'}</span>
      ${saving !== null && saving > 0 ? `<span class="badge">توفير ${saving}%</span>` : ''}
    </span>
  </a>`;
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
      const alternatives = (data.alternatives && data.alternatives.items) || [];
      const info = data.info;
      const summary = data.ingredientSummary;
      const currentUnit = data.currentUnitPrice;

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
              <div class="label">سعر العلبة</div>
              <div class="amount">${money(drug.price)}<small>ج.م</small></div>
              <div class="stamp">
                ${drug.priceCheckedAt ? `آخر تحقق من المصدر: <b>${esc(drug.priceCheckedAt)}</b>` : 'المصدر مش معلن تاريخ تحقق'}
                ${data.currentPackLabel ? `<br />${esc(data.currentPackLabel)}${currentUnit ? ` · ${money(currentUnit)} ج.م للوحدة` : ''}` : ''}
              </div>
            </div>`
          : `<div class="price-card missing">
              <div class="label">السعر</div>
              <div class="amount">السعر غير مؤكد</div>
              <div class="stamp">صفحة المصدر مش منشورة فيها سعر للدوا ده. مش بنكتب رقم من عندنا.</div>
            </div>`;

      const saveCard =
        data.saving !== null && data.saving > 0 && data.cheapest
          ? `<a class="save-card" href="#/d/${esc(data.cheapest.id)}">
              <span class="txt">
                <b>أرخص بديل: ${esc(data.cheapest.name)}</b>
                <span>${data.cheapest.price !== null ? `${money(data.cheapest.price)} ج.م للعلبة` : ''} — نفس المادة والتركيز</span>
              </span>
              <span class="pct"><b>${data.saving}%</b><small>توفير</small></span>
            </a>`
          : '';

      const sameForm = alternatives.filter((item) => item.sameForm);
      const otherForm = alternatives.filter((item) => !item.sameForm);
      const altList = alternatives.length
        ? `${sameForm.length ? `<div class="stitle"><h2>بدائل بنفس المادة والتركيز</h2><small>${sameForm.length} دوا</small></div>
           <div class="list">${sameForm.map((item) => altRow(item, currentUnit)).join('')}</div>` : ''}
           ${otherForm.length ? `<div class="stitle"><h2>نفس المادة بشكل تاني</h2><small>${otherForm.length} دوا</small></div>
           <div class="list">${otherForm.map((item) => altRow(item, null)).join('')}</div>
           <p class="small muted" style="margin:10px 2px 0;line-height:1.8">دي أشكال مختلفة (لبوس/كبسولات/شراب)، مش بديل مباشر عن الشكل اللي بتاخده، فمفيش نسبة توفير هنا. اسأل الصيدلي قبل أي تبديل.</p>` : ''}
           <p class="small muted" style="margin:10px 2px 0;line-height:1.8">الترتيب بأرخص سعر للوحدة (القرص/اللبوس) عشان المقارنة تبقى عادلة مهما كان حجم العلبة. ${SOURCE_LINK('مصدر البدائل', data.alternatives.source && data.alternatives.source.url)}</p>`
        : `<div class="stitle"><h2>بدائل بنفس المادة والتركيز</h2></div>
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
        ${altList}
        ${infoBlock}
        <div class="warn">دواك مش استشارة طبية. المعلومات للتوعية بس، والسعر ممكن يتغيّر في أي وقت. اسأل الدكتور أو الصيدلي قبل ما تبدأ أو تبدّل أي دوا.</div>
        ${facts}
        <p class="small muted" style="margin:14px 2px 0;line-height:1.8">الأسعار والبيانات مقروءة دلوقتي من ${esc((data.priceSource && data.priceSource.name) || 'المصدر')} — تاريخ آخر تحقق للسعر عند المصدر: ${esc(drug.priceCheckedAt || 'غير معلن')}.</p>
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
        <h3>لو السعر مش مؤكد</h3>
        <p>لو الصفحة مش منشورة فيها سعر، بنكتب «السعر غير مؤكد» بدل ما نخمّن رقم.</p>
      </div>
      <div class="card info-card">
        <h3>البدائل</h3>
        <p>البدائل من نفس المصدر، مطابقة في المادة الفعالة والتركيز، ومرتّبة بأرخص سعر للوحدة مش بسعر العلبة، عشان المقارنة تبقى عادلة.</p>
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
