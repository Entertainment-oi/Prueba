import {
  Rigger,
  findIkConfigForBone,
  formatRigStrength,
  hasAnyIkRig,
  rigSliderToStrength,
  rigStrengthToSlider,
} from '../src/modules/rigging.js';
import { dom, setStatus } from './dom.js';
import {
  viewport,
  sceneStore,
  cameraView,
  sculpt,
  edit,
  rig,
  paint,
  timeline,
  isInScene,
  findOwningUserRoot,
} from './store.js';
import { history } from './history.js';
import { exitCameraView } from './cameraView.js';
import { setTimelinePlaying } from './animationController.js';
import { setSculptMode, syncSculptUI } from './sculptController.js';
import { ensureLazyPanel, registerLazyPanelBinder } from './ui/lazyPanels.js';
import { setEditMode, syncEditUI } from './editController.js';
import { syncSelectedUI, syncAppModeUI, syncGizmoXyzPanel, renderObjectList } from './inspectorUI.js';
import { syncRangeVisual } from './ui/rangeControls.js';
import {
  bindIkSetupEvents,
  cancelIkSetupMode,
  enterIkSetupMode,
  isIkSetupActive,
  renderIkSetupOverlay,
  syncIkSetupUI,
} from './rig/ikSetup.js';

function pauseAnimationsForRig() {
  if (timeline.playing) {
    setTimelinePlaying(false);
  }
  if (sceneStore.animPlaying) {
    sceneStore.animPlaying = false;
    if (dom.btnAnimPlay) dom.btnAnimPlay.textContent = 'Reproducir';
  }
}

let _bound = false;
let _pendingRigRoot = null;

export function closeRigModeChoiceModal() {
  _pendingRigRoot = null;
  if (dom.rigModeChoiceModal) {
    dom.rigModeChoiceModal.hidden = true;
  }
}

function showRigModeChoiceModalNow(root, hasExistingRig) {
  _pendingRigRoot = root;
  if (dom.rigModeChoiceTitle) {
    dom.rigModeChoiceTitle.textContent = hasExistingRig ? 'Editar rigging' : 'Tipo de esqueleto';
  }
  if (dom.rigModeChoiceSub) {
    dom.rigModeChoiceSub.textContent = hasExistingRig
      ? '¿Deseas editar el rigging de este modelo?'
      : 'Elige cómo deseas crear el esqueleto de este modelo:';
  }
  if (dom.rigModeChoiceModal) {
    dom.rigModeChoiceModal.hidden = false;
  }
}

function openRigModeChoiceModal(root, hasExistingRig) {
  if (dom.rigModeChoiceModal) {
    showRigModeChoiceModalNow(root, hasExistingRig);
    return;
  }
  if (typeof document !== 'undefined' && document.getElementById('viewport-wrap')) {
    void ensureLazyPanel('rig').then(() => {
      showRigModeChoiceModalNow(root, hasExistingRig);
    });
  }
}

export function getRigContext() {
  const sel = sceneStore.selected;
  let root = null;

  if (sel && isInScene(sel)) {
    if (sel.isBone) {
      let owningSkinned = null;
      const candRoot = findOwningUserRoot(sel);
      if (candRoot && candRoot.traverse) {
        candRoot.traverse((n) => {
          if (!owningSkinned && n.isSkinnedMesh && n.skeleton?.bones?.includes(sel)) {
            owningSkinned = n;
          }
        });
      }
      if (!owningSkinned) {
        viewport.scene?.traverse((n) => {
          if (!owningSkinned && n.isSkinnedMesh && n.skeleton?.bones?.includes(sel)) {
            owningSkinned = n;
          }
        });
      }
      if (owningSkinned) {
        root = findOwningUserRoot(owningSkinned) || owningSkinned;
      } else {
        let topBone = sel;
        while (topBone.parent && topBone.parent.isBone) topBone = topBone.parent;
        const p = topBone.parent;
        if (p && p !== viewport.scene) {
          root = findOwningUserRoot(p) || p;
        } else if (Rigger.collectMeshes(topBone).length > 0) {
          root = findOwningUserRoot(topBone) || topBone;
        }
      }
    } else if (Rigger.isRigMesh(sel) || Rigger.collectMeshes(sel).length > 0) {
      root = findOwningUserRoot(sel) || sel;
    }
  }

  if (!root) {
    for (const uo of sceneStore.userObjects) {
      if (uo && isInScene(uo) && Rigger.collectMeshes(uo).length > 0) {
        root = uo;
        break;
      }
    }
  }

  return Rigger.collectContext(root, sel, isInScene);
}

