import { PEARL_CATALOG } from './catalog.js?v=7';
import { PearlLusterEngine } from './lusterCanvas.js?v=4';

const STORAGE_KEY = 'shanxiahu_pearl_bag_v1';

const state = {
  mode: 'hero', // 'hero' | 'zooming' | 'macro'
  hoveredId: null,
  activePieceId: null,
  guidesPinned: false,
  isXray: false,
  bagOpen: false,
  macroOpenedAt: 0,
  worn: new Set(PEARL_CATALOG.map((p) => p.id)),
  wearSequenceTimers: [],
  wearSequenceTarget: null, // null | 'on' | 'off'
  bag: loadBag(),
};

// DOM References
const dom = {
  body: document.body,
  introLoader: document.getElementById('introLoader'),
  introProgressBar: document.getElementById('introProgressBar'),
  heroParallax: document.getElementById('heroParallax'),
  heroFrame: document.getElementById('heroFrame'),
  heroDayImg: document.getElementById('heroDayImg'),
  eraseLayer: document.getElementById('eraseLayer'),
  hotspotSvg: document.getElementById('hotspotSvg'),
  xrayOverlay: document.getElementById('xrayOverlay'),
  heroLusterCanvas: document.getElementById('heroLusterCanvas'),
  macroLusterCanvas: document.getElementById('macroLusterCanvas'),

  macroStage: document.getElementById('macroStage'),
  macroScrim: document.getElementById('macroScrim'),
  macroGallery: document.getElementById('macroGallery'),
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
  wearAllToggleBtn: document.getElementById('wearAllToggleBtn'),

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
const macroImgMap = new Map();
const eraseImgMap = new Map();
let wristBothPatch = null;

function init() {
  buildEraseLayer();
  buildHotspots();
  buildThumbTray();
  buildMacroGallery();
  buildXrayOverlay();
  bindEvents();
  syncWornUI();
  renderBag();
  lusterEngine.start();
  runOpeningCurtain();
}

function buildEraseLayer() {
  dom.eraseLayer.innerHTML = '';
  eraseImgMap.clear();
  PEARL_CATALOG.forEach((piece) => {
    if (!piece.eraseImage || !piece.eraseBox) return;
    const img = document.createElement('img');
    img.className = 'erase-patch';
    img.dataset.eraseId = piece.id;
    img.src = piece.eraseImage;
    img.alt = '';
    img.draggable = false;
    img.decoding = 'async';
    img.style.left = `${(piece.eraseBox.x * 100).toFixed(4)}%`;
    img.style.top = `${(piece.eraseBox.y * 100).toFixed(4)}%`;
    img.style.width = `${(piece.eraseBox.w * 100).toFixed(4)}%`;
    img.style.height = `${(piece.eraseBox.h * 100).toFixed(4)}%`;
    dom.eraseLayer.appendChild(img);
    eraseImgMap.set(piece.id, img);
  });

  // Seamless combined wrist patch (zero internal split seam when BOTH wrist bracelets are off)
  const bothImg = document.createElement('img');
  bothImg.className = 'erase-patch';
  bothImg.dataset.eraseId = 'wrist-both';
  bothImg.src = './public/images/erase/wrist-both.png?v=7';
  bothImg.alt = '';
  bothImg.draggable = false;
  bothImg.decoding = 'async';
  bothImg.style.left = '54.0074%';
  bothImg.style.top = '61.1765%';
  bothImg.style.width = '14.0074%';
  bothImg.style.height = '17.5163%';
  dom.eraseLayer.appendChild(bothImg);
  wristBothPatch = bothImg;
}

/**
 * High-jewelry opening curtain:
 * Tracks real hero + cutout readiness with a calm minimum reveal duration,
 * lifts the velvet curtain smoothly, then triggers the 2.2s gold beacon welcome.
 */
function runOpeningCurtain() {
  const startMs = performance.now();
  const MIN_SHOW_MS = 1050;
  const MAX_WAIT_MS = 2600;
  let finished = false;

  const setProgress = (ratio) => {
    if (!dom.introProgressBar) return;
    const clamped = Math.max(0.08, Math.min(1, ratio));
    dom.introProgressBar.style.transform = `scaleX(${clamped.toFixed(3)})`;
  };

  // Smooth baseline progress while real assets decode
  requestAnimationFrame(() => setProgress(0.32));

  const waitImage = (imgEl) =>
    new Promise((resolve) => {
      if (!imgEl || (imgEl.complete && imgEl.naturalWidth > 0)) {
        resolve();
        return;
      }
      const done = () => resolve();
      imgEl.addEventListener('load', done, { once: true });
      imgEl.addEventListener('error', done, { once: true });
    });

  const thumbImgs = Array.from(dom.thumbTray.querySelectorAll('img'));
  const totalCount = 1 + thumbImgs.length;
  let loadedCount = 0;

  const track = (promise) =>
    promise.then(() => {
      loadedCount += 1;
      setProgress(0.28 + (loadedCount / totalCount) * 0.64);
    });

  const finishReveal = () => {
    if (finished) return;
    finished = true;
    setProgress(1);

    const elapsed = performance.now() - startMs;
    const waitMore = Math.max(0, MIN_SHOW_MS - elapsed);

    setTimeout(() => {
      // Smoothly pull hero from 1.065 -> 1.0 as velvet curtain lifts
      dom.heroFrame.style.transition = 'transform 1.15s cubic-bezier(0.22, 1, 0.36, 1)';
      dom.body.classList.remove('is-loading');
      if (dom.introLoader) {
        dom.introLoader.classList.add('is-leaving');
      }

      // Restore normal zoom transition timing after entrance settles
      setTimeout(() => {
        dom.heroFrame.style.transition = '';
      }, 1200);

      // Start the 2.2s gold guide-beacon welcome right after the curtain clears!
      setTimeout(() => {
        if (state.mode === 'hero' && !state.guidesPinned) {
          dom.hotspotSvg.classList.add('show-guides');
          setTimeout(() => {
            if (!state.guidesPinned) {
              dom.hotspotSvg.classList.remove('show-guides');
            }
          }, 2200);
        }
      }, 650);
    }, waitMore);
  };

  Promise.all([track(waitImage(dom.heroDayImg)), ...thumbImgs.map((im) => track(waitImage(im)))]).then(
    finishReveal
  );

  // Hard safety cap so slow networks never stall the curtain
  setTimeout(finishReveal, MAX_WAIT_MS);
}

/**
 * Mount one dedicated permanent <img> per piece so switching ← / → never mutates src,
 * eliminating stale-frame races, re-fetch flashes, and flip artifacts permanently.
 */
function buildMacroGallery() {
  dom.macroGallery.innerHTML = '';
  macroImgMap.clear();

  PEARL_CATALOG.forEach((piece) => {
    const img = document.createElement('img');
    img.className = 'macro-img';
    img.dataset.macroId = piece.id;
    img.src = piece.macroImage;
    img.alt = `${piece.name} 4K 微距特写`;
    img.draggable = false;
    img.decoding = 'async';

    const baseScale = piece.macroBaseScale || 1.0;
    const shiftY = piece.macroShiftY || 0;
    img.style.setProperty('--flip-x', piece.flipX ? '-1' : '1');
    img.style.setProperty('--macro-ty', `${shiftY}%`);
    img.style.setProperty('--macro-scale-start', String(baseScale));
    img.style.setProperty('--macro-scale-end', String((baseScale + 0.032).toFixed(3)));
    img.style.objectPosition = piece.macroObjectPos || '50% 50%';

    dom.macroGallery.appendChild(img);
    macroImgMap.set(piece.id, img);
  });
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
    btn.className = 'thumb-item is-on';
    btn.dataset.pieceId = piece.id;
    btn.setAttribute('aria-pressed', 'true');
    btn.title = `${piece.name} · 点击开关佩戴`;
    btn.setAttribute('aria-label', `切换佩戴或摘下${piece.name}`);

    const img = document.createElement('img');
    img.src = piece.thumbImage;
    img.alt = piece.name;
    img.draggable = false;
    btn.appendChild(img);

    btn.addEventListener('mouseenter', () => setHoveredPiece(piece.id, 'tray'));
    btn.addEventListener('mouseleave', () => setHoveredPiece(null));
    btn.addEventListener('click', (e) => {
      togglePieceWorn(piece.id);
      e.currentTarget.blur();
    });

    dom.thumbTray.appendChild(btn);
  });
}

