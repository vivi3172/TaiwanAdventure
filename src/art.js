// 原創角色插畫（SVG），同時用於對話框與 3D 紙板立牌

export function bearSVG({ wave = false } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 240">
  <g stroke="#2b2220" stroke-width="4" stroke-linejoin="round">
    <ellipse cx="100" cy="232" rx="58" ry="7" fill="rgba(0,0,0,.15)" stroke="none"/>
    <!-- 身體 -->
    <path d="M52 150 Q50 226 74 228 L126 228 Q150 226 148 150 Z" fill="#2f2a2a"/>
    <!-- 胸前月牙 V 字 -->
    <path d="M70 160 Q100 196 130 160 Q122 172 100 180 Q78 172 70 160 Z" fill="#fff7e3"/>
    <!-- 手 -->
    <path d="M54 160 Q34 182 44 200 Q54 206 62 192" fill="#2f2a2a"/>
    ${wave
      ? '<path d="M146 158 Q172 128 160 108 Q150 102 144 116 L140 150" fill="#2f2a2a"/>'
      : '<path d="M146 160 Q166 182 156 200 Q146 206 138 192" fill="#2f2a2a"/>'}
    <!-- 腳 -->
    <ellipse cx="80" cy="226" rx="18" ry="9" fill="#3a3333"/>
    <ellipse cx="120" cy="226" rx="18" ry="9" fill="#3a3333"/>
    <!-- 耳朵 -->
    <circle cx="52" cy="62" r="20" fill="#2f2a2a"/><circle cx="52" cy="62" r="9" fill="#5b4a46" stroke="none"/>
    <circle cx="148" cy="62" r="20" fill="#2f2a2a"/><circle cx="148" cy="62" r="9" fill="#5b4a46" stroke="none"/>
    <!-- 頭 -->
    <ellipse cx="100" cy="100" rx="58" ry="52" fill="#2f2a2a"/>
    <!-- 口鼻 -->
    <ellipse cx="100" cy="120" rx="27" ry="20" fill="#d9b48a"/>
    <ellipse cx="100" cy="110" rx="9" ry="6" fill="#2b2220"/>
    <path d="M92 124 Q100 132 108 124" fill="none" stroke-width="3.5"/>
  </g>
  <!-- 眼睛 -->
  <circle cx="78" cy="94" r="6.5" fill="#fff"/><circle cx="79" cy="95" r="4" fill="#111"/>
  <circle cx="122" cy="94" r="6.5" fill="#fff"/><circle cx="121" cy="95" r="4" fill="#111"/>
  <circle cx="68" cy="114" r="7" fill="#f28b82" opacity=".55"/><circle cx="132" cy="114" r="7" fill="#f28b82" opacity=".55"/>
  <!-- 探險帽 -->
  <g stroke="#2b2220" stroke-width="4" stroke-linejoin="round">
    <path d="M48 62 Q100 44 152 62 Q148 70 100 66 Q52 70 48 62 Z" fill="#8fbf6a"/>
    <path d="M66 60 Q68 26 100 24 Q132 26 134 60 Z" fill="#a5d27c"/>
    <path d="M68 52 Q100 46 132 52 L133 60 Q100 54 67 60 Z" fill="#e8a94f"/>
  </g>
  <!-- 圍巾 -->
  <path d="M60 146 Q100 160 140 146 L138 156 Q100 170 62 156 Z" fill="#e5574c" stroke="#2b2220" stroke-width="4"/>
  <path d="M122 154 L132 182 L118 180 Z" fill="#e5574c" stroke="#2b2220" stroke-width="4" stroke-linejoin="round"/>
</svg>`;
}

const HATS = {
  cap: (c) => `<path d="M58 66 Q100 26 142 66 Z" fill="${c}" stroke="#2b2220" stroke-width="4"/><path d="M130 64 Q160 62 166 70 Q140 74 128 70Z" fill="${c}" stroke="#2b2220" stroke-width="4"/>`,
  bamboo: (c) => `<path d="M30 70 L100 20 L170 70 Q100 80 30 70Z" fill="${c}" stroke="#2b2220" stroke-width="4" stroke-linejoin="round"/><path d="M60 58 L140 58 M78 44 L122 44" stroke="#9b7a3c" stroke-width="3"/>`,
  scarf: (c) => `<path d="M52 80 Q54 34 100 32 Q146 34 148 80 Q130 56 100 56 Q70 56 52 80Z" fill="${c}" stroke="#2b2220" stroke-width="4"/><circle cx="66" cy="50" r="5" fill="#fff"/><circle cx="96" cy="40" r="5" fill="#fff"/><circle cx="128" cy="48" r="5" fill="#fff"/>`,
  goggles: (c) => `<path d="M54 74 Q56 32 100 30 Q144 32 146 74 Q100 60 54 74Z" fill="${c}" stroke="#2b2220" stroke-width="4"/><circle cx="80" cy="56" r="11" fill="#9fd4ee" stroke="#2b2220" stroke-width="4"/><circle cx="120" cy="56" r="11" fill="#9fd4ee" stroke="#2b2220" stroke-width="4"/>`,
  elder: () => `<path d="M58 78 Q60 40 100 38 Q140 40 142 78 Q128 60 100 62 Q72 60 58 78Z" fill="#e8e4dc" stroke="#2b2220" stroke-width="4"/>`,
};

// 通用小人物：在地 NPC
export function personSVG({ skin = '#f6d2b0', hat = 'cap', hatColor = '#4f8fc0', shirt = '#6aa8d8', apron = null, glasses = false, beard = false } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 240">
  <ellipse cx="100" cy="232" rx="50" ry="7" fill="rgba(0,0,0,.15)"/>
  <g stroke="#2b2220" stroke-width="4" stroke-linejoin="round">
    <path d="M58 150 Q54 226 76 228 L124 228 Q146 226 142 150 Q100 136 58 150Z" fill="${shirt}"/>
    ${apron ? `<path d="M74 160 L126 160 L130 224 L70 224Z" fill="${apron}"/>` : ''}
    <path d="M58 158 Q40 184 50 200 Q60 204 66 192" fill="${shirt}"/>
    <path d="M142 158 Q160 184 150 200 Q140 204 134 192" fill="${shirt}"/>
    <circle cx="100" cy="98" r="50" fill="${skin}"/>
    <circle cx="51" cy="102" r="10" fill="${skin}"/><circle cx="149" cy="102" r="10" fill="${skin}"/>
  </g>
  ${glasses ? '<g fill="none" stroke="#2b2220" stroke-width="3.5"><circle cx="80" cy="98" r="13"/><circle cx="120" cy="98" r="13"/><path d="M93 98 L107 98"/></g>' : ''}
  <circle cx="80" cy="98" r="5" fill="#2b2220"/><circle cx="120" cy="98" r="5" fill="#2b2220"/>
  <circle cx="68" cy="116" r="8" fill="#f28b82" opacity=".5"/><circle cx="132" cy="116" r="8" fill="#f28b82" opacity=".5"/>
  ${beard ? '<path d="M74 122 Q100 152 126 122 Q100 134 74 122Z" fill="#eee" stroke="#2b2220" stroke-width="3"/>' : ''}
  <path d="M86 120 Q100 132 114 120" fill="none" stroke="#2b2220" stroke-width="4" stroke-linecap="round"/>
  ${HATS[hat] ? HATS[hat](hatColor) : ''}
</svg>`;
}