function handleReplaceMeshInStore(oldObj, newObj) {
  const uIdx = sceneStore.userObjects.indexOf(oldObj);
  if (uIdx >= 0) sceneStore.userObjects[uIdx] = newObj;
  if (sceneStore.spinObjects.has(oldObj)) {
    sceneStore.spinObjects.delete(oldObj);
    sceneStore.spinObjects.add(newObj);
  }
}

export function ensureRigWeightPaintRestored() {
  rig.rigger.restoreWeightPaint(viewport.scene);
}

export function suspendRigWeightPaintForSave() {
  if (!rig.active || !rig.rigger.weightPaint) return false;
  rig.rigger.restoreWeightPaint(viewport.scene);
  return true;
}

export function resumeRigWeightPaintAfterSave(wasWeightPaint) {
  if (!wasWeightPaint || !rig.active || !rig.rigger.weightPaint) return false;
  const ctx = getRigContext();
  if (!ctx.hasSkinnedWeights) return false;
  rig.rigger.enterWeightPaint(ctx);
  return true;
}

export function exitRigWeightPaintOnLeave() {
  if (!rig.rigger.weightPaint && !rig.rigger.boneTool) return false;
  const ctx = getRigContext();
  if (rig.rigger.weightPaint) {
    rig.rigger.setWeightPaint(false, ctx, viewport.scene);
  }
  if (rig.rigger.boneTool) {
    rig.rigger.setBoneTool(false, viewport.scene);
  }
  syncRigUI();
  return true;
}

export function bindRigToMesh() {
  const ctx = getRigContext();
  const prevSelected = sceneStore.selected;
  const res = rig.rigger.bindRig(ctx, {
    scene: viewport.scene,
    gizmo: viewport.gizmo,
    picker: viewport.picker,
    mixer: sceneStore.mixer,
    onReplaceMesh: handleReplaceMeshInStore,
  });

  if (!res.ok) {
    setStatus(res.message, true);
    return false;
  }

  const nextSelected = res.primarySkinned || ctx.root;
  const replaceMap = res.replaceMap;

  if (sceneStore.selected && replaceMap.has(sceneStore.selected)) {
    sceneStore.selected = replaceMap.get(sceneStore.selected);
  } else if (!sceneStore.selected) {
    sceneStore.selected = nextSelected;
  }
  sceneStore.selectedList = sceneStore.selectedList.map((o) => replaceMap.get(o) || o);
  if (!sceneStore.selectedList.length && sceneStore.selected) {
    sceneStore.selectedList = [sceneStore.selected];
  }
  if (viewport.gizmo) {
    viewport.gizmo.attach(sceneStore.selectedList.length ? sceneStore.selectedList : sceneStore.selected);
    const ikSelected = Boolean(sceneStore.selected && findIkConfigForBone(sceneStore.selected, viewport.scene));
    if (!ikSelected && !hasAnyIkRig(ctx.root) && viewport.gizmo.mode === 'translate') {
      viewport.gizmo.setMode('rotate');
      document.querySelectorAll('.seg-btn[data-mode]').forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.mode === 'rotate');
      });
    }
  }

  history.push({
    type: 'rigBind',
    label: 'Fijar esqueleto',
    undo: () => {
      const undoMap = res.undo();
      if (prevSelected && isInScene(prevSelected)) {
        sceneStore.selected = prevSelected;
        sceneStore.selectedList = [prevSelected];
      } else {
        sceneStore.selectedList = sceneStore.selectedList.map((o) => undoMap.get(o) || o).filter(isInScene);
        if (sceneStore.selected && undoMap.has(sceneStore.selected)) sceneStore.selected = undoMap.get(sceneStore.selected);
      }
      if (viewport.gizmo) {
        viewport.gizmo.attach(sceneStore.selectedList.length ? sceneStore.selectedList : sceneStore.selected);
      }
      syncRigUI();
    },
    redo: () => {
      res.redo();
      if (nextSelected && isInScene(nextSelected)) {
        sceneStore.selected = nextSelected;
        sceneStore.selectedList = [nextSelected];
      } else {
        sceneStore.selectedList = sceneStore.selectedList.map((o) => replaceMap.get(o) || o).filter(isInScene);
        if (sceneStore.selected && replaceMap.has(sceneStore.selected)) sceneStore.selected = replaceMap.get(sceneStore.selected);
      }
      if (viewport.gizmo) {
        viewport.gizmo.attach(sceneStore.selectedList.length ? sceneStore.selectedList : sceneStore.selected);
      }
      syncRigUI();
    },
  });

  syncSelectedUI();
  syncRigUI();
  syncGizmoXyzPanel();
  renderObjectList();
  setStatus(res.message);
  return true;
}

