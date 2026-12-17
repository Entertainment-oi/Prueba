import {
  getLogicalViewportSize,
  isMobilePhoneDevice,
  isCssLandscape90,
  clientToViewportPoint,
} from '../../made3d.module.js';
import { dom } from '../dom.js';
import { viewport, animState, sculpt, edit, paint, rig, shaderEditor, uvEditor } from '../store.js';
import { resizeRenderer, scheduleSettledResize } from '../viewport.js';
import { drawTimelineCanvas } from '../animationController.js';
import { renderObjectListIfDirty } from './outliner.js';
import { syncSelectedUIIfDirty } from './objectInspector.js';
import { syncAllRanges } from './rangeControls.js';

import { initDrawer } from './floatingUI.js';

const STORAGE_KEY = 'made3d_right_dock_v1';
const DEFAULT_WIDTH = 274;
const DEFAULT_SPLIT = 0.38;

const dockState = {
  open: null, // boolean | null (null => responsive default)
  width: DEFAULT_WIDTH,
  splitRatio: DEFAULT_SPLIT,
  view: 'split', // 'split' | 'outliner' | 'object'
  submodeOpen: null,
  bound: false,
};

function clamp(n, min, max, fallback) {
  const num = Number(n);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function readStoredDockState() {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (_) {
    return {};
  }
}

function saveStoredDockState() {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        open: dockState.open,
        width: dockState.width,
        splitRatio: dockState.splitRatio,
        view: dockState.view,
      })
    );
  } catch (_) {}
}

export function isDockBlockingSubmode() {
  return Boolean(
    sculpt.active ||
      edit.active ||
      paint.active ||
      rig.active ||
      shaderEditor.active ||
      uvEditor.active ||
      viewport.appMode === 'shaders'
  );
}

export function isRightDockOverlayMode() {
  const vp = getLogicalViewportSize();
  const width = vp.width || (typeof window !== 'undefined' ? window.innerWidth : 1280);
  const height = vp.height || (typeof window !== 'undefined' ? window.innerHeight : 720);
  if (isCssLandscape90()) return width < 820 || height < 460;
  return width < 900 || isMobilePhoneDevice();
}

export function getEffectiveRightDockOpen() {
  if (shaderEditor.active || uvEditor.active || viewport.appMode === 'shaders') {
    return false;
  }
  if (isDockBlockingSubmode()) {
    return Boolean(dockState.submodeOpen);
  }
  if (typeof dockState.open === 'boolean') {
    return dockState.open;
  }
  return !isRightDockOverlayMode();
}

export function isRightDockOpen() {
  return getEffectiveRightDockOpen();
}

let _leftDockObserver = null;
let _timelineRedrawRaf = 0;

function isHorizontalCollisionLayout() {
  if (typeof document === 'undefined' || !document.documentElement) return false;
  const cl = document.documentElement.classList;
  return cl.contains('is-studio-horizontal') && !cl.contains('is-layout-editor');
}

export function getLeftSectionOccupiedWidth() {
  if (!isHorizontalCollisionLayout()) return 0;
  const bottomDock = dom.bottomDock;
  if (!bottomDock || bottomDock.hidden) return 0;
  if (bottomDock.classList.contains('is-dock-empty') || bottomDock.classList.contains('is-bar-collapsed')) return 0;
  if (bottomDock.dataset?.dockPos !== 'left') return 0;
  if (dom.viewportWrap?.classList.contains('is-camera-view')) return 0;
  if (typeof document !== 'undefined' && document.querySelector?.('.workspace.is-shader-mode, .workspace.is-uv-mode, .app-shell.is-ik-setup')) {
    return 0;
  }
  if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
    try {
      if (window.getComputedStyle(bottomDock).display === 'none') return 0;
    } catch (_) {}
  }
  const w = Math.round(bottomDock.getBoundingClientRect?.().width || bottomDock.offsetWidth || 0);
  return w > 0 ? w : 0;
}

function setRootLayoutVars({ leftW = null, rightW = null } = {}) {
  if (typeof document === 'undefined' || !document.documentElement?.style) return;
  const st = document.documentElement.style;
  if (leftW != null) st.setProperty('--studio-left-section-w', `${Math.max(0, Math.round(leftW))}px`);
  if (rightW != null) st.setProperty('--studio-right-occupied-w', `${Math.max(0, Math.round(rightW))}px`);
}

