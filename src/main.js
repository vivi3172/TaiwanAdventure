// 小黃車的台灣大冒險 — 主程式
import * as THREE from 'three';
import { World, LAND } from './world.js';
import { buildCar, setCarDecor } from './car.js';
import { buildLandmark, applyParts, finishParts, initParts, hideParts, makeStandee } from './landmarks.js';
import { LANDMARKS, CARDS, CARD_CATS, ACHIEVEMENTS, DECOR } from './content.js';
import { COUNTIES, ISLANDS, toXZ } from './geo.js';
import { NPCS } from './art.js';
import { Sound } from './audio.js';
import { UI, $, el } from './ui.js';
import * as Save from './save.js';
import * as Games from './minigames.js';

const STORY = ['taipei101', 'hsinchu', 'chiayi', 'luye', 'guishan'];
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

let state = Save.load();
const sound = new Sound();
sound.music = state.settings.music;
sound.sfx = state.settings.sfx;
sound.voice = state.settings.voice;
const ui = new UI(sound);
document.body.classList.toggle('reduce-motion', state.settings.reduceMotion);
const still = () => state.settings.reduceMotion;

// ---------- Three.js ----------
const canvas = $('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const TEST = new URLSearchParams(location.search).has('test');
renderer.setPixelRatio(TEST ? 0.5 : Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#c69c74');
scene.fog = new THREE.Fog('#c69c74', 320, 760);
const camera = new THREE.PerspectiveCamera(42, 1, 0.5, 2000);

scene.add(new THREE.HemisphereLight('#fff6e4', '#b89a78', 1.25));
const sun = new THREE.DirectionalLight('#fff1d6', 2.1);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);
const SUN_DIR = new THREE.Vector3(-0.55, 1, 0.45).normalize();

function setShadowBox(size) {
  const c = sun.shadow.camera;
  if (c.right === size) return;
  c.left = -size; c.right = size; c.top = size; c.bottom = -size; c.near = 1; c.far = size * 4 + 200;
  c.updateProjectionMatrix();
}

// ---------- 世界 ----------
const world = new World(scene, { landmarks: LANDMARKS });
initParts(world.intro);
const LM = {};
for (const def of LANDMARKS) {
  const b = buildLandmark(def);
  b.group.position.set(def.center.x, def.atSea ? 0 : LAND, def.center.z);
  b.group.rotation.y = def.faceYaw;
  world.root.add(b.group);
  if (b.npcPos) {
    const npc = makeStandee(NPCS[def.npc].svg, 1.9);
    npc.position.set(...b.npcPos);
    b.group.add(npc);
    b.parts.push({ obj: npc, delay: 2.3, kind: 'flip' });
    const bear = makeStandee(NPCS.bear.svg, 1.7);
    bear.position.set(b.npcPos[0] - 1.3, b.npcPos[1], b.npcPos[2] + 0.3);
    b.group.add(bear);
    b.parts.push({ obj: bear, delay: 2.5, kind: 'flip' });
    b.standees = [npc, bear];
    initParts(b.parts.slice(-2));
    npc.visible = bear.visible = false;
  }
  // 地面的提示光圈
  const glow = new THREE.Mesh(new THREE.RingGeometry(1.2, 2.2, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fff3a6', transparent: true, opacity: 0.0, depthWrite: false }));
  const gp = def.atSea ? def.viewPoint : def.center;
  glow.position.set(gp.x, LAND + 0.15, gp.z);
  world.root.add(glow);
  LM[def.id] = { def, ...b, glow, popT: -1 };
  // 有景點的縣市：旗子放到景點後方，避免擋住景點
  const flag = world.countyFlags.get(def.county);
  if (flag && !def.atSea) {
    const fx = def.center.x - Math.sin(def.faceYaw) * 4.2 + Math.cos(def.faceYaw) * 3.2;
    const fz = def.center.z - Math.cos(def.faceYaw) * 4.2 - Math.sin(def.faceYaw) * 3.2;
    flag.position.set(fx, world.groundY(fx, fz), fz);
  }
}

// 小黃車
const car = buildCar();
world.root.add(car);
const startIdx = LANDMARKS[0].roadIdx - 75;
const N = world.roadSamples.length;
const drive = {
  x: 0, z: 0, heading: 0, speed: 0, mode: state.settings.drive || 'auto',
  roadF: 0, auto: null, // { target: id, dir, approach }
  locked: false, tour: false,
};
function placeCarOnRoad(f) {
  f = ((f % N) + N) % N;
  const p = world.roadSamples[Math.floor(f)];
  const q = world.roadSamples[(Math.floor(f) + 3) % N];
  drive.x = p.x; drive.z = p.z; drive.roadF = f;
  drive.heading = Math.atan2(q.x - p.x, q.z - p.z);
}
if (state.car && world.isDrivable(state.car.x, state.car.z)) {
  drive.x = state.car.x; drive.z = state.car.z; drive.heading = state.car.heading;
} else placeCarOnRoad(startIdx);
car.position.set(drive.x, LAND, drive.z);
car.rotation.y = drive.heading;
car.visible = false;
setCarDecor(car, state.decorOn);

// ---------- 鏡頭 ----------
const cam = {
  mode: 'cover',
  pos: new THREE.Vector3(), look: new THREE.Vector3(),
  yawOff: 0, pitchOff: 0, zoom: 1,
  lmId: null, lookYaw: 0, lookPitch: -0.05, balloon: null,
};
const camModes = ['follow', 'overview'];
const CAM_LABEL = { follow: '跟車', overview: '全島', landmark: '景點' };

function fitDistance(halfW, halfH) {
  const vf = THREE.MathUtils.degToRad(camera.fov / 2);
  return Math.max(halfH / Math.tan(vf), halfW / (Math.tan(vf) * camera.aspect));
}

function desiredCamera(out, outLook) {
  const m = cam.mode;
  if (m === 'cover') {
    const c = world.bookCenterClosed;
    const d = fitDistance(70, 98) * 1.05;
    outLook.set(c.x, c.y, c.z + 4);
    out.set(c.x, c.y + d * 0.93, c.z + d * 0.38);
  } else if (m === 'overview') {
    const d = fitDistance(48, 78) * cam.zoom;
    const yaw = cam.yawOff, pitch = THREE.MathUtils.clamp(1.05 + cam.pitchOff, 0.55, 1.45);
    outLook.set(2, 0, 4);
    out.set(2 + Math.sin(yaw) * Math.cos(pitch) * d, Math.sin(pitch) * d, 4 + Math.cos(yaw) * Math.cos(pitch) * d);
  } else if (m === 'follow' || m === 'tour') {
    const yaw = drive.heading + Math.PI + cam.yawOff + (m === 'tour' ? performance.now() / 9000 : 0);
    const pitch = THREE.MathUtils.clamp(0.52 + cam.pitchOff, 0.2, 1.35);
    const d = 15 * cam.zoom * (m === 'tour' ? 1.3 : 1);
    outLook.set(drive.x, LAND + 1.2, drive.z);
    out.set(drive.x + Math.sin(yaw) * Math.cos(pitch) * d, LAND + 1.2 + Math.sin(pitch) * d, drive.z + Math.cos(yaw) * Math.cos(pitch) * d);
    // 避免被山擋住：沿視線檢查地形，必要時把鏡頭角度抬高
    let pp = pitch;
    for (let tries = 0; tries < 12; tries++) {
      out.set(drive.x + Math.sin(yaw) * Math.cos(pp) * d, LAND + 1.2 + Math.sin(pp) * d, drive.z + Math.cos(yaw) * Math.cos(pp) * d);
      let clear = true;
      for (let k = 1; k <= 10 && clear; k++) {
        const t = k / 10;
        const x = outLook.x + (out.x - outLook.x) * t, z = outLook.z + (out.z - outLook.z) * t;
        if (world.groundY(x, z) + 0.8 > outLook.y + (out.y - outLook.y) * t) clear = false;
      }
      if (clear || pp > 1.25) break;
      pp += 0.08;
    }
  } else if (m === 'landmark') {
    const L = LM[cam.lmId];
    const v = L.def.view;
    const c = L.def.center;
    const baseY = L.def.atSea ? 0.9 : LAND;
    const yaw = L.def.faceYaw + v.yaw + cam.yawOff;
    const pitch = THREE.MathUtils.clamp(Math.atan2(v.height, v.dist) + cam.pitchOff, 0.08, 1.3);
    const d = Math.hypot(v.dist, v.height) * cam.zoom * (camera.aspect < 0.8 ? 1.45 : 1);
    outLook.set(c.x, baseY + v.targetY, c.z);
    out.set(c.x + Math.sin(yaw) * Math.cos(pitch) * d, outLook.y + Math.sin(pitch) * d, c.z + Math.cos(yaw) * Math.cos(pitch) * d);
  } else if (m === 'lookout') {
    const vp = LM.guishan.def.viewPoint;
    out.set(vp.x, LAND + 2.6, vp.z);
    const yaw = cam.lookYaw, pitch = cam.lookPitch;
    outLook.set(vp.x + Math.sin(yaw) * Math.cos(pitch) * 10, LAND + 2.6 + Math.sin(pitch) * 10, vp.z + Math.cos(yaw) * Math.cos(pitch) * 10);
  } else if (m === 'balloon') {
    const b = cam.balloon;
    const p = b.getWorldPosition(new THREE.Vector3());
    // 往北看花東縱谷：左邊中央山脈、右邊海岸山脈
    outLook.set(p.x + 4, p.y - 9, p.z - 30);
    out.set(p.x, p.y - 0.1, p.z + 1.6);
  }
}

// ---------- 輸入 ----------
const keys = { up: false, down: false, left: false, right: false };
const KEYMAP = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  const k = KEYMAP[e.code];
  if (k) { keys[k] = true; e.preventDefault(); if (game.phase === 'play' && drive.mode !== 'free' && !drive.locked && !ui.modalOpen) setMode('free'); }
  if (e.code === 'Space' && ui.dialogOpen) { e.preventDefault(); document.querySelector('#dlg-actions button')?.click(); }
});
window.addEventListener('keyup', (e) => { const k = KEYMAP[e.code]; if (k) keys[k] = false; });
window.addEventListener('blur', () => Object.keys(keys).forEach((k) => (keys[k] = false)));
document.querySelectorAll('.dpad button').forEach((b) => {
  const k = b.dataset.k;
  const on = (e) => {
    e.preventDefault();
    try { b.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    keys[k] = true; b.classList.add('on');
    if (drive.mode !== 'free') setMode('free');
  };
  const off = () => { keys[k] = false; b.classList.remove('on'); };
  b.addEventListener('pointerdown', on);
  b.addEventListener('pointerup', off);
  b.addEventListener('lostpointercapture', off);
  b.addEventListener('pointercancel', off);
  b.addEventListener('contextmenu', (e) => e.preventDefault());
});

// 拖曳畫面轉動視角、滾輪或雙指縮放
const pointers = new Map();
let pinchD = 0;
canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); });
canvas.addEventListener('pointermove', (e) => {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  p.x = e.clientX; p.y = e.clientY;
  if (pointers.size === 1) {
    if (cam.mode === 'lookout') {
      cam.lookYaw -= dx * 0.006;
      cam.lookPitch = THREE.MathUtils.clamp(cam.lookPitch - dy * 0.003, -0.35, 0.25);
    } else {
      cam.yawOff -= dx * 0.006;
      cam.pitchOff = THREE.MathUtils.clamp(cam.pitchOff + dy * 0.004, -0.6, 0.8);
    }
  } else if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinchD) zoomBy(pinchD / d);
    pinchD = d;
  }
});
const endPtr = (e) => { pointers.delete(e.pointerId); if (pointers.size < 2) pinchD = 0; };
canvas.addEventListener('pointerup', endPtr);
canvas.addEventListener('pointercancel', endPtr);
canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoomBy(Math.exp(e.deltaY * 0.001)); }, { passive: false });
function zoomBy(f) {
  const [lo, hi] = cam.mode === 'overview' ? [0.35, 1.5] : [0.45, 2.4];
  cam.zoom = THREE.MathUtils.clamp(cam.zoom * f, lo, hi);
}