export function closeRigWeightFlyouts() {
  if (dom.popRigWeightsMore) dom.popRigWeightsMore.hidden = true;
  dom.btnRigWeightsMore?.classList.remove('is-active');
  dom.rigWeightsBar?.classList.remove('has-open-flyout');
}

function getWeightSelectableBones(ctx) {
  const out = [];
  const seen = new Set();
  for (const sm of ctx?.skinnedMeshes || []) {
    for (const b of sm?.skeleton?.bones || []) {
      if (b && b.isBone && !seen.has(b)) {
        seen.add(b);
        out.push(b);
      }
    }
  }
  if (!out.length) {
    for (const b of ctx?.allBones || []) {
      if (b && b.isBone && !seen.has(b)) {
        seen.add(b);
        out.push(b);
      }
    }
  }
  return out;
}

function syncRigWeightBoneSelect(ctx, ed) {
  const sel = dom.rigWeightBoneSelect;
  if (!sel || typeof document === 'undefined') return;
  const bones = getWeightSelectableBones(ctx);
  sel.innerHTML = '';
  if (!bones.length) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = 'Sin huesos';
    sel.appendChild(opt);
    sel.disabled = true;
    if (dom.btnRigPrevBone) dom.btnRigPrevBone.disabled = true;
    if (dom.btnRigNextBone) dom.btnRigNextBone.disabled = true;
    return;
  }
  sel.disabled = false;
  if (dom.btnRigPrevBone) dom.btnRigPrevBone.disabled = bones.length <= 1;
  if (dom.btnRigNextBone) dom.btnRigNextBone.disabled = bones.length <= 1;

  for (let i = 0; i < bones.length; i++) {
    const b = bones[i];
    const opt = document.createElement('option');
    opt.value = String(b.id ?? i);
    const lockedPrefix = ed.isBoneLocked(b) ? '🔒 ' : '';
    opt.textContent = `${lockedPrefix}${b.name || `Hueso #${b.id ?? i + 1}`}`;
    opt.selected = b === ed.selectedBone;
    sel.appendChild(opt);
  }
}

