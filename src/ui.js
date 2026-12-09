// 介面小工具：對話框、彈窗、提示
import { NPCS } from './art.js';

const $ = (id) => document.getElementById(id);
export { $ };

export class UI {
  constructor(sound) {
    this.sound = sound;
    this.dlg = $('dialog');
    this.modal = $('modal');
    this.modalBody = $('modal-body');
    this.onModalClose = null;
    $('modal-close').addEventListener('click', () => { this.sound.click(); this.closeModal(true); });
    $('dlg-speak').addEventListener('click', () => this.sound.speak(this.lastText || ''));
  }

  // 依序顯示多句對話；每句可以是字串或 { text, npc, actions, input }
  say(lines, npc = 'bear') {
    const list = Array.isArray(lines) ? lines : [lines];
    return new Promise((resolve) => {
      let i = 0;
      const next = (result) => {
        if (i >= list.length) { this.hideDialog(); resolve(result); return; }
        let item = list[i++];
        if (typeof item === 'string') item = { text: item };
        this.showLine(item, npc, next);
      };
      next();
    });
  }

  showLine(item, defaultNpc, next) {
    const npc = NPCS[item.npc || defaultNpc] || NPCS.bear;
    this.dlg.classList.remove('hidden');
    // 重新觸發動畫
    this.dlg.style.animation = 'none'; void this.dlg.offsetWidth; this.dlg.style.animation = '';
    $('dlg-avatar').innerHTML = item.wave && npc.svgWave ? npc.svgWave : npc.svg;
    $('dlg-name').textContent = npc.name;
    const textEl = $('dlg-text');
    textEl.innerHTML = '';
    textEl.append(document.createTextNode(item.text));
    this.lastText = item.text;
    this.sound.speak(item.text);
    const act = $('dlg-actions');
    act.innerHTML = '';
    let input = null;
    if (item.input) {
      input = document.createElement('input');
      input.className = 'dlg-input';
      input.maxLength = 8;
      input.placeholder = item.input.placeholder || '';
      input.value = item.input.value || '';
      input.setAttribute('aria-label', item.input.placeholder || '輸入');
      textEl.append(input);
      setTimeout(() => input.focus(), 50);
      input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') act.querySelector('button')?.click(); });
    }
    const actions = item.actions || [{ label: '下一句 ▶', value: true }];
    for (const a of actions) {
      const b = document.createElement('button');
      b.textContent = a.label;
      if (a.alt) b.className = 'alt';
      b.addEventListener('click', () => {
        this.sound.click();
        if (input) { next(input.value.trim()); return; }
        next(a.value);
      });
      act.append(b);
    }
  }

  hideDialog() { this.dlg.classList.add('hidden'); this.sound.stopSpeak(); }
  get dialogOpen() { return !this.dlg.classList.contains('hidden'); }

  openModal(build, { onClose, closable = true } = {}) {
    this.modal.classList.remove('hidden');
    this.modalBody.innerHTML = '';
    $('modal-close').classList.toggle('hidden', !closable);
    this.onModalClose = onClose || null;
    build(this.modalBody);
    this.modal.querySelector('.modal-sheet').scrollTop = 0;
    this.sound.paper();
  }
  closeModal(byUser = false) {
    if (this.modal.classList.contains('hidden')) return;
    this.modal.classList.add('hidden');
    this.modalBody.innerHTML = '';
    this.sound.stopSpeak();
    const cb = this.onModalClose;
    this.onModalClose = null;
    if (cb) cb(byUser);
  }
  get modalOpen() { return !this.modal.classList.contains('hidden'); }

  toast(text, ms = 2200) {
    const t = $('toast');
    t.textContent = text;
    t.classList.remove('hidden');
    t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
    clearTimeout(this.toastT);
    this.toastT = setTimeout(() => t.classList.add('hidden'), ms);
  }

  stampFx(icon, title, sub) {
    return new Promise((res) => {
      const el = $('stamp-fx');
      el.innerHTML = `<div class="stamp"><span class="e">${icon}</span>${title}<small>${sub}</small></div>`;
      el.classList.remove('hidden');
      setTimeout(() => this.sound.stamp(), 300);
      setTimeout(() => { el.classList.add('hidden'); res(); }, 1900);
    });
  }

  taskHint(text) {
    const el = $('task-hint');
    if (!text) { el.classList.add('hidden'); return; }
    el.textContent = text;
    el.classList.remove('hidden');
  }
}

export function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const c of children) if (c != null) e.append(c);
  return e;
}
