import { loadZipLoader } from '../../made3d.module.js';
import { getVisibleViewportSize, isCssLandscape90 } from '../../src/core/viewportCoords.js';
import { dom, setStatus } from '../dom.js';
import { closeBlenderMenus } from './blenderMenus.js';
import { viewport, sceneStore, cameraView, animState, sculpt, edit, rig, paint, shaderEditor } from '../store.js';
import { history } from '../history.js';
import { enterCameraView, addSceneCamera } from '../cameraView.js';
import { setSculptMode, addClaySphere } from '../sculptController.js';
import { setEditMode } from '../editController.js';
import { setPaintMode } from '../paintController.js';
import { setShaderModeLayout } from '../shaderController.js';
import {
  addPrimitive,
  addText3D,
  addSceneLight,
  addTestRig,
  addParticleEmitter,
  createFolder,
} from '../sceneActions.js';
import { exportSceneFormat, handleModelFiles } from '../ioActions.js';
import {
  setTimelinePlaying,
  syncAnimationUI,
  setTimelineCollapsed,
  drawTimelineCanvas,
} from '../animationController.js';
import { syncGizmoXyzPanel } from './gizmoPanel.js';
import { switchObjectSubtab } from './objectInspector.js';
import { syncAllRanges } from './rangeControls.js';
import { closeWebOverlays } from './webControls.js';
import {
  openRightDock,
  closeRightDock,
  toggleRightDock,
  syncRightDockState,
} from './rightDock.js';
import {
  onObjectMenuOpened,
  getActiveShapeKeyEditSession,
  isModeAllowedDuringShapeEdit,
} from './inspector/shapeKeys.js';
import { markFilePickerOpen, setFileImportBusy } from './pwa.js';
import { ensureLazyPanel } from './lazyPanels.js';

const POPOVER_IDS = ['menu-mode', 'menu-settings'];
const POPOVER_BTNS = {
  'menu-mode': () => dom.btnNavMode,
  'menu-settings': () => dom.btnNavSettings,
};

export const APP_MODE_LABELS = {
  pose: 'General',
  modelar: 'Esculpido',
  edicion: 'Edición',
  pintar: 'Pintar',
  shaders: 'Shaders',
  esqueleto: 'Esqueleto',
};

export function closeAllPopovers() {
  viewport.openPopover = null;
  for (const id of POPOVER_IDS) {
    const panel = document.getElementById(id);
    if (panel) panel.hidden = true;
    const btn = POPOVER_BTNS[id]?.();
    if (btn) {
      btn.classList.remove('is-active');
      btn.setAttribute('aria-expanded', 'false');
    }
  }
  if (dom.popoverBackdrop) dom.popoverBackdrop.hidden = true;
  closeBlenderMenus();
  closeWebOverlays();
}

export function openPopover(id, toggle = true) {
  if (id === 'menu-outliner') {
    closeAllPopovers();
    openRightDock({ focusSection: 'outliner' });
    return;
  }
  if (id === 'menu-object') {
    closeAllPopovers();
    openRightDock({ focusSection: 'object' });
    onObjectMenuOpened();
    return;
  }
  const target = document.getElementById(id);
  if (!target) return;
  const alreadyOpen = !target.hidden;
  if (toggle && alreadyOpen) {
    closeAllPopovers();
    return;
  }
  closeAllPopovers();
  target.hidden = false;
  if (id === 'menu-mode') {
    syncShapeModeLocks();
  }
  syncAllRanges(target);
  viewport.openPopover = id;
  const btn = POPOVER_BTNS[id]?.();
  if (btn) {
    btn.classList.add('is-active');
    btn.setAttribute('aria-expanded', 'true');
  }
  if (dom.popoverBackdrop) dom.popoverBackdrop.hidden = false;
}

export function switchTab(tabName) {
  if (tabName === 'object') {
    closeAllPopovers();
    openRightDock({ focusSection: 'object' });
    onObjectMenuOpened();
  } else if (tabName === 'env') openPopover('menu-settings', false);
}

