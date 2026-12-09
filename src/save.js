// 遊戲進度保存（只存在本機瀏覽器，不需要帳號或個人資料）
const KEY = 'taiwan-adventure-save-v1';

export function defaultState() {
  return {
    v: 1,
    nickname: '',
    introSeen: false,
    tutorialDone: false,
    car: null,              // { x, z, heading }
    popped: [],             // 已展開的景點
    done: [],               // 已完成的景點
    cards: ['cardBear', 'cardCar'],
    stamps: [],
    achievements: [],
    decorations: [],        // 已解鎖
    decorOn: [],            // 正在使用
    puzzleDone: false,
    settings: { music: true, sfx: true, voice: true, reduceMotion: false, drive: 'auto' },
  };
}

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultState();
    const s = JSON.parse(raw);
    const d = defaultState();
    return { ...d, ...s, settings: { ...d.settings, ...(s.settings || {}) } };
  } catch {
    return defaultState();
  }
}

export function save(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* 私密模式等情況忽略 */ }
}

export function reset() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}
