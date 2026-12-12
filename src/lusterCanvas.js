/**
 * KARMELITA-Inspired Cutout Silhouette Specular Glint Sweep & Pearl Luster Engine
 *
 * Strictly masks hover light effects to each jewelry piece's exact pixel cutout silhouette:
 * 1. 700ms cubic ease-out diagonal specular glint sweep (78% top-to-bottom, 22% left-to-right)
 *    using per-pixel Blinn-Phong specular reflection derived from surface luminance normals.
 * 2. Smooth 160ms ramp-in / 180ms fade-out steady hold brightness & luster lift strictly
 *    inside the hovered jewelry cutout (zero bleed onto skin or background).
 * 3. Subtle ambient silhouette-clipped pearl orient breathing across all 6 pieces.
 */
export class PearlLusterEngine {
  constructor(heroCanvas, macroCanvas, catalog) {
    this.heroCanvas = heroCanvas;
    this.heroCtx = heroCanvas.getContext('2d');
    this.macroCanvas = macroCanvas;
    this.macroCtx = macroCanvas.getContext('2d');
    this.catalog = catalog;

    this.mode = 'hero';
    this.hoveredId = null;
    this.activePiece = null;
    this.pointer = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 };
    this.startTime = performance.now();
    this.lastTime = this.startTime;
    this.rafId = null;

    // Per-piece animation state & precomputed cutout normal/pixel cache
    this.pieceStates = new Map();
    this.cutoutCache = new Map();

