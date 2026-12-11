import { PEARL_CATALOG } from './catalog.js?v=4';
import { PearlLusterEngine } from './lusterCanvas.js?v=4';

const STORAGE_KEY = 'shanxiahu_pearl_bag_v1';

const state = {
  mode: 'hero', // 'hero' | 'zooming' | 'macro'
  hoveredId: null,
  activePieceId: null,
  guidesPinned: false,
  isXray: false,
  bagOpen: false,
  activeMacroSlot: 'A',
  macroOpenedAt: 0,
  bag: loadBag(),
};

// DOM References
const dom = {
  body: document.body,
  heroParallax: document.getElementById('heroParallax'),
  heroFrame: document.getElementById('heroFrame'),
  heroDayImg: document.getElementById('heroDayImg'),
  hotspotSvg: document.getElementById('hotspotSvg'),
  xrayOverlay: document.getElementById('xrayOverlay'),
  heroLusterCanvas: document.getElementById('heroLusterCanvas'),
  macroLusterCanvas: document.getElementById('macroLusterCanvas'),

  macroStage: document.getElementById('macroStage'),
  macroScrim: document.getElementById('macroScrim'),
  macroImgA: document.getElementById('macroImgA'),
  macroImgB: document.getElementById('macroImgB'),
  detailPanel: document.getElementById('detailPanel'),
  detailIndex: document.getElementById('detailIndex'),
  detailCategory: document.getElementById('detailCategory'),
  detailTitle: document.getElementById('detailTitle'),
  detailSubtitle: document.getElementById('detailSubtitle'),
  detailDesc: document.getElementById('detailDesc'),
  specBrand: document.getElementById('specBrand'),
  specOrigin: document.getElementById('specOrigin'),
  specGrade: document.getElementById('specGrade'),
  specMetal: document.getElementById('specMetal'),
  specPrice: document.getElementById('specPrice'),

  addToBagBtn: document.getElementById('addToBagBtn'),
  returnHeroBtn: document.getElementById('returnHeroBtn'),
  prevPieceBtn: document.getElementById('prevPieceBtn'),
  nextPieceBtn: document.getElementById('nextPieceBtn'),

  brandHomeBtn: document.getElementById('brandHomeBtn'),
  hoverBanner: document.getElementById('hoverBanner'),
  hoverTitle: document.getElementById('hoverTitle'),
  hoverMeta: document.getElementById('hoverMeta'),
  bagOpenBtn: document.getElementById('bagOpenBtn'),
  bagCount: document.getElementById('bagCount'),

  thumbTray: document.getElementById('thumbTray'),
  guideToggleBtn: document.getElementById('guideToggleBtn'),
  guideToggleLabel: document.getElementById('guideToggleLabel'),

  bagBackdrop: document.getElementById('bagBackdrop'),
  bagDrawer: document.getElementById('bagDrawer'),
  bagCloseBtn: document.getElementById('bagCloseBtn'),
  bagItems: document.getElementById('bagItems'),
  bagSubtotal: document.getElementById('bagSubtotal'),
  checkoutBtn: document.getElementById('checkoutBtn'),
  checkoutNote: document.getElementById('checkoutNote'),
};

const lusterEngine = new PearlLusterEngine(
  dom.heroLusterCanvas,
  dom.macroLusterCanvas,
  PEARL_CATALOG
);

// =========================================================
// INITIALIZATION
// =========================================================
function init() {
  buildHotspots();
  buildThumbTray();
  buildXrayOverlay();
  bindEvents();
  renderBag();
  lusterEngine.start();

  // Gentle 3.2-second introductory pulse of guide rings so first-time visitors
  // immediately sense all 6 clickable pearls, then restore ultra-clean stage
  dom.hotspotSvg.classList.add('show-guides');
  setTimeout(() => {
    if (!state.guidesPinned) {
      dom.hotspotSvg.classList.remove('show-guides');
    }
  }, 3200);

  // Preload night hero + all 6 4K macros in the background once day hero loads
  preloadHighResAssets();
}

