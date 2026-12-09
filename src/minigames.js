// 互動小遊戲（DOM + SVG）
import { el } from './ui.js';
import { NPCS, ICONS } from './art.js';
import { ISLANDS, toXZ } from './geo.js';

// ---------- 共用 ----------
function frame(body, { title, sub, npc = 'bear' }) {
  body.append(el('h2', {}, title));
  if (sub) body.append(el('p', { class: 'sub' }, sub));
  const area = el('div', { class: 'game-area' });
  const hintText = el('span', {}, '');
  const hint = el('div', { class: 'game-hint' }, el('div', { class: 'mini-bear', html: NPCS[npc].svg }), hintText);
  body.append(area, hint);
  return { area, setHint: (t) => { hintText.textContent = t; } };
}

function sparkle(container, x, y, emoji = '✨') {
  const s = el('div', { class: 'sparkle' }, emoji);
  const r = container.getBoundingClientRect();
  s.style.left = x - r.left - 13 + 'px';
  s.style.top = y - r.top - 13 + 'px';
  container.append(s);
  setTimeout(() => s.remove(), 900);
}

function shake(e) { e.classList.remove('shake'); void e.offsetWidth; e.classList.add('shake'); }

// 拖曳（滑鼠與觸控皆可）；點一下也算一次嘗試
function draggable(source, { onDrop, onTap }) {
  source.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const r = source.getBoundingClientRect();
    const ox = e.clientX - r.left, oy = e.clientY - r.top;
    const ghost = source.cloneNode(true);
    Object.assign(ghost.style, { position: 'fixed', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', margin: 0, zIndex: 100, pointerEvents: 'none' });
    ghost.classList.add('dragging');
    let moved = false;
    const sx = e.clientX, sy = e.clientY;
    const move = (ev) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 6) { moved = true; document.body.append(ghost); source.style.opacity = 0.3; }
      ghost.style.left = ev.clientX - ox + 'px';
      ghost.style.top = ev.clientY - oy + 'px';
    };
    const up = (ev) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      source.style.opacity = '';
      ghost.remove();
      if (!moved) { onTap && onTap(); return; }
      onDrop(ev.clientX, ev.clientY);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  });
}

