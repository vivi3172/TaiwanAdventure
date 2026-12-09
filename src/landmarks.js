// 五個示範景點的紙雕模型與彈出動畫
import * as THREE from 'three';
import { paperMat, layerMats, mesh, signBoard, blobShape, seededRandom, ease } from './paper.js';
import { svgToImage } from './art.js';

// ---------- 彈出動畫 ----------
export function initParts(parts) {
  for (const p of parts) {
    p.base = { y: p.obj.position.y, rx: p.obj.rotation.x, s: p.obj.scale.clone() };
    p.dur = p.dur ?? 0.7;
  }
}
export function applyParts(parts, time) {
  let done = true;
  for (const p of parts) {
    const raw = (time - p.delay) / p.dur;
    const t = Math.max(0, Math.min(1, raw));
    if (raw < 1) done = false;
    const o = p.obj;
    o.visible = raw > 0;
    const b = p.base;
    switch (p.kind) {
      case 'rise': o.scale.set(b.s.x, Math.max(0.001, b.s.y * ease.outBack(t)), b.s.z); break;
      case 'pop': { const k = Math.max(0.001, ease.outBack(t)); o.scale.set(b.s.x * k, b.s.y * k, b.s.z * k); break; }
      case 'unfold': { const k = Math.max(0.001, ease.outCubic(t)); o.scale.set(b.s.x * k, b.s.y, b.s.z * k); break; }
      case 'flip': o.rotation.x = b.rx - (Math.PI / 2) * (1 - ease.outBack(t)); break;
      case 'drop': o.position.y = b.y + 6 * (1 - ease.outCubic(t)); break;
      case 'draw': o.scale.set(b.s.x, Math.max(0.001, b.s.y * ease.outCubic(t)), b.s.z); break;
      case 'custom': p.fn(t); break;
    }
  }
  return done;
}
export function finishParts(parts) { applyParts(parts, 1e6); }
export function hideParts(parts) { for (const p of parts) { applyParts([p], -1); p.obj.visible = false; } }

// ---------- 紙板立牌（角色） ----------
export function makeStandee(svg, height = 2.2) {
  const grp = new THREE.Group();
  const holder = new THREE.Group();
  grp.add(holder);
  const base = mesh(new THREE.CylinderGeometry(0.45, 0.5, 0.12, 14), paperMat('#c9b48f'));
  base.position.y = 0.06;
  grp.add(base);
  svgToImage(svg).then((img) => {
    const c = document.createElement('canvas');
    c.width = 400; c.height = 480;
    const g = c.getContext('2d');
    // 白色紙邊
    g.shadowColor = '#ffffff';
    for (let i = 0; i < 6; i++) { g.shadowBlur = 0; g.shadowOffsetX = Math.cos(i) * 10; g.shadowOffsetY = Math.sin(i) * 10; g.drawImage(img, 0, 0, 400, 480); }
    g.shadowColor = 'transparent';
    g.drawImage(img, 0, 0, 400, 480);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const w = height * (400 / 480);
    const front = new THREE.Mesh(new THREE.PlaneGeometry(w, height), new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, roughness: 0.9, side: THREE.DoubleSide }));
    front.position.y = height / 2 + 0.05;
    front.castShadow = true;
    front.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5 });
    holder.add(front);
  });
  grp.userData.billboard = holder;
  return grp;
}