function preloadHighResAssets() {
  const triggerPreload = () => {
    const urls = PEARL_CATALOG.map((p) => p.macroImage);
    urls.forEach((src) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
    });
  };
  if (dom.heroDayImg.complete) {
    setTimeout(triggerPreload, 300);
  } else {
    dom.heroDayImg.addEventListener('load', () => setTimeout(triggerPreload, 300), { once: true });
  }
}

// =========================================================
// BUILD SVG HIT-ZONES, THUMB TRAY & SPACEBAR X-RAY OVERLAY
// =========================================================
function buildHotspots() {
  const svgNS = 'http://www.w3.org/2000/svg';
  dom.hotspotSvg.innerHTML = '';

  PEARL_CATALOG.forEach((piece) => {
    const pts = piece.polygon.map(([x, y]) => `${(x * 16).toFixed(1)},${(y * 9).toFixed(1)}`).join(' ');

    const poly = document.createElementNS(svgNS, 'polygon');
    poly.setAttribute('points', pts);
    poly.setAttribute('class', 'hotspot-hit');
    poly.setAttribute('data-piece-id', piece.id);
    poly.setAttribute('role', 'button');
    poly.setAttribute('tabindex', '0');
    poly.setAttribute('aria-label', `${piece.name}，${piece.brand}，${piece.priceFormatted}，点击查看微距详情`);

    poly.addEventListener('mouseenter', () => setHoveredPiece(piece.id));
    poly.addEventListener('mouseleave', () => setHoveredPiece(null));
    poly.addEventListener('focus', () => setHoveredPiece(piece.id));
    poly.addEventListener('blur', () => setHoveredPiece(null));
    poly.addEventListener('click', () => {
      poly.blur();
      openMacro(piece.id);
    });
    poly.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openMacro(piece.id);
      }
    });

    // Prominent high-contrast gold-rimmed dual-ripple jeweler's beacon
    const cx = (piece.center.x * 16).toFixed(1);
    const cy = (piece.center.y * 9).toFixed(1);

    const g = document.createElementNS(svgNS, 'g');
    g.setAttribute('class', 'guide-group');
    g.setAttribute('data-guide-id', piece.id);

    const ripple1 = document.createElementNS(svgNS, 'circle');
    ripple1.setAttribute('cx', cx);
    ripple1.setAttribute('cy', cy);
    ripple1.setAttribute('r', '13');
    ripple1.setAttribute('class', 'guide-ripple');

    const ripple2 = document.createElementNS(svgNS, 'circle');
    ripple2.setAttribute('cx', cx);
    ripple2.setAttribute('cy', cy);
    ripple2.setAttribute('r', '13');
    ripple2.setAttribute('class', 'guide-ripple guide-ripple--delay');

    const backdrop = document.createElementNS(svgNS, 'circle');
    backdrop.setAttribute('cx', cx);
    backdrop.setAttribute('cy', cy);
    backdrop.setAttribute('r', '11.5');
    backdrop.setAttribute('class', 'guide-backdrop');

    const core = document.createElementNS(svgNS, 'circle');
    core.setAttribute('cx', cx);
    core.setAttribute('cy', cy);
    core.setAttribute('r', '4.3');
    core.setAttribute('class', 'guide-core');

    g.appendChild(ripple1);
    g.appendChild(ripple2);
    g.appendChild(backdrop);
    g.appendChild(core);

    dom.hotspotSvg.appendChild(poly);
    dom.hotspotSvg.appendChild(g);
  });
}

function buildThumbTray() {
  dom.thumbTray.innerHTML = '';
  PEARL_CATALOG.forEach((piece) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'thumb-item';
    btn.dataset.pieceId = piece.id;
    btn.title = `${piece.name} · ${piece.priceFormatted}`;
    btn.setAttribute('aria-label', `查看${piece.name}微距详情`);

    const img = document.createElement('img');
    img.src = piece.thumbImage;
    img.alt = piece.name;
    img.draggable = false;
    btn.appendChild(img);

    btn.addEventListener('mouseenter', () => setHoveredPiece(piece.id));
    btn.addEventListener('mouseleave', () => setHoveredPiece(null));
    btn.addEventListener('click', () => openMacro(piece.id));

    dom.thumbTray.appendChild(btn);
  });
}

