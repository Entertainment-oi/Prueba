import { Texture, loadKTX2Loader } from '../../../made3d.module.js';
import { applyMaterialType } from '../../../src/modules/stylized.js';
import { dom, setStatus } from '../../dom.js';
import { viewport, sceneStore } from '../../store.js';
import { recordAutoKeyframeIfNeeded, bindAutoKeyframeControl } from '../../animationController.js';
import { syncRangeVisual } from '../rangeControls.js';
import { openMediaEditorForNode } from '../../ioActions.js';
import { markFilePickerOpen, setFileImportBusy } from '../pwa.js';
import { closeAllPopovers } from '../popovers.js';
import {
  listShaders,
  findShaderById,
  assignShaderToObject,
  removeShaderFromObject,
  assignShaderToScene,
  convertObjectToNodeShader,
  getObjectShaderId,
  getSceneMeshCount,
  isShaderAppliedToWholeScene,
} from '../../shader/shaderLibrary.js';
import { openShaderEditorForObject, syncShaderUI } from '../../shaderController.js';
import {
  isDefaultMaterial,
  getOrCreateDefaultMaterial,
  getTextureDisplayName,
  getTexturePreviewUrl,
  registerImportedTexture,
  listAvailableImportedTextures,
  registerSharedMaterial,
  syncMaterialLibraryFromScene,
  createNewSharedMaterial,
  assignMaterialToObject,
  ensureEditableMaterialForTarget,
  isMaterialUsedElsewhere,
  swapMaterialInLibrary,
} from './materialLibrary.js';

const MAP_SLOT_LABELS = {
  map: 'Textura (Color)',
  normalMap: 'Mapa Normal',
  roughnessMap: 'Mapa Rugosidad',
  metalnessMap: 'Mapa Metalicidad',
  aoMap: 'Mapa AO',
  emissiveMap: 'Mapa Emisivo',
};

let _activeMaterial = null;
let _activeMaterialTargetId = null;
let _lastTexPickerTargetId = null;
let _onSyncSelectedUI = null;

let _texPickerSlot = null;
let _texPickerSelected = null;
let _pendingMapSlot = 'map';

export function getActiveInspectorMaterial(target = sceneStore.selected) {
  if (!target) return null;
  const mats = target.collectMaterials?.({ deduplicate: true }) || [];
  if (_activeMaterial && _activeMaterialTargetId === target.id && mats.includes(_activeMaterial)) {
    return _activeMaterial;
  }
  const primary = target.getPrimaryMaterial?.() || mats[0] || null;
  _activeMaterial = primary;
  _activeMaterialTargetId = target.id ?? null;
  return primary;
}

function getFocusedOrPassedMat(passedMat) {
  if (sceneStore.selected) {
    const mats = sceneStore.selected.collectMaterials?.({ deduplicate: true }) || [];
    if (_activeMaterial && _activeMaterialTargetId === sceneStore.selected.id && mats.includes(_activeMaterial)) {
      return _activeMaterial;
    }
    if (passedMat && mats.includes(passedMat)) {
      _activeMaterial = passedMat;
      _activeMaterialTargetId = sceneStore.selected.id ?? null;
      return passedMat;
    }
    return getActiveInspectorMaterial(sceneStore.selected);
  }
  return passedMat || _activeMaterial || null;
}

function syncMaterialActiveLabel(mat) {
  if (!dom.matActiveName) return;
  if (!mat) {
    dom.matActiveName.textContent = 'Sin material';
    return;
  }
  dom.matActiveName.textContent = isDefaultMaterial(mat)
    ? 'Por defecto (solo lectura)'
    : mat.name || 'Material';
}

function applyCircleVisualStyle(btn, mat) {
  if (!btn || !mat) return;
  btn.style.backgroundColor = mat.color ? mat.color.getStyle() : '#e2e8f0';
  const texUrl = mat.map ? getTexturePreviewUrl(mat.map) : null;
  btn.style.backgroundImage = texUrl ? `url("${texUrl}")` : '';
  const label = isDefaultMaterial(mat) ? 'Por defecto (solo lectura)' : mat.name || 'Material';
  btn.title = label;
  btn.setAttribute?.('aria-label', label);
}

function refreshFocusedCircleSwatch(mat) {
  if (!dom.matLibraryCircles || !mat || typeof dom.matLibraryCircles.querySelector !== 'function') return;
  const focusedBtn = dom.matLibraryCircles.querySelector('.mat-circle-btn.is-focused');
  if (focusedBtn) {
    applyCircleVisualStyle(focusedBtn, mat);
  }
}

export function renderMaterialLibraryBar(selectedObj = sceneStore.selected, focusedMat = null) {
  const mat = focusedMat || getActiveInspectorMaterial(selectedObj);
  syncMaterialActiveLabel(mat);

  if (
    !dom.matLibraryCircles ||
    typeof document === 'undefined' ||
    typeof document.createElement !== 'function'
  ) {
    return;
  }

  const materials = syncMaterialLibraryFromScene();
  if (mat && !materials.includes(mat)) {
    registerSharedMaterial(mat);
  }

  const targetMats = selectedObj?.collectMaterials?.({ deduplicate: true }) || [];
  dom.matLibraryCircles.innerHTML = '';

  materials.forEach((entry, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mat-circle-btn';
    btn.setAttribute('role', 'listitem');
    btn.dataset.matIndex = String(idx);

    const onSelected = targetMats.includes(entry);
    const isFocused = entry === mat;
    const isDef = isDefaultMaterial(entry);

    if (onSelected) btn.classList.add('is-on-selected');
    if (isFocused) btn.classList.add('is-focused');
    if (isDef) btn.classList.add('is-default');

    applyCircleVisualStyle(btn, entry);

    if (isDef) {
      const lock = document.createElement('span');
      lock.className = 'mat-circle-lock';
      lock.setAttribute('aria-hidden', 'true');
      lock.textContent = '🔒';
      btn.appendChild(lock);
    }

    btn.addEventListener('click', () => {
      const target = sceneStore.selected;
      if (!target) {
        _activeMaterial = entry;
        _activeMaterialTargetId = null;
        syncMaterialInspectorControls(entry);
        return;
      }

      const currentMats = target.collectMaterials?.({ deduplicate: true }) || [];
      if (currentMats.length > 1 && currentMats.includes(entry)) {
        _activeMaterial = entry;
        _activeMaterialTargetId = target.id ?? null;
        syncMaterialInspectorControls(entry);
        setStatus(
          isDefaultMaterial(entry)
            ? 'Inspeccionando "Por defecto" (edita cualquier propiedad para crear uno nuevo).'
            : `Material "${entry.name || 'Material'}" seleccionado.`
        );
        return;
      }

      assignMaterialToObject(target, entry);
      _activeMaterial = entry;
      _activeMaterialTargetId = target.id ?? null;
      _onSyncSelectedUI?.();
      if (!dom.menuObject || dom.menuObject.hidden) {
        syncMaterialInspectorControls(entry);
      }
      recordAutoKeyframeIfNeeded([target], { properties: ['material.color', 'material.map'] });
      setStatus(
        isDefaultMaterial(entry)
          ? 'Material "Por defecto" aplicado al objeto.'
          : `Material "${entry.name || 'Material'}" aplicado al objeto.`
      );
    });

    dom.matLibraryCircles.appendChild(btn);
  });
}

function closeTexturePicker() {
  _texPickerSlot = null;
  _texPickerSelected = null;
  if (dom.matTexPickerMenu) {
    dom.matTexPickerMenu.hidden = true;
  }
}