// ---------- 台北101 ----------
function build101() {
  const g = new THREE.Group();
  const parts = [];
  const glass = layerMats('#79b3ad', 0.35);
  const glass2 = layerMats('#8cc6bd', 0.35);
  // 象山（後方小山）
  for (let i = 0; i < 3; i++) {
    const m = mesh(new THREE.ExtrudeGeometry(blobShape(3 - i * 0.8, 10, 0.3, 11 + i, 1.4, 1), { depth: 0.6, bevelEnabled: false }).rotateX(-Math.PI / 2), layerMats(['#86b862', '#6fa659', '#5b9353'][i]));
    m.position.set(5.2, i * 0.6, -3.2);
    g.add(m);
    parts.push({ obj: m, delay: 0.1 + i * 0.12, kind: 'rise' });
  }
  const podium = mesh(new THREE.BoxGeometry(3.4, 0.9, 3.4).translate(0, 0.45, 0), layerMats('#c9d6cf', 0.3));
  g.add(podium);
  parts.push({ obj: podium, delay: 0.2, kind: 'rise' });
  const trunk = mesh(new THREE.CylinderGeometry(0.78, 1.05, 1.7, 4).rotateY(Math.PI / 4).translate(0, 0.85, 0), glass);
  trunk.position.y = 0.9;
  g.add(trunk);
  parts.push({ obj: trunk, delay: 0.45, kind: 'rise' });
  // 如意裝飾
  for (const [x, z] of [[0, 0.82], [0.82, 0], [0, -0.82], [-0.82, 0]]) {
    const coin = mesh(new THREE.TorusGeometry(0.22, 0.07, 6, 14), paperMat('#e6b84a'));
    coin.position.set(x * 1.05, 2.1, z * 1.05);
    coin.lookAt(x * 10, 2.1, z * 10);
    g.add(coin);
    parts.push({ obj: coin, delay: 0.7, kind: 'pop' });
  }
  const segH = 0.74;
  for (let i = 0; i < 8; i++) {
    const seg = mesh(new THREE.CylinderGeometry(0.86, 0.64, segH, 4).rotateY(Math.PI / 4).translate(0, segH / 2, 0), i % 2 ? glass2 : glass);
    seg.position.y = 2.6 + i * segH;
    g.add(seg);
    parts.push({ obj: seg, delay: 0.75 + i * 0.16, kind: 'drop', dur: 0.5 });
  }
  const topY = 2.6 + 8 * segH;
  const top1 = mesh(new THREE.BoxGeometry(0.75, 0.5, 0.75).translate(0, 0.25, 0), glass2);
  top1.position.y = topY;
  const top2 = mesh(new THREE.BoxGeometry(0.5, 0.45, 0.5).translate(0, 0.22, 0), glass);
  top2.position.y = topY + 0.5;
  const spire = mesh(new THREE.CylinderGeometry(0.04, 0.12, 1.8, 6).translate(0, 0.9, 0), paperMat('#d8dfe0'));
  spire.position.y = topY + 0.95;
  g.add(top1, top2, spire);
  parts.push({ obj: top1, delay: 2.1, kind: 'drop', dur: 0.5 }, { obj: top2, delay: 2.25, kind: 'drop', dur: 0.5 }, { obj: spire, delay: 2.45, kind: 'rise' });
  // 周圍城市
  const R = seededRandom(101);
  const cols = ['#f6e3c3', '#e9f1f6', '#fde9e4', '#dfe8d5'];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.3, r = 2.8 + R() * 1.2;
    const h = 0.8 + R() * 1.8;
    const b = mesh(new THREE.BoxGeometry(0.8, h, 0.8).translate(0, h / 2, 0), layerMats(cols[i % 4], 0.3));
    b.position.set(Math.cos(a) * r, 0, Math.sin(a) * r * 0.8 - 0.5);
    if (b.position.z > 1.5 && Math.abs(b.position.x) < 2) continue;
    g.add(b);
    parts.push({ obj: b, delay: 0.3 + R() * 0.5, kind: 'rise' });
  }
  // 煙火（跨年）
  const fireworks = new THREE.Group();
  const fwCols = ['#ff7a7a', '#ffd34d', '#7fd3ff', '#b38bff'];
  for (let k = 0; k < 3; k++) {
    const burst = new THREE.Group();
    for (let i = 0; i < 12; i++) {
      const s = mesh(new THREE.OctahedronGeometry(0.12), new THREE.MeshStandardMaterial({ color: fwCols[k], emissive: fwCols[k], emissiveIntensity: 0.8 }), { cast: false });
      s.userData.dir = new THREE.Vector3(Math.cos((i / 12) * Math.PI * 2), Math.sin((i / 12) * Math.PI * 2), 0);
      burst.add(s);
    }
    burst.position.set((k - 1) * 2.4, topY + 1.5 + k * 0.6, 0);
    burst.userData.phase = k * 0.8;
    fireworks.add(burst);
  }
  g.add(fireworks);
  const idle = (t, still) => {
    fireworks.visible = !still;
    for (const b of fireworks.children) {
      const p = ((t * 0.5 + b.userData.phase) % 2.2) / 1.2;
      b.visible = p < 1;
      for (const s of b.children) {
        s.position.copy(s.userData.dir).multiplyScalar(ease.outCubic(Math.min(p, 1)) * 1.6);
        s.scale.setScalar(1 - Math.min(p, 1) * 0.8);
      }
    }
  };
  return { group: g, parts, idle, sign: ['台北101', '#5f9ea0'], npcPos: [-2.6, 0, 2.2], signPos: [2.2, 0, 2.6] };
}