function inside(elm, x, y, pad = 0) {
  const r = elm.getBoundingClientRect();
  return x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- 1. 景點組裝：台北101 ----------
const P101 = [
  { id: 'base', name: '裙樓', w: 190, h: 34, fact: '最下面是購物中心，叫做「裙樓」。',
    svg: (w, h) => `<rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="6" fill="#c9d6cf" stroke="#4a3626" stroke-width="3"/><path d="M20 ${h / 2} H${w - 20}" stroke="#9fb3aa" stroke-width="3" stroke-dasharray="10 8"/>` },
  { id: 'trunk', name: '塔座', w: 120, h: 50, fact: '塔座上有像古代錢幣的「如意」裝飾，代表好運。',
    svg: (w, h) => `<path d="M10 ${h - 2} L${w - 10} ${h - 2} L${w - 22} 2 L22 2Z" fill="#79b3ad" stroke="#4a3626" stroke-width="3"/><circle cx="${w / 2}" cy="${h / 2}" r="10" fill="none" stroke="#e6b84a" stroke-width="5"/>` },
  { id: 'seg1', name: '第1～4節', w: 110, h: 92, fact: '每一節有 8 層樓，像竹子一樣一節一節往上長。',
    svg: (w, h) => [0, 1, 2, 3].map((i) => { const y = h - (i + 1) * (h / 4); return `<path d="M22 ${y + h / 4 - 1} L${w - 22} ${y + h / 4 - 1} L${w - 6} ${y + 1} L6 ${y + 1}Z" fill="${i % 2 ? '#8cc6bd' : '#79b3ad'}" stroke="#4a3626" stroke-width="3"/>`; }).join('') },
  { id: 'seg2', name: '第5～8節', w: 110, h: 92, fact: '一共有 8 節。8 在華人文化裡是吉祥的數字！',
    svg: (w, h) => [0, 1, 2, 3].map((i) => { const y = h - (i + 1) * (h / 4); return `<path d="M22 ${y + h / 4 - 1} L${w - 22} ${y + h / 4 - 1} L${w - 6} ${y + 1} L6 ${y + 1}Z" fill="${i % 2 ? '#79b3ad' : '#8cc6bd'}" stroke="#4a3626" stroke-width="3"/>`; }).join('') },
  { id: 'top', name: '塔頂與尖塔', w: 60, h: 80, fact: '完成啦！台北101 一共有 101 層樓，高 508 公尺！',
    svg: (w, h) => `<rect x="12" y="${h - 22}" width="${w - 24}" height="20" fill="#8cc6bd" stroke="#4a3626" stroke-width="3"/><rect x="19" y="${h - 38}" width="${w - 38}" height="17" fill="#79b3ad" stroke="#4a3626" stroke-width="3"/><path d="M${w / 2} 2 L${w / 2 + 3} ${h - 38} L${w / 2 - 3} ${h - 38}Z" fill="#d8dfe0" stroke="#4a3626" stroke-width="2.5"/>` },
];
const svgPiece = (p, s = 1) => `<svg width="${p.w * s}" height="${p.h * s}" viewBox="0 0 ${p.w} ${p.h}">${p.svg(p.w, p.h)}</svg>`;

export function build101({ body, sound }) {
  return new Promise((resolve) => {
    const { area, setHint } = frame(body, { title: '🏗️ 景點組裝：蓋出台北101', sub: '把紙片從「最下面」開始，一片一片拖到左邊的工地！', npc: 'guide101' });
    area.style.display = 'flex';
    area.style.minHeight = '400px';
    const s = Math.min(1, (window.innerWidth - 60) / 560);
    const zone = el('div', { style: `flex:0 0 ${Math.round(220 * s)}px;border-right:3px dashed #f0dcae;display:flex;flex-direction:column-reverse;align-items:center;padding:10px 0;background:linear-gradient(#eaf6fb,#fff 80%);position:relative` });
    zone.append(el('div', { style: 'position:absolute;bottom:0;left:0;right:0;height:10px;background:#c9b48f' }));
    zone.append(el('div', { style: 'position:absolute;top:8px;width:100%;text-align:center;font-weight:800;color:#7a644f;font-size:14px' }, '👷 工地'));
    const tray = el('div', { style: 'flex:1;display:flex;flex-wrap:wrap;gap:12px;align-content:center;justify-content:center;padding:12px' });
    area.append(zone, tray);
    let next = 0;
    setHint('台北101 要從最下面開始蓋喔！先找一找最寬的那一片吧。');
    const order = [...P101].sort(() => Math.random() - 0.5);
    for (const p of order) {
      const item = el('div', { class: 'drag-item', style: 'position:relative' }, el('div', { class: 'chip', html: svgPiece(p, s * 0.9) }), el('small', {}, p.name));
      tray.append(item);
      const attempt = (x, y) => {
        if (x !== undefined && !inside(zone, x, y, 20)) return;
        if (P101[next].id !== p.id) {
          sound.oops(); shake(item);
          setHint(next === 0 ? '嗯⋯要先蓋最下面、最寬的「裙樓」喔！' : `還不是這一片！下一片應該接在「${P101[next - 1].name}」上面。`);
          return;
        }
        sound.pop();
        item.remove();
        const placed = el('div', { html: svgPiece(p, s), style: 'margin-bottom:-3px;animation:sheetIn .4s' });
        zone.append(placed);
        const r = placed.getBoundingClientRect();
        sparkle(area, r.left + r.width / 2, r.top + 10, '⭐');
        setHint(p.fact);
        next++;
        if (next === P101.length) { sound.success(); setTimeout(resolve, 1800); }
      };
      draggable(item, { onDrop: attempt, onTap: () => attempt() });
    }
  });
}

// ---------- 2. 美食配對 ----------
function taiwanSVG(w, h, extra = '') {
  const tw = ISLANDS.taiwan;
  const xs = tw.map((p) => p[0]), zs = tw.map((p) => p[1]);
  const minx = Math.min(...xs) - 4, maxx = Math.max(...xs) + 4, minz = Math.min(...zs) - 3, maxz = Math.max(...zs) + 3;
  const sc = Math.min(w / (maxx - minx), h / (maxz - minz));
  const ox = (w - (maxx - minx) * sc) / 2, oz = (h - (maxz - minz) * sc) / 2;
  const proj = (x, z) => [ox + (x - minx) * sc, oz + (z - minz) * sc];
  const d = tw.map(([x, z], i) => (i ? 'L' : 'M') + proj(x, z).map((v) => v.toFixed(1)).join(' ')).join('') + 'Z';
  return { svg: `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><path d="${d}" fill="#acd27b" stroke="#6f9a4a" stroke-width="3" stroke-linejoin="round"/>${extra}</svg>`, proj: (lo, la) => proj(...toXZ(lo, la)) };
}

const FOOD_SPOTS = [
  { id: 'hsinchu', name: '新竹', ll: [120.97, 24.80], dx: -58, dy: -26 },
  { id: 'taichung', name: '臺中', ll: [120.68, 24.15], dx: -62, dy: 0 },
  { id: 'chiayi', name: '嘉義', ll: [120.45, 23.48], dx: -62, dy: 6 },
  { id: 'yilan', name: '宜蘭', ll: [121.75, 24.70], dx: 58, dy: 6 },
];
const FOODS = [
  { id: 'noodle', name: '米粉', to: 'hsinchu', hint: '米粉要靠強風吹乾，風最大的「風城」是哪裡呢？', fact: '答對了！新竹的九降風把米粉吹得又香又Q！' },
  { id: 'meatball', name: '貢丸', to: 'hsinchu', hint: '貢丸和米粉是同一個城市的好朋友喔！', fact: '對！新竹貢丸咬起來好彈牙！' },
  { id: 'bubbletea', name: '珍珠奶茶', to: 'taichung', hint: '臺中是珍珠奶茶的故鄉之一，在臺灣中部喔！', fact: '沒錯！臺中是珍珠奶茶的故鄉之一。' },
  { id: 'scallion', name: '三星蔥', to: 'yilan', hint: '三星蔥來自東北部的蘭陽平原，就在龜山島附近！', fact: '好棒！宜蘭三星鄉的蔥又白又長。' },
  { id: 'chickenrice', name: '雞肉飯', to: 'chiayi', hint: '雞肉飯是嘉義的招牌美食！', fact: '答對了！嘉義雞肉飯，我們等一下就會去吃！' },
];

export function foodMatch({ body, sound }) {
  return new Promise((resolve) => {
    const { area, setHint } = frame(body, { title: '🍜 美食配對：風城小吃大挑戰', sub: '把美食拖到它的家鄉！', npc: 'temple' });
    area.style.display = 'flex';
    area.style.flexWrap = 'wrap';
    area.style.alignItems = 'center';
    area.style.justifyContent = 'center';
    const mh = Math.max(300, Math.min(420, window.innerHeight * 0.5));
    const mw = mh * 0.62;
    const map = taiwanSVG(mw, mh);
    const mapBox = el('div', { style: `position:relative;width:${mw}px;height:${mh}px;margin:10px 70px`, html: map.svg });
    const pins = {};
    for (const sp of FOOD_SPOTS) {
      const [x, y] = map.proj(...sp.ll);
      const lx = x + sp.dx, ly = y + sp.dy;
      const len = Math.hypot(sp.dx, sp.dy), ang = Math.atan2(sp.dy, sp.dx);
      mapBox.append(el('div', { style: `position:absolute;left:${x}px;top:${y - 1.5}px;width:${len}px;height:3px;background:#e5574c;transform-origin:0 50%;transform:rotate(${ang}rad)` }));
      mapBox.append(el('div', { style: `position:absolute;left:${x - 7}px;top:${y - 7}px;width:14px;height:14px;border-radius:50%;background:#e5574c;border:2px solid #fff` }));
      const pin = el('div', { class: 'pin', style: `position:absolute;left:${lx - 36}px;top:${ly - 20}px;width:72px;min-height:40px;border-radius:14px;background:#fff8e0;border:3px dashed #e5574c;font-weight:800;font-size:15px;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:2px;padding:2px;z-index:1` }, sp.name);
      mapBox.append(pin);
      pins[sp.id] = pin;
    }
    const tray = el('div', { style: 'display:flex;flex-wrap:wrap;gap:10px;justify-content:center;max-width:300px;padding:10px' });
    area.append(mapBox, tray);
    setHint('新竹是「風城」！我們來看看各地的好吃美食，牠們的家鄉在哪裡？');
    let left = FOODS.length;
    for (const f of [...FOODS].sort(() => Math.random() - 0.5)) {
      const item = el('div', { class: 'drag-item', style: 'position:relative' }, el('div', { class: 'chip', html: ICONS[f.id].replace('<svg', '<svg width="64" height="64"') }), el('small', {}, f.name));
      tray.append(item);
      draggable(item, {
        onTap: () => setHint(`把「${f.name}」拖到地圖上的城市吧！${f.hint}`),
        onDrop: (x, y) => {
          const hit = Object.entries(pins).find(([, p]) => inside(p, x, y, 26));
          if (!hit) return;
          if (hit[0] !== f.to) { sound.oops(); shake(hit[1]); setHint('再想想看！' + f.hint); return; }
          sound.good();
          item.remove();
          hit[1].style.borderStyle = 'solid';
          hit[1].style.borderColor = '#6fae5a';
          hit[1].append(el('span', { html: ICONS[f.id].replace('<svg', '<svg width="26" height="26"') }));
          sparkle(area, x, y, '🌟');
          setHint(f.fact);
          if (--left === 0) { sound.success(); setTimeout(resolve, 1500); }
        },
      });
    }
  });
}

// ---------- 3. 雞肉飯小廚師 ----------
const RECIPE = [
  { id: 'rice', name: '白飯', hint: '先盛一碗熱騰騰的白飯！', layer: '<path d="M40 128 Q130 40 220 128Z" fill="#fffdf4" stroke="#4a3626" stroke-width="3"/>' },
  { id: 'chicken', name: '火雞肉絲', hint: '飯盛好了，接著鋪上火雞肉絲！', layer: '<g stroke="#c99a68" stroke-width="7" stroke-linecap="round"><path d="M80 104 L118 92"/><path d="M110 110 L150 96"/><path d="M96 86 L140 80"/><path d="M140 108 L176 100"/><path d="M128 76 L160 84"/></g>' },
  { id: 'sauce', name: '雞油醬汁', hint: '雞肉鋪好了，淋上香香的雞油醬汁！', layer: '<path d="M70 112 Q130 70 190 112 Q130 124 70 112Z" fill="#c98a3a" opacity=".55"/>' },
  { id: 'shallot', name: '油蔥酥', hint: '撒上油蔥酥，香味加倍！', layer: '<g fill="#9c5a2a"><circle cx="100" cy="94" r="4"/><circle cx="122" cy="86" r="4"/><circle cx="146" cy="96" r="4"/><circle cx="160" cy="88" r="3"/><circle cx="112" cy="104" r="3"/><circle cx="136" cy="80" r="3"/></g>' },
  { id: 'radish', name: '黃蘿蔔', hint: '最後放一片黃蘿蔔，就完成了！', layer: '<path d="M168 110 A20 20 0 0 1 206 104Z" fill="#ffd84a" stroke="#4a3626" stroke-width="3"/>' },
];
const ICON_OF = { rice: 'rice', chicken: 'chicken', sauce: 'sauce', shallot: 'shallot', radish: 'radish' };

export function chickenRice({ body, sound }) {
  return new Promise((resolve) => {
    const { area, setHint } = frame(body, { title: '🍚 雞肉飯小廚師', sub: '照著順序，把材料拖進碗裡（也可以點一下）', npc: 'auntie' });
    const steps = el('div', { class: 'steps', style: 'margin-top:10px' });
    RECIPE.forEach((r, i) => steps.append(el('span', { class: 'step' + (i === 0 ? ' on' : ''), id: 'st-' + r.id }, `${i + 1}. ${r.name}`)));
    area.append(steps);
    const bowlWrap = el('div', { style: 'display:flex;justify-content:center' });
    const bowl = el('div', { style: 'width:min(300px,70vw)' });
    const layers = el('g');
    const svgNS = 'http://www.w3.org/2000/svg';
    bowl.innerHTML = `<svg viewBox="0 0 260 200" width="100%"><g id="bowl-layers"></g><path d="M30 120 Q130 230 230 120Z" fill="#fff" stroke="#3d6fb5" stroke-width="6"/><path d="M60 150 Q130 190 200 150" fill="none" stroke="#3d6fb5" stroke-width="4"/><rect x="100" y="178" width="60" height="12" rx="5" fill="#fff" stroke="#3d6fb5" stroke-width="4"/><g id="steam" opacity="0"><path d="M100 60 q-10 -15 0 -30 q10 -15 0 -30" stroke="#ccc" stroke-width="5" fill="none"/><path d="M140 60 q-10 -15 0 -30 q10 -15 0 -30" stroke="#ccc" stroke-width="5" fill="none"/></g></svg>`;
    void layers; void svgNS;
    bowlWrap.append(bowl);
    area.append(bowlWrap);
    const tray = el('div', { style: 'display:flex;flex-wrap:wrap;gap:10px;justify-content:center;padding:6px 10px 14px' });
    area.append(tray);
    let next = 0;
    setHint('歡迎光臨！來幫阿姨做一碗嘉義雞肉飯吧！第一步要放什麼呢？');
    for (const r of [...RECIPE].sort(() => Math.random() - 0.5)) {
      const item = el('div', { class: 'drag-item', style: 'position:relative' }, el('div', { class: 'chip', html: ICONS[ICON_OF[r.id]].replace('<svg', '<svg width="62" height="62"') }), el('small', {}, r.name));
      tray.append(item);
      const attempt = (x, y) => {
        if (x !== undefined && !inside(bowl, x, y, 30)) return;
        if (RECIPE[next].id !== r.id) { sound.oops(); shake(item); setHint('哎呀，順序不對喔！' + RECIPE[next].hint); return; }
        sound.pop();
        item.remove();
        bowl.querySelector('#bowl-layers').insertAdjacentHTML('beforeend', r.layer);
        body.querySelector('#st-' + r.id).className = 'step ok';
        next++;
        if (next < RECIPE.length) { body.querySelector('#st-' + RECIPE[next].id).className = 'step on'; setHint('做得好！' + RECIPE[next].hint); }
        const br = bowl.getBoundingClientRect();
        sparkle(area, br.left + br.width / 2, br.top + br.height / 3, '😋');
        if (next === RECIPE.length) {
          bowl.querySelector('#steam').setAttribute('opacity', '1');
          setHint('香噴噴的嘉義雞肉飯完成啦！你真是小廚師！');
          sound.success();
          setTimeout(resolve, 1800);
        }
      };
      draggable(item, { onDrop: attempt, onTap: () => attempt() });
    }
  });
}

// ---------- 4. 熱氣球準備 ----------
export function balloonPrep({ body, sound }) {
  return new Promise((resolve) => {
    const { area, setHint } = frame(body, { title: '🎈 熱氣球升空準備', sub: '跟著機長的步驟，讓熱氣球飛上天！', npc: 'pilot' });
    const steps = el('div', { class: 'steps', style: 'margin-top:10px' },
      el('span', { class: 'step on', id: 'b1' }, '1. 拉開氣球布'), el('span', { class: 'step', id: 'b2' }, '2. 吹進冷空氣'), el('span', { class: 'step', id: 'b3' }, '3. 加熱升空'));
    area.append(steps);
    const scene = el('div', { style: 'display:flex;justify-content:center' });
    scene.innerHTML = `<svg viewBox="0 0 400 260" width="min(440px,90%)" id="bscene" style="touch-action:none">
      <rect x="0" y="0" width="400" height="260" fill="#eaf6fb"/>
      <path d="M0 200 Q100 170 200 195 T400 185 L400 260 L0 260Z" fill="#a9d07a"/>
      <g id="env" transform="translate(200 200)">
        <g id="envShape"><ellipse cx="0" cy="0" rx="40" ry="10" fill="#ff7a6b" stroke="#4a3626" stroke-width="3"/></g>
      </g>
      <g id="basket" transform="translate(200 205)"><rect x="-16" y="-10" width="32" height="22" rx="3" fill="#a0723f" stroke="#4a3626" stroke-width="3"/></g>
      <g id="fire" opacity="0" transform="translate(200 180)"><path d="M0 0 q-10 -14 0 -30 q10 16 0 30z" fill="#ffb300"/></g>
    </svg>`;
    area.append(scene);
    const ctrl = el('div', { class: 'center-actions', style: 'margin:6px 0 14px' });
    const meter = el('div', { class: 'meter hidden' }, el('div'));
    area.append(meter, ctrl);
    const env = scene.querySelector('#envShape');
    const envG = scene.querySelector('#env');
    const basket = scene.querySelector('#basket');
    const fire = scene.querySelector('#fire');
    const stripes = (rx, ry, cy) => {
      const cols = ['#ff7a6b', '#ffd34d'];
      let s = '';
      for (let i = 0; i < 6; i++) {
        const x0 = -rx + (i * 2 * rx) / 6, x1 = -rx + ((i + 1) * 2 * rx) / 6;
        s += `<path d="M${x0} ${cy} L${x1} ${cy} L${x1 * 0.3} ${cy - ry * 2} L${x0 * 0.3} ${cy - ry * 2}Z" fill="${cols[i % 2]}"/>`;
      }
      return s;
    };
    const drawEnv = (p) => {
      // p: 0..1 充氣程度
      const rx = 40 + p * 30, ry = 10 + p * 55;
      env.innerHTML = `<clipPath id="cl"><ellipse cx="0" cy="${-ry + 8}" rx="${rx}" ry="${ry}"/></clipPath><g clip-path="url(#cl)">${stripes(rx, ry, 10)}</g><ellipse cx="0" cy="${-ry + 8}" rx="${rx}" ry="${ry}" fill="none" stroke="#4a3626" stroke-width="3"/>`;
    };
    let stage = 1, taps = 0;
    setHint('首先，把平放在草地上的氣球布拉開。點三下氣球布！');
    const tapEnv = () => {
      if (stage !== 1) return;
      taps++;
      sound.paper();
      env.innerHTML = `<ellipse cx="0" cy="0" rx="${40 + taps * 22}" ry="${10 + taps * 2}" fill="#ff7a6b" stroke="#4a3626" stroke-width="3"/>`;
      if (taps >= 3) {
        stage = 2;
        body.querySelector('#b1').className = 'step ok';
        body.querySelector('#b2').className = 'step on';
        setHint('很好！現在按住「吹冷風」的大風扇，把空氣吹進氣球裡！');
        holdStep('🌀 按住吹冷風', 2.2, (p) => drawEnv(p * 0.75), () => {
          stage = 3;
          body.querySelector('#b2').className = 'step ok';
          body.querySelector('#b3').className = 'step on';
          setHint('氣球鼓起來了！按住「燃燒器」加熱，熱空氣比冷空氣輕喔！');
          holdStep('🔥 按住燃燒器', 2.6, (p) => {
            drawEnv(0.75 + p * 0.25);
            fire.setAttribute('opacity', p > 0 ? 1 : 0);
            const lift = Math.max(0, p - 0.5) * 2 * 60;
            envG.setAttribute('transform', `translate(200 ${200 - lift})`);
            basket.setAttribute('transform', `translate(200 ${205 - lift})`);
            fire.setAttribute('transform', `translate(200 ${180 - lift})`);
          }, () => {
            body.querySelector('#b3').className = 'step ok';
            setHint('起飛囉！抓緊籃子，我們飛上天空看看花東縱谷！');
            sound.success();
            setTimeout(resolve, 1500);
          }, true);
        });
      }
    };
    scene.querySelector('#bscene').addEventListener('pointerdown', tapEnv);
    function holdStep(label, secs, onProgress, onDone, burner = false) {
      ctrl.innerHTML = '';
      meter.classList.remove('hidden');
      const bar = meter.firstChild;
      const btn = el('button', { class: 'hold-btn' }, label);
      ctrl.append(btn);
      let p = 0, holding = false, last = 0, raf = 0, noiseT = 0;
      const loop = (t) => {
        const dt = last ? (t - last) / 1000 : 0; last = t;
        if (holding) {
          p = Math.min(1, p + dt / secs);
          noiseT -= dt;
          if (noiseT <= 0) { burner ? sound.burner() : sound.whoosh(); noiseT = burner ? 0.5 : 0.8; }
        }
        bar.style.width = p * 100 + '%';
        onProgress(p);
        if (p >= 1) { ctrl.innerHTML = ''; meter.classList.add('hidden'); fire.setAttribute('opacity', 0.8); onDone(); return; }
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
      const on = (e) => { e.preventDefault(); holding = true; btn.classList.add('on'); };
      const off = () => { holding = false; btn.classList.remove('on'); };
      btn.addEventListener('pointerdown', on);
      btn.addEventListener('pointerup', off);
      btn.addEventListener('pointerleave', off);
      btn.addEventListener('pointercancel', off);
      btn.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); holding = true; } });
      btn.addEventListener('keyup', off);
      void raf;
    }
  });
}