export function syncViewCameraQuickBtn() {
  const activeMode = viewport.appMode || 'pose';
  const isCamSelected = Boolean(sceneStore.selected && sceneStore.selected.isCamera);
  const inCamView = Boolean(cameraView.activeSceneCam);
  const allowedMode = activeMode === 'pose' && !sculpt.active && !edit.active && !rig.active && !paint.active;
  const show = allowedMode && isCamSelected && !inCamView;

  if (dom.btnViewCameraQuick) {
    dom.btnViewCameraQuick.hidden = !show;
    dom.btnViewCameraQuick.classList.toggle('is-pose', show);
    dom.btnViewCameraQuick.classList.toggle('is-anim', false);
  }

  if (dom.viewportWrap) {
    dom.viewportWrap.classList.toggle('has-anim-cam-btn', false);
    const xyzOpen = activeMode === 'pose' && Boolean(viewport.gizmoXyzOpen) && Boolean(dom.gizmoXyzPanel && !dom.gizmoXyzPanel.hidden);
    dom.viewportWrap.classList.toggle('has-xyz-open', xyzOpen);
  }
  scheduleViewCameraBtnPlacement();
}

// "ver cámara": abajo y centrado. Sube junto con la barra de animación (o dock inferior / panel XYZ).
// Si en horizontal ya no cabe (llega al tope) se oculta; en vertical se queda pegado al tope sin ocultarse.
const VCB_GAP = 8;
const VCB_TOP_LIMIT = 56;
let _vcbRaf = 0;
let _vcbBound = false;

function topInWrap(el, wrap) {
  if (el.offsetParent === wrap) return el.offsetTop;
  return el.getBoundingClientRect().top - wrap.getBoundingClientRect().top;
}

function isShown(el) {
  if (!el || el.hidden) return false;
  const cs = getComputedStyle(el);
  return cs.display !== 'none' && cs.visibility !== 'hidden';
}

export function placeViewCameraBtn() {
  const btn = dom.btnViewCameraQuick;
  const wrap = dom.viewportWrap;
  if (!btn || !wrap || btn.hidden) return;
  const wrapH = wrap.clientHeight;
  if (!wrapH) return;
  let occupied = 0;
  const consider = (el) => {
    if (!isShown(el)) return;
    occupied = Math.max(occupied, wrapH - topInWrap(el, wrap));
  };
  if (!dom.animTimeline?.classList.contains('is-leaving')) consider(dom.animTimeline);
  if (String(dom.bottomDock?.dataset?.dockPos || '').startsWith('bottom')) consider(dom.bottomDock);
  consider(dom.gizmoXyzPanel);
  let bottom = occupied > 0 ? occupied + VCB_GAP : 14;
  const btnH = btn.offsetHeight || 30;
  const maxBottom = wrapH - btnH - VCB_TOP_LIMIT;
  const landscape = typeof window.matchMedia === 'function' && window.matchMedia('(orientation: landscape)').matches;
  let clipped = false;
  if (bottom > maxBottom) {
    if (landscape) clipped = true;
    else bottom = Math.max(14, maxBottom);
  }
  btn.style.setProperty(
    '--vcb-bottom',
    occupied > 0 || bottom !== 14 ? `${Math.round(bottom)}px` : 'calc(14px + var(--safe-bottom))'
  );
  btn.classList.toggle('is-vcb-clipped', clipped);
}

function scheduleViewCameraBtnPlacement() {
  bindViewCameraBtnObservers();
  if (_vcbRaf || typeof requestAnimationFrame !== 'function') return;
  _vcbRaf = requestAnimationFrame(() => {
    _vcbRaf = 0;
    placeViewCameraBtn();
  });
}

function bindViewCameraBtnObservers() {
  if (_vcbBound || !dom.viewportWrap || !dom.btnViewCameraQuick) return;
  _vcbBound = true;
  const run = () => scheduleViewCameraBtnPlacement();
  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(run);
    for (const el of [dom.viewportWrap, dom.animTimeline, dom.bottomDock, dom.gizmoXyzPanel]) {
      if (el) ro.observe(el);
    }
  }
  if (typeof MutationObserver === 'function') {
    const mo = new MutationObserver(run);
    for (const el of [dom.animTimeline, dom.bottomDock, dom.gizmoXyzPanel, dom.btnViewCameraQuick]) {
      if (el) mo.observe(el, { attributes: true, attributeFilter: ['hidden', 'class', 'style', 'data-dock-pos'] });
    }
  }
  window.addEventListener('resize', run);
  window.addEventListener('orientationchange', run);
}

