/* AqarMind AI - UI logic: i18n, theme, form, inference, explanations. */
(function () {
  'use strict';

  var LS_LANG = 'aqarmind_lang', LS_THEME = 'aqarmind_theme';
  var LANGS = ['ar', 'en', 'fr', 'de', 'es', 'tr'];
  var META = null, MODEL = null, SHAP = null;
  var lang = 'en';
  var lastResult = null;

  function t(key, vars) {
    var dict = (window.I18N[lang] || window.I18N.en);
    var s = dict[key];
    if (s === undefined) s = window.I18N.en[key];
    if (s === undefined) return key;
    if (vars) {
      Object.keys(vars).forEach(function (k) {
        s = s.replace(new RegExp('\\{' + k + '\\}', 'g'), vars[k]);
      });
    }
    return s;
  }

  function money(v) {
    if (v === null || v === undefined || isNaN(v)) return '—';
    return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Math.round(v)) + ' EGP';
  }

  function el(id) { return document.getElementById(id); }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    var btn = el('theme');
    var next = theme === 'dark' ? 'light' : 'dark';
    btn.textContent = next === 'light' ? t('theme.switch_to_light') : t('theme.switch_to_dark');
    btn.setAttribute('aria-pressed', theme === 'light' ? 'true' : 'false');
    btn.setAttribute('title', t('theme.switch_to_light') + ' / ' + t('theme.switch_to_dark'));
    btn.setAttribute('data-current', theme);
    try { localStorage.setItem(LS_THEME, theme); } catch (e) {}
  }

  function option(value, label) {
    var o = document.createElement('option');
    o.value = value;
    o.textContent = label;
    return o;
  }

  /* Short display labels for dataset values that are too long for a narrow
     select. The value sent to the model stays the exact dataset string. */
  var SHORT = {
    '6 October City': '6 October',
    'Mostakbal City - Future City': 'Mostakbal City',
    'Heliopolis - Masr El Gedila': 'Heliopolis',
    'North Coast Resorts': 'North Coast',
    'New Cairo City': 'New Cairo',
    'New Capital City': 'New Capital',
    'Al Ain Al Sokhna': 'Ain Sokhna',
    'Alexandria Compounds': 'Alex. Compounds',
    'Hadayek El Ahram': 'Hadayek Ahram',
    'Hay Masr El Kadima': 'Masr El Kadima',
    'Hay Awal El Montazah': 'Awal El Montazah',
    'Hay Than El Montazah': 'Than El Montazah',
    'Qesm Marsa Matrouh': 'Marsa Matrouh',
    'Qesm Borg El Arab': 'Borg El Arab',
    'Cairo Alexandria Desert Road': 'Cairo-Alex Road',
    '26Th Of July Corridor': '26 July Corridor'
  };

  /* Latin dataset labels inside an RTL page need a left-to-right mark, otherwise
     a label that starts with a digit ("6 October") is reordered on screen. */
  function ltrText(v) {
    return (document.documentElement.getAttribute('dir') === 'rtl') ? ('\u200E' + v) : v;
  }

  function fill(select, items, otherLabel) {
    var keep = select.value;
    select.innerHTML = '';
    items.forEach(function (it) {
      if (typeof it === 'string') select.appendChild(option(it, ltrText(SHORT[it] || it)));
      else select.appendChild(option(it[0], it[1]));
    });
    if (otherLabel) select.appendChild(option('__other__', ltrText(otherLabel)));
    if (keep) select.value = keep;
  }

  function cats(name, drop) {
    var list = (MODEL.cat_map[name] && MODEL.cat_map[name].cats) || [];
    return list.filter(function (c) { return (drop || []).indexOf(c) < 0 && c !== 'infrequent_sklearn'; });
  }

  function buildSelects() {
    var other = t('o.other');
    fill(el('governorate'), (META.governorates || []).slice(), other);
    fill(el('city'), cats('city'), other);
    fill(el('district'), (META.districts || []).slice(), other);
    fill(el('property_type'), cats('property_type'), other);
    fill(el('finishing'), cats('finishing'), other);
    fill(el('payment_method'), cats('payment_method'), null);
    fill(el('compound_group'), ['no_compound'].concat(cats('compound_group')), other);
  }

  function applyLang(next) {
    lang = LANGS.indexOf(next) >= 0 ? next : 'en';
    document.documentElement.setAttribute('lang', lang);
    document.documentElement.setAttribute('dir', (window.I18N[lang].dir === 'rtl') ? 'rtl' : 'ltr');
    try { localStorage.setItem(LS_LANG, lang); } catch (e) {}
    el('lang').value = lang;
    document.querySelectorAll('[data-i18n]').forEach(function (n) {
      n.textContent = t(n.getAttribute('data-i18n'));
    });
    document.title = t('app.title') + ' — ' + t('app.tag');
    applyTheme(document.documentElement.getAttribute('data-theme') || 'dark');
    if (MODEL) buildSelects();
    renderIntro();
    syncConditionalFields();
    if (lastResult) renderResult(lastResult);
  }

  function renderIntro() {
    if (!META) { el('intro').textContent = t('app.loading'); return; }
    var m = META.metrics;
    el('intro').textContent = t('app.tag') + ' · ' +
      t('note.parity', { version: META.version, rows: META.rows.toLocaleString('en-US') });
    el('footer').innerHTML =
      '<strong>' + t('note.what') + '</strong> ' +
      t('note.asking') + ' ' +
      t('note.metrics', {
        n: m.n.toLocaleString('en-US'), mae: money(m.mae_egp),
        r2: m.r2.toFixed(3), mape: m.mape_pct.toFixed(1)
      }) + ' ' +
      t('note.nofeatures');
  }

  function syncConditionalFields() {
    var inCompound = el('is_compound_unit').checked;
    el('compound_wrap').hidden = !inCompound;
    var inst = el('payment_method').value === 'Installments';
    el('installment_years').disabled = !inst;
    if (!inst) el('installment_years').value = '0';
  }

  function readForm() {
    var flags = ['maid_room', 'is_compound_unit', 'furnished', 'sea_view', 'has_pool', 'has_garden', 'has_elevator', 'ready_to_move'];
    var payload = {
      governorate: el('governorate').value,
      city: el('city').value,
      district: el('district').value,
      compound_group: el('is_compound_unit').checked ? el('compound_group').value : 'no_compound',
      property_type: el('property_type').value,
      finishing: el('finishing').value,
      payment_method: el('payment_method').value,
      area_sqm: Number(el('area').value),
      bedrooms: Number(el('bedrooms').value),
      bathrooms: Number(el('bathrooms').value),
      installment_years: el('payment_method').value === 'Installments' ? Number(el('installment_years').value || 0) : 0,
      listing_month: 9,
      listing_year: 2025
    };
    flags.forEach(function (f) { payload[f] = el(f).checked ? 1 : 0; });
    return payload;
  }

  /* Counterfactual "what moves this estimate": replace one input with a typical
     value and measure the change on the same model. Not SHAP; labelled as such. */
  function drivers(payload, x0, base) {
    var names = {
      area_sqm: 'f.area', bedrooms: 'f.bedrooms', bathrooms: 'f.bathrooms',
      installment_years: 'f.installment_years', maid_room: 'f.maid_room',
      is_compound_unit: 'f.is_compound', furnished: 'f.furnished', sea_view: 'f.sea_view',
      has_pool: 'f.has_pool', has_garden: 'f.has_garden', has_elevator: 'f.has_elevator',
      ready_to_move: 'f.ready_to_move', governorate: 'f.governorate', city: 'f.city',
      district: 'f.district', compound_group: 'f.compound', property_type: 'f.property_type',
      finishing: 'f.finishing', payment_method: 'f.payment_method'
    };
    var numIdx = {};
    MODEL.num_cols.forEach(function (c, i) { numIdx[c] = i; });
    var out = [];
    Object.keys(names).forEach(function (key) {
      var x = new Float64Array(x0);
      var touched = false;
      if (numIdx[key] !== undefined) {
        var ref = (key === 'installment_years') ? 0 : MODEL.medians[numIdx[key]];
        if (x[numIdx[key]] !== ref) { x[numIdx[key]] = ref; touched = true; }
      } else if (MODEL.cat_map[key]) {
        var block = MODEL.cat_map[key];
        var v = payload[key];
        var j = block.cats.indexOf(String(v));
        if (j >= 0 && x[block.base + j] === 1) { x[block.base + j] = 0; touched = true; }
      }
      if (!touched) return;
      var alt = Math.expm1(AqarMind.predictLog(MODEL, x));
      var delta = alt - base;
      if (Math.abs(delta) < 1) return;
      out.push({ key: key, label: t(names[key]), delta: delta, pct: (alt / base - 1) * 100 });
    });
    out.sort(function (a, b) { return Math.abs(b.delta) - Math.abs(a.delta); });
    return out.slice(0, 6);
  }

  function renderResult(r) {
    var status = r.status, st = t('res.status.' + status);
    var html = '';
    html += '<div class="kv"><span>' + t('res.title') + '</span><span class="pill ' + status + '">' + st + '</span></div>';
    html += '<div class="price">' + money(r.pred) + '</div>';
    html += '<div class="sub">' + t('res.interval') + '</div>';
    html += '<div class="bar"><i></i><b style="left:calc(' + r.marker + '% - 1.5px)"></b></div>';
    html += '<div class="axis"><span>' + money(r.lower) + '</span><span>' + money(r.upper) + '</span></div>';
    html += '<div class="sec"><div class="kv"><span>' + t('res.per_m2') + '</span><span>' + money(r.pred / r.area) + '</span></div>';
    html += '<div class="kv"><span>' + t('res.version') + '</span><span>' + META.version + '</span></div>';
    html += '<div class="kv"><span>' + t('res.date') + '</span><span>' + r.date + '</span></div>';
    html += '<div class="kv"><span>' + t('res.test_size') + '</span><span>' + META.metrics.n.toLocaleString('en-US') + '</span></div>';
    html += '<div class="kv"><span>' + t('res.test_mae') + '</span><span>' + money(META.metrics.mae_egp) + '</span></div>';
    html += '<div class="kv"><span>' + t('res.test_r2') + '</span><span>' + META.metrics.r2.toFixed(3) + '</span></div></div>';

    if (r.warn.length) {
      html += '<div class="sec"><h3>' + t('res.warn') + '</h3><ul>' +
        r.warn.map(function (w) { return '<li>' + w + '</li>'; }).join('') + '</ul></div>';
    }
    if (r.drv.length) {
      html += '<div class="sec"><h3>' + t('res.drivers') + '</h3>' +
        r.drv.map(function (d) {
          var cls = d.delta > 0 ? 'up' : 'down';
          var sign = d.delta > 0 ? '+' : '';
          return '<div class="drv"><span>' + d.label + '</span><b class="' + cls + '">' + sign + d.pct.toFixed(1) + ' %</b></div>';
        }).join('') +
        '<p class="hint">' + t('res.drivers_hint') + '</p></div>';
    }
    if (SHAP && SHAP.length) {
      html += '<details><summary>' + t('res.global') + '</summary><ul>' +
        SHAP.map(function (s) { return '<li>' + s.label + ' — ' + s.pct.toFixed(1) + ' %</li>'; }).join('') +
        '</ul></details>';
    }
    if (META.limitations && META.limitations.length) {
      html += '<details><summary>' + t('res.limits') + '</summary><ul>' +
        META.limitations.map(function (l) { return '<li>' + l + '</li>'; }).join('') + '</ul></details>';
    }
    html += '<p class="hint" style="margin-top:10px">' + t('res.asked_as') + '</p>';
    el('result').innerHTML = html;
  }

  function estimate() {
    var payload = readForm();
    if (!payload.area_sqm || payload.area_sqm <= 0) {
      el('result').innerHTML = '<p class="sub">' + t('err.area') + '</p>';
      lastResult = null;
      return;
    }
    var x0 = AqarMind.buildVector(MODEL, payload);
    var pred = Math.expm1(AqarMind.predictLog(MODEL, x0));
    var q = META.q;
    var lower = Math.max(pred - q, 1), upper = pred + q;
    var span = upper - lower;
    var marker = span > 0 ? ((pred - lower) / span) * 100 : 50;

    var warn = [];
    if ((META.governorates || []).indexOf(payload.governorate) < 0) warn.push(t('w.gov_unknown'));
    if ((META.districts || []).indexOf(payload.district) < 0) warn.push(t('w.district_unknown'));
    if (payload.area_sqm < 40) warn.push(t('w.area_low'));
    if (payload.area_sqm > 800) warn.push(t('w.area_high'));

    var status = 'ok';
    if ((META.governorates || []).indexOf(payload.governorate) < 0 || payload.area_sqm < 40 || payload.area_sqm > 800) status = 'ood';
    else if (warn.length) status = 'low';

    lastResult = {
      pred: pred, lower: lower, upper: upper, marker: marker, warn: warn, status: status,
      area: payload.area_sqm, date: new Date().toISOString().slice(0, 10),
      drv: drivers(payload, x0, pred)
    };
    renderResult(lastResult);
  }

  function boot() {
    var savedLang = null, savedTheme = null;
    try { savedLang = localStorage.getItem(LS_LANG); savedTheme = localStorage.getItem(LS_THEME); } catch (e) {}
    var nav = (navigator.language || 'en').slice(0, 2).toLowerCase();
    lang = LANGS.indexOf(savedLang) >= 0 ? savedLang : (LANGS.indexOf(nav) >= 0 ? nav : 'en');

    var ls = el('lang');
    LANGS.forEach(function (code) { ls.appendChild(option(code, window.I18N[code].name)); });

    applyTheme(savedTheme === 'light' ? 'light' : 'dark');

    Promise.all([
      fetch('meta.json').then(function (r) { return r.json(); }),
      fetch('model.json').then(function (r) { return r.json(); }),
      fetch('shap_top.json').then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; })
    ]).then(function (res) {
      META = res[0]; MODEL = res[1]; SHAP = res[2];
      applyLang(lang);
    }).catch(function () {
      el('intro').textContent = t('err.load');
    });

    ls.addEventListener('change', function () { applyLang(ls.value); });
    el('theme').addEventListener('click', function () {
      var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next);
    });
    el('is_compound_unit').addEventListener('change', syncConditionalFields);
    el('payment_method').addEventListener('change', syncConditionalFields);
    el('form').addEventListener('submit', function (e) { e.preventDefault(); estimate(); });
    el('form').addEventListener('reset', function () {
      setTimeout(function () { syncConditionalFields(); el('result').innerHTML = '<p class="sub">' + t('res.placeholder') + '</p>'; lastResult = null; }, 0);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