function buildXrayOverlay() {
  const svgNS = 'http://www.w3.org/2000/svg';
  const linesSvg = document.createElementNS(svgNS, 'svg');
  linesSvg.setAttribute('viewBox', '0 0 1600 900');
  linesSvg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  linesSvg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';

  dom.xrayOverlay.innerHTML = '';
  dom.xrayOverlay.appendChild(linesSvg);

  // Clamp tag X within the currently visible slice of the 16:9 cover stage
  const frameRect = dom.heroFrame.getBoundingClientRect();
  const minVisiblePct = frameRect.width > 0 ? Math.max(4, ((-frameRect.left + 110) / frameRect.width) * 100) : 8;
  const maxVisiblePct =
    frameRect.width > 0 ? Math.min(94, ((window.innerWidth - frameRect.left - 110) / frameRect.width) * 100) : 88;

  PEARL_CATALOG.forEach((piece) => {
    const clampedX = Math.max(minVisiblePct, Math.min(maxVisiblePct, piece.xrayPos.x));
    const x1 = piece.center.x * 16;
    const y1 = piece.center.y * 9;
    const x2 = clampedX * 16;
    const y2 = piece.xrayPos.y * 9;
    const midX = x1 + (x2 - x1) * 0.45;

    const polyline = document.createElementNS(svgNS, 'polyline');
    polyline.setAttribute('points', `${x1},${y1} ${midX},${y2} ${x2},${y2}`);
    polyline.setAttribute('fill', 'none');
    polyline.setAttribute('stroke', 'rgba(228, 201, 155, 0.65)');
    polyline.setAttribute('stroke-width', '1');
    linesSvg.appendChild(polyline);

    const dot = document.createElementNS(svgNS, 'circle');
    dot.setAttribute('cx', x1);
    dot.setAttribute('cy', y1);
    dot.setAttribute('r', '4');
    dot.setAttribute('fill', '#e4c99b');
    linesSvg.appendChild(dot);

    const tag = document.createElement('div');
    tag.className = 'xray-tag';
    tag.style.left = `${clampedX}%`;
    tag.style.top = `${piece.xrayPos.y}%`;
    tag.innerHTML = `
      <span class="xray-tag__spec">${piece.caliper} · ${piece.brand.split(' ')[0]}</span>
      <span class="xray-tag__name">${piece.name}</span>
      <span class="xray-tag__price">${piece.priceFormatted}</span>
    `;
    dom.xrayOverlay.appendChild(tag);
  });
}

// =========================================================
// INTERACTIVE STATE HANDLERS
// =========================================================
function setHoveredPiece(id) {
  state.hoveredId = id;
  lusterEngine.setHovered(id);
  dom.body.classList.toggle('is-piece-hovered', Boolean(id && state.mode === 'hero'));

  // Update guide highlight & thumbnail elevation
  dom.hotspotSvg.querySelectorAll('.guide-group').forEach((g) => {
    g.classList.toggle('is-hovered', g.getAttribute('data-guide-id') === id);
  });
  dom.hotspotSvg.querySelectorAll('.hotspot-hit').forEach((p) => {
    p.classList.toggle('is-active', p.getAttribute('data-piece-id') === id);
  });
  dom.thumbTray.querySelectorAll('.thumb-item').forEach((el) => {
    el.classList.toggle('is-hovered', el.dataset.pieceId === id);
  });

  if (!id || state.mode !== 'hero') {
    dom.hoverBanner.classList.remove('is-visible');
    return;
  }

  const piece = PEARL_CATALOG.find((p) => p.id === id);
  if (piece) {
    dom.hoverTitle.textContent = piece.name;
    dom.hoverMeta.textContent = piece.shortMeta;
    dom.hoverBanner.classList.add('is-visible');
  }
}

let transitionTimers = [];
let openSeq = 0;

function clearTransitionTimers() {
  transitionTimers.forEach((id) => clearTimeout(id));
  transitionTimers = [];
}

/**
 * Computes exact (tx, ty, scale) for #heroFrame so the clicked pearl at (center.x, center.y)
 * smoothly zooms AND pans right into its exact macro landing coordinates (macroFocal.x, macroFocal.y)
 * without ever revealing canvas edges.
 */
