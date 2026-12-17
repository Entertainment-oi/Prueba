// Ayudas de intersección que usan el picking de mallas, huesos y mallas con esqueleto.
// Los bucles usan números sueltos (x, y, z) para no crear objetos por vértice.

import { Vec3 } from '../math/Vec3.js';
import { Vec2 } from '../math/Vec2.js';
import { Mat4 } from '../math/Mat4.js';

const _invMat = new Mat4();
let _raySeen = new Uint32Array(0);
let _rayStamp = 0;

function _nextRaySeen(tris) {
  if (_raySeen.length < tris) {
    _raySeen = new Uint32Array(tris);
    _rayStamp = 0;
  }
  _rayStamp++;
  if (_rayStamp >= 0xfffffffe) {
    _raySeen.fill(0);
    _rayStamp = 1;
  }
  return _rayStamp;
}

function _buildRayGrid(geo, arr, idx, tris, bb) {
  const pad = 1e-4;
  const minX = bb.min.x - pad, minY = bb.min.y - pad, minZ = bb.min.z - pad;
  const maxX = bb.max.x + pad, maxY = bb.max.y + pad, maxZ = bb.max.z + pad;
  const dx = Math.max(1e-4, maxX - minX);
  const dy = Math.max(1e-4, maxY - minY);
  const dz = Math.max(1e-4, maxZ - minZ);
  const maxD = Math.max(dx, dy, dz);
  const effX = Math.max(dx, maxD * 0.05);
  const effY = Math.max(dy, maxD * 0.05);
  const effZ = Math.max(dz, maxD * 0.05);
  const targetCells = Math.min(4096, Math.max(64, tris >> 1));
  const scale = Math.cbrt(targetCells / (effX * effY * effZ));
  let nx = Math.max(1, Math.min(24, Math.round(dx * scale)));
  let ny = Math.max(1, Math.min(24, Math.round(dy * scale)));
  let nz = Math.max(1, Math.min(24, Math.round(dz * scale)));
  while (nx * ny * nz > 4096) {
    if (nx >= ny && nx >= nz && nx > 1) nx--;
    else if (ny >= nz && ny > 1) ny--;
    else if (nz > 1) nz--;
    else break;
  }
  const cellX = dx / nx, cellY = dy / ny, cellZ = dz / nz;
  const invX = nx / dx, invY = ny / dy, invZ = nz / dz;
  const numCells = nx * ny * nz;
  const counts = new Int32Array(numCells);
  const overflowList = [];

  for (let t = 0; t < tris; t++) {
    const t3 = t * 3;
    const ia = idx ? idx[t3] : t3, ib = idx ? idx[t3 + 1] : t3 + 1, ic = idx ? idx[t3 + 2] : t3 + 2;
    const a3 = ia * 3, b3 = ib * 3, c3 = ic * 3;
    const ax = arr[a3], ay = arr[a3 + 1], az = arr[a3 + 2];
    const bx = arr[b3], by = arr[b3 + 1], bz = arr[b3 + 2];
    const cx = arr[c3], cy = arr[c3 + 1], cz = arr[c3 + 2];
    const tminX = ax < bx ? (ax < cx ? ax : cx) : (bx < cx ? bx : cx);
    const tminY = ay < by ? (ay < cy ? ay : cy) : (by < cy ? by : cy);
    const tminZ = az < bz ? (az < cz ? az : cz) : (bz < cz ? bz : cz);
    const tmaxX = ax > bx ? (ax > cx ? ax : cx) : (bx > cx ? bx : cx);
    const tmaxY = ay > by ? (ay > cy ? ay : cy) : (by > cy ? by : cy);
    const tmaxZ = az > bz ? (az > cz ? az : cz) : (bz > cz ? bz : cz);
    let ix0 = ((tminX - minX) * invX) | 0; if (ix0 < 0) ix0 = 0; else if (ix0 >= nx) ix0 = nx - 1;
    let ix1 = ((tmaxX - minX) * invX) | 0; if (ix1 < 0) ix1 = 0; else if (ix1 >= nx) ix1 = nx - 1;
    let iy0 = ((tminY - minY) * invY) | 0; if (iy0 < 0) iy0 = 0; else if (iy0 >= ny) iy0 = ny - 1;
    let iy1 = ((tmaxY - minY) * invY) | 0; if (iy1 < 0) iy1 = 0; else if (iy1 >= ny) iy1 = ny - 1;
    let iz0 = ((tminZ - minZ) * invZ) | 0; if (iz0 < 0) iz0 = 0; else if (iz0 >= nz) iz0 = nz - 1;
    let iz1 = ((tmaxZ - minZ) * invZ) | 0; if (iz1 < 0) iz1 = 0; else if (iz1 >= nz) iz1 = nz - 1;
    const span = (ix1 - ix0 + 1) * (iy1 - iy0 + 1) * (iz1 - iz0 + 1);
    if (span > 192) {
      overflowList.push(t);
      continue;
    }
    for (let z = iz0; z <= iz1; z++) {
      const zOff = z * nx * ny;
      for (let y = iy0; y <= iy1; y++) {
        const yzOff = zOff + y * nx;
        for (let x = ix0; x <= ix1; x++) counts[yzOff + x]++;
      }
    }
  }

  const offsets = new Int32Array(numCells + 1);
  for (let i = 0; i < numCells; i++) offsets[i + 1] = offsets[i] + counts[i];
  const triList = new Int32Array(offsets[numCells]);
  const writePos = offsets.slice(0, numCells);

  for (let t = 0; t < tris; t++) {
    const t3 = t * 3;
    const ia = idx ? idx[t3] : t3, ib = idx ? idx[t3 + 1] : t3 + 1, ic = idx ? idx[t3 + 2] : t3 + 2;
    const a3 = ia * 3, b3 = ib * 3, c3 = ic * 3;
    const ax = arr[a3], ay = arr[a3 + 1], az = arr[a3 + 2];
    const bx = arr[b3], by = arr[b3 + 1], bz = arr[b3 + 2];
    const cx = arr[c3], cy = arr[c3 + 1], cz = arr[c3 + 2];
    const tminX = ax < bx ? (ax < cx ? ax : cx) : (bx < cx ? bx : cx);
    const tminY = ay < by ? (ay < cy ? ay : cy) : (by < cy ? by : cy);
    const tminZ = az < bz ? (az < cz ? az : cz) : (bz < cz ? bz : cz);
    const tmaxX = ax > bx ? (ax > cx ? ax : cx) : (bx > cx ? bx : cx);
    const tmaxY = ay > by ? (ay > cy ? ay : cy) : (by > cy ? by : cy);
    const tmaxZ = az > bz ? (az > cz ? az : cz) : (bz > cz ? bz : cz);
    let ix0 = ((tminX - minX) * invX) | 0; if (ix0 < 0) ix0 = 0; else if (ix0 >= nx) ix0 = nx - 1;
    let ix1 = ((tmaxX - minX) * invX) | 0; if (ix1 < 0) ix1 = 0; else if (ix1 >= nx) ix1 = nx - 1;
    let iy0 = ((tminY - minY) * invY) | 0; if (iy0 < 0) iy0 = 0; else if (iy0 >= ny) iy0 = ny - 1;
    let iy1 = ((tmaxY - minY) * invY) | 0; if (iy1 < 0) iy1 = 0; else if (iy1 >= ny) iy1 = ny - 1;
    let iz0 = ((tminZ - minZ) * invZ) | 0; if (iz0 < 0) iz0 = 0; else if (iz0 >= nz) iz0 = nz - 1;
    let iz1 = ((tmaxZ - minZ) * invZ) | 0; if (iz1 < 0) iz1 = 0; else if (iz1 >= nz) iz1 = nz - 1;
    if ((ix1 - ix0 + 1) * (iy1 - iy0 + 1) * (iz1 - iz0 + 1) > 192) continue;
    for (let z = iz0; z <= iz1; z++) {
      const zOff = z * nx * ny;
      for (let y = iy0; y <= iy1; y++) {
        const yzOff = zOff + y * nx;
        for (let x = ix0; x <= ix1; x++) {
          const ci = yzOff + x;
          triList[writePos[ci]++] = t;
        }
      }
    }
  }

  return {
    version: geo.version,
    tris,
    minX, minY, minZ,
    maxX, maxY, maxZ,
    cellX, cellY, cellZ,
    invX, invY, invZ,
    nx, ny, nz,
    offsets,
    triList,
    overflowTris: overflowList.length ? new Int32Array(overflowList) : null,
  };
}

