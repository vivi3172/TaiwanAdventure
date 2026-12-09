// 3D 紙雕台灣世界：書本、海洋、島嶼、山脈、公路與裝飾
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ISLANDS, RIDGES, ROAD, COUNTIES, TOWNS, SPINE_X, PAGE, toXZ } from './geo.js';
import { Grid, contours, loopsToShapes, extrudeShapes, pointInPoly, distToSeg, smoothstep } from './field.js';
import { paperMat, layerMats, mesh, textCanvas, blobShape, seededRandom, roundRect } from './paper.js';

export const LAND = 1.9;      // 平地頂面高度
export const LAYER = 1.0;    // 每層山的厚度
const MOUNTAIN_COLORS = ['#9fca6e', '#86b862', '#6fa659', '#5b9353', '#4f8152', '#62785a', '#83886c', '#a8a387', '#cfc6ad', '#e9e2cf'];

export class World {
  constructor(scene, { landmarks = [] } = {}) {
    this.scene = scene;
    this.landmarkDefs = landmarks;
    this.flatSpots = [];
    this.root = new THREE.Group();          // 世界內容（開書後彈出）
    this.book = new THREE.Group();
    scene.add(this.book);
    scene.add(this.root);
    this.intro = [];                         // 開場彈出順序
    this.animated = [];                      // 每幀動畫
    this.countyFlags = new Map();
    this.rand = seededRandom(20240521);

    this.buildFields();
    this.buildRoad();
    this.buildBook();
    this.buildSea();
    this.buildIsland();
    this.buildMountains();
    this.buildRoadMesh();
    this.buildDecor();
    this.buildCounties();
    this.buildClouds();
  }