function computeHeroCameraTransform(piece) {
  const S = piece.zoomScale || 2.5;
  const viewW = window.innerWidth;
  const viewH = window.innerHeight;
  const frameW = Math.max(viewW, viewH * (16 / 9));
  const frameH = Math.max(viewH, viewW * (9 / 16));

  const dx0 = (piece.center.x / 100 - 0.5) * frameW;
  const dy0 = (piece.center.y / 100 - 0.5) * frameH;
  const targetDx = (piece.macroFocal.x / 100 - 0.5) * viewW;
  const targetDy = (piece.macroFocal.y / 100 - 0.5) * viewH;

  let tx = targetDx - dx0 * S;
  let ty = targetDy - dy0 * S;

  const maxTx = Math.max(0, (frameW * S - viewW) / 2);
  const maxTy = Math.max(0, (frameH * S - viewH) / 2);
  tx = Math.max(-maxTx, Math.min(maxTx, tx));
  ty = Math.max(-maxTy, Math.min(maxTy, ty));

  return `translate(calc(-50% + ${tx.toFixed(1)}px), calc(-50% + ${ty.toFixed(1)}px)) scale(${S})`;
}

function openMacro(pieceId) {
  const piece = PEARL_CATALOG.find((p) => p.id === pieceId);
  if (!piece) return;

  clearTransitionTimers();
  const mySeq = ++openSeq;

  const comingFromHero = state.mode === 'hero';
  state.activePieceId = piece.id;
  state.macroOpenedAt = performance.now();
  setHoveredPiece(null);
  setXray(false);

  // Neutralize mouse parallax so hero camera lock-on coordinates are exact
  dom.heroParallax.style.transform = 'translate3d(0, 0, 0) scale(1)';

  // Prepare incoming 4K macro buffer (prevent stale onload & prevent scaleX flip animation)
  const incoming = state.activeMacroSlot === 'A' ? dom.macroImgB : dom.macroImgA;
  const outgoing = state.activeMacroSlot === 'A' ? dom.macroImgA : dom.macroImgB;
  state.activeMacroSlot = state.activeMacroSlot === 'A' ? 'B' : 'A';

  incoming.onload = null;
  outgoing.onload = null;

  const baseScale = piece.macroBaseScale || 1.0;
  const shiftY = piece.macroShiftY || 0;

  incoming.style.transition = 'none';
  incoming.style.setProperty('--flip-x', piece.flipX ? '-1' : '1');
  incoming.style.setProperty('--macro-ty', `${shiftY}%`);
  incoming.style.setProperty('--macro-scale-start', String(baseScale));
  incoming.style.setProperty('--macro-scale-end', String((baseScale + 0.032).toFixed(3)));
  incoming.style.objectPosition = piece.macroObjectPos || '50% 50%';
  incoming.classList.remove('is-active');
  void incoming.offsetWidth;
  incoming.style.transition = '';

  // Stage 1: Hide detail text before reveal
  dom.detailPanel.classList.remove('is-visible');
  dom.macroScrim.classList.remove('is-visible');

  const triggerWhenReady = (callback) => {
    const safeRun = () => {
      if (mySeq !== openSeq) return;
      callback();
    };
    incoming.onload = safeRun;
    incoming.src = piece.macroImage;
    incoming.alt = `${piece.name} 4K 微距特写`;
    if (incoming.complete && incoming.naturalWidth > 0 && incoming.getAttribute('src') === piece.macroImage) {
      incoming.onload = null;
      safeRun();
    }
  };

  if (comingFromHero) {
    // STAGE 1 (0ms): Launch cinematic zoom & pan directly onto the clicked pearl
    state.mode = 'zooming';
    dom.body.setAttribute('data-mode', 'zooming');
    dom.macroStage.setAttribute('data-dock', piece.dock);
    dom.macroStage.setAttribute('data-scrim', piece.scrim);
    dom.heroFrame.style.transition = 'transform 0.78s cubic-bezier(0.22, 1, 0.36, 1)';
    dom.heroFrame.style.transform = computeHeroCameraTransform(piece);

    triggerWhenReady(() => {
      // STAGE 2 (~280ms): Crossfade 4K macro right on top of the locked-in zoomed pearl
      const tTakeover = setTimeout(() => {
        if (mySeq !== openSeq) return;
        state.mode = 'macro';
        dom.body.setAttribute('data-mode', 'macro');
        dom.macroStage.setAttribute('aria-hidden', 'false');
        outgoing.classList.remove('is-active');
        incoming.classList.add('is-active');
        lusterEngine.setMode('macro', piece);
        populateDetailPanel(piece);

        // STAGE 3 (~520ms total): Once locked onto product, reveal scrim & stagger editorial info
        const tReveal = setTimeout(() => {
          if (mySeq !== openSeq) return;
          dom.macroScrim.classList.add('is-visible');
          dom.detailPanel.classList.add('is-visible');
        }, 230);
        transitionTimers.push(tReveal);
      }, 280);
      transitionTimers.push(tTakeover);
    });
  } else {
    // Smooth gallery switch between two macro pieces + silently align hero behind for pull-back!
    state.mode = 'macro';
    dom.heroFrame.style.transition = 'none';
    dom.heroFrame.style.transform = computeHeroCameraTransform(piece);

    triggerWhenReady(() => {
      const tDelay = setTimeout(() => {
        if (mySeq !== openSeq) return;
        dom.macroStage.setAttribute('data-dock', piece.dock);
        dom.macroStage.setAttribute('data-scrim', piece.scrim);
        outgoing.classList.remove('is-active');
        incoming.classList.add('is-active');
        lusterEngine.setMode('macro', piece);
        populateDetailPanel(piece);

        const tReveal = setTimeout(() => {
          if (mySeq !== openSeq) return;
          dom.macroScrim.classList.add('is-visible');
          dom.detailPanel.classList.add('is-visible');
        }, 150);
        transitionTimers.push(tReveal);
      }, 90);
      transitionTimers.push(tDelay);
    });
  }
}

