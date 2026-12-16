/* ============================================================
   Matika — překlady a přepínání jazyka
   ============================================================ */
(function () {
  'use strict';

  const dict = window.MatikaTranslations = window.MatikaTranslations || {};
  const STORAGE_KEY = 'matika-lang';
  const LANGS = [
    { code: 'cs', label: 'Čeština' },
    { code: 'en', label: 'English' },
    { code: 'vi', label: 'Tiếng Việt' }
  ];

  let current = 'cs';

  function detect() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved && dict[saved]) return saved;
    } catch (e) { /* soukromý režim */ }

    const nav = (navigator.language || 'cs').slice(0, 2).toLowerCase();
    if (dict[nav]) return nav;
    return 'cs';
  }

  function t(key, params) {
    const table = dict[current] || {};
    const fallback = dict.cs || {};
    let text = table[key];
    if (text == null) text = fallback[key];
    if (text == null) return key;
    if (params) {
      text = text.replace(/\{(\w+)\}/g, function (match, name) {
        return params[name] != null ? params[name] : match;
      });
    }
    return text;
  }

  function pluralCategory(n) {
    if (current === 'cs') {
      if (n === 1) return 'one';
      if (n >= 2 && n <= 4) return 'few';
      return 'many';
    }
    if (current === 'en') return n === 1 ? 'one' : 'other';
    return 'other';
  }

  function tp(base, n) {
    const cat = pluralCategory(n);
    const table = dict[current] || {};
    const key = table[base + '.' + cat] != null ? base + '.' + cat : base + '.other';
    return t(key, { n: n });
  }

  function apply() {
    const root = document.documentElement;
    root.lang = current;
    if (dict[current] && dict[current]['app.title']) {
      document.title = t('app.title');
    }

    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      el.textContent = t(el.getAttribute('data-i18n'));
    });
    document.querySelectorAll('[data-i18n-html]').forEach(function (el) {
      el.innerHTML = t(el.getAttribute('data-i18n-html'));
    });
    document.querySelectorAll('[data-i18n-aria]').forEach(function (el) {
      el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria')));
    });
    document.querySelectorAll('[data-i18n-title]').forEach(function (el) {
      el.setAttribute('title', t(el.getAttribute('data-i18n-title')));
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(function (el) {
      el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder')));
    });

    const select = document.getElementById('lang-select');
    if (select) select.value = current;

    const meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute('content', t('app.tagline'));
  }

  function set(code) {
    if (!dict[code]) return;
    current = code;
    try { localStorage.setItem(STORAGE_KEY, code); } catch (e) { /* ignore */ }
    apply();
    document.dispatchEvent(new CustomEvent('matika:lang', { detail: { lang: current } }));
  }

  function init() {
    current = detect();
    const select = document.getElementById('lang-select');
    if (select) {
      select.value = current;
      select.addEventListener('change', function () { set(select.value); });
    }
    apply();
  }

  window.MatikaI18n = {
    init: init,
    set: set,
    apply: apply,
    t: t,
    tp: tp,
    get: function () { return current; },
    langs: LANGS
  };
})();