  // ---------- 數值場 ----------
  buildFields() {
    const polys = Object.values(ISLANDS);
    this.polys = polys;
    const sdf = new Grid(-95, -104, 54, 94, 0.6);
    sdf.outside = -50;
    sdf.fill((x, z) => {
      let d = Infinity, inside = false;
      for (const p of polys) {
        if (pointInPoly(x, z, p)) inside = true;
        for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
          const v = distToSeg(x, z, p[j][0], p[j][1], p[i][0], p[i][1]);
          if (v < d) d = v;
        }
      }
      return inside ? d : -d;
    });
    this.sdf = sdf;
  }

  sdfAt(x, z) { return this.sdf.sample(x, z); }

  buildRoad() {
    // 把太靠海的路點往內推
    const pts = ROAD.map(([x, z]) => {
      let px = x, pz = z;
      for (let k = 0; k < 30; k++) {
        const d = this.sdfAt(px, pz);
        if (d >= 1.7) break;
        const e = 0.3;
        const gx = this.sdfAt(px + e, pz) - this.sdfAt(px - e, pz);
        const gz = this.sdfAt(px, pz + e) - this.sdfAt(px, pz - e);
        const l = Math.hypot(gx, gz) || 1;
        px += (gx / l) * 0.25; pz += (gz / l) * 0.25;
      }
      return new THREE.Vector3(px, LAND, pz);
    });
    this.roadCurve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
    this.roadLength = this.roadCurve.getLength();
    this.roadSamples = this.roadCurve.getSpacedPoints(1600);
    this.roadSamples.pop();
    this.roadSamples.forEach((p) => (p.y = LAND));
    this.placeLandmarks();
    // 粗略版用於地形計算
    this.roadCoarse = this.roadCurve.getSpacedPoints(260).map((p) => [p.x, p.z]);

    // 高度場（只算臺灣本島範圍）
    const h = new Grid(-36, -68, 42, 76, 0.5);
    h.outside = 0;
    const ridges = RIDGES.map((r) => ({ w: r.w, pts: r.pts.map(([lo, la, ht]) => [...toXZ(lo, la), ht]) }));
    const noise = (x, z) => 0.5 + 0.25 * Math.sin(x * 0.37 + z * 0.11) * Math.cos(z * 0.29 - x * 0.07) + 0.25 * Math.sin(x * 0.9 + 1.3) * Math.sin(z * 0.83);
    const flats = this.flatSpots;
    const coarse = this.roadCoarse;
    h.fill((x, z) => {
      const sd = this.sdfAt(x, z);
      if (sd <= 0) return 0;
      let best = 0;
      for (const r of ridges) {
        for (let i = 0; i < r.pts.length - 1; i++) {
          const a = r.pts[i], b = r.pts[i + 1];
          const dx = b[0] - a[0], dz = b[1] - a[1];
          const l2 = dx * dx + dz * dz;
          let t = ((x - a[0]) * dx + (z - a[1]) * dz) / l2;
          t = Math.max(0, Math.min(1, t));
          const ex = a[0] + dx * t - x, ez = a[1] + dz * t - z;
          const d2 = ex * ex + ez * ez;
          const ht = a[2] + (b[2] - a[2]) * t;
          const v = ht * Math.exp(-d2 / (r.w * r.w));
          if (v > best) best = v;
        }
      }
      if (best < 0.3) return 0;
      best *= 0.82 + 0.36 * noise(x, z);
      best *= smoothstep(0.4, 4.5, sd);
      let dr = Infinity;
      for (let i = 0; i < coarse.length; i++) {
        const a = coarse[i], b = coarse[(i + 1) % coarse.length];
        const v = distToSeg(x, z, a[0], a[1], b[0], b[1]);
        if (v < dr) dr = v;
      }
      best *= smoothstep(1.9, 4.2, dr);
      for (const f of flats) {
        const d = Math.hypot(x - f.x, z - f.z);
        best *= smoothstep(f.r, f.r + 2.5, d);
      }
      return best;
    });
    this.height = h;
  }

  placeLandmarks() {
    for (const def of this.landmarkDefs) {
      const [gx, gz] = toXZ(...def.ll);
      if (def.atSea) {
        const [vx, vz] = toXZ(...def.viewLL);
        const nr = this.nearestRoad(vx, vz);
        def.center = { x: gx, z: gz };
        def.roadIdx = nr.i;
        const rp = this.roadSamples[nr.i];
        def.viewPoint = { x: rp.x, z: rp.z };
        def.faceYaw = Math.atan2(rp.x - gx, rp.z - gz);
        continue;
      }
      const nr = this.nearestRoad(gx, gz);
      const rp = this.roadSamples[nr.i];
      const n = this.roadNormal(nr.i);
      let side = Math.sign((gx - rp.x) * n.x + (gz - rp.z) * n.z) || 1;
      let cx = rp.x + n.x * side * def.offset, cz = rp.z + n.z * side * def.offset;
      if (this.sdfAt(cx, cz) < 3.2) { side = -side; cx = rp.x + n.x * side * def.offset; cz = rp.z + n.z * side * def.offset; }
      def.center = { x: cx, z: cz };
      def.roadIdx = nr.i;
      def.faceYaw = Math.atan2(rp.x - cx, rp.z - cz);
      this.flatSpots.push({ x: cx, z: cz, r: 4.6 });
    }
  }

  heightAt(x, z) { return this.height.sample(x, z); }
  // 地面頂部高度（以紙層計）
  groundY(x, z) {
    const h = this.heightAt(x, z);
    return LAND + (h >= 1 ? Math.floor(h) * LAYER : 0);
  }
  isDrivable(x, z) {
    return this.sdfAt(x, z) > 0.55 && this.heightAt(x, z) < 0.92;
  }

  // ---------- 書本 ----------
  buildBook() {
    const W = PAGE.w, D = PAGE.zMax - PAGE.zMin, zc = (PAGE.zMax + PAGE.zMin) / 2, T = PAGE.thick;
    // 書桌
    const deskTex = woodTexture();
    const desk = mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshStandardMaterial({ map: deskTex, roughness: 0.85 }), { cast: false });
    desk.rotation.x = -Math.PI / 2;
    desk.position.y = -T - 0.45;
    this.book.add(desk);

    const edgeTex = pageEdgeTexture();
    const pageTop = paperMat('#fbf5e6');
    const edgeMat = new THREE.MeshStandardMaterial({ map: edgeTex, roughness: 1 });
    const coverMat = paperMat('#b8473f');
    const coverIn = paperMat('#e9d9b5');

    // 右頁
    const right = mesh(new THREE.BoxGeometry(W, T, D), [edgeMat, edgeMat, pageTop, pageTop, edgeMat, edgeMat]);
    right.position.set(SPINE_X + W / 2, -T / 2, zc);
    this.book.add(right);
    const backCover = mesh(new THREE.BoxGeometry(W + 2, 0.4, D + 3), coverMat);
    backCover.position.set(SPINE_X + W / 2 + 0.6, -T - 0.2, zc);
    this.book.add(backCover);

    // 書背
    const spine = mesh(new THREE.CylinderGeometry(1.4, 1.4, D + 3, 16, 1, false, Math.PI / 2, Math.PI), coverMat);
    spine.rotation.x = Math.PI / 2;
    spine.position.set(SPINE_X, -T - 0.2 + 1.4 - 1.4, zc);
    spine.scale.set(1, 1, (T + 0.8) / 2.8);
    this.book.add(spine);

    // 封面樞紐：closed rotation.z = 0，open = π
    const pivot = new THREE.Group();
    pivot.position.set(SPINE_X, 0, zc);
    const left = mesh(new THREE.BoxGeometry(W, T, D), [edgeMat, edgeMat, pageTop, pageTop, edgeMat, edgeMat]);
    left.position.set(W / 2, T / 2, 0);
    pivot.add(left);
    const coverTex = coverTexture();
    const front = mesh(new THREE.BoxGeometry(W + 2, 0.4, D + 3), [coverMat, coverMat, new THREE.MeshStandardMaterial({ map: coverTex, roughness: 0.8 }), coverIn, coverMat, coverMat]);
    front.position.set(W / 2 + 0.6, T + 0.2, 0);
    pivot.add(front);
    this.book.add(pivot);
    this.coverPivot = pivot;
    this.bookCenterClosed = new THREE.Vector3(SPINE_X + W / 2, T, zc);

    // 書頁中線摺痕
    const crease = mesh(new THREE.PlaneGeometry(0.5, D), new THREE.MeshBasicMaterial({ color: '#d8ccb2', transparent: true, opacity: 0.6 }), { cast: false });
    crease.rotation.x = -Math.PI / 2;
    crease.position.set(SPINE_X, 0.02, zc);
    this.root.add(crease);
  }

  // ---------- 海洋 ----------
  buildSea() {
    const W = PAGE.w;
    const x0 = SPINE_X - W + 5, x1 = SPINE_X + W - 5, z0 = PAGE.zMin + 5, z1 = PAGE.zMax - 5;
    const s = new THREE.Shape();
    const torn = (ax, az, bx, bz, n) => {
      for (let i = 1; i <= n; i++) {
        const t = i / n;
        const j = i === n ? 0 : (this.rand() - 0.5) * 0.9;
        const nx = -(bz - az), nz = bx - ax, l = Math.hypot(nx, nz);
        s.lineTo(ax + (bx - ax) * t + (nx / l) * j, -(az + (bz - az) * t + (nz / l) * j));
      }
    };
    s.moveTo(x0, -z0);
    torn(x0, z0, x1, z0, 60); torn(x1, z0, x1, z1, 50); torn(x1, z1, x0, z1, 60); torn(x0, z1, x0, z0, 50);
    const sea = mesh(extrudeShapes([s], 0.18, 0.02), layerMats('#4a98c9', 0.5), { cast: false });
    this.root.add(sea);
    this.intro.push({ obj: sea, delay: 0, kind: 'unfold' });

    const levels = [
      { d: 15, c: '#5aa8d4', y: 0.2 },
      { d: 9, c: '#6fb9df', y: 0.42 },
      { d: 4.5, c: '#8ccbe8', y: 0.64 },
      { d: 1.6, c: '#acdcef', y: 0.86 },
    ];
    levels.forEach((L, i) => {
      const shapes = loopsToShapes(contours(this.sdf, -L.d), { smooth: 2, dec: 0.5 });
      const m = mesh(extrudeShapes(shapes, 0.2, L.y), layerMats(L.c, 0.55), { cast: false });
      this.root.add(m);
      this.intro.push({ obj: m, delay: 0.25 + i * 0.12, kind: 'rise' });
    });

    // 浮動的紙浪花
    const waveGeo = (() => {
      const sh = new THREE.Shape();
      sh.absarc(0, 0, 1, 0.15 * Math.PI, 0.85 * Math.PI, false);
      sh.absarc(0, -0.25, 0.85, 0.85 * Math.PI, 0.15 * Math.PI, true);
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: false, curveSegments: 10 });
      return g;
    })();
    const waveMat = paperMat('#e7f6fb');
    const waves = new THREE.Group();
    let placed = 0, guard = 0;
    while (placed < 70 && guard++ < 3000) {
      const x = x0 + 4 + this.rand() * (x1 - x0 - 8), z = z0 + 4 + this.rand() * (z1 - z0 - 8);
      const d = this.sdfAt(x, z);
      if (d > -3 || d < -40) continue;
      const w = mesh(waveGeo, waveMat, { cast: false });
      const sc = 0.5 + this.rand() * 0.6;
      w.scale.set(sc * 1.4, sc, sc);
      w.position.set(x, 0.5 + (d < -9 ? 0.2 : 0.45), z);
      w.rotation.y = (this.rand() - 0.5) * 0.4;
      w.userData.phase = this.rand() * Math.PI * 2;
      w.userData.baseY = w.position.y;
      waves.add(w);
      placed++;
    }
    this.root.add(waves);
    this.intro.push({ obj: waves, delay: 0.6, kind: 'rise' });
    this.animated.push((t, still) => {
      if (still) return;
      for (const w of waves.children) {
        w.position.y = w.userData.baseY + Math.sin(t * 1.4 + w.userData.phase) * 0.08;
        w.position.x += Math.sin(t * 0.6 + w.userData.phase) * 0.002;
      }
    });
  }

  // ---------- 島嶼 ----------
  buildIsland() {
    const sand = loopsToShapes(contours(this.sdf, 0), { smooth: 2, dec: 0.4 });
    const sandMesh = mesh(extrudeShapes(sand, 0.62, 1.06), layerMats('#efd9a6', 0.5));
    this.root.add(sandMesh);
    this.intro.push({ obj: sandMesh, delay: 0.85, kind: 'rise' });
    const green = loopsToShapes(contours(this.sdf, 0.75), { smooth: 2, dec: 0.4 });
    const greenMesh = mesh(extrudeShapes(green, LAND - 1.68, 1.68), layerMats('#acd27b', 0.5));
    this.root.add(greenMesh);
    this.intro.push({ obj: greenMesh, delay: 1.0, kind: 'rise' });
  }

  buildMountains() {
    this.mountainMeshes = [];
    for (let k = 1; k <= 10; k++) {
      const loops = contours(this.height, k - 0.0001);
      if (!loops.length) break;
      const shapes = loopsToShapes(loops, { smooth: 2, dec: 0.3, minArea: 0.25 });
      if (!shapes.length) break;
      const y0 = LAND + (k - 1) * LAYER;
      const m = mesh(extrudeShapes(shapes, LAYER, y0), layerMats(MOUNTAIN_COLORS[k - 1], 0.42));
      this.root.add(m);
      this.mountainMeshes.push(m);
      this.intro.push({ obj: m, delay: 1.2 + k * 0.16, kind: 'rise', pivotY: y0 });
    }
  }

  // ---------- 公路 ----------
  buildRoadMesh() {
    const S = this.roadSamples;
    const n = S.length;
    const ribbon = (width, y, filter) => {
      const pos = [], idx = [];
      let vi = 0;
      for (let i = 0; i < n; i++) {
        if (filter && !filter(i)) continue;
        const a = S[i], b = S[(i + 1) % n];
        const na = this.roadNormal(i), nb = this.roadNormal((i + 1) % n);
        pos.push(a.x + na.x * width, y, a.z + na.z * width, a.x - na.x * width, y, a.z - na.z * width,
                 b.x + nb.x * width, y, b.z + nb.z * width, b.x - nb.x * width, y, b.z - nb.z * width);
        idx.push(vi, vi + 2, vi + 1, vi + 1, vi + 2, vi + 3);
        vi += 4;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      // 法線一律朝上
      const nm = g.attributes.normal;
      for (let i = 0; i < nm.count; i++) nm.setXYZ(i, 0, 1, 0);
      const uv = [];
      for (let i = 0; i < pos.length / 3; i++) uv.push(pos[i * 3] * 0.2, pos[i * 3 + 2] * 0.2);
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      return g;
    };
    const grp = new THREE.Group();
    const edge = mesh(ribbon(0.95, LAND + 0.04), paperMat('#fbf3df'), { cast: false });
    const road = mesh(ribbon(0.75, LAND + 0.08), paperMat('#a29a8e'), { cast: false });
    const dash = mesh(ribbon(0.07, LAND + 0.11, (i) => i % 8 < 4), paperMat('#fff6d8'), { cast: false });
    grp.add(edge, road, dash);
    this.root.add(grp);
    this.intro.push({ obj: grp, delay: 2.9, kind: 'draw' });
  }

  roadNormal(i) {
    const S = this.roadSamples, n = S.length;
    const a = S[(i - 1 + n) % n], b = S[(i + 1) % n];
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
    return { x: -dz / l, z: dx / l };
  }
  roadPoint(s) {
    // s: 0..1
    const S = this.roadSamples, n = S.length;
    const f = ((s % 1) + 1) % 1 * n;
    const i = Math.floor(f), t = f - i;
    const a = S[i], b = S[(i + 1) % n];
    return new THREE.Vector3(a.x + (b.x - a.x) * t, LAND, a.z + (b.z - a.z) * t);
  }
  nearestRoad(x, z) {
    let best = Infinity, bi = 0;
    const S = this.roadSamples;
    for (let i = 0; i < S.length; i++) {
      const d = (S[i].x - x) ** 2 + (S[i].z - z) ** 2;
      if (d < best) { best = d; bi = i; }
    }
    return { s: bi / S.length, d: Math.sqrt(best), i: bi };
  }

  // ---------- 裝飾：樹、稻田、房子、船 ----------
  buildDecor() {
    const R = this.rand;
    const S = this.roadSamples;
    const nearRoad = (x, z, r) => {
      for (let i = 0; i < S.length; i += 2) if ((S[i].x - x) ** 2 + (S[i].z - z) ** 2 < r * r) return true;
      return false;
    };
    const nearFlat = (x, z, pad = 0) => this.flatSpots.some((f) => Math.hypot(x - f.x, z - f.z) < f.r + pad);
    const townPts = TOWNS.map((t) => ({ ...t, xz: toXZ(...t.ll) }));
    const nearTown = (x, z) => townPts.some((t) => Math.hypot(x - t.xz[0], z - t.xz[1]) < t.r + 1);

    // 樹：交叉的紙片剪影
    const treeShape = new THREE.Shape();
    treeShape.moveTo(-0.08, 0); treeShape.lineTo(0.08, 0); treeShape.lineTo(0.08, 0.25);
    treeShape.lineTo(0.45, 0.25); treeShape.lineTo(0.15, 0.6); treeShape.lineTo(0.36, 0.6);
    treeShape.lineTo(0.1, 0.98); treeShape.lineTo(0.26, 0.98); treeShape.lineTo(0, 1.4);
    treeShape.lineTo(-0.26, 0.98); treeShape.lineTo(-0.1, 0.98); treeShape.lineTo(-0.36, 0.6);
    treeShape.lineTo(-0.15, 0.6); treeShape.lineTo(-0.45, 0.25); treeShape.lineTo(-0.08, 0.25);
    const g1 = new THREE.ShapeGeometry(treeShape);
    const g2 = g1.clone(); g2.rotateY(Math.PI / 2);
    const pine = mergeGeometries([g1, g2]);
    const roundShape = new THREE.Shape();
    roundShape.moveTo(-0.06, 0); roundShape.lineTo(0.06, 0); roundShape.lineTo(0.06, 0.4);
    roundShape.absarc(0, 0.78, 0.42, -Math.PI / 2 + 0.2, Math.PI * 1.5 - 0.2, false);
    roundShape.lineTo(-0.06, 0.4);
    const r1 = new THREE.ShapeGeometry(roundShape, 8);
    const r2 = r1.clone(); r2.rotateY(Math.PI / 2);
    const round = mergeGeometries([r1, r2]);

    const pineList = [], roundList = [];
    let guard = 0;
    while ((pineList.length + roundList.length) < 1500 && guard++ < 30000) {
      const x = -34 + R() * 74, z = -66 + R() * 140;
      const sd = this.sdfAt(x, z);
      if (sd < 1.1) continue;
      const h = this.heightAt(x, z);
      if (nearFlat(x, z, 0.5) || nearTown(x, z)) continue;
      if (h < 0.95) {
        if (nearRoad(x, z, 1.5)) continue;
        if (R() > 0.45) continue;
        roundList.push({ x, z, y: LAND, s: 0.7 + R() * 0.6 });
      } else {
        const frac = h - Math.floor(h);
        if (frac < 0.18 || frac > 0.85) continue; // 不要放在紙層邊緣
        const y = this.groundY(x, z);
        const s = 0.7 + R() * 0.7;
        if (h > 7.5) continue;
        (h > 2.5 || R() > 0.5 ? pineList : roundList).push({ x, z, y, s });
      }
    }
    const greens = ['#5f9e4f', '#4f8c4a', '#77b35c', '#3f7a45', '#8bbf5f'];
    const mkInst = (geo, list, colors) => {
      const im = new THREE.InstancedMesh(geo, paperMat('#ffffff', { side: THREE.DoubleSide }), list.length);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
      list.forEach((t, i) => {
        q.setFromEuler(new THREE.Euler(0, R() * Math.PI, 0));
        m4.compose(new THREE.Vector3(t.x, t.y, t.z), q, new THREE.Vector3(t.s, t.s, t.s));
        im.setMatrixAt(i, m4);
        im.setColorAt(i, c.set(colors[Math.floor(R() * colors.length)]));
      });
      im.castShadow = true; im.receiveShadow = true;
      return im;
    };
    const trees = new THREE.Group();
    trees.add(mkInst(pine, pineList, greens), mkInst(round, roundList, ['#7fbf5a', '#9acb62', '#6aab55', '#b6d46a', '#e8a94f']));
    this.root.add(trees);
    this.intro.push({ obj: trees, delay: 3.1, kind: 'rise' });

    // 西部平原稻田
    const fields = [];
    guard = 0;
    while (fields.length < 260 && guard++ < 20000) {
      const x = -32 + R() * 40, z = -50 + R() * 110;
      if (this.sdfAt(x, z) < 1.4 || this.heightAt(x, z) > 0.05) continue;
      if (nearRoad(x, z, 1.8) || nearFlat(x, z, 1) || nearTown(x, z)) continue;
      fields.push({ x, z });
    }
    const fieldGeo = new THREE.BoxGeometry(1.5, 0.05, 1.1);
    const fim = new THREE.InstancedMesh(fieldGeo, paperMat('#ffffff'), fields.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
    const fcol = ['#c9df84', '#b5d56f', '#e4dc7c', '#9ccc6a', '#d8e59a'];
    fields.forEach((f, i) => {
      q.setFromEuler(new THREE.Euler(0, R() * 0.6 - 0.3, 0));
      m4.compose(new THREE.Vector3(f.x, LAND + 0.025, f.z), q, new THREE.Vector3(0.7 + R() * 0.6, 1, 0.7 + R() * 0.6));
      fim.setMatrixAt(i, m4);
      fim.setColorAt(i, c.set(fcol[Math.floor(R() * fcol.length)]));
    });
    fim.receiveShadow = true;
    this.root.add(fim);
    this.intro.push({ obj: fim, delay: 2.7, kind: 'rise' });

    // 城鎮小房子
    const houses = [];
    for (const t of townPts) {
      let g2 = 0, made = 0;
      while (made < t.n && g2++ < 400) {
        const a = R() * Math.PI * 2, r = Math.sqrt(R()) * t.r;
        const x = t.xz[0] + Math.cos(a) * r, z = t.xz[1] + Math.sin(a) * r;
        if (this.sdfAt(x, z) < 0.9 || this.heightAt(x, z) > 0.5 || nearRoad(x, z, 1.25) || nearFlat(x, z, 0.3)) continue;
        if (houses.some((h) => Math.hypot(h.x - x, h.z - z) < 0.75)) continue;
        houses.push({ x, z, h: 0.4 + R() * (t.n > 15 ? 1.4 : 0.6), w: 0.45 + R() * 0.2, rot: R() * Math.PI });
        made++;
      }
    }
    const body = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), paperMat('#ffffff'), houses.length);
    const roofGeo = new THREE.CylinderGeometry(0.62, 0.62, 1.05, 3).rotateZ(Math.PI / 2).rotateY(Math.PI / 2);
    roofGeo.translate(0, 0.25, 0);
    const roof = new THREE.InstancedMesh(roofGeo, paperMat('#ffffff'), houses.length);
    const wallC = ['#fff4e0', '#f6e3c3', '#fde9e4', '#e9f1f6', '#f3ecd0'];
    const roofC = ['#d9654b', '#c8553d', '#e08a3c', '#5f87b6', '#7a9c5a'];
    houses.forEach((hs, i) => {
      q.setFromEuler(new THREE.Euler(0, hs.rot, 0));
      m4.compose(new THREE.Vector3(hs.x, LAND, hs.z), q, new THREE.Vector3(hs.w, hs.h, hs.w));
      body.setMatrixAt(i, m4);
      body.setColorAt(i, c.set(wallC[i % wallC.length]));
      m4.compose(new THREE.Vector3(hs.x, LAND + hs.h, hs.z), q, new THREE.Vector3(hs.w * 1.05, hs.w * 0.7, hs.w * 1.1));
      roof.setMatrixAt(i, m4);
      roof.setColorAt(i, c.set(roofC[Math.floor(R() * roofC.length)]));
    });
    body.castShadow = roof.castShadow = true;
    body.receiveShadow = roof.receiveShadow = true;
    const town = new THREE.Group();
    town.add(body, roof);
    this.root.add(town);
    this.intro.push({ obj: town, delay: 3.3, kind: 'rise' });

    // 小船
    const boats = new THREE.Group();
    const boatSpots = [[121.80, 25.25], [120.15, 22.55], [119.85, 23.55], [120.0, 24.3], [121.7, 23.3], [121.3, 22.4], [119.4, 24.75], [120.3, 25.55], [121.1, 25.4]];
    for (const [lo, la] of boatSpots) {
      const [x, z] = toXZ(lo, la);
      const b = makeBoat(R);
      b.position.set(x, 0.95, z);
      b.rotation.y = R() * Math.PI * 2;
      b.userData.phase = R() * 6;
      boats.add(b);
    }
    this.root.add(boats);
    this.intro.push({ obj: boats, delay: 3.5, kind: 'rise' });
    this.animated.push((t, still) => {
      if (still) return;
      for (const b of boats.children) {
        b.position.y = 0.95 + Math.sin(t * 1.6 + b.userData.phase) * 0.07;
        b.rotation.z = Math.sin(t * 1.2 + b.userData.phase) * 0.06;
        b.translateX(0.004);
      }
    });

    // 鵝鑾鼻燈塔（裝飾）
    const [lx, lz] = toXZ(120.85, 21.925);
    const lh = makeLighthouse();
    lh.position.set(lx - 0.6, this.groundY(lx, lz), lz - 1.2);
    this.root.add(lh);
    this.intro.push({ obj: lh, delay: 3.6, kind: 'rise' });
  }

  // ---------- 縣市旗子 ----------
  buildCounties() {
    const grp = new THREE.Group();
    for (const c of COUNTIES) {
      const [x, z] = toXZ(...c.ll);
      const f = new THREE.Group();
      let y = this.sdfAt(x, z) > 0 ? this.groundY(x, z) : LAND;
      f.position.set(x, y, z);
      const pole = mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6), paperMat('#7a5534'));
      pole.position.y = 1.1;
      f.add(pole);
      const tex = textCanvas(c.name, { w: 256, h: 128, bg: '#ffffff', fg: '#5a4a3a', border: '#bdb3a3', font: 'bold 62px "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif' });
      const flagMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, side: THREE.DoubleSide, color: '#cfc8bc' });
      const flag = mesh(new THREE.PlaneGeometry(1.7, 0.85, 6, 1), flagMat);
      flag.position.set(0.88, 1.75, 0);
      f.add(flag);
      const lamp = mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshStandardMaterial({ color: '#bbb1a1', emissive: '#000000' }));
      lamp.position.y = 2.28;
      f.add(lamp);
      f.userData = { flag, flagMat, lamp, lit: false };
      grp.add(f);
      this.countyFlags.set(c.id, f);
    }
    this.root.add(grp);
    this.intro.push({ obj: grp, delay: 3.7, kind: 'rise' });
    this.animated.push((t, still, camera) => {
      for (const f of grp.children) {
        if (camera) f.rotation.y = Math.atan2(camera.position.x - f.position.x, camera.position.z - f.position.z) - Math.PI / 2 + 1.2;
        if (!still) {
          const pos = f.userData.flag.geometry.attributes.position;
          for (let i = 0; i < pos.count; i++) {
            const px = pos.getX(i);
            pos.setZ(i, Math.sin(t * 3 + px * 2.2 + f.position.x) * 0.08 * (px + 0.85));
          }
          pos.needsUpdate = true;
        }
      }
    });
  }

  setCountyLit(id, lit) {
    const f = this.countyFlags.get(id);
    if (!f) return;
    f.userData.lit = lit;
    f.userData.flagMat.color.set(lit ? '#ffffff' : '#cfc8bc');
    f.userData.lamp.material.color.set(lit ? '#ffd34d' : '#bbb1a1');
    f.userData.lamp.material.emissive.set(lit ? '#ffb300' : '#000000');
    f.userData.lamp.material.emissiveIntensity = lit ? 0.9 : 0;
  }

  // ---------- 雲 ----------
  buildClouds() {
    const grp = new THREE.Group();
    const mat = layerMats('#ffffff', 0.2);
    for (let i = 0; i < 9; i++) {
      const c = new THREE.Group();
      for (let k = 0; k < 3; k++) {
        const sh = blobShape(2.2 - k * 0.5, 9, 0.35, i * 7 + k, 1.6, 0.8);
        const g = new THREE.ExtrudeGeometry(sh, { depth: 0.25, bevelEnabled: false });
        const m = mesh(g, mat, { receive: false, cast: false });
        m.position.set((k - 1) * 1.2, k * 0.25, k * 0.3);
        c.add(m);
      }
      const x = -50 + this.rand() * 100, z = -80 + this.rand() * 150;
      c.position.set(x, 34 + this.rand() * 8, z);
      c.rotation.x = -Math.PI / 2 + 0.35;
      c.userData.speed = 0.4 + this.rand() * 0.5;
      grp.add(c);
    }
    this.root.add(grp);
    this.clouds = grp;
    this.intro.push({ obj: grp, delay: 3.9, kind: 'rise' });
    this.animated.push((t, still, camera, dt) => {
      if (still) return;
      for (const c of grp.children) {
        c.position.x += c.userData.speed * dt;
        if (c.position.x > 60) c.position.x = -70;
      }
    });
  }

  update(t, dt, still, camera) {
    for (const f of this.animated) f(t, still, camera, dt);
  }
}