function _traverseRayGrid(grid, ox, oy, oz, dx, dy, dz, tris, testTri) {
  const { minX, minY, minZ, maxX, maxY, maxZ, nx, ny, nz, cellX, cellY, cellZ, invX, invY, invZ, offsets, triList, overflowTris } = grid;
  let tmin = 0, tmax = Infinity;
  if (Math.abs(dx) < 1e-12) {
    if (ox < minX || ox > maxX) return;
  } else {
    const inv = 1 / dx;
    let t1 = (minX - ox) * inv, t2 = (maxX - ox) * inv;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
  }
  if (Math.abs(dy) < 1e-12) {
    if (oy < minY || oy > maxY) return;
  } else {
    const inv = 1 / dy;
    let t1 = (minY - oy) * inv, t2 = (maxY - oy) * inv;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
  }
  if (Math.abs(dz) < 1e-12) {
    if (oz < minZ || oz > maxZ) return;
  } else {
    const inv = 1 / dz;
    let t1 = (minZ - oz) * inv, t2 = (maxZ - oz) * inv;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
  }
  if (tmin > tmax || tmax < 0) return;

  const stamp = _nextRaySeen(tris);
  const tStart = tmin > 0 ? tmin : 0;
  const sx = ox + dx * tStart, sy = oy + dy * tStart, sz = oz + dz * tStart;
  let ix = ((sx - minX) * invX) | 0; if (ix < 0) ix = 0; else if (ix >= nx) ix = nx - 1;
  let iy = ((sy - minY) * invY) | 0; if (iy < 0) iy = 0; else if (iy >= ny) iy = ny - 1;
  let iz = ((sz - minZ) * invZ) | 0; if (iz < 0) iz = 0; else if (iz >= nz) iz = nz - 1;

  const stepX = dx > 1e-12 ? 1 : dx < -1e-12 ? -1 : 0;
  const stepY = dy > 1e-12 ? 1 : dy < -1e-12 ? -1 : 0;
  const stepZ = dz > 1e-12 ? 1 : dz < -1e-12 ? -1 : 0;
  const tDeltaX = stepX !== 0 ? cellX / Math.abs(dx) : Infinity;
  const tDeltaY = stepY !== 0 ? cellY / Math.abs(dy) : Infinity;
  const tDeltaZ = stepZ !== 0 ? cellZ / Math.abs(dz) : Infinity;
  let tMaxX = stepX > 0 ? (minX + (ix + 1) * cellX - ox) / dx : stepX < 0 ? (minX + ix * cellX - ox) / dx : Infinity;
  let tMaxY = stepY > 0 ? (minY + (iy + 1) * cellY - oy) / dy : stepY < 0 ? (minY + iy * cellY - oy) / dy : Infinity;
  let tMaxZ = stepZ > 0 ? (minZ + (iz + 1) * cellZ - oz) / dz : stepZ < 0 ? (minZ + iz * cellZ - oz) / dz : Infinity;
  const nxy = nx * ny;

  while (ix >= 0 && ix < nx && iy >= 0 && iy < ny && iz >= 0 && iz < nz) {
    const ci = iz * nxy + iy * nx + ix;
    const start = offsets[ci], end = offsets[ci + 1];
    for (let k = start; k < end; k++) {
      const t = triList[k];
      if (_raySeen[t] === stamp) continue;
      _raySeen[t] = stamp;
      testTri(t);
    }
    if (tMaxX <= tMaxY && tMaxX <= tMaxZ) {
      if (tMaxX > tmax + 1e-4) break;
      ix += stepX;
      tMaxX += tDeltaX;
    } else if (tMaxY <= tMaxZ) {
      if (tMaxY > tmax + 1e-4) break;
      iy += stepY;
      tMaxY += tDeltaY;
    } else {
      if (tMaxZ > tmax + 1e-4) break;
      iz += stepZ;
      tMaxZ += tDeltaZ;
    }
  }
  if (overflowTris) {
    for (let k = 0; k < overflowTris.length; k++) {
      const t = overflowTris[k];
      if (_raySeen[t] === stamp) continue;
      _raySeen[t] = stamp;
      testTri(t);
    }
  }
}

