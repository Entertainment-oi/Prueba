import { getLogicalSafeAreaInsets } from '../../made3d.module.js';
import { dom, setStatus } from '../dom.js';
import { viewport } from '../store.js';

export const SHADING_MODE_STORAGE_KEY = 'made3d_viewport_shading_mode_v1';
export const SHADING_MODES = ['wireframe', 'solid', 'material', 'rendered'];

export const SHADING_LABELS = {
  wireframe: 'Estructura de alambre',
  solid: 'Sólido',
  material: 'Previsualización de material',
  rendered: 'Procesado',
};

const SHADING_STATUS_TEXT = {
  wireframe: 'Modo Wireframe: estructura de alambre transparente.',
  solid: 'Modo Sólido: sombreado gris básico de máximo rendimiento.',
  material: 'Modo Material Preview: texturas y reflejos con luz de estudio.',
  rendered: 'Modo Procesado: luces reales, sombras y texturas en tiempo real.',
};

const OBSTACLE_SELECTORS = [
  '#bottom-dock',
  '#undo-redo-bar',
  '#paint-uv-card',
  '#paint-top-left',
  '#edit-sel-bar',
  '#anim-top-left',
  '#sculpt-params-bar',
  '#paint-params-bar',
  '#rig-weights-bar',
  '#rig-ik-bar',
  '#ik-view-gizmo',
  '#gizmo-xyz-panel',
  '#vf-res',
  '.vf-top-hud',
  '#rec-indicator',
  '#render-progress',
  '[data-mode-bar-id]',
];

export function normalizeShadingMode(mode) {
  return SHADING_MODES.includes(mode) ? mode : 'rendered';
}

export function readStoredShadingMode() {
  if (typeof localStorage === 'undefined') return 'rendered';
  try {
    return normalizeShadingMode(localStorage.getItem(SHADING_MODE_STORAGE_KEY));
  } catch (_) {
    return 'rendered';
  }
}

export function saveStoredShadingMode(mode) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SHADING_MODE_STORAGE_KEY, normalizeShadingMode(mode));
  } catch (_) {}
}

export function getViewportShadingMode() {
  return normalizeShadingMode(viewport.shadingMode);
}

/**
 * Computes non-overlapping placement for the 4 horizontal shading circles.
 * Priority: 'right' -> 'left' -> 'center'.
 */
export function chooseShadingBarPosition(containerRect, barSize, obstacles = [], insets = {}) {
  const cw = Math.max(0, Number(containerRect?.width) || 0);
  const ch = Math.max(0, Number(containerRect?.height) || 0);
  const bw = Math.max(1, Number(barSize?.width) || 140);
  const bh = Math.max(1, Number(barSize?.height) || 38);
  const padLeft = Math.max(0, Number(insets.left ?? 12) || 0);
  const padRight = Math.max(0, Number(insets.right ?? 12) || 0);
  const padTop = Math.max(0, Number(insets.top ?? 12) || 0);
  const padBottom = Math.max(0, Number(insets.bottom ?? 12) || 0);
  const gap = Math.max(0, Number(insets.gap ?? 8) || 0);

  const minX = padLeft;
  const maxX = Math.max(minX, cw - padRight - bw);
  const maxY = Math.max(padTop, ch - padBottom - bh);

  const normObs = Array.isArray(obstacles)
    ? obstacles.filter(
        (o) =>
          o &&
          Number.isFinite(o.left) &&
          Number.isFinite(o.top) &&
          Number.isFinite(o.right) &&
          Number.isFinite(o.bottom) &&
          o.right > o.left &&
          o.bottom > o.top
      )
    : [];

  const collides = (x, y) => {
    const rLeft = x - gap;
    const rTop = y - gap;
    const rRight = x + bw + gap;
    const rBottom = y + bh + gap;
    for (let i = 0; i < normObs.length; i++) {
      const o = normObs[i];
      if (rLeft < o.right && rRight > o.left && rTop < o.bottom && rBottom > o.top) {
        return o;
      }
    }
    return null;
  };

  // 1. Right side (default)
  const rightX = cw - padRight - bw;
  if (rightX >= minX && cw - padRight >= minX + bw && !collides(rightX, padTop)) {
    return { placement: 'right', left: Math.round(rightX), top: Math.round(padTop) };
  }

  // 2. Left side (when right is occupied)
  const leftX = minX;
  if (leftX + bw <= cw - padRight && !collides(leftX, padTop)) {
    return { placement: 'left', left: Math.round(leftX), top: Math.round(padTop) };
  }

  // 3. Center (when both right and left are occupied)
  const availRight = Math.max(minX + bw, cw - padRight);
  const centerX = Math.max(minX, Math.min(maxX, Math.round((minX + availRight - bw) * 0.5)));
  let centerY = padTop;
  for (let step = 0; step < 6; step++) {
    const hit = collides(centerX, centerY);
    if (!hit) break;
    const nextY = Math.round(hit.bottom + gap);
    if (nextY <= maxY && nextY > centerY) {
      centerY = nextY;
    } else {
      break;
    }
  }

  return {
    placement: 'center',
    left: Math.round(centerX),
    top: Math.round(Math.min(maxY, centerY)),
  };
}

