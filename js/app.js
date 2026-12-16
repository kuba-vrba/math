/* ============================================================
   Matika — přepínání sekcí, jazyk a motiv
   ============================================================ */
(function () {
  'use strict';

  function switchPage(name) {
    const tabs = Array.from(document.querySelectorAll('.tab'));
    const pages = Array.from(document.querySelectorAll('.page'));

    tabs.forEach(function (tab) {
      const active = tab.dataset.page === name;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
    });

    pages.forEach(function (page) {
      page.classList.toggle('active', page.id === 'page-' + name);
    });

    if (name === 'geometry' && window.MatikaGeometry) {
      window.MatikaGeometry.resize();
      requestAnimationFrame(function () { window.MatikaGeometry.resize(); });
    }
  }

  function syncThemeLabels() {
    const root = document.documentElement;
    const btn = document.getElementById('theme-toggle');
    if (!btn) return;
    const dark = root.dataset.theme === 'dark';
    const key = dark ? 'theme.toLight' : 'theme.toDark';
    btn.setAttribute('data-i18n-title', key);
    btn.setAttribute('data-i18n-aria', key);
    if (window.MatikaI18n) {
      btn.setAttribute('title', window.MatikaI18n.t(key));
      btn.setAttribute('aria-label', window.MatikaI18n.t(key));
    }
  }

  function initTheme() {
    const root = document.documentElement;
    const btn = document.getElementById('theme-toggle');
    if (!btn) return;

    if (root.dataset.theme !== 'dark' && root.dataset.theme !== 'light') {
      root.dataset.theme = 'light';
    }

    btn.addEventListener('click', function () {
      const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
      root.dataset.theme = next;
      try { localStorage.setItem('matika-theme', next); } catch (e) { /* ignore */ }
      syncThemeLabels();
      if (window.MatikaGeometry) window.MatikaGeometry.refresh();
    });

    syncThemeLabels();
  }

  document.addEventListener('DOMContentLoaded', function () {
    Array.from(document.querySelectorAll('.tab')).forEach(function (tab) {
      tab.addEventListener('click', function () {
        switchPage(tab.dataset.page);
      });
    });

    if (window.MatikaI18n) window.MatikaI18n.init();
    initTheme();

    if (window.MatikaArithmetic) window.MatikaArithmetic.init();
    if (window.MatikaGeometry) window.MatikaGeometry.init();

    document.addEventListener('matika:lang', function () {
      if (window.MatikaArithmetic) window.MatikaArithmetic.refresh();
      if (window.MatikaGeometry) window.MatikaGeometry.refresh();
      syncThemeLabels();
    });
  });
})();