export function renderTexturePickerList() {
  if (
    !dom.matTexPickerList ||
    typeof document === 'undefined' ||
    typeof document.createElement !== 'function'
  ) {
    return;
  }

  const textures = listAvailableImportedTextures();
  dom.matTexPickerList.innerHTML = '';

  if (textures.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'mat-tex-empty';
    empty.textContent = 'Sin texturas importadas. Toca "+ Importar textura..." para añadir una.';
    dom.matTexPickerList.appendChild(empty);
  } else {
    const noneTile = document.createElement('button');
    noneTile.type = 'button';
    noneTile.className = 'mat-tex-tile';
    if (_texPickerSelected === '__none__') noneTile.classList.add('is-selected');
    const noneThumb = document.createElement('span');
    noneThumb.className = 'mat-tex-tile-thumb';
    noneThumb.textContent = '∅';
    const noneName = document.createElement('span');
    noneName.className = 'mat-tex-tile-name';
    noneName.textContent = 'Sin textura';
    noneTile.appendChild(noneThumb);
    noneTile.appendChild(noneName);
    noneTile.addEventListener('click', () => {
      _texPickerSelected = '__none__';
      renderTexturePickerList();
    });
    dom.matTexPickerList.appendChild(noneTile);

    for (const tex of textures) {
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'mat-tex-tile';
      if (_texPickerSelected === tex) tile.classList.add('is-selected');
      const label = getTextureDisplayName(tex);
      tile.title = label;

      const thumb = document.createElement('span');
      thumb.className = 'mat-tex-tile-thumb';
      const url = getTexturePreviewUrl(tex);
      if (url) {
        thumb.style.backgroundImage = `url("${url}")`;
      } else {
        thumb.textContent = '🖼';
      }

      const nameEl = document.createElement('span');
      nameEl.className = 'mat-tex-tile-name';
      nameEl.textContent = label;

      tile.appendChild(thumb);
      tile.appendChild(nameEl);
      tile.addEventListener('click', () => {
        _texPickerSelected = tex;
        renderTexturePickerList();
      });
      dom.matTexPickerList.appendChild(tile);
    }
  }

  if (dom.btnMatTexConfirm) {
    dom.btnMatTexConfirm.disabled = !_texPickerSelected;
  }
}

export function openTexturePicker(slot = 'map') {
  _texPickerSlot = slot || 'map';
  _pendingMapSlot = _texPickerSlot;
  const activeMat = getActiveInspectorMaterial(sceneStore.selected);
  _texPickerSelected = activeMat?.[_texPickerSlot] || null;
  if (dom.matTexPickerTitle) {
    dom.matTexPickerTitle.textContent = MAP_SLOT_LABELS[_texPickerSlot] || 'Textura (Color)';
  }
  if (dom.matSectionMaterial) dom.matSectionMaterial.open = true;
  renderTexturePickerList();
  if (dom.matTexPickerMenu) {
    dom.matTexPickerMenu.hidden = false;
    dom.matTexPickerMenu.scrollIntoView?.({ block: 'nearest' });
  }
}

function applyTextureToMaterialSlot(mat, slot, tex) {
  if (!mat || !(slot in mat)) return false;
  if (mat.type !== 'standard' && slot !== 'map') return false;
  mat[slot] = tex || null;
  if (tex) {
    registerImportedTexture(tex);
    if (
      mat.type === 'standard' &&
      slot !== 'map' &&
      slot !== 'emissiveMap' &&
      typeof mat.setHasPbr === 'function' &&
      !mat.hasPbr
    ) {
      mat.setHasPbr(true);
    }
    if (
      slot === 'emissiveMap' &&
      mat.emissive &&
      mat.emissive.r === 0 &&
      mat.emissive.g === 0 &&
      mat.emissive.b === 0
    ) {
      mat.emissive.set(0xffffff);
    }
  }
  return true;
}

function mutateActiveMaterial(fn, { notifyClone = true } = {}) {
  const target = sceneStore.selected;
  if (!target) return { material: null, clonedFromDefault: false };
  const active = getActiveInspectorMaterial(target);
  const res = ensureEditableMaterialForTarget(target, active);
  const mat = res.material;
  if (!mat) return res;
  _activeMaterial = mat;
  _activeMaterialTargetId = target.id ?? null;
  fn(mat, target);
  if (res.clonedFromDefault) {
    renderMaterialLibraryBar(target, mat);
    if (notifyClone) {
      setStatus(`Nuevo material "${mat.name}" creado (Por defecto no es editable).`);
    }
  } else {
    refreshFocusedCircleSwatch(mat);
  }
  return res;
}

function getMaterialAlphaMode(mat) {
  if (!mat) return 'opaque';
  if (mat.softCutout) return 'soft-cutout';
  if (mat.transparent) return 'blend';
  if ((mat.alphaTest ?? 0) > 0) return 'mask';
  return 'opaque';
}

function syncAlphaSurfaceControls(mat, { respectFocus = false } = {}) {
  const mode = getMaterialAlphaMode(mat);
  const cutoff = Number.isFinite(+mat?.alphaTest) ? +mat.alphaTest : 0;
  const hasCutoff = cutoff > 0 || mode === 'mask' || mode === 'soft-cutout';
  if (dom.rowMatAlphaMode) dom.rowMatAlphaMode.hidden = false;
  if (dom.matAlphaMode && (!respectFocus || document.activeElement !== dom.matAlphaMode)) {
    dom.matAlphaMode.value = mode;
  }
  if (dom.rowMatAlphaTest) dom.rowMatAlphaTest.hidden = !hasCutoff;
  const displayCutoff = Math.max(0.01, Math.min(0.99, cutoff > 0 ? cutoff : 0.5));
  if (dom.matAlphaTest && (!respectFocus || document.activeElement !== dom.matAlphaTest)) {
    dom.matAlphaTest.value = String(displayCutoff);
    syncRangeVisual(dom.matAlphaTest);
  }
  if (dom.matAlphaTestVal) dom.matAlphaTestVal.textContent = displayCutoff.toFixed(2);
  const sideVal = mat?.side === 'back' || mat?.side === 'double' ? mat.side : 'front';
  if (dom.matSide && (!respectFocus || document.activeElement !== dom.matSide)) {
    dom.matSide.value = sideVal;
  }
}

export function syncMaterialTextureUI(mat) {
  const tex = mat?.map || null;
  if (dom.matTextureState) {
    dom.matTextureState.textContent = tex ? getTextureDisplayName(tex) : 'Sin textura';
  }
  if (dom.matTexSwatch) {
    const url = tex ? getTexturePreviewUrl(tex) : null;
    dom.matTexSwatch.style.backgroundImage = url ? `url("${url}")` : '';
    dom.matTexSwatch.classList?.toggle?.('has-tex', Boolean(tex));
  }
  if (dom.btnMatTextureClear) {
    dom.btnMatTextureClear.hidden = !tex;
  }
  if (dom.btnMatEditMedia) {
    const sel = sceneStore.selected;
    dom.btnMatEditMedia.hidden = !Boolean(sel?.userData?.imageMedia || sel?.userData?.videoMedia);
  }
}

export function syncMaterialPbrMapsUI(mat) {
  if (!mat || mat.type !== 'standard') return;
  const slots = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'];
  for (const slot of slots) {
    const chip = document.querySelector(`[data-mat-map="${slot}"]`);
    const stateEl = document.querySelector(`[data-map-state="${slot}"]`);
    const clearBtn = document.querySelector(`[data-mat-map-clear="${slot}"]`);
    const directTex = mat[slot];
    const packedOrm = !directTex && (slot === 'roughnessMap' || slot === 'metalnessMap') ? mat.metallicRoughnessMap : null;
    const active = Boolean(directTex || packedOrm);
    if (chip) chip.classList.toggle('has-map', active);
    if (stateEl) stateEl.textContent = directTex ? 'OK' : packedOrm ? 'ORM' : '—';
    if (clearBtn) clearBtn.hidden = !directTex;
  }
}

export function syncNodeShaderStatusUI(mat) {
  const isNode = Boolean(mat?.isNodeShaderMaterial);
  const sid = isNode ? (mat.shaderId || getObjectShaderId(sceneStore.selected) || '') : '';
  const asset = sid ? findShaderById(sid) : null;
  const shaderName = asset?.name || mat?.shaderName || mat?.name || 'Personalizado';

  if (dom.matNodeStatusBar) {
    dom.matNodeStatusBar.classList.toggle('is-assigned', isNode);
  }
  if (dom.matNodeStatusText) {
    dom.matNodeStatusText.textContent = isNode ? `Shader: ${shaderName}` : 'Sin shader';
  }
  if (dom.btnMatRemoveShader) {
    dom.btnMatRemoveShader.disabled = !isNode;
  }
  if (dom.btnMatApplyShaderScene) {
    const activeSid = sid || dom.matNodeShaderSelect?.value || '';
    dom.btnMatApplyShaderScene.disabled =
      !activeSid || isShaderAppliedToWholeScene(activeSid) || getSceneMeshCount() === 0;
  }
}