// ---------- 新竹都城隍廟 ----------
function roofShape(w, h, tip) {
  // 燕尾翹脊的正面輪廓
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.quadraticCurveTo(w / 2 + tip * 0.3, h * 0.6, w / 2 + tip, h * 1.25);
  s.quadraticCurveTo(w / 2 - tip * 0.2, h * 0.95, w / 2 - tip * 0.8, h);
  s.lineTo(-w / 2 + tip * 0.8, h);
  s.quadraticCurveTo(-w / 2 + tip * 0.2, h * 0.95, -w / 2 - tip, h * 1.25);
  s.quadraticCurveTo(-w / 2 - tip * 0.3, h * 0.6, -w / 2, 0);
  return s;
}
function buildTemple() {
  const g = new THREE.Group();
  const parts = [];
  const plat = mesh(new THREE.BoxGeometry(5, 0.35, 4).translate(0, 0.175, 0), layerMats('#d8cdb8', 0.3));
  g.add(plat);
  parts.push({ obj: plat, delay: 0.1, kind: 'rise' });
  const stairs = mesh(new THREE.BoxGeometry(1.6, 0.18, 0.5).translate(0, 0.09, 0), paperMat('#cbbfa7'));
  stairs.position.set(0, 0, 2.2);
  g.add(stairs);
  parts.push({ obj: stairs, delay: 0.2, kind: 'rise' });
  // 牆
  const wall = new THREE.Group();
  const back = mesh(new THREE.BoxGeometry(3.6, 1.5, 0.15).translate(0, 0.75, 0), paperMat('#c8453a'));
  back.position.set(0, 0.35, -1.2);
  const front = mesh(new THREE.BoxGeometry(3.6, 1.5, 0.15).translate(0, 0.75, 0), paperMat('#c8453a'));
  front.position.set(0, 0.35, 0.9);
  const sideL = mesh(new THREE.BoxGeometry(0.15, 1.5, 2.1).translate(0, 0.75, 0), paperMat('#b83d33'));
  sideL.position.set(-1.8, 0.35, -0.15);
  const sideR = sideL.clone(); sideR.position.x = 1.8;
  wall.add(back, front, sideL, sideR);
  // 門
  const door = mesh(new THREE.BoxGeometry(1.0, 1.1, 0.05).translate(0, 0.55, 0), paperMat('#7a2a22'));
  door.position.set(0, 0.35, 0.99);
  const doorDeco = mesh(new THREE.BoxGeometry(0.06, 1.0, 0.06).translate(0, 0.5, 0), paperMat('#e6b84a'));
  doorDeco.position.set(0, 0.4, 1.03);
  wall.add(door, doorDeco);
  for (const sx of [-1, 1]) {
    const gate = mesh(new THREE.BoxGeometry(0.6, 0.9, 0.05).translate(0, 0.45, 0), paperMat('#7a2a22'));
    gate.position.set(sx * 1.15, 0.35, 0.99);
    wall.add(gate);
  }
  g.add(wall);
  parts.push({ obj: wall, delay: 0.35, kind: 'rise' });
  // 柱子
  const cols = new THREE.Group();
  for (const x of [-1.6, -0.75, 0.75, 1.6]) {
    const c = mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.5, 8).translate(0, 0.75, 0), paperMat('#a8332b'));
    c.position.set(x, 0.35, 1.35);
    cols.add(c);
  }
  g.add(cols);
  parts.push({ obj: cols, delay: 0.55, kind: 'rise' });
  // 屋頂
  const roofMat = layerMats('#d9844a', 0.3);
  const tri = new THREE.Shape();
  tri.moveTo(-1.7, 0); tri.lineTo(1.7, 0); tri.lineTo(0, 0.9); tri.lineTo(-1.7, 0);
  const roofGeo = new THREE.ExtrudeGeometry(tri, { depth: 4.4, bevelEnabled: false });
  roofGeo.translate(0, 0, -2.2);
  roofGeo.rotateY(Math.PI / 2);
  const roofLow = mesh(roofGeo, roofMat);
  roofLow.position.set(0, 1.85, -0.1);
  g.add(roofLow);
  parts.push({ obj: roofLow, delay: 0.75, kind: 'drop', dur: 0.6 });
  const ridgeGeo = new THREE.ExtrudeGeometry(roofShape(3.2, 0.35, 0.7), { depth: 0.18, bevelEnabled: false, curveSegments: 8 });
  ridgeGeo.translate(0, 0, -0.09);
  const ridge = mesh(ridgeGeo, layerMats('#b8473f', 0.35));
  ridge.position.set(0, 2.68, -0.1);
  g.add(ridge);
  parts.push({ obj: ridge, delay: 1.05, kind: 'drop', dur: 0.6 });
  // 屋脊上的雙龍與寶珠
  const dragonShape = new THREE.Shape();
  dragonShape.moveTo(0, 0);
  dragonShape.bezierCurveTo(0.3, 0.4, 0.6, -0.1, 0.9, 0.3);
  dragonShape.bezierCurveTo(1.0, 0.45, 1.15, 0.5, 1.25, 0.42);
  dragonShape.lineTo(1.15, 0.3);
  dragonShape.bezierCurveTo(0.95, 0.2, 0.7, -0.25, 0.35, 0.12);
  dragonShape.bezierCurveTo(0.25, 0.2, 0.12, 0.1, 0, 0);
  const dGeo = new THREE.ExtrudeGeometry(dragonShape, { depth: 0.08, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -0.04);
  const dragons = new THREE.Group();
  for (const sx of [-1, 1]) {
    const d = mesh(dGeo, layerMats('#3fa37a', 0.3));
    d.scale.set(-sx, 1, 1);
    d.position.set(sx * 1.45, 3.05, -0.1);
    dragons.add(d);
  }
  const pearl = mesh(new THREE.SphereGeometry(0.16, 12, 10), new THREE.MeshStandardMaterial({ color: '#ffd34d', emissive: '#e69a1a', emissiveIntensity: 0.4 }));
  pearl.position.set(0, 3.3, -0.1);
  dragons.add(pearl);
  g.add(dragons);
  parts.push({ obj: dragons, delay: 1.35, kind: 'pop' });
  // 燈籠
  const lanterns = new THREE.Group();
  for (const x of [-1.2, 1.2]) {
    const l = new THREE.Group();
    const string = mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.35, 4), paperMat('#333'));
    string.position.y = -0.17;
    const body = mesh(new THREE.SphereGeometry(0.22, 12, 10).scale(1, 1.25, 1), new THREE.MeshStandardMaterial({ color: '#e5392f', emissive: '#c0261c', emissiveIntensity: 0.35, roughness: 0.8 }));
    body.position.y = -0.55;
    const cap = mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.06, 10), paperMat('#e6b84a'));
    cap.position.y = -0.27;
    l.add(string, body, cap);
    l.position.set(x, 1.9, 1.4);
    lanterns.add(l);
  }
  g.add(lanterns);
  parts.push({ obj: lanterns, delay: 1.5, kind: 'drop', dur: 0.6 });
  // 香爐
  const burner = new THREE.Group();
  const pot = mesh(new THREE.CylinderGeometry(0.35, 0.28, 0.4, 10), paperMat('#a0793d'));
  pot.position.y = 0.55;
  const legs = mesh(new THREE.CylinderGeometry(0.3, 0.32, 0.3, 10), paperMat('#7d5a2b'));
  legs.position.y = 0.2;
  burner.add(pot, legs);
  burner.position.set(0, 0, 3.0);
  g.add(burner);
  parts.push({ obj: burner, delay: 1.6, kind: 'pop' });
  // 曬米粉架（風城）
  const racks = new THREE.Group();
  for (let k = 0; k < 2; k++) {
    const rack = new THREE.Group();
    for (const x of [-0.7, 0.7]) {
      const p = mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.3, 5).translate(0, 0.65, 0), paperMat('#8b5e3c'));
      p.position.x = x;
      rack.add(p);
    }
    const bar = mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.5, 5).rotateZ(Math.PI / 2), paperMat('#8b5e3c'));
    bar.position.y = 1.25;
    rack.add(bar);
    for (let i = 0; i < 6; i++) {
      const strand = mesh(new THREE.PlaneGeometry(0.16, 0.85).translate(0, -0.42, 0), paperMat('#fbf3dc', { side: THREE.DoubleSide }));
      strand.position.set(-0.55 + i * 0.22, 1.22, 0);
      strand.userData.sway = i * 0.7 + k;
      rack.add(strand);
    }
    rack.position.set(-3.6, 0, -0.5 + k * 1.5);
    rack.rotation.y = Math.PI / 2;
    racks.add(rack);
  }
  g.add(racks);
  parts.push({ obj: racks, delay: 1.75, kind: 'flip' });
  // 貢丸攤
  const stall = new THREE.Group();
  const cart = mesh(new THREE.BoxGeometry(1.2, 0.7, 0.7).translate(0, 0.35, 0), layerMats('#f2b134', 0.3));
  const awning = mesh(new THREE.BoxGeometry(1.4, 0.08, 0.9), paperMat('#e5574c'));
  awning.position.y = 1.45;
  for (const x of [-0.6, 0.6]) {
    const p = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 5).translate(0, 0.4, 0), paperMat('#8b5e3c'));
    p.position.set(x, 0.7, 0.3);
    stall.add(p);
  }
  for (let i = 0; i < 3; i++) {
    const ball = mesh(new THREE.SphereGeometry(0.12, 10, 8), paperMat('#c9a57c'));
    ball.position.set(-0.3 + i * 0.3, 0.82, 0);
    stall.add(ball);
  }
  stall.add(cart, awning);
  stall.position.set(3.5, 0, 0.8);
  stall.rotation.y = -0.5;
  g.add(stall);
  parts.push({ obj: stall, delay: 1.9, kind: 'flip' });
  // 風（紙片旋渦）
  const winds = new THREE.Group();
  const wShape = new THREE.Shape();
  wShape.absarc(0, 0, 0.5, 0, Math.PI * 1.5, false);
  wShape.absarc(0, 0, 0.42, Math.PI * 1.5, 0, true);
  for (let i = 0; i < 3; i++) {
    const w = mesh(new THREE.ExtrudeGeometry(wShape, { depth: 0.03, bevelEnabled: false, curveSegments: 12 }), paperMat('#ffffff'), { cast: false });
    w.position.set(-4.6 + i * 0.4, 1.6 + i * 0.5, -1 + i);
    w.userData.phase = i * 2;
    winds.add(w);
  }
  g.add(winds);
  parts.push({ obj: winds, delay: 2.0, kind: 'pop' });
  const idle = (t, still) => {
    if (still) return;
    lanterns.children.forEach((l, i) => (l.rotation.z = Math.sin(t * 2 + i) * 0.12));
    racks.children.forEach((r) => r.children.forEach((s) => { if (s.userData.sway !== undefined) s.rotation.x = Math.sin(t * 3 + s.userData.sway) * 0.35; }));
    winds.children.forEach((w) => { w.rotation.z = t * 2 + w.userData.phase; w.position.x = -4.6 + ((t * 1.2 + w.userData.phase) % 9); });
  };
  return { group: g, parts, idle, sign: ['都城隍廟', '#c8453a'], npcPos: [-1.9, 0.35, 2.4], signPos: [2.3, 0, 2.9] };
}