// ---------- 趣味問答 ----------
export function quiz({ body, sound }, def) {
  return new Promise((resolve) => {
    body.append(el('h2', {}, '❓ 趣味問答'));
    body.append(el('p', { class: 'sub' }, '想一想，選出正確的圖片！答錯也沒關係～'));
    body.append(el('div', { class: 'quiz-q' }, def.quiz.q));
    const opts = el('div', { class: 'quiz-opts' });
    const hint = el('div', { class: 'game-hint', style: 'margin-top:14px' }, el('div', { class: 'mini-bear', html: NPCS.bear.svg }), el('span', {}, '慢慢想，小月相信你！'));
    def.quiz.options.forEach(([label, emo], i) => {
      const b = el('button', { class: 'quiz-opt' }, el('span', { class: 'e' }, emo), label);
      b.addEventListener('click', () => {
        if (i === def.quiz.answer) {
          b.classList.add('right'); sound.success();
          hint.lastChild.textContent = '答對了！你好厲害！🎉';
          opts.querySelectorAll('button').forEach((x) => (x.disabled = true));
          const r = b.getBoundingClientRect();
          sparkle(body, r.left + r.width / 2, r.top, '🎉');
          setTimeout(resolve, 1300);
        } else {
          b.classList.add('wrong'); b.disabled = true; sound.oops();
          hint.lastChild.textContent = '差一點點！' + def.quiz.hint;
        }
      });
      opts.append(b);
    });
    body.append(opts, hint);
  });
}