/**
 * Intersección rayo-triángulo (Möller–Trumbore). Devuelve { t, u, v } o null.
 * `cull`: 'front' (solo caras delanteras), 'back' (solo traseras) o 'double' (todas).
 * El convenio de giro es antihorario (CCW): la normal de la cara es (b-a) × (c-a).
 */
export function rayTriangle(ox, oy, oz, dx, dy, dz, ax, ay, az, bx, by, bz, cx, cy, cz, cull) {
  const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
  const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
  const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
  const det = e1x * px + e1y * py + e1z * pz;
  if (det > -1e-12 && det < 1e-12) return null;      // rayo paralelo al plano del triángulo
  if (cull === 'front' && det < 0) return null;      // cara trasera
  if (cull === 'back' && det > 0) return null;       // cara delantera
  const inv = 1 / det;
  const tx = ox - ax, ty = oy - ay, tz = oz - az;
  const u = (tx * px + ty * py + tz * pz) * inv;
  if (u < -1e-6 || u > 1 + 1e-6) return null;
  const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
  const v = (dx * qx + dy * qy + dz * qz) * inv;
  if (v < -1e-6 || u + v > 1 + 1e-6) return null;
  const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
  if (t < 0) return null;                             // el triángulo está detrás del origen del rayo
  return { t, u, v };
}