function cancelWearSequence() {
  state.wearSequenceTimers.forEach((id) => clearTimeout(id));
  state.wearSequenceTimers = [];
  state.wearSequenceTarget = null;
}

function togglePieceWorn(pieceId) {
  cancelWearSequence();
  if (state.worn.has(pieceId)) {
    state.worn.delete(pieceId);
    lusterEngine.clearPiece(pieceId);
  } else {
    state.worn.add(pieceId);
    // Celebratory subtle sheen sweep as the pearl reappears on the model!
    setTimeout(() => {
      if (state.worn.has(pieceId)) {
        lusterEngine.triggerSweep(pieceId);
      }
    }, 90);
  }
  syncWornUI();
  if (state.hoveredId === pieceId) {
    setHoveredPiece(pieceId, 'tray');
  }
}

function toggleAllWorn() {
  const target =
    state.wearSequenceTarget !== null
      ? state.wearSequenceTarget === 'off'
        ? 'on'
        : 'off'
      : state.worn.size > 0
        ? 'off'
        : 'on';

  cancelWearSequence();
  state.wearSequenceTarget = target;
  setHoveredPiece(null);

  const queue =
    target === 'on'
      ? PEARL_CATALOG.filter((p) => !state.worn.has(p.id))
      : [...PEARL_CATALOG].reverse().filter((p) => state.worn.has(p.id));

  if (queue.length === 0) {
    state.wearSequenceTarget = null;
    syncWornUI();
    return;
  }

  const STEP_MS = 240;
  queue.forEach((piece, idx) => {
    const applyStep = () => {
      if (target === 'on') {
        state.worn.add(piece.id);
        const sheenTimer = setTimeout(() => {
          if (state.worn.has(piece.id)) lusterEngine.triggerSweep(piece.id);
        }, 90);
        state.wearSequenceTimers.push(sheenTimer);
      } else {
        state.worn.delete(piece.id);
        lusterEngine.clearPiece(piece.id);
      }
      if (idx === queue.length - 1) {
        state.wearSequenceTarget = null;
      }
      syncWornUI();
    };

    if (idx === 0) {
      applyStep();
    } else {
      const stepTimer = setTimeout(applyStep, idx * STEP_MS);
      state.wearSequenceTimers.push(stepTimer);
    }
  });
}