    for (const piece of catalog) {
      this.pieceStates.set(piece.id, {
        hold: 0, // 0..1 steady lift (160ms in, 180ms out)
        sweepActive: false,
        sweepElapsed: 0, // ms (0..700ms)
        sweepPos: 1.5, // -0.2 -> 1.45
      });
      this.loadCutout(piece);
    }
  }

  loadCutout(piece) {
    if (!piece.cutoutImage) return;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      const srcCanvas = document.createElement('canvas');
      srcCanvas.width = w;
      srcCanvas.height = h;
      const sctx = srcCanvas.getContext('2d', { willReadFrequently: true });
      sctx.drawImage(img, 0, 0);
      const srcData = sctx.getImageData(0, 0, w, h).data;

      // Build luminance array for surface normal estimation (Sobel gradient)
      const luma = new Float32Array(w * h);
      for (let i = 0; i < w * h; i++) {
        const o = i * 4;
        const a = srcData[o + 3] / 255;
        if (a > 0.01) {
          // Un-premultiply approximate RGB for clean surface luminance
          const invA = 1 / Math.max(0.15, a);
          const r = Math.min(1, (srcData[o] / 255) * invA);
          const g = Math.min(1, (srcData[o + 1] / 255) * invA);
          const b = Math.min(1, (srcData[o + 2] / 255) * invA);
          luma[i] = 0.299 * r + 0.587 * g + 0.114 * b;
        }
      }

      // Compact index of only non-transparent pixels inside the jewelry silhouette!
      // Stores: [idx, uLoc, vLoc, nx, ny, nz, baseR, baseG, baseB, alpha]
      const activePixels = [];
      for (let y = 0; y < h; y++) {
        const ym = Math.max(0, y - 1);
        const yp = Math.min(h - 1, y + 1);
        for (let x = 0; x < w; x++) {
          const idx = y * w + x;
          const o = idx * 4;
          const a = srcData[o + 3];
          if (a < 8) continue;

          const xm = Math.max(0, x - 1);
          const xp = Math.min(w - 1, x + 1);

          // Sobel surface gradient -> pseudo surface normal N(nx, ny, nz)
          const gx =
            -luma[ym * w + xm] + luma[ym * w + xp]
            - 2 * luma[y * w + xm] + 2 * luma[y * w + xp]
            - luma[yp * w + xm] + luma[yp * w + xp];
          const gy =
            -luma[ym * w + xm] - 2 * luma[ym * w + x] - luma[ym * w + xp]
            + luma[yp * w + xm] + 2 * luma[yp * w + x] + luma[yp * w + xp];

          // Blend surface normal with subtle gentle dome curvature for lush pearl/metal sheen
          const nxRaw = -gx * 2.4;
          const nyRaw = -gy * 2.4;
          const nzRaw = 1.0;
          const len = Math.hypot(nxRaw, nyRaw, nzRaw) || 1;

          activePixels.push({
            o,
            u: x / w,
            v: y / h,
            contourS: (y / h) * 0.78 + (x / w) * 0.22,
            nx: nxRaw / len,
            ny: nyRaw / len,
            nz: nzRaw / len,
            r: srcData[o],
            g: srcData[o + 1],
            b: srcData[o + 2],
            a: a / 255,
            luma: luma[idx],
          });
        }
      }

      const outCanvas = document.createElement('canvas');
      outCanvas.width = w;
      outCanvas.height = h;
      const outCtx = outCanvas.getContext('2d');
      const outImgData = outCtx.createImageData(w, h);

      this.cutoutCache.set(piece.id, {
        w,
        h,
        activePixels,
        outCanvas,
        outCtx,
        outImgData,
      });
    };
    img.src = piece.cutoutImage;
  }

  start() {
    const tick = (now) => {
      const dt = Math.min(48, Math.max(0, now - this.lastTime));
      this.lastTime = now;
      const t = (now - this.startTime) * 0.001;

      this.pointer.x += (this.pointer.tx - this.pointer.x) * 0.08;
      this.pointer.y += (this.pointer.ty - this.pointer.y) * 0.08;

      if (this.mode === 'hero') {
        this.updateHeroStates(dt);
        this.renderHero(t);
      } else if (this.mode === 'macro' && this.activePiece) {
        this.renderMacro(t);
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  setMode(mode, piece = null) {
    this.mode = mode;
    this.activePiece = piece;
    if (mode === 'hero') {
      this.macroCtx.clearRect(0, 0, this.macroCanvas.width, this.macroCanvas.height);
    } else {
      this.heroCtx.clearRect(0, 0, this.heroCanvas.width, this.heroCanvas.height);
    }
  }

  setHovered(id) {
    if (this.hoveredId === id) return;
    this.hoveredId = id;
    if (id) {
      this.triggerSweep(id);
    }
  }

  triggerSweep(id) {
    const st = this.pieceStates.get(id);
    if (st) {
      // Trigger fresh KARMELITA 700ms diagonal glint sweep
      st.sweepActive = true;
      st.sweepElapsed = 0;
      st.sweepPos = -0.2;
    }
  }

  clearPiece(id) {
    const st = this.pieceStates.get(id);
    if (st) {
      st.hold = 0;
      st.sweepActive = false;
      st.sweepPos = 1.5;
    }
    if (this.hoveredId === id) {
      this.hoveredId = null;
    }
  }

  setPointer(nx, ny) {
    this.pointer.tx = nx;
    this.pointer.ty = ny;
  }

  updateHeroStates(dt) {
    const SWEEP_DURATION = 700; // exact KARMELITA durationMs
    const HOLD_IN_MS = 160;
    const HOLD_OUT_MS = 180;

    for (const piece of this.catalog) {
      const st = this.pieceStates.get(piece.id);
      const isHovered = this.hoveredId === piece.id;

      // Smooth hold ramp (160ms in, 180ms out)
      if (isHovered) {
        st.hold = Math.min(1, st.hold + dt / HOLD_IN_MS);
      } else {
        st.hold = Math.max(0, st.hold - dt / HOLD_OUT_MS);
      }

      // 700ms cubic ease-out diagonal glint sweep (-0.2 -> 1.45)
      if (st.sweepActive) {
        st.sweepElapsed += dt;
        const p = Math.min(1, st.sweepElapsed / SWEEP_DURATION);
        const eased = 1 - Math.pow(1 - p, 3);
        st.sweepPos = -0.2 + (1.45 - -0.2) * eased;
        if (p >= 1) {
          st.sweepActive = false;
        }
      }
    }
  }

  renderHero(t) {
    const ctx = this.heroCtx;
    const W = this.heroCanvas.width;
    const H = this.heroCanvas.height;
    ctx.clearRect(0, 0, W, H);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (let pIdx = 0; pIdx < this.catalog.length; pIdx++) {
      const piece = this.catalog[pIdx];
      const cache = this.cutoutCache.get(piece.id);
      const st = this.pieceStates.get(piece.id);
      if (!cache || !st) continue;

      const sweepVisible = st.sweepActive && st.sweepPos < 1.38;
      const holdActive = st.hold > 0.004;

      // Keep unhovered pieces 100% untouched original photograph pixels (exact KARMELITA behavior)
      if (!sweepVisible && !holdActive) continue;

      const { w, h, activePixels, outCanvas, outCtx, outImgData } = cache;
      const dst = outImgData.data;
      const [tintR, tintG, tintB] = piece.sheenTint || [255, 245, 232];

      // Panning directional light vector L driven by sweepPos (exact KARMELITA formula)
      const s = Math.max(0, Math.min(1, st.sweepPos));
      let lx = -0.45 + (0.55 - -0.45) * s + (this.pointer.x - 0.5) * 0.25;
      let ly = 0.68 + (-0.22 - 0.68) * s + (this.pointer.y - 0.5) * 0.2;
      let lz = 0.85;
      const lLen = Math.hypot(lx, ly, lz) || 1;
      lx /= lLen;
      ly /= lLen;
      lz /= lLen;

      // Blinn-Phong half-vector H = normalize(L + V), V = (0, 0, 1)
      let hx = lx;
      let hy = ly;
      let hz = lz + 1.0;
      const hLen = Math.hypot(hx, hy, hz) || 1;
      hx /= hLen;
      hy /= hLen;
      hz /= hLen;

      // Steady hold lift (subtle, crisp, never blown out; pure additive via CSS mix-blend-mode: screen)
      const holdLift = st.hold * 0.16;
      const sweepStrength = 0.52;
      const invBand = 1 / 0.16; // exact KARMELITA bandWidth = 0.16

      for (let i = 0; i < activePixels.length; i++) {
        const px = activePixels[i];
        let glint = 0;

        if (sweepVisible) {
          const d = (px.contourS - st.sweepPos) * invBand;
          const band = Math.exp(-(d * d));
          if (band > 0.004) {
            const ndoth = Math.max(0, px.nx * hx + px.ny * hy + px.nz * hz);
            // Combine surface normal specular with existing glossy pearl/gold highlights
            const spec = Math.pow(ndoth, 28) * (0.45 + 0.95 * px.luma);
            glint = band * (0.30 + 1.12 * spec) * sweepStrength;
          }
        }

        // Pure additive light strictly inside the cutout silhouette
        const a = px.a;
        const addR = Math.min(255, (px.r * holdLift + tintR * glint) * a);
        const addG = Math.min(255, (px.g * holdLift + tintG * glint) * a);
        const addB = Math.min(255, (px.b * holdLift + tintB * glint) * a);

        const o = px.o;
        dst[o] = addR;
        dst[o + 1] = addG;
        dst[o + 2] = addB;
        dst[o + 3] = 255;
      }

      outCtx.putImageData(outImgData, 0, 0);

      // Composite onto the 16:9 hero stage at the exact pixel-locked normalized bbox
      const box = piece.cutoutBox;
      ctx.drawImage(outCanvas, box.x * W, box.y * H, box.w * W, box.h * H);
    }

    ctx.restore();
  }

  renderMacro(t) {
    const ctx = this.macroCtx;
    const W = this.macroCanvas.width;
    const H = this.macroCanvas.height;
    ctx.clearRect(0, 0, W, H);

    const piece = this.activePiece;
    const [r, g, b] = piece.sheenTint || [255, 245, 232];
    const cx = (piece.macroFocal.x / 100) * W;
    const cy = (piece.macroFocal.y / 100) * H;

    const ox = (this.pointer.x - 0.5) * 44;
    const oy = (this.pointer.y - 0.5) * 32;
    const breathe = 0.5 + 0.5 * Math.sin(t * 0.9);

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    const radius = 170 + breathe * 22;
    const grad = ctx.createRadialGradient(cx + ox * 0.35, cy + oy * 0.35, 0, cx, cy, radius);
    grad.addColorStop(0, `rgba(255, 252, 246, ${0.12 + breathe * 0.05})`);
    grad.addColorStop(0.4, `rgba(${r}, ${g}, ${b}, ${0.06 + breathe * 0.035})`);
    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
