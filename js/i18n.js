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
    { code: 'de', label: 'Deutsch' },
    { code: 'es', label: 'Español' },
    { code: 'vi', label: 'Tiếng Việt' }
  ];

  /* Vláječky jsou inline SVG, aby aplikace zůstala offline a bez závislostí. */
  const FLAGS = {
    cs: '<svg viewBox="0 0 60 40" xmlns="http://www.w3.org/2000/svg"><rect width="60" height="20" fill="#fff"/><rect y="20" width="60" height="20" fill="#d7141a"/><path d="M0 0l30 20L0 40z" fill="#11457e"/></svg>',
    en: '<svg viewBox="0 0 60 40" xmlns="http://www.w3.org/2000/svg"><rect width="60" height="40" fill="#012169"/><path d="M0 0l60 40M60 0L0 40" stroke="#fff" stroke-width="8"/><path d="M0 0l60 40M60 0L0 40" stroke="#c8102e" stroke-width="4"/><path d="M30 0v40M0 20h60" stroke="#fff" stroke-width="14"/><path d="M30 0v40M0 20h60" stroke="#c8102e" stroke-width="8"/></svg>',
    de: '<svg viewBox="0 0 60 40" xmlns="http://www.w3.org/2000/svg"><rect width="60" height="14" fill="#000"/><rect y="14" width="60" height="13" fill="#dd0000"/><rect y="27" width="60" height="13" fill="#ffce00"/></svg>',
    es: '<svg viewBox="0 0 60 40" xmlns="http://www.w3.org/2000/svg"><rect width="60" height="40" fill="#aa151b"/><rect y="10" width="60" height="20" fill="#f1bf00"/></svg>',
    vi: '<svg viewBox="0 0 60 40" xmlns="http://www.w3.org/2000/svg"><rect width="60" height="40" fill="#da251d"/><path d="M30 8l2.8 8.1 8.6.2-6.8 5.2 2.5 8.2L30 24.8l-7.1 4.9 2.5-8.2-6.8-5.2 8.6-.2z" fill="#ff0"/></svg>'
  };

  let current = 'cs';
  let menuOpen = false;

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
    if (current === 'en' || current === 'de' || current === 'es') return n === 1 ? 'one' : 'other';
    return 'other';
  }

  function tp(base, n) {
    const cat = pluralCategory(n);
    const table = dict[current] || {};
    const key = table[base + '.' + cat] != null ? base + '.' + cat : base + '.other';
    return t(key, { n: n });
  }

  function langLabel(code) {
    for (let i = 0; i < LANGS.length; i++) {
      if (LANGS[i].code === code) return LANGS[i].label;
    }
    return code;
  }

  function syncPicker() {
    const flag = document.getElementById('lang-flag');
    const label = document.getElementById('lang-current');
    const btn = document.getElementById('lang-toggle');
    const menu = document.getElementById('lang-menu');

    if (flag) flag.innerHTML = FLAGS[current] || '';
    if (label) label.textContent = langLabel(current);
    if (btn) {
      btn.setAttribute('aria-expanded', menuOpen ? 'true' : 'false');
      btn.setAttribute('aria-label', t('lang.label') + ': ' + langLabel(current));
    }
    if (!menu) return;

    Array.from(menu.querySelectorAll('[data-lang]')).forEach(function (option) {
      const selected = option.getAttribute('data-lang') === current;
      option.setAttribute('aria-selected', selected ? 'true' : 'false');
      option.classList.toggle('selected', selected);
      option.tabIndex = selected ? 0 : -1;
    });
  }

  function closeMenu(focusButton) {
    const menu = document.getElementById('lang-menu');
    const btn = document.getElementById('lang-toggle');
    if (!menu || menu.hidden) return;
    menu.hidden = true;
    menuOpen = false;
    if (btn) {
      btn.setAttribute('aria-expanded', 'false');
      if (focusButton) btn.focus();
    }
  }

  function openMenu(focusSelected) {
    const menu = document.getElementById('lang-menu');
    const btn = document.getElementById('lang-toggle');
    if (!menu) return;
    menu.hidden = false;
    menuOpen = true;
    if (btn) btn.setAttribute('aria-expanded', 'true');
    const selected = menu.querySelector('[data-lang][aria-selected="true"]');
    if (focusSelected && selected) selected.focus();
  }

  function buildPicker() {
    const picker = document.getElementById('lang-picker');
    const btn = document.getElementById('lang-toggle');
    const menu = document.getElementById('lang-menu');
    if (!picker || !btn || !menu || menu.childElementCount) return;

    menu.innerHTML = LANGS.map(function (lang) {
      return '<button type="button" class="lang-option" role="option" data-lang="' + lang.code + '" aria-selected="false" tabindex="-1">' +
        '<span class="flag" aria-hidden="true">' + (FLAGS[lang.code] || '') + '</span>' +
        '<span class="lang-option-name">' + lang.label + '</span>' +
        '<svg class="lang-check" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l4 4L19 7"/></svg>' +
        '</button>';
    }).join('');

    btn.addEventListener('click', function () {
      if (menu.hidden) openMenu(true);
      else closeMenu(true);
    });

    btn.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        openMenu(true);
      }
    });

    menu.addEventListener('click', function (e) {
      const option = e.target.closest ? e.target.closest('[data-lang]') : null;
      if (!option) return;
      set(option.getAttribute('data-lang'));
      closeMenu(true);
    });

    menu.addEventListener('keydown', function (e) {
      const options = Array.from(menu.querySelectorAll('[data-lang]'));
      const index = options.indexOf(document.activeElement);

      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeMenu(true);
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        const dir = e.key === 'ArrowDown' ? 1 : -1;
        const next = options[(index + dir + options.length) % options.length];
        if (next) next.focus();
        return;
      }
      if (e.key === 'Home' || e.key === 'End') {
        e.preventDefault();
        const target = e.key === 'Home' ? options[0] : options[options.length - 1];
        if (target) target.focus();
        return;
      }
      if (e.key === 'Tab') closeMenu(false);
    });

    document.addEventListener('click', function (e) {
      if (!picker.contains(e.target)) closeMenu(false);
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && menuOpen) closeMenu(true);
    });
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

    syncPicker();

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
    buildPicker();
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