// ---------- 遊戲狀態 ----------
const game = { phase: 'loading', t: 0, introT: -1, introFast: false, nearLm: null, lastHint: 0, bumpHintT: 0, lastHud: 0 };

function persist() {
  state.car = { x: drive.x, z: drive.z, heading: drive.heading };
  state.settings.drive = drive.mode;
  Save.save(state);
}
setInterval(() => { if (game.phase === 'play') persist(); }, 4000);
window.addEventListener('pagehide', () => { if (game.phase !== 'loading' && game.phase !== 'cover') persist(); });

function nextStory() { return STORY.find((id) => !state.done.includes(id)) || null; }
function lmName(id) { return LM[id].def.name; }

function refreshHud() {
  const done = state.done.length;
  $('hud-progress').textContent = `${done} / 22 縣市`;
  $('hud-bar').style.width = (done / 22) * 100 + '%';
  const target = drive.auto?.target || nextStory();
  $('hud-next').textContent = target ? `下一站：${lmName(target)}（${LM[target].def.countyName}）` : '第一章完成！更多縣市即將開放';
  $('mode-free').classList.toggle('on', drive.mode === 'free');
  $('mode-auto').classList.toggle('on', drive.mode === 'auto');
  $('btn-go').classList.toggle('hidden', drive.mode !== 'auto');
  $('joystick').classList.toggle('hidden', !(isTouch || drive.mode === 'free'));
  $('key-hint').classList.toggle('hidden', isTouch || drive.mode !== 'free');
  $('cam-label').textContent = CAM_LABEL[cam.mode] || '跟車';
}

function setMode(m) {
  drive.mode = m;
  if (m === 'free') { drive.auto = null; }
  sound.click();
  refreshHud();
}
$('mode-free').addEventListener('click', () => { setMode('free'); ui.toast('🕹️ 用方向鍵或按鈕開車吧！'); });
$('mode-auto').addEventListener('click', () => { setMode('auto'); ui.toast('🚗 按「出發！」自動前往下一站'); });
$('btn-go').addEventListener('click', () => {
  const t = nextStory();
  if (!t) { openDestinations(); return; }
  startAuto(t);
});