export function syncRigUI() {
  if (isIkSetupActive()) {
    if (dom.rigToolBar) dom.rigToolBar.hidden = true;
    if (dom.rigWeightsBar) dom.rigWeightsBar.hidden = true;
    syncIkSetupUI();
    return;
  }

  const active = Boolean(rig.active);
  const ed = rig.rigger;

  if (ed.activeTipBone && !isInScene(ed.activeTipBone)) {
    ed.activeTipBone = null;
    ed.activeTipAttach = 'head';
  }
  if (ed.selectedBone && !isInScene(ed.selectedBone)) {
    ed.selectedBone = null;
  }

  if (!active) {
    closeRigWeightFlyouts();
    if (dom.rigToolBar) dom.rigToolBar.hidden = true;
    if (dom.rigWeightsBar) dom.rigWeightsBar.hidden = true;
    if (dom.rigIkBar) dom.rigIkBar.hidden = true;
    if (dom.ikViewGizmo) dom.ikViewGizmo.hidden = true;
    if (dom.rigOverlay) {
      if (!dom.rigOverlay.hidden) {
        const c = dom.rigOverlay.getContext('2d');
        if (c) c.clearRect(0, 0, dom.rigOverlay.width, dom.rigOverlay.height);
      }
      dom.rigOverlay.hidden = true;
    }
    if (viewport.gizmo) {
      const showGizmo = !sculpt.active && !edit.active && !paint.active && !(cameraView.activeSceneCam && sceneStore.selected === cameraView.activeSceneCam);
      viewport.gizmo.enabled = !viewport.isLayoutEditor && showGizmo;
      viewport.gizmo.visible = showGizmo;
    }
    dom.viewportWrap?.classList.remove('is-sculpt-cursor');
    syncGizmoXyzPanel();
    return;
  }

  const ctx = getRigContext();

  if (ed.weightPaint && !ctx.hasSkinnedWeights) {
    ed.setWeightPaint(false, ctx, viewport.scene);
  } else if (ed.weightPaint && ctx.hasSkinnedWeights) {
    ed.enterWeightPaint(ctx);
  }

  const editorWeightsPreview = Boolean(
    viewport.isLayoutEditor && active && viewport._leRigSubmode === 'weights'
  );
  const showWeightsBar = Boolean(active && (ed.weightPaint || editorWeightsPreview));
  if (!showWeightsBar) closeRigWeightFlyouts();

  if (dom.rigToolBar) dom.rigToolBar.hidden = !active;
  if (dom.rigWeightsBar) dom.rigWeightsBar.hidden = !showWeightsBar;
  if (dom.rigIkBar) dom.rigIkBar.hidden = true;
  if (dom.ikViewGizmo) dom.ikViewGizmo.hidden = true;

  if (dom.btnRigBone) dom.btnRigBone.classList.toggle('is-active', active && ed.boneTool);
  if (dom.btnRigMirror) dom.btnRigMirror.classList.toggle('is-active', ed.mirror);
  if (dom.btnRigWeightsMirror) dom.btnRigWeightsMirror.classList.toggle('is-active', ed.mirror);
  if (dom.rigMirrorAxis) dom.rigMirrorAxis.value = ed.mirrorAxis;
  if (dom.btnRigMagnet) dom.btnRigMagnet.classList.toggle('is-active', ed.magnet);
  if (dom.btnRigBind) dom.btnRigBind.disabled = !ctx.mesh || ctx.allBones.length === 0;
  if (dom.btnRigWeights) {
    dom.btnRigWeights.disabled = !ctx.hasSkinnedWeights && !viewport.isLayoutEditor;
    dom.btnRigWeights.classList.toggle('is-active', showWeightsBar);
  }
  if (dom.btnRigSmoothWeights) {
    dom.btnRigSmoothWeights.classList.toggle('is-active', ed.weightBrushMode === 'smooth');
  }
  if (dom.btnRigEraser) {
    dom.btnRigEraser.classList.toggle('is-active', ed.weightBrushMode === 'erase');
  }
  if (dom.btnRigModePaint) {
    dom.btnRigModePaint.classList.toggle('is-active', ed.weightBrushMode === 'paint');
  }
  if (dom.btnRigModeFill) {
    dom.btnRigModeFill.classList.toggle('is-active', ed.weightBrushMode === 'fill');
  }
  if (dom.btnRigModeEyedropper) {
    dom.btnRigModeEyedropper.classList.toggle('is-active', ed.weightBrushMode === 'eyedropper');
  }

  const isLocked = ed.isBoneLocked(ed.selectedBone);
  if (dom.btnRigLockBone) {
    dom.btnRigLockBone.disabled = !ed.selectedBone;
    dom.btnRigLockBone.classList.toggle('is-active', isLocked);
    dom.btnRigLockBone.textContent = isLocked ? 'Desbloquear' : 'Bloquear';
  }
  if (dom.btnRigPruneWeights) {
    dom.btnRigPruneWeights.disabled = !ctx.hasSkinnedWeights;
  }
  if (dom.btnRigPosePreview) {
    dom.btnRigPosePreview.disabled = !ctx.hasSkinnedWeights || !ed.weightPaint;
    dom.btnRigPosePreview.classList.toggle('is-active', Boolean(ed.weightPaint && ed.posePreview));
  }
  if (dom.btnRigPoseReset) {
    dom.btnRigPoseReset.disabled = !ctx.hasSkinnedWeights || !ed.weightPaint;
  }

  if (showWeightsBar) {
    syncRigWeightBoneSelect(ctx, ed);
  }

  if (dom.rigBrushSize) {
    if (ctx?.hasSkinnedWeights) {
      const bounds = ed.getWeightBrushBounds(ctx);
      dom.rigBrushSize.min = String(bounds.min);
      dom.rigBrushSize.max = String(bounds.max);
      dom.rigBrushSize.step = String(bounds.step);
    }
    dom.rigBrushSize.value = String(ed.brushSize);
    syncRangeVisual(dom.rigBrushSize);
  }
  if (dom.rigBrushSizeVal) {
    dom.rigBrushSizeVal.textContent = ed.brushSize < 0.1 ? ed.brushSize.toFixed(3) : ed.brushSize.toFixed(2);
  }
  if (dom.rigBrushStrength) {
    dom.rigBrushStrength.value = rigStrengthToSlider(ed.brushStrength).toFixed(3);
    syncRangeVisual(dom.rigBrushStrength);
  }
  if (dom.rigBrushStrengthVal) {
    dom.rigBrushStrengthVal.textContent = formatRigStrength(ed.brushStrength);
  }

  const interactiveOverlay = active && (ed.boneTool || (ed.weightPaint && !ed.posePreview));
  if (dom.rigOverlay) {
    dom.rigOverlay.hidden = !active;
    if (!active) {
      const c = dom.rigOverlay.getContext('2d');
      if (c) c.clearRect(0, 0, dom.rigOverlay.width, dom.rigOverlay.height);
    }
  }
  if (viewport.gizmo) {
    const showGizmo = !active
      ? !sculpt.active && !edit.active && !paint.active && !(cameraView.activeSceneCam && sceneStore.selected === cameraView.activeSceneCam)
      : !interactiveOverlay;
    viewport.gizmo.enabled = !viewport.isLayoutEditor && showGizmo;
    viewport.gizmo.visible = showGizmo;
  }
  dom.viewportWrap?.classList.toggle('is-sculpt-cursor', active && ed.weightPaint && !ed.posePreview);
  syncGizmoXyzPanel();
}