export function syncAnimatedMaterialControls(mat) {
  const activeMat = getFocusedOrPassedMat(mat) || mat;
  if (!activeMat) return;
  const shaderType = activeMat.type || 'standard';
  if (activeMat.color && dom.matColor && document.activeElement !== dom.matColor) {
    dom.matColor.value = activeMat.color.getStyle();
  }
  syncMaterialTextureUI(activeMat);
  syncMaterialActiveLabel(activeMat);

  const displayShininess = typeof activeMat.getShininess === 'function'
    ? activeMat.getShininess()
    : (activeMat.shininess ?? 0);
  if (dom.matShininess && document.activeElement !== dom.matShininess) {
    dom.matShininess.value = String(displayShininess);
    syncRangeVisual(dom.matShininess);
  }
  if (dom.matShininessVal) dom.matShininessVal.textContent = String(Math.round(displayShininess));

  const specVal = Number.isFinite(+activeMat.specular) ? +activeMat.specular : 1;
  if (dom.matSpecular && document.activeElement !== dom.matSpecular) {
    dom.matSpecular.value = String(specVal);
    syncRangeVisual(dom.matSpecular);
  }
  if (dom.matSpecularVal) dom.matSpecularVal.textContent = specVal.toFixed(2);

  if (shaderType === 'standard') {
    const rVal = activeMat.roughness ?? 1;
    const mVal = activeMat.metalness ?? 0;
    const nVal = activeMat.normalScale?.x ?? 1;
    const aoVal = activeMat.aoMapIntensity ?? 1;
    const envVal = activeMat.envMapIntensity ?? 1;
    if (dom.matRoughness && document.activeElement !== dom.matRoughness) {
      dom.matRoughness.value = String(rVal);
      syncRangeVisual(dom.matRoughness);
    }
    if (dom.matRoughnessVal) dom.matRoughnessVal.textContent = rVal.toFixed(2);
    if (dom.matMetalness && document.activeElement !== dom.matMetalness) {
      dom.matMetalness.value = String(mVal);
      syncRangeVisual(dom.matMetalness);
    }
    if (dom.matMetalnessVal) dom.matMetalnessVal.textContent = mVal.toFixed(2);
    if (dom.matNormalScale && document.activeElement !== dom.matNormalScale) {
      dom.matNormalScale.value = String(nVal);
      syncRangeVisual(dom.matNormalScale);
    }
    if (dom.matNormalScaleVal) dom.matNormalScaleVal.textContent = nVal.toFixed(2);
    if (dom.matAoIntensity && document.activeElement !== dom.matAoIntensity) {
      dom.matAoIntensity.value = String(aoVal);
      syncRangeVisual(dom.matAoIntensity);
    }
    if (dom.matAoIntensityVal) dom.matAoIntensityVal.textContent = aoVal.toFixed(2);
    if (dom.matEnvIntensity && document.activeElement !== dom.matEnvIntensity) {
      dom.matEnvIntensity.value = String(envVal);
      syncRangeVisual(dom.matEnvIntensity);
    }
    if (dom.matEnvIntensityVal) dom.matEnvIntensityVal.textContent = envVal.toFixed(2);
    syncMaterialPbrMapsUI(activeMat);
  }

  syncAlphaSurfaceControls(activeMat, { respectFocus: true });
  const op = activeMat.opacity ?? 1;
  if (dom.matOpacity && document.activeElement !== dom.matOpacity) {
    dom.matOpacity.value = String(op);
    syncRangeVisual(dom.matOpacity);
  }
  if (dom.matOpacityVal) dom.matOpacityVal.textContent = op.toFixed(2);
  if (dom.matWireframe && document.activeElement !== dom.matWireframe) {
    dom.matWireframe.checked = Boolean(activeMat.wireframe);
  }

  if (shaderType === 'toon') {
    const st = activeMat.steps ?? 3;
    const ink = activeMat.inkWidth ?? 0.22;
    const rim = activeMat.rimStrength ?? 0.7;
    if (dom.matToonSteps && document.activeElement !== dom.matToonSteps) {
      dom.matToonSteps.value = String(st);
      syncRangeVisual(dom.matToonSteps);
    }
    if (dom.matToonStepsVal) dom.matToonStepsVal.textContent = String(Math.round(st));
    if (dom.matToonInk && document.activeElement !== dom.matToonInk) {
      dom.matToonInk.value = String(ink);
      syncRangeVisual(dom.matToonInk);
    }
    if (dom.matToonInkVal) dom.matToonInkVal.textContent = ink.toFixed(2);
    if (dom.matToonRim && document.activeElement !== dom.matToonRim) {
      dom.matToonRim.value = String(rim);
      syncRangeVisual(dom.matToonRim);
    }
    if (dom.matToonRimVal) dom.matToonRimVal.textContent = rim.toFixed(2);
    if (activeMat.shadowColor && dom.matToonShadow && document.activeElement !== dom.matToonShadow) {
      dom.matToonShadow.value = activeMat.shadowColor.getStyle();
    }
  } else if (shaderType === 'hologram') {
    const den = activeMat.scanlineDensity ?? 18;
    const gl = activeMat.glitchStrength ?? 0.35;
    if (dom.matHoloDensity && document.activeElement !== dom.matHoloDensity) {
      dom.matHoloDensity.value = String(den);
      syncRangeVisual(dom.matHoloDensity);
    }
    if (dom.matHoloDensityVal) dom.matHoloDensityVal.textContent = String(Math.round(den));
    if (dom.matHoloGlitch && document.activeElement !== dom.matHoloGlitch) {
      dom.matHoloGlitch.value = String(gl);
      syncRangeVisual(dom.matHoloGlitch);
    }
    if (dom.matHoloGlitchVal) dom.matHoloGlitchVal.textContent = gl.toFixed(2);
  } else if (shaderType === 'matcap') {
    const gloss = activeMat.glossiness ?? 0.55;
    const metal = activeMat.metalness ?? 0.25;
    if (dom.matMatcapGloss && document.activeElement !== dom.matMatcapGloss) {
      dom.matMatcapGloss.value = String(gloss);
      syncRangeVisual(dom.matMatcapGloss);
    }
    if (dom.matMatcapGlossVal) dom.matMatcapGlossVal.textContent = gloss.toFixed(2);
    if (dom.matMatcapMetal && document.activeElement !== dom.matMatcapMetal) {
      dom.matMatcapMetal.value = String(metal);
      syncRangeVisual(dom.matMatcapMetal);
    }
    if (dom.matMatcapMetalVal) dom.matMatcapMetalVal.textContent = metal.toFixed(2);
  } else if (shaderType === 'fresnel') {
    const fi = activeMat.fresnelIntensity ?? 1.6;
    const ir = activeMat.iridescence ?? 0.55;
    if (dom.matFresnelIntensity && document.activeElement !== dom.matFresnelIntensity) {
      dom.matFresnelIntensity.value = String(fi);
      syncRangeVisual(dom.matFresnelIntensity);
    }
    if (dom.matFresnelIntensityVal) dom.matFresnelIntensityVal.textContent = fi.toFixed(2);
    if (dom.matFresnelIrid && document.activeElement !== dom.matFresnelIrid) {
      dom.matFresnelIrid.value = String(ir);
      syncRangeVisual(dom.matFresnelIrid);
    }
    if (dom.matFresnelIridVal) dom.matFresnelIridVal.textContent = ir.toFixed(2);
    if (activeMat.rimColor && dom.matFresnelRim && document.activeElement !== dom.matFresnelRim) {
      dom.matFresnelRim.value = activeMat.rimColor.getStyle();
    }
  } else if (shaderType === 'dissolve') {
    const autoAnim = activeMat.autoAnimate !== false;
    if (dom.matDissolveAuto && document.activeElement !== dom.matDissolveAuto) {
      dom.matDissolveAuto.checked = autoAnim;
    }
    if (dom.rowDissolveProgress) dom.rowDissolveProgress.hidden = autoAnim;
    const prog = activeMat.progress ?? 0.35;
    if (dom.matDissolveProgress && document.activeElement !== dom.matDissolveProgress) {
      dom.matDissolveProgress.value = String(prog);
      syncRangeVisual(dom.matDissolveProgress);
    }
    if (dom.matDissolveProgressVal) dom.matDissolveProgressVal.textContent = prog.toFixed(2);
    if (activeMat.edgeColor && dom.matDissolveEdge && document.activeElement !== dom.matDissolveEdge) {
      dom.matDissolveEdge.value = activeMat.edgeColor.getStyle();
    }
  } else if (shaderType === 'mirror') {
    const refl = activeMat.reflectivity ?? 0.92;
    const rough = activeMat.roughness ?? 0.02;
    const fres = activeMat.fresnel ?? 0.35;
    const dist = activeMat.distortion ?? 0.0;
    if (dom.matMirrorReflectivity && document.activeElement !== dom.matMirrorReflectivity) {
      dom.matMirrorReflectivity.value = String(refl);
      syncRangeVisual(dom.matMirrorReflectivity);
    }
    if (dom.matMirrorReflectivityVal) dom.matMirrorReflectivityVal.textContent = refl.toFixed(2);
    if (dom.matMirrorRoughness && document.activeElement !== dom.matMirrorRoughness) {
      dom.matMirrorRoughness.value = String(rough);
      syncRangeVisual(dom.matMirrorRoughness);
    }
    if (dom.matMirrorRoughnessVal) dom.matMirrorRoughnessVal.textContent = rough.toFixed(2);
    if (dom.matMirrorFresnel && document.activeElement !== dom.matMirrorFresnel) {
      dom.matMirrorFresnel.value = String(fres);
      syncRangeVisual(dom.matMirrorFresnel);
    }
    if (dom.matMirrorFresnelVal) dom.matMirrorFresnelVal.textContent = fres.toFixed(2);
    if (dom.matMirrorDistortion && document.activeElement !== dom.matMirrorDistortion) {
      dom.matMirrorDistortion.value = String(dist);
      syncRangeVisual(dom.matMirrorDistortion);
    }
    if (dom.matMirrorDistortionVal) dom.matMirrorDistortionVal.textContent = dist.toFixed(2);
    if (dom.matMirrorMode && document.activeElement !== dom.matMirrorMode) {
      dom.matMirrorMode.value = activeMat.reflectionMode || 'auto';
    }
    if (dom.matMirrorResolution && document.activeElement !== dom.matMirrorResolution) {
      dom.matMirrorResolution.value = String(activeMat.resolution ?? 512);
    }
  } else if (shaderType === 'node_shader') {
    const sid = activeMat.shaderId || getObjectShaderId(sceneStore.selected) || '';
    if (dom.matNodeShaderSelect && document.activeElement !== dom.matNodeShaderSelect && sid) {
      dom.matNodeShaderSelect.value = sid;
    }
  }
  syncNodeShaderStatusUI(activeMat);
}