// ---------- 嘉義雞肉飯 ----------
function buildChickenRice() {
  const g = new THREE.Group();
  const parts = [];
  // 小吃店
  const shop = new THREE.Group();
  const body = mesh(new THREE.BoxGeometry(3.2, 2.2, 2).translate(0, 1.1, 0), layerMats('#f3e2c4', 0.3));
  const roof = mesh(new THREE.BoxGeometry(3.4, 0.25, 2.2), paperMat('#9c6b43'));
  roof.position.y = 2.3;
  const awning = mesh(new THREE.BoxGeometry(3.2, 0.08, 0.9), paperMat('#e5574c'));
  awning.position.set(0, 1.55, 1.3);
  awning.rotation.x = 0.25;
  for (let i = 0; i < 4; i++) {
    const stripe = mesh(new THREE.BoxGeometry(0.4, 0.09, 0.92), paperMat('#fff8e8'));
    stripe.position.set(-1.2 + i * 0.8, 1.555, 1.3);
    stripe.rotation.x = 0.25;
    shop.add(stripe);
  }
  const doorway = mesh(new THREE.BoxGeometry(1.4, 1.3, 0.05).translate(0, 0.65, 0), paperMat('#5a3b22'));
  doorway.position.set(0, 0, 1.01);
  shop.add(body, roof, awning, doorway);
  const sb = signBoard('雞肉飯', { w: 2.2, h: 0.7, color: '#e5574c' });
  sb.position.set(0, 1.1, 1.02);
  sb.children.forEach((c, i) => { if (i > 0) c.visible = false; });
  shop.add(sb);
  shop.position.set(-0.5, 0, -1.8);
  g.add(shop);
  parts.push({ obj: shop, delay: 0.1, kind: 'flip' });
  // 圓桌
  const table = mesh(new THREE.CylinderGeometry(1.7, 1.7, 0.15, 24).translate(0, 0.9, 0), layerMats('#c9905c', 0.3));
  const leg = mesh(new THREE.CylinderGeometry(0.15, 0.25, 0.9, 10).translate(0, 0.45, 0), paperMat('#8b5e3c'));
  const tbl = new THREE.Group();
  tbl.add(table, leg);
  tbl.position.set(0.8, 0, 1.2);
  g.add(tbl);
  parts.push({ obj: tbl, delay: 0.45, kind: 'rise' });
  // 大碗
  const prof = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    prof.push(new THREE.Vector2(0.45 + Math.sin(t * Math.PI / 2) * 1.0, t * 1.0));
  }
  const bowl = new THREE.Group();
  const bowlMesh = mesh(new THREE.LatheGeometry(prof, 28), paperMat('#fdfbf5', { side: THREE.DoubleSide }));
  const foot = mesh(new THREE.CylinderGeometry(0.5, 0.55, 0.15, 20), paperMat('#fdfbf5'));
  foot.position.y = -0.05;
  const rim = mesh(new THREE.TorusGeometry(1.45, 0.06, 6, 32).rotateX(Math.PI / 2), paperMat('#3d6fb5'));
  rim.position.y = 0.98;
  const band = mesh(new THREE.TorusGeometry(1.2, 0.05, 6, 32).rotateX(Math.PI / 2), paperMat('#3d6fb5'));
  band.position.y = 0.45;
  bowl.add(bowlMesh, foot, rim, band);
  bowl.position.set(0.8, 1.05, 1.2);
  g.add(bowl);
  parts.push({ obj: bowl, delay: 0.7, kind: 'pop' });
  // 白飯
  const rice = mesh(new THREE.IcosahedronGeometry(1.25, 1).scale(1, 0.45, 1), paperMat('#fffdf4', { flat: true }));
  rice.position.set(0.8, 1.95, 1.2);
  g.add(rice);
  parts.push({ obj: rice, delay: 1.0, kind: 'drop', dur: 0.5 });
  // 雞肉絲
  const R = seededRandom(77);
  const chicken = new THREE.Group();
  for (let i = 0; i < 26; i++) {
    const s = mesh(new THREE.BoxGeometry(0.55, 0.06, 0.08), paperMat(R() > 0.5 ? '#e9cfa6' : '#d8b384'));
    const a = R() * Math.PI * 2, r = Math.sqrt(R()) * 0.85;
    s.position.set(Math.cos(a) * r, 0.5 - r * 0.3, Math.sin(a) * r);
    s.rotation.set((R() - 0.5) * 0.5, R() * Math.PI, (R() - 0.5) * 0.4);
    chicken.add(s);
  }
  chicken.position.set(0.8, 1.95, 1.2);
  g.add(chicken);
  parts.push({ obj: chicken, delay: 1.3, kind: 'drop', dur: 0.5 });
  // 醬汁、油蔥酥、黃蘿蔔
  const sauce = mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.03, 20), new THREE.MeshStandardMaterial({ color: '#c98a3a', transparent: true, opacity: 0.55, roughness: 0.4 }), { cast: false });
  sauce.position.set(0.8, 2.47, 1.2);
  g.add(sauce);
  parts.push({ obj: sauce, delay: 1.55, kind: 'unfold' });
  const shallot = new THREE.Group();
  for (let i = 0; i < 14; i++) {
    const b = mesh(new THREE.DodecahedronGeometry(0.06), paperMat('#9c5a2a'), { cast: false });
    b.position.set((R() - 0.5) * 1.1, 0.55, (R() - 0.5) * 1.1);
    shallot.add(b);
  }
  shallot.position.set(0.8, 1.95, 1.2);
  g.add(shallot);
  parts.push({ obj: shallot, delay: 1.7, kind: 'drop', dur: 0.4 });
  const radish = mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.06, 16, 1, false, 0, Math.PI), paperMat('#ffd84a'));
  radish.rotation.set(0.5, 0, 0.3);
  radish.position.set(1.55, 2.3, 1.35);
  g.add(radish);
  parts.push({ obj: radish, delay: 1.85, kind: 'pop' });
  // 筷子
  const chop = new THREE.Group();
  for (const dz of [-0.08, 0.08]) {
    const c = mesh(new THREE.CylinderGeometry(0.03, 0.04, 2.4, 6), paperMat('#c9905c'));
    c.position.z = dz;
    chop.add(c);
  }
  chop.position.set(-0.4, 1.9, 1.6);
  chop.rotation.z = 1.1;
  g.add(chop);
  parts.push({ obj: chop, delay: 2.0, kind: 'pop' });
  // 熱氣（蒸氣）
  const steam = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const curve = new THREE.CatmullRomCurve3([0, 1, 2, 3].map((k) => new THREE.Vector3(Math.sin(k * 1.8 + i) * 0.18, k * 0.4, 0)));
    const s = mesh(new THREE.TubeGeometry(curve, 16, 0.05, 5), new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.7 }), { cast: false });
    s.position.set(0.3 + i * 0.5, 2.6, 1.2);
    s.userData.phase = i;
    steam.add(s);
  }
  g.add(steam);
  parts.push({ obj: steam, delay: 2.1, kind: 'rise' });
  // 檜木
  for (const [x, z] of [[-3.2, 0.5], [-3.4, -1.6], [3.4, -2]]) {
    const tr = new THREE.Group();
    const trunk = mesh(new THREE.CylinderGeometry(0.12, 0.16, 1.2, 6).translate(0, 0.6, 0), paperMat('#8b5e3c'));
    tr.add(trunk);
    for (let k = 0; k < 3; k++) {
      const c = mesh(new THREE.ConeGeometry(0.8 - k * 0.2, 0.9, 7).translate(0, 1.3 + k * 0.5, 0), layerMats('#3f7a45', 0.25));
      tr.add(c);
    }
    tr.position.set(x, 0, z);
    g.add(tr);
    parts.push({ obj: tr, delay: 0.3, kind: 'rise' });
  }
  const idle = (t, still) => {
    if (still) return;
    steam.children.forEach((s) => {
      const p = (t * 0.5 + s.userData.phase * 0.33) % 1;
      s.position.y = 2.5 + p * 0.8;
      s.material.opacity = 0.7 * (1 - p);
    });
  };
  return { group: g, parts, idle, sign: ['嘉義雞肉飯', '#e5574c'], npcPos: [-2.0, 0, 2.6], signPos: [3.2, 0, 2.6] };
}