function populateDetailPanel(piece) {
  dom.detailIndex.textContent = piece.indexLabel;
  dom.detailCategory.textContent = piece.category;
  dom.detailTitle.textContent = piece.name;
  dom.detailSubtitle.textContent = piece.subtitle;
  dom.detailDesc.textContent = piece.description;
  dom.specBrand.textContent = piece.brand;
  dom.specOrigin.textContent = piece.origin;
  dom.specGrade.textContent = piece.spec;
  dom.specMetal.textContent = piece.metal;
  dom.specPrice.textContent = piece.priceFormatted;

  syncAddToBagButton(piece.id);
}

function syncAddToBagButton(pieceId) {
  const inBag = state.bag.some((item) => item.id === pieceId);
  dom.addToBagBtn.classList.toggle('is-added', inBag);
  dom.addToBagBtn.querySelector('.btn-primary__label').textContent = inBag
    ? '已加入赏鉴袋'
    : '加入赏鉴袋';
}

function returnToHero() {
  if (state.mode === 'hero') return;
  clearTransitionTimers();
  openSeq += 1;

  // Reverse Stage 1 (0ms): Gracefully tuck editorial spec panel & scrim first
  dom.detailPanel.classList.remove('is-visible');
  dom.macroScrim.classList.remove('is-visible');

  // Reverse Stage 2 (120ms): Fade macro out while pulling hero camera smoothly back to 1:1
  const tPullBack = setTimeout(() => {
    state.mode = 'zooming';
    dom.body.setAttribute('data-mode', 'zooming');
    dom.macroStage.setAttribute('aria-hidden', 'true');
    dom.macroImgA.classList.remove('is-active');
    dom.macroImgB.classList.remove('is-active');
    lusterEngine.setMode('hero');

    dom.heroFrame.style.transition = 'transform 0.74s cubic-bezier(0.22, 1, 0.36, 1)';
    dom.heroFrame.style.transform = 'translate(-50%, -50%) scale(1)';
  }, 120);

  // Reverse Stage 3 (480ms): Restore full hero interactivity & bottom bar
  const tSettle = setTimeout(() => {
    state.mode = 'hero';
    state.activePieceId = null;
    dom.body.setAttribute('data-mode', 'hero');
  }, 480);

  transitionTimers.push(tPullBack, tSettle);
}