export const NPCS = {
  bear: { name: '黑熊嚮導 小月', svg: bearSVG(), svgWave: bearSVG({ wave: true }) },
  guide101: { name: '大樓導覽員 小安', svg: personSVG({ hat: 'cap', hatColor: '#2f6f8f', shirt: '#7fb7b0' }) },
  temple: { name: '廟公爺爺', svg: personSVG({ hat: 'elder', shirt: '#b5523b', glasses: true, beard: true, skin: '#f1c9a5' }) },
  auntie: { name: '雞肉飯阿姨', svg: personSVG({ hat: 'scarf', hatColor: '#e5574c', shirt: '#f2b134', apron: '#ffffff', skin: '#f3c9a0' }) },
  pilot: { name: '熱氣球機長 阿凱', svg: personSVG({ hat: 'goggles', hatColor: '#8b5e3c', shirt: '#e5574c', skin: '#e9b98f' }) },
  fisher: { name: '漁夫伯伯', svg: personSVG({ hat: 'bamboo', hatColor: '#e8c77a', shirt: '#4f8fc0', skin: '#dfae84' }) },
};

export function svgToImage(svg) {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => res(img);
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
}

// 小圖示（美食、物品）用 SVG
export const ICONS = {
  rice: `<svg viewBox="0 0 100 100"><path d="M10 50 Q50 110 90 50Z" fill="#fff" stroke="#3d6fb5" stroke-width="5"/><path d="M14 50 Q50 18 86 50Z" fill="#fffdf6" stroke="#2b2220" stroke-width="3"/><circle cx="34" cy="42" r="3" fill="#e8e2d2"/><circle cx="56" cy="36" r="3" fill="#e8e2d2"/><circle cx="66" cy="44" r="3" fill="#e8e2d2"/></svg>`,
  chicken: `<svg viewBox="0 0 100 100"><g stroke="#b5875a" stroke-width="7" stroke-linecap="round"><path d="M20 40 L46 30"/><path d="M30 58 L64 46"/><path d="M50 30 L80 40"/><path d="M40 70 L76 62"/><path d="M18 62 L36 76"/></g></svg>`,
  sauce: `<svg viewBox="0 0 100 100"><path d="M36 18 L64 18 L60 34 Q82 46 78 80 Q50 94 22 80 Q18 46 40 34Z" fill="#c98a3a" stroke="#2b2220" stroke-width="4"/><path d="M30 60 Q50 70 70 60" stroke="#f2c46d" stroke-width="5" fill="none"/></svg>`,
  shallot: `<svg viewBox="0 0 100 100"><g fill="#a0612e" stroke="#2b2220" stroke-width="2"><circle cx="30" cy="40" r="7"/><circle cx="52" cy="32" r="6"/><circle cx="68" cy="50" r="8"/><circle cx="40" cy="62" r="6"/><circle cx="60" cy="72" r="7"/></g></svg>`,
  radish: `<svg viewBox="0 0 100 100"><path d="M14 64 A36 36 0 0 1 86 64Z" fill="#ffd84a" stroke="#2b2220" stroke-width="4"/><path d="M26 64 A24 24 0 0 1 74 64" fill="none" stroke="#f5b82e" stroke-width="4"/></svg>`,
  noodle: `<svg viewBox="0 0 100 100"><path d="M10 52 Q50 100 90 52Z" fill="#fff" stroke="#c0504d" stroke-width="5"/><g stroke="#f3e7c9" stroke-width="3" fill="none"><path d="M20 50 Q40 30 60 48 T84 46"/><path d="M18 44 Q36 24 58 42 T86 40"/></g><path d="M14 50 L86 50" stroke="#2b2220" stroke-width="3"/></svg>`,
  meatball: `<svg viewBox="0 0 100 100"><path d="M10 52 Q50 100 90 52Z" fill="#fff" stroke="#3d6fb5" stroke-width="5"/><circle cx="36" cy="44" r="13" fill="#c9a57c" stroke="#2b2220" stroke-width="3"/><circle cx="62" cy="40" r="13" fill="#c9a57c" stroke="#2b2220" stroke-width="3"/><path d="M20 48 Q50 58 80 48" stroke="#8fbf6a" stroke-width="4"/></svg>`,
  bubbletea: `<svg viewBox="0 0 100 100"><path d="M26 26 L74 26 L66 92 L34 92Z" fill="#e9c9a1" stroke="#2b2220" stroke-width="4"/><path d="M24 22 L76 22" stroke="#2b2220" stroke-width="5"/><path d="M56 4 L52 70" stroke="#e5574c" stroke-width="6"/><g fill="#3b2a24"><circle cx="40" cy="82" r="5"/><circle cx="52" cy="84" r="5"/><circle cx="60" cy="78" r="5"/><circle cx="46" cy="74" r="5"/></g></svg>`,
  scallion: `<svg viewBox="0 0 100 100"><g stroke="#2b2220" stroke-width="3"><path d="M44 92 L40 30 Q38 10 30 6 L46 26" fill="#7fc25a"/><path d="M56 92 L60 30 Q62 10 72 6 L56 26" fill="#8fd16a"/><rect x="38" y="60" width="24" height="34" rx="8" fill="#fbfbf0"/></g></svg>`,
  chickenrice: `<svg viewBox="0 0 100 100"><path d="M8 48 Q50 104 92 48Z" fill="#fff" stroke="#3d6fb5" stroke-width="5"/><path d="M14 48 Q50 16 86 48Z" fill="#fffdf6" stroke="#2b2220" stroke-width="3"/><g stroke="#c99a68" stroke-width="5" stroke-linecap="round"><path d="M30 38 L48 32"/><path d="M44 42 L66 34"/><path d="M36 30 L58 26"/></g><path d="M62 44 A10 10 0 0 1 80 44Z" fill="#ffd84a"/></svg>`,
};