function activateFkRigMode(preferredRoot = null) {
  const wasActive = rig.active;
  pauseAnimationsForRig();
  if (cameraView.activeSceneCam) exitCameraView();
  if (edit.active) setEditMode(false);
  if (sculpt.active) setSculptMode(false);
  if (paint.active) history._hooks.setPaintMode?.(false);
  if (viewport.gizmo?.drag) {
    viewport.gizmo.cancel();
    if (dom.gizmoReadout) dom.gizmoReadout.hidden = true;
  }

  if (preferredRoot && isInScene(preferredRoot)) {
    const ctx = Rigger.collectContext(preferredRoot, sceneStore.selected, isInScene);
    if (ctx.root && (!sceneStore.selected || !isInScene(sceneStore.selected))) {
      sceneStore.selected = ctx.mesh || ctx.root;
      sceneStore.selectedList = [sceneStore.selected];
      if (viewport.gizmo) viewport.gizmo.attach(sceneStore.selected);
      renderObjectList();
      syncSelectedUI();
    }
  }

  rig.active = true;
  rig.rigger.setEnabled(!viewport.isLayoutEditor);
  if (viewport._leRigSubmode !== 'weights') {
    viewport._leRigSubmode = 'fk';
  }

  if (viewport.controls) {
    viewport.controls.enabled = !(cameraView.activeSceneCam && cameraView.camViewLocked);
  }

  syncAppModeUI('esqueleto');
  syncRigUI();
  syncGizmoXyzPanel();

  if (preferredRoot && hasAnyIkRig(preferredRoot) && !wasActive) {
    setStatus('Modo FK activo: toca Hueso y selecciona un punto (ej. Muñeca) para añadir dedos o pesos.');
  }
}

export function setRigLayoutSubmode(submode = 'fk') {
  const targetSub = submode === 'weights' || submode === 'ik' ? submode : 'fk';
  const ctx = getRigContext();

  if (targetSub === 'ik') {
    if (!isIkSetupActive()) {
      pauseAnimationsForRig();
      if (cameraView.activeSceneCam) exitCameraView();
      if (edit.active) setEditMode(false);
      if (sculpt.active) setSculptMode(false);
      if (paint.active) history._hooks.setPaintMode?.(false);
      enterIkSetupMode(ctx.root || null);
    } else {
      viewport._leRigSubmode = 'ik';
      syncIkSetupUI();
    }
    return true;
  }

  if (isIkSetupActive()) {
    cancelIkSetupMode({ stayInRigMode: true });
  }

  viewport._leRigSubmode = targetSub;
  if (!rig.active) {
    activateFkRigMode(ctx.root || null);
  }
  const ed = rig.rigger;
  if (targetSub === 'weights') {
    if (ctx.hasSkinnedWeights) {
      ed.setWeightPaint(true, ctx, viewport.scene);
    }
  } else if (ed.weightPaint) {
    ed.setWeightPaint(false, ctx, viewport.scene);
  }

  syncAppModeUI('esqueleto');
  syncRigUI();
  syncGizmoXyzPanel();
  return true;
}