function isElementVisibleInWrap(el, barEl) {
  if (!el || el === barEl || el.hidden) return false;
  if (el.classList?.contains('is-dock-empty')) return false;
  if (typeof getComputedStyle === 'function') {
    try {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return false;
    } catch (_) {}
  }
  const rect = el.getBoundingClientRect?.();
  if (!rect || rect.width <= 0 || rect.height <= 0) return false;
  return true;
}

export function placeViewportShadingBar() {
  const bar = dom.shadingBar;
  const wrap = dom.viewportWrap;
  if (!bar || !wrap) return null;
  if (typeof getComputedStyle === 'function') {
    try {
      if (getComputedStyle(bar).display === 'none') return null;
    } catch (_) {}
  }

  const wrapRect = wrap.getBoundingClientRect?.();
  const cw = wrap.clientWidth || wrapRect?.width || 0;
  const ch = wrap.clientHeight || wrapRect?.height || 0;
  if (!cw || !ch || !wrapRect) return null;

  const barRect = bar.getBoundingClientRect?.();
  const bw = Math.max(bar.offsetWidth || barRect?.width || 136, 120);
  const bh = Math.max(bar.offsetHeight || barRect?.height || 36, 30);

  const safe = getLogicalSafeAreaInsets?.() || { left: 0, right: 0, top: 0, bottom: 0 };
  let rightInset = 12 + (safe.right || 0);
  const leftInset = 12 + (safe.left || 0);
  const topInset = 12 + (safe.top || 0);
  const bottomInset = 12 + (safe.bottom || 0);

  const obstacles = [];
  const seen = new Set();

  // Check if right dock drawer covers part of #viewport-wrap
  const dock = dom.studioRightDock;
  if (dock && !dock.classList.contains('is-collapsed') && isElementVisibleInWrap(dock, bar)) {
    const dRect = dock.getBoundingClientRect();
    const overlapW = Math.max(0, wrapRect.right - dRect.left);
    if (overlapW > 0) {
      if (cw - overlapW - leftInset >= bw + 24) {
        rightInset = Math.max(rightInset, overlapW + 12);
      } else {
        obstacles.push({
          left: Math.max(0, dRect.left - wrapRect.left),
          top: Math.max(0, dRect.top - wrapRect.top),
          right: Math.min(cw, dRect.right - wrapRect.left),
          bottom: Math.min(ch, dRect.bottom - wrapRect.top),
        });
      }
    }
  }

  for (let i = 0; i < OBSTACLE_SELECTORS.length; i++) {
    const nodes = wrap.querySelectorAll(OBSTACLE_SELECTORS[i]);
    for (let j = 0; j < nodes.length; j++) {
      const node = nodes[j];
      if (!node || seen.has(node)) continue;
      seen.add(node);
      if (!isElementVisibleInWrap(node, bar)) continue;
      // Ignore bottom-dock placeholder children if collapsed
      if (node.id === 'undo-redo-bar' && node.parentElement?.id === 'bottom-dock') continue;
      const r = node.getBoundingClientRect();
      const left = r.left - wrapRect.left;
      const top = r.top - wrapRect.top;
      const right = r.right - wrapRect.left;
      const bottom = r.bottom - wrapRect.top;
      if (right <= 0 || left >= cw || bottom <= 0 || top >= ch) continue;
      obstacles.push({ left, top, right, bottom });
    }
  }

  const pos = chooseShadingBarPosition(
    { width: cw, height: ch },
    { width: bw, height: bh },
    obstacles,
    { left: leftInset, right: rightInset, top: topInset, bottom: bottomInset, gap: 8 }
  );

  bar.dataset.shadingPos = pos.placement;
  bar.style.left = `${pos.left}px`;
  bar.style.top = `${pos.top}px`;
  bar.style.right = 'auto';
  return pos;
}