function startAuto(id) {
  if (drive.locked) return;
  const L = LM[id];
  const nr = world.nearestRoad(drive.x, drive.z);
  let diff = L.def.roadIdx - nr.i;
  if (diff > N / 2) diff -= N;
  if (diff < -N / 2) diff += N;
  drive.mode = 'auto';
  drive.auto = { target: id, dir: Math.sign(diff) || 1, approach: nr.d > 0.6 ? { x: world.roadSamples[nr.i].x, z: world.roadSamples[nr.i].z, f: nr.i } : null };
  drive.roadF = nr.i;
  if (cam.mode !== 'follow') { cam.mode = 'follow'; cam.zoom = 1; cam.yawOff = 0; cam.pitchOff = 0; }
  // 已探索的地點：離開後要能重新觸發
  game.nearLm = null;
  sound.horn();
  ui.toast(`🚗 出發！前往「${L.def.name}」`);
  refreshHud();
}

$('btn-camera').addEventListener('click', () => {
  sound.click();
  if (cam.mode === 'landmark') { cam.mode = 'follow'; }
  else cam.mode = camModes[(camModes.indexOf(cam.mode) + 1) % camModes.length];
  cam.yawOff = 0; cam.pitchOff = 0; cam.zoom = 1;
  refreshHud();
});