export function syncMaterialInspectorControls(mat) {
  if (!dom.matShaderType) return;
  const target = sceneStore.selected;
  const targetId = target?.id ?? null;
  if (targetId !== _lastTexPickerTargetId) {
    closeTexturePicker();
    _lastTexPickerTargetId = targetId;
  }

  const activeMat = getFocusedOrPassedMat(mat) || mat;
  if (!activeMat) return;
  _activeMaterial = activeMat;
  _activeMaterialTargetId = targetId;

  renderMaterialLibraryBar(target, activeMat);

  const shaderType = activeMat.type || 'standard';
  dom.matShaderType.value = [...(dom.matShaderType.options || [])].some((opt) => opt.value === shaderType)
    ? shaderType
    : 'standard';
  if (activeMat.color && dom.matColor) dom.matColor.value = activeMat.color.getStyle();

  const isStandard = shaderType === 'standard';
  const hasPbr = isStandard && Boolean(activeMat.hasPbr);
  const showShininess = (isStandard && !hasPbr) || shaderType === 'toon' || shaderType === 'dissolve' || shaderType === 'mirror';
  const showSpecular = isStandard || shaderType === 'toon' || shaderType === 'dissolve' || shaderType === 'mirror';
  if (dom.rowMatShininess) dom.rowMatShininess.hidden = !showShininess;
  const displayShininess = typeof activeMat.getShininess === 'function'
    ? activeMat.getShininess()
    : (activeMat.shininess ?? 0);
  if (dom.matShininess) dom.matShininess.value = displayShininess;
  if (dom.matShininessVal) dom.matShininessVal.textContent = String(Math.round(displayShininess));

  if (dom.rowMatSpecular) dom.rowMatSpecular.hidden = !showSpecular;
  const specVal = Number.isFinite(+activeMat.specular) ? +activeMat.specular : 1;
  if (dom.matSpecular) dom.matSpecular.value = String(specVal);
  if (dom.matSpecularVal) dom.matSpecularVal.textContent = specVal.toFixed(2);

  if (dom.matPbrBlock) dom.matPbrBlock.hidden = !isStandard;
  if (isStandard) {
    if (dom.matPbr) dom.matPbr.checked = hasPbr;
    if (dom.matPbrControls) dom.matPbrControls.hidden = !hasPbr;
    const rVal = activeMat.roughness ?? 1;
    const mVal = activeMat.metalness ?? 0;
    const nVal = activeMat.normalScale?.x ?? 1;
    const aoVal = activeMat.aoMapIntensity ?? 1;
    const envVal = activeMat.envMapIntensity ?? 1;
    if (dom.matRoughness) dom.matRoughness.value = rVal;
    if (dom.matRoughnessVal) dom.matRoughnessVal.textContent = rVal.toFixed(2);
    if (dom.matMetalness) dom.matMetalness.value = mVal;
    if (dom.matMetalnessVal) dom.matMetalnessVal.textContent = mVal.toFixed(2);
    if (dom.matNormalScale) dom.matNormalScale.value = nVal;
    if (dom.matNormalScaleVal) dom.matNormalScaleVal.textContent = nVal.toFixed(2);
    if (dom.matAoIntensity) dom.matAoIntensity.value = aoVal;
    if (dom.matAoIntensityVal) dom.matAoIntensityVal.textContent = aoVal.toFixed(2);
    if (dom.matEnvIntensity) dom.matEnvIntensity.value = envVal;
    if (dom.matEnvIntensityVal) dom.matEnvIntensityVal.textContent = envVal.toFixed(2);

    syncMaterialPbrMapsUI(activeMat);
  }

  syncAlphaSurfaceControls(activeMat);
  if (dom.matOpacity) dom.matOpacity.value = activeMat.opacity ?? 1;
  if (dom.matOpacityVal) dom.matOpacityVal.textContent = (activeMat.opacity ?? 1).toFixed(2);
  syncMaterialTextureUI(activeMat);
  if (dom.matWireframe) dom.matWireframe.checked = Boolean(activeMat.wireframe);

  if (dom.shaderParams) {
    const groups = dom.shaderParams.querySelectorAll('.shader-param-group');
    let hasGroup = false;
    groups.forEach((g) => {
      const active = g.dataset.shaderGroup === shaderType;
      g.hidden = !active;
      if (active) hasGroup = true;
    });
    dom.shaderParams.hidden = !hasGroup;
  }

  if (shaderType === 'toon') {
    if (dom.matToonSteps) dom.matToonSteps.value = activeMat.steps ?? 3;
    if (dom.matToonStepsVal) dom.matToonStepsVal.textContent = String(Math.round(activeMat.steps ?? 3));
    if (dom.matToonInk) dom.matToonInk.value = activeMat.inkWidth ?? 0.22;
    if (dom.matToonInkVal) dom.matToonInkVal.textContent = (activeMat.inkWidth ?? 0.22).toFixed(2);
    if (dom.matToonRim) dom.matToonRim.value = activeMat.rimStrength ?? 0.7;
    if (dom.matToonRimVal) dom.matToonRimVal.textContent = (activeMat.rimStrength ?? 0.7).toFixed(2);
    if (activeMat.shadowColor && dom.matToonShadow) dom.matToonShadow.value = activeMat.shadowColor.getStyle();
  } else if (shaderType === 'hologram') {
    if (dom.matHoloDensity) dom.matHoloDensity.value = activeMat.scanlineDensity ?? 18;
    if (dom.matHoloDensityVal) dom.matHoloDensityVal.textContent = String(Math.round(activeMat.scanlineDensity ?? 18));
    if (dom.matHoloGlitch) dom.matHoloGlitch.value = activeMat.glitchStrength ?? 0.35;
    if (dom.matHoloGlitchVal) dom.matHoloGlitchVal.textContent = (activeMat.glitchStrength ?? 0.35).toFixed(2);
  } else if (shaderType === 'matcap') {
    if (dom.matMatcapGloss) dom.matMatcapGloss.value = activeMat.glossiness ?? 0.55;
    if (dom.matMatcapGlossVal) dom.matMatcapGlossVal.textContent = (activeMat.glossiness ?? 0.55).toFixed(2);
    if (dom.matMatcapMetal) dom.matMatcapMetal.value = activeMat.metalness ?? 0.25;
    if (dom.matMatcapMetalVal) dom.matMatcapMetalVal.textContent = (activeMat.metalness ?? 0.25).toFixed(2);
  } else if (shaderType === 'fresnel') {
    if (dom.matFresnelIntensity) dom.matFresnelIntensity.value = activeMat.fresnelIntensity ?? 1.6;
    if (dom.matFresnelIntensityVal) dom.matFresnelIntensityVal.textContent = (activeMat.fresnelIntensity ?? 1.6).toFixed(2);
    if (dom.matFresnelIrid) dom.matFresnelIrid.value = activeMat.iridescence ?? 0.55;
    if (dom.matFresnelIridVal) dom.matFresnelIridVal.textContent = (activeMat.iridescence ?? 0.55).toFixed(2);
    if (activeMat.rimColor && dom.matFresnelRim) dom.matFresnelRim.value = activeMat.rimColor.getStyle();
  } else if (shaderType === 'dissolve') {
    const autoAnim = activeMat.autoAnimate !== false;
    if (dom.matDissolveAuto) dom.matDissolveAuto.checked = autoAnim;
    if (dom.rowDissolveProgress) dom.rowDissolveProgress.hidden = autoAnim;
    if (dom.matDissolveProgress) dom.matDissolveProgress.value = activeMat.progress ?? 0.35;
    if (dom.matDissolveProgressVal) dom.matDissolveProgressVal.textContent = (activeMat.progress ?? 0.35).toFixed(2);
    if (activeMat.edgeColor && dom.matDissolveEdge) dom.matDissolveEdge.value = activeMat.edgeColor.getStyle();
  } else if (shaderType === 'mirror') {
    const refl = activeMat.reflectivity ?? 0.92;
    const rough = activeMat.roughness ?? 0.02;
    const fres = activeMat.fresnel ?? 0.35;
    const dist = activeMat.distortion ?? 0.0;
    if (dom.matMirrorReflectivity) dom.matMirrorReflectivity.value = String(refl);
    if (dom.matMirrorReflectivityVal) dom.matMirrorReflectivityVal.textContent = refl.toFixed(2);
    if (dom.matMirrorRoughness) dom.matMirrorRoughness.value = String(rough);
    if (dom.matMirrorRoughnessVal) dom.matMirrorRoughnessVal.textContent = rough.toFixed(2);
    if (dom.matMirrorFresnel) dom.matMirrorFresnel.value = String(fres);
    if (dom.matMirrorFresnelVal) dom.matMirrorFresnelVal.textContent = fres.toFixed(2);
    if (dom.matMirrorDistortion) dom.matMirrorDistortion.value = String(dist);
    if (dom.matMirrorDistortionVal) dom.matMirrorDistortionVal.textContent = dist.toFixed(2);
    if (dom.matMirrorMode) dom.matMirrorMode.value = activeMat.reflectionMode || 'auto';
    if (dom.matMirrorResolution) dom.matMirrorResolution.value = String(activeMat.resolution ?? 512);
  } else if (shaderType === 'node_shader' && dom.matNodeShaderSelect && typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const shaders = listShaders();
    const activeSid = activeMat.shaderId || getObjectShaderId(sceneStore.selected) || '';
    dom.matNodeShaderSelect.innerHTML = '';
    if (!shaders.length) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'Nuevo shader al abrir editor';
      dom.matNodeShaderSelect.appendChild(opt);
      dom.matNodeShaderSelect.disabled = true;
    } else {
      dom.matNodeShaderSelect.disabled = false;
      for (const s of shaders) {
        const opt = document.createElement('option');
        opt.value = s.id;
        opt.textContent = s.name;
        opt.selected = s.id === activeSid;
        dom.matNodeShaderSelect.appendChild(opt);
      }
    }
  }
  syncNodeShaderStatusUI(activeMat);
}

