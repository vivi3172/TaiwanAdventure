// 紙材質、紙紋貼圖與共用小工具
import * as THREE from 'three';

let paperTex = null;
export function paperTexture() {
  if (paperTex) return paperTex;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#f4f1ea';
  g.fillRect(0, 0, 256, 256);
  const img = g.getImageData(0, 0, 256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 18;
    img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
  // 紙纖維
  g.globalAlpha = 0.07;
  for (let k = 0; k < 260; k++) {
    g.strokeStyle = Math.random() > 0.5 ? '#ffffff' : '#a39a88';
    g.lineWidth = Math.random() * 1.2;
    g.beginPath();
    const x = Math.random() * 256, y = Math.random() * 256, a = Math.random() * Math.PI;
    g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a) * 8 + 3, y + Math.sin(a) * 8, x + Math.cos(a) * 16, y + Math.sin(a) * 16);
    g.stroke();
  }
  paperTex = new THREE.CanvasTexture(c);
  paperTex.wrapS = paperTex.wrapT = THREE.RepeatWrapping;
  paperTex.repeat.set(0.18, 0.18);
  paperTex.colorSpace = THREE.SRGBColorSpace;
  paperTex.anisotropy = 4;
  return paperTex;
}

const matCache = new Map();
export function paperMat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.95,
    metalness: 0,
    map: opts.noTex ? null : paperTexture(),
    side: opts.side ?? THREE.FrontSide,
    transparent: !!opts.transparent,
    opacity: opts.opacity ?? 1,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 1,
    flatShading: opts.flat ?? false,
  });
  matCache.set(key, m);
  return m;
}

// [頂面, 側面]：側面偏淡，像紙的白色斷面
export function layerMats(color, edgeMix = 0.45) {
  const c = new THREE.Color(color);
  const edge = c.clone().lerp(new THREE.Color('#fbf6ea'), edgeMix);
  return [paperMat('#' + c.getHexString()), paperMat('#' + edge.getHexString())];
}

export function mesh(geo, mat, { cast = true, receive = true } = {}) {
  // BoxGeometry 有 6 個面群組、CylinderGeometry 有 3 個：兩色紙材自動展開
  if (Array.isArray(mat) && mat.length === 2) {
    if (geo.type === 'BoxGeometry') mat = [mat[0], mat[0], mat[0], mat[0], mat[0], mat[0]];
    else if (geo.type === 'CylinderGeometry' || geo.type === 'ConeGeometry') mat = [mat[0], mat[1], mat[1]];
  }
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

// 文字貼圖（招牌、書封用）
export function textCanvas(lines, { w = 512, h = 256, bg = '#fff8e8', fg = '#5a3b22', border = '#d9534f', font = 'bold 64px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif', sub = null } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  roundRect(g, 4, 4, w - 8, h - 8, 28); g.fill();
  if (border) { g.lineWidth = 10; g.strokeStyle = border; roundRect(g, 14, 14, w - 28, h - 28, 22); g.stroke(); }
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = font;
  const arr = Array.isArray(lines) ? lines : [lines];
  arr.forEach((t, i) => g.fillText(t, w / 2, h / 2 + (i - (arr.length - 1) / 2) * (h / (arr.length + 0.6))));
  if (sub) { g.font = sub.font; g.fillStyle = sub.color; g.fillText(sub.text, w / 2, h - 34); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// 紙雕招牌：卡紙板 + 兩根小柱
export function signBoard(text, { w = 3.2, h = 1.2, color = '#d9534f', fg = '#5a3b22', sub } = {}) {
  const grp = new THREE.Group();
  const tex = textCanvas(text, { w: 512, h: Math.round((512 * h) / w), border: color, fg, sub,
    font: `bold ${Math.round(150 / Math.max(3, text.length) * 2.2)}px "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif` });
  const board = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), [
    paperMat('#e8dcc4'), paperMat('#e8dcc4'), paperMat('#e8dcc4'), paperMat('#e8dcc4'),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }), paperMat('#e8dcc4'),
  ]);
  board.position.y = h / 2 + 0.7;
  board.castShadow = true;
  grp.add(board);
  for (const sx of [-1, 1]) {
    const post = mesh(new THREE.BoxGeometry(0.12, 0.8, 0.1), paperMat('#8b5e3c'));
    post.position.set((sx * w) / 2.6, 0.4, 0);
    grp.add(post);
  }
  return grp;
}

// 簡單的不規則圓形（紙片）
export function blobShape(r, n = 12, jitter = 0.2, seed = 1, sx = 1, sz = 1) {
  let s = seed * 9973;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r * (1 - jitter / 2 + rnd() * jitter);
    pts.push(new THREE.Vector2(Math.cos(a) * rr * sx, Math.sin(a) * rr * sz));
  }
  return new THREE.Shape(new THREE.SplineCurve([...pts, pts[0]]).getPoints(n * 3));
}

export function seededRandom(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export const ease = {
  outBack: (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  outElastic: (t) => (t === 0 || t === 1 ? t : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1),
};