// ---------- 開場 ----------
async function boot() {
  const r = () => {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', r);
  r();
  world.root.visible = false;
  cam.mode = 'cover';
  desiredCamera(cam.pos, cam.look);
  camera.position.copy(cam.pos);
  camera.lookAt(cam.look);
  game.phase = 'cover';
  $('loading').style.opacity = 0;
  setTimeout(() => $('loading').classList.add('hidden'), 600);
  $('cover-ui').classList.remove('hidden');
  const hasSave = state.introSeen;
  if (hasSave) {
    $('btn-continue').classList.remove('hidden');
    $('btn-start').textContent = '📖 打開繪本';
  }
  requestAnimationFrame(loop);
}

$('btn-start').addEventListener('click', () => openBook());
$('btn-continue').addEventListener('click', () => openBook(true));
$('btn-skip').addEventListener('click', () => { game.introT = 99; });

function openBook(fast = false) {
  sound.init();
  sound.pageFlip();
  $('cover-ui').classList.add('hidden');
  $('btn-skip').classList.remove('hidden');
  game.phase = 'intro';
  game.introT = 0;
  game.introFast = fast || state.introSeen;
  world.root.visible = true;
  applyParts(world.intro, -1);
  cam.mode = 'intro';
}

function updateIntro(dt) {
  const speed = game.introFast ? 1.8 : 1;
  game.introT += dt * speed;
  const t = game.introT;
  // 封面翻開
  const open = THREE.MathUtils.clamp(t / 2.2, 0, 1);
  world.coverPivot.rotation.z = Math.PI * (open < 0.5 ? 4 * open ** 3 : 1 - (-2 * open + 2) ** 3 / 2);
  // 台灣從書頁立起來
  const worldT = t - 1.9;
  if (!still()) applyParts(world.intro, worldT);
  else applyParts(world.intro, worldT > 0 ? 99 : -1);
  if (Math.floor(worldT * 4) !== Math.floor((worldT - dt * speed) * 4) && worldT > 0 && worldT < 4.2) sound.paper();
  // 鏡頭：從書封慢慢移到全島
  const cover = new THREE.Vector3(), coverL = new THREE.Vector3();
  cam.mode = 'cover'; desiredCamera(cover, coverL);
  const ov = new THREE.Vector3(), ovL = new THREE.Vector3();
  cam.mode = 'overview'; desiredCamera(ov, ovL);
  cam.mode = 'intro';
  const k = THREE.MathUtils.smoothstep(t, 0.8, 4.2);
  cam.pos.lerpVectors(cover, ov, k);
  cam.look.lerpVectors(coverL, ovL, k);
  if (t > 5.4) { car.visible = true; car.scale.setScalar(Math.min(1, (t - 5.4) * 3)); }
  if (t >= 6.4) finishIntro();
}

function finishIntro() {
  world.coverPivot.rotation.z = Math.PI;
  finishParts(world.intro);
  car.visible = true; car.scale.setScalar(1);
  $('btn-skip').classList.add('hidden');
  $('hud').classList.remove('hidden');
  game.phase = 'play';
  cam.mode = 'follow'; cam.zoom = 1; cam.yawOff = 0; cam.pitchOff = 0;
  // 恢復已展開與已完成的景點
  for (const id of state.popped) { if (id === 'guishan' && !state.done.includes(id)) continue; const L = LM[id]; finishParts(L.parts); L.popT = 99; }
  for (const id of state.done) world.setCountyLit(LM[id].def.county, true);
  sound.setWaves(1);
  refreshHud();
  drawMinimap();
  if (!state.tutorialDone) tutorial();
  else welcomeBack();
}

async function tutorial() {
  drive.locked = true;
  await ui.say([
    { text: '嗨！我是台灣黑熊「小月」，你看，我胸前有一個白色的彎彎月亮喔！', wave: true },
    '歡迎來到神奇的台灣旅行繪本！這本書裡有 22 個縣市，正等著我們去探索。',
  ]);
  const name = await ui.say({ text: '你想叫什麼名字呢？取一個探險家暱稱吧（不要寫真名喔）！', input: { placeholder: '例如：小海豚', value: state.nickname }, actions: [{ label: '就叫這個！' }] });
  state.nickname = (name || '').slice(0, 8) || '小探險家';
  await ui.say([
    `${state.nickname}，你好！這台小黃車就交給你囉！`,
    '想自己開車，就按「🕹️ 自己開」，用方向鍵或螢幕上的方向按鈕。',
    '想輕鬆看風景，就選「🚗 自動旅行」，再按「▶ 出發！」，小黃車會自己沿著公路走。',
    '拖曳畫面可以轉動視角，滾輪或兩根手指可以放大縮小喔！',
    { text: '第一站是臺北市的「台北101」，就在前面不遠！我們出發吧！', wave: true },
  ]);
  state.tutorialDone = true;
  state.introSeen = true;
  drive.locked = false;
  persist();
  refreshHud();
}

async function welcomeBack() {
  state.introSeen = true;
  const n = nextStory();
  await ui.say(n ? `歡迎回來，${state.nickname || '小探險家'}！我們繼續旅行吧，下一站是「${lmName(n)}」！` : `歡迎回來，${state.nickname || '小探險家'}！你已經完成第一章了，可以自由旅行，或試試環島欣賞喔！`);
}

// ---------- 主迴圈 ----------
let lastNow = performance.now();
const clock = { getDelta() { const n = performance.now(); const d = (n - lastNow) / 1000; lastNow = n; return d; } };
const tmpPos = new THREE.Vector3(), tmpLook = new THREE.Vector3();
let lastMinimap = 0;
const perf = { frames: 0, time: 0, tuned: false };
function loop() {
  requestAnimationFrame(loop);
  const rawDt = clock.getDelta();
  const dt = Math.min(rawDt, 0.05);
  // 效能自動調整：較慢的平板降低解析度
  if (!perf.tuned && game.phase === 'play') {
    perf.frames++; perf.time += rawDt;
    if (perf.time > 3) {
      perf.tuned = true;
      if (perf.frames / perf.time < 32 && renderer.getPixelRatio() > 1) {
        renderer.setPixelRatio(1);
        sun.shadow.mapSize.set(1024, 1024);
        sun.shadow.map?.dispose(); sun.shadow.map = null;
      }
    }
  }
  game.t += dt;
  const t = game.t;

  if (game.phase === 'intro') updateIntro(dt);
  if (game.phase === 'play' || game.phase === 'event') updateDrive(dt);

  world.update(t, dt, still(), camera);
  for (const L of Object.values(LM)) {
    if (L.popT >= 0 && L.popT < 99) {
      L.popT += dt;
      const done = applyParts(L.parts, L.popT);
      if (done) L.popT = 99;
    }
    if (L.popT >= 0) L.idle(t, still());
    if (L.standees) for (const s of L.standees) { const b = s.userData.billboard; b.rotation.y = Math.atan2(camera.position.x - s.getWorldPosition(tmpPos).x, camera.position.z - tmpPos.z) - L.group.rotation.y; }
    const near = game.nearLm === L.def.id && !state.done.includes(L.def.id);
    L.glow.material.opacity = THREE.MathUtils.lerp(L.glow.material.opacity, near || (!state.popped.includes(L.def.id) && L.def.id === nextStory()) ? 0.55 + Math.sin(t * 4) * 0.25 : 0, 0.1);
    L.glow.scale.setScalar(1 + Math.sin(t * 2) * 0.08);
  }

  // 鏡頭
  if (cam.mode !== 'intro') {
    desiredCamera(tmpPos, tmpLook);
    const k = cam.mode === 'lookout' ? 1 - Math.exp(-dt * 12) : 1 - Math.exp(-dt * (cam.mode === 'balloon' ? 3 : 3.2));
    cam.pos.lerp(tmpPos, k);
    cam.look.lerp(tmpLook, k);
  }
  camera.position.copy(cam.pos);
  camera.lookAt(cam.look);

  // 陰影跟著視線焦點
  const big = cam.mode === 'overview' || cam.mode === 'intro' || cam.mode === 'cover';
  setShadowBox(big ? 120 : 34);
  sun.target.position.copy(big ? new THREE.Vector3(0, 0, 0) : cam.look);
  sun.position.copy(sun.target.position).addScaledVector(SUN_DIR, big ? 220 : 90);

  if (game.phase === 'play' && t - lastMinimap > 0.2) { drawMinimap(); lastMinimap = t; }
  if (game.phase === 'play' && Math.random() < dt * 0.15 && sound.ctx) sound.chirp();
  renderer.render(scene, camera);
  if (window.__ta) window.__ta.info = renderer.info.render;
}

// ---------- 駕駛 ----------
function updateDrive(dt) {
  const blocked = drive.locked || ui.modalOpen || game.phase !== 'play';
  let targetSpeed = 0;
  if (!blocked && drive.mode === 'free') {
    const nr = world.nearestRoad(drive.x, drive.z);
    const onRoad = nr.d < 1.0;
    const acc = (keys.up ? 1 : 0) - (keys.down ? 1 : 0);
    const steer = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
    targetSpeed = acc > 0 ? (onRoad ? 9 : 5) : acc < 0 ? -3.5 : 0;
    // 只按左右鍵時（手機上很常見）：小黃車慢慢往前開並轉彎
    if (acc === 0 && steer !== 0) targetSpeed = 3;
    // 停住時也能原地轉向，不會「按了沒反應」
    const turnK = Math.abs(drive.speed) < 0.6 ? 0.7 : THREE.MathUtils.clamp(drive.speed / 3, -1, 1);
    drive.heading += steer * 2.1 * dt * turnK;
    const rate = Math.abs(targetSpeed) > Math.abs(drive.speed) ? 7 : 12;
    drive.speed += THREE.MathUtils.clamp(targetSpeed - drive.speed, -rate * dt, rate * dt);
    const nx = drive.x + Math.sin(drive.heading) * drive.speed * dt;
    const nz = drive.z + Math.cos(drive.heading) * drive.speed * dt;
    if (canGo(nx, nz)) { drive.x = nx; drive.z = nz; }
    else if (canGo(nx, drive.z)) { drive.x = nx; drive.speed *= 0.9; }
    else if (canGo(drive.x, nz)) { drive.z = nz; drive.speed *= 0.9; }
    else {
      if (Math.abs(drive.speed) > 2) sound.bump();
      drive.speed = -drive.speed * 0.25;
      if (game.t - game.bumpHintT > 12) {
        game.bumpHintT = game.t;
        const sd = world.sdfAt(nx, nz);
        ui.toast(sd < 0.8 ? '🌊 前面是大海，小黃車不能下水喔！' : '⛰️ 前面是高山，換條路走吧！');
      }
    }
  } else if (!blocked && drive.mode === 'auto' && drive.auto) {
    autoStep(dt);
  } else if (drive.tour && !ui.modalOpen) {
    tourStep(dt);
  } else {
    drive.speed += THREE.MathUtils.clamp(-drive.speed, -12 * dt, 12 * dt);
    if (drive.mode === 'free' && !blocked) {
      drive.x += Math.sin(drive.heading) * drive.speed * dt;
      drive.z += Math.cos(drive.heading) * drive.speed * dt;
    }
  }
  car.position.set(drive.x, LAND + (still() ? 0 : Math.abs(Math.sin(game.t * 14)) * 0.03 * Math.min(1, Math.abs(drive.speed) / 3)), drive.z);
  car.rotation.y = drive.heading;
  const body = car.userData.body;
  body.rotation.x = THREE.MathUtils.lerp(body.rotation.x, -drive.speed * 0.006, 0.1);
  for (const w of car.userData.wheels) w.rotation.x += drive.speed * dt / 0.26;
  sound.setEngine(drive.speed);
  if (game.phase === 'play') checkLandmarks();
  if (game.phase === 'play' && game.t - game.lastHud > 0.5) { game.lastHud = game.t; updateCountyLabel(); }
}

function canGo(x, z) {
  if (!world.isDrivable(x, z)) return false;
  for (const L of Object.values(LM)) {
    if (L.def.atSea) continue;
    if (Math.hypot(x - L.def.center.x, z - L.def.center.z) < 2.6) return false;
  }
  return true;
}

function autoStep(dt) {
  const a = drive.auto;
  const L = LM[a.target];
  const maxS = 9;
  if (a.approach) {
    const dx = a.approach.x - drive.x, dz = a.approach.z - drive.z, d = Math.hypot(dx, dz);
    drive.speed = Math.min(maxS * 0.6, drive.speed + 6 * dt);
    turnToward(Math.atan2(dx, dz), dt, 5);
    const step = Math.min(d, drive.speed * dt);
    drive.x += (dx / (d || 1)) * step; drive.z += (dz / (d || 1)) * step;
    if (d < 0.2) { a.approach = null; drive.roadF = a.approach?.f ?? world.nearestRoad(drive.x, drive.z).i; }
    return;
  }
  let remaining = (L.def.roadIdx - drive.roadF) * a.dir;
  if (remaining < -N / 2) remaining += N;
  if (remaining > N / 2) remaining -= N;
  const spacing = world.roadLength / N;
  const distLeft = remaining * spacing;
  const want = distLeft < 6 ? Math.max(1.2, distLeft * 1.4) : maxS;
  drive.speed += THREE.MathUtils.clamp(want - drive.speed, -10 * dt, 6 * dt);
  const adv = (drive.speed * dt) / spacing;
  if (remaining <= adv || distLeft < 0.15) {
    drive.roadF = L.def.roadIdx;
    drive.speed = 0;
    const p = world.roadSamples[L.def.roadIdx];
    drive.x = p.x; drive.z = p.z;
    drive.auto = null;
    refreshHud();
    return;
  }
  drive.roadF = (drive.roadF + adv * a.dir + N) % N;
  const i = Math.floor(drive.roadF), f = drive.roadF - i;
  const p0 = world.roadSamples[i], p1 = world.roadSamples[(i + 1) % N];
  // 靠右行駛
  const n = world.roadNormal(i);
  const off = -0.35 * a.dir;
  drive.x = p0.x + (p1.x - p0.x) * f + n.x * off;
  drive.z = p0.z + (p1.z - p0.z) * f + n.z * off;
  const ahead = world.roadSamples[(i + a.dir * 4 + N) % N];
  turnToward(Math.atan2(ahead.x - p0.x, ahead.z - p0.z), dt, 8);
}

function tourStep(dt) {
  drive.speed += THREE.MathUtils.clamp(7 - drive.speed, -6 * dt, 6 * dt);
  const spacing = world.roadLength / N;
  drive.roadF = (drive.roadF + (drive.speed * dt) / spacing) % N;
  const i = Math.floor(drive.roadF), f = drive.roadF - i;
  const p0 = world.roadSamples[i], p1 = world.roadSamples[(i + 1) % N];
  const n = world.roadNormal(i);
  drive.x = p0.x + (p1.x - p0.x) * f - n.x * 0.35;
  drive.z = p0.z + (p1.z - p0.z) * f - n.z * 0.35;
  const ahead = world.roadSamples[(i + 4) % N];
  turnToward(Math.atan2(ahead.x - p0.x, ahead.z - p0.z), dt, 8);
}

function turnToward(target, dt, rate) {
  let d = target - drive.heading;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  drive.heading += d * Math.min(1, rate * dt);
}

function updateCountyLabel() {
  let best = null, bd = Infinity;
  for (const c of COUNTIES) {
    const [x, z] = toXZ(...c.ll);
    const d = Math.hypot(drive.x - x, drive.z - z);
    if (d < bd) { bd = d; best = c; }
  }
  if (best && $('hud-county').textContent !== best.name) $('hud-county').textContent = best.name;
}

// ---------- 景點觸發 ----------
function checkLandmarks() {
  if (drive.tour || drive.locked || ui.dialogOpen || ui.modalOpen) return;
  let near = null;
  for (const L of Object.values(LM)) {
    const p = L.def.atSea ? L.def.viewPoint : L.def.center;
    const d = Math.hypot(drive.x - p.x, drive.z - p.z);
    if (d < L.def.triggerR) near = L;
  }
  const id = near?.def.id || null;
  if (id !== game.nearLm) {
    game.nearLm = id;
    if (near) arrive(near);
    else {
      $('btn-explore').classList.add('hidden');
      if (cam.mode === 'landmark') { cam.mode = 'follow'; cam.yawOff = 0; cam.pitchOff = 0; cam.zoom = 1; refreshHud(); }
    }
  }
}

async function arrive(L) {
  const id = L.def.id;
  const first = !state.popped.includes(id);
  if (drive.auto?.target === id) { drive.auto = null; }
  const btn = $('btn-explore');
  btn.textContent = state.done.includes(id) ? `🔁 再玩一次：${L.def.name}` : `✨ 進入探索：${L.def.name}`;
  if (id === 'guishan') {
    btn.classList.remove('hidden');
    if (first) {
      game.phase = 'event';
      drive.speed = 0;
      state.popped.push(id);
      persist();
      await ui.say([
        { text: '這裡是宜蘭的頭城海邊，你聽，海浪的聲音好舒服～', npc: 'fisher' },
        { text: '聽說海上有一隻「大烏龜」在游泳，你找得到嗎？按「進入探索」試試看！', npc: 'fisher' },
      ]);
      game.phase = 'play';
    }
    refreshHud();
    return;
  }
  cam.mode = 'landmark'; cam.lmId = id; cam.yawOff = 0; cam.pitchOff = 0; cam.zoom = 1;
  refreshHud();
  if (first) {
    game.phase = 'event';
    drive.speed = 0;
    drive.auto = null;
    state.popped.push(id);
    persist();
    sound.pageFlip();
    setTimeout(() => sound.pop(), 400);
    L.popT = still() ? 98.9 : 0;
    const pops = setInterval(() => sound.paper(), 280);
    await Games.wait(still() ? 300 : 2800);
    clearInterval(pops);
    await ui.say([
      { text: `哇！${L.def.name}從書頁裡跳出來了！`, wave: true },
      { text: L.def.story, npc: L.def.npc },
    ]);
    game.phase = 'play';
  }
  btn.classList.remove('hidden');
}

$('btn-explore').addEventListener('click', () => {
  const id = game.nearLm;
  if (!id) return;
  sound.click();
  $('btn-explore').classList.add('hidden');
  explore(LM[id]);
});

// 景點介紹 → 任務 → 問答 → 獎勵
function explore(L) {
  const def = L.def;
  drive.speed = 0; drive.auto = null;
  ui.openModal((body) => {
    body.append(el('h2', {}, def.name));
    body.append(el('div', { class: 'info-head' }, el('span', { class: 'info-badge' }, `📍 ${def.countyName}`), el('span', { class: 'info-badge' }, `🧭 ${def.where}`)));
    const story = el('div', { class: 'story' }, def.story);
    body.append(story);
    body.append(el('p', { class: 'sub' }, '點一下小知識卡，小月會念給你聽 🔊'));
    const facts = el('div', { class: 'facts' });
    def.facts.forEach((f) => facts.append(el('div', { class: 'fact', onclick: () => sound.speak(f) }, f)));
    body.append(facts);
    body.append(el('div', { class: 'center-actions' },
      el('button', { class: 'big-btn', onclick: () => sound.speak(def.story + def.facts.join('')) }, '🔊 全部念給我聽'),
      el('button', { class: 'big-btn primary', onclick: () => { ui.closeModal(); runGame(L); } }, `🎮 開始任務：${def.gameName}`)));
  }, { onClose: (byUser) => { if (byUser) $('btn-explore').classList.remove('hidden'); } });
}

async function runGame(L) {
  const def = L.def;
  game.phase = 'event';
  if (def.game === 'findisland') { await findIsland(L); }
  else if (def.game === 'balloon') {
    await modalGame(Games.balloonPrep);
    await balloonFlight(L);
  } else {
    const fn = { build101: Games.build101, foodmatch: Games.foodMatch, chickenrice: Games.chickenRice }[def.game];
    await modalGame(fn);
  }
  await modalGame((ctx) => Games.quiz(ctx, def));
  await reward(L);
  game.phase = 'play';
}

function modalGame(fn) {
  return new Promise((resolve) => {
    ui.openModal((body) => {
      fn({ body, sound, ui }).then(() => { ui.closeModal(); resolve(true); });
    }, { closable: false });
  });
}

async function reward(L) {
  const def = L.def;
  const firstTime = !state.done.includes(def.id);
  if (firstTime) {
    state.done.push(def.id);
    state.stamps.push(def.county);
    world.setCountyLit(def.county, true);
  }
  await ui.stampFx(LANDMARK_ICON[def.id], def.countyName, firstTime ? '旅行印章 GET！' : '再次造訪紀念章');
  const newCards = def.cards.filter((c) => !state.cards.includes(c));
  state.cards.push(...newCards);
  persist();
  if (newCards.length) {
    await new Promise((res) => ui.openModal((body) => {
      body.append(el('h2', {}, '🎁 獲得收藏卡！'));
      body.append(el('p', { class: 'sub' }, '已經收進「台灣旅行護照」，隨時可以再打開看喔！'));
      const g = el('div', { class: 'card-grid' });
      newCards.forEach((c, i) => {
        const card = el('div', { class: 'c-card', style: `animation:sheetIn .5s ${i * 0.2}s both` }, el('span', { class: 'e' }, CARDS[c].icon), el('b', {}, CARDS[c].name), el('small', {}, catName(CARDS[c].cat)));
        card.addEventListener('click', () => sound.speak(CARDS[c].name + '。' + CARDS[c].text));
        g.append(card);
      });
      body.append(g);
      body.append(el('div', { class: 'center-actions' }, el('button', { class: 'big-btn primary', onclick: () => ui.closeModal() }, '📔 收進護照')));
      sound.success();
    }, { onClose: res }));
  }
  await checkAchievements();
  refreshHud();
  drawMinimap();
  cam.mode = 'follow'; cam.zoom = 1; cam.yawOff = 0; cam.pitchOff = 0;
  game.nearLm = def.id; // 待在原地不要重複觸發
  const btn = $('btn-explore');
  btn.textContent = `🔁 再玩一次：${def.name}`;
  btn.classList.remove('hidden');
  const n = nextStory();
  if (!firstTime) return;
  if (n) {
    const nd = LM[n].def;
    const dirText = directionWord(def, nd);
    await ui.say([
      { text: `太棒了！${def.countyName}的燈亮起來了！`, wave: true },
      `下一站是${dirText}的「${nd.name}」（${nd.countyName}）。${n === 'luye' ? '我們要繞過屏東，到東部的花東縱谷喔！' : ''}按「▶ 出發！」或自己開過去吧！`,
    ]);
  } else {
    await ui.say([
      { text: `恭喜你，${state.nickname}！你完成了台灣旅行繪本的第一章！`, wave: true },
      '其他縣市的書頁還在製作中，很快就會開放。你可以自由旅行、重玩任務，或在「目的地」裡試試「環島欣賞」喔！',
    ]);
  }
}

const LANDMARK_ICON = { taipei101: '🏙️', hsinchu: '🏮', chiayi: '🍚', luye: '🎈', guishan: '🐢' };
function catName(id) { return CARD_CATS.find((c) => c.id === id)?.name || ''; }
function directionWord(a, b) {
  const dx = b.center.x - a.center.x, dz = b.center.z - a.center.z;
  const ns = dz > 8 ? '南' : dz < -8 ? '北' : '';
  const ew = dx > 8 ? '東' : dx < -8 ? '西' : '';
  return (ew && ns ? ew + ns : ns || ew || '附近') + (ns || ew ? '邊' : '');
}

async function checkAchievements() {
  for (const a of ACHIEVEMENTS) {
    if (state.achievements.includes(a.id) || !a.test(state)) continue;
    state.achievements.push(a.id);
    if (a.reward && !state.decorations.includes(a.reward)) {
      state.decorations.push(a.reward);
      state.decorOn.push(a.reward);
      setCarDecor(car, state.decorOn);
    }
    persist();
    sound.bell();
    ui.toast(`${a.icon} 獲得成就「${a.name}」！${a.reward ? `\n小黃車裝飾：${DECOR[a.reward].icon} ${DECOR[a.reward].name}` : ''}`, 3200);
    await Games.wait(3300);
  }
}

// ---------- 宜蘭：尋找龜山島 ----------
function findIsland(L) {
  return new Promise((resolve) => {
    const vp = L.def.viewPoint;
    const target = Math.atan2(L.def.center.x - vp.x, L.def.center.z - vp.z);
    L.popT = -1;
    hideParts(L.parts);
    cam.mode = 'lookout';
    cam.lookYaw = target + Math.PI * 0.95; // 一開始背對大海
    cam.lookPitch = -0.08;
    car.visible = false;
    refreshHud();
    ui.taskHint('👆 拖曳畫面轉動視角，找找海上像烏龜的島！');
    let hold = 0, hinted = 0, finished = false;
    ui.say({ text: '龜山島在東邊的海上，就是太陽升起的方向喔！拖曳畫面，轉頭看看大海吧！', npc: 'fisher', actions: [{ label: '好！' }] });
    const tick = setInterval(() => {
      let d = cam.lookYaw - target;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      hinted += 0.1;
      if (Math.abs(d) < 0.32) {
        hold += 0.1;
        ui.taskHint('👀 好像看到了什麼⋯再看仔細一點！');
        if (hold > 0.6 && !finished) {
          finished = true;
          clearInterval(tick);
          ui.taskHint(null);
          ui.hideDialog();
          sound.splash();
          L.popT = still() ? 98.9 : 0;
          cam.mode = 'landmark'; cam.lmId = 'guishan'; cam.yawOff = 0; cam.pitchOff = 0; cam.zoom = 1;
          setTimeout(async () => {
            sound.success();
            await ui.say([
              { text: '找到了！海面上浮出一隻大烏龜——龜山島！', wave: true },
              { text: '你看，左邊是長長的龜尾巴，右邊是龜頭，牠好像正在游向太平洋呢！', npc: 'fisher' },
              { text: '附近的海裡還常常有海豚跳出來跟我們打招呼喔！', npc: 'fisher' },
            ]);
            car.visible = true;
            resolve();
          }, still() ? 400 : 2600);
        }
      } else {
        hold = 0;
        if (hinted > 6) {
          hinted = 0;
          ui.taskHint(d > 0 ? '👉 往右邊轉一點（大海在那裡）' : '👈 往左邊轉一點（大海在那裡）');
        }
      }
    }, 100);
  });
}

// ---------- 臺東：熱氣球升空 ----------
async function balloonFlight(L) {
  const b = L.balloons[0];
  b.userData.locked = true;
  const startY = b.position.y;
  cam.mode = 'balloon'; cam.balloon = b;
  car.visible = true;
  const dur = still() ? 0.5 : 5;
  const t0 = performance.now();
  b.userData.flame.visible = true;
  sound.burner();
  await new Promise((res) => {
    const step = () => {
      const p = Math.min(1, (performance.now() - t0) / 1000 / dur);
      b.position.y = startY + 12 * (p * p * (3 - 2 * p));
      if (p < 1) requestAnimationFrame(step); else res();
    };
    step();
  });
  await ui.say([
    { text: '哇～我們飛到天空上了！往前看，這長長的谷地就是「花東縱谷」。', npc: 'pilot' },
    { text: '左手邊高高的是「中央山脈」，右手邊靠海的是「海岸山脈」，縱谷就夾在兩座山脈中間！', npc: 'pilot' },
    { text: '縱谷裡有稻田、河流和小村莊，好像一條綠色的長地毯！', wave: true },
  ]);
  const t1 = performance.now();
  await new Promise((res) => {
    const step = () => {
      const p = Math.min(1, (performance.now() - t1) / 1000 / (still() ? 0.3 : 3));
      b.position.y = startY + 12 * (1 - p * p * (3 - 2 * p));
      if (p < 1) requestAnimationFrame(step); else res();
    };
    step();
  });
  b.userData.flame.visible = false;
  b.userData.locked = false;
  cam.mode = 'landmark'; cam.lmId = 'luye';
}

// ---------- 小地圖 ----------
const mm = $('minimap');
const mmg = mm.getContext('2d');
const MM = (() => {
  const tw = ISLANDS.taiwan;
  const xs = tw.map((p) => p[0]), zs = tw.map((p) => p[1]);
  const minx = Math.min(...xs) - 6, maxx = Math.max(...xs) + 4, minz = Math.min(...zs) - 4, maxz = Math.max(...zs) + 4;
  const sc = Math.min(200 / (maxx - minx), 280 / (maxz - minz));
  return { p: (x, z) => [(x - minx) * sc + (200 - (maxx - minx) * sc) / 2, (z - minz) * sc + (280 - (maxz - minz) * sc) / 2], sc };
})();
function drawMinimap() {
  const g = mmg;
  g.clearRect(0, 0, 200, 280);
  g.fillStyle = '#d6eef7'; g.fillRect(0, 0, 200, 280);
  for (const [k, poly] of Object.entries(ISLANDS)) {
    g.beginPath();
    poly.forEach(([x, z], i) => { const [px, py] = MM.p(x, z); i ? g.lineTo(px, py) : g.moveTo(px, py); });
    g.closePath();
    g.fillStyle = '#b5d985'; g.fill();
    if (k === 'taiwan') { g.strokeStyle = '#7fae55'; g.lineWidth = 2; g.stroke(); }
  }
  g.beginPath();
  world.roadSamples.forEach((p, i) => { if (i % 8) return; const [px, py] = MM.p(p.x, p.z); i ? g.lineTo(px, py) : g.moveTo(px, py); });
  g.closePath(); g.strokeStyle = '#a29a8e'; g.lineWidth = 2; g.stroke();
  const next = drive.auto?.target || nextStory();
  for (const L of Object.values(LM)) {
    const [px, py] = MM.p(L.def.center.x, L.def.center.z);
    const done = state.done.includes(L.def.id);
    g.font = '18px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (L.def.id === next) { g.fillStyle = 'rgba(255,200,60,0.5)'; g.beginPath(); g.arc(px, py, 11 + Math.sin(game.t * 5) * 2, 0, 7); g.fill(); }
    g.fillText(done ? '⭐' : '📍', px, py);
  }
  const [cx, cy] = MM.p(drive.x, drive.z);
  g.save(); g.translate(cx, cy); g.rotate(-drive.heading + Math.PI);
  g.fillStyle = '#ffc93c'; g.strokeStyle = '#4a3626'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(0, -9); g.lineTo(7, 7); g.lineTo(0, 3); g.lineTo(-7, 7); g.closePath(); g.fill(); g.stroke();
  g.restore();
}
mm.addEventListener('click', () => openDestinations());

// ---------- 目的地 ----------
$('btn-map').addEventListener('click', () => { sound.click(); openDestinations(); });
function openDestinations() {
  ui.openModal((body) => {
    body.append(el('h2', {}, '🗺️ 想去哪裡呢？'));
    body.append(el('p', { class: 'sub' }, '選一個地方，小黃車會自動沿著公路開過去！'));
    const list = el('div', { class: 'dest-list' });
    for (const id of STORY) {
      const d = LM[id].def, done = state.done.includes(id);
      list.append(el('button', { class: 'dest' + (done ? ' done' : ''), onclick: () => { ui.closeModal(); startAuto(id); } },
        el('b', {}, `${done ? '⭐' : '📍'} ${d.name}`), `${d.countyName}・${d.region}`, el('br'), el('span', { class: 'tag' }, done ? '已探索・可以重玩' : d.gameName)));
    }
    body.append(list);
    body.append(el('h2', { style: 'margin-top:18px;font-size:20px' }, '🌏 其他縣市（第二章即將開放）'));
    const others = el('div', { class: 'dest-list' });
    const used = new Set(LANDMARKS.map((l) => l.county));
    for (const c of COUNTIES.filter((c) => !used.has(c.id))) {
      others.append(el('button', { class: 'dest', disabled: true }, el('b', {}, `🔒 ${c.name}`), c.hint, el('br'), el('span', { class: 'tag' }, c.region === '離島' ? '需要搭船或搭飛機' : c.region)));
    }
    body.append(others);
    body.append(el('div', { class: 'center-actions' },
      el('button', { class: 'big-btn', onclick: () => { ui.closeModal(); startTour(); } }, '🎬 環島欣賞模式'),
      el('button', { class: 'big-btn', onclick: () => { ui.closeModal(); cam.mode = 'overview'; cam.zoom = 1; cam.yawOff = 0; cam.pitchOff = 0; refreshHud(); } }, '🛰️ 看看全島')));
  });
}

function startTour() {
  drive.tour = true;
  drive.auto = null;
  drive.mode = 'auto';
  const nr = world.nearestRoad(drive.x, drive.z);
  drive.roadF = nr.i;
  cam.mode = 'tour'; cam.zoom = 1; cam.yawOff = 0; cam.pitchOff = 0.1;
  $('drive-panel').classList.add('hidden');
  $('btn-explore').classList.add('hidden');
  const stop = el('button', { class: 'big-btn', style: 'position:absolute;left:50%;transform:translateX(-50%);bottom:calc(16px + env(safe-area-inset-bottom,0px))' }, '⏹ 結束環島欣賞');
  stop.addEventListener('click', () => { drive.tour = false; stop.remove(); $('drive-panel').classList.remove('hidden'); cam.mode = 'follow'; cam.pitchOff = 0; game.nearLm = null; refreshHud(); });
  $('hud').append(stop);
  ui.toast('🎬 放輕鬆，一起欣賞紙雕台灣吧！');
  refreshHud();
}

// ---------- 護照 ----------
$('btn-passport').addEventListener('click', () => { sound.click(); openPassport('stamps'); });
function openPassport(tab) {
  ui.openModal((body) => {
    body.append(el('h2', {}, `📔 ${state.nickname || '小探險家'}的台灣旅行護照`));
    const tabs = el('div', { class: 'tabs' });
    const content = el('div');
    const TABS = [['stamps', '🔴 旅行印章'], ['cards', '🃏 收藏卡'], ['ach', '🏅 成就徽章'], ['garage', '🚕 小黃車車庫'], ['puzzle', '🧩 地理挑戰']];
    const show = (id) => {
      tabs.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.id === id));
      content.innerHTML = '';
      PASSPORT[id](content);
    };
    for (const [id, label] of TABS) { const b = el('button', { 'data-id': id, onclick: () => { sound.paper(); show(id); } }, label); tabs.append(b); }
    body.append(tabs, content);
    show(tab);
  });
}
const PASSPORT = {
  stamps(c) {
    c.append(el('p', { class: 'sub' }, `已蓋 ${state.stamps.length} / 22 個縣市印章`));
    const g = el('div', { class: 'stamp-grid' });
    for (const cty of COUNTIES) {
      const got = state.stamps.includes(cty.id);
      const lm = LANDMARKS.find((l) => l.county === cty.id);
      g.append(el('div', { class: 'stamp-slot' + (got ? ' got' : '') }, el('span', { class: 'e' }, lm ? LANDMARK_ICON[lm.id] : '❔'), cty.name, el('small', {}, got ? lm.name : lm ? '待探索' : '即將開放')));
    }
    c.append(g);
  },
  cards(c) {
    const filter = el('div', { class: 'tabs' });
    const grid = el('div', { class: 'card-grid' });
    const render = (cat) => {
      filter.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.cat === cat));
      grid.innerHTML = '';
      for (const [id, card] of Object.entries(CARDS)) {
        if (cat !== 'all' && card.cat !== cat) continue;
        const got = state.cards.includes(id);
        const e = el('div', { class: 'c-card' + (got ? '' : ' locked') }, el('span', { class: 'e' }, card.icon), el('b', {}, got ? card.name : '？？？'), el('small', {}, catName(card.cat)));
        if (got) e.addEventListener('click', () => cardDetail(c, id));
        grid.append(e);
      }
    };
    filter.append(el('button', { 'data-cat': 'all', onclick: () => render('all') }, `全部 ${state.cards.length}/${Object.keys(CARDS).length}`));
    for (const cat of CARD_CATS) filter.append(el('button', { 'data-cat': cat.id, onclick: () => render(cat.id) }, `${cat.icon} ${cat.name}`));
    c.append(filter, grid);
    render('all');
  },
  ach(c) {
    for (const a of ACHIEVEMENTS) {
      const got = state.achievements.includes(a.id);
      c.append(el('div', { class: 'ach' + (got ? '' : ' locked') }, el('span', { class: 'e' }, a.icon), el('div', {}, el('b', {}, a.name), el('small', {}, a.desc + (a.reward ? `（獎勵：${DECOR[a.reward].icon} ${DECOR[a.reward].name}）` : '')))));
    }
  },
  garage(c) {
    c.append(el('p', { class: 'sub' }, '完成成就可以解鎖小黃車的可愛裝飾，點一下就能裝上或拿下！'));
    const g = el('div', { class: 'decor-grid' });
    for (const [id, d] of Object.entries(DECOR)) {
      const unlocked = state.decorations.includes(id);
      const b = el('button', { class: 'decor-btn' + (state.decorOn.includes(id) ? ' on' : ''), disabled: !unlocked }, el('span', { class: 'e' }, unlocked ? d.icon : '🔒'), d.name);
      b.addEventListener('click', () => {
        const i = state.decorOn.indexOf(id);
        if (i >= 0) state.decorOn.splice(i, 1); else state.decorOn.push(id);
        b.classList.toggle('on', i < 0);
        setCarDecor(car, state.decorOn);
        sound.pop(); persist();
      });
      g.append(b);
    }
    c.append(g);
  },
  puzzle(c) {
    c.append(el('p', { class: 'sub' }, '把縣市名牌放回台灣地圖上正確的位置，複習東南西北！'));
    c.append(el('div', { class: 'center-actions' }, el('button', { class: 'big-btn primary', onclick: async () => {
      ui.closeModal();
      game.phase = 'event';
      await modalGame(Games.geoPuzzle);
      state.puzzleDone = true;
      persist();
      await checkAchievements();
      game.phase = 'play';
    } }, '🧩 開始地理拼圖')));
  },
};
function cardDetail(container, id) {
  const card = CARDS[id];
  container.innerHTML = '';
  container.append(el('div', { class: 'card-detail' }, el('div', { class: 'big' }, card.icon), el('h2', {}, card.name), el('small', {}, catName(card.cat)), el('p', {}, card.text),
    el('div', { class: 'center-actions' }, el('button', { class: 'big-btn', onclick: () => sound.speak(card.name + '。' + card.text) }, '🔊 念給我聽'), el('button', { class: 'big-btn primary', onclick: () => PASSPORT.cards(Object.assign(container, { innerHTML: '' })) }, '↩ 回收藏卡'))));
  sound.speak(card.name + '。' + card.text);
}