export function setRigMode(enabled, options = {}) {
  const next = Boolean(enabled);
  const wasActive = rig.active;

  if (!next) {
    closeRigModeChoiceModal();
    viewport._leRigSubmode = null;
    if (isIkSetupActive()) {
      cancelIkSetupMode();
      return;
    }
    rig.active = false;
    rig.rigger.setEnabled(false);

    if (viewport.controls) {
      viewport.controls.enabled = !(cameraView.activeSceneCam && cameraView.camViewLocked);
    }

    const nextMode = edit.active
      ? 'edicion'
      : sculpt.active
      ? 'modelar'
      : paint.active
      ? 'pintar'
      : 'pose';

    syncAppModeUI(nextMode);
    syncRigUI();
    syncGizmoXyzPanel();
    return;
  }

  if (isIkSetupActive()) return;

  pauseAnimationsForRig();
  if (cameraView.activeSceneCam) exitCameraView();
  if (edit.active) setEditMode(false);
  if (sculpt.active) setSculptMode(false);
  if (paint.active) history._hooks.setPaintMode?.(false);
  if (viewport.gizmo?.drag) {
    viewport.gizmo.cancel();
    if (dom.gizmoReadout) dom.gizmoReadout.hidden = true;
  }

  const ctx = getRigContext();
  if ((!ctx.root || !ctx.meshes.length) && !viewport.isLayoutEditor) {
    setStatus('Selecciona o agrega primero un modelo 3D para configurar el esqueleto.', true);
    syncAppModeUI(viewport.appMode || 'pose');
    return;
  }

  if (!options.skipPrompt) {
    const hasExistingRig = ctx.root
      ? ctx.allBones.length > 0 || ctx.hasSkinnedWeights || hasAnyIkRig(ctx.root)
      : false;
    openRigModeChoiceModal(ctx.root || null, hasExistingRig);
    return;
  }

  if (options.rigKind === 'ik') {
    if (!dom.rigIkBar && typeof document !== 'undefined' && document.getElementById('viewport-wrap')) {
      void ensureLazyPanel('rig').then(() => enterIkSetupMode(ctx.root || null));
      return;
    }
    enterIkSetupMode(ctx.root || null);
    return;
  }

  if (options.rigKind === 'weights') {
    viewport._leRigSubmode = 'weights';
  }
  activateFkRigMode(ctx.root || null);
  if (!dom.rigToolBar && typeof document !== 'undefined' && document.getElementById('viewport-wrap')) {
    void ensureLazyPanel('rig').then(() => {
      if (rig.active || viewport.isLayoutEditor) syncRigUI();
    });
  }
  if (options.rigKind === 'weights') {
    syncRigUI();
  }
}

export function renderRigOverlay(camera) {
  if (isIkSetupActive()) {
    renderIkSetupOverlay(camera);
    return;
  }
  rig.rigger.drawAttachedOverlay(camera);
}

export function bindRigControls() {
  if (_bound) return;
  _bound = true;

  const ed = rig.rigger;

  ed.attach({
    domElement: dom.viewportWrap,
    pointerDownTarget: () => dom.canvas,
    referenceElement: dom.viewportWrap,
    overlay: dom.rigOverlay,
    getCamera: () => (cameraView.activeSceneCam ? (cameraView.viewCam || cameraView.activeSceneCam) : viewport.camera),
    getControls: () => viewport.controls,
    getControlsEnabled: () => !(cameraView.activeSceneCam && cameraView.camViewLocked),
    getScene: () => viewport.scene,
    getGizmo: () => viewport.gizmo,
    getPicker: () => viewport.picker,
    getMixer: () => sceneStore.mixer,
    getContext: getRigContext,
    isNodeAlive: isInScene,
    onHistoryCommand: (cmd) => history.push(cmd),
    onStatus: (msg, warn) => setStatus(msg, warn),
    onSelectBone: (bone) => {
      if (!bone || !isInScene(bone)) return;
      sceneStore.selected = bone;
      sceneStore.selectedList = [bone];
      renderObjectList();
      syncSelectedUI();
      syncGizmoXyzPanel();
    },
    onStateChange: syncRigUI,
  });

  registerLazyPanelBinder('rig', bindRigModeDom);
  bindRigModeDom();
}