// ---------- 地理拼圖 ----------
const PUZZLE = [
  { name: '臺北市', ll: [121.55, 25.05] }, { name: '新竹市', ll: [120.97, 24.80] },
  { name: '臺中市', ll: [120.68, 24.15] }, { name: '嘉義市', ll: [120.45, 23.48] },
  { name: '高雄市', ll: [120.31, 22.63] }, { name: '臺東縣', ll: [121.14, 22.76] },
  { name: '花蓮縣', ll: [121.60, 23.98] }, { name: '宜蘭縣', ll: [121.75, 24.72] },
];
export function geoPuzzle({ body, sound }) {
  return new Promise((resolve) => {
    const { area, setHint } = frame(body, { title: '🧩 台灣地理拼圖', sub: '把縣市名牌拖到地圖上正確的圓點！' });
    area.style.display = 'flex'; area.style.flexWrap = 'wrap'; area.style.alignItems = 'center'; area.style.justifyContent = 'center';
    const mh = Math.min(420, window.innerHeight * 0.5), mw = mh * 0.62;
    const map = taiwanSVG(mw, mh);
    const box = el('div', { style: `position:relative;width:${mw}px;height:${mh}px;margin:10px`, html: map.svg });
    const dots = PUZZLE.map((p) => {
      const [x, y] = map.proj(...p.ll);
      const d = el('div', { style: `position:absolute;left:${x - 13}px;top:${y - 13}px;width:26px;height:26px;border-radius:50%;background:#fff;border:4px solid #e5574c;box-shadow:0 2px 0 #c0504d` });
      box.append(d);
      return { ...p, d, x, y };
    });
    const tray = el('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;justify-content:center;max-width:280px;padding:10px' });
    area.append(box, tray);
    setHint('想一想：臺北在最北邊，臺東在東南邊，嘉義在西南邊⋯');
    let left = PUZZLE.length;
    for (const p of [...dots].sort(() => Math.random() - 0.5)) {
      const tag = el('div', { class: 'drag-item', style: 'position:relative' }, el('div', { class: 'chip', style: 'padding:6px 12px;font-weight:800;font-size:17px' }, p.name));
      tray.append(tag);
      draggable(tag, {
        onTap: () => setHint(`「${p.name}」在哪裡呢？把名牌拖到地圖的圓點上。`),
        onDrop: (x, y) => {
          const near = dots.filter((d) => !d.done).map((d) => { const r = d.d.getBoundingClientRect(); return { d, dist: Math.hypot(r.left + 13 - x, r.top + 13 - y) }; }).sort((a, b) => a.dist - b.dist)[0];
          if (!near || near.dist > 46) return;
          if (near.d !== p) {
            sound.oops(); shake(near.d.d);
            const dir = (a, b) => { const out = []; if (b.y < a.y - 15) out.push('北'); if (b.y > a.y + 15) out.push('南'); if (b.x > a.x + 12) out.push('東'); if (b.x < a.x - 12) out.push('西'); return out.join(''); };
            setHint(`不是這裡喔！${p.name}在這個點的「${dir(near.d, p) || '旁邊'}」邊。`);
            return;
          }
          sound.good(); p.done = true; tag.remove();
          p.d.style.background = '#6fae5a'; p.d.style.borderColor = '#fff';
          const lab = el('div', { style: `position:absolute;left:${p.x + 12}px;top:${p.y - 12}px;font-weight:800;font-size:13px;background:#fff;border-radius:8px;padding:1px 5px;white-space:nowrap` }, p.name);
          box.append(lab);
          sparkle(area, x, y, '⭐');
          setHint(`答對了！這裡是${p.name}！`);
          if (--left === 0) { sound.success(); setHint('全部拼好了！你是台灣地理王！'); setTimeout(resolve, 1600); }
        },
      });
    }
  });
}

export { wait };
