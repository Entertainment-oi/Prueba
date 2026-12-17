import { StandardMaterial, Texture } from '../../../made3d.module.js';
import { convertMaterial } from '../../../src/modules/stylized.js';
import { sceneStore } from '../../store.js';
import { isInternalHelperNode } from '../../project/serializer/buffers.js';
import { getDirectImageDataUrl, textureToCanvas, mip0ToCanvas } from '../../project/serializer/textures.js';

const TEXTURE_SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'metallicRoughnessMap', 'aoMap', 'emissiveMap', 'matcap'];
const _texThumbCache = new WeakMap();

export function isDefaultMaterial(mat) {
  return Boolean(mat && mat.isMaterial && mat.userData?.isDefaultMaterial === true);
}

export function getOrCreateDefaultMaterial() {
  if (sceneStore.defaultMaterial && sceneStore.defaultMaterial.isMaterial) {
    if (!Array.isArray(sceneStore.materials)) sceneStore.materials = [];
    if (!sceneStore.materials.includes(sceneStore.defaultMaterial)) {
      sceneStore.materials.unshift(sceneStore.defaultMaterial);
    }
    return sceneStore.defaultMaterial;
  }
  const def = new StandardMaterial({
    name: 'Por defecto',
    color: 0xe2e8f0,
    shininess: 36,
    side: 'double',
  });
  def.userData = { isDefaultMaterial: true, matId: 'mat_default' };
  sceneStore.defaultMaterial = def;
  if (!Array.isArray(sceneStore.materials)) sceneStore.materials = [];
  if (!sceneStore.materials.includes(def)) {
    sceneStore.materials.unshift(def);
  }
  return def;
}

export function getTextureDisplayName(tex) {
  if (!tex) return 'Sin textura';
  const raw = tex.userData?.customName || tex.name || '';
  if (raw && String(raw).trim()) return String(raw).trim();
  const imgSrc = typeof tex.image?.src === 'string' ? tex.image.src : '';
  if (imgSrc && !imgSrc.startsWith('data:') && !imgSrc.startsWith('blob:')) {
    const base = imgSrc.split('/').pop()?.split('?')[0];
    if (base) return base;
  }
  return 'Textura';
}

export function getTexturePreviewUrl(tex) {
  if (!tex || !tex.isTexture) return null;
  const cached = _texThumbCache.get(tex);
  if (cached && cached.version === tex.version) return cached.url;

  const direct = getDirectImageDataUrl(tex);
  if (direct) {
    _texThumbCache.set(tex, { version: tex.version, url: direct });
    return direct;
  }

  const img = tex.image;
  if (img && typeof img.src === 'string' && img.src && (img.src.startsWith('blob:') || img.src.startsWith('http'))) {
    _texThumbCache.set(tex, { version: tex.version, url: img.src });
    return img.src;
  }

  if (typeof document === 'undefined') return null;

  let srcCv = textureToCanvas(tex);
  if (!srcCv && tex.mipmaps?.[0] && !tex.compressed) {
    srcCv = mip0ToCanvas(tex.mipmaps[0], tex.flipY === true);
  }
  if (!srcCv) return null;

  try {
    const w = srcCv.width || 64;
    const h = srcCv.height || 64;
    const maxDim = 96;
    let outCv = srcCv;
    if (w > maxDim || h > maxDim) {
      const scale = Math.min(maxDim / w, maxDim / h);
      const tw = Math.max(1, Math.round(w * scale));
      const th = Math.max(1, Math.round(h * scale));
      const thumb = document.createElement('canvas');
      thumb.width = tw;
      thumb.height = th;
      const ctx = thumb.getContext?.('2d');
      if (ctx) {
        ctx.drawImage(srcCv, 0, 0, tw, th);
        outCv = thumb;
      }
    }
    const url = typeof outCv.toDataURL === 'function' ? outCv.toDataURL('image/png') : null;
    if (url) {
      _texThumbCache.set(tex, { version: tex.version, url });
    }
    return url;
  } catch (_) {
    return null;
  }
}