let _placeRaf = 0;
export function scheduleShadingBarPlacement() {
  if (typeof requestAnimationFrame !== 'function') {
    placeViewportShadingBar();
    return;
  }
  if (_placeRaf) return;
  _placeRaf = requestAnimationFrame(() => {
    _placeRaf = 0;
    placeViewportShadingBar();
  });
}

export function syncShadingBarUI(mode = getViewportShadingMode()) {
  const bar = dom.shadingBar;
  if (!bar) return;
  const active = normalizeShadingMode(mode);
  const btns = bar.querySelectorAll('[data-shading]');
  for (let i = 0; i < btns.length; i++) {
    const btn = btns[i];
    const isCurrent = btn.dataset.shading === active;
    btn.classList.toggle('is-active', isCurrent);
    btn.setAttribute('aria-pressed', isCurrent ? 'true' : 'false');
  }
}

export function setViewportShadingMode(mode, { persist = true, silent = false } = {}) {
  const next = normalizeShadingMode(mode);
  viewport.shadingMode = next;
  if (viewport.renderer) {
    viewport.renderer.shadingMode = next;
  }
  if (persist) {
    saveStoredShadingMode(next);
  }
  syncShadingBarUI(next);
  scheduleShadingBarPlacement();
  if (!silent) {
    setStatus(SHADING_STATUS_TEXT[next] || SHADING_LABELS[next] || next);
  }
  return next;
}

let _bound = false;
export function initShadingBar() {
  const initial = readStoredShadingMode();
  setViewportShadingMode(initial, { persist: false, silent: true });

  const bar = dom.shadingBar;
  if (!bar || _bound) {
    scheduleShadingBarPlacement();
    return;
  }
  _bound = true;

  bar.addEventListener('click', (e) => {
    const btn = e.target?.closest?.('[data-shading]');
    if (!btn) return;
    setViewportShadingMode(btn.dataset.shading);
  });

  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => scheduleShadingBarPlacement());
    if (dom.viewportWrap) ro.observe(dom.viewportWrap);
    if (dom.studioRightDock) ro.observe(dom.studioRightDock);
    if (dom.bottomDock) ro.observe(dom.bottomDock);
    ro.observe(bar);
  }

  if (typeof MutationObserver === 'function') {
    const mo = new MutationObserver(() => scheduleShadingBarPlacement());
    if (dom.viewportWrap) {
      mo.observe(dom.viewportWrap, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['hidden', 'class', 'style', 'data-dock-pos', 'data-le-bar-pos'],
      });
    }
    if (dom.studioRightDock) {
      mo.observe(dom.studioRightDock, {
        attributes: true,
        attributeFilter: ['class', 'style', 'aria-hidden'],
      });
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('resize', scheduleShadingBarPlacement);
    window.addEventListener('orientationchange', scheduleShadingBarPlacement);
    window.addEventListener('made3d:app-mode-change', scheduleShadingBarPlacement);
    window.addEventListener('made3d:layout-updated', scheduleShadingBarPlacement);
  }

  scheduleShadingBarPlacement();
}