function syncWornUI() {
  PEARL_CATALOG.forEach((piece) => {
    const isWorn = state.worn.has(piece.id);
    const patch = eraseImgMap.get(piece.id);
    if (patch) {
      patch.classList.toggle('is-erased', !isWorn);
    }

    const poly = dom.hotspotSvg.querySelector(`.hotspot-hit[data-piece-id="${piece.id}"]`);
    if (poly) {
      poly.classList.toggle('is-unworn', !isWorn);
      poly.setAttribute('tabindex', isWorn ? '0' : '-1');
    }

    const guide = dom.hotspotSvg.querySelector(`.guide-group[data-guide-id="${piece.id}"]`);
    if (guide) {
      guide.classList.toggle('is-unworn', !isWorn);
    }

    const thumb = dom.thumbTray.querySelector(`.thumb-item[data-piece-id="${piece.id}"]`);
    if (thumb) {
      thumb.classList.toggle('is-on', isWorn);
      thumb.setAttribute('aria-pressed', String(isWorn));
      thumb.title = isWorn ? `${piece.name} · 点击摘下` : `${piece.name} · 已摘下，点击重新佩戴`;
    }
  });

  if (wristBothPatch) {
    const bothWristOff = !state.worn.has('bracelet-baby') && !state.worn.has('bracelet-baroque');
    wristBothPatch.classList.toggle('is-erased', bothWristOff);
  }

  if (dom.wearAllToggleBtn) {
    if (state.wearSequenceTarget === 'off') {
      dom.wearAllToggleBtn.textContent = '全套佩戴';
    } else if (state.wearSequenceTarget === 'on') {
      dom.wearAllToggleBtn.textContent = '全部摘下';
    } else {
      dom.wearAllToggleBtn.textContent = state.worn.size > 0 ? '全部摘下' : '全套佩戴';
    }
  }

  if (state.isXray) {
    buildXrayOverlay();
  }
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
    if (!state.worn.has(piece.id)) return;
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
function setHoveredPiece(id, source = 'canvas') {
  const isWorn = id ? state.worn.has(id) : false;
  state.hoveredId = id;
  lusterEngine.setHovered(isWorn ? id : null);
  dom.body.classList.toggle('is-piece-hovered', Boolean(id && state.mode === 'hero'));

  // Update guide highlight & thumbnail elevation
  dom.hotspotSvg.querySelectorAll('.guide-group').forEach((g) => {
    g.classList.toggle('is-hovered', isWorn && g.getAttribute('data-guide-id') === id);
  });
  dom.hotspotSvg.querySelectorAll('.hotspot-hit').forEach((p) => {
    p.classList.toggle('is-active', isWorn && p.getAttribute('data-piece-id') === id);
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
    dom.hoverMeta.textContent = isWorn
      ? piece.shortMeta
      : source === 'tray'
        ? `${piece.brand} · 已摘下 · 点击缩略图重新佩戴`
        : piece.shortMeta;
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

function setActiveMacroImage(targetId) {
  macroImgMap.forEach((img, id) => {
    img.classList.toggle('is-active', id === targetId);
  });
}

function openMacro(pieceId) {
  const piece = PEARL_CATALOG.find((p) => p.id === pieceId);
  const targetImg = macroImgMap.get(pieceId);
  if (!piece || !targetImg) return;

  cancelWearSequence();
  clearTransitionTimers();
  const mySeq = ++openSeq;

  const comingFromHero = state.mode === 'hero';
  state.activePieceId = piece.id;
  state.macroOpenedAt = performance.now();
  setHoveredPiece(null);
  setXray(false);

  // Neutralize mouse parallax so hero camera lock-on coordinates are exact
  dom.heroParallax.style.transform = 'translate3d(0, 0, 0) scale(1)';

  // Stage 1: Hide detail text before reveal
  dom.detailPanel.classList.remove('is-visible');
  dom.macroScrim.classList.remove('is-visible');

  const whenTargetReady = (callback) => {
    const run = () => {
      if (mySeq !== openSeq) return;
      callback();
    };
    if (targetImg.complete && targetImg.naturalWidth > 0) {
      run();
    } else {
      targetImg.addEventListener('load', run, { once: true });
    }
  };

  if (comingFromHero) {
    // STAGE 1 (0ms): Launch cinematic zoom & pan directly onto the clicked pearl
    state.mode = 'zooming';
    dom.macroGallery.classList.remove('is-switching');
    dom.body.setAttribute('data-mode', 'zooming');
    dom.macroStage.setAttribute('data-dock', piece.dock);
    dom.macroStage.setAttribute('data-scrim', piece.scrim);
    dom.heroFrame.style.transition = 'transform 0.78s cubic-bezier(0.22, 1, 0.36, 1)';
    dom.heroFrame.style.transform = computeHeroCameraTransform(piece);

    whenTargetReady(() => {
      // STAGE 2 (~280ms): Crossfade 4K macro right on top of the locked-in zoomed pearl
      const tTakeover = setTimeout(() => {
        if (mySeq !== openSeq) return;
        state.mode = 'macro';
        dom.body.setAttribute('data-mode', 'macro');
        dom.macroStage.setAttribute('aria-hidden', 'false');
        setActiveMacroImage(piece.id);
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
    // Clean zero-ghosting velvet dissolve:
    // 1. Fade old image completely out against opaque #1a130f backdrop (160ms, zero hero bleed)
    // 2. Only once old image is 100% gone, cleanly fade in the new macro image (zero double-exposure!)
    state.mode = 'macro';
    dom.macroGallery.classList.add('is-switching');
    setActiveMacroImage(null);
    dom.heroFrame.style.transition = 'none';
    dom.heroFrame.style.transform = computeHeroCameraTransform(piece);

    whenTargetReady(() => {
      const tEnter = setTimeout(() => {
        if (mySeq !== openSeq) return;
        dom.macroStage.setAttribute('data-dock', piece.dock);
        dom.macroStage.setAttribute('data-scrim', piece.scrim);
        setActiveMacroImage(piece.id);
        lusterEngine.setMode('macro', piece);
        populateDetailPanel(piece);

        const tReveal = setTimeout(() => {
          if (mySeq !== openSeq) return;
          dom.macroScrim.classList.add('is-visible');
          dom.detailPanel.classList.add('is-visible');
        }, 120);
        transitionTimers.push(tReveal);
      }, 175);
      transitionTimers.push(tEnter);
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
  cancelWearSequence();
  clearTransitionTimers();
  openSeq += 1;

  // Reverse Stage 1 (0ms): Gracefully tuck editorial spec panel & scrim first
  dom.detailPanel.classList.remove('is-visible');
  dom.macroScrim.classList.remove('is-visible');

  // Reverse Stage 2 (120ms): Remove solid switch backing and pull hero camera smoothly back to 1:1
  const tPullBack = setTimeout(() => {
    state.mode = 'zooming';
    dom.macroGallery.classList.remove('is-switching');
    dom.body.setAttribute('data-mode', 'zooming');
    dom.macroStage.setAttribute('aria-hidden', 'true');
    setActiveMacroImage(null);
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
  dom.wearAllToggleBtn.addEventListener('click', (e) => {
    toggleAllWorn();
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