function getTextureDedupKey(tex) {
  if (!tex || !tex.isTexture) return '';
  if (tex.userData?.presetId) return `preset:${tex.userData.presetId}`;
  if (tex.userData?.isPaintTexture) return `paint:${tex.id}`;
  const img = tex.image;
  const src = typeof img?.src === 'string' && img.src ? img.src : '';
  const name = tex.userData?.customName || tex.name || '';
  const cs = tex.colorSpace || 'srgb';
  const fy = tex.flipY !== false ? '1' : '0';
  if (src) return `src:${src}|${cs}|${fy}`;
  if (name && (tex.width || img?.width)) {
    return `named:${name}|${tex.width || img?.width || 0}x${tex.height || img?.height || 0}|${cs}|${fy}`;
  }
  return '';
}

export function registerImportedTexture(tex, { name = '' } = {}) {
  if (!tex || !tex.isTexture) return null;
  if (tex.userData?.presetId) return tex;
  if (name) {
    if (!tex.name) tex.name = name;
    if (!tex.userData) tex.userData = {};
    if (!tex.userData.customName) tex.userData.customName = name;
  }
  if (!Array.isArray(sceneStore.importedTextures)) {
    sceneStore.importedTextures = [];
  }
  if (!sceneStore.importedTextures.includes(tex)) {
    sceneStore.importedTextures.push(tex);
  }
  return tex;
}

export function listAvailableImportedTextures() {
  const out = [];
  const seen = new Set();
  const addTex = (tex) => {
    if (!tex || !tex.isTexture || seen.has(tex)) return;
    if (tex.userData?.presetId) return;
    seen.add(tex);
    out.push(tex);
  };

  for (const tex of Array.isArray(sceneStore.importedTextures) ? sceneStore.importedTextures : []) {
    addTex(tex);
  }
  for (const tex of Array.isArray(sceneStore.paintTextures) ? sceneStore.paintTextures : []) {
    addTex(tex);
  }
  for (const mat of Array.isArray(sceneStore.materials) ? sceneStore.materials : []) {
    if (!mat) continue;
    for (const slot of TEXTURE_SLOTS) {
      if (mat[slot]) addTex(mat[slot]);
    }
  }
  for (const root of Array.isArray(sceneStore.userObjects) ? sceneStore.userObjects : []) {
    if (!root || isInternalHelperNode(root)) continue;
    root.traverse?.((node) => {
      if (!node || isInternalHelperNode(node) || !node.material) return;
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const m of mats) {
        if (!m) continue;
        for (const slot of TEXTURE_SLOTS) {
          if (m[slot]) addTex(m[slot]);
        }
      }
    });
  }
  return out;
}

export function registerSharedMaterial(mat, { name = '' } = {}) {
  if (!mat || !mat.isMaterial) return null;
  if (!Array.isArray(sceneStore.materials)) sceneStore.materials = [];

  if (isDefaultMaterial(mat)) {
    sceneStore.defaultMaterial = mat;
    if (!sceneStore.materials.includes(mat)) {
      sceneStore.materials.unshift(mat);
    }
    return mat;
  }

  // Mantener siempre el material Por defecto en la posición 0
  getOrCreateDefaultMaterial();

  for (const slot of TEXTURE_SLOTS) {
    if (mat[slot]) registerImportedTexture(mat[slot]);
  }

  if (!sceneStore.materials.includes(mat)) {
    if (!mat.name || !String(mat.name).trim()) {
      sceneStore.materialCounter = (sceneStore.materialCounter || 0) + 1;
      mat.name = name || `Material ${sceneStore.materialCounter}`;
    }
    sceneStore.materials.push(mat);
  }
  return mat;
}

export function syncMaterialLibraryFromScene() {
  getOrCreateDefaultMaterial();
  for (const root of Array.isArray(sceneStore.userObjects) ? sceneStore.userObjects : []) {
    if (!root || isInternalHelperNode(root)) continue;
    root.traverse?.((node) => {
      if (!node || isInternalHelperNode(node) || !node.isMesh || !node.material) return;
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const m of mats) {
        if (!m) continue;
        if (isDefaultMaterial(m) && sceneStore.defaultMaterial && m !== sceneStore.defaultMaterial) {
          // Unificar referencias a la instancia única de Por defecto
          if (Array.isArray(node.material)) {
            node.material = node.material.map((item) => (item === m ? sceneStore.defaultMaterial : item));
          } else {
            node.material = sceneStore.defaultMaterial;
          }
        } else {
          registerSharedMaterial(m);
        }
      }
    });
  }
  return sceneStore.materials;
}