export function syncShapeModeLocks() {
  if (typeof document?.querySelectorAll !== 'function') return;
  const shapeLocked = Boolean(getActiveShapeKeyEditSession());
  document.querySelectorAll('#menu-mode [data-app-mode]').forEach((btn) => {
    const mode = btn.dataset.appMode;
    const locked = shapeLocked && !isModeAllowedDuringShapeEdit(mode);
    btn.disabled = locked;
    btn.classList.toggle('is-shape-locked', locked);
    btn.setAttribute('aria-disabled', locked ? 'true' : 'false');
    if (locked) {
      btn.title = 'Guarda o descarta la forma primero';
    } else {
      btn.removeAttribute('title');
    }
  });
}

export function syncStudioOrientationClass() {
  if (typeof document === 'undefined' || !document.documentElement) return false;
  const win = typeof window !== 'undefined' ? window : null;
  const vp = win ? getVisibleViewportSize(win, document) : { width: 1280, height: 720, isPortrait: false };
  const w = vp.width > 0 ? vp.width : (win?.innerWidth || 1280);
  const h = vp.height > 0 ? vp.height : (win?.innerHeight || 720);
  const isHorizontal = Boolean(isCssLandscape90() || w > h);
  document.documentElement.classList.toggle('is-studio-horizontal', isHorizontal);
  document.documentElement.classList.toggle('is-studio-vertical', !isHorizontal);
  return isHorizontal;
}

export function syncAppModeUI(mode = null) {
  syncStudioOrientationClass();
  const requestedTimelineOpen = mode === 'animacion';
  const normalizedRequested = requestedTimelineOpen ? 'pose' : mode;
  const activeMode =
    normalizedRequested ||
    (sculpt.active
      ? 'modelar'
      : edit.active
      ? 'edicion'
      : paint.active
      ? 'pintar'
      : rig.active
      ? 'esqueleto'
      : shaderEditor.active
      ? 'shaders'
      : viewport.appMode === 'shaders'
      ? 'shaders'
      : 'pose');

  const prevMode = viewport.appMode;
  viewport.appMode = activeMode;
  const isGeneral = activeMode === 'pose';
  const isShaders = activeMode === 'shaders';

  if (prevMode === 'pose' && !isGeneral) {
    setTimelinePlaying(false);
  }

  if (requestedTimelineOpen && isGeneral) {
    animState.timelineCollapsed = false;
  }

  if (isShaders && prevMode !== 'shaders' && viewport.gizmo) {
    viewport._preShaderGizmoMode = viewport.gizmo.mode && viewport.gizmo.mode !== 'select'
      ? viewport.gizmo.mode
      : 'translate';
    if (viewport.gizmo.editPivot) viewport.gizmo.setEditPivot(false);
    viewport.gizmo.setMode('select');
  } else if (!isShaders && prevMode === 'shaders' && viewport.gizmo) {
    const restoreMode = viewport._preShaderGizmoMode || 'translate';
    viewport._preShaderGizmoMode = null;
    viewport.gizmo.setMode(restoreMode);
    document.querySelectorAll('.seg-btn[data-mode]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.mode === restoreMode);
    });
  }

  setShaderModeLayout(isShaders);

  if (dom.modeBtnLabel) {
    dom.modeBtnLabel.textContent = APP_MODE_LABELS[activeMode] || 'General';
  }
  document.querySelectorAll('#menu-mode [data-app-mode]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.appMode === activeMode);
  });
  syncShapeModeLocks();

  const tlCollapsed = Boolean(animState.timelineCollapsed && !viewport.isLayoutEditor);
  if (dom.viewportWrap) {
    dom.viewportWrap.classList.toggle('is-anim-mode', isGeneral);
    dom.viewportWrap.classList.toggle('has-tl-collapsed', tlCollapsed);
  }
  if (dom.animTopLeft) dom.animTopLeft.hidden = !isGeneral;
  if (dom.animTimeline) dom.animTimeline.hidden = !isGeneral || tlCollapsed;
  if (dom.animTlCollapsedBar) dom.animTlCollapsedBar.hidden = !isGeneral || !tlCollapsed;
  if (dom.undoRedoBar) dom.undoRedoBar.classList.toggle('is-top-left', isGeneral);

  if (!isGeneral && dom.animManagerPopover) {
    dom.animManagerPopover.hidden = true;
    dom.btnAnimMenu?.classList.remove('is-active');
    dom.btnAnimMenu?.setAttribute('aria-expanded', 'false');
  }

  if (isGeneral && !dom.animTimeline && typeof document !== 'undefined' && document.getElementById('viewport-wrap')) {
    void ensureLazyPanel('animation').then(() => {
      const stillGeneral = viewport.appMode === 'pose';
      if (stillGeneral || viewport.isLayoutEditor) {
        const curCollapsed = Boolean(animState.timelineCollapsed && !viewport.isLayoutEditor);
        if (dom.animTopLeft) dom.animTopLeft.hidden = !stillGeneral;
        if (dom.animTimeline) dom.animTimeline.hidden = !stillGeneral || curCollapsed;
        if (dom.animTlCollapsedBar) dom.animTlCollapsedBar.hidden = !stillGeneral || !curCollapsed;
        syncAnimationUI();
        if (!curCollapsed) requestAnimationFrame(() => drawTimelineCanvas());
      }
    });
  }
  syncAnimationUI();
  syncGizmoXyzPanel();
  syncViewCameraQuickBtn();
  syncRightDockState({ resize: false });
  if (isGeneral && dom.animTimeline && !tlCollapsed) {
    requestAnimationFrame(() => drawTimelineCanvas());
  }
  if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
    window.dispatchEvent(new CustomEvent('made3d:app-mode-change', { detail: { mode: activeMode } }));
  }
}