// ---------- 鹿野高台 ----------
export function makeBalloon(colors, seed = 1) {
  const g = new THREE.Group();
  const prof = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const y = t * 2.4;
    const r = t < 0.15 ? 0.25 + t * 2.2 : Math.sin(Math.min(1, (t - 0.05) / 0.95) * Math.PI * 0.92) * 1.15 + 0.05;
    prof.push(new THREE.Vector2(Math.max(0.05, r), y));
  }
  const gores = 10;
  for (let i = 0; i < gores; i++) {
    const geo = new THREE.LatheGeometry(prof, 3, (i / gores) * Math.PI * 2, (Math.PI * 2) / gores);
    const m = mesh(geo, paperMat(colors[i % colors.length], { side: THREE.DoubleSide, flat: true }));
    g.add(m);
  }
  const top = mesh(new THREE.CircleGeometry(0.15, 10).rotateX(-Math.PI / 2), paperMat(colors[0]));
  top.position.y = 2.4;
  g.add(top);
  const basket = mesh(new THREE.BoxGeometry(0.42, 0.34, 0.42), paperMat('#a0723f'));
  basket.position.y = -0.55;
  g.add(basket);
  for (const [x, z] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) {
    const rope = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.55, 3), paperMat('#5a3b22'), { cast: false });
    rope.position.set(x * 1.1, -0.15, z * 1.1);
    g.add(rope);
  }
  const flame = mesh(new THREE.ConeGeometry(0.08, 0.25, 6), new THREE.MeshStandardMaterial({ color: '#ffb300', emissive: '#ff8a00', emissiveIntensity: 1 }), { cast: false });
  flame.position.y = 0.05;
  flame.visible = false;
  g.add(flame);
  g.userData.flame = flame;
  return g;
}
function buildLuye() {
  const g = new THREE.Group();
  const parts = [];
  const hillCols = ['#a9d07a', '#94c46c', '#7fb35f'];
  for (let i = 0; i < 3; i++) {
    const m = mesh(new THREE.ExtrudeGeometry(blobShape(4.4 - i * 1.1, 12, 0.25, 31 + i, 1.2, 1), { depth: 0.55, bevelEnabled: false }).rotateX(-Math.PI / 2), layerMats(hillCols[i], 0.35));
    m.position.set(0, i * 0.55, -0.6);
    g.add(m);
    parts.push({ obj: m, delay: 0.1 + i * 0.15, kind: 'rise' });
  }
  const topY = 1.65;
  // 小草地涼亭
  const pav = new THREE.Group();
  for (const [x, z] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) {
    const p = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 5).translate(0, 0.4, 0), paperMat('#8b5e3c'));
    p.position.set(x, 0, z);
    pav.add(p);
  }
  const pr = mesh(new THREE.ConeGeometry(0.85, 0.5, 4).rotateY(Math.PI / 4).translate(0, 1.05, 0), paperMat('#c8553d'));
  pav.add(pr);
  pav.position.set(-2.2, topY, -1.2);
  g.add(pav);
  parts.push({ obj: pav, delay: 0.55, kind: 'rise' });
  const sets = [['#ff7a6b', '#ffd34d'], ['#6cc3e8', '#ffffff'], ['#9fd36a', '#ffe48a'], ['#c59bff', '#ffb3c7'], ['#ffb347', '#ff6b6b']];
  const spots = [[0.3, 0.2, 2.4], [-1.6, 1.2, 4.6], [1.9, -1.5, 6.2], [-0.6, -2.4, 7.6], [2.6, 1.0, 3.6]];
  const balloons = [];
  spots.forEach(([x, z, h], i) => {
    const b = makeBalloon(sets[i], i);
    b.position.set(x, topY + 0.7, z);
    b.userData.targetY = topY + h;
    b.userData.phase = i * 1.3;
    g.add(b);
    balloons.push(b);
    const startY = topY + 0.7;
    parts.push({ obj: b, delay: 0.7 + i * 0.25, kind: 'custom', dur: 1.6, fn: (t) => {
      b.visible = t > 0;
      const inflate = Math.min(1, t * 2.2);
      b.scale.set(Math.max(0.01, ease.outBack(inflate)), Math.max(0.01, inflate), Math.max(0.01, ease.outBack(inflate)));
      const up = Math.max(0, (t - 0.4) / 0.6);
      b.position.y = startY + (b.userData.targetY - startY) * ease.inOut(up);
      b.userData.flame.visible = t > 0.2 && t < 1;
    } });
  });
  const idle = (t, still) => {
    if (still) return;
    balloons.forEach((b, i) => {
      if (b.userData.locked) return;
      b.position.y = b.userData.targetY + Math.sin(t * 0.8 + b.userData.phase) * 0.25;
      b.rotation.y = t * 0.1 + i;
    });
  };
  return { group: g, parts, idle, balloons, topY, sign: ['鹿野高台', '#e08a3c'], npcPos: [-2.6, topY, 1.4], signPos: [2.8, 0, 3.6] };
}