export function createEditableMaterialClone(sourceMat, { name = '' } = {}) {
  const cloned = convertMaterial(sourceMat || getOrCreateDefaultMaterial(), null, {});
  if (cloned.userData) {
    const clean = { ...cloned.userData };
    delete clean.isDefaultMaterial;
    delete clean.matId;
    delete clean.isLoaderDefault;
    cloned.userData = clean;
  }
  sceneStore.materialCounter = (sceneStore.materialCounter || 0) + 1;
  cloned.name = name || `Material ${sceneStore.materialCounter}`;
  registerSharedMaterial(cloned);
  return cloned;
}

export function createNewSharedMaterial({ color = 0xffffff, name = '', side = 'double' } = {}) {
  sceneStore.materialCounter = (sceneStore.materialCounter || 0) + 1;
  const mat = new StandardMaterial({
    name: name || `Material ${sceneStore.materialCounter}`,
    color,
    shininess: 36,
    side,
  });
  registerSharedMaterial(mat);
  return mat;
}

function replaceMaterialInObjectSubtree(root, oldMat, newMat) {
  if (!root || !oldMat || !newMat || oldMat === newMat) return 0;
  let replaced = 0;
  root.traverse?.((node) => {
    if (!node || !node.isMesh || !node.material) return;
    if (Array.isArray(node.material)) {
      let changed = false;
      const next = node.material.map((m) => {
        if (m === oldMat) {
          changed = true;
          return newMat;
        }
        return m;
      });
      if (changed) {
        node.material = next;
        replaced++;
      }
    } else if (node.material === oldMat) {
      node.material = newMat;
      replaced++;
    }
  });
  return replaced;
}

export function assignMaterialToObject(target, mat, { onlyReplaceMaterial = null } = {}) {
  if (!target || !mat || !mat.isMaterial) return 0;
  registerSharedMaterial(mat);
  let count = 0;
  target.traverse?.((node) => {
    if (!node || isInternalHelperNode(node) || !node.isMesh) return;
    if (Array.isArray(node.material)) {
      let changed = false;
      const next = node.material.map((m) => {
        if (!onlyReplaceMaterial || m === onlyReplaceMaterial) {
          changed = true;
          return mat;
        }
        return m;
      });
      if (changed) {
        node.material = next;
        count++;
      }
    } else if (!onlyReplaceMaterial || node.material === onlyReplaceMaterial) {
      node.material = mat;
      count++;
    }
  });
  return count;
}

/**
 * Si el material activo es "Por defecto" (no editable), clona un material nuevo
 * para el objeto seleccionado antes de aplicar cualquier edición.
 */
export function ensureEditableMaterialForTarget(target, activeMat) {
  const mat = activeMat || target?.getPrimaryMaterial?.() || null;
  if (!mat) return { material: null, clonedFromDefault: false };
  if (!isDefaultMaterial(mat)) {
    registerSharedMaterial(mat);
    return { material: mat, clonedFromDefault: false };
  }
  const cloned = createEditableMaterialClone(mat);
  if (target) {
    replaceMaterialInObjectSubtree(target, mat, cloned);
  }
  return { material: cloned, clonedFromDefault: true };
}

export function isMaterialUsedElsewhere(mat, excludeRoot) {
  if (!mat) return false;
  let used = false;
  for (const root of Array.isArray(sceneStore.userObjects) ? sceneStore.userObjects : []) {
    if (!root || isInternalHelperNode(root)) continue;
    root.traverse?.((node) => {
      if (used || !node || !node.isMesh || !node.material) return;
      if (excludeRoot) {
        let cur = node;
        let inside = false;
        while (cur) {
          if (cur === excludeRoot) { inside = true; break; }
          cur = cur.parent;
        }
        if (inside) return;
      }
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      if (mats.includes(mat)) used = true;
    });
    if (used) break;
  }
  return used;
}