function stepMacro(delta) {
  if (state.mode !== 'macro' || !state.activePieceId) return;
  const idx = PEARL_CATALOG.findIndex((p) => p.id === state.activePieceId);
  const nextIdx = (idx + delta + PEARL_CATALOG.length) % PEARL_CATALOG.length;
  openMacro(PEARL_CATALOG[nextIdx].id);
}

function toggleGuides() {
  state.guidesPinned = !state.guidesPinned;
  dom.hotspotSvg.classList.toggle('show-guides', state.guidesPinned);
  dom.guideToggleBtn.setAttribute('aria-pressed', String(state.guidesPinned));
  dom.guideToggleLabel.textContent = state.guidesPinned ? '隐藏导览点' : '显示导览点';
}

function setXray(active) {
  if (state.mode !== 'hero' || state.bagOpen) active = false;
  if (active && !state.isXray) {
    buildXrayOverlay();
  }
  state.isXray = active;
  dom.body.classList.toggle('is-xray', active);
  dom.xrayOverlay.setAttribute('aria-hidden', String(!active));
}

// =========================================================
// SHOPPING BAG / 赏鉴礼盒 LOGIC
// =========================================================
function loadBag() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveBag() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.bag));
  } catch {
    // Ignore storage quota errors in private mode
  }
}

function addPieceToBag(pieceId) {
  const existing = state.bag.find((item) => item.id === pieceId);
  if (existing) {
    existing.qty += 1;
  } else {
    state.bag.push({ id: pieceId, qty: 1 });
  }
  saveBag();
  renderBag();
  if (state.activePieceId === pieceId) {
    syncAddToBagButton(pieceId);
  }
}

function updateBagQty(pieceId, delta) {
  const item = state.bag.find((i) => i.id === pieceId);
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) {
    state.bag = state.bag.filter((i) => i.id !== pieceId);
  }
  saveBag();
  renderBag();
  if (state.activePieceId) syncAddToBagButton(state.activePieceId);
}

function removeFromBag(pieceId) {
  state.bag = state.bag.filter((i) => i.id !== pieceId);
  saveBag();
  renderBag();
  if (state.activePieceId) syncAddToBagButton(state.activePieceId);
}

function setBagOpen(open) {
  state.bagOpen = open;
  dom.bagBackdrop.classList.toggle('is-open', open);
  dom.bagDrawer.classList.toggle('is-open', open);
  dom.bagDrawer.setAttribute('aria-hidden', String(!open));
  dom.bagBackdrop.setAttribute('aria-hidden', String(!open));
  if (!open) {
    dom.checkoutNote.textContent = '';
  }
}

function renderBag() {
  const totalCount = state.bag.reduce((sum, item) => sum + item.qty, 0);
  dom.bagCount.textContent = String(totalCount);
  dom.bagCount.classList.toggle('is-empty', totalCount === 0);

  if (state.bag.length === 0) {
    dom.bagItems.innerHTML = `
      <div class="bag-empty">
        <p class="bag-empty__title">赏鉴礼盒暂无单品</p>
        <p class="bag-empty__hint">点击画面中任意珍珠首饰查看微距细节，即可加入专享赏鉴清单。</p>
      </div>
    `;
    dom.bagSubtotal.textContent = '¥0';
    dom.checkoutBtn.disabled = true;
    return;
  }

  let subtotal = 0;
  dom.bagItems.innerHTML = '';

  state.bag.forEach((entry) => {
    const piece = PEARL_CATALOG.find((p) => p.id === entry.id);
    if (!piece) return;
    subtotal += piece.price * entry.qty;

    const row = document.createElement('div');
    row.className = 'bag-item';
    row.innerHTML = `
      <img class="bag-item__thumb" src="${piece.thumbImage}" alt="${piece.name}" />
      <div>
        <div class="bag-item__title">${piece.name}</div>
        <div class="bag-item__meta">${piece.brand} · ${piece.caliper}</div>
        <div class="bag-item__controls">
          <span class="qty-stepper">
            <button type="button" class="qty-btn" data-action="dec" aria-label="减少数量">−</button>
            <span>${entry.qty}</span>
            <button type="button" class="qty-btn" data-action="inc" aria-label="增加数量">+</button>
          </span>
          <button type="button" class="remove-btn" data-action="remove">移除</button>
        </div>
      </div>
      <div class="bag-item__price">¥${(piece.price * entry.qty).toLocaleString('zh-CN')}</div>
    `;

    row.querySelector('.bag-item__thumb').addEventListener('click', () => {
      setBagOpen(false);
      openMacro(piece.id);
    });
    row.querySelector('[data-action="dec"]').addEventListener('click', () => updateBagQty(piece.id, -1));
    row.querySelector('[data-action="inc"]').addEventListener('click', () => updateBagQty(piece.id, 1));
    row.querySelector('[data-action="remove"]').addEventListener('click', () => removeFromBag(piece.id));

    dom.bagItems.appendChild(row);
  });

  dom.bagSubtotal.textContent = `¥${subtotal.toLocaleString('zh-CN')}`;
  dom.checkoutBtn.disabled = false;
}