let _rigDomBound = false;
function bindRigModeDom() {
  if (_rigDomBound || !dom.rigToolBar) return;
  _rigDomBound = true;
  const ed = rig.rigger;

  bindIkSetupEvents();

  dom.btnRigChoiceFk?.addEventListener('click', () => {
    const target = _pendingRigRoot || getRigContext().root;
    closeRigModeChoiceModal();
    if (target || viewport.isLayoutEditor) activateFkRigMode(target || null);
  });

  dom.btnRigChoiceIk?.addEventListener('click', () => {
    const target = _pendingRigRoot || getRigContext().root;
    closeRigModeChoiceModal();
    if (target || viewport.isLayoutEditor) enterIkSetupMode(target || null);
  });

  dom.btnRigChoiceCancel?.addEventListener('click', closeRigModeChoiceModal);
  dom.btnRigChoiceX?.addEventListener('click', closeRigModeChoiceModal);

  dom.btnRigBone?.addEventListener('click', () => {
    const next = ed.setBoneTool(!ed.boneTool, viewport.scene);
    setStatus(next ? 'Hueso activo: toca la malla para colocar puntos o toca un hueso para conectar.' : 'Hueso desactivado.');
    syncRigUI();
  });

  const toggleMirror = () => {
    const on = ed.setMirror(!ed.mirror);
    const axisLabel = ed.mirrorAxis.toUpperCase();
    setStatus(
      on
        ? (ed.weightPaint
            ? `Espejo ${axisLabel} activado: pintará pesos simétricos respecto al modelo.`
            : `Espejo ${axisLabel} activado: clonará los huesos respecto al modelo.`)
        : 'Espejo desactivado.'
    );
    syncRigUI();
  };

  dom.btnRigMirror?.addEventListener('click', toggleMirror);
  dom.btnRigWeightsMirror?.addEventListener('click', toggleMirror);

  dom.rigMirrorAxis?.addEventListener('change', (e) => {
    const axis = ed.setMirrorAxis(e.target.value);
    ed.hover = null;
    setStatus(`Eje de simetría cambiado a ${axis.toUpperCase()} (centro del modelo).`);
    syncRigUI();
  });

  dom.btnRigMagnet?.addEventListener('click', () => {
    const on = ed.setMagnet(!ed.magnet);
    setStatus(on ? 'Imán activado: centrará los huesos dentro de la malla.' : 'Imán desactivado.');
    syncRigUI();
  });

  dom.btnRigBind?.addEventListener('click', () => {
    bindRigToMesh();
  });

  dom.btnRigWeights?.addEventListener('click', () => {
    const nextWeights = !ed.weightPaint;
    if (nextWeights) pauseAnimationsForRig();
    const ctx = getRigContext();
    const res = ed.setWeightPaint(nextWeights, ctx, viewport.scene);
    if (res.ok && nextWeights && ctx.hasSkinnedWeights) {
      const bounds = ed.getWeightBrushBounds(ctx);
      if (ed.brushSize < bounds.min || ed.brushSize > bounds.max) {
        ed.setBrushSize(bounds.recommended, ctx);
      }
    }
    setStatus(res.message, !res.ok);
    syncRigUI();
  });

  dom.rigBrushSize?.addEventListener('input', (e) => {
    const ctx = getRigContext();
    const v = ed.setBrushSize(e.target.value, ctx.hasSkinnedWeights ? ctx : null);
    if (dom.rigBrushSizeVal) dom.rigBrushSizeVal.textContent = v < 0.1 ? v.toFixed(3) : v.toFixed(2);
  });

  dom.rigBrushStrength?.addEventListener('input', (e) => {
    const v = ed.setBrushStrength(rigSliderToStrength(e.target.value));
    if (dom.rigBrushStrengthVal) dom.rigBrushStrengthVal.textContent = formatRigStrength(v);
  });

  dom.btnRigSmoothWeights?.addEventListener('click', () => {
    const nextMode = ed.weightBrushMode === 'smooth' ? 'paint' : 'smooth';
    ed.setWeightBrushMode(nextMode);
    setStatus(nextMode === 'smooth' ? 'Suavizar pesos activado.' : 'Modo pintar pesos activado.');
    syncRigUI();
  });

  dom.btnRigEraser?.addEventListener('click', () => {
    const on = ed.setEraser(!ed.eraser);
    setStatus(on ? 'Borrador de pesos activado.' : 'Borrador de pesos desactivado (modo pintar).');
    syncRigUI();
  });

  dom.btnRigWeightsMore?.addEventListener('click', () => {
    if (!dom.popRigWeightsMore) return;
    const willOpen = dom.popRigWeightsMore.hidden;
    dom.popRigWeightsMore.hidden = !willOpen;
    dom.btnRigWeightsMore.classList.toggle('is-active', willOpen);
    dom.rigWeightsBar?.classList.toggle('has-open-flyout', willOpen);
  });

  dom.rigWeightsBar?.querySelectorAll('[data-close-flyout]').forEach((btn) => {
    btn.addEventListener('click', closeRigWeightFlyouts);
  });

  const selectBoneForWeights = (bone) => {
    if (!bone) return;
    const ctx = getRigContext();
    ed.selectWeightBone(bone, ctx);
    sceneStore.selected = bone;
    sceneStore.selectedList = [bone];
    if (viewport.gizmo && ed.posePreview) {
      viewport.gizmo.attach(bone);
    }
    renderObjectList();
    syncSelectedUI();
    syncRigUI();
    setStatus(`Pesos del hueso: ${bone.name || `Hueso #${bone.id}`}`);
  };

  dom.rigWeightBoneSelect?.addEventListener('change', (e) => {
    const val = String(e.target.value || '');
    const bones = getWeightSelectableBones(getRigContext());
    const found = bones.find((b, idx) => String(b.id ?? idx) === val);
    if (found) selectBoneForWeights(found);
  });

  const stepWeightBone = (dir) => {
    const bones = getWeightSelectableBones(getRigContext());
    if (!bones.length) return;
    const curIdx = bones.indexOf(ed.selectedBone);
    const nextIdx = curIdx < 0 ? 0 : (curIdx + dir + bones.length) % bones.length;
    selectBoneForWeights(bones[nextIdx]);
  };
  dom.btnRigPrevBone?.addEventListener('click', () => stepWeightBone(-1));
  dom.btnRigNextBone?.addEventListener('click', () => stepWeightBone(1));

  dom.btnRigModePaint?.addEventListener('click', () => {
    ed.setWeightBrushMode('paint');
    setStatus('Modo pintar pesos activado.');
    syncRigUI();
  });
  dom.btnRigModeFill?.addEventListener('click', () => {
    ed.setWeightBrushMode('fill');
    setStatus(`Modo rellenar activado (objetivo: ${formatRigStrength(ed.brushStrength)}).`);
    syncRigUI();
  });
  dom.btnRigModeEyedropper?.addEventListener('click', () => {
    ed.setWeightBrushMode('eyedropper');
    setStatus('Gotero de pesos: toca la malla para muestrear el peso del hueso activo.');
    syncRigUI();
  });

  dom.btnRigLockBone?.addEventListener('click', () => {
    if (!ed.selectedBone) return;
    const locked = ed.toggleLockBone(ed.selectedBone);
    setStatus(
      locked
        ? `Hueso "${ed.selectedBone.name || 'Hueso'}" bloqueado contra cambios.`
        : `Hueso "${ed.selectedBone.name || 'Hueso'}" desbloqueado.`
    );
    syncRigUI();
  });

  dom.btnRigPruneWeights?.addEventListener('click', () => {
    const ctx = getRigContext();
    const res = ed.pruneWeights(ctx, { threshold: 0.02, allBones: true });
    if (!res.ok) {
      setStatus('No hay influencias menores a 0.02 para limpiar.');
      return;
    }
    history.push(res.command);
    setStatus(`Pesos bajos limpiados en ${res.prunedVertices} vértice(s).`);
    syncRigUI();
  });

  dom.btnRigPosePreview?.addEventListener('click', () => {
    const ctx = getRigContext();
    const next = ed.setPosePreview(!ed.posePreview, ctx);
    if (next) {
      const target = (ed.selectedBone && isInScene(ed.selectedBone))
        ? ed.selectedBone
        : sceneStore.selected;
      if (target && viewport.gizmo) {
        sceneStore.selected = target;
        sceneStore.selectedList = [target];
        viewport.gizmo.attach(target);
        if (viewport.gizmo.mode === 'translate' || viewport.gizmo.mode === 'select') {
          viewport.gizmo.setMode('rotate');
          document.querySelectorAll('.seg-btn[data-mode]').forEach((btn) => {
            btn.classList.toggle('is-active', btn.dataset.mode === 'rotate');
          });
        }
      }
      setStatus('Prueba de pose activa: rota el hueso con el gizmo o sigue pintando pesos.');
    } else {
      setStatus('Pose restaurada a estado neutro para editar pesos.');
    }
    syncRigUI();
  });

  dom.btnRigPoseReset?.addEventListener('click', () => {
    const ctx = getRigContext();
    const snapped = ed.resetBindPoseInWeightPaint(ctx);
    setStatus(snapped ? 'Esqueleto regresado a pose neutra.' : 'El esqueleto ya está en pose neutra.');
    syncRigUI();
  });
}