export function swapMaterialInLibrary(oldMat, newMat) {
  if (!oldMat || !newMat || oldMat === newMat) return;
  if (!Array.isArray(sceneStore.materials)) sceneStore.materials = [];
  if (isDefaultMaterial(oldMat)) {
    registerSharedMaterial(newMat);
    return;
  }
  const idx = sceneStore.materials.indexOf(oldMat);
  if (idx > 0) {
    if (!newMat.name) newMat.name = oldMat.name;
    sceneStore.materials[idx] = newMat;
    for (const slot of TEXTURE_SLOTS) {
      if (newMat[slot]) registerImportedTexture(newMat[slot]);
    }
  } else {
    registerSharedMaterial(newMat);
  }
}

function getMaterialSignature(mat) {
  if (!mat) return '';
  const colorHex = mat.color ? mat.color.getHexString() : 'ffffff';
  const emHex = mat.emissive ? mat.emissive.getHexString() : '000000';
  const mapIds = TEXTURE_SLOTS.map((s) => (mat[s] ? String(mat[s].id) : '0')).join(',');
  return [
    mat.type || 'standard',
    colorHex,
    emHex,
    mat.hasPbr ? 'pbr' : 'phong',
    (mat.roughness ?? 1).toFixed(3),
    (mat.metalness ?? 0).toFixed(3),
    Math.round(mat.shininess ?? 36),
    (mat.opacity ?? 1).toFixed(3),
    (mat.alphaTest ?? 0).toFixed(3),
    mat.softCutout ? 'sc' : '',
    mat.transparent ? 'tr' : '',
    mat.side || 'front',
    mapIds,
  ].join('|');
}