export function bindMaterialInspectorControls({ onSyncSelectedUI } = {}) {
  _onSyncSelectedUI = onSyncSelectedUI || null;
  const getSelected = () => sceneStore.selected;

  dom.btnMatAddCircle?.addEventListener('click', () => {
    const target = sceneStore.selected;
    const prevMat = target ? getActiveInspectorMaterial(target) : null;
    const created = createNewSharedMaterial({ color: 0xffffff });
    if (target) {
      const targetMats = target.collectMaterials?.({ deduplicate: true }) || [];
      assignMaterialToObject(target, created, {
        onlyReplaceMaterial: targetMats.length > 1 ? prevMat : null,
      });
      _activeMaterial = created;
      _activeMaterialTargetId = target.id ?? null;
      _onSyncSelectedUI?.();
      if (!dom.menuObject || dom.menuObject.hidden) {
        syncMaterialInspectorControls(created);
      }
      setStatus(`Nuevo material "${created.name}" creado y asignado.`);
    } else {
      _activeMaterial = created;
      _activeMaterialTargetId = null;
      renderMaterialLibraryBar(null, created);
      setStatus(`Nuevo material "${created.name}" creado.`);
    }
  });

  dom.matShaderType?.addEventListener('change', (e) => {
    const target = sceneStore.selected;
    if (!target) return;
    const prevMat = getActiveInspectorMaterial(target);
    const wasDefault = isDefaultMaterial(prevMat);
    const usedElsewhere = prevMat && !wasDefault && isMaterialUsedElsewhere(prevMat, target);

    if (e.target.value === 'node_shader') {
      const asset = convertObjectToNodeShader(target, 'principled');
      const nextMat = target.getPrimaryMaterial?.() || null;
      if (nextMat) {
        if (nextMat.userData) {
          delete nextMat.userData.isDefaultMaterial;
          delete nextMat.userData.matId;
        }
        if (wasDefault || usedElsewhere) registerSharedMaterial(nextMat);
        else swapMaterialInLibrary(prevMat, nextMat);
        _activeMaterial = nextMat;
        _activeMaterialTargetId = target.id ?? null;
      }
      syncShaderUI?.({ fit: false });
      _onSyncSelectedUI?.();
      setStatus(`Material de nodos "${asset?.name || 'Personalizado'}" asignado.`);
      return;
    }

    applyMaterialType(target, e.target.value);
    const nextMat = target.getPrimaryMaterial?.() || null;
    if (nextMat) {
      if (nextMat.userData) {
        delete nextMat.userData.isDefaultMaterial;
        delete nextMat.userData.matId;
      }
      if (wasDefault || usedElsewhere) {
        if (wasDefault) {
          sceneStore.materialCounter = (sceneStore.materialCounter || 0) + 1;
          nextMat.name = `Material ${sceneStore.materialCounter}`;
        }
        registerSharedMaterial(nextMat);
      } else {
        swapMaterialInLibrary(prevMat, nextMat);
      }
      _activeMaterial = nextMat;
      _activeMaterialTargetId = target.id ?? null;
    }
    syncShaderUI?.({ fit: false });
    _onSyncSelectedUI?.();
  });

  dom.matNodeShaderSelect?.addEventListener('change', (e) => {
    const target = sceneStore.selected;
    const shaderId = e.target.value;
    if (!target || !shaderId) return;
    assignShaderToObject(target, shaderId);
    const nextMat = target.getPrimaryMaterial?.() || null;
    if (nextMat) {
      registerSharedMaterial(nextMat);
      _activeMaterial = nextMat;
      _activeMaterialTargetId = target.id ?? null;
    }
    _onSyncSelectedUI?.();
    syncShaderUI?.({ fit: false });
    setStatus('Shader de nodos asignado al objeto.');
  });

  dom.btnMatOpenShaderEditor?.addEventListener('click', () => {
    const target = sceneStore.selected;
    if (!target) return;
    closeAllPopovers();
    openShaderEditorForObject(target);
  });

  dom.btnMatRemoveShader?.addEventListener('click', () => {
    const target = sceneStore.selected;
    if (!target) return;
    const prevMat = getActiveInspectorMaterial(target);
    const sid = getObjectShaderId(target);
    let removed = 0;
    if (sid) {
      removed = removeShaderFromObject(target, sid);
    } else {
      const mat = target.getPrimaryMaterial?.();
      if (mat?.isNodeShaderMaterial) {
        applyMaterialType(target, 'standard');
        removed = 1;
      }
    }
    if (removed > 0) {
      const nextMat = target.getPrimaryMaterial?.() || null;
      if (nextMat) {
        if (prevMat && !isDefaultMaterial(prevMat) && !isMaterialUsedElsewhere(prevMat, target)) {
          swapMaterialInLibrary(prevMat, nextMat);
        } else {
          registerSharedMaterial(nextMat);
        }
        _activeMaterial = nextMat;
        _activeMaterialTargetId = target.id ?? null;
      }
      _onSyncSelectedUI?.();
      syncShaderUI?.({ fit: false });
      setStatus(`Shader quitado de ${target.name || 'objeto'}.`);
    }
  });

  dom.btnMatApplyShaderScene?.addEventListener('click', () => {
    const target = sceneStore.selected;
    const sid = dom.matNodeShaderSelect?.value || getObjectShaderId(target);
    if (!sid) {
      setStatus('Selecciona o crea primero un shader de nodos.', true);
      return;
    }
    const count = assignShaderToScene(sid);
    _onSyncSelectedUI?.();
    syncShaderUI?.({ fit: false });
    setStatus(count > 0 ? `Shader aplicado a ${count} mallas de la escena.` : 'No hay mallas en la escena.', count === 0);
  });

  dom.matColor?.addEventListener('input', (e) => {
    mutateActiveMaterial((mat) => {
      if (mat.color) mat.color.set(e.target.value);
    });
  });
  bindAutoKeyframeControl(dom.matColor, getSelected, 'material.color');

  dom.matShininess?.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    if (dom.matShininessVal) dom.matShininessVal.textContent = String(val);
    mutateActiveMaterial((mat) => {
      if (typeof mat.setShininess === 'function') mat.setShininess(val);
      else mat.shininess = val;
    });
  });
  bindAutoKeyframeControl(dom.matShininess, getSelected, 'material.shininess');

  dom.matSpecular?.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    if (dom.matSpecularVal) dom.matSpecularVal.textContent = val.toFixed(2);
    mutateActiveMaterial((mat) => {
      mat.specular = val;
    });
  });
  bindAutoKeyframeControl(dom.matSpecular, getSelected, 'material.specular');

  dom.matPbr?.addEventListener('change', (e) => {
    const enabled = e.target.checked;
    mutateActiveMaterial((mat) => {
      if (typeof mat.setHasPbr === 'function') mat.setHasPbr(enabled);
    });
    _onSyncSelectedUI?.();
  });

  dom.matRoughness?.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    if (dom.matRoughnessVal) dom.matRoughnessVal.textContent = val.toFixed(2);
    mutateActiveMaterial((mat) => {
      if (mat.type === 'standard') mat.roughness = val;
    });
  });
  bindAutoKeyframeControl(dom.matRoughness, getSelected, 'material.roughness');

  dom.matMetalness?.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    if (dom.matMetalnessVal) dom.matMetalnessVal.textContent = val.toFixed(2);
    mutateActiveMaterial((mat) => {
      if (mat.type === 'standard') mat.metalness = val;
    });
  });
  bindAutoKeyframeControl(dom.matMetalness, getSelected, 'material.metalness');

  dom.matNormalScale?.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    if (dom.matNormalScaleVal) dom.matNormalScaleVal.textContent = val.toFixed(2);
    mutateActiveMaterial((mat) => {
      if (mat.type === 'standard' && mat.normalScale) mat.normalScale.set(val, val);
    });
  });
  bindAutoKeyframeControl(dom.matNormalScale, getSelected, 'material.normalScale');

  dom.matAoIntensity?.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    if (dom.matAoIntensityVal) dom.matAoIntensityVal.textContent = val.toFixed(2);
    mutateActiveMaterial((mat) => {
      if (mat.type === 'standard') mat.aoMapIntensity = val;
    });
  });
  bindAutoKeyframeControl(dom.matAoIntensity, getSelected, 'material.aoMapIntensity');

  dom.matEnvIntensity?.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    if (dom.matEnvIntensityVal) dom.matEnvIntensityVal.textContent = val.toFixed(2);
    mutateActiveMaterial((mat) => {
      if (mat.type === 'standard') mat.envMapIntensity = val;
    });
  });
  bindAutoKeyframeControl(dom.matEnvIntensity, getSelected, 'material.envMapIntensity');

  // Mini menú selector de texturas importadas + importación de texturas
  {
    dom.btnMatOpenTexMenu?.addEventListener('click', () => {
      if (!sceneStore.selected) return;
      const alreadyOpenForColor = dom.matTexPickerMenu && !dom.matTexPickerMenu.hidden && _texPickerSlot === 'map';
      if (alreadyOpenForColor) {
        closeTexturePicker();
      } else {
        openTexturePicker('map');
      }
    });

    dom.btnMatTexCancel?.addEventListener('click', () => {
      closeTexturePicker();
    });

    dom.btnMatTexConfirm?.addEventListener('click', () => {
      const target = sceneStore.selected;
      const slot = _texPickerSlot || 'map';
      const chosen = _texPickerSelected;
      if (!target || !chosen) return;
      const nextTex = chosen === '__none__' ? null : chosen;
      mutateActiveMaterial((mat) => {
        applyTextureToMaterialSlot(mat, slot, nextTex);
      });
      closeTexturePicker();
      _onSyncSelectedUI?.();
      recordAutoKeyframeIfNeeded([target], { properties: [`material.${slot}`] });
      setStatus(
        nextTex
          ? `Textura "${getTextureDisplayName(nextTex)}" aplicada${slot === 'map' ? '' : ` a ${slot}`}.`
          : 'Textura eliminada.'
      );
    });

    dom.btnMatTexImport?.addEventListener('click', () => {
      if (!sceneStore.selected) return;
      _pendingMapSlot = _texPickerSlot || 'map';
      markFilePickerOpen();
      dom.matMapFileInput?.click();
    });

    dom.btnMatTextureClear?.addEventListener('click', () => {
      const target = sceneStore.selected;
      if (!target) return;
      mutateActiveMaterial((mat) => {
        if ('map' in mat) mat.map = null;
      });
      closeTexturePicker();
      _onSyncSelectedUI?.();
      recordAutoKeyframeIfNeeded([target], { properties: ['material.map'] });
      setStatus('Textura eliminada.');
    });

    dom.btnMatEditMedia?.addEventListener('click', () => {
      const target = sceneStore.selected;
      if (!target) return;
      void openMediaEditorForNode(target);
    });

    document.querySelectorAll('[data-mat-map]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!sceneStore.selected) return;
        const slot = btn.dataset.matMap || 'map';
        openTexturePicker(slot);
      });
    });

    document.querySelectorAll('[data-mat-map-clear]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = sceneStore.selected;
        if (!target) return;
        const slot = btn.dataset.matMapClear;
        mutateActiveMaterial((mat) => {
          if (slot in mat && (mat.type === 'standard' || slot === 'map')) {
            mat[slot] = null;
          }
        });
        _onSyncSelectedUI?.();
        recordAutoKeyframeIfNeeded([target], { properties: [`material.${slot}`] });
        setStatus(`Mapa "${slot}" eliminado.`);
      });
    });

    dom.matMapFileInput?.addEventListener('change', async (e) => {
      const input = e.target;
      const file = input?.files?.[0];
      const target = sceneStore.selected;
      if (!file || !target) {
        if (input) input.value = '';
        return;
      }
      const slot = _texPickerSlot || _pendingMapSlot || 'map';
      const colorSpace = slot === 'map' || slot === 'emissiveMap' ? 'srgb' : 'linear';

      const handleLoadedTexture = (tex, extraInfo = '') => {
        registerImportedTexture(tex, { name: file.name });
        const menuOpen = Boolean(dom.matTexPickerMenu && !dom.matTexPickerMenu.hidden);
        if (menuOpen) {
          _texPickerSelected = tex;
          renderTexturePickerList();
          setStatus(`Textura "${file.name}" importada${extraInfo}. Pulsa ✓ para aplicarla.`);
          return;
        }
        mutateActiveMaterial((mat) => {
          applyTextureToMaterialSlot(mat, slot, tex);
        });
        if (sceneStore.selected === target) _onSyncSelectedUI?.();
        recordAutoKeyframeIfNeeded([target], { properties: [`material.${slot}`] });
        setStatus(`Textura "${file.name}" aplicada${slot === 'map' ? '' : ` a ${slot}`}${extraInfo}.`);
      };

      setFileImportBusy(true);
      try {
        if (/\.ktx2$/i.test(file.name)) {
          setStatus(`Transcodificando textura KTX2: ${file.name}...`);
          try {
            if (!viewport.ktx2Loader) {
              const { KTX2Loader } = await loadKTX2Loader();
              viewport.ktx2Loader = new KTX2Loader().detectSupport(viewport.renderer);
            }
            const tex = await viewport.ktx2Loader.loadFile(file, { colorSpace });
            tex.name = file.name;
            tex.userData = { ...(tex.userData || {}), customName: file.name };
            const fmtTag = tex.compressed ? 'comprimida GPU' : 'RGBA32';
            handleLoadedTexture(tex, ` (${tex.width || 0}×${tex.height || 0}, ${fmtTag})`);
          } catch (err) {
            setStatus(`Error al cargar KTX2 "${file.name}": ${err?.message || err}`, true);
          }
          return;
        }

        await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => {
            const img = new Image();
            img.onload = () => {
              const tex = new Texture(img, {
                width: img.naturalWidth || img.width,
                height: img.naturalHeight || img.height,
                colorSpace,
                name: file.name,
                userData: { customName: file.name },
              });
              tex.needsUpdate = true;
              handleLoadedTexture(tex);
              resolve();
            };
            img.onerror = () => {
              setStatus(`No se pudo decodificar la imagen "${file.name}".`, true);
              resolve();
            };
            img.src = reader.result;
          };
          reader.onerror = () => {
            setStatus(`Error leyendo "${file.name}".`, true);
            resolve();
          };
          reader.readAsDataURL(file);
        });
      } finally {
        setFileImportBusy(false);
        if (input) input.value = '';
      }
    });
  }

  dom.matAlphaMode?.addEventListener('change', (e) => {
    const target = sceneStore.selected;
    if (!target) return;
    const mode = e.target.value;
    const { material: active } = mutateActiveMaterial((mat) => {
      if (mode === 'opaque') {
        mat.softCutout = false;
        mat.transparent = false;
        if (mat.depthWrite === false) mat.depthWrite = undefined;
        if ('alphaTest' in mat) mat.alphaTest = 0;
        if ((mat.opacity ?? 1) < 0.999) {
          if (typeof mat.setOpacity === 'function') mat.setOpacity(1);
          else mat.opacity = 1;
        }
      } else if (mode === 'mask') {
        mat.softCutout = false;
        mat.transparent = false;
        if (mat.depthWrite === false) mat.depthWrite = undefined;
        if ('alphaTest' in mat) {
          mat.alphaTest = (mat.alphaTest ?? 0) > 0 ? mat.alphaTest : 0.5;
        }
      } else if (mode === 'soft-cutout') {
        mat.softCutout = true;
        mat.transparent = false;
        if (mat.depthWrite === false) mat.depthWrite = undefined;
        if ('alphaTest' in mat) {
          mat.alphaTest = (mat.alphaTest ?? 0) > 0 ? mat.alphaTest : 0.5;
        }
      } else if (mode === 'blend') {
        mat.softCutout = false;
        mat.transparent = true;
        if ('alphaTest' in mat) mat.alphaTest = 0;
      }
    });
    if (active) {
      syncAlphaSurfaceControls(active);
      if (dom.matOpacity) {
        dom.matOpacity.value = String(active.opacity ?? 1);
        syncRangeVisual(dom.matOpacity);
      }
      if (dom.matOpacityVal) dom.matOpacityVal.textContent = (active.opacity ?? 1).toFixed(2);
    }
    recordAutoKeyframeIfNeeded([target], { properties: ['material.alphaTest', 'material.opacity'] });
  });

  dom.matAlphaTest?.addEventListener('input', (e) => {
    const val = Math.max(0.01, Math.min(0.99, Number(e.target.value) || 0.5));
    if (dom.matAlphaTestVal) dom.matAlphaTestVal.textContent = val.toFixed(2);
    mutateActiveMaterial((mat) => {
      if ('alphaTest' in mat) mat.alphaTest = val;
    });
  });
  bindAutoKeyframeControl(dom.matAlphaTest, getSelected, 'material.alphaTest');

  dom.matOpacity?.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    if (dom.matOpacityVal) dom.matOpacityVal.textContent = val.toFixed(2);
    const { material: active } = mutateActiveMaterial((mat) => {
      if (typeof mat.setOpacity === 'function') mat.setOpacity(val);
      else {
        mat.opacity = val;
        if (!mat.softCutout) mat.transparent = val < 0.999;
      }
    });
    const sel = sceneStore.selected;
    if (sel?.userData?.imageMedia) sel.userData.imageMedia.opacity = val;
    if (sel?.userData?.videoMedia) sel.userData.videoMedia.opacity = val;
    if (active) syncAlphaSurfaceControls(active, { respectFocus: true });
  });
  bindAutoKeyframeControl(dom.matOpacity, getSelected, 'material.opacity');

  dom.matSide?.addEventListener('change', (e) => {
    const side = e.target.value;
    if (side !== 'front' && side !== 'back' && side !== 'double') return;
    mutateActiveMaterial((mat) => {
      mat.side = side;
    });
  });

  dom.matWireframe?.addEventListener('change', (e) => {
    const target = sceneStore.selected;
    if (!target) return;
    mutateActiveMaterial((mat) => {
      mat.wireframe = e.target.checked;
    });
    recordAutoKeyframeIfNeeded([target], { properties: ['material.wireframe'] });
  });

  dom.objCastShadow?.addEventListener('change', (e) => {
    const target = sceneStore.selected;
    if (!target) return;
    target.setCastShadowRecursive(e.target.checked);
    recordAutoKeyframeIfNeeded([target], { properties: ['castShadow'] });
  });

  dom.objReceiveShadow?.addEventListener('change', (e) => {
    const target = sceneStore.selected;
    if (!target) return;
    const checked = e.target.checked;
    target.setReceiveShadowRecursive?.(checked);
    if (checked) {
      target.collectMaterials?.().forEach((mat) => {
        if (mat.receiveShadow === false) mat.receiveShadow = true;
      });
    }
    recordAutoKeyframeIfNeeded([target], { properties: ['receiveShadow'] });
  });

  dom.objAutoSpin?.addEventListener('change', (e) => {
    if (!sceneStore.selected) return;
    if (e.target.checked) sceneStore.spinObjects.add(sceneStore.selected);
    else sceneStore.spinObjects.delete(sceneStore.selected);
  });

  dom.matToonSteps?.addEventListener('input', (e) => {
    const v = Number(e.target.value);
    if (dom.matToonStepsVal) dom.matToonStepsVal.textContent = String(v);
    mutateActiveMaterial((mat) => { if (mat.type === 'toon') mat.steps = v; });
  });
  bindAutoKeyframeControl(dom.matToonSteps, getSelected, 'material.steps');

  dom.matToonInk?.addEventListener('input', (e) => {
    const v = Number(e.target.value);
    if (dom.matToonInkVal) dom.matToonInkVal.textContent = v.toFixed(2);
    mutateActiveMaterial((mat) => { if (mat.type === 'toon') mat.inkWidth = v; });
  });
  bindAutoKeyframeControl(dom.matToonInk, getSelected, 'material.inkWidth');

  dom.matToonRim?.addEventListener('input', (e) => {
    const v = Number(e.target.value);
    if (dom.matToonRimVal) dom.matToonRimVal.textContent = v.toFixed(2);
    mutateActiveMaterial((mat) => { if (mat.type === 'toon') mat.rimStrength = v; });
  });
  bindAutoKeyframeControl(dom.matToonRim, getSelected, 'material.rimStrength');

  dom.matToonShadow?.addEventListener('input', (e) => {
    mutateActiveMaterial((mat) => { if (mat.type === 'toon' && mat.shadowColor) mat.shadowColor.set(e.target.value); });
  });
  bindAutoKeyframeControl(dom.matToonShadow, getSelected, 'material.shadowColor');

  dom.matHoloDensity?.addEventListener('input', (e) => {
    const v = Number(e.target.value);
    if (dom.matHoloDensityVal) dom.matHoloDensityVal.textContent = String(v);
    mutateActiveMaterial((mat) => { if (mat.type === 'hologram') mat.scanlineDensity = v; });
  });
  bindAutoKeyframeControl(dom.matHoloDensity, getSelected, 'material.scanlineDensity');

  dom.matHoloGlitch?.addEventListener('input', (e) => {
    const v = Number(e.target.value);
    if (dom.matHoloGlitchVal) dom.matHoloGlitchVal.textContent = v.toFixed(2);
    mutateActiveMaterial((mat) => { if (mat.type === 'hologram') mat.glitchStrength = v; });
  });
  bindAutoKeyframeControl(dom.matHoloGlitch, getSelected, 'material.glitchStrength');

  dom.matMatcapGloss?.addEventListener('input', (e) => {
    const v = Number(e.target.value);
    if (dom.matMatcapGlossVal) dom.matMatcapGlossVal.textContent = v.toFixed(2);
    mutateActiveMaterial((mat) => { if (mat.type === 'matcap') mat.glossiness = v; });
  });
  bindAutoKeyframeControl(dom.matMatcapGloss, getSelected, 'material.glossiness');

  dom.matMatcapMetal?.addEventListener('input', (e) => {
    const v = Number(e.target.value);
    if (dom.matMatcapMetalVal) dom.matMatcapMetalVal.textContent = v.toFixed(2);
    mutateActiveMaterial((mat) => { if (mat.type === 'matcap') mat.metalness = v; });
  });
  bindAutoKeyframeControl(dom.matMatcapMetal, getSelected, 'material.metalness');

  dom.matFresnelIntensity?.addEventListener('input', (e) => {
    const v = Number(e.target.value);
    if (dom.matFresnelIntensityVal) dom.matFresnelIntensityVal.textContent = v.toFixed(2);
    mutateActiveMaterial((mat) => { if (mat.type === 'fresnel') mat.fresnelIntensity = v; });
  });
  bindAutoKeyframeControl(dom.matFresnelIntensity, getSelected, 'material.fresnelIntensity');

  dom.matFresnelIrid?.addEventListener('input', (e) => {
    const v = Number(e.target.value);
    if (dom.matFresnelIridVal) dom.matFresnelIridVal.textContent = v.toFixed(2);
    mutateActiveMaterial((mat) => { if (mat.type === 'fresnel') mat.iridescence = v; });
  });
  bindAutoKeyframeControl(dom.matFresnelIrid, getSelected, 'material.iridescence');

  dom.matFresnelRim?.addEventListener('input', (e) => {
    mutateActiveMaterial((mat) => { if (mat.type === 'fresnel' && mat.rimColor) mat.rimColor.set(e.target.value); });
  });
  bindAutoKeyframeControl(dom.matFresnelRim, getSelected, 'material.rimColor');

  dom.matDissolveAuto?.addEventListener('change', (e) => {
    const target = sceneStore.selected;
    const checked = e.target.checked;
    if (dom.rowDissolveProgress) dom.rowDissolveProgress.hidden = checked;
    mutateActiveMaterial((mat) => { if (mat.type === 'dissolve') mat.autoAnimate = checked; });
    if (target) recordAutoKeyframeIfNeeded([target], { properties: ['material.autoAnimate'] });
  });

  dom.matDissolveProgress?.addEventListener('input', (e) => {
    const v = Number(e.target.value);
    if (dom.matDissolveProgressVal) dom.matDissolveProgressVal.textContent = v.toFixed(2);
    mutateActiveMaterial((mat) => { if (mat.type === 'dissolve') mat.progress = v; });
  });
  bindAutoKeyframeControl(dom.matDissolveProgress, getSelected, 'material.progress');

  dom.matDissolveEdge?.addEventListener('input', (e) => {
    mutateActiveMaterial((mat) => { if (mat.type === 'dissolve' && mat.edgeColor) mat.edgeColor.set(e.target.value); });
  });
  bindAutoKeyframeControl(dom.matDissolveEdge, getSelected, 'material.edgeColor');

  dom.matMirrorReflectivity?.addEventListener('input', (e) => {
    const v = Number(e.target.value);
    if (dom.matMirrorReflectivityVal) dom.matMirrorReflectivityVal.textContent = v.toFixed(2);
    mutateActiveMaterial((mat) => { if (mat.type === 'mirror') mat.reflectivity = v; });
  });
  bindAutoKeyframeControl(dom.matMirrorReflectivity, getSelected, 'material.reflectivity');

  dom.matMirrorRoughness?.addEventListener('input', (e) => {
    const v = Number(e.target.value);
    if (dom.matMirrorRoughnessVal) dom.matMirrorRoughnessVal.textContent = v.toFixed(2);
    mutateActiveMaterial((mat) => { if (mat.type === 'mirror') mat.roughness = v; });
  });
  bindAutoKeyframeControl(dom.matMirrorRoughness, getSelected, 'material.roughness');

  dom.matMirrorFresnel?.addEventListener('input', (e) => {
    const v = Number(e.target.value);
    if (dom.matMirrorFresnelVal) dom.matMirrorFresnelVal.textContent = v.toFixed(2);
    mutateActiveMaterial((mat) => { if (mat.type === 'mirror') mat.fresnel = v; });
  });
  bindAutoKeyframeControl(dom.matMirrorFresnel, getSelected, 'material.fresnel');

  dom.matMirrorDistortion?.addEventListener('input', (e) => {
    const v = Number(e.target.value);
    if (dom.matMirrorDistortionVal) dom.matMirrorDistortionVal.textContent = v.toFixed(2);
    mutateActiveMaterial((mat) => { if (mat.type === 'mirror') mat.distortion = v; });
  });
  bindAutoKeyframeControl(dom.matMirrorDistortion, getSelected, 'material.distortion');

  dom.matMirrorMode?.addEventListener('change', (e) => {
    const val = e.target.value;
    if (val !== 'auto' && val !== 'planar' && val !== 'cube') return;
    mutateActiveMaterial((mat) => { if (mat.type === 'mirror') mat.reflectionMode = val; });
  });

  dom.matMirrorResolution?.addEventListener('change', (e) => {
    const val = Math.max(128, Math.min(2048, Math.round(Number(e.target.value) || 512)));
    mutateActiveMaterial((mat) => { if (mat.type === 'mirror') mat.resolution = val; });
  });
}
