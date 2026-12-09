// 數值場、等高線（marching squares）與紙片形狀工具
import * as THREE from 'three';

export function pointInPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

export function distToSeg(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz;
  let t = l2 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  const ex = ax + t * dx - px, ez = az + t * dz - pz;
  return Math.sqrt(ex * ex + ez * ez);
}

export function distToPolyline(px, pz, pts, closed = true) {
  let d = Infinity;
  const n = pts.length;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const v = distToSeg(px, pz, a[0], a[1], b[0], b[1]);
    if (v < d) d = v;
  }
  return d;
}

export const smoothstep = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// 規則網格
export class Grid {
  constructor(x0, z0, x1, z1, step) {
    this.x0 = x0; this.z0 = z0; this.step = step;
    this.nx = Math.ceil((x1 - x0) / step) + 1;
    this.nz = Math.ceil((z1 - z0) / step) + 1;
    this.v = new Float32Array(this.nx * this.nz);
  }
  fill(fn) {
    for (let j = 0; j < this.nz; j++)
      for (let i = 0; i < this.nx; i++)
        this.v[j * this.nx + i] = fn(this.x0 + i * this.step, this.z0 + j * this.step);
    return this;
  }
  get(i, j) { return this.v[j * this.nx + i]; }
  sample(x, z) {
    const fx = (x - this.x0) / this.step, fz = (z - this.z0) / this.step;
    const i = Math.floor(fx), j = Math.floor(fz);
    if (i < 0 || j < 0 || i >= this.nx - 1 || j >= this.nz - 1) return this.outside ?? 0;
    const tx = fx - i, tz = fz - j;
    const a = this.get(i, j), b = this.get(i + 1, j), c = this.get(i, j + 1), d = this.get(i + 1, j + 1);
    return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
  }
}

// 取得 grid 中 (value - level) > 0 區域的封閉輪廓
export function contours(grid, level) {
  const { nx, nz, step, x0, z0 } = grid;
  const val = (i, j) => {
    if (i <= 0 || j <= 0 || i >= nx - 1 || j >= nz - 1) return -1;
    return grid.get(i, j) - level;
  };
  const pts = new Map();
  const adj = new Map();
  const ptOf = (key, ax, az, va, bx, bz, vb) => {
    if (!pts.has(key)) {
      const t = va / (va - vb);
      pts.set(key, [x0 + (ax + (bx - ax) * t) * step, z0 + (az + (bz - az) * t) * step]);
    }
    return key;
  };
  const link = (k1, k2) => {
    if (!adj.has(k1)) adj.set(k1, []);
    if (!adj.has(k2)) adj.set(k2, []);
    adj.get(k1).push(k2); adj.get(k2).push(k1);
  };
  for (let j = 0; j < nz - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = val(i, j), b = val(i + 1, j), c = val(i + 1, j + 1), d = val(i, j + 1);
      const idx = (a > 0 ? 1 : 0) | (b > 0 ? 2 : 0) | (c > 0 ? 4 : 0) | (d > 0 ? 8 : 0);
      if (idx === 0 || idx === 15) continue;
      const T = () => ptOf(`h${i},${j}`, i, j, a, i + 1, j, b);
      const R = () => ptOf(`v${i + 1},${j}`, i + 1, j, b, i + 1, j + 1, c);
      const B = () => ptOf(`h${i},${j + 1}`, i, j + 1, d, i + 1, j + 1, c);
      const L = () => ptOf(`v${i},${j}`, i, j, a, i, j + 1, d);
      const center = (a + b + c + d) / 4 > 0;
      switch (idx) {
        case 1: case 14: link(L(), T()); break;
        case 2: case 13: link(T(), R()); break;
        case 3: case 12: link(L(), R()); break;
        case 4: case 11: link(R(), B()); break;
        case 6: case 9: link(T(), B()); break;
        case 7: case 8: link(L(), B()); break;
        case 5:
          if (center) { link(T(), R()); link(B(), L()); } else { link(L(), T()); link(R(), B()); }
          break;
        case 10:
          if (center) { link(L(), T()); link(R(), B()); } else { link(T(), R()); link(B(), L()); }
          break;
      }
    }
  }
  const seen = new Set();
  const loops = [];
  for (const start of adj.keys()) {
    if (seen.has(start)) continue;
    const loop = [];
    let prev = null, cur = start;
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      loop.push(pts.get(cur));
      const nb = adj.get(cur);
      const next = nb[0] !== prev ? nb[0] : nb[1];
      prev = cur; cur = next;
    }
    if (loop.length >= 4) loops.push(loop);
  }
  return loops;
}

export function polyArea(p) {
  let a = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += (p[j][0] + p[i][0]) * (p[j][1] - p[i][1]);
  return a / 2;
}

export function chaikin(loop, iter = 2) {
  let p = loop;
  for (let k = 0; k < iter; k++) {
    const q = [];
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length];
      q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]);
      q.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    p = q;
  }
  return p;
}

export function decimate(loop, minDist = 0.35) {
  const out = [loop[0]];
  for (let i = 1; i < loop.length; i++) {
    const l = out[out.length - 1];
    if (Math.hypot(loop[i][0] - l[0], loop[i][1] - l[1]) >= minDist) out.push(loop[i]);
  }
  return out;
}

// 由輪廓組合成含洞的 THREE.Shape（世界 x,z → shape x,-z）
export function loopsToShapes(loops, { minArea = 0.6, smooth = 2, dec = 0.35 } = {}) {
  const items = loops
    .map((l) => chaikin(decimate(l, dec), smooth))
    .map((l) => ({ l, area: Math.abs(polyArea(l)) }))
    .filter((o) => o.area > minArea)
    .sort((a, b) => b.area - a.area);
  for (let k = 0; k < items.length; k++) {
    const it = items[k];
    it.parent = null; it.depth = 0;
    const [px, pz] = it.l[0];
    for (let m = k - 1; m >= 0; m--) {
      if (pointInPoly(px, pz, items[m].l)) {
        if (!it.parent || items[m].area < it.parent.area) it.parent = items[m];
      }
    }
    if (it.parent) it.depth = it.parent.depth + 1;
  }
  const toV = (l) => l.map(([x, z]) => new THREE.Vector2(x, -z));
  const shapes = [];
  for (const it of items) {
    if (it.depth % 2 === 0) {
      it.shape = new THREE.Shape(toV(it.l));
      shapes.push(it.shape);
    }
  }
  for (const it of items) {
    if (it.depth % 2 === 1 && it.parent?.shape) it.parent.shape.holes.push(new THREE.Path(toV(it.l)));
  }
  return shapes;
}

// 擠出成紙片（頂面在 y = y0 + depth）
export function extrudeShapes(shapes, depth, y0 = 0, bevel = 0) {
  const geo = new THREE.ExtrudeGeometry(shapes, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    curveSegments: 6,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, y0, 0);
  return geo;
}