function redrawTimelineNow() {
  if (viewport.appMode === 'pose' && !animState.timelineCollapsed) {
    try {
      drawTimelineCanvas();
    } catch (_) {}
  }
}

export function scheduleTimelineTransitionRedraw(durationMs = 220) {
  if (typeof requestAnimationFrame !== 'function' || typeof performance === 'undefined') {
    redrawTimelineNow();
    return;
  }
  if (_timelineRedrawRaf && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(_timelineRedrawRaf);
    _timelineRedrawRaf = 0;
  }
  const start = performance.now();
  const step = (now) => {
    redrawTimelineNow();
    if (now - start < durationMs) {
      _timelineRedrawRaf = requestAnimationFrame(step);
    } else {
      _timelineRedrawRaf = 0;
    }
  };
  _timelineRedrawRaf = requestAnimationFrame(step);
}

export function syncStudioLayoutMetrics({ scheduleRedraw = false } = {}) {
  const isHoriz = isHorizontalCollisionLayout();
  const leftW = getLeftSectionOccupiedWidth();
  let rightW = 0;
  if (isHoriz && dom.studioRightDock && !dom.studioRightDock.classList.contains('is-collapsed')) {
    const dockW = Math.round(
      dom.studioRightDock.getBoundingClientRect?.().width ||
        Number.parseFloat(dom.studioRightDock.style?.getPropertyValue('--right-dock-w')) ||
        dockState.width ||
        0
    );
    const shift = Math.max(0, Number.parseFloat(dom.studioRightDock.style?.getPropertyValue('--dock-shift')) || 0);
    rightW = Math.max(0, dockW - shift);
  }
  setRootLayoutVars({ leftW, rightW });
  if (scheduleRedraw) {
    scheduleTimelineTransitionRedraw();
  }
}

function clampDockWidth(rawWidth) {
  const vp = getLogicalViewportSize();
  const vpW = vp.width || 1280;
  const maxByScreen = Math.max(250, Math.min(600, Math.round(vpW * 0.7)));
  let maxAllowed = maxByScreen;
  if (isHorizontalCollisionLayout()) {
    const leftW = getLeftSectionOccupiedWidth();
    const minTimelineW = vpW >= 620 ? 230 : 170;
    const maxByTimeline = Math.max(240, Math.round(vpW - leftW - minTimelineW));
    maxAllowed = Math.max(240, Math.min(maxByScreen, maxByTimeline));
  }
  return Math.round(clamp(rawWidth, 240, maxAllowed, DEFAULT_WIDTH));
}