// Acción de los ítems del menú "Agregar" (ya no dependen de botones ocultos en el DOM).
export function addSceneItem(kind) {
  closeAllPopovers();
  if (kind === 'dirLight') addSceneLight('directional', { recordHistory: true });
  else if (kind === 'spotLight') addSceneLight('spot', { recordHistory: true });
  else if (kind === 'pointLight') addSceneLight('point', { recordHistory: true });
  else if (kind === 'rig') addTestRig({ recordHistory: true });
  else if (kind === 'particles') addParticleEmitter({ recordHistory: true });
  else if (kind === 'folder') createFolder({ groupSelected: sceneStore.selectedList.length > 1, recordHistory: true });
  else if (kind === 'camera') addSceneCamera({ recordHistory: true });
  else if (kind === 'clay') addClaySphere({ recordHistory: true, enterSculpt: true });
  else if (kind === 'text') addText3D({ recordHistory: true });
  else addPrimitive(kind, { recordHistory: true });
}

export async function loadDemoScene() {
  closeAllPopovers();
  try {
    setStatus('Cargando escena demo (Showcase)...', false);
    const { loadShowcaseScene } = await import('../sceneActions.js');
    await loadShowcaseScene();
  } catch (err) {
    setStatus(`Error al cargar demo: ${err?.message || err}`, true);
  }
}

