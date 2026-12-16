/* ============================================================
   Geometrie — rýsování, těžiště, výšky a transformace
   ============================================================ */
(function () {
  'use strict';

  const UNIT = 40;
  const VERTEX_NAMES = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

  function t(key, params) {
    return window.MatikaI18n ? window.MatikaI18n.t(key, params) : key;
  }

  let P = null;

  function cssVar(name, fallback) {
    const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return value || fallback;
  }

  function readPalette() {
    return {
      bg: cssVar('--canvas-bg', '#ffffff'),
      grid: cssVar('--grid-line', '#e9eef8'),
      axis: cssVar('--axis-line', '#c3cde0'),
      axisLabel: cssVar('--axis-label', '#94a3b8'),
      halo: cssVar('--label-halo', 'rgba(255,255,255,.95)'),
      shapeFill: cssVar('--shape-fill', 'rgba(79,70,229,.08)'),
      selectedFill: cssVar('--selected-fill', 'rgba(245,158,11,.14)')
    };
  }

  const COLORS = {
    shape: '#4f46e5',
    selected: '#d97706',
    ghost: '#94a3b8',
    median: '#22c55e',
    centroid: '#ef4444',
    altitude: '#0ea5e9',
    ortho: '#0369a1',
    circum: '#a855f7',
    incircle: '#ec4899',
    sidebis: '#f97316',
    anglebis: '#db2777',
    vector: '#f59e0b',
    draft: '#4f46e5'
  };

  const state = {
    shapes: [],
    selected: null,
    mode: 'select',
    grid: true,
    snap: true,
    features: {
      centroid: true,
      altitudes: false,
      circum: false,
      incircle: false,
      sidebis: false,
      anglebis: false
    },
    draft: [],
    circleDraft: null,
    pointer: null,
    hoverVertex: -1,
    hoverShapeId: null,
    drag: null,
    ghost: null,
    lastTransform: null,
    history: [],
    nextId: 1
  };

  let canvas = null;
  let ctx = null;
  let W = 0;
  let H = 0;
  let dpr = 1;
  let origin = { x: 0, y: 0 };
  let toastTimer = null;
  let hintTimer = null;

  /* ---------- vektorová matematika ---------- */
  function sub(a, b) { return { x: a.x - b.x, y: a.y - b.y }; }
  function add(a, b) { return { x: a.x + b.x, y: a.y + b.y }; }
  function mul(a, k) { return { x: a.x * k, y: a.y * k }; }
  function dot(a, b) { return a.x * b.x + a.y * b.y; }
  function cross(a, b) { return a.x * b.y - a.y * b.x; }
  function len(a) { return Math.hypot(a.x, a.y); }
  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
  function mid(a, b) { return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
  function norm(a) {
    const l = len(a) || 1;
    return { x: a.x / l, y: a.y / l };
  }
  function rotatePoint(p, center, angle) {
    const dx = p.x - center.x;
    const dy = p.y - center.y;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return {
      x: center.x + dx * c - dy * s,
      y: center.y + dx * s + dy * c
    };
  }
  function clonePts(pts) {
    return pts.map(function (p) { return { x: p.x, y: p.y }; });
  }

  function isCircle(s) {
    return !!s && s.type === 'circle';
  }

  function cloneShape(s) {
    if (isCircle(s)) {
      return {
        id: s.id,
        type: 'circle',
        center: { x: s.center.x, y: s.center.y },
        radius: s.radius
      };
    }
    return { id: s.id, pts: clonePts(s.pts) };
  }

  function shapeCenter(s) {
    return isCircle(s) ? { x: s.center.x, y: s.center.y } : centroidOf(s.pts);
  }

  function transformState(s) {
    if (isCircle(s)) {
      return { circle: true, center: { x: s.center.x, y: s.center.y }, radius: s.radius };
    }
    return clonePts(s.pts);
  }

  function translateShape(shape, snapshot, dx, dy) {
    if (isCircle(shape)) {
      shape.center = { x: snapshot.center.x + dx, y: snapshot.center.y + dy };
    } else {
      shape.pts = snapshot.pts.map(function (p) {
        return { x: p.x + dx, y: p.y + dy };
      });
    }
  }

  function rotateShape(shape, snapshot, center, delta) {
    if (isCircle(shape)) {
      shape.center = rotatePoint(snapshot.center, center, delta);
      shape.radius = snapshot.radius;
    } else {
      shape.pts = snapshot.pts.map(function (p) {
        return rotatePoint(p, center, delta);
      });
    }
  }

  function scaleShape(shape, snapshot, center, k) {
    if (isCircle(shape)) {
      shape.center = {
        x: center.x + (snapshot.center.x - center.x) * k,
        y: center.y + (snapshot.center.y - center.y) * k
      };
      shape.radius = snapshot.radius * k;
    } else {
      shape.pts = snapshot.pts.map(function (p) {
        return {
          x: center.x + (p.x - center.x) * k,
          y: center.y + (p.y - center.y) * k
        };
      });
    }
  }

  function polygonArea(pts) {
    let a = 0;
    for (let i = 0; i < pts.length; i++) {
      const j = (i + 1) % pts.length;
      a += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
    }
    return Math.abs(a) / 2;
  }

  function polygonPerimeter(pts) {
    let p = 0;
    for (let i = 0; i < pts.length; i++) {
      p += dist(pts[i], pts[(i + 1) % pts.length]);
    }
    return p;
  }

  function centroidOf(pts) {
    if (!pts.length) return { x: 0, y: 0 };
    if (pts.length < 3) {
      const s = pts.reduce(function (acc, p) { return { x: acc.x + p.x, y: acc.y + p.y }; }, { x: 0, y: 0 });
      return { x: s.x / pts.length, y: s.y / pts.length };
    }
    let a = 0;
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < pts.length; i++) {
      const j = (i + 1) % pts.length;
      const f = pts[i].x * pts[j].y - pts[j].x * pts[i].y;
      a += f;
      cx += (pts[i].x + pts[j].x) * f;
      cy += (pts[i].y + pts[j].y) * f;
    }
    a /= 2;
    if (Math.abs(a) < 1e-9) {
      const s = pts.reduce(function (acc, p) { return { x: acc.x + p.x, y: acc.y + p.y }; }, { x: 0, y: 0 });
      return { x: s.x / pts.length, y: s.y / pts.length };
    }
    return { x: cx / (6 * a), y: cy / (6 * a) };
  }

  function circumcenter(A, B, C) {
    const d = 2 * (A.x * (B.y - C.y) + B.x * (C.y - A.y) + C.x * (A.y - B.y));
    if (Math.abs(d) < 1e-9) return null;
    const a2 = A.x * A.x + A.y * A.y;
    const b2 = B.x * B.x + B.y * B.y;
    const c2 = C.x * C.x + C.y * C.y;
    return {
      x: (a2 * (B.y - C.y) + b2 * (C.y - A.y) + c2 * (A.y - B.y)) / d,
      y: (a2 * (C.x - B.x) + b2 * (A.x - C.x) + c2 * (B.x - A.x)) / d
    };
  }

  function footOfPerp(P, A, B) {
    const ab = sub(B, A);
    const l2 = dot(ab, ab);
    if (l2 < 1e-12) return { x: A.x, y: A.y };
    const t = dot(sub(P, A), ab) / l2;
    return add(A, mul(ab, t));
  }

  function triData(pts) {
    const A = pts[0];
    const B = pts[1];
    const C = pts[2];
    const a = dist(B, C);
    const b = dist(C, A);
    const c = dist(A, B);
    const area = Math.abs(cross(sub(B, A), sub(C, A))) / 2;
    const centroid = { x: (A.x + B.x + C.x) / 3, y: (A.y + B.y + C.y) / 3 };
    const circum = circumcenter(A, B, C);
    const per = a + b + c;
    const incenter = per > 1e-9
      ? {
          x: (a * A.x + b * B.x + c * C.x) / per,
          y: (a * A.y + b * B.y + c * C.y) / per
        }
      : { x: centroid.x, y: centroid.y };
    const ortho = circum
      ? { x: A.x + B.x + C.x - 2 * circum.x, y: A.y + B.y + C.y - 2 * circum.y }
      : null;
    const s = per / 2;
    const r = s > 1e-9 ? area / s : 0;
    const R = circum ? dist(circum, A) : 0;

    return {
      A: A, B: B, C: C,
      a: a, b: b, c: c,
      area: area,
      perimeter: per,
      centroid: centroid,
      circum: circum,
      incenter: incenter,
      ortho: ortho,
      r: r,
      R: R,
      va: a > 1e-9 ? (2 * area) / a : 0,
      vb: b > 1e-9 ? (2 * area) / b : 0,
      vc: c > 1e-9 ? (2 * area) / c : 0
    };
  }

  function pointInPolygon(p, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i].x;
      const yi = pts[i].y;
      const xj = pts[j].x;
      const yj = pts[j].y;
      const intersect = ((yi > p.y) !== (yj > p.y)) &&
        (p.x < ((xj - xi) * (p.y - yi)) / ((yj - yi) || 1e-12) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function getSelected() {
    if (state.selected == null) return null;
    return state.shapes.find(function (s) { return s.id === state.selected; }) || null;
  }

  function snapVal(v) {
    return state.snap ? Math.round(v) : v;
  }

  function snapPoint(p) {
    return { x: snapVal(p.x), y: snapVal(p.y) };
  }

  function fmt(n) {
    if (!isFinite(n)) return '—';
    const r = Math.round(n * 100) / 100;
    const v = Object.is(r, -0) ? 0 : r;
    const sep = window.MatikaI18n && window.MatikaI18n.get() === 'en' ? '.' : ',';
    return String(v).replace('-', '−').replace('.', sep);
  }

  /* ---------- souřadnice ---------- */
  function toScreen(p) {
    return { x: origin.x + p.x * UNIT, y: origin.y - p.y * UNIT };
  }

  function toWorld(sx, sy) {
    return { x: (sx - origin.x) / UNIT, y: (origin.y - sy) / UNIT };
  }

  function eventWorld(e) {
    if (!W || !H) resize();
    const r = canvas.getBoundingClientRect();
    return toWorld(e.clientX - r.left, e.clientY - r.top);
  }

  /* ---------- inicializace ---------- */
  function init() {
    canvas = document.getElementById('geo-canvas');
    if (!canvas) return;
    ctx = canvas.getContext('2d');

    bindUI();
    bindCanvas();
    bindKeyboard();

    if (window.ResizeObserver) {
      const ro = new ResizeObserver(function () { resize(); });
      ro.observe(canvas);
    }
    window.addEventListener('resize', resize);
    document.addEventListener('fullscreenchange', function () {
      updateFullscreenUI();
      requestAnimationFrame(function () { resize(); });
    });

    addDemoShape();
    syncFeatureInputs();
    resize();
    updateUI();
    updateFullscreenUI();
    renderInfo();
    renderHistory();
  }

  function addDemoShape() {
    const tri = {
      id: state.nextId++,
      pts: [
        { x: -4, y: 2 },
        { x: 4, y: 3 },
        { x: 1, y: -4 }
      ]
    };
    state.shapes.push(tri);
    state.selected = tri.id;
  }

  function resize() {
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    W = rect.width;
    H = rect.height;
    origin = { x: W / 2, y: H / 2 };
    draw();
  }

  /* ---------- celá obrazovka ---------- */
  function fullscreenWrap() {
    return canvas ? canvas.parentElement : null;
  }

  function isFullscreen() {
    return !!document.fullscreenElement && document.fullscreenElement === fullscreenWrap();
  }

  function updateFullscreenUI() {
    const btn = document.getElementById('toggle-fullscreen');
    if (!btn) return;
    const key = isFullscreen() ? 'geo.exitFullscreen' : 'geo.fullscreen';
    btn.setAttribute('data-i18n-title', key);
    btn.setAttribute('data-i18n-aria', key);
    btn.setAttribute('title', t(key));
    btn.setAttribute('aria-label', t(key));
  }

  function toggleFullscreen() {
    const wrap = fullscreenWrap();
    if (!wrap) return;
    if (document.fullscreenElement) {
      if (document.exitFullscreen) document.exitFullscreen();
      return;
    }
    if (wrap.requestFullscreen) {
      wrap.requestFullscreen().catch(function () {
        toast(t('geo.toast.fullscreenUnsupported'));
      });
    } else {
      toast(t('geo.toast.fullscreenUnsupported'));
    }
  }

  /* ---------- vykreslování ---------- */
  function draw() {
    if (!ctx) return;
    P = readPalette();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    drawGrid();

    if (state.ghost) drawGhost(state.ghost);

    const selected = getSelected();
    state.shapes.forEach(function (s) {
      if (s !== selected) drawShape(s, false);
    });
    if (selected) drawShape(selected, true);
    if (selected) drawFeatures(selected);

    drawDraft();
    drawDragOverlay();
    updateBadge();
  }

  function drawGrid() {
    ctx.fillStyle = P.bg;
    ctx.fillRect(0, 0, W, H);

    if (state.grid) {
      const left = toWorld(0, 0).x;
      const right = toWorld(W, 0).x;
      const top = toWorld(0, 0).y;
      const bottom = toWorld(W, H).y;

      ctx.lineWidth = 1;
      ctx.strokeStyle = P.grid;
      for (let x = Math.ceil(left); x <= Math.floor(right); x++) {
        if (x === 0) continue;
        const sx = Math.round(toScreen({ x: x, y: 0 }).x) + 0.5;
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx, H);
        ctx.stroke();
      }
      for (let y = Math.ceil(bottom); y <= Math.floor(top); y++) {
        if (y === 0) continue;
        const sy = Math.round(toScreen({ x: 0, y: y }).y) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, sy);
        ctx.lineTo(W, sy);
        ctx.stroke();
      }
    }

    drawAxes();
  }

  function drawAxes() {
    const o = toScreen({ x: 0, y: 0 });
    ctx.save();
    ctx.strokeStyle = P.axis;
    ctx.lineWidth = 1.5;

    ctx.beginPath();
    ctx.moveTo(0, o.y);
    ctx.lineTo(W - 2, o.y);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(o.x, H);
    ctx.lineTo(o.x, 2);
    ctx.stroke();

    drawArrowHead(W - 2, o.y, 0, P.axis);
    drawArrowHead(o.x, 2, -Math.PI / 2, P.axis);

    ctx.font = '500 11px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = P.axisLabel;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    const left = toWorld(0, 0).x;
    const right = toWorld(W, 0).x;
    for (let x = Math.ceil(left / 2) * 2; x <= right; x += 2) {
      if (x === 0) continue;
      const sx = toScreen({ x: x, y: 0 }).x;
      ctx.fillText(fmt(x), sx, o.y + 6);
    }

    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const top = toWorld(0, 0).y;
    const bottom = toWorld(0, H).y;
    for (let y = Math.ceil(bottom / 2) * 2; y <= top; y += 2) {
      if (y === 0) continue;
      const sy = toScreen({ x: 0, y: y }).y;
      ctx.fillText(fmt(y), o.x - 7, sy);
    }

    ctx.fillStyle = P.axisLabel;
    ctx.font = 'italic 600 12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('x', W - 14, o.y - 6);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('y', o.x + 7, 6);

    ctx.font = '500 11px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText('0', o.x - 6, o.y + 6);

    ctx.restore();
  }

  function drawArrowHead(x, y, angle, color) {
    const size = 7;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-size, -size * 0.55);
    ctx.lineTo(-size, size * 0.55);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }

  function drawCircleShape(s, selected) {
    const c = toScreen(s.center);
    const r = Math.max(s.radius * UNIT, 0);
    const color = selected ? COLORS.selected : COLORS.shape;

    ctx.beginPath();
    ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
    ctx.fillStyle = selected ? P.selectedFill : P.shapeFill;
    ctx.fill();
    ctx.lineWidth = selected ? 2.6 : 2;
    ctx.strokeStyle = color;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(c.x, c.y, selected ? 4.5 : 3.5, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = P.bg;
    ctx.stroke();

    if (!selected) return;

    line(s.center, { x: s.center.x + s.radius, y: s.center.y }, COLORS.selected, {
      dash: [5, 5], width: 1.5, alpha: 0.85
    });
    drawLabel('S', s.center, COLORS.selected, 9, -12);
    drawLabel(t('geo.radiusLabel', { r: fmt(s.radius) }),
      { x: s.center.x + s.radius / 2, y: s.center.y }, COLORS.selected, 5, -12);
  }

  function drawShape(s, selected) {
    if (isCircle(s)) {
      drawCircleShape(s, selected);
      return;
    }

    const pts = s.pts.map(toScreen);
    if (pts.length < 2) return;

    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = selected ? P.selectedFill : P.shapeFill;
    ctx.fill();
    ctx.lineJoin = 'round';
    ctx.lineWidth = selected ? 2.6 : 2;
    ctx.strokeStyle = selected ? COLORS.selected : COLORS.shape;
    ctx.stroke();

    if (!selected) return;

    s.pts.forEach(function (p, i) {
      const sp = toScreen(p);
      const r = (state.hoverVertex === i && state.hoverShapeId === s.id) ? 6.5 : 5;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
      ctx.fillStyle = P.bg;
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = COLORS.selected;
      ctx.stroke();
    });

    if (s.pts.length === 3) {
      const cen = centroidOf(s.pts);
      s.pts.forEach(function (p, i) {
        const dir = norm(sub(p, cen));
        drawLabel(VERTEX_NAMES[i], p, COLORS.shape, dir.x * 19, -dir.y * 19);
      });
    }
  }

  function drawGhost(g) {
    if (isCircle(g)) {
      const c = toScreen(g.center);
      const r = Math.max(g.radius, 0) * UNIT;
      ctx.save();
      ctx.beginPath();
      ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
      ctx.setLineDash([7, 6]);
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = COLORS.ghost;
      ctx.fillStyle = 'rgba(148, 163, 184, 0.07)';
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      return;
    }

    const pts = g.pts.map(toScreen);
    if (pts.length < 2) return;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.setLineDash([7, 6]);
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = COLORS.ghost;
    ctx.fillStyle = 'rgba(148, 163, 184, 0.07)';
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawDraft() {
    if (state.mode === 'circle') {
      drawCircleDraft();
      return;
    }
    if (state.mode !== 'draw' || !state.draft.length) return;
    const pts = state.draft.map(toScreen);

    if (pts.length > 1) {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = COLORS.draft;
      ctx.stroke();
    }

    if (state.pointer) {
      const last = pts[pts.length - 1];
      const cur = toScreen(state.pointer);
      ctx.save();
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(cur.x, cur.y);
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = 'rgba(79, 70, 229, 0.55)';
      ctx.stroke();
      ctx.restore();
    }

    state.draft.forEach(function (p, i) {
      const sp = toScreen(p);
      const isFirst = i === 0;
      const canClose = isFirst && state.draft.length >= 3;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, canClose ? 7 : 4.5, 0, Math.PI * 2);
      ctx.fillStyle = canClose ? P.bg : COLORS.draft;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = COLORS.draft;
      ctx.stroke();
      if (isFirst && state.draft.length >= 3) {
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 11, 0, Math.PI * 2);
        ctx.setLineDash([3, 4]);
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = 'rgba(79, 70, 229, 0.5)';
        ctx.stroke();
        ctx.setLineDash([]);
      }
    });
  }

  function drawCircleDraft() {
    const d = state.circleDraft;
    if (!d) return;
    const c = toScreen(d.center);
    const r = Math.max(d.radius, 0) * UNIT;

    if (r > 0.5) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
      ctx.setLineDash([7, 6]);
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = COLORS.draft;
      ctx.fillStyle = 'rgba(79, 70, 229, 0.06)';
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.beginPath();
    ctx.arc(c.x, c.y, 5, 0, Math.PI * 2);
    ctx.fillStyle = P.bg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = COLORS.draft;
    ctx.stroke();

    if (r > 0.5) {
      line(d.center, { x: d.center.x + d.radius, y: d.center.y }, COLORS.draft, {
        dash: [5, 5], width: 1.4, alpha: 0.8
      });
      drawScreenLabel(t('geo.radiusLabel', { r: fmt(d.radius) }),
        c.x + r / 2 + 6, c.y - 12, COLORS.draft);
    }
  }

  /* ---------- rýsování vlastností ---------- */
  function drawFeatures(s) {
    if (isCircle(s)) return;
    const f = state.features;
    const tri = s.pts.length === 3 ? triData(s.pts) : null;

    if (!tri) {
      if (f.centroid) drawMarker(centroidOf(s.pts), COLORS.centroid, 'T', 11, -11);
      return;
    }

    if (tri.area < 1e-9) {
      if (f.centroid) drawMarker(tri.centroid, COLORS.centroid, 'T', 10, -10);
      return;
    }

    if (f.sidebis) drawSideBisectors(tri);
    if (f.circum && tri.circum) drawCircumcircle(tri);
    if (f.anglebis) drawAngleBisectors(tri);
    if (f.altitudes) drawAltitudes(tri);
    if (f.centroid) drawMedians(tri);
    if (f.incircle) drawIncircle(tri);
  }

  function drawSideBisectors(tri) {
    const sides = [[tri.A, tri.B], [tri.B, tri.C], [tri.C, tri.A]];
    sides.forEach(function (side) {
      const m = mid(side[0], side[1]);
      const d = norm(sub(side[1], side[0]));
      const n = { x: -d.y, y: d.x };
      line(add(m, mul(n, -30)), add(m, mul(n, 30)), COLORS.sidebis, {
        dash: [5, 6], width: 1.4, alpha: 0.75
      });
    });
  }

  function drawCircumcircle(tri) {
    const c = toScreen(tri.circum);
    const r = tri.R * UNIT;
    ctx.save();
    ctx.beginPath();
    ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
    ctx.setLineDash([7, 6]);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = COLORS.circum;
    ctx.stroke();
    ctx.restore();
    drawMarker(tri.circum, COLORS.circum, 'S', 12, 20);
  }

  function drawIncircle(tri) {
    const c = toScreen(tri.incenter);
    const r = tri.r * UNIT;
    ctx.save();
    ctx.beginPath();
    ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
    ctx.setLineDash([7, 6]);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = COLORS.incircle;
    ctx.stroke();
    ctx.restore();
    drawMarker(tri.incenter, COLORS.incircle, 'I', -26, 20);
  }

  function drawMedians(tri) {
    const mids = [mid(tri.B, tri.C), mid(tri.C, tri.A), mid(tri.A, tri.B)];
    const vertices = [tri.A, tri.B, tri.C];

    vertices.forEach(function (v, i) {
      line(v, mids[i], COLORS.median, { dash: [6, 5], width: 1.7 });
      const m = toScreen(mids[i]);
      ctx.beginPath();
      ctx.arc(m.x, m.y, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = P.bg;
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = COLORS.median;
      ctx.stroke();
    });

    drawMarker(tri.centroid, COLORS.centroid, 'T', 10, -22);
  }

  function drawAltitudes(tri) {
    const sets = [
      [tri.A, tri.B, tri.C],
      [tri.B, tri.C, tri.A],
      [tri.C, tri.A, tri.B]
    ];

    sets.forEach(function (set) {
      const P = set[0];
      const Q = set[1];
      const R = set[2];
      const foot = footOfPerp(P, Q, R);
      line(P, foot, COLORS.altitude, { dash: [6, 5], width: 1.7 });

      const ab = sub(R, Q);
      const abLen2 = dot(ab, ab);
      if (abLen2 > 1e-12) {
        const t = dot(sub(foot, Q), ab) / abLen2;
        if (t < 0) {
          line(Q, foot, COLORS.altitude, { dash: [3, 5], width: 1.1, alpha: 0.55 });
        } else if (t > 1) {
          line(R, foot, COLORS.altitude, { dash: [3, 5], width: 1.1, alpha: 0.55 });
        }
      }

      const fs = toScreen(foot);
      ctx.beginPath();
      ctx.arc(fs.x, fs.y, 3, 0, Math.PI * 2);
      ctx.fillStyle = COLORS.altitude;
      ctx.fill();

      const sideDir = norm(sub(R, Q));
      const altDir = norm(sub(P, foot));
      drawRightAngle(foot, sideDir, altDir, COLORS.altitude);
    });

    if (tri.ortho) drawMarker(tri.ortho, COLORS.ortho, 'V', -26, -22);
  }

  function drawAngleBisectors(tri) {
    const sets = [
      [tri.A, tri.B, tri.C],
      [tri.B, tri.C, tri.A],
      [tri.C, tri.A, tri.B]
    ];

    sets.forEach(function (set) {
      const X = set[0];
      const P = set[1];
      const Q = set[2];
      const wp = dist(X, Q);
      const wq = dist(X, P);
      if (wp + wq < 1e-9) return;
      const D = {
        x: (wp * P.x + wq * Q.x) / (wp + wq),
        y: (wp * P.y + wq * Q.y) / (wp + wq)
      };
      line(X, D, COLORS.anglebis, { dash: [6, 5], width: 1.5, alpha: 0.9 });
      const ds = toScreen(D);
      ctx.beginPath();
      ctx.arc(ds.x, ds.y, 3, 0, Math.PI * 2);
      ctx.fillStyle = COLORS.anglebis;
      ctx.fill();
    });
  }

  function drawRightAngle(foot, sideDir, altDir, color) {
    const size = 10 / UNIT;
    const p1 = add(foot, mul(sideDir, size));
    const p2 = add(foot, mul(add(sideDir, altDir), size));
    const p3 = add(foot, mul(altDir, size));
    const s1 = toScreen(p1);
    const s2 = toScreen(p2);
    const s3 = toScreen(p3);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(s1.x, s1.y);
    ctx.lineTo(s2.x, s2.y);
    ctx.lineTo(s3.x, s3.y);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.restore();
  }

  function drawMarker(p, color, text, dx, dy) {
    const sp = toScreen(p);
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = P.bg;
    ctx.stroke();
    if (text) drawLabel(text, p, color, dx, dy);
  }

  function drawLabel(text, worldPt, color, dx, dy) {
    const p = toScreen(worldPt);
    drawScreenLabel(text, p.x + dx, p.y + dy, color);
  }

  function drawScreenLabel(text, x, y, color) {
    ctx.save();
    ctx.font = '700 12.5px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = P ? P.halo : 'rgba(255, 255, 255, 0.95)';
    ctx.lineJoin = 'round';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function line(a, b, color, opts) {
    opts = opts || {};
    const p = toScreen(a);
    const q = toScreen(b);
    ctx.save();
    ctx.beginPath();
    ctx.setLineDash(opts.dash || []);
    ctx.lineWidth = opts.width || 1.5;
    ctx.globalAlpha = opts.alpha == null ? 1 : opts.alpha;
    ctx.strokeStyle = color;
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(q.x, q.y);
    ctx.stroke();
    ctx.restore();
  }

  /* ---------- náhled transformace ---------- */
  function drawDragOverlay() {
    const d = state.drag;
    if (!d) return;

    if (d.kind === 'translate') {
      const end = { x: d.start.x + d.dx, y: d.start.y + d.dy };
      drawArrow(d.start, end, COLORS.vector,
        'v = (' + fmt(d.dx) + '; ' + fmt(d.dy) + ')');
      return;
    }

    if (d.kind === 'rotate') {
      const c = toScreen(d.center);
      const radius = dist(d.start, d.center) * UNIT;
      const a0 = Math.atan2(-(d.start.y - d.center.y), d.start.x - d.center.x);
      const a1 = a0 - d.angle;

      ctx.save();
      ctx.beginPath();
      ctx.arc(c.x, c.y, radius, a0, a1, d.angle > 0);
      ctx.setLineDash([5, 5]);
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = COLORS.vector;
      ctx.stroke();
      ctx.restore();

      const midA = a0 - d.angle / 2;
      const lx = c.x + Math.cos(midA) * (radius + 20);
      const ly = c.y + Math.sin(midA) * (radius + 20);
      drawScreenLabel('α = ' + fmt(d.angle * 180 / Math.PI) + '°', lx, ly, COLORS.vector);
      return;
    }

    if (d.kind === 'scale' && state.pointer) {
      const p = toScreen(state.pointer);
      drawScreenLabel('k = ' + fmt(d.k), p.x + 14, p.y - 14, COLORS.vector);
    }
  }

  function drawArrow(from, to, color, label) {
    const a = toScreen(from);
    const b = toScreen(to);
    const ang = Math.atan2(b.y - a.y, b.x - a.x);

    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();

    const size = 11;
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(b.x - size * Math.cos(ang - 0.42), b.y - size * Math.sin(ang - 0.42));
    ctx.lineTo(b.x - size * Math.cos(ang + 0.42), b.y - size * Math.sin(ang + 0.42));
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    if (label) {
      drawScreenLabel(label, (a.x + b.x) / 2 + 8, (a.y + b.y) / 2 - 12, color);
    }
  }

  /* ---------- panel výpočtů ---------- */
  function renderInfo() {
    const info = document.getElementById('geo-info');
    const badge = document.getElementById('shape-badge');
    if (!info || !badge) return;

    const s = getSelected();
    if (!s) {
      badge.textContent = t('geo.noShape');
      info.innerHTML = '<p class="empty-info">' + t('geo.emptyInfo') + '</p>';
      return;
    }

    if (isCircle(s)) {
      const radius = s.radius;
      const area = Math.PI * radius * radius;
      const circumference = 2 * Math.PI * radius;

      badge.textContent = t('geo.circle');

      let html = '<div class="stat-grid">';
      html += statTile(t('geo.stat.center'),
        '[' + fmt(s.center.x) + '; ' + fmt(s.center.y) + ']', t('geo.sub.coords'));
      html += statTile(t('geo.stat.radius'), fmt(radius) + ' ' + t('geo.unit'),
        t('geo.sub.radius'));
      html += statTile(t('geo.stat.diameter'), fmt(radius * 2) + ' ' + t('geo.unit'),
        t('geo.sub.diameter'));
      html += statTile(t('geo.stat.circumference'), fmt(circumference) + ' ' + t('geo.unit'),
        t('geo.sub.circumference'));
      html += statTile(t('geo.stat.area'), fmt(area) + ' ' + t('geo.unit2'),
        t('geo.sub.circleArea'));
      html += '</div>';

      html += '<p class="formula-line">' + t('geo.formula.circle', {
        cx: fmt(s.center.x), cy: fmt(s.center.y), r: fmt(radius)
      }) + '</p>';

      if (state.lastTransform) html += transformHTML(state.lastTransform);
      info.innerHTML = html;
      return;
    }

    const pts = s.pts;
    const isTri = pts.length === 3;
    const area = polygonArea(pts);
    const per = polygonPerimeter(pts);
    const cen = centroidOf(pts);

    badge.textContent = isTri
      ? t('geo.triangle')
      : t('geo.polygon', { n: pts.length });

    const vertexStr = pts.map(function (p, i) {
      return '<span class="vname">' + VERTEX_NAMES[i] + '</span>[' + fmt(p.x) + '; ' + fmt(p.y) + ']';
    }).join(' &nbsp; ');

    let html = '<div class="stat-grid">';
    html += statTile(t('geo.stat.vertices'), vertexStr, t('geo.sub.coords'));
    html += statTile(t('geo.stat.perimeter'), fmt(per) + ' ' + t('geo.unit'), t('geo.sub.perimeter'));
    html += statTile(t('geo.stat.area'), fmt(area) + ' ' + t('geo.unit2'),
      isTri ? t('geo.sub.areaTri') : t('geo.sub.areaPoly'));
    html += statTile(t('geo.stat.centroid'), '[' + fmt(cen.x) + '; ' + fmt(cen.y) + ']',
      isTri ? t('geo.sub.centroidTri') : t('geo.sub.centroidPoly'));
    html += '</div>';

    if (isTri && area > 1e-9) {
      const tri = triData(pts);
      html += '<h4 class="info-sub">' + t('geo.section.tri') + '</h4>';
      html += '<div class="stat-grid">';
      html += statTile(t('geo.stat.sides'),
        'a = ' + fmt(tri.a) + '<br>b = ' + fmt(tri.b) + '<br>c = ' + fmt(tri.c),
        t('geo.sub.sides'));
      html += statTile(t('geo.stat.altitudes'),
        'v<sub>a</sub> = ' + fmt(tri.va) + '<br>v<sub>b</sub> = ' + fmt(tri.vb) +
        '<br>v<sub>c</sub> = ' + fmt(tri.vc),
        t('geo.sub.altitudes'));
      if (tri.ortho) {
        html += statTile(t('geo.stat.ortho'), '[' + fmt(tri.ortho.x) + '; ' + fmt(tri.ortho.y) + ']',
          t('geo.sub.ortho'));
      }
      if (tri.circum) {
        html += statTile(t('geo.stat.circum'), '[' + fmt(tri.circum.x) + '; ' + fmt(tri.circum.y) + ']',
          t('geo.sub.circum', { r: fmt(tri.R) }));
      }
      html += statTile(t('geo.stat.incircle'), '[' + fmt(tri.incenter.x) + '; ' + fmt(tri.incenter.y) + ']',
        t('geo.sub.incircle', { r: fmt(tri.r) }));
      html += '</div>';

      html += '<p class="formula-line">' + t('geo.formula', {
        x1: fmt(pts[0].x), x2: fmt(pts[1].x), x3: fmt(pts[2].x),
        y1: fmt(pts[0].y), y2: fmt(pts[1].y), y3: fmt(pts[2].y),
        tx: fmt(cen.x), ty: fmt(cen.y)
      }) + '</p>';
    } else if (isTri) {
      html += '<p class="formula-line">' + t('geo.degenerate') + '</p>';
    }

    if (state.lastTransform) html += transformHTML(state.lastTransform);
    info.innerHTML = html;
  }

  function statTile(label, value, sub) {
    return '<div class="stat">' +
      '<span class="stat-label">' + label + '</span>' +
      '<span class="stat-value">' + value + '</span>' +
      (sub ? '<span class="stat-sub">' + sub + '</span>' : '') +
    '</div>';
  }

  function transformHTML(tr) {
    let title = '';
    if (tr.type === 'translate') {
      title = t('geo.transform.translate', { x: fmt(tr.vector.x), y: fmt(tr.vector.y) });
    } else if (tr.type === 'rotate') {
      title = t('geo.transform.rotate', {
        a: fmt(tr.angle), x: fmt(tr.center.x), y: fmt(tr.center.y)
      });
    } else {
      title = t('geo.transform.scale', {
        x: fmt(tr.center.x), y: fmt(tr.center.y), k: fmt(tr.k)
      });
    }

    const mapping = tr.circle
      ? t('geo.mapping.circle', {
          x1: fmt(tr.before.center.x), y1: fmt(tr.before.center.y),
          x2: fmt(tr.after.center.x), y2: fmt(tr.after.center.y),
          r1: fmt(tr.before.radius), r2: fmt(tr.after.radius)
        })
      : tr.before.map(function (p, i) {
          const after = tr.after[i] || p;
          return VERTEX_NAMES[i] + '[' + fmt(p.x) + '; ' + fmt(p.y) + '] → ' +
            VERTEX_NAMES[i] + '′[' + fmt(after.x) + '; ' + fmt(after.y) + ']';
        }).join('<br>');

    return '<div class="transform-note"><strong>' + title + '</strong>' +
      '<div class="mapping">' + mapping + '</div></div>';
  }

  /* ---------- uživatelské rozhraní ---------- */
  function modeName(mode) {
    return t('geo.' + mode);
  }

  function modeHint(mode) {
    return t('geo.hint.' + mode);
  }

  function byId(id) {
    return document.getElementById(id);
  }

  function numVal(el) {
    const v = parseFloat(String(el.value).replace(',', '.'));
    return isFinite(v) ? v : NaN;
  }

  function bindUI() {
    Array.from(document.querySelectorAll('.tool')).forEach(function (btn) {
      btn.addEventListener('click', function () { setMode(btn.dataset.mode); });
    });

    byId('finish-shape').addEventListener('click', finishDraft);
    byId('undo-point').addEventListener('click', undoDraftPoint);
    byId('cancel-draw').addEventListener('click', cancelDraft);

    byId('toggle-grid').addEventListener('change', function (e) {
      state.grid = e.target.checked;
      draw();
    });
    byId('toggle-snap').addEventListener('change', function (e) {
      state.snap = e.target.checked;
      updateUI();
      draw();
    });

    const featureMap = [
      ['f-centroid', 'centroid'],
      ['f-altitudes', 'altitudes'],
      ['f-circum', 'circum'],
      ['f-incircle', 'incircle'],
      ['f-sidebis', 'sidebis'],
      ['f-anglebis', 'anglebis']
    ];
    featureMap.forEach(function (pair) {
      byId(pair[0]).addEventListener('change', function (e) {
        state.features[pair[1]] = e.target.checked;
        draw();
      });
    });

    byId('apply-translate').addEventListener('click', applyTranslateNumeric);
    byId('apply-rotate').addEventListener('click', applyRotateNumeric);
    byId('apply-scale').addEventListener('click', applyScaleNumeric);
    byId('delete-shape').addEventListener('click', deleteSelected);
    byId('clear-canvas').addEventListener('click', clearAll);
    byId('undo').addEventListener('click', undo);

    const fsBtn = byId('toggle-fullscreen');
    if (fsBtn) fsBtn.addEventListener('click', toggleFullscreen);
  }

  function syncFeatureInputs() {
    byId('f-centroid').checked = state.features.centroid;
    byId('f-altitudes').checked = state.features.altitudes;
    byId('f-circum').checked = state.features.circum;
    byId('f-incircle').checked = state.features.incircle;
    byId('f-sidebis').checked = state.features.sidebis;
    byId('f-anglebis').checked = state.features.anglebis;
  }

  function setMode(mode) {
    if (!modeName(mode) || modeName(mode) === 'geo.' + mode) return;
    state.mode = mode;
    if (mode !== 'draw' && state.draft.length) state.draft = [];
    if (mode !== 'circle' && state.circleDraft) state.circleDraft = null;
    state.hoverVertex = -1;
    state.hoverShapeId = null;

    Array.from(document.querySelectorAll('.tool')).forEach(function (btn) {
      btn.classList.toggle('active', btn.dataset.mode === mode);
    });

    updateUI();
    draw();
  }

  function updateUI() {
    const hint = modeHint(state.mode);
    const sideHint = byId('mode-hint');
    const canvasHint = byId('canvas-hint');
    if (sideHint) sideHint.textContent = hint;
    if (canvasHint) {
      canvasHint.textContent = hint;
      canvasHint.classList.add('show');
      clearTimeout(hintTimer);
      hintTimer = setTimeout(function () {
        canvasHint.classList.remove('show');
      }, 6000);
    }

    const actions = byId('draw-actions');
    if (actions) actions.hidden = state.mode !== 'draw';

    updateDrawActions();
    updateBadge();
  }

  function updateDrawActions() {
    const finish = byId('finish-shape');
    const undoBtn = byId('undo-point');
    const cancelBtn = byId('cancel-draw');
    if (!finish) return;
    finish.disabled = state.draft.length < 3;
    undoBtn.disabled = state.draft.length === 0;
    cancelBtn.disabled = state.draft.length === 0;
  }

  function updateBadge() {
    const el = byId('canvas-badge');
    if (!el) return;
    let text = t('geo.mode') + ': ' + modeName(state.mode);
    if (state.pointer) {
      text += ' · x ' + fmt(state.pointer.x) + ' · y ' + fmt(state.pointer.y);
    }
    if (state.snap) text += ' · ' + t('geo.snapShort');
    el.textContent = text;
  }

  function updateCursor(raw) {
    if (!canvas) return;
    if (state.drag) {
      canvas.style.cursor = 'grabbing';
      return;
    }
    if (state.mode === 'draw') {
      canvas.style.cursor = 'crosshair';
      return;
    }
    if (state.mode === 'circle') {
      canvas.style.cursor = 'crosshair';
      return;
    }
    if (state.mode === 'select') {
      const hovered = findVertexAt(raw);
      if (hovered) {
        canvas.style.cursor = 'grab';
        return;
      }
      canvas.style.cursor = hitShape(raw) ? 'pointer' : 'default';
      return;
    }
    canvas.style.cursor = findVertexAt(raw) ? 'grab' : (hitShape(raw) ? 'grab' : 'default');
  }

  /* ---------- kreslení tvaru ---------- */
  function finishDraft() {
    if (state.draft.length < 3) {
      toast(t('geo.toast.need3'));
      return;
    }
    pushHistory({ key: 'geo.history.create' });
    const shape = {
      id: state.nextId++,
      pts: state.draft.map(function (p) { return { x: p.x, y: p.y }; })
    };
    state.shapes.push(shape);
    state.selected = shape.id;
    state.draft = [];
    state.ghost = null;
    state.lastTransform = null;
    commitHistory();
    setMode('select');
    renderInfo();
    toast(t('geo.toast.created'));
  }

  function circleRadius(center, p) {
    const radius = dist(center, p);
    return state.snap ? Math.max(0, Math.round(radius)) : radius;
  }

  function finishCircle() {
    const draft = state.circleDraft;
    state.circleDraft = null;
    if (!draft || draft.radius < 0.25) {
      toast(t('geo.toast.circleRadius'));
      draw();
      return;
    }

    pushHistory({ key: 'geo.history.createCircle', params: { r: draft.radius } });
    const shape = {
      id: state.nextId++,
      type: 'circle',
      center: { x: draft.center.x, y: draft.center.y },
      radius: draft.radius
    };
    state.shapes.push(shape);
    state.selected = shape.id;
    state.ghost = null;
    state.lastTransform = null;
    commitHistory();
    setMode('select');
    renderInfo();
    draw();
    toast(t('geo.toast.circleCreated', { r: fmt(shape.radius) }));
  }

  function cancelCircleDraft() {
    if (!state.circleDraft) return;
    state.circleDraft = null;
    draw();
  }

  function undoDraftPoint() {
    if (!state.draft.length) return;
    state.draft.pop();
    updateDrawActions();
    draw();
  }

  function cancelDraft() {
    if (!state.draft.length) return;
    state.draft = [];
    updateDrawActions();
    draw();
  }

  /* ---------- transformace ---------- */
  function getTransformCenter() {
    const s = getSelected();
    if (!s) return null;
    const mode = byId('center-mode').value;
    if (mode === 'origin') return { x: 0, y: 0 };
    if (mode === 'vertex') {
      return isCircle(s) ? shapeCenter(s) : { x: s.pts[0].x, y: s.pts[0].y };
    }
    return shapeCenter(s);
  }

  function applyTranslateNumeric() {
    const s = getSelected();
    if (!s) { toast(t('geo.toast.selectFirst')); return; }
    const dx = numVal(byId('dx'));
    const dy = numVal(byId('dy'));
    if (!isFinite(dx) || !isFinite(dy)) { toast(t('geo.toast.badNumbers')); return; }
    if (dx === 0 && dy === 0) { toast(t('geo.toast.zeroVector')); return; }

    pushHistory({ key: 'geo.history.translate', params: { x: dx, y: dy } });
    const beforeShape = cloneShape(s);
    const before = transformState(beforeShape);
    translateShape(s, beforeShape, dx, dy);
    state.ghost = beforeShape;
    state.lastTransform = {
      type: 'translate',
      circle: isCircle(s),
      before: before,
      after: transformState(s),
      vector: { x: dx, y: dy }
    };
    commitHistory();
    draw();
    renderInfo();
  }

  function applyRotateNumeric() {
    const s = getSelected();
    if (!s) { toast(t('geo.toast.selectFirst')); return; }
    const angle = numVal(byId('angle'));
    const center = getTransformCenter();
    if (!isFinite(angle) || angle === 0) { toast(t('geo.toast.zeroAngle')); return; }

    const rad = angle * Math.PI / 180;
    pushHistory({ key: 'geo.history.rotate', params: { a: angle } });
    const beforeShape = cloneShape(s);
    const before = transformState(beforeShape);
    rotateShape(s, beforeShape, center, rad);
    state.ghost = beforeShape;
    state.lastTransform = {
      type: 'rotate',
      circle: isCircle(s),
      before: before,
      after: transformState(s),
      angle: angle,
      center: center
    };
    commitHistory();
    draw();
    renderInfo();
  }

  function applyScaleNumeric() {
    const s = getSelected();
    if (!s) { toast(t('geo.toast.selectFirst')); return; }
    const k = numVal(byId('scale-k'));
    const center = getTransformCenter();
    if (!isFinite(k) || k <= 0) { toast(t('geo.toast.scalePositive')); return; }
    if (Math.abs(k - 1) < 1e-9) { toast(t('geo.toast.scaleOne')); return; }

    pushHistory({ key: 'geo.history.scale', params: { k: k } });
    const beforeShape = cloneShape(s);
    const before = transformState(beforeShape);
    scaleShape(s, beforeShape, center, k);
    state.ghost = beforeShape;
    state.lastTransform = {
      type: 'scale',
      circle: isCircle(s),
      before: before,
      after: transformState(s),
      k: k,
      center: center
    };
    commitHistory();
    draw();
    renderInfo();
  }

  /* ---------- historie a mazání ---------- */
  function snapshotState() {
    return {
      shapes: state.shapes.map(cloneShape),
      selected: state.selected
    };
  }

  function restoreSnapshot(snapshot) {
    state.shapes = snapshot.shapes.map(cloneShape);
    state.selected = snapshot.selected;
  }

  function pushHistory(action) {
    state.history.push({
      before: snapshotState(),
      after: null,
      action: action || { key: 'geo.history.edit' }
    });
    if (state.history.length > 60) state.history.shift();
  }

  function commitHistory(action) {
    const entry = state.history[state.history.length - 1];
    if (!entry) return;
    entry.after = snapshotState();
    if (action) entry.action = action;
    renderHistory();
  }

  function historyLabel(action) {
    const raw = (action && action.params) || {};
    const params = {};
    Object.keys(raw).forEach(function (key) {
      params[key] = typeof raw[key] === 'number' ? fmt(raw[key]) : raw[key];
    });
    return t((action && action.key) || 'geo.history.edit', params);
  }

  function renderHistory() {
    const list = byId('geo-history-list');
    if (!list) return;
    if (!state.history.length) {
      list.innerHTML = '<p class="empty-mini">' + t('geo.historyEmpty') + '</p>';
      return;
    }

    const items = [];
    for (let i = state.history.length - 1; i >= 0; i--) {
      const label = historyLabel(state.history[i].action);
      items.push('<button class="chip history-item" type="button" data-index="' + i + '"' +
        ' title="' + t('geo.historyHint') + '" aria-label="' + label + '">' +
        '<span class="history-index">' + (i + 1) + '</span>' +
        '<span>' + label + '</span>' +
      '</button>');
    }
    list.innerHTML = items.join('');

    Array.from(list.querySelectorAll('.history-item')).forEach(function (btn) {
      btn.addEventListener('click', function () {
        restoreHistory(Number(btn.dataset.index));
      });
    });
  }

  function restoreHistory(index) {
    const entry = state.history[index];
    if (!entry || !entry.after) return;
    restoreSnapshot(entry.after);
    state.history = state.history.slice(0, index + 1);
    state.ghost = null;
    state.lastTransform = null;
    state.drag = null;
    state.draft = [];
    state.circleDraft = null;
    state.pointer = null;
    renderInfo();
    updateUI();
    draw();
    renderHistory();
    toast(t('geo.toast.historyRestored'));
  }

  function undo() {
    const prev = state.history.pop();
    if (!prev) { toast(t('geo.toast.nothingUndo')); return; }
    restoreSnapshot(prev.before);
    state.ghost = null;
    state.lastTransform = null;
    state.drag = null;
    state.draft = [];
    state.circleDraft = null;
    renderInfo();
    updateUI();
    draw();
    renderHistory();
  }

  function deleteSelected() {
    const s = getSelected();
    if (!s) { toast(t('geo.toast.noShapeDelete')); return; }
    pushHistory({ key: 'geo.history.delete' });
    state.shapes = state.shapes.filter(function (x) { return x !== s; });
    state.selected = null;
    state.ghost = null;
    state.lastTransform = null;
    commitHistory();
    renderInfo();
    draw();
  }

  function clearAll() {
    if (!state.shapes.length) { toast(t('geo.toast.alreadyEmpty')); return; }
    pushHistory({ key: 'geo.history.clear' });
    state.shapes = [];
    state.selected = null;
    state.ghost = null;
    state.lastTransform = null;
    state.draft = [];
    state.circleDraft = null;
    commitHistory();
    renderInfo();
    updateUI();
    draw();
  }

  function toast(msg) {
    const el = byId('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2300);
  }

  /* ---------- interakce s plátnem ---------- */
  function hitShape(p) {
    for (let i = state.shapes.length - 1; i >= 0; i--) {
      const s = state.shapes[i];
      if (isCircle(s)) {
        if (dist(p, s.center) <= s.radius + 10 / UNIT) return s;
      } else if (pointInPolygon(p, s.pts)) {
        return s;
      }
    }
    return null;
  }

  function hitVertex(shape, p) {
    if (isCircle(shape)) return -1;
    const tol = 12 / UNIT;
    for (let i = 0; i < shape.pts.length; i++) {
      if (dist(p, shape.pts[i]) <= tol) return i;
    }
    return -1;
  }

  function findVertexAt(p) {
    for (let i = state.shapes.length - 1; i >= 0; i--) {
      const shape = state.shapes[i];
      const index = hitVertex(shape, p);
      if (index >= 0) return { shape: shape, index: index };
    }
    return null;
  }

  function closestOnSegment(p, a, b) {
    const ab = sub(b, a);
    const l2 = dot(ab, ab);
    if (l2 < 1e-12) return { point: a, distance: dist(p, a) };
    let t = dot(sub(p, a), ab) / l2;
    t = Math.max(0, Math.min(1, t));
    const point = add(a, mul(ab, t));
    return { point: point, distance: dist(p, point) };
  }

  function findEdgeAt(p) {
    const tol = 12 / UNIT;
    let best = null;
    for (let i = state.shapes.length - 1; i >= 0; i--) {
      const shape = state.shapes[i];
      if (isCircle(shape)) continue;
      for (let j = 0; j < shape.pts.length; j++) {
        const k = (j + 1) % shape.pts.length;
        const hit = closestOnSegment(p, shape.pts[j], shape.pts[k]);
        if (hit.distance <= tol && (!best || hit.distance < best.distance)) {
          best = { shape: shape, index: j, point: hit.point, distance: hit.distance };
        }
      }
    }
    return best;
  }

  function addVertexOnEdge(edge) {
    pushHistory({ key: 'geo.history.vertexAdd' });
    const point = snapPoint(edge.point);
    edge.shape.pts.splice(edge.index + 1, 0, { x: point.x, y: point.y });
    state.selected = edge.shape.id;
    state.ghost = null;
    state.lastTransform = null;
    commitHistory();
    renderInfo();
    draw();
    toast(t('geo.toast.vertexAdded'));
  }

  function deleteVertexAt(found) {
    if (found.shape.pts.length <= 3) {
      toast(t('geo.toast.vertexMin'));
      return;
    }
    pushHistory({ key: 'geo.history.vertexDelete' });
    found.shape.pts.splice(found.index, 1);
    state.selected = found.shape.id;
    state.ghost = null;
    state.lastTransform = null;
    state.hoverVertex = -1;
    commitHistory();
    renderInfo();
    draw();
    toast(t('geo.toast.vertexRemoved'));
  }

  function bindCanvas() {
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('dblclick', onDoubleClick);
    canvas.addEventListener('pointerleave', function () {
      if (state.drag) return;
      state.pointer = null;
      state.hoverVertex = -1;
      state.hoverShapeId = null;
      draw();
    });
  }

  function onDoubleClick(e) {
    if (state.mode === 'draw' || state.mode === 'circle') return;
    const raw = eventWorld(e);
    if (findVertexAt(raw)) return;
    const edge = findEdgeAt(raw);
    if (edge) {
      e.preventDefault();
      addVertexOnEdge(edge);
    }
  }

  function onPointerDown(e) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch (err) {
      /* syntetické události nemají aktivní pointer — nevadí */
    }

    const raw = eventWorld(e);
    const p = snapPoint(raw);
    state.pointer = p;

    if (state.mode === 'draw') {
      if (state.draft.length >= 3 && dist(raw, state.draft[0]) <= 14 / UNIT) {
        finishDraft();
        return;
      }
      const last = state.draft[state.draft.length - 1];
      if (last && dist(p, last) < 1e-6) return;
      state.draft.push({ x: p.x, y: p.y });
      updateDrawActions();
      draw();
      return;
    }

    if (state.mode === 'circle') {
      state.circleDraft = { center: { x: p.x, y: p.y }, radius: 0 };
      state.ghost = null;
      state.lastTransform = null;
      draw();
      return;
    }

    const hit = hitShape(raw);
    const vertexHit = findVertexAt(raw);

    if (vertexHit) {
      if (e.altKey) {
        deleteVertexAt(vertexHit);
        return;
      }
      state.selected = vertexHit.shape.id;
      pushHistory({ key: 'geo.history.vertexMove' });
      state.drag = {
        kind: 'vertex',
        shape: vertexHit.shape,
        index: vertexHit.index,
        snapshot: clonePts(vertexHit.shape.pts),
        moved: false
      };
      state.ghost = null;
      state.lastTransform = null;
      renderInfo();
      draw();
      return;
    }

    if (state.mode === 'select') {
      if (hit) {
        state.selected = hit.id;
        pushHistory({ key: 'geo.history.move' });
        state.drag = {
          kind: 'move',
          shape: hit,
          start: p,
          snapshot: cloneShape(hit),
          moved: false
        };
        state.ghost = null;
        state.lastTransform = null;
        renderInfo();
        draw();
        return;
      }

      state.selected = null;
      state.ghost = null;
      state.lastTransform = null;
      renderInfo();
      draw();
      return;
    }

    if (!hit) {
      state.selected = null;
      state.ghost = null;
      state.lastTransform = null;
      renderInfo();
      draw();
      return;
    }

    state.selected = hit.id;
    state.ghost = null;
    state.lastTransform = null;

    if (state.mode === 'translate') {
      pushHistory({ key: 'geo.history.translate', params: { x: 0, y: 0 } });
      state.drag = {
        kind: 'translate',
        shape: hit,
        start: p,
        dx: 0,
        dy: 0,
        snapshot: cloneShape(hit),
        moved: false
      };
    } else if (state.mode === 'rotate') {
      const center = shapeCenter(hit);
      const a0 = Math.atan2(p.y - center.y, p.x - center.x);
      pushHistory({ key: 'geo.history.rotate', params: { a: 0 } });
      state.drag = {
        kind: 'rotate',
        shape: hit,
        center: center,
        start: p,
        startAngle: a0,
        angle: 0,
        snapshot: cloneShape(hit),
        moved: false
      };
    } else if (state.mode === 'scale') {
      const center = shapeCenter(hit);
      const d0 = Math.max(dist(p, center), 0.001);
      pushHistory({ key: 'geo.history.scale', params: { k: 1 } });
      state.drag = {
        kind: 'scale',
        shape: hit,
        center: center,
        startDist: d0,
        k: 1,
        snapshot: cloneShape(hit),
        moved: false
      };
    }

    renderInfo();
    draw();
  }

  function onPointerMove(e) {
    const raw = eventWorld(e);

    if (state.mode === 'circle' && state.circleDraft) {
      state.pointer = raw;
      state.circleDraft.radius = circleRadius(state.circleDraft.center, raw);
      updateCursor(raw);
      draw();
      return;
    }

    if (!state.drag) {
      state.pointer = state.mode === 'draw' ? snapPoint(raw) : raw;
      const hover = state.mode === 'draw' ? null : findVertexAt(raw);
      state.hoverVertex = hover ? hover.index : -1;
      state.hoverShapeId = hover ? hover.shape.id : null;
      updateCursor(raw);
      draw();
      return;
    }

    const d = state.drag;
    state.pointer = raw;
    const p = snapPoint(raw);

    if (d.kind === 'vertex') {
      const q = e.shiftKey ? raw : p;
      d.shape.pts[d.index] = { x: q.x, y: q.y };
      d.moved = dist(q, d.snapshot[d.index]) > 1e-9;
    } else if (d.kind === 'move') {
      let dx = p.x - d.start.x;
      let dy = p.y - d.start.y;
      if (state.snap) {
        dx = Math.round(dx);
        dy = Math.round(dy);
      }
      d.moved = Math.abs(dx) > 1e-9 || Math.abs(dy) > 1e-9;
      translateShape(d.shape, d.snapshot, dx, dy);
    } else if (d.kind === 'translate') {
      let dx = p.x - d.start.x;
      let dy = p.y - d.start.y;
      if (state.snap) {
        dx = Math.round(dx);
        dy = Math.round(dy);
      }
      d.dx = dx;
      d.dy = dy;
      d.moved = Math.abs(dx) > 1e-9 || Math.abs(dy) > 1e-9;
      translateShape(d.shape, d.snapshot, dx, dy);
      state.ghost = cloneShape(d.snapshot);
    } else if (d.kind === 'rotate') {
      let a = Math.atan2(raw.y - d.center.y, raw.x - d.center.x);
      let delta = a - d.startAngle;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      d.angle = delta;
      d.moved = Math.abs(delta) > 1e-4;
      rotateShape(d.shape, d.snapshot, d.center, delta);
      state.ghost = cloneShape(d.snapshot);
    } else if (d.kind === 'scale') {
      const dd = dist(raw, d.center);
      let k = dd / d.startDist;
      k = Math.max(0.1, Math.min(10, k));
      d.k = k;
      d.moved = Math.abs(k - 1) > 1e-4;
      scaleShape(d.shape, d.snapshot, d.center, k);
      state.ghost = cloneShape(d.snapshot);
    }

    updateCursor(raw);
    draw();
  }

  function onPointerUp(e) {
    if (state.circleDraft) {
      state.circleDraft.radius = circleRadius(state.circleDraft.center, eventWorld(e));
      finishCircle();
      return;
    }

    const d = state.drag;
    if (!d) return;
    state.drag = null;

    if (!d.moved) {
      state.history.pop();
      state.ghost = null;
      renderHistory();
      updateCursor(eventWorld(e));
      draw();
      return;
    }

    const circle = isCircle(d.shape);
    const before = d.kind === 'vertex' ? d.snapshot : transformState(d.snapshot);
    const after = d.kind === 'vertex' ? clonePts(d.shape.pts) : transformState(d.shape);

    if (d.kind === 'translate') {
      state.lastTransform = {
        type: 'translate',
        circle: circle,
        before: before,
        after: after,
        vector: { x: d.dx, y: d.dy }
      };
      state.ghost = cloneShape(d.snapshot);
    } else if (d.kind === 'move') {
      const beforeCenter = shapeCenter(d.snapshot);
      const afterCenter = shapeCenter(d.shape);
      state.lastTransform = {
        type: 'translate',
        circle: circle,
        before: before,
        after: after,
        vector: {
          x: afterCenter.x - beforeCenter.x,
          y: afterCenter.y - beforeCenter.y
        }
      };
      state.ghost = cloneShape(d.snapshot);
    } else if (d.kind === 'rotate') {
      state.lastTransform = {
        type: 'rotate',
        circle: circle,
        before: before,
        after: after,
        angle: d.angle * 180 / Math.PI,
        center: d.center
      };
      state.ghost = cloneShape(d.snapshot);
    } else if (d.kind === 'scale') {
      state.lastTransform = {
        type: 'scale',
        circle: circle,
        before: before,
        after: after,
        k: d.k,
        center: d.center
      };
      state.ghost = cloneShape(d.snapshot);
    } else {
      state.ghost = null;
      state.lastTransform = null;
    }

    if (d.kind === 'vertex') {
      const point = d.shape.pts[d.index] || { x: 0, y: 0 };
      commitHistory({
        key: 'geo.history.vertexMove',
        params: {
          name: VERTEX_NAMES[d.index] || String(d.index + 1),
          x: point.x,
          y: point.y
        }
      });
    } else if (d.kind === 'move') {
      const beforeCenter = shapeCenter(d.snapshot);
      const afterCenter = shapeCenter(d.shape);
      commitHistory({
        key: 'geo.history.move',
        params: {
          x: afterCenter.x - beforeCenter.x,
          y: afterCenter.y - beforeCenter.y
        }
      });
    } else if (d.kind === 'translate') {
      commitHistory({ key: 'geo.history.translate', params: { x: d.dx, y: d.dy } });
    } else if (d.kind === 'rotate') {
      commitHistory({ key: 'geo.history.rotate', params: { a: d.angle * 180 / Math.PI } });
    } else if (d.kind === 'scale') {
      commitHistory({ key: 'geo.history.scale', params: { k: d.k } });
    } else {
      commitHistory();
    }

    updateCursor(eventWorld(e));
    renderInfo();
    draw();
  }

  function bindKeyboard() {
    document.addEventListener('keydown', function (e) {
      const page = byId('page-geometry');
      if (!page || !page.classList.contains('active')) return;

      const tag = (document.activeElement && document.activeElement.tagName || '').toLowerCase();
      const typing = tag === 'input' || tag === 'select' || tag === 'textarea';

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !typing) {
        e.preventDefault();
        undo();
        return;
      }
      if (!typing && (e.key === 'f' || e.key === 'F')) {
        e.preventDefault();
        toggleFullscreen();
        return;
      }
      if (!typing && (e.key === 'Delete' || e.key === 'Backspace')) {
        if (state.selected != null) {
          e.preventDefault();
          deleteSelected();
        }
        return;
      }
      if (e.key === 'Escape') {
        if (state.mode === 'circle' && state.circleDraft) {
          cancelCircleDraft();
          return;
        }
        if (state.mode === 'draw' && state.draft.length) {
          cancelDraft();
        }
        return;
      }
      if (e.key === 'Enter' && state.mode === 'draw' && state.draft.length >= 3 && !typing) {
        finishDraft();
      }
    });
  }

  function refresh() {
    updateUI();
    updateFullscreenUI();
    renderInfo();
    renderHistory();
    draw();
  }

  window.MatikaGeometry = { init: init, resize: resize, refresh: refresh };
})();