export function syncRightDockState({ resize = false } = {}) {
  const dock = dom.studioRightDock;
  if (!dock) return;

  const isOverlay = true; // encima del visor, para deslizarlo
  const open = getEffectiveRightDockOpen();
  const prevWidth = dock.style.getPropertyValue('--right-dock-w');
  const prevCollapsed = dock.classList.contains('is-collapsed');
  const prevOverlay = dock.classList.contains('is-overlay');

  const leftW = getLeftSectionOccupiedWidth();
  const safeW = clampDockWidth(dockState.width);
  const splitPct = `${(clamp(dockState.splitRatio, 0.18, 0.82, DEFAULT_SPLIT) * 100).toFixed(2)}%`;

  dock.style.setProperty('--right-dock-w', `${safeW}px`);
  dock.style.setProperty('--right-dock-split', splitPct);
  dock.classList.toggle('is-overlay', isOverlay);
  dock.classList.toggle('is-collapsed', !open);
  dock.setAttribute('aria-hidden', open ? 'false' : 'true');

  if (dom.rightDockPanes) {
    dom.rightDockPanes.dataset.dockView = dockState.view;
  }
  if (dom.rightDockTop) {
    dom.rightDockTop.hidden = dockState.view === 'object';
  }
  if (dom.rightDockSplitter) {
    dom.rightDockSplitter.hidden = dockState.view !== 'split';
  }
  if (dom.rightDockBottom) {
    dom.rightDockBottom.hidden = dockState.view === 'outliner';
  }

  dom.btnDockViewSplit?.classList.toggle('is-active', dockState.view === 'split');
  dom.btnDockViewOutliner?.classList.toggle('is-active', dockState.view === 'outliner');
  dom.btnDockViewObject?.classList.toggle('is-active', dockState.view === 'object');

  if (dom.menuOutliner) dom.menuOutliner.hidden = !open || dockState.view === 'object';
  if (dom.menuObject) dom.menuObject.hidden = !open || dockState.view === 'outliner';

  const activeOutliner = open && (dockState.view === 'split' || dockState.view === 'outliner');
  const activeObject = open && (dockState.view === 'split' || dockState.view === 'object');

  dom.btnNavOutliner?.classList.toggle('is-active', activeOutliner);
  dom.btnNavOutliner?.setAttribute('aria-expanded', String(activeOutliner));
  dom.btnNavObject?.classList.toggle('is-active', activeObject);
  dom.btnNavObject?.setAttribute('aria-expanded', String(activeObject));

  if (dom.btnRightDockEdge) {
    const showEdge = !open && !shaderEditor.active && !uvEditor.active && viewport.appMode !== 'shaders';
    dom.btnRightDockEdge.hidden = !showEdge;
    dom.btnRightDockEdge.setAttribute('aria-expanded', String(open));
  }

  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.classList.toggle('has-right-dock-open', open && !isOverlay);
    document.documentElement.classList.toggle('has-right-dock-overlay', open && isOverlay);
  }

  const rightOccupied = isHorizontalCollisionLayout() && open ? safeW : 0;
  setRootLayoutVars({ leftW, rightW: rightOccupied });

  if (open) {
    renderObjectListIfDirty();
    syncSelectedUIIfDirty();
    if (dom.menuObject) syncAllRanges(dom.menuObject);
  }

  const layoutChanged =
    prevCollapsed !== dock.classList.contains('is-collapsed') ||
    prevOverlay !== dock.classList.contains('is-overlay') ||
    prevWidth !== dock.style.getPropertyValue('--right-dock-w');

  if (layoutChanged) {
    scheduleTimelineTransitionRedraw();
  }

  if (resize && layoutChanged && (!isOverlay || prevOverlay !== isOverlay)) {
    requestAnimationFrame(() => resizeRenderer());
    scheduleSettledResize();
  }
}

export function setRightDockView(nextView) {
  const valid = nextView === 'outliner' || nextView === 'object' ? nextView : 'split';
  dockState.view = valid;
  saveStoredDockState();
  syncRightDockState({ resize: true });
}

export function openRightDock({ view = null, focusSection = null } = {}) {
  if (shaderEditor.active || uvEditor.active || viewport.appMode === 'shaders') return;
  if (isDockBlockingSubmode()) {
    dockState.submodeOpen = true;
  } else {
    dockState.open = true;
  }
  if (view === 'split' || view === 'outliner' || view === 'object') {
    dockState.view = view;
  } else if (focusSection === 'outliner' && dockState.view === 'object') {
    dockState.view = isRightDockOverlayMode() ? 'outliner' : 'split';
  } else if (focusSection === 'object' && dockState.view === 'outliner') {
    dockState.view = isRightDockOverlayMode() ? 'object' : 'split';
  }
  saveStoredDockState();
  syncRightDockState({ resize: true });
}

export function closeRightDock() {
  if (isDockBlockingSubmode()) {
    dockState.submodeOpen = false;
  } else {
    dockState.open = false;
  }
  saveStoredDockState();
  syncRightDockState({ resize: true });
}

export function toggleRightDock(targetSection = null) {
  const open = getEffectiveRightDockOpen();
  if (!open) {
    const viewHint = isRightDockOverlayMode() && targetSection ? targetSection : null;
    openRightDock({ view: viewHint || undefined, focusSection: targetSection });
    return true;
  }
  if (isRightDockOverlayMode() && targetSection && dockState.view !== targetSection && dockState.view !== 'split') {
    setRightDockView(targetSection);
    return true;
  }
  closeRightDock();
  return false;
}