// =========================================================
// EVENT BINDINGS (POINTER PARALLAX, KEYS, BUTTONS)
// =========================================================
function bindEvents() {
  dom.brandHomeBtn.addEventListener('click', (e) => {
    returnToHero();
    e.currentTarget.blur();
  });
  dom.returnHeroBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    returnToHero();
  });
  document.addEventListener('click', (e) => {
    if (state.mode !== 'macro' || state.bagOpen) return;
    if (performance.now() - state.macroOpenedAt < 350) return;
    if (e.target.closest('button, a, input, .bag-drawer, .drawer-backdrop')) return;
    returnToHero();
  });
  dom.prevPieceBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    stepMacro(-1);
  });
  dom.nextPieceBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    stepMacro(1);
  });
  dom.guideToggleBtn.addEventListener('click', (e) => {
    toggleGuides();
    e.currentTarget.blur();
  });

  window.addEventListener('resize', () => {
    if (state.isXray) buildXrayOverlay();
  });

  dom.addToBagBtn.addEventListener('click', () => {
    if (!state.activePieceId) return;
    addPieceToBag(state.activePieceId);
  });

  dom.bagOpenBtn.addEventListener('click', () => setBagOpen(true));
  dom.bagCloseBtn.addEventListener('click', () => setBagOpen(false));
  dom.bagBackdrop.addEventListener('click', () => setBagOpen(false));

  dom.checkoutBtn.addEventListener('click', () => {
    const code = 'SXH-' + String(Math.floor(100000 + Math.random() * 900000));
    dom.checkoutNote.textContent = `已生成诸暨山下湖华东国际珠宝城专享鉴赏码 ${code}，珠宝顾问将为您预留对应原产地珠串与权威鉴定证书。`;
  });

  // Subtle silk-smooth camera parallax & reactive luster pointer tracking
  window.addEventListener('pointermove', (e) => {
    const nx = e.clientX / window.innerWidth;
    const ny = e.clientY / window.innerHeight;
    lusterEngine.setPointer(nx, ny);

    if (state.mode === 'hero') {
      const tx = (0.5 - nx) * 10;
      const ty = (0.5 - ny) * 6;
      dom.heroParallax.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(1.018)`;
    }
  });

  // Keyboard shortcuts: Esc, ArrowLeft/Right, Hold Spacebar for Caliper X-Ray
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (state.bagOpen) {
        setBagOpen(false);
      } else if (state.mode === 'macro') {
        returnToHero();
      }
      return;
    }

    if (state.mode === 'macro' && !state.bagOpen) {
      if (e.key === 'ArrowLeft') stepMacro(-1);
      if (e.key === 'ArrowRight') stepMacro(1);
    }

    if (e.code === 'Space' && state.mode === 'hero' && !state.bagOpen) {
      const activeTag = document.activeElement?.tagName;
      if (activeTag !== 'BUTTON' && activeTag !== 'A') {
        e.preventDefault();
        setXray(true);
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') {
      setXray(false);
    }
  });

  window.addEventListener('blur', () => setXray(false));
}

init();