// Rayo contra esfera. Devuelve la distancia al primer impacto (o null si no hay).
export function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
  const mx = ox - cx, my = oy - cy, mz = oz - cz;
  const b = mx * dx + my * dy + mz * dz;
  const c = mx * mx + my * my + mz * mz - r * r;
  if (c > 0 && b > 0) return null;                    // la esfera está detrás del rayo
  const disc = b * b - c;
  if (disc < 0) return null;
  const s = Math.sqrt(disc);
  let t = -b - s;
  if (t < 0) t = -b + s;
  return t < 0 ? null : t;
}

// Rayo contra caja alineada con los ejes (AABB). Devuelve true si el rayo la atraviesa.
export function rayBox(ox, oy, oz, dx, dy, dz, minX, minY, minZ, maxX, maxY, maxZ) {
  let tmin, tmax;
  if (dx >= 0) {
    const inv = 1 / (dx || 1e-20);
    tmin = (minX - ox) * inv;
    tmax = (maxX - ox) * inv;
  } else {
    const inv = 1 / dx;
    tmin = (maxX - ox) * inv;
    tmax = (minX - ox) * inv;
  }

  let tymin, tymax;
  if (dy >= 0) {
    const inv = 1 / (dy || 1e-20);
    tymin = (minY - oy) * inv;
    tymax = (maxY - oy) * inv;
  } else {
    const inv = 1 / dy;
    tymin = (maxY - oy) * inv;
    tymax = (minY - oy) * inv;
  }

  if (tmin > tymax || tymin > tmax) return false;
  if (tymin > tmin) tmin = tymin;
  if (tymax < tmax) tmax = tymax;

  let tzmin, tzmax;
  if (dz >= 0) {
    const inv = 1 / (dz || 1e-20);
    tzmin = (minZ - oz) * inv;
    tzmax = (maxZ - oz) * inv;
  } else {
    const inv = 1 / dz;
    tzmin = (maxZ - oz) * inv;
    tzmax = (minZ - oz) * inv;
  }

  if (tmin > tzmax || tzmin > tmax) return false;
  if (tzmax < tmax) tmax = tzmax;
  return tmax >= 0;
}

// Distancia en pantalla (2D) de un punto al segmento (a, b).
// Devuelve { t, d }: t es la posición dentro del segmento (0..1) y d la distancia en píxeles.
export function pointSegment2D(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay;
  const len2 = vx * vx + vy * vy;
  let t = len2 > 0 ? ((px - ax) * vx + (py - ay) * vy) / len2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dx = px - (ax + vx * t), dy = py - (ay + vy * t);
  return { t, d: Math.hypot(dx, dy) };
}