export function bindPopoverNav() {
  document.querySelectorAll('[data-popover-target]').forEach((btn) => {
    btn.addEventListener('click', () => openPopover(btn.dataset.popoverTarget, true));
  });
  dom.btnNavObject?.addEventListener('click', () => {
    closeAllPopovers();
    if (toggleRightDock('object')) {
      onObjectMenuOpened();
    }
  });
  dom.btnNavOutliner?.addEventListener('click', () => {
    closeAllPopovers();
    toggleRightDock('outliner');
  });
  dom.popoverBackdrop?.addEventListener('click', closeAllPopovers);
  dom.btnCloseOutliner?.addEventListener('click', closeRightDock);

  // Subtabs Objeto & Ajustes
  document.querySelectorAll('[data-obj-sub]').forEach((btn) => {
    btn.addEventListener('click', () => switchObjectSubtab(btn.dataset.objSub));
  });

  document.querySelectorAll('[data-set-sub]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sub = btn.dataset.setSub;
      document.querySelectorAll('[data-set-sub]').forEach((b) => b.classList.toggle('is-active', b === btn));
      document.querySelectorAll('[data-set-panel]').forEach((p) => { p.hidden = p.dataset.setPanel !== sub; });
    });
  });

  // Selector de Modo: General / Esculpido / Edición / Pintar / Shaders / Esqueleto
  document.querySelectorAll('#menu-mode [data-app-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.appMode;
      if (getActiveShapeKeyEditSession() && !isModeAllowedDuringShapeEdit(mode)) {
        setStatus('Guarda o descarta la forma antes de cambiar a otro modo.', true);
        return;
      }
      closeAllPopovers();
      if (mode === 'pose') {
        if (edit.active) setEditMode(false);
        if (sculpt.active) setSculptMode(false);
        if (paint.active) setPaintMode(false);
        if (rig.active) history._hooks.setRigMode?.(false);
        syncAppModeUI('pose');
      } else if (mode === 'modelar') {
        setSculptMode(true);
      } else if (mode === 'edicion') {
        setEditMode(true);
      } else if (mode === 'pintar') {
        setPaintMode(true);
      } else if (mode === 'shaders') {
        if (edit.active) setEditMode(false);
        if (sculpt.active) setSculptMode(false);
        if (paint.active) setPaintMode(false);
        if (rig.active) history._hooks.setRigMode?.(false);
        syncAppModeUI('shaders');
      } else if (mode === 'esqueleto') {
        history._hooks.setRigMode?.(true);
      }
    });
  });

  // Botón rápido "ver cámara"
  dom.btnViewCameraQuick?.addEventListener('click', () => {
    const cam = sceneStore.selected;
    if (cam && cam.isCamera) {
      closeAllPopovers();
      enterCameraView(cam);
    }
  });

  // Importar & Drag-Drop
  dom.btnImportModel?.addEventListener('click', () => {
    closeAllPopovers();
    markFilePickerOpen();
    dom.fileInput?.click();
  });
  dom.fileInput?.addEventListener('change', async (e) => {
    const input = e.target;
    const files = input?.files ? Array.from(input.files) : [];
    if (!files.length) {
      if (input) input.value = '';
      return;
    }
    setFileImportBusy(true);
    try {
      await handleModelFiles(files);
    } finally {
      setFileImportBusy(false);
      if (input) input.value = '';
    }
  });

  const isExternalFileDrag = (e) => {
    const dt = e?.dataTransfer;
    if (!dt) return false;
    const types = dt.types ? Array.from(dt.types) : [];
    if (types.includes('application/x-made3d-outliner-node')) return false;
    if (types.includes('Files')) return true;
    return Boolean(dt.files && dt.files.length > 0);
  };

  let dragDepth = 0;
  dom.viewportWrap?.addEventListener('dragenter', (e) => {
    if (!isExternalFileDrag(e)) return;
    e.preventDefault();
    dragDepth++;
    if (dom.dropOverlay) dom.dropOverlay.hidden = false;
  });
  dom.viewportWrap?.addEventListener('dragover', (e) => {
    if (!isExternalFileDrag(e)) return;
    e.preventDefault();
  });
  dom.viewportWrap?.addEventListener('dragleave', (e) => {
    if (!isExternalFileDrag(e) && dragDepth === 0) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0 && dom.dropOverlay) dom.dropOverlay.hidden = true;
  });
  dom.viewportWrap?.addEventListener('drop', async (e) => {
    const hasFiles = isExternalFileDrag(e);
    dragDepth = 0;
    if (dom.dropOverlay) dom.dropOverlay.hidden = true;
    if (!hasFiles) return;
    e.preventDefault();
    const { ZipLoader } = await loadZipLoader();
    const files = await ZipLoader.fromDataTransfer(e.dataTransfer);
    if (files && files.length) {
      handleModelFiles(files);
    }
  });

  // Exportar con detección de animaciones
  dom.btnExportGlb?.addEventListener('click', () => { closeAllPopovers(); void exportSceneFormat('glb'); });
  dom.btnExportGltf?.addEventListener('click', () => { closeAllPopovers(); void exportSceneFormat('gltf'); });
  dom.btnExportObj?.addEventListener('click', () => { closeAllPopovers(); void exportSceneFormat('obj'); });
  dom.btnExportMtl?.addEventListener('click', () => { closeAllPopovers(); void exportSceneFormat('mtl'); });
}
