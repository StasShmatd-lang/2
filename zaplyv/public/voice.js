// Громкость крика с микрофона, 0…1. Звук никуда не отправляется и не записывается.
export class Voice {
  constructor() { this.lvl = 0; this.db = -90; this.top = -12; this.noise = -50; }
  async open() {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('nomic');
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ac ||= new AC(); this.ac.resume();
    // Автоусиление и шумоподавление выключены: они сделали бы шёпот и крик одинаковыми.
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    await this.ac.resume();
    this.an = this.ac.createAnalyser(); this.an.fftSize = 2048; this.buf = new Float32Array(2048);
    this.ac.createMediaStreamSource(this.stream).connect(this.an);
    clearInterval(this.iv); this.iv = setInterval(() => this.read(), 40);
  }
  get alive() { return this.ac?.state === 'running' && this.stream?.getAudioTracks()[0]?.readyState === 'live' && !this.stream.getAudioTracks()[0].muted; }
  async revive() { if (!this.stream) return; try { await this.ac.resume(); } catch {} if (this.stream.getAudioTracks()[0]?.readyState !== 'live') await this.open(); }
  read() {
    this.an.getFloatTimeDomainData(this.buf); let s = 0; for (const v of this.buf) s += v * v;
    this.db = 10 * Math.log10(s / this.buf.length + 1e-9);
    // Свой потолок: телефон подстраивается под голос хозяина. Хитрить тихой пробой бесполезно,
    // потому что первый же громкий крик поднимает потолок.
    this.top = Math.max(this.top, Math.min(-5, this.db));
    // Шум зала подстраивается медленно вверх и быстро вниз, но только вне заплыва.
    if (!this.racing) this.noise += (this.db - this.noise) * (this.db < this.noise ? .2 : .004);
    const range = [11, 16, 22][(this.sens || 2) - 1];
    const lo = Math.max(this.top - range, Math.min(this.noise + 7, this.top - 7));
    const x = Math.max(0, Math.min(1, (this.db - lo) / (this.top - 2 - lo)));
    this.lvl += (x - this.lvl) * (x > this.lvl ? .5 : .22); if (this.lvl < .01) this.lvl = 0;
  }
}
// Скорость: тихий крик двигает, громкий несёт.
export const speed = (lvl, vmax) => lvl < .06 ? 0 : vmax * (.25 + .75 * Math.pow(lvl, 1.15));