function makeBoat(R) {
  const g = new THREE.Group();
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-0.9, 0.3); hullShape.lineTo(0.9, 0.3); hullShape.lineTo(0.6, 0); hullShape.lineTo(-0.6, 0);
  const hull = mesh(new THREE.ExtrudeGeometry(hullShape, { depth: 0.5, bevelEnabled: false }).translate(0, 0, -0.25), layerMats(['#e2574c', '#f2b134', '#3d7fb8'][Math.floor(R() * 3)], 0.4));
  g.add(hull);
  const sail = new THREE.Shape();
  sail.moveTo(0, 0); sail.lineTo(0.7, 0); sail.lineTo(0, 1.1);
  const s = mesh(new THREE.ExtrudeGeometry(sail, { depth: 0.04, bevelEnabled: false }), paperMat('#fffaf0'));
  s.position.set(-0.1, 0.35, 0);
  g.add(s);
  const mast = mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.3, 5), paperMat('#7a5534'));
  mast.position.set(-0.12, 0.95, 0);
  g.add(mast);
  return g;
}

export function makeLighthouse() {
  const g = new THREE.Group();
  const body = mesh(new THREE.CylinderGeometry(0.35, 0.5, 2.6, 8), layerMats('#ffffff', 0.1));
  body.position.y = 1.3;
  g.add(body);
  const band = mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.3, 8), paperMat('#d9534f'));
  band.position.y = 1.6;
  g.add(band);
  const top = mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.45, 8), new THREE.MeshStandardMaterial({ color: '#fff3b0', emissive: '#ffcf4d', emissiveIntensity: 0.6 }));
  top.position.y = 2.82;
  g.add(top);
  const cap = mesh(new THREE.ConeGeometry(0.42, 0.5, 8), paperMat('#3b3b3b'));
  cap.position.y = 3.3;
  g.add(cap);
  return g;
}

function woodTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#c69c74'; g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 64) {
    g.fillStyle = y % 128 ? '#c09470' : '#caa07a';
    g.fillRect(0, y, 512, 63);
    g.fillStyle = 'rgba(90,60,30,0.25)'; g.fillRect(0, y + 62, 512, 2);
  }
  g.globalAlpha = 0.12;
  for (let i = 0; i < 160; i++) {
    g.strokeStyle = Math.random() > 0.5 ? '#7a5534' : '#e0bd95';
    g.lineWidth = 1 + Math.random() * 2;
    g.beginPath();
    const y = Math.random() * 512;
    g.moveTo(0, y);
    g.bezierCurveTo(170, y + Math.random() * 10 - 5, 340, y + Math.random() * 10 - 5, 512, y + Math.random() * 6 - 3);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(8, 8);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function pageEdgeTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#f6eedb'; g.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 3) { g.fillStyle = y % 6 ? '#e6dac0' : '#efe4cc'; g.fillRect(0, y, 64, 1); }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(20, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function coverTexture() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 1536;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 1536);
  grad.addColorStop(0, '#c4544a'); grad.addColorStop(1, '#a83f38');
  g.fillStyle = grad; g.fillRect(0, 0, 1024, 1536);
  g.strokeStyle = '#f2cf7a'; g.lineWidth = 10;
  roundRect(g, 50, 50, 924, 1436, 40); g.stroke();
  g.lineWidth = 3; roundRect(g, 72, 72, 880, 1392, 30); g.stroke();
  // 臺灣剪影
  const tw = ISLANDS.taiwan;
  const xs = tw.map((p) => p[0]), zs = tw.map((p) => p[1]);
  const minx = Math.min(...xs), maxx = Math.max(...xs), minz = Math.min(...zs), maxz = Math.max(...zs);
  const sc = 620 / (maxz - minz);
  g.save();
  g.translate(512 - ((minx + maxx) / 2) * sc, 840 - ((minz + maxz) / 2) * sc);
  g.beginPath();
  tw.forEach(([x, z], i) => (i ? g.lineTo(x * sc, z * sc) : g.moveTo(x * sc, z * sc)));
  g.closePath();
  g.fillStyle = '#f7e3a6'; g.shadowColor = 'rgba(0,0,0,0.3)'; g.shadowBlur = 20; g.shadowOffsetY = 10;
  g.fill();
  g.shadowColor = 'transparent';
  g.strokeStyle = '#e7b85a'; g.lineWidth = 6; g.stroke();
  g.restore();
  // 小黃車
  g.save(); g.translate(512, 1250);
  g.fillStyle = '#ffcd38'; roundRect(g, -110, -60, 220, 80, 26); g.fill();
  g.fillStyle = '#ffe48a'; roundRect(g, -70, -110, 130, 60, 22); g.fill();
  g.fillStyle = '#9fd4ee'; roundRect(g, -55, -100, 45, 40, 10); g.fill(); roundRect(g, 0, -100, 45, 40, 10); g.fill();
  g.fillStyle = '#3b3b3b'; g.beginPath(); g.arc(-60, 25, 30, 0, 7); g.arc(60, 25, 30, 0, 7); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(-60, 25, 12, 0, 7); g.fill(); g.beginPath(); g.arc(60, 25, 12, 0, 7); g.fill();
  g.restore();
  g.fillStyle = '#fff6dc'; g.textAlign = 'center';
  g.font = 'bold 104px "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
  g.shadowColor = 'rgba(80,20,10,0.5)'; g.shadowOffsetY = 6; g.shadowBlur = 0;
  g.fillText('小黃車的', 512, 230);
  g.fillText('台灣大冒險', 512, 360);
  g.shadowColor = 'transparent';
  g.font = 'bold 44px "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
  g.fillStyle = '#f9dc8f';
  g.fillText('開著小黃車，一起發現台灣的美好！', 512, 450);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
