/* ============================================================
   Aritmetika — kalkulačka zlomků s postupem
   ============================================================ */
(function () {
  'use strict';

  const MINUS = '−';
  const HISTORY_KEY = 'matika-arith-history';
  const HISTORY_MAX = 6;
  const OPS = ['+', MINUS, '×', '÷'];

  function t(key, params) {
    return window.MatikaI18n ? window.MatikaI18n.t(key, params) : key;
  }

  function tp(base, n) {
    return window.MatikaI18n ? window.MatikaI18n.tp(base, n) : n + ' ' + base;
  }

  function decimalSep() {
    return window.MatikaI18n && window.MatikaI18n.get() === 'en' ? '.' : ',';
  }

  /* ---------- matematické pomocníky ---------- */
  function gcd(a, b) {
    a = Math.abs(a);
    b = Math.abs(b);
    while (b) {
      const t = a % b;
      a = b;
      b = t;
    }
    return a;
  }

  function lcm(a, b) {
    if (!a || !b) return 0;
    return Math.abs(a * b) / gcd(a, b);
  }

  function normalize(n, d) {
    if (d < 0) {
      n = -n;
      d = -d;
    }
    return { n, d };
  }

  function reduce(f) {
    const g = gcd(f.n, f.d) || 1;
    return normalize(f.n / g, f.d / g);
  }

  function isTerminating(d) {
    d = Math.abs(d);
    while (d % 2 === 0) d /= 2;
    while (d % 5 === 0) d /= 5;
    return d === 1;
  }

  function intFmt(n) {
    return String(n).replace('-', MINUS);
  }

  /* ---------- HTML zlomků ---------- */
  function fracHTML(n, d) {
    const sign = n < 0 ? MINUS : '';
    return '<span class="frac">' +
      (sign ? '<span class="frac-sign">' + sign + '</span>' : '') +
      '<span class="frac-stack">' +
        '<span class="frac-num">' + Math.abs(n) + '</span>' +
        '<span class="frac-den">' + d + '</span>' +
      '</span>' +
    '</span>';
  }

  function valueHTML(n, d) {
    const f = normalize(n, d);
    if (f.d === 1) return '<span class="whole">' + intFmt(f.n) + '</span>';
    return fracHTML(f.n, f.d);
  }

  function termHTML(n, d) {
    const html = valueHTML(n, d);
    const f = normalize(n, d);
    return f.n < 0 ? '(' + html + ')' : html;
  }

  function mixedHTML(f) {
    const abs = Math.abs(f.n);
    const whole = Math.floor(abs / f.d);
    const rem = abs % f.d;
    if (!whole) return valueHTML(f.n, f.d);
    const sign = f.n < 0 ? MINUS : '';
    if (!rem) return '<span class="whole">' + sign + whole + '</span>';
    return '<span class="whole">' + sign + whole + '</span> ' + fracHTML(rem, f.d);
  }

  function decimalInfo(f) {
    const exact = isTerminating(f.d);
    const v = f.n / f.d;
    let str;
    if (exact) {
      str = String(Number(v.toFixed(6)));
    } else {
      str = v.toFixed(4).replace(/\.?0+$/, '');
    }
    str = str.replace('.', decimalSep()).replace('-', MINUS);
    return { exact, str };
  }

  /* ---------- postup výpočtu ---------- */
  function simplifyStep(raw, red) {
    const g = gcd(raw.n, raw.d);
    if (g > 1) {
      return {
        title: t('step.simplify.title'),
        body: t('step.simplify.body', { g: g }),
        math: valueHTML(raw.n, raw.d) + ' = ' + valueHTML(red.n, red.d)
      };
    }
    return {
      title: t('step.basic.title'),
      body: t('step.basic.body', { a: Math.abs(raw.n), b: raw.d }),
      math: valueHTML(red.n, red.d)
    };
  }

  function buildSteps(n1, d1, n2, d2, op) {
    const steps = [];
    let raw;
    let red;

    if (op === '+' || op === MINUS) {
      const L = lcm(d1, d2);
      const k1 = L / d1;
      const k2 = L / d2;
      const cn1 = n1 * k1;
      const cn2 = n2 * k2;
      const sum = op === '+' ? cn1 + cn2 : cn1 - cn2;

      if (d1 !== d2) {
        steps.push({
          title: t('step.common.title'),
          body: t('step.common.body', { d1: d1, d2: d2, l: L }),
          math: fracHTML(n1, d1) + ' = ' + fracHTML(cn1, L) +
            ' <span class="op-gap"></span> ' +
            fracHTML(n2, d2) + ' = ' + fracHTML(cn2, L)
        });
      } else {
        steps.push({
          title: t('step.same.title'),
          body: t('step.same.body'),
          math: termHTML(n1, d1) + ' ' + op + ' ' + termHTML(n2, d2)
        });
      }

      steps.push({
        title: op === '+' ? t('step.add.title') : t('step.sub.title'),
        body: t(op === '+' ? 'step.add.body' : 'step.sub.body', {
          l: L,
          a: cn1,
          b: cn2 < 0 ? '(' + cn2 + ')' : cn2,
          sum: sum
        }),
        math: termHTML(cn1, L) + ' ' + op + ' ' + termHTML(cn2, L) +
          ' = ' + valueHTML(sum, L)
      });

      raw = { n: sum, d: L };
      red = reduce(raw);
      steps.push(simplifyStep(raw, red));

    } else if (op === '×') {
      raw = { n: n1 * n2, d: d1 * d2 };
      red = reduce(raw);

      steps.push({
        title: t('step.mul.title'),
        body: t('step.mul.body'),
        math: termHTML(n1, d1) + ' · ' + termHTML(n2, d2) +
          ' = ' + valueHTML(n1 * n2, d1 * d2)
      });

      steps.push(simplifyStep(raw, red));

    } else if (op === '÷') {
      if (n2 === 0) {
        fail('error.divZero');
      }

      const flipped = normalize(d2, n2);
      raw = { n: n1 * flipped.n, d: d1 * flipped.d };
      red = reduce(raw);

      steps.push({
        title: t('step.recip.title'),
        body: t('step.recip.body'),
        math: termHTML(n1, d1) + ' : ' + termHTML(n2, d2) +
          ' = ' + termHTML(n1, d1) + ' · ' + termHTML(flipped.n, flipped.d)
      });

      steps.push({
        title: t('step.mul2.title'),
        body: t('step.mul2.body'),
        math: termHTML(n1, d1) + ' · ' + termHTML(flipped.n, flipped.d) +
          ' = ' + valueHTML(raw.n, raw.d)
      });

      steps.push(simplifyStep(raw, red));

    } else {
      fail('error.unknownOp');
    }

    if (red.d !== 1 && Math.abs(red.n) > red.d) {
      steps.push({
        title: t('step.mixed.title'),
        body: t('step.mixed.body'),
        math: valueHTML(red.n, red.d) + ' = ' + mixedHTML(red)
      });
    }

    const dec = decimalInfo(red);
    if (red.d !== 1) {
      steps.push({
        title: t('step.dec.title'),
        body: t(dec.exact ? 'step.dec.exact' : 'step.dec.periodic'),
        math: valueHTML(red.n, red.d) + ' ' + (dec.exact ? '=' : '≈') + ' ' +
          '<span class="decimal-value">' + dec.str + '</span>'
      });
    }

    return { steps, result: red, decimal: dec };
  }

  /* ---------- UI ---------- */
  let currentOp = '+';
  let history = [];
  let lastCalc = null;
  let lastError = null;

  function fail(key) {
    const err = new Error(t(key));
    err.matikaKey = key;
    throw err;
  }

  function init() {
    const form = document.getElementById('fraction-form');
    if (!form) return;

    history = loadHistory();

    const opButtons = Array.from(document.querySelectorAll('.op'));
    opButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        currentOp = btn.dataset.op;
        opButtons.forEach(function (b) { b.classList.toggle('active', b === btn); });
      });
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      compute();
    });

    Array.from(document.querySelectorAll('.example')).forEach(function (chip) {
      chip.addEventListener('click', function () {
        const a = chip.dataset.a.split('/');
        const b = chip.dataset.b.split('/');
        byId('a-num').value = a[0];
        byId('a-den').value = a[1];
        byId('b-num').value = b[0];
        byId('b-den').value = b[1];
        currentOp = chip.dataset.op;
        opButtons.forEach(function (btn) {
          btn.classList.toggle('active', btn.dataset.op === currentOp);
        });
        compute();
      });
    });

    ['a-num', 'a-den', 'b-num', 'b-den'].forEach(function (id) {
      byId(id).addEventListener('input', hideError);
    });

    renderHistory();
  }

  function byId(id) {
    return document.getElementById(id);
  }

  function readInputs() {
    const fields = ['a-num', 'a-den', 'b-num', 'b-den'];
    const raw = fields.map(function (id) { return byId(id).value.trim(); });

    if (raw.some(function (v) { return v === ''; })) {
      fail('error.blank');
    }

    const n1 = Number(raw[0]);
    const d1 = Number(raw[1]);
    const n2 = Number(raw[2]);
    const d2 = Number(raw[3]);

    if (![n1, d1, n2, d2].every(function (v) { return Number.isInteger(v); })) {
      fail('error.integers');
    }
    if (d1 === 0 || d2 === 0) {
      fail('error.denZero');
    }

    const f1 = normalize(n1, d1);
    const f2 = normalize(n2, d2);
    return { n1: f1.n, d1: f1.d, n2: f2.n, d2: f2.d };
  }

  function compute() {
    hideError();
    try {
      const vals = readInputs();
      const out = buildSteps(vals.n1, vals.d1, vals.n2, vals.d2, currentOp);
      lastCalc = { vals: vals, op: currentOp, out: out };
      lastError = null;
      renderResult(out.result, out.decimal);
      renderSteps(out.steps);
      addHistory(vals, out.result);
    } catch (err) {
      lastCalc = null;
      lastError = {
        key: err.matikaKey || null,
        message: err.message || t('error.generic')
      };
      showError(lastError);
    }
  }

  function refresh() {
    renderHistory();
    if (lastError) {
      showError(lastError);
      return;
    }
    if (!lastCalc) {
      byId('arith-steps').innerHTML = '<div class="empty-state">' +
        '<div class="empty-icon">÷</div>' +
        '<p>' + t('arith.emptyHtml') + '</p>' +
      '</div>';
      byId('steps-badge').textContent = t('arith.stepsIdle');
      return;
    }
    const v = lastCalc.vals;
    const out = buildSteps(v.n1, v.d1, v.n2, v.d2, lastCalc.op);
    lastCalc.out = out;
    renderResult(out.result, out.decimal);
    renderSteps(out.steps);
  }

  function renderResult(result, dec) {
    const box = byId('arith-result');
    byId('result-frac').innerHTML = valueHTML(result.n, result.d);
    byId('result-decimal').textContent = (dec.exact ? '= ' : '≈ ') + dec.str;

    let sub = '';
    if (result.d !== 1 && Math.abs(result.n) > result.d) {
      sub = t('arith.mixed') + mixedHTML(result);
    } else if (result.d === 1) {
      sub = t('arith.whole');
    } else {
      sub = t('arith.basic');
    }
    byId('result-mixed').innerHTML = sub;
    box.hidden = false;
    box.style.animation = 'none';
    void box.offsetWidth;
    box.style.animation = '';
  }

  function renderSteps(steps) {
    const container = byId('arith-steps');
    container.innerHTML = steps.map(function (step, i) {
      return '<div class="step" style="animation-delay:' + (i * 55) + 'ms">' +
        '<div class="step-num">' + (i + 1) + '</div>' +
        '<div class="step-body">' +
          '<h4>' + step.title + '</h4>' +
          '<p>' + step.body + '</p>' +
          '<div class="step-math">' + step.math + '</div>' +
        '</div>' +
      '</div>';
    }).join('');

    const n = steps.length;
    byId('steps-badge').textContent = tp('arith.steps', n);
  }

  function isValidHistoryItem(item) {
    if (!item || typeof item !== 'object') return false;
    if (OPS.indexOf(item.op) === -1) return false;
    const values = [item.n1, item.d1, item.n2, item.d2, item.rn, item.rd];
    const integers = values.every(function (v) { return Number.isInteger(v); });
    return integers && item.d1 > 0 && item.d2 > 0 && item.rd > 0;
  }

  function loadHistory() {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      if (!raw) return [];
      const data = JSON.parse(raw);
      if (!Array.isArray(data)) return [];
      return data.filter(isValidHistoryItem).slice(0, HISTORY_MAX);
    } catch (err) {
      return [];
    }
  }

  function saveHistory() {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    } catch (err) { /* soukromý režim */ }
  }

  function addHistory(vals, result) {
    const entry = {
      n1: vals.n1, d1: vals.d1,
      n2: vals.n2, d2: vals.d2,
      op: currentOp,
      rn: result.n, rd: result.d
    };
    history = history.filter(function (item) {
      return !(item.n1 === entry.n1 && item.d1 === entry.d1 &&
        item.n2 === entry.n2 && item.d2 === entry.d2 &&
        item.op === entry.op && item.rn === entry.rn && item.rd === entry.rd);
    });
    history.unshift(entry);
    history = history.slice(0, HISTORY_MAX);
    saveHistory();
    renderHistory();
  }

  function renderHistory() {
    const list = byId('history-list');
    if (!list) return;
    if (!history.length) {
      list.innerHTML = '<p class="empty-mini">' + t('arith.historyEmpty') + '</p>';
      return;
    }
    list.innerHTML = history.map(function (item, i) {
      return '<button class="chip history-item" data-index="' + i + '" type="button">' +
        fracHTML(item.n1, item.d1) + ' ' + item.op + ' ' + fracHTML(item.n2, item.d2) +
        ' = ' + valueHTML(item.rn, item.rd) +
      '</button>';
    }).join('');

    Array.from(list.querySelectorAll('.history-item')).forEach(function (btn) {
      btn.addEventListener('click', function () {
        const item = history[Number(btn.dataset.index)];
        byId('a-num').value = item.n1;
        byId('a-den').value = item.d1;
        byId('b-num').value = item.n2;
        byId('b-den').value = item.d2;
        currentOp = item.op;
        Array.from(document.querySelectorAll('.op')).forEach(function (b) {
          b.classList.toggle('active', b.dataset.op === currentOp);
        });
        compute();
      });
    });
  }

  function showError(err) {
    const msg = err && err.key ? t(err.key) : (err && err.message) || t('error.generic');
    const el = byId('arith-error');
    el.textContent = msg;
    el.hidden = false;
    byId('arith-result').hidden = true;

    byId('arith-steps').innerHTML = '<div class="empty-state">' +
      '<div class="empty-icon">!</div>' +
      '<p><b>' + t('error.title') + '</b><br>' + msg + '</p>' +
    '</div>';
    byId('steps-badge').textContent = t('error.badge');
  }

  function hideError() {
    const el = byId('arith-error');
    if (el) el.hidden = true;
  }

  window.MatikaArithmetic = { init: init, refresh: refresh };
})();