function loadImageFileAsTexture(file, colorSpace = 'srgb') {
  return new Promise((resolve) => {
    if (!file || typeof FileReader === 'undefined' || typeof Image === 'undefined') {
      resolve(null);
      return;
    }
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
        resolve(tex);
      };
      img.onerror = () => resolve(null);
      img.src = reader.result;
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

/**
 * Registra materiales y texturas de un modelo 3D importado y vincula partes que comparten
 * la misma textura o un único mapa de textura para todo el modelo.
 */
export async function indexImportedModelMaterialsAndTextures(
  root,
  { extraFiles = [], loaderTextures = [], loaderMaterials = [], modelName = '' } = {}
) {
  if (!root) return { materials: [], textures: [] };

  const meshes = [];
  root.traverse?.((node) => {
    if (node && !isInternalHelperNode(node) && node.isMesh) {
      meshes.push(node);
    }
  });

  // 1. Unificar texturas duplicadas dentro del modelo (mismo archivo/src/nombre)
  const canonicalTexByKey = new Map();
  const unifyTexture = (tex) => {
    if (!tex || !tex.isTexture) return tex;
    const key = getTextureDedupKey(tex);
    if (key) {
      const existing = canonicalTexByKey.get(key);
      if (existing) return existing;
      canonicalTexByKey.set(key, tex);
    }
    return tex;
  };

  const allModelMaterials = new Set();
  for (const m of loaderMaterials || []) {
    if (m && m.isMaterial) allModelMaterials.add(m);
  }
  for (const mesh of meshes) {
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const m of mats) {
      if (m && m.isMaterial) allModelMaterials.add(m);
    }
  }

  for (const m of allModelMaterials) {
    for (const slot of TEXTURE_SLOTS) {
      if (m[slot]) {
        m[slot] = unifyTexture(m[slot]);
      }
    }
  }

  const boundTextures = new Set();
  for (const m of allModelMaterials) {
    for (const slot of TEXTURE_SLOTS) {
      if (m[slot] && m[slot].isTexture) boundTextures.add(m[slot]);
    }
  }

  // 2. Registrar imágenes sueltas que venían junto al modelo (p. ej. en un .zip o selección múltiple)
  const extraImageFiles = (extraFiles || []).filter((f) => /\.(png|jpe?g|webp|gif|bmp)$/i.test(f?.name || ''));
  const loadedExtraTextures = [];
  if (boundTextures.size === 0 && extraImageFiles.length > 0) {
    for (const imgFile of extraImageFiles) {
      const tex = await loadImageFileAsTexture(imgFile, 'srgb');
      if (tex) {
        const unified = unifyTexture(tex);
        registerImportedTexture(unified, { name: imgFile.name });
        loadedExtraTextures.push(unified);
      }
    }
  }

  // 3. Si el modelo no quedó con ninguna textura en sus mallas pero trae exactamente 1 textura
  //    (del loader o de los archivos adjuntos), vincularla a las partes del modelo.
  const unboundLoaderTex = (loaderTextures || [])
    .filter((t) => t && t.isTexture)
    .map((t) => unifyTexture(t));
  for (const t of unboundLoaderTex) {
    registerImportedTexture(t);
  }

  let singleModelTexture = null;
  if (boundTextures.size === 1) {
    singleModelTexture = Array.from(boundTextures)[0];
  } else if (boundTextures.size === 0 && unboundLoaderTex.length === 1) {
    singleModelTexture = unboundLoaderTex[0];
  } else if (boundTextures.size === 0 && loadedExtraTextures.length === 1) {
    singleModelTexture = loadedExtraTextures[0];
  }

  if (singleModelTexture) {
    for (const mesh of meshes) {
      const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
      for (const m of mats) {
        if (!m || !('map' in m) || m.map) continue;
        // Si el material no tenía textura propia (p.ej. fallback por defecto o material sin mapa cuando el modelo usa 1 sola textura)
        const isFallback = Boolean(m.userData?.isLoaderDefault);
        if (boundTextures.size === 0 || isFallback) {
          m.map = singleModelTexture;
          if (m.userData?.isLoaderDefault) {
            delete m.userData.isLoaderDefault;
            if (m.color && m.color.getHex() !== 0xffffff) {
              m.color.setHex(0xffffff);
            }
          }
          boundTextures.add(singleModelTexture);
        }
      }
    }
  }

  // 4. Si todos los meshes usaban únicamente material de respaldo del loader (sin materiales ni texturas reales),
  //    vincularlos al material Por defecto compartido del editor; de lo contrario deduplicar materiales idénticos
  //    de partes divididas y registrarlos en la librería compartida.
  const nonDefaultMats = [];
  const onlyLoaderDefaults =
    allModelMaterials.size > 0 &&
    Array.from(allModelMaterials).every((m) => Boolean(m.userData?.isLoaderDefault) && !m.map);

  if (onlyLoaderDefaults) {
    const defMat = getOrCreateDefaultMaterial();
    for (const mesh of meshes) {
      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map(() => defMat);
      } else {
        mesh.material = defMat;
      }
    }
  } else {
    const matBySignature = new Map();
    const remapMat = (m) => {
      if (!m || !m.isMaterial) return m;
      if (m.userData?.isLoaderDefault) {
        if (!m.map) {
          return getOrCreateDefaultMaterial();
        }
        delete m.userData.isLoaderDefault;
      }
      const sig = getMaterialSignature(m);
      const existing = matBySignature.get(sig);
      if (existing) return existing;
      matBySignature.set(sig, m);
      return m;
    };

    const baseLabel = String(modelName || root.name || 'Modelo').replace(/\.[^.]+$/, '').trim();
    let idx = 1;
    for (const mesh of meshes) {
      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map((m) => remapMat(m));
      } else if (mesh.material) {
        mesh.material = remapMat(mesh.material);
      }
    }
    for (const m of matBySignature.values()) {
      if (isDefaultMaterial(m)) continue;
      if (!m.name || !String(m.name).trim() || m.name === 'Default') {
        m.name = matBySignature.size === 1 && baseLabel ? baseLabel : `${baseLabel || 'Material'} ${idx}`;
      }
      idx++;
      registerSharedMaterial(m);
      nonDefaultMats.push(m);
    }
  }

  for (const t of boundTextures) {
    registerImportedTexture(t);
  }

  return {
    materials: nonDefaultMats,
    textures: listAvailableImportedTextures(),
  };
}