export function initRightDock() {
  const saved = readStoredDockState();
  if (typeof saved.open === 'boolean') dockState.open = saved.open;
  if (Number.isFinite(Number(saved.width))) dockState.width = clamp(saved.width, 240, 600, DEFAULT_WIDTH);
  if (Number.isFinite(Number(saved.splitRatio))) dockState.splitRatio = clamp(saved.splitRatio, 0.18, 0.82, DEFAULT_SPLIT);
  if (saved.view === 'split' || saved.view === 'outliner' || saved.view === 'object') {
    dockState.view = saved.view;
  }

  if (!dockState.bound) {
    dockState.bound = true;

    initDrawer(
      dom.studioRightDock,
      closeRightDock,
      (w, opts = {}) => {
        dockState.width = clampDockWidth(w);
        saveStoredDockState();
        if (!opts?.skipSync) {
          syncRightDockState();
        }
      },
      {
        open: () => openRightDock(),
        getStoredWidth: () => clampDockWidth(dockState.width),
        clampWidth: clampDockWidth,
        onLiveWidthChange: (occupiedPx) => {
          const leftW = getLeftSectionOccupiedWidth();
          const rightW = isHorizontalCollisionLayout() ? occupiedPx : 0;
          setRootLayoutVars({ leftW, rightW });
          redrawTimelineNow();
        },
        onDragReveal: () => {
          if (dom.menuOutliner) dom.menuOutliner.hidden = dockState.view === 'object';
          if (dom.menuObject) dom.menuObject.hidden = dockState.view === 'outliner';
          renderObjectListIfDirty();
          syncSelectedUIIfDirty();
          if (dom.menuObject) syncAllRanges(dom.menuObject);
        },
      }
    );
    dom.btnRightDockCollapse?.addEventListener('click', () => closeRightDock());
    dom.btnRightDockEdge?.addEventListener('click', () => openRightDock());

    dom.btnDockViewSplit?.addEventListener('click', () => setRightDockView('split'));
    dom.btnDockViewOutliner?.addEventListener('click', () => setRightDockView('outliner'));
    dom.btnDockViewObject?.addEventListener('click', () => setRightDockView('object'));

    // Double click resizer resets dock width
    if (dom.rightDockResizer) {
      dom.rightDockResizer.addEventListener('dblclick', () => {
        dockState.width = DEFAULT_WIDTH;
        saveStoredDockState();
        syncRightDockState({ resize: true });
      });
    }

    if (dom.bottomDock && typeof ResizeObserver !== 'undefined' && !_leftDockObserver) {
      _leftDockObserver = new ResizeObserver(() => {
        syncStudioLayoutMetrics();
        redrawTimelineNow();
      });
      _leftDockObserver.observe(dom.bottomDock);
    }

    // Vertical split resize (between Outliner top & Object bottom)
    if (dom.rightDockSplitter && dom.rightDockPanes) {
      let dragH = null;
      dom.rightDockSplitter.addEventListener('pointerdown', (e) => {
        if (dockState.view !== 'split') return;
        e.preventDefault();
        dom.rightDockSplitter.setPointerCapture(e.pointerId);
        const pt = clientToViewportPoint(e);
        const rect = dom.rightDockPanes.getBoundingClientRect();
        const totalH = Math.max(160, rect.height || 400);
        dragH = {
          pointerId: e.pointerId,
          startY: pt.y,
          startRatio: dockState.splitRatio,
          totalH,
        };
        dom.rightDockPanes.classList.add('is-resizing');
      });
      dom.rightDockSplitter.addEventListener('pointermove', (e) => {
        if (!dragH || e.pointerId !== dragH.pointerId) return;
        const pt = clientToViewportPoint(e);
        const dy = pt.y - dragH.startY;
        const nextRatio = clamp(dragH.startRatio + dy / dragH.totalH, 0.18, 0.82, DEFAULT_SPLIT);
        dockState.splitRatio = nextRatio;
        dom.studioRightDock?.style.setProperty('--right-dock-split', `${(nextRatio * 100).toFixed(2)}%`);
      });
      const endH = (e) => {
        if (!dragH || e.pointerId !== dragH.pointerId) return;
        dragH = null;
        dom.rightDockPanes?.classList.remove('is-resizing');
        saveStoredDockState();
      };
      dom.rightDockSplitter.addEventListener('pointerup', endH);
      dom.rightDockSplitter.addEventListener('pointercancel', endH);
      dom.rightDockSplitter.addEventListener('dblclick', () => {
        dockState.splitRatio = DEFAULT_SPLIT;
        saveStoredDockState();
        syncRightDockState();
      });
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('made3d:app-mode-change', () => {
        if (!isDockBlockingSubmode()) {
          dockState.submodeOpen = null;
        }
        syncRightDockState({ resize: true });
      });
    }
  }

  syncRightDockState({ resize: false });
}