// ---------- 設定 ----------
$('btn-settings').addEventListener('click', () => { sound.click(); openSettings(); });
function openSettings() {
  ui.openModal((body) => {
    body.append(el('h2', {}, '⚙️ 設定'));
    const row = (label, key, apply) => {
      const t = el('button', { class: 'toggle' + (state.settings[key] ? ' on' : ''), 'aria-label': label, 'aria-pressed': String(!!state.settings[key]) });
      t.addEventListener('click', () => {
        state.settings[key] = !state.settings[key];
        t.classList.toggle('on', state.settings[key]);
        t.setAttribute('aria-pressed', String(state.settings[key]));
        apply(state.settings[key]);
        persist();
      });
      body.append(el('div', { class: 'setting-row' }, label, t));
    };
    row('🎵 背景音樂', 'music', (v) => sound.setMusic(v));
    row('🔔 音效', 'sfx', (v) => sound.setSfx(v));
    row('🔊 語音朗讀', 'voice', (v) => { sound.voice = v; if (!v) sound.stopSpeak(); });
    row('🐢 減少動畫效果', 'reduceMotion', (v) => document.body.classList.toggle('reduce-motion', v));
    const nameBtn = el('button', { class: 'big-btn small' }, '✏️ 改名字');
    nameBtn.addEventListener('click', async () => {
      ui.closeModal();
      const n = await ui.say({ text: '想換成什麼暱稱呢？', input: { value: state.nickname, placeholder: '探險家暱稱' }, actions: [{ label: '確定' }] });
      if (n) { state.nickname = n.slice(0, 8); persist(); ui.toast(`你好，${state.nickname}！`); }
    });
    body.append(el('div', { class: 'setting-row' }, `🧒 探險家暱稱：${state.nickname || '小探險家'}`, nameBtn));
    const resetBtn = el('button', { class: 'big-btn small danger' }, '🗑️ 重新開始');
    resetBtn.addEventListener('click', () => confirmReset(body));
    body.append(el('div', { class: 'setting-row' }, '重新開始旅行（會清除進度）', resetBtn));
    body.append(el('p', { class: 'sub', style: 'margin-top:14px;font-size:14px' }, '遊戲進度只儲存在這台裝置的瀏覽器裡，不會蒐集任何個人資料。所有音樂、音效與美術皆為原創。'));
  });
}
function confirmReset(body) {
  body.innerHTML = '';
  body.append(el('h2', {}, '⚠️ 真的要重新開始嗎？'));
  body.append(el('p', { class: 'sub' }, '你的印章、收藏卡和成就都會不見喔！請先問問爸爸媽媽。'));
  body.append(el('div', { class: 'center-actions' },
    el('button', { class: 'big-btn primary', onclick: () => ui.closeModal() }, '💛 保留進度'),
    el('button', { class: 'big-btn danger', onclick: () => {
      body.innerHTML = '';
      body.append(el('h2', {}, '最後確認：清除全部進度？'));
      body.append(el('div', { class: 'center-actions' },
        el('button', { class: 'big-btn primary', onclick: () => ui.closeModal() }, '不要，我想保留'),
        el('button', { class: 'big-btn danger', onclick: () => { Save.reset(); location.reload(); } }, '確定清除')));
    } }, '我確定')));
}

// 啟動
boot();

// 測試與除錯用：只在網址加上 ?test 時開啟
if (TEST) window.__ta = { game, drive, state, cam, LM, world, startAuto, placeCarOnRoad, arrive, explore, runGame, refreshHud };
