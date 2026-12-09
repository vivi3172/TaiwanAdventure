// 全部以 Web Audio 即時合成的原創音樂與音效（不使用外部音檔）
export class Sound {
  constructor() {
    this.ctx = null;
    this.music = true;
    this.sfx = true;
    this.voice = true;
    this.engine = null;
    this.musicTimer = null;
  }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = 0.8; this.master.connect(this.ctx.destination);
    this.sfxBus = this.ctx.createGain(); this.sfxBus.gain.value = this.sfx ? 1 : 0; this.sfxBus.connect(this.master);
    this.musicBus = this.ctx.createGain(); this.musicBus.gain.value = this.music ? 0.32 : 0; this.musicBus.connect(this.master);
    this.noiseBuf = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.startEngine();
    this.startAmbience();
    this.startMusic();
  }
  setMusic(on) { this.music = on; if (this.musicBus) this.musicBus.gain.setTargetAtTime(on ? 0.32 : 0, this.ctx.currentTime, 0.2); }
  setSfx(on) { this.sfx = on; if (this.sfxBus) this.sfxBus.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.1); }

  tone(freq, dur, { type = 'sine', vol = 0.2, at = 0, slide = 0, bus } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + at;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus || this.sfxBus);
    o.start(t); o.stop(t + dur + 0.05);
  }
  noise(dur, { freq = 1200, q = 1, vol = 0.2, at = 0, type = 'bandpass', sweep = 0 } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + at;
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweep) f.frequency.exponentialRampToValueAtTime(freq * sweep, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.sfxBus);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  // ---- 音效 ----
  pageFlip() { this.noise(0.5, { freq: 2500, q: 0.6, vol: 0.25, sweep: 0.3 }); this.noise(0.25, { freq: 900, q: 0.8, vol: 0.15, at: 0.25 }); }
  pop() { this.tone(380, 0.18, { type: 'triangle', vol: 0.18, slide: 2.2 }); this.noise(0.08, { freq: 3000, vol: 0.06 }); }
  paper() { this.noise(0.18, { freq: 3800, q: 1.2, vol: 0.09, sweep: 0.6 }); }
  click() { this.tone(660, 0.07, { type: 'triangle', vol: 0.12 }); }
  good() { [523, 659, 784].forEach((f, i) => this.tone(f, 0.25, { type: 'triangle', vol: 0.16, at: i * 0.08 })); }
  oops() { this.tone(330, 0.18, { type: 'sine', vol: 0.12, slide: 0.8 }); this.tone(294, 0.25, { type: 'sine', vol: 0.1, at: 0.12, slide: 0.9 }); }
  success() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, 0.3, { type: 'triangle', vol: 0.15, at: i * 0.1 })); }
  stamp() { this.tone(90, 0.25, { type: 'sine', vol: 0.5, slide: 0.5 }); this.noise(0.12, { freq: 400, q: 0.5, vol: 0.3, type: 'lowpass' }); }
  horn() { this.tone(440, 0.22, { type: 'square', vol: 0.05 }); this.tone(554, 0.22, { type: 'square', vol: 0.05 }); }
  bump() { this.tone(120, 0.15, { type: 'sine', vol: 0.25, slide: 0.6 }); }
  whoosh() { this.noise(0.9, { freq: 400, q: 0.7, vol: 0.2, sweep: 4 }); }
  burner() { this.noise(0.6, { freq: 300, q: 0.4, vol: 0.25, type: 'lowpass', sweep: 1.5 }); }
  splash() { this.noise(0.8, { freq: 1500, q: 0.5, vol: 0.2, sweep: 0.3 }); }
  bell() { [1318, 1568].forEach((f, i) => this.tone(f, 0.8, { vol: 0.1, at: i * 0.12 })); }
  boat() { this.tone(110, 1.2, { type: 'sawtooth', vol: 0.05 }); this.tone(165, 1.2, { type: 'sawtooth', vol: 0.03 }); }
  chirp() {
    const base = 2200 + Math.random() * 1200;
    for (let i = 0; i < 3; i++) this.tone(base, 0.09, { vol: 0.03, at: i * 0.12, slide: 1.3 });
  }

  // 引擎：低沉柔和的嗡嗡聲
  startEngine() {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 50;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 220;
    const g = c.createGain(); g.gain.value = 0;
    o.connect(f); f.connect(g); g.connect(this.sfxBus);
    o.start();
    this.engine = { o, f, g };
  }
  setEngine(speed) {
    if (!this.engine) return;
    const t = this.ctx.currentTime;
    const s = Math.min(1, Math.abs(speed) / 9);
    this.engine.o.frequency.setTargetAtTime(48 + s * 40, t, 0.1);
    this.engine.g.gain.setTargetAtTime(s > 0.02 ? 0.025 + s * 0.04 : 0, t, 0.15);
  }
  // 海浪環境音
  startAmbience() {
    const c = this.ctx;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500;
    const g = c.createGain(); g.gain.value = 0;
    const lfo = c.createOscillator(); lfo.frequency.value = 0.12;
    const lg = c.createGain(); lg.gain.value = 0.012;
    lfo.connect(lg); lg.connect(g.gain);
    s.connect(f); f.connect(g); g.connect(this.sfxBus);
    s.start(); lfo.start();
    this.waves = g;
  }
  setWaves(level) { if (this.waves) this.waves.gain.setTargetAtTime(0.018 * level, this.ctx.currentTime, 0.5); }

  // 背景音樂：五聲音階的輕快旅行小曲（程式生成）
  startMusic() {
    const scale = [0, 2, 4, 7, 9, 12, 14, 16];
    const chords = [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]];
    const root = 60;
    const bpm = 104, beat = 60 / bpm;
    let step = 0;
    const mel = [0, 2, 4, 2, 5, 4, 2, 1, 0, 2, 4, 5, 7, 5, 4, 2, 4, 5, 4, 2, 1, 2, 0, -1, 0, 2, 3, 4, 2, 1, 0, 0];
    const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
    const schedule = () => {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      if (this.nextT === undefined || this.nextT < now) this.nextT = now + 0.1;
      while (this.nextT < now + 0.6) {
        const t = this.nextT - now;
        const bar = Math.floor(step / 8) % 4;
        if (step % 8 === 0) chords[bar].forEach((n) => this.tone(midi(root - 12 + n), beat * 3.6, { type: 'sine', vol: 0.05, at: t, bus: this.musicBus }));
        if (step % 4 === 2) this.tone(midi(root - 24 + chords[bar][0]), beat * 0.9, { type: 'triangle', vol: 0.08, at: t, bus: this.musicBus });
        const m = mel[step % mel.length];
        if (m >= 0 && (step % 2 === 0 || Math.random() > 0.55)) {
          this.tone(midi(root + 12 + scale[Math.max(0, Math.min(7, m))]), beat * 0.45, { type: 'triangle', vol: 0.07, at: t, bus: this.musicBus });
        }
        step++;
        this.nextT += beat / 2;
      }
    };
    this.musicTimer = setInterval(schedule, 150);
  }

  // 語音朗讀（瀏覽器內建，繁體中文）
  speak(text) {
    if (!this.voice || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/[🌟✨🎈🐻🚗🎯📖]/gu, ''));
    u.lang = 'zh-TW';
    u.rate = 0.95;
    u.pitch = 1.15;
    const v = window.speechSynthesis.getVoices().find((x) => /zh[-_]TW/i.test(x.lang)) || window.speechSynthesis.getVoices().find((x) => /zh/i.test(x.lang));
    if (v) u.voice = v;
    window.speechSynthesis.speak(u);
  }
  stopSpeak() { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); }
}