// ---------- 龜山島 ----------
function buildGuishan() {
  const g = new THREE.Group();
  const parts = [];
  const foam = mesh(new THREE.ExtrudeGeometry(blobShape(4.2, 14, 0.2, 5, 1.5, 0.9), { depth: 0.12, bevelEnabled: false }).rotateX(-Math.PI / 2), layerMats('#c4e8f3', 0.3), { cast: false });
  foam.position.y = 0.95;
  g.add(foam);
  parts.push({ obj: foam, delay: 0, kind: 'unfold' });
  const milky = mesh(new THREE.ExtrudeGeometry(blobShape(1.2, 10, 0.3, 9, 1.2, 1), { depth: 0.1, bevelEnabled: false }).rotateX(-Math.PI / 2), paperMat('#e3f7f2'), { cast: false });
  milky.position.set(3.9, 1.0, 0.2);
  g.add(milky);
  parts.push({ obj: milky, delay: 0.2, kind: 'unfold' });
  const island = new THREE.Group();
  // 龜身
  const bodyCols = ['#efd9a6', '#9fca6e', '#86b862', '#6fa659', '#5b9353', '#4f8152'];
  const layers = [[3.0, 1.8, 0, 0], [2.85, 1.7, -0.05, 0], [2.5, 1.5, -0.15, 0], [2.0, 1.2, -0.25, 0.05], [1.4, 0.85, -0.3, 0.05], [0.7, 0.45, -0.35, 0.05]];
  layers.forEach(([rx, rz, ox, oz], i) => {
    const m = mesh(new THREE.ExtrudeGeometry(blobShape(1, 12, 0.12, 40 + i, rx, rz), { depth: 0.42, bevelEnabled: false }).rotateX(-Math.PI / 2), layerMats(bodyCols[i], 0.4));
    m.position.set(ox, i * 0.42, oz);
    island.add(m);
    parts.push({ obj: m, delay: 0.6 + i * 0.14, kind: 'rise' });
  });
  // 龜首（東）
  const headCols = ['#efd9a6', '#9fca6e', '#86b862'];
  [[0.75, 0.6], [0.6, 0.48], [0.38, 0.3]].forEach(([rx, rz], i) => {
    const m = mesh(new THREE.ExtrudeGeometry(blobShape(1, 10, 0.15, 60 + i, rx, rz), { depth: 0.45, bevelEnabled: false }).rotateX(-Math.PI / 2), layerMats(headCols[i], 0.4));
    m.position.set(3.0, i * 0.45, 0.1);
    island.add(m);
    parts.push({ obj: m, delay: 1.5 + i * 0.12, kind: 'rise' });
  });
  // 龜尾（西，細長沙洲）
  const tail = new THREE.Shape();
  tail.moveTo(-2.4, 0.3); tail.quadraticCurveTo(-3.6, 0.5, -4.3, -0.3); tail.quadraticCurveTo(-3.6, 0.15, -2.4, -0.3);
  const tm = mesh(new THREE.ExtrudeGeometry(tail, { depth: 0.4, bevelEnabled: false }).rotateX(-Math.PI / 2), layerMats('#efd9a6', 0.4));
  island.add(tm);
  parts.push({ obj: tm, delay: 1.8, kind: 'rise' });
  const lake = mesh(new THREE.CircleGeometry(0.35, 14).rotateX(-Math.PI / 2), paperMat('#7cc3e0'), { cast: false });
  lake.position.set(-2.3, 0.44, 0.7);
  island.add(lake);
  parts.push({ obj: lake, delay: 1.9, kind: 'pop' });
  // 小眼睛（可愛的龜）
  for (const dz of [-0.22, 0.22]) {
    const eye = mesh(new THREE.SphereGeometry(0.07, 8, 6), paperMat('#2b2220'), { cast: false });
    eye.position.set(3.55, 0.75, dz);
    island.add(eye);
    parts.push({ obj: eye, delay: 2.0, kind: 'pop' });
  }
  island.position.y = 0.9;
  g.add(island);
  parts.push({ obj: island, delay: 0.3, kind: 'custom', dur: 1.2, fn: (t) => { island.position.y = 0.9 - 2.5 * (1 - ease.outCubic(t)); island.visible = t > 0; } });
  // 海豚
  const dolphins = new THREE.Group();
  const dShape = new THREE.Shape();
  dShape.moveTo(-0.6, 0); dShape.quadraticCurveTo(0, 0.42, 0.6, 0.05); dShape.lineTo(0.75, 0.08); dShape.lineTo(0.6, -0.02);
  dShape.quadraticCurveTo(0, 0.12, -0.5, -0.08); dShape.lineTo(-0.75, -0.25); dShape.lineTo(-0.65, 0.02);
  for (let i = 0; i < 2; i++) {
    const d = mesh(new THREE.ExtrudeGeometry(dShape, { depth: 0.12, bevelEnabled: false }).translate(0, 0, -0.06), layerMats('#7d93a8', 0.3));
    d.userData.phase = i * 1.7;
    d.userData.x = 1 + i * 1.5;
    dolphins.add(d);
  }
  dolphins.position.set(0, 0.9, 3.0);
  g.add(dolphins);
  parts.push({ obj: dolphins, delay: 2.2, kind: 'pop' });
  const idle = (t, still) => {
    if (still) { dolphins.visible = false; return; }
    dolphins.children.forEach((d) => {
      const p = ((t * 0.6 + d.userData.phase) % 2.5) / 1.2;
      d.visible = p < 1;
      const x = d.userData.x - 2 + p * 2;
      d.position.set(x, Math.sin(p * Math.PI) * 1.0, 0);
      d.rotation.z = Math.cos(p * Math.PI) * -0.9;
    });
  };
  return { group: g, parts, idle, sign: null, npcPos: null };
}

const BUILDERS = { taipei101: build101, hsinchu: buildTemple, chiayi: buildChickenRice, luye: buildLuye, guishan: buildGuishan };

export function buildLandmark(def) {
  const b = BUILDERS[def.id]();
  if (b.sign) {
    const s = signBoard(b.sign[0], { color: b.sign[1], w: 3.2, h: 1.1 });
    s.position.set(...b.signPos);
    s.rotation.y = -0.25;
    b.group.add(s);
    b.parts.push({ obj: s, delay: 0.5, kind: 'flip' });
    b.signObj = s;
  }
  initParts(b.parts);
  hideParts(b.parts);
  return b;
}