/**
 * Lanza el rayo contra los triángulos de una geometría y añade los impactos a `intersects`.
 * Optimizado estilo Three.js:
 * - Si no hay `worldPositions`, transforma el rayo UNA vez a espacio local, descarta contra el AABB
 *   local de la geometría y recorre triángulos (con rejilla espacial 3D para mallas pesadas).
 */
export function intersectGeometry(raycaster, intersects, geo, worldMatrix, object, extra, worldPositions) {
  if (!geo || !geo.attributes.position) return;
  const pos = geo.attributes.position, arr = pos.array;
  const idx = geo.index ? geo.index.array : null;
  const tris = idx ? (idx.length / 3) | 0 : (pos.count / 3) | 0;
  if (!tris) return;

  const r = raycaster.ray;
  const rox = r.origin.x, roy = r.origin.y, roz = r.origin.z;
  const rdx = r.direction.x, rdy = r.direction.y, rdz = r.direction.z;

  const mat = Array.isArray(object.material) ? (object.material.find(Boolean) || null) : object.material;
  const side = mat ? mat.side : 'front';
  let cull = side === 'double' ? 'double' : side === 'back' ? 'back' : 'front';
  const uvAttr = (mat?.map?.texCoord === 1 && geo.attributes.uv1)
    ? geo.attributes.uv1
    : geo.attributes.uv;
  const we = worldMatrix.elements;
  const near = raycaster.near, far = raycaster.far;

  if (!worldPositions) {
    // Transformar el rayo al espacio local de la malla UNA sola vez (evita N*3 productos de matriz).
    _invMat.copyInverse(worldMatrix);
    const ie = _invMat.elements;
    const ox = ie[0] * rox + ie[4] * roy + ie[8] * roz + ie[12];
    const oy = ie[1] * rox + ie[5] * roy + ie[9] * roz + ie[13];
    const oz = ie[2] * rox + ie[6] * roy + ie[10] * roz + ie[14];
    const dx = ie[0] * rdx + ie[4] * rdy + ie[8] * rdz;
    const dy = ie[1] * rdx + ie[5] * rdy + ie[9] * rdz;
    const dz = ie[2] * rdx + ie[6] * rdy + ie[10] * rdz;

    // Descarte rápido por AABB local antes de probar triángulos.
    const bb = geo.getBoundingBox ? geo.getBoundingBox() : null;
    if (bb && !rayBox(ox, oy, oz, dx, dy, dz, bb.min.x - 1e-4, bb.min.y - 1e-4, bb.min.z - 1e-4, bb.max.x + 1e-4, bb.max.y + 1e-4, bb.max.z + 1e-4)) {
      return;
    }

    const testLocalTri = (t) => {
      const t3 = t * 3;
      const ia = idx ? idx[t3] : t3, ib = idx ? idx[t3 + 1] : t3 + 1, ic = idx ? idx[t3 + 2] : t3 + 2;
      const a3 = ia * 3, b3 = ib * 3, c3 = ic * 3;
      const lax = arr[a3], lay = arr[a3 + 1], laz = arr[a3 + 2];
      const lbx = arr[b3], lby = arr[b3 + 1], lbz = arr[b3 + 2];
      const lcx = arr[c3], lcy = arr[c3 + 1], lcz = arr[c3 + 2];

      const hit = rayTriangle(ox, oy, oz, dx, dy, dz, lax, lay, laz, lbx, lby, lbz, lcx, lcy, lcz, cull);
      if (!hit) return;

      const u = hit.u, v = hit.v, w = 1 - u - v;
      const lx = lax * w + lbx * u + lcx * v;
      const ly = lay * w + lby * u + lcy * v;
      const lz = laz * w + lbz * u + lcz * v;
      const wx = we[0] * lx + we[4] * ly + we[8] * lz + we[12];
      const wy = we[1] * lx + we[5] * ly + we[9] * lz + we[13];
      const wz = we[2] * lx + we[6] * ly + we[10] * lz + we[14];
      const distance = (wx - rox) * rdx + (wy - roy) * rdy + (wz - roz) * rdz;
      if (distance < near || distance > far) return;

      const le1x = lbx - lax, le1y = lby - lay, le1z = lbz - laz;
      const le2x = lcx - lax, le2y = lcy - lay, le2z = lcz - laz;
      let fnx = le1y * le2z - le1z * le2y, fny = le1z * le2x - le1x * le2z, fnz = le1x * le2y - le1y * le2x;
      const fnl = Math.hypot(fnx, fny, fnz) || 1;
      fnx /= fnl; fny /= fnl; fnz /= fnl;

      let wnx = ie[0] * fnx + ie[1] * fny + ie[2] * fnz;
      let wny = ie[4] * fnx + ie[5] * fny + ie[6] * fnz;
      let wnz = ie[8] * fnx + ie[9] * fny + ie[10] * fnz;
      const wnl = Math.hypot(wnx, wny, wnz) || 1;
      wnx /= wnl; wny /= wnl; wnz /= wnl;

      let uv = null;
      if (uvAttr) {
        const ua = uvAttr.array;
        uv = new Vec2(
          ua[ia * 2] * w + ua[ib * 2] * u + ua[ic * 2] * v,
          ua[ia * 2 + 1] * w + ua[ib * 2 + 1] * u + ua[ic * 2 + 1] * v);
      }

      const res = {
        object,
        distance,
        point: new Vec3(wx, wy, wz),
        normal: new Vec3(wnx, wny, wnz),
        face: { a: ia, b: ib, c: ic, normal: new Vec3(fnx, fny, fnz), materialIndex: 0 },
        faceIndex: t,
        uv,
      };
      if (extra) Object.assign(res, extra);
      intersects.push(res);
    };

    if (bb && tris >= 512) {
      let grid = geo._rayGrid;
      if (!grid || grid.version !== geo.version || grid.tris !== tris) {
        grid = geo._rayGrid = _buildRayGrid(geo, arr, idx, tris, bb);
      }
      _traverseRayGrid(grid, ox, oy, oz, dx, dy, dz, tris, testLocalTri);
      return;
    }

    for (let t = 0; t < tris; t++) testLocalTri(t);
    return;
  }

  // Ruta con vértices ya deformados en espacio mundial (SkinnedMesh).
  let skinCull = cull;
  let skinMirrorSign = 1;
  if (object?.isSkinnedMesh && object.skeleton?.bones?.length) {
    const skel = object.skeleton;
    const bm = skel.boneMatrices;
    let bi = Number.isInteger(geo._domBoneIdx) ? geo._domBoneIdx : 0;
    if (!Number.isInteger(geo._domBoneIdx)) {
      const si = geo.attributes?.skinIndex?.array;
      const sw = geo.attributes?.skinWeight?.array;
      let bestW = -1;
      if (si && sw && si.length >= 4 && sw.length >= 4) {
        const vCount = Math.min((si.length / 4) | 0, (sw.length / 4) | 0);
        const step = Math.max(1, Math.floor(vCount / 32));
        for (let i = 0; i < vCount; i += step) {
          const o = i * 4;
          for (let j = 0; j < 4; j++) {
            if (sw[o + j] > bestW) {
              bestW = sw[o + j];
              bi = Math.max(0, Math.round(si[o + j]) | 0);
            }
          }
        }
      }
      geo._domBoneIdx = bi;
    }
    const safeBi = Math.min(skel.bones.length - 1, Math.max(0, bi));
    const be = object.bindMatrix?.elements;
    const bindDet = be
      ? (be[0] * (be[5] * be[10] - be[9] * be[6]) - be[4] * (be[1] * be[10] - be[9] * be[2]) + be[8] * (be[1] * be[6] - be[5] * be[2]))
      : 1;
    let bDet = 1;
    if (bm && bm.length >= (safeBi + 1) * 16) {
      const o = safeBi * 16;
      bDet = bm[o] * (bm[o + 5] * bm[o + 10] - bm[o + 9] * bm[o + 6])
        - bm[o + 4] * (bm[o + 1] * bm[o + 10] - bm[o + 9] * bm[o + 2])
        + bm[o + 8] * (bm[o + 1] * bm[o + 6] - bm[o + 5] * bm[o + 2]);
    }
    skinMirrorSign = (bDet < 0 ? -1 : 1) * (bindDet < 0 ? -1 : 1);
    if (skinMirrorSign < 0 && skinCull !== 'double') {
      skinCull = skinCull === 'front' ? 'back' : 'front';
    }
  }
  const testWorldTri = (t) => {
    const t3 = t * 3;
    const ia = idx ? idx[t3] : t3, ib = idx ? idx[t3 + 1] : t3 + 1, ic = idx ? idx[t3 + 2] : t3 + 2;
    const a3 = ia * 3, b3 = ib * 3, c3 = ic * 3;
    const ax = worldPositions[a3], ay = worldPositions[a3 + 1], az = worldPositions[a3 + 2];
    const bx = worldPositions[b3], by = worldPositions[b3 + 1], bz = worldPositions[b3 + 2];
    const cx = worldPositions[c3], cy = worldPositions[c3 + 1], cz = worldPositions[c3 + 2];

    const hit = rayTriangle(rox, roy, roz, rdx, rdy, rdz, ax, ay, az, bx, by, bz, cx, cy, cz, skinCull);
    if (!hit) return;

    const u = hit.u, v = hit.v, w = 1 - u - v;
    const wx = ax * w + bx * u + cx * v, wy = ay * w + by * u + cy * v, wz = az * w + bz * u + cz * v;
    const distance = (wx - rox) * rdx + (wy - roy) * rdy + (wz - roz) * rdz;
    if (distance < near || distance > far) return;

    const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
    const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
    let wnx = e1y * e2z - e1z * e2y, wny = e1z * e2x - e1x * e2z, wnz = e1x * e2y - e1y * e2x;
    if (skinMirrorSign < 0) {
      wnx = -wnx; wny = -wny; wnz = -wnz;
    }
    const wnl = Math.hypot(wnx, wny, wnz) || 1;
    wnx /= wnl; wny /= wnl; wnz /= wnl;

    let uv = null;
    if (uvAttr) {
      const ua = uvAttr.array;
      uv = new Vec2(
        ua[ia * 2] * w + ua[ib * 2] * u + ua[ic * 2] * v,
        ua[ia * 2 + 1] * w + ua[ib * 2 + 1] * u + ua[ic * 2 + 1] * v);
    }

    const res = {
      object,
      distance,
      point: new Vec3(wx, wy, wz),
      normal: new Vec3(wnx, wny, wnz),
      face: { a: ia, b: ib, c: ic, normal: new Vec3(wnx, wny, wnz), materialIndex: 0 },
      faceIndex: t,
      uv,
    };
    if (extra) Object.assign(res, extra);
    intersects.push(res);
  };

  if (tris >= 512 && object && object._world === worldPositions && Number.isInteger(object._worldRayVer)) {
    const wVer = object._worldRayVer;
    let worldBB = object._worldBB;
    if (!worldBB || worldBB.ver !== wVer) {
      const nFloats = Math.min(pos.count * 3, worldPositions.length);
      let minX = Infinity, minY = Infinity, minZ = Infinity;
      let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
      for (let i = 0; i < nFloats; i += 3) {
        const x = worldPositions[i], y = worldPositions[i + 1], z = worldPositions[i + 2];
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
        if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
      }
      worldBB = object._worldBB = minX <= maxX
        ? { ver: wVer, min: { x: minX, y: minY, z: minZ }, max: { x: maxX, y: maxY, z: maxZ } }
        : null;
    }
    if (worldBB) {
      if (!rayBox(rox, roy, roz, rdx, rdy, rdz, worldBB.min.x - 1e-4, worldBB.min.y - 1e-4, worldBB.min.z - 1e-4, worldBB.max.x + 1e-4, worldBB.max.y + 1e-4, worldBB.max.z + 1e-4)) {
        return;
      }
      let grid = object._worldRayGrid;
      if (!grid || grid.version !== wVer || grid.tris !== tris) {
        grid = object._worldRayGrid = _buildRayGrid({ version: wVer }, worldPositions, idx, tris, worldBB);
      }
      _traverseRayGrid(grid, rox, roy, roz, rdx, rdy, rdz, tris, testWorldTri);
      return;
    }
  }

  for (let t = 0; t < tris; t++) testWorldTri(t);
}
